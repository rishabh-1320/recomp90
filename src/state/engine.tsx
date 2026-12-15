import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { runEngine, type EngineInput, type EngineOutput } from '@/engine';
import { activeSession, loadEngineInput, recordDecisions, today, type SessionRow } from '@/data/repo';

interface EngineState {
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
      await recordDecisions(db, output.decisions.filter((d) => d.tier <= 2), input.params.version);
      setState({ input, output, active, error: null });
    } catch (e) {
      setState((s) => ({ ...s, error: e instanceof Error ? e.message : String(e) }));
    }
  }, [db]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return <Ctx.Provider value={{ ...state, refresh }}>{children}</Ctx.Provider>;
}

export function useEngine(): EngineState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useEngine outside EngineProvider');
  return v;
}
