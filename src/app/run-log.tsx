import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, distanceWarning, weekStart, type RunLog, type RunType } from '@/engine';
import { saveRun, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, Row, Screen, Stepper, T } from '@/ui/kit';
import { C } from '@/ui/theme';

export default function RunLogScreen() {
  const p = useLocalSearchParams<{ date?: string; type?: RunType; km?: string }>();
  const db = useSQLiteContext();
  const { refresh, input } = useEngine();
  const [runType, setRunType] = useState<RunType>(p.type ?? 'easy');
  const [km, setKm] = useState(Number(p.km ?? 3));
  const [min, setMin] = useState(Math.round(Number(p.km ?? 3) * 7.5));
  const [rpe, setRpe] = useState<number | undefined>();
  const [legs, setLegs] = useState<RunLog['legsFeel']>();
  const [walk, setWalk] = useState(false);
  const [pain, setPain] = useState<NonNullable<RunLog['pain']>>({});

  const save = async () => {
    await saveRun(db, { date: p.date ?? today(), runType, distanceKm: km, durationMin: min, rpe, legsFeel: legs, walkBreaks: walk, pain: Object.keys(pain).length ? pain : undefined });
    await refresh();
    router.back();
  };

  const pace = km > 0 ? min / km : 0;
  const d = p.date ?? today();
  const mon = weekStart(d);
  const sumWeek = (from: string) => (input?.runs ?? []).filter((r) => r.date >= from && r.date <= addDays(from, 6)).reduce((a, r) => a + r.distanceKm, 0);
  const warning = distanceWarning(sumWeek(addDays(mon, -7)), sumWeek(mon) + km);
  return (
    <Screen edges={['bottom']}>
      <Card>
        <Row>
          {(['easy', 'tempo', 'long'] as RunType[]).map((t) => (
            <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} selected={runType === t} onPress={() => setRunType(t)} />
          ))}
        </Row>
        <T k="label">Distance</T>
        <Stepper value={km} step={0.1} onChange={setKm} unit="km" />
        <T k="label">Time</T>
        <Stepper value={min} step={1} onChange={setMin} unit="min" />
        <T k="muted">Pace {Math.floor(pace)}:{String(Math.round((pace % 1) * 60)).padStart(2, '0')} /km</T>
        <Chip label="Used walk breaks" selected={walk} onPress={() => setWalk(!walk)} />
        {warning ? <T k="small" color={C.yellow}>{warning}</T> : null}
      </Card>
      <Card>
        <T k="label">Effort (1–10)</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {[...Array(10)].map((_, i) => (
            <Chip key={i} label={String(i + 1)} selected={rpe === i + 1} onPress={() => setRpe(i + 1)} />
          ))}
        </Row>
        <T k="label">Legs</T>
        <Row>
          {(['fresh', 'ok', 'heavy'] as const).map((l) => (
            <Chip key={l} label={l[0].toUpperCase() + l.slice(1)} selected={legs === l} onPress={() => setLegs(l)} />
          ))}
        </Row>
      </Card>
      <Card>
        <T k="label">Pain (tap to cycle 0, 2, 4, 6)</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {(['shin', 'knee', 'foot', 'hip'] as const).map((s) => {
            const v = pain[s] ?? 0;
            return (
              <Chip
                key={s}
                label={v ? `${s[0].toUpperCase() + s.slice(1)} ${v}/10` : s[0].toUpperCase() + s.slice(1)}
                selected={v > 0}
                color={v >= 3 ? C.red : C.yellow}
                onPress={() => {
                  const next = (v + 2) % 8;
                  setPain((x) => {
                    const y = { ...x };
                    if (next) y[s] = next;
                    else delete y[s];
                    return y;
                  });
                }}
              />
            );
          })}
        </Row>
        <T k="muted">Pain 3+ that got worse while running cuts run volume until you have 2 pain-free runs.</T>
      </Card>
      <Btn title="Save run" onPress={save} />
    </Screen>
  );
}
