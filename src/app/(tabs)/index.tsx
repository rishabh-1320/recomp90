import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { RUN_WARMUP, SLOT_INFO, getExercise, weekStart, WEEKDAY_NAMES, addDays, type MealSlot } from '@/engine';
import { getFlag, setFlag, getSets, today } from '@/data/repo';
import { addToMeal, logMeal, makeEntry, planEntries } from '@/data/food';
import { backupStatus, type BackupStatus } from '@/integrations/autobackup';
import { useToday, type TodayData } from '@/state/today';
import { proteinTopUp } from '@/state/foodTips';
import { RUN_NAME, easyPace, newBests } from '@/state/stats';
import { Btn, Card, ErrorState, Hero, ListRow, Loading, Meter, Screen, Sheet, StatusPill, T, TimeRow, TopBar, WeekStrip } from '@/ui/kit';
import { C, F } from '@/ui/theme';
import { clock, hhmmToMin, longDate, pace } from '@/ui/format';

const DEFAULT_EASY_PACE = 7 + 10 / 60;

export default function TodayScreen() {
  const t = useToday();
  const [backup, setBackup] = useState<BackupStatus | null>(null);
  const [weeklyDone, setWeeklyDone] = useState(true);
  const [activeInfo, setActiveInfo] = useState<{ done: number; total: number; line: string } | null>(null);
  const [runGuide, setRunGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const db = t.db;
  const activeId = t.engine.active?.id ?? null;

  useFocusEffect(
    useCallback(() => {
      (async () => {
        if (!(await getFlag(db, 'welcomeDone'))) {
          const any = await db.getFirstAsync<{ n: number }>('SELECT (SELECT COUNT(*) FROM sessions) + (SELECT COUNT(*) FROM check_ins) + (SELECT COUNT(*) FROM meal_logs) AS n');
          if ((any?.n ?? 0) > 0) await setFlag(db, 'welcomeDone', '1');
          else {
            router.replace('/welcome');
            return;
          }
        }
        setBackup(await backupStatus(db));
        setWeeklyDone(!!(await getFlag(db, `weekly:${weekStart(today())}`)));
        if (activeId) {
          const sets = await getSets(db, activeId);
          const ords = [...new Set(sets.map((s) => s.ord))];
          const doneEx = ords.filter((o) => sets.filter((s) => s.ord === o).every((s) => s.done)).length;
          const cur = sets.find((s) => !s.done);
          const curRows = cur ? sets.filter((s) => s.ord === cur.ord) : [];
          setActiveInfo({ done: doneEx, total: ords.length, line: cur ? `${getExercise(cur.exercise_id).name} · set ${cur.set_no} of ${curRows.length}` : 'All sets done. Finish to save.' });
        } else setActiveInfo(null);
      })();
    }, [db, activeId]),
  );

  if (t.engine.error) return <ErrorState message={t.engine.error} onRetry={t.engine.refresh} />;
  if (!t.ready) return <Loading />;

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await t.reload();
      await t.engine.refresh();
    } finally {
      setBusy(false);
    }
  };
  const logSlot = (slot: string) => {
    const m = t.plan.meals.find((x) => x.slot === slot);
    if (!m) return;
    return act(() => logMeal(db, t.date, m.slot, planEntries(t.date, m), 'planned', m.item.id));
  };

  const pill = t.active ? 'Training now' : t.dayNo <= 7 && t.output.programWeek <= 1 ? 'Baseline week' : t.kind === 'gym' ? 'Gym day' : t.kind === 'run' ? 'Run day' : 'Rest day';
  const pillColor = t.kind === 'run' ? C.blue : t.kind === 'rest' ? C.violet : C.tealLight;

  return (
    <Screen tabs>
      <TopBar over={longDate(t.date)} title={`Day ${Math.max(1, t.dayNo)}`} pill={pill} pillColor={pillColor} onPill={() => router.push('/adjust')} />

      {backup?.supported && (backup.state === 'failed' || backup.state === 'stale') ? (
        <ListRow icon="warn" iconColor={C.red} title={backup.state === 'failed' ? 'Backup failed' : 'Backup is overdue'} sub="Tap to fix. Your data lives only on this phone." onPress={() => router.push('/backup')} />
      ) : null}

      <TodayHero t={t} weeklyDone={weeklyDone} activeInfo={activeInfo} busy={busy} logSlot={logSlot} act={act} openRunGuide={() => setRunGuide(true)} />

      {t.kind === 'rest' && !weeklyDone && t.input.sessions.length ? <LastWeek t={t} /> : null}
      {t.dayNo <= 7 && t.output.programWeek <= 1 ? <BaselineWeek t={t} /> : null}

      <Card title={t.kind === 'run' ? "Today's targets · run day" : "Today's targets"} link="Food" onLink={() => router.push('/food')}>
        <Meter label="Protein" value={Math.round(t.intake.protein)} target={t.plan.proteinTarget} unit="g" color={C.accent} />
        <Meter label="Calories" value={Math.round(t.intake.kcal)} target={t.plan.targetKcal} unit="kcal" color={C.violet} />
        <Meter label="Water" value={Math.round(t.waterL * 10) / 10} target={t.waterTarget} unit="L" color={C.blue} fmt={(v) => v.toFixed(1)} />
      </Card>

      <DayClock t={t} />

      <Sheet visible={runGuide} onClose={() => setRunGuide(false)} title="How to run it" sub="Easy pace: you can talk in full sentences." footer={<Btn title="Got it" onPress={() => setRunGuide(false)} />}>
        <T k="label">3-minute warm-up</T>
        {RUN_WARMUP.map((w, i) => (
          <T key={w} k="small">
            {i + 1}. {w}
          </T>
        ))}
        <T k="label">During the run</T>
        <T k="small">Keep it easy. If you can’t talk, slow down or walk 1 minute. Run-walk counts as a full run.</T>
        <T k="small">Stop if you feel sharp shin, knee or foot pain. Log it after.</T>
      </Sheet>
    </Screen>
  );
}

