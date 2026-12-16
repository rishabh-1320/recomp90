import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, distanceWarning, weekStart, type RunLog, type RunType } from '@/engine';
import { saveRun, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { RUN_NAME, easyPace } from '@/state/stats';
import { Btn, Card, Chip, Hero, Loading, PageHeader, Q, Screen, Stat, Stepper, T, Title } from '@/ui/kit';
import { C } from '@/ui/theme';
import { pace, weekdayLong } from '@/ui/format';

const FELT = [
  { k: 'easy', label: 'Easy', rpe: 3 },
  { k: 'ok', label: 'Okay', rpe: 5 },
  { k: 'hard', label: 'Hard', rpe: 8 },
] as const;
const SITES = ['shin', 'knee', 'foot', 'hip'] as const;

/** Log a run: use the watch run, or type it in. Pace vs target, 10% rule. */
export default function RunLogScreen() {
  const p = useLocalSearchParams<{ date?: string; type?: RunType; km?: string; id?: string }>();
  const db = useSQLiteContext();
  const { refresh, input, output } = useEngine();
  const date = p.date ?? today();
  const existing = input?.runs.find((r) => (p.id ? r.id === p.id : false));
  const watch = input?.runs.find((r) => r.date === date && r.id.startsWith('hc-'));
  const planned = output?.week.find((d) => d.date === date)?.run;
  const [runType, setRunType] = useState<RunType>(existing?.runType ?? p.type ?? planned?.runType ?? 'easy');
  const [km, setKm] = useState(existing?.distanceKm ?? Number(p.km ?? planned?.distanceKm ?? 3));
  const [min, setMin] = useState(Math.floor(existing?.durationMin ?? Math.round(Number(p.km ?? 3) * 7.3)));
  const [sec, setSec] = useState(existing ? Math.round((existing.durationMin % 1) * 60) : 0);
  const [walk, setWalk] = useState(existing?.walkBreaks ?? false);
  const [felt, setFelt] = useState<(typeof FELT)[number]['k'] | null>(null);
  const [pain, setPain] = useState<NonNullable<RunLog['pain']>>(existing?.pain ?? {});
  const [painOpen, setPainOpen] = useState(false);
  const [useId, setUseId] = useState<string | null>(existing?.id ?? null);
  if (!input || !output) return <Loading />;

  const dur = min + sec / 60;
  const myPace = km > 0 ? dur / km : 0;
  const target = (easyPace(input.runs, addDays(date, -28), date) ?? 7 + 10 / 60) - (runType === 'tempo' ? 0.75 : 0);
  const mon = weekStart(date);
  const sumWeek = (from: string) => input.runs.filter((r) => r.date >= from && r.date <= addDays(from, 6) && r.id !== useId).reduce((a, r) => a + r.distanceKm, 0);
  const warning = distanceWarning(sumWeek(addDays(mon, -7)), sumWeek(mon) + km);
  const longs = input.runs.filter((r) => r.runType === 'long').map((r) => r.distanceKm);
  const nextLong = Math.round(Math.max(runType === 'long' ? km : 0, ...longs, 3) * 1.1 * 10) / 10;

  const save = async () => {
    await saveRun(db, { id: useId ?? undefined, date, runType, distanceKm: km, durationMin: dur, rpe: FELT.find((f) => f.k === felt)?.rpe, legsFeel: felt === 'hard' ? 'heavy' : felt === 'easy' ? 'fresh' : felt ? 'ok' : undefined, walkBreaks: walk, pain: Object.keys(pain).length ? pain : undefined });
    await refresh();
    router.back();
  };
  const useWatch = () => {
    if (!watch) return;
    setUseId(watch.id);
    setKm(watch.distanceKm);
    setMin(Math.floor(watch.durationMin));
    setSec(Math.round((watch.durationMin % 1) * 60));
    setRunType(watch.runType);
  };

  return (
    <Screen header={<PageHeader over={weekdayLong(date)} />} footer={<Btn title="Save run" onPress={save} />}>
      <Title eyebrow={planned ? `Planned: ${planned.distanceKm} km at ${planned.runType === 'tempo' ? 'tempo' : 'easy'} pace` : 'Log a run'} title={RUN_NAME[runType]} />
      {watch && useId !== watch.id ? (
        <Hero eyebrow="Run found on your watch" title={`${watch.distanceKm} km · ${Math.floor(watch.durationMin)}:${String(Math.round((watch.durationMin % 1) * 60)).padStart(2, '0')}`} sub="Synced from Health Connect.">
          <Btn title="Use" style={{ alignSelf: 'flex-start' }} onPress={useWatch} />
        </Hero>
      ) : null}
      <Card title={watch && useId !== watch.id ? 'Or enter it yourself' : 'Your run'}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['easy', 'tempo', 'long'] as RunType[]).map((t) => (
            <Chip key={t} label={t === 'easy' ? 'Easy' : t === 'tempo' ? 'Tempo' : 'Long'} selected={runType === t} onPress={() => setRunType(t)} />
          ))}
        </View>
        <Q>Distance</Q>
        <Stepper value={km} step={0.1} onChange={setKm} unit="km" format={(v) => v.toFixed(1)} />
        <Q>Time</Q>
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
          <Stepper value={min} step={1} onChange={(v) => setMin(Math.round(v))} unit="min" />
          <Stepper value={sec} step={5} onChange={(v) => setSec(Math.max(0, Math.min(55, Math.round(v))))} unit="s" />
        </View>
        <Q>Type</Q>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Run" selected={!walk} onPress={() => setWalk(false)} />
          <Chip label="Run-walk 4:1" selected={walk} onPress={() => setWalk(true)} />
        </View>
        <Q>Felt</Q>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {FELT.map((f) => (
            <Chip key={f.k} label={f.label} selected={felt === f.k} onPress={() => setFelt(f.k)} />
          ))}
        </View>
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat label="Your pace" value={pace(myPace)} unit="per km" color={myPace && myPace <= target + 0.25 ? C.accent : C.text} />
          <Stat label="Target" value={pace(target)} unit="per km" color={C.blue} />
        </View>
        <T k="muted">Next long run: {nextLong} km. We add at most 10% a week to keep you injury-free.</T>
        {warning ? (
          <T k="small" color={C.yellow}>
            {warning}
          </T>
        ) : null}
      </Card>
      <Card title="Any pain?" link={painOpen ? 'Hide' : 'Add'} onLink={() => setPainOpen(!painOpen)}>
        {painOpen ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SITES.map((s) => {
                const v = pain[s] ?? 0;
                return (
                  <Chip
                    key={s}
                    label={`${s[0].toUpperCase() + s.slice(1)}${v ? ` ${v}/10` : ''}`}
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
            </View>
            <T k="muted">Tap to raise 0, 2, 4, 6. Pain 3+ cuts run volume until 2 pain-free runs.</T>
          </>
        ) : (
          <T k="muted">Shin, knee, foot or hip. Only if something hurt.</T>
        )}
      </Card>
    </Screen>
  );
}
