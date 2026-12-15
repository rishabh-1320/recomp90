import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import type { DailyCheckIn, DayTag, Muscle, Readiness } from '@/engine';
import { getCheckIn, saveCheckIn, saveMeasurement, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, NumInput, Row, Screen, Stepper, T } from '@/ui/kit';
import { C, readinessColor } from '@/ui/theme';

const SORE: { m: Muscle; label: string }[] = [
  { m: 'quads', label: 'Quads' },
  { m: 'hamstrings', label: 'Hamstrings' },
  { m: 'glutes', label: 'Glutes' },
  { m: 'calves', label: 'Calves' },
  { m: 'chest', label: 'Chest' },
  { m: 'lats', label: 'Back' },
  { m: 'sideDelts', label: 'Shoulders' },
  { m: 'biceps', label: 'Arms' },
];

const TAGS: { t: DayTag; label: string }[] = [
  { t: 'travel', label: 'Travel' },
  { t: 'sick', label: 'Cold (above neck)' },
  { t: 'sickBelowNeck', label: 'Sick (fever, chest, stomach)' },
  { t: 'workStress', label: 'Work stress' },
  { t: 'lateNight', label: 'Late night' },
  { t: 'socialMeal', label: 'Social meal' },
  { t: 'highSalt', label: 'High-salt meal' },
];

export default function CheckInScreen() {
  const db = useSQLiteContext();
  const { refresh, input } = useEngine();
  const [c, setC] = useState<DailyCheckIn>({ date: today() });
  const [waist, setWaist] = useState<number | null>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    getCheckIn(db, today()).then((x) => x && setC(x));
  }, [db]);

  const set = (p: Partial<DailyCheckIn>) => setC((x) => ({ ...x, ...p }));
  const toggleTag = (t: DayTag) => set({ tags: c.tags?.includes(t) ? c.tags.filter((x) => x !== t) : [...(c.tags ?? []), t] });

  const save = async () => {
    await saveCheckIn(db, c);
    if (waist) await saveMeasurement(db, { date: c.date, waistCm: waist });
    await refresh();
    router.back();
  };

  const lastWeight = [...(input?.checkIns ?? [])].reverse().find((x) => x.weightKg != null && x.date !== c.date)?.weightKg ?? input?.profile.startWeightKg ?? 92;
  const extras = (c.energy ? 1 : 0) + Object.values(c.soreness ?? {}).filter(Boolean).length + (c.tags?.length ?? 0) + (waist ? 1 : 0);

  return (
    <Screen edges={['bottom']} footer={<Btn title="Save check-in" onPress={save} />}>
      <Card>
        <T k="label">Fasted weight (after toilet)</T>
        {c.weightKg == null ? (
          <Row style={{ flexWrap: 'wrap' }}>
            <NumInput big value={null} placeholder={String(lastWeight)} onChange={(v) => set({ weightKg: v })} unit="type kg" width={110} />
            <Btn small kind="secondary" title={`Same as last (${lastWeight})`} onPress={() => set({ weightKg: lastWeight })} />
          </Row>
        ) : (
          <Stepper big value={c.weightKg} step={0.1} onChange={(v) => set({ weightKg: v })} unit="kg" format={(v) => v.toFixed(1)} />
        )}
      </Card>

      <Card>
        <T k="label">Sleep last night</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {[5, 6, 6.5, 7, 7.5, 8, 9].map((h) => (
            <Chip key={h} label={h === 5 ? '≤5 h' : h === 9 ? '9+ h' : `${h} h`} selected={c.sleepHours === h} onPress={() => set({ sleepHours: h })} />
          ))}
        </Row>
      </Card>

      <Card>
        <T k="label">How do you feel?</T>
        <Row>
          {(['green', 'yellow', 'red'] as Readiness[]).map((r) => (
            <Chip key={r} label={{ green: 'Good', yellow: 'So-so', red: 'Rough' }[r]} selected={c.readiness === r} color={readinessColor[r]} onPress={() => set({ readiness: r })} />
          ))}
        </Row>
      </Card>

      <Btn small kind="ghost" title={more ? 'Hide extras ▲' : `Extras: energy, soreness, tags, waist${extras ? ` (${extras})` : ''} ▼`} onPress={() => setMore(!more)} />

      {more ? (
        <>
          <Card>
            <T k="label">Energy (1–5)</T>
            <Row>
              {[1, 2, 3, 4, 5].map((n) => (
                <Chip key={n} label={String(n)} selected={c.energy === n} onPress={() => set({ energy: n })} />
              ))}
            </Row>
            <T k="label">Sore muscles (tap to cycle 0–3)</T>
            <Row style={{ flexWrap: 'wrap' }}>
              {SORE.map(({ m, label }) => {
                const v = c.soreness?.[m] ?? 0;
                return (
                  <Chip
                    key={m}
                    label={v ? `${label} ${v}` : label}
                    selected={v > 0}
                    color={v >= 2 ? C.red : C.yellow}
                    onPress={() => set({ soreness: { ...(c.soreness ?? {}), [m]: (v + 1) % 4 } })}
                  />
                );
              })}
            </Row>
          </Card>
          <Card>
            <T k="label">Day tags</T>
            <Row style={{ flexWrap: 'wrap' }}>
              {TAGS.map(({ t, label }) => (
                <Chip key={t} label={label} selected={c.tags?.includes(t)} onPress={() => toggleTag(t)} />
              ))}
            </Row>
            <T k="label">Waist at navel (weekly)</T>
            <NumInput value={waist} onChange={setWaist} unit="cm" width={90} />
          </Card>
          <Card>
            <T k="small">Chest pain, fainting, numbness or unusual breathlessness?</T>
            <Btn
              small
              kind={c.medicalRedFlag ? 'secondary' : 'ghost'}
              title={c.medicalRedFlag ? 'Medical flag set · tap to clear' : 'Report a medical red flag…'}
              onPress={() => {
                if (c.medicalRedFlag) set({ medicalRedFlag: false });
                else
                  Alert.alert('Pause training?', 'All training stops until you clear this flag. Please see a doctor.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Pause training', style: 'destructive', onPress: () => set({ medicalRedFlag: true }) },
                  ]);
              }}
            />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
