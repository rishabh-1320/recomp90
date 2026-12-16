import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import type { DailyCheckIn, Muscle } from '@/engine';
import { getCheckIn, saveCheckIn, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, Num, PageHeader, Q, Scale5, Screen, Stepper, T, Title } from '@/ui/kit';
import { C } from '@/ui/theme';

const MUSCLES: Muscle[] = ['quads', 'hamstrings', 'glutes', 'calves', 'chest', 'lats', 'upperBack', 'sideDelts', 'biceps', 'triceps'];

/** Morning check-in: sleep, soreness, energy, pain. 20 seconds. */
export default function MorningCheckIn() {
  const db = useSQLiteContext();
  const { refresh } = useEngine();
  const [base, setBase] = useState<DailyCheckIn>({ date: today() });
  const [sleep, setSleep] = useState(7.5);
  const [sore, setSore] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [pain, setPain] = useState<boolean | null>(null);
  const [sharp, setSharp] = useState(false);

  useEffect(() => {
    getCheckIn(db, today()).then((x) => {
      if (!x) return;
      setBase(x);
      if (x.sleepHours != null) setSleep(x.sleepHours);
      if (x.energy != null) setEnergy(x.energy);
    });
  }, [db]);

  const save = async () => {
    const s = sore ?? 1;
    const per = Math.round(((s - 1) / 4) * 3);
    const soreness = Object.fromEntries(MUSCLES.map((m) => [m, per])) as Partial<Record<Muscle, number>>;
    const e = energy ?? 3;
    const rating = pain || sleep < 5.5 || e <= 1 ? 'red' : s >= 4 || e <= 2 || sleep < 6.5 ? 'yellow' : 'green';
    await saveCheckIn(db, { ...base, date: today(), sleepHours: sleep, energy: e, soreness, readiness: rating, medicalRedFlag: sharp || base.medicalRedFlag });
    await refresh();
    router.replace('/check-in-result');
  };

  return (
    <Screen header={<PageHeader close over="1 of 1 · 20 sec" />} footer={<Btn title="See today’s plan" onPress={save} />}>
      <Title eyebrow="Helps set today’s workout" title="Morning check-in" />
      <Card>
        <Q>How long did you sleep?</Q>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Num value={sleep.toFixed(1)} unit="h" size={40} />
          <Stepper value={sleep} step={0.5} min={4} onChange={(v) => setSleep(Math.min(10, Math.max(4, v)))} format={(v) => v.toFixed(1)} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch' }}>
            <T k="muted">4 h</T>
            <T k="muted">10 h</T>
          </View>
        </View>
      </Card>
      <Card>
        <Q>How sore are your muscles?</Q>
        <Scale5 value={sore} onChange={setSore} low="Not sore" high="Very sore" />
      </Card>
      <Card>
        <Q>How is your energy right now?</Q>
        <Scale5 value={energy} onChange={setEnergy} low="Drained" high="Great" />
      </Card>
      <Card>
        <Q sub="Sharp or joint pain, not soreness">Any pain?</Q>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="No" selected={pain === false} onPress={() => setPain(false)} />
          <Chip label="Yes" selected={pain === true} color={C.red} onPress={() => setPain(true)} />
        </View>
        {pain ? (
          <>
            <T k="small">We will lighten today and avoid the sore joint. Use Pain on any exercise to swap it.</T>
            <Chip label="Chest pain, fainting or numbness" selected={sharp} color={C.red} onPress={() => setSharp(!sharp)} />
            {sharp ? <T k="small" color={C.red}>Training pauses until you clear this in Coach. Please see a doctor.</T> : null}
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