function TodayHero({ t, weeklyDone, activeInfo, busy, logSlot, act, openRunGuide }: { t: TodayData; weeklyDone: boolean; activeInfo: { done: number; total: number; line: string } | null; busy: boolean; logSlot: (s: string) => unknown; act: (fn: () => Promise<unknown>) => Promise<void>; openRunGuide: () => void }) {
  const { input, output, day, kind, nowMin } = t;
  const gymEnd = hhmmToMin(input.profile.gymEnd);
  const gymStart = hhmmToMin(input.profile.gymStart);

  if (output.paused) {
    return (
      <Hero tone="warn" eyebrow="Training paused" title="Rest and recover" sub={output.paused.reason}>
        <Btn title="Adjust today" onPress={() => router.push('/adjust')} style={{ alignSelf: 'flex-start' }} />
      </Hero>
    );
  }

  // Workout running: resume bar on top.
  if (t.active) {
    const st = new Date(t.active.started_at);
    const mins = Math.max(1, (nowMin - (st.getHours() * 60 + st.getMinutes()) + 1440) % 1440);
    const plan = t.active.plan ? JSON.parse(t.active.plan) : null;
    return (
      <Hero eyebrow={`In progress · ${mins} min`} title={plan?.name ?? 'Workout'} sub={activeInfo?.line}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Btn title="Resume workout" onPress={() => router.push({ pathname: '/workout/[id]', params: { id: t.active!.id } })} />
          {activeInfo ? (
            <Text style={{ fontFamily: F.head, fontSize: 22, color: C.text }}>
              {activeInfo.done}/{activeInfo.total}
              <Text style={{ fontFamily: F.body, fontSize: 13, color: C.muted }}> done</Text>
            </Text>
          ) : null}
        </View>
      </Hero>
    );
  }

  // Baseline week, day 1 style.
  if (t.dayNo <= 7 && output.programWeek <= 1 && kind === 'gym' && day.session && !t.sessionToday) {
    return (
      <Hero eyebrow="Week 1 · finding your numbers" title={`Test session ${day.session.templateId}`} sub="Light loads. We find your working weights today.">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn title="Start" onPress={() => router.push({ pathname: '/workout/preview', params: { date: t.date } })} />
          <Btn kind="secondary" title="Why a test week?" onPress={() => router.push('/rules')} />
        </View>
      </Hero>
    );
  }

  // Monday rest: weekly check-in due.
  if (kind === 'rest' && !weeklyDone && t.dayNo > 7) {
    return (
      <Hero eyebrow="Due today · 2 min" title="Weekly check-in" sub="Weigh in, measure your waist, and set next week.">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn title="Start check-in" onPress={() => router.push('/weekly')} />
          <Btn kind="secondary" title="Later" onPress={() => act(() => setFlag(t.db, `weekly:${weekStart(t.date)}`, 'later'))} />
        </View>
      </Hero>
    );
  }

  // Evening: close the day.
  const remainingMeals = t.plan.meals.filter((m) => !t.food.logs.some((l) => l.slot === m.slot) && hhmmToMin(SLOT_INFO[m.slot].time) > nowMin);
  const projected = t.intake.protein + remainingMeals.reduce((a, m) => a + m.protein, 0);
  if (nowMin >= 21 * 60) {
    const gap = Math.round(t.plan.proteinTarget - projected);
    const top = proteinTopUp(gap, t.built.mode);
    return (
      <Hero eyebrow={`Close the day · ${clock(nowMin, true)}`} title={top ? `${gap} g protein short` : 'Day on target'} sub={top ? `Add ${top.label} to finish the day on target.` : 'Protein and calories are in range. Log anything you missed, then rest.'}>
        {top ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn title={`Add ${top.food.id === 'whey' ? 'whey' : 'curd'}`} disabled={busy} onPress={() => act(() => addToMeal(t.db, t.date, 'extra', [makeEntry(t.date, 'extra', top.food, top.amount, top.unit)], null))} />
            <Btn kind="secondary" title="Skip" onPress={() => router.push('/day-log')} />
          </View>
        ) : (
          <Btn title="See day log" onPress={() => router.push('/day-log')} style={{ alignSelf: 'flex-start' }} />
        )}
      </Hero>
    );
  }

  // Gym day.
  if (kind === 'gym' && day.session) {
    const done = !!t.sessionToday || day.status === 'done';
    if (done) {
      const s = t.sessionToday;
      const bests = s ? newBests(input, s).length : 0;
      const shake = t.plan.meals.find((m) => m.slot === 'postGym');
      const shakeLogged = t.food.logs.some((l) => l.slot === 'postGym');
      const nextMeal = t.next?.kind === 'meal' ? t.plan.meals.find((m) => m.slot === t.next!.slot) : null;
      const focus = shake && !shakeLogged ? shake : nextMeal;
      return (
        <Hero
          eyebrow={`Done${s?.durationMin ? ` · ${s.durationMin} min` : ''}${bests ? ` · ${bests} personal best${bests > 1 ? 's' : ''}` : ''}`}
          title={focus ? SLOT_INFO[focus.slot].label : 'Workout done'}
          sub={focus ? (focus.slot === 'postGym' ? `${focus.item.name}. ${Math.round(focus.protein)} g protein for recovery.` : focus.item.name) : 'Eat to plan and rest well.'}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {focus ? <Btn title="Log it" disabled={busy} onPress={() => logSlot(focus.slot)} /> : null}
            {s ? <Btn kind={focus ? 'secondary' : 'primary'} title="Workout summary" onPress={() => router.push({ pathname: '/workout/summary', params: { id: s.id } })} /> : null}
          </View>
        </Hero>
      );
    }
    if (nowMin > gymEnd + 30) {
      return (
        <Hero tone="warn" eyebrow={`${clock(gymStart)}–${clock(gymEnd, true)} passed · not logged`} title={`${day.session.name} missed?`} sub="Train tonight, swap with a run, or skip. The week reshuffles safely.">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn title="Adjust my day" onPress={() => router.push('/adjust')} />
            <Btn kind="secondary" title="Log after" onPress={() => router.push({ pathname: '/workout/after', params: { date: t.date } })} />
          </View>
        </Hero>
      );
    }
    const preGym = t.plan.meals.find((m) => m.slot === 'preGym');
    const preLogged = t.food.logs.some((l) => l.slot === 'preGym');
    if (preGym && !preLogged && nowMin < gymStart) {
      return (
        <Hero eyebrow={`Next · ${SLOT_INFO.preGym.time}`} title="Pre-gym snack" sub={`${preGym.item.name}, 45 min before training`} value={Math.round(preGym.kcal)} unit="kcal">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn title="Log it" disabled={busy} onPress={() => logSlot('preGym')} />
            <Btn kind="secondary" title="Swap" onPress={() => router.push({ pathname: '/food/meal', params: { date: t.date, slot: 'preGym' } })} />
          </View>
        </Hero>
      );
    }
    return (
      <Hero eyebrow={`Next · ${clock(gymStart, true)}`} title={day.session.name} sub={`${day.session.estimatedMinutes} min · ${day.session.exercises.length} exercises`}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn title="Start workout" onPress={() => router.push({ pathname: '/workout/preview', params: { date: t.date } })} />
          <Btn kind="secondary" title="Log after" onPress={() => router.push({ pathname: '/workout/after', params: { date: t.date } })} />
        </View>
      </Hero>
    );
  }

  // Run day.
  if (kind === 'run' && day.run && !t.runToday) {
    const p = easyPace(input.runs, addDays(t.date, -28), t.date) ?? DEFAULT_EASY_PACE;
    const mins = Math.round((day.run.distanceKm * p) / 5) * 5;
    return (
      <Hero eyebrow="Next · 7:00 AM" title={`${RUN_NAME[day.run.runType]}, ${mins} min`} sub={`${day.run.runType === 'tempo' ? 'Comfortably hard: short sentences only.' : 'Easy pace: you can talk in full sentences.'} About ${pace(day.run.runType === 'tempo' ? p - 0.75 : p)} per km. ${day.run.distanceKm} km.`}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn title="Log run" onPress={() => router.push({ pathname: '/run-log', params: { date: t.date, type: day.run!.runType, km: String(day.run!.distanceKm) } })} />
          <Btn kind="secondary" title="How to run it" onPress={openRunGuide} />
        </View>
      </Hero>
    );
  }

  // Default: next meal on the day clock.
  const n = t.next;
  if (n?.kind === 'checkin') {
    return (
      <Hero eyebrow="Next · 20 seconds" title="Morning check-in" sub="Sleep, soreness and energy. Sets today’s plan.">
        <Btn title="Start check-in" onPress={() => router.push('/check-in')} style={{ alignSelf: 'flex-start' }} />
      </Hero>
    );
  }
  const meal = n?.kind === 'meal' ? t.plan.meals.find((m) => m.slot === n.slot) : null;
  if (meal) {
    return (
      <Hero eyebrow={`Next · ${SLOT_INFO[meal.slot].time}`} title={SLOT_INFO[meal.slot].label} sub={meal.item.name} value={Math.round(meal.kcal)} unit="kcal">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn title="Log it" disabled={busy} onPress={() => logSlot(meal.slot as MealSlot)} />
          <Btn kind="secondary" title="Swap" onPress={() => router.push({ pathname: '/food/meal', params: { date: t.date, slot: meal.slot } })} />
        </View>
      </Hero>
    );
  }
  return (
    <Hero eyebrow={kind === 'run' ? 'Run logged' : 'Rest day'} title="All caught up" sub="Everything due so far is logged.">
      <Btn title="See day log" onPress={() => router.push('/day-log')} style={{ alignSelf: 'flex-start' }} />
    </Hero>
  );
}

