import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, diffDays } from '@/engine';
import { getMealLogs, getProfile, saveProfile } from '@/data/repo';
import { dayTotals } from '@/data/food';
import { useEngine } from '@/state/engine';
import { weightSeries, weeklyRate } from '@/state/stats';
import { Btn, Card, ErrorState, Hero, ListRow, Loading, Meter, Num, PageHeader, Screen, Sep, T, Tag, Title } from '@/ui/kit';
import { LineChart } from '@/ui/charts';
import { dayMonth, n0 } from '@/ui/format';
import { C } from '@/ui/theme';

/** 2-week calorie check: weight trend vs goal, days logged, suggested change, Keep / Apply. */
export default function CalorieReview() {
  const db = useSQLiteContext();
  const { input, output, error, refresh } = useEngine();
  const [logged, setLogged] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!input) return;
      (async () => {
        const from = addDays(input.today, -13);
        const tot = await dayTotals(db, from, input.today);
        let n = 0;
        for (let i = 0; i < 14; i++) {
          const d = addDays(from, i);
          if (tot[d]) n++;
          else if ((await getMealLogs(db, d)).length) n++;
        }
        setLogged(n);
      })();
    }, [db, input]),
  );

  if (error) return <ErrorState message={error} onRetry={refresh} />;
  if (!input || !output || logged == null) return <Loading />;

  const p = input.profile;
  const week = Math.floor(diffDays(input.today, p.programStart) / 7) + 1;
  const rate = weeklyRate(input);
  const lost = rate == null ? null : -rate;
  const series = weightSeries(input).filter((s) => s.date >= addDays(input.today, -13));
  const goalKg = p.lossRatePerWeek * (series.at(-1)?.avg ?? p.startWeightKg);
  const pending = output.pendingKcalChange;
  const decided = p.kcalReview?.key === output.reviewKey ? p.kcalReview : null;
  const change = output.review.kcalChange;
  const appliedNow = change !== 0 && !pending && (!p.askBeforeChanges || decided?.accepted);
  const gymDay = output.week.find((d) => d.slot.kind !== 'run') ?? output.week[0];
  const runDay = output.week.find((d) => d.slot.kind === 'run');
  const before = (k: number) => (appliedNow ? k - change : k);
  const after = (k: number) => (appliedNow ? k : k + (pending || change));
  const trust = logged >= 10;

  const decide = async (accepted: boolean) => {
    const prof = await getProfile(db);
    await saveProfile(db, { ...prof, kcalReview: { key: output.reviewKey, accepted } });
    await refresh();
    router.back();
  };

  return (
    <Screen
      header={<PageHeader over={`Weeks ${Math.max(1, week - 1)}–${week}`} />}
      footer={
        pending ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn grow kind="secondary" title="Keep" onPress={() => decide(false)} />
            <Btn grow title="Apply change" onPress={() => decide(true)} />
          </View>
        ) : undefined
      }>
      <Title eyebrow="Every 2 weeks" title="Calorie check" />
      <Hero>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flex: 1 }}>
            <T k="muted">{lost != null && lost < 0 ? 'You gained' : 'You lost'}</T>
            <Num value={lost == null ? '–' : Math.abs(lost).toFixed(1)} unit="kg a week" />
          </View>
          <View style={{ flex: 1 }}>
            <T k="muted">Goal</T>
            <Num value={goalKg.toFixed(1)} unit="kg a week" color={C.tealLight} />
          </View>
        </View>
      </Hero>
      <Card title="Weight trend, 7-day average, last 14 days">
        {series.length >= 2 ? (
          <LineChart points={series.map((s) => s.avg)} dots={series.map((s) => s.raw)} labels={[dayMonth(series[0].date), dayMonth(series[series.length - 1].date)]} color={C.accent} />
        ) : (
          <T k="muted">Weigh in on at least 2 mornings to see the trend.</T>
        )}
      </Card>
      <Card>
        <Meter label="Days logged" value={logged} target={14} unit="days" color={C.violet} note={trust ? 'Enough to trust the numbers' : 'Log more days before changing calories'} noteColor={trust ? C.accent : C.yellow} fmt={(v) => String(v)} />
      </Card>
      <Card title="Suggested change" pad={false}>
        {change === 0 ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
            <T k="muted">{output.review.ready ? 'No change. You are on pace.' : output.review.explanation}</T>
          </View>
        ) : (
          <>
            <ListRow title="Gym and rest days" right={`${n0(before(gymDay.kcalTarget))} → ${n0(after(gymDay.kcalTarget))} kcal`} rightColor={C.text} />
            {runDay ? (
              <>
                <Sep />
                <ListRow title="Run days" right={`${n0(before(runDay.kcalTarget))} → ${n0(after(runDay.kcalTarget))} kcal`} rightColor={C.text} />
              </>
            ) : null}
            <Sep />
            <ListRow title="Protein" right={`Stays ${gymDay.proteinTarget} g`} />
          </>
        )}
        {output.review.explanation && change !== 0 ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
            <T k="small" color={C.muted}>
              {output.review.explanation}
            </T>
          </View>
        ) : null}
      </Card>
      {appliedNow ? <Tag text={decided ? 'Applied' : 'Applied automatically · turn on Ask before applying in Rules'} color={C.accent} /> : null}
      {decided && !decided.accepted ? <Tag text="Kept current targets" color={C.muted} /> : null}
    </Screen>
  );
}
