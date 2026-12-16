import { View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, defaultProfile, getExercise, LIGHT_LAYOUT, DIET_MODE_LABEL, type DietMode, type Profile } from '@/engine';
import { addWaterEvent, getProfile, saveProfile, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, ListRow, Loading, PageHeader, Screen, Sep, T, Title, Toggle } from '@/ui/kit';
import { dayMonth } from '@/ui/format';
import { C } from '@/ui/theme';

const RULES = [
  { title: 'Progression', sub: 'Add 2.5 kg after 2 sessions with all reps' },
  { title: 'Plateau breaker', sub: 'Stuck 3 times → go 10% lighter, build back' },
  { title: 'Morning check-in', sub: 'Ready · lighter · recovery day' },
  { title: 'Run increase', sub: '≤ 10% per week' },
  { title: 'Calorie review', sub: 'Every 2 weeks · ±100 kcal' },
  { title: 'Pain', sub: 'A flagged joint swaps the exercise for 2 weeks' },
];

/** How the coach decides, plus the choices that change it. */
export default function Rules() {
  const db = useSQLiteContext();
  const { input, refresh } = useEngine();
  if (!input) return <Loading />;
  const p = input.profile;
  const update = async (patch: Partial<Profile>) => {
    const cur = await getProfile(db);
    await saveProfile(db, { ...cur, ...patch });
    await refresh();
  };
  const isLight = JSON.stringify(p.weekLayout) === JSON.stringify(LIGHT_LAYOUT);
  const onBreak = !!p.maintenanceUntil && p.maintenanceUntil >= input.today;
  const swaps = Object.entries(p.exerciseSwaps ?? {}).filter(([, v]) => !v.until || v.until >= input.today);

  return (
    <Screen header={<PageHeader />}>
      <Title title="Rules" sub="The coach follows these. Every change lands in the Coach log." />
      <Card pad={false}>
        {RULES.map((r, i) => (
          <View key={r.title}>
            {i ? <Sep /> : null}
            <ListRow title={r.title} sub={r.sub} />
          </View>
        ))}
      </Card>

      <Card title="Changes" pad={false}>
        <ListRow title="Ask before applying" sub="Calorie changes wait for Keep or Apply" trail={<Toggle on={!!p.askBeforeChanges} onChange={(v) => update({ askBeforeChanges: v })} />} />
      </Card>

      <Card title="Logging">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['full', 'standard', 'minimum'] as const).map((m) => (
            <Chip key={m} label={m[0].toUpperCase() + m.slice(1)} selected={p.loggingMode === m} onPress={() => update({ loggingMode: m })} />
          ))}
        </View>
        <T k="small" color={C.muted}>
          Minimum: weight, sets and runs only. Changes get smaller and slower.
        </T>
      </Card>

      <Card title="Food">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(DIET_MODE_LABEL) as DietMode[]).map((m) => (
            <Chip key={m} label={DIET_MODE_LABEL[m]} selected={(p.dietMode ?? 'eggetarian') === m} onPress={() => update({ dietMode: m })} />
          ))}
        </View>
        <ListRow title="Week 1 protein ramp" sub="120 g in week 1, then full target" trail={<Toggle on={!!p.week1ProteinRamp} onChange={(v) => update({ week1ProteinRamp: v })} />} />
        <T k="small" color={C.muted}>
          {onBreak ? `Diet break: maintenance until ${dayMonth(p.maintenanceUntil!)}.` : 'Diet break: 2 weeks at maintenance. Optional any time.'}
        </T>
        {onBreak ? (
          <Btn small kind="ghost" title="End diet break now" onPress={() => update({ maintenanceUntil: addDays(today(), -1) })} />
        ) : (
          <Btn small kind="secondary" title="Start 2-week diet break" onPress={() => update({ maintenanceUntil: addDays(today(), 13) })} />
        )}
      </Card>

      <Card title="Week shape">
        <T k="small" color={C.muted}>
          {isLight ? 'Lighter: 2 gym days + 2 runs.' : 'Full week: 3 gym days, 3 runs, Monday rest.'}
        </T>
        <Btn small kind="secondary" title={isLight ? 'Back to the full week' : 'Switch to lighter week'} onPress={() => update({ weekLayout: isLight ? defaultProfile(p.programStart).weekLayout : LIGHT_LAYOUT })} />
      </Card>

      {swaps.length ? (
        <Card title="Exercise swaps in effect" pad={false}>
          {swaps.map(([from, v], i) => (
            <View key={from}>
              {i ? <Sep /> : null}
              <ListRow
                title={`${getExercise(from).name} → ${getExercise(v.exerciseId).name}`}
                sub={v.until ? `Until ${dayMonth(v.until)}` : 'Always'}
                trail={
                  <Btn
                    small
                    kind="ghost"
                    title="Undo"
                    onPress={() => {
                      const next = { ...(p.exerciseSwaps ?? {}) };
                      delete next[from];
                      update({ exerciseSwaps: next });
                    }}
                  />
                }
              />
            </View>
          ))}
        </Card>
      ) : null}

      <Card title="Water-weight events">
        <T k="small" color={C.muted}>
          {"Starting creatine or a big diet change shifts water weight. Calories won't react to weight for 2 weeks after."}
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Btn small kind="secondary" title="Started creatine today" onPress={() => addWaterEvent(db, { date: today(), kind: 'creatineStart' }).then(refresh)} />
          <Btn small kind="secondary" title="Big carb change today" onPress={() => addWaterEvent(db, { date: today(), kind: 'carbChange' }).then(refresh)} />
        </View>
      </Card>
    </Screen>
  );
}
