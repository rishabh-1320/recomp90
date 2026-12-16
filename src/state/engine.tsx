import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { runEngine, tuneParams, weekStart, type EngineInput, type EngineOutput } from '@/engine';
import { activeSession, getFlag, loadEngineInput, recordDecisions, saveParams, setFlag, today, type SessionRow } from '@/data/repo';
import { maybeAutoBackup } from '@/integrations/autobackup';
import { syncHealth } from '@/integrations/health';

export interface EngineState {
  input: EngineInput | null;
  output: EngineOutput | null;
  active: SessionRow | null;
  error: string | null;
  refresh: () => Promise<void>;
}

const Ctx = createContext<EngineState | null>(null);

/** Loads all logs, runs the engine, and re-runs after every change (milliseconds on-device). */
export function EngineProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [state, setState] = useState<Omit<EngineState, 'refresh'>>({ input: null, output: null, active: null, error: null });

  const refresh = useCallback(async () => {
    try {
      const input = await loadEngineInput(db, today());
      const output = runEngine(input);
      const active = await activeSession(db);
      await recordDecisions(
        db,
        [
          ...output.decisions.filter((d) => d.tier <= 2),
          // One entry per 2-week review, and only when it changes calories.
          ...output.decisions.filter((d) => d.ruleId.startsWith('nutrition.') && d.ruleId !== 'nutrition.energy' && output.review.kcalChange !== 0).map((d) => ({ ...d, date: output.reviewKey })),
        ],
        input.params.version,
      );
      setState({ input, output, active, error: null });
    } catch (e) {
      setState((s) => ({ ...s, error: e instanceof Error ? e.message : String(e) }));
    }
  }, [db]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await refresh();
      // Background chores on app open. Each one is safe to skip on failure.
      try {
        await syncHealth(db, 3);
      } catch {}
      try {
        await weeklyTune(db);
      } catch {}
      await maybeAutoBackup(db);
      if (!cancelled) await refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [db, refresh]);

  return <Ctx.Provider value={{ ...state, refresh }}>{children}</Ctx.Provider>;
}

export function useEngine(): EngineState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useEngine outside EngineProvider');
  return v;
}

/** Once per week: slow self-tuning of minutes-per-set and RIR bias (saved as a new settings version). */
async function weeklyTune(db: Parameters<typeof loadEngineInput>[0]): Promise<void> {
  const wk = weekStart(today());
  if ((await getFlag(db, 'lastTune')) === wk) return;
  const input = await loadEngineInput(db, today());
  const { params, changes } = tuneParams(input);
  if (changes.length) {
    await saveParams(db, params, `weekly tune: ${changes.join(' ')}`);
    await recordDecisions(
      db,
      changes.map((c) => ({ ruleId: 'tune.weekly', tier: 7, date: today(), explanation: c })),
      params.version,
    );
  }
  await setFlag(db, 'lastTune', wk);
}
