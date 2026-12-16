import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getExercise, type PlannedSession } from '@/engine';
import { getSession } from '@/data/repo';
import { Btn, Card, Loading, Meter, PageHeader, Screen, Sep, T, Title } from '@/ui/kit';
import { Icon } from '@/ui/icons';
import { C, F } from '@/ui/theme';

const STEPS = [
  { t: 'Bike or brisk walk', s: '3 minutes' },
  { t: 'Hip circles', s: '5 each side' },
  { t: 'Band pull-aparts', s: '15 times' },
  { t: 'Hold a deep squat', s: '30 seconds' },
  { t: 'Arm circles', s: '10 each way' },
];

function Check({ on, title, sub, onPress }: { on: boolean; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 20 }}>
      <View style={[{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, on ? { backgroundColor: C.accent } : { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)' }]}>
        {on ? <Icon name="check" size={16} color={C.bg} stroke={2.6} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: on ? C.muted : C.text, fontSize: 15, fontFamily: F.medium }}>{title}</Text>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>{sub}</Text>
      </View>
    </Pressable>
  );
}

/** 5-minute warm-up checklist and ramp-up sets for the first lift. */
export default function WarmUp() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [plan, setPlan] = useState<PlannedSession | null>(null);
  const [done, setDone] = useState<boolean[]>(STEPS.map(() => false));
  const [ramp, setRamp] = useState<boolean[]>([]);
  useEffect(() => {
    getSession(db, id).then((s) => s?.plan && setPlan(JSON.parse(s.plan)));
  }, [db, id]);
  if (!plan) return <Loading />;
  const first = plan.exercises.find((e) => e.warmups.length) ?? plan.exercises[0];
  const ex = getExercise(first.exerciseId);
  const n = done.filter(Boolean).length;
  const go = () => router.replace({ pathname: '/workout/[id]', params: { id } });
  const label = (i: number, len: number) => (i === 0 ? 'Empty bar' : i === len - 1 ? 'Medium' : 'Light');

  return (
    <Screen header={<PageHeader over={`8 min · ${n} of ${STEPS.length} done`} action="Skip" onAction={go} />} footer={<Btn title={`Start ${ex.name.replace(/\s*\(.*\)/, '').toLowerCase().replace(/^./, (c) => c.toUpperCase())}`} onPress={go} />}>
      <Title title="Warm-up" />
      <Card>
        <Meter label="Warm-up progress" value={n} target={STEPS.length} unit="steps" color={C.accent} />
      </Card>
      <Card pad={false}>
        {STEPS.map((s, i) => (
          <View key={s.t}>
            {i ? <Sep /> : null}
            <Check on={done[i]} title={s.t} sub={s.s} onPress={() => setDone(done.map((x, j) => (j === i ? !x : x)))} />
          </View>
        ))}
      </Card>
      {first.warmups.length ? (
        <Card title={`Build up to ${first.loadKg} kg`} link={ex.loadType === 'barbell' ? 'Bar = 20 kg' : undefined} pad={false}>
          {first.warmups.map((w, i) => (
            <View key={i}>
              {i ? <Sep /> : null}
              <Check on={!!ramp[i]} title={label(i, first.warmups.length)} sub={`${w.weightKg} kg · ${w.reps} reps`} onPress={() => setRamp(first.warmups.map((_, j) => (j === i ? !ramp[j] : !!ramp[j])))} />
            </View>
          ))}
        </Card>
      ) : (
        <T k="muted">No build-up sets needed for {ex.name}.</T>
      )}
    </Screen>
  );
}
