import { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, MUSCLE_NAME, VOLUME_RANGES, type Muscle, type PlateauOffer } from '@/engine';
import { getProfile, recordDecisions, saveProfile } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { assistSeries, dateTicks, dayNumber, easyPaceSeries, measureSpan, weightSeries, weeklyRate } from '@/state/stats';
import { Btn, Card, ErrorState, ListRow, Loading, Meter, Num, Screen, Sep, T, TopBar } from '@/ui/kit';
import { LineChart } from '@/ui/charts';
import { Icon } from '@/ui/icons';
import { dayMonth, pace } from '@/ui/format';
import { C, F } from '@/ui/theme';

const STATUS = { progressing: ['Climbing', C.accent], steady: ['Steady', C.blue], stalled: ['Stalled', C.yellow], regressing: ['Dropping', C.red], new: ['New', C.muted] } as const;

const sign = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`;

/** Small metric card: label, big number, change line. Tap opens the log. */
function MetricCard({ label, value, unit, delta, deltaSub, good, onPress }: { label: string; value: string; unit: string; delta?: string; deltaSub?: string; good?: boolean | null; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flex: 1, opacity: pressed ? 0.75 : 1 }]}>
      <Card style={{ flex: 1, gap: 6 }}>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.medium }}>{label}</Text>
        <Num value={value} unit={unit} size={26} />
        {delta ? (
          <Text style={{ color: good == null ? C.muted : good ? C.accent : C.yellow, fontSize: 13, fontFamily: F.semi }}>
            {delta} <Text style={{ color: C.muted, fontFamily: F.body }}>{deltaSub}</Text>
          </Text>
        ) : (
          <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>{deltaSub ?? 'No data yet'}</Text>
        )}
      </Card>
    </Pressable>
  );
}

export default function ProgressScreen() {
  const db = useSQLiteContext();
  const { output, input, error, refresh } = useEngine();
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  if (error) return <ErrorState message={error} onRetry={refresh} />;
  if (!output || !input) return <Loading />;

  const day = dayNumber(input);
  const series = weightSeries(input);
  const recent = series.filter((s) => s.date >= addDays(input.today, -27));
  const nowKg = series.at(-1)?.avg ?? input.profile.startWeightKg;
  const kgChange = nowKg - input.profile.startWeightKg;
  const rate = weeklyRate(input);
  const goal = input.profile.lossRatePerWeek * nowKg;
  const onPace = rate == null ? null : -rate >= goal * 0.5 && -rate <= goal * 2;
  const waist = measureSpan(input, 'waistCm');
  const bench = output.lifts.find((l) => l.exerciseId === 'bb_bench');
  const benchDelta = bench && bench.points.length > 1 ? bench.points[bench.points.length - 1].e1rm - bench.points[0].e1rm : null;
  const assists = assistSeries(input);
  const paces = easyPaceSeries(input);
  const lifts = [...output.lifts].sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0));
  const muscles = Object.entries(VOLUME_RANGES) as [Muscle, { start: number; ceiling: number }][];
  const anySets = Object.values(output.weeklyHardSets).some((v) => v);

  const applyPlateau = async (offer: PlateauOffer, opt: PlateauOffer['options'][number]) => {
    const p = await getProfile(db);
    const until = addDays(input.today, 21);
    if (opt.id === 'swap' && opt.swapTo) p.exerciseSwaps = { ...(p.exerciseSwaps ?? {}), [offer.exerciseId]: { exerciseId: opt.swapTo, until } };
    if (opt.id === 'pause') p.pausedReps = { ...(p.pausedReps ?? {}), [offer.exerciseId]: until };
    if (opt.id !== 'audit') await saveProfile(db, p);
    await recordDecisions(db, [{ ruleId: `plateau.${opt.id}`, tier: 7, date: input.today, target: offer.exerciseId, explanation: `${offer.name} stalled: ${opt.label}.` }], input.params.version);
    await refresh();
  };

  return (
    <Screen tabs>
      <TopBar over={`Day ${day} of 90`} title="Progress" pill={onPace == null ? 'Starting' : onPace ? 'On pace' : 'Off pace'} pillColor={onPace === false ? C.yellow : C.tealLight} onPill={() => router.push('/weight')} />

      <Pressable onPress={() => router.push('/weight')}>
        <Card title="Body weight · 7-day average">
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <Num value={nowKg.toFixed(1)} unit="kg" size={34} />
            <Text style={{ color: kgChange <= 0 ? C.accent : C.yellow, fontFamily: F.semi, fontSize: 14 }}>
              {sign(kgChange)} kg <Text style={{ color: C.muted, fontFamily: F.body }}>since Day 1</Text>
            </Text>
          </View>
          {recent.length >= 2 ? (
            <LineChart points={recent.map((s) => s.avg)} dots={recent.map((s) => s.raw)} labels={dateTicks(recent.map((s) => s.date), 4, dayMonth)} />
          ) : (
            <T k="muted">Weigh in on 2 mornings to see your trend.</T>
          )}
        </Card>
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <MetricCard label="Waist" value={waist ? waist.last.toFixed(1) : '–'} unit="cm" delta={waist && waist.firstDate !== waist.date ? `${sign(waist.last - waist.first)} cm` : undefined} deltaSub="since Day 1" good={waist ? waist.last <= waist.first : null} onPress={() => router.push('/body')} />
        <MetricCard label="Bench press best" value={bench?.e1rm ? bench.e1rm.toFixed(0) : '–'} unit="kg" delta={benchDelta != null ? `${sign(benchDelta, 0)} kg` : undefined} deltaSub="estimated 1-rep max" good={benchDelta == null ? null : benchDelta >= 0} onPress={() => router.push({ pathname: '/lift/[id]', params: { id: 'bb_bench' } })} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <MetricCard
          label="Pull-up help"
          value={assists.length ? String(assists.at(-1)!.kg) : '–'}
          unit="kg"
          delta={assists.length > 1 && assists[0].kg !== assists.at(-1)!.kg ? `${Math.abs(assists[0].kg - assists.at(-1)!.kg)} kg ${assists.at(-1)!.kg < assists[0].kg ? 'less' : 'more'}` : undefined}
          deltaSub="than Day 1"
          good={assists.length > 1 ? assists.at(-1)!.kg <= assists[0].kg : null}
          onPress={() => router.push('/pullup')}
        />
        <MetricCard
          label="Easy run pace"
          value={paces.length ? pace(paces.at(-1)!.pace) : '–'}
          unit="per km"
          delta={paces.length > 1 ? `${Math.abs(Math.round((paces[0].pace - paces.at(-1)!.pace) * 60))} s ${paces.at(-1)!.pace <= paces[0].pace ? 'faster' : 'slower'}` : undefined}
          deltaSub="than Day 1"
          good={paces.length > 1 ? paces.at(-1)!.pace <= paces[0].pace : null}
          onPress={() => router.push('/running')}
        />
      </View>

      {output.plateaus.map((o) => (
        <Card key={o.exerciseId} accent={C.yellow} title={`${o.name} has stalled`}>
          <T k="muted">No progress for 3 weeks and no fatigue signs. Pick one:</T>
          {o.options.map((opt) => (
            <View key={opt.id} style={{ gap: 4 }}>
              <Btn small kind={opt.id === 'swap' ? 'primary' : 'secondary'} title={opt.label} onPress={() => applyPlateau(o, opt)} />
              <T k="small" color={C.muted}>
                {opt.detail}
              </T>
            </View>
          ))}
        </Card>
      ))}

      <Card title="All lifts" pad={false}>
        {lifts.length === 0 ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
            <T k="muted">Log your first workout to see strength trends.</T>
          </View>
        ) : null}
        {lifts.map((l, i) => (
          <View key={l.exerciseId}>
            {i ? <Sep /> : null}
            <ListRow title={l.name} sub={l.e1rm ? `${l.e1rm.toFixed(1)} kg estimated max` : 'No sets yet'} right={STATUS[l.status][0]} rightColor={STATUS[l.status][1]} onPress={() => router.push({ pathname: '/lift/[id]', params: { id: l.exerciseId } })} />
          </View>
        ))}
      </Card>

      <Card title="Hard sets this week">
        {!anySets ? <T k="muted">Bars appear after your first workout.</T> : null}
        {anySets
          ? muscles.map(([m, r]) => {
              const v = output.weeklyHardSets[m] ?? 0;
              return <Meter key={m} label={MUSCLE_NAME[m] ?? m} value={v} target={r.start} unit="sets" color={v >= r.start ? C.accent : C.yellow} fmt={(x) => String(x)} />;
            })
          : null}
      </Card>

      <Card pad={false}>
        <ListRow icon="scale" title="Body log" sub="Waist, chest, arms, photos" onPress={() => router.push('/body')} />
        <Sep />
        <ListRow icon="camera" title="Day 1 vs now" sub="Photos and key numbers" onPress={() => router.push('/compare')} />
        <Sep />
        <ListRow icon="trophy" title="2-week goals" sub="What to aim for this cycle" onPress={() => router.push('/goals')} />
      </Card>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, alignItems: 'center' }}>
        <Icon name="info" size={14} color={C.muted} />
        <T k="small" color={C.muted}>
          {`Burn estimate ${output.energy.tdee} kcal · ${output.energy.confidence} confidence`}
        </T>
      </View>
    </Screen>
  );
}