function DayClock({ t }: { t: TodayData }) {
  const items = t.items.filter((i) => i.kind !== 'checkin' || !i.done);
  const ni = t.next ? items.findIndex((i) => i.key === t.next!.key) : items.length - 1;
  const from = Math.max(0, Math.min(ni - 1, items.length - 4));
  const shown = items.slice(from, from + 4);
  const open = (i: (typeof items)[number]) => {
    if (i.kind === 'meal' && i.slot) router.push({ pathname: '/food/meal', params: { date: t.date, slot: i.slot } });
    else if (i.kind === 'workout') router.push(t.active ? { pathname: '/workout/[id]', params: { id: t.active.id } } : i.done && t.sessionToday ? { pathname: '/workout/summary', params: { id: t.sessionToday.id } } : { pathname: '/workout/preview', params: { date: t.date } });
    else if (i.kind === 'run') router.push({ pathname: '/run-log', params: { date: t.date } });
    else if (i.kind === 'checkin') router.push('/check-in');
    else router.push('/day-log');
  };
  return (
    <Card title="Today" link="Day log" onLink={() => router.push('/day-log')} pad={false}>
      <View>
        {shown.map((i, k) => (
          <TimeRow
            key={i.key}
            time={clock(i.min)}
            title={i.title}
            sub={i.sub}
            state={i.done ? 'done' : i.skipped ? 'skipped' : t.next?.key === i.key ? 'now' : 'open'}
            right={i.done ? 'Logged' : i.skipped ? 'Skipped' : undefined}
            rightColor={i.done ? C.accent : C.red}
            onPress={() => open(i)}
            last={k === shown.length - 1}
          />
        ))}
      </View>
    </Card>
  );
}

function LastWeek({ t }: { t: TodayData }) {
  const ws = weekStart(t.date);
  const from = addDays(ws, -7);
  const to = addDays(ws, -1);
  const gymDone = t.input.sessions.filter((s) => s.date >= from && s.date <= to).length;
  const runsDone = t.input.runs.filter((r) => r.date >= from && r.date <= to).length;
  const gymPlan = t.input.profile.weekLayout.filter((d) => d.kind === 'gym').length;
  const runPlan = t.input.profile.weekLayout.filter((d) => d.kind === 'run').length;
  const proteinDays = t.input.checkIns.filter((c) => c.date >= from && c.date <= to && (c.proteinG ?? 0) >= t.plan.proteinTarget * 0.95).length;
  const pct = Math.round(((gymDone + runsDone + proteinDays) / Math.max(1, gymPlan + runPlan + 7)) * 100);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  return (
    <>
      <Card title="Last week" link={`${pct}% on plan`}>
        <Meter label="Gym sessions" value={gymDone} target={gymPlan} unit="done" color={C.accent} />
        <Meter label="Runs" value={runsDone} target={runPlan} unit="done" color={C.blue} />
        <Meter label="Protein target hit" value={proteinDays} target={7} unit="days" color={C.violet} />
      </Card>
      <Card title={`Week ${t.output.programWeek} ahead`}>
        <WeekStrip
          days={days.map((d) => {
            const slot = t.input.profile.weekLayout[new Date(d + 'T00:00:00Z').getUTCDay()];
            return { key: d, top: WEEKDAY_NAMES[new Date(d + 'T00:00:00Z').getUTCDay()], bottom: slot.kind === 'gym' ? 'Gym' : slot.kind === 'run' ? (slot.runType === 'long' ? 'Long' : 'Run') : 'Rest', today: d === t.date };
          })}
        />
      </Card>
    </>
  );
}

function BaselineWeek({ t }: { t: TodayData }) {
  const rows = t.output.week.filter((d) => d.date >= t.date).slice(0, 6);
  return (
    <Card title="This week you will" pad={false}>
      {rows.map((d) => (
        <ListRow
          key={d.date}
          icon={d.slot.kind === 'gym' ? 'train' : d.slot.kind === 'run' ? 'run' : 'scale'}
          title={`${WEEKDAY_NAMES[d.weekday]} · ${d.slot.kind === 'gym' ? `Gym test ${d.slot.templateId}` : d.slot.kind === 'run' ? 'Run test' : 'Rest'}`}
          sub={d.slot.kind === 'gym' ? 'Working weights' : d.slot.kind === 'run' ? '20 min easy' : d.weekday === 1 ? 'First weigh-in · starts your trend' : 'Recover'}
          chevron={false}
        />
      ))}
      <View style={{ paddingHorizontal: 20, paddingBottom: 10 }}>
        <StatusPill text="Light loads all week" />
      </View>
    </Card>
  );
}
