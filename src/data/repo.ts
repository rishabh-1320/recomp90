import type { SQLiteDatabase } from 'expo-sqlite';
import {
  DEFAULT_PARAMS,
  defaultProfile,
  toLocalISO,
  type DailyCheckIn,
  type EngineInput,
  type ISODate,
  type Measurement,
  type PlannedSession,
  type Profile,
  type ReadinessInputs,
  type RunLog,
  type SessionLog,
  type SessionMode,
  type TemplateId,
  type TunableParams,
  type WaterEvent,
  type Decision,
  type DayOverride,
  ENGINE_VERSION,
  buildDayMeals,
  estimateIntake,
  intakeFromDailyAnswer,
  type DietMode,
  type MealLog,
  type MealSlot,
  type MealStatus,
  type Goal,
} from '@/engine';

export type Variant = 'live' | 'after';

export interface SetRow {
  id: number;
  session_id: string;
  exercise_id: string;
  slot_exercise_id: string;
  ord: number;
  set_no: number;
  weight_kg: number;
  reps: number;
  rir: number | null;
  done: number;
  form_flag: number;
  pain_flag: number;
  swapped_from: string | null;
  warmup: number;
  logged_at: string | null;
  failure_test?: number;
  predicted_reps?: number | null;
}

export interface SessionRow {
  id: string;
  date: string;
  template_id: string | null;
  mode: string;
  variant: Variant;
  status: 'in_progress' | 'completed';
  plan: string | null;
  readiness: string | null;
  session_rpe: number | null;
  duration_min: number | null;
  started_at: string;
  completed_at: string | null;
  notes: string | null;
}

export const today = (): ISODate => toLocalISO(new Date());
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// ---------- key/value: profile & params ----------

export async function getKv<T>(db: SQLiteDatabase, key: string): Promise<T | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row ? (JSON.parse(row.value) as T) : null;
}

export async function setKv(db: SQLiteDatabase, key: string, value: unknown): Promise<void> {
  await db.runAsync('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
}

export async function getProfile(db: SQLiteDatabase): Promise<Profile> {
  const p = await getKv<Profile>(db, 'profile');
  if (p) return p;
  const fresh = defaultProfile(today());
  await setKv(db, 'profile', fresh);
  return fresh;
}

export async function saveProfile(db: SQLiteDatabase, p: Profile): Promise<void> {
  await setKv(db, 'profile', p);
}

export async function getParams(db: SQLiteDatabase): Promise<TunableParams> {
  const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM param_versions ORDER BY version DESC LIMIT 1');
  if (row) return { ...DEFAULT_PARAMS, ...(JSON.parse(row.data) as TunableParams) };
  await saveParams(db, DEFAULT_PARAMS, 'initial');
  return DEFAULT_PARAMS;
}

/** Every change writes a new version; nothing is overwritten (rollback = new version). */
export async function saveParams(db: SQLiteDatabase, p: TunableParams, reason: string): Promise<TunableParams> {
  const row = await db.getFirstAsync<{ v: number | null }>('SELECT MAX(version) AS v FROM param_versions');
  const version = (row?.v ?? 0) + 1;
  const next = { ...p, version };
  await db.runAsync('INSERT INTO param_versions (version, created_at, reason, data) VALUES (?, ?, ?, ?)', version, new Date().toISOString(), reason, JSON.stringify(next));
  return next;
}

export async function listParamVersions(db: SQLiteDatabase) {
  return db.getAllAsync<{ version: number; created_at: string; reason: string }>('SELECT version, created_at, reason FROM param_versions ORDER BY version DESC');
}

export async function getFlag(db: SQLiteDatabase, key: string): Promise<string | null> {
  return getKv<string>(db, `flag:${key}`);
}
export async function setFlag(db: SQLiteDatabase, key: string, value: string | null): Promise<void> {
  if (value == null) await db.runAsync('DELETE FROM kv WHERE key = ?', `flag:${key}`);
  else await setKv(db, `flag:${key}`, value);
}

export async function getOverrides(db: SQLiteDatabase): Promise<Record<ISODate, DayOverride>> {
  return (await getKv<Record<ISODate, DayOverride>>(db, 'dayOverrides')) ?? {};
}

export async function setOverrides(db: SQLiteDatabase, patch: Record<ISODate, DayOverride | null>): Promise<void> {
  const cur = await getOverrides(db);
  for (const [d, o] of Object.entries(patch)) {
    if (o) cur[d] = o;
    else delete cur[d];
  }
  await setKv(db, 'dayOverrides', cur);
}

// ---------- sessions & sets ----------

export async function getSession(db: SQLiteDatabase, id: string): Promise<SessionRow | null> {
  return db.getFirstAsync<SessionRow>('SELECT * FROM sessions WHERE id = ?', id);
}

export async function getSets(db: SQLiteDatabase, sessionId: string): Promise<SetRow[]> {
  return db.getAllAsync<SetRow>('SELECT * FROM set_logs WHERE session_id = ? ORDER BY ord, set_no', sessionId);
}

export async function activeSession(db: SQLiteDatabase): Promise<SessionRow | null> {
  return db.getFirstAsync<SessionRow>("SELECT * FROM sessions WHERE status = 'in_progress' ORDER BY started_at DESC LIMIT 1");
}

/**
 * Start a workout from a plan. Live: sets start not-done. After: sets start
 * done and prefilled with the prescription so only differences need editing.
 */
export async function startSession(db: SQLiteDatabase, plan: PlannedSession, variant: Variant, readiness?: ReadinessInputs): Promise<string> {
  const id = uid();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO sessions (id, date, template_id, mode, variant, status, plan, readiness, started_at) VALUES (?, ?, ?, ?, ?, 'in_progress', ?, ?, ?)`,
      id,
      plan.date,
      plan.templateId,
      plan.mode,
      variant,
      JSON.stringify(plan),
      readiness ? JSON.stringify(readiness) : null,
      new Date().toISOString(),
    );
    let ord = 0;
    for (const ex of plan.exercises) {
      for (let i = 0; i < ex.sets; i++) {
        await db.runAsync(
          `INSERT INTO set_logs (session_id, exercise_id, slot_exercise_id, ord, set_no, weight_kg, reps, rir, done) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          ex.exerciseId,
          ex.slotExerciseId,
          ord,
          i + 1,
          ex.loadKg ?? 0,
          ex.targetReps,
          variant === 'after' ? ex.targetRir : null,
          variant === 'after' ? 1 : 0,
        );
      }
      ord++;
    }
  });
  return id;
}

export async function updateSet(db: SQLiteDatabase, id: number, patch: Partial<Pick<SetRow, 'weight_kg' | 'reps' | 'rir' | 'done' | 'form_flag' | 'pain_flag'>>): Promise<void> {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (!keys.length) return;
  const sql = `UPDATE set_logs SET ${keys.map((k) => `${k} = ?`).join(', ')}${patch.done ? ", logged_at = datetime('now')" : ''} WHERE id = ?`;
  await db.runAsync(sql, ...keys.map((k) => patch[k] as number | null), id);
}

export async function addSet(db: SQLiteDatabase, sessionId: string, from: SetRow, done: boolean): Promise<void> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT MAX(set_no) AS n FROM set_logs WHERE session_id = ? AND ord = ?', sessionId, from.ord);
  await db.runAsync(
    `INSERT INTO set_logs (session_id, exercise_id, slot_exercise_id, ord, set_no, weight_kg, reps, rir, done, swapped_from) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    sessionId,
    from.exercise_id,
    from.slot_exercise_id,
    from.ord,
    (row?.n ?? 0) + 1,
    from.weight_kg,
    from.reps,
    from.rir,
    done ? 1 : 0,
    from.swapped_from,
  );
}

export async function deleteSet(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM set_logs WHERE id = ?', id);
}

/** Swap the exercise for all remaining (or all, in after-mode) sets at this position. */
export async function swapExercise(db: SQLiteDatabase, sessionId: string, ord: number, newExerciseId: string, loadKg: number, reps: number, onlyNotDone: boolean): Promise<void> {
  await db.runAsync(
    `UPDATE set_logs SET swapped_from = COALESCE(swapped_from, exercise_id), exercise_id = ?, weight_kg = ?, reps = ? WHERE session_id = ? AND ord = ?${onlyNotDone ? ' AND done = 0' : ''}`,
    newExerciseId,
    loadKg,
    reps,
    sessionId,
    ord,
  );
}

export async function completeSession(db: SQLiteDatabase, id: string, args: { sessionRpe: number; durationMin: number; notes?: string }): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM set_logs WHERE session_id = ? AND done = 0', id);
    await db.runAsync(
      `UPDATE sessions SET status = 'completed', session_rpe = ?, duration_min = ?, notes = COALESCE(?, notes), completed_at = ? WHERE id = ?`,
      args.sessionRpe,
      args.durationMin,
      args.notes ?? null,
      new Date().toISOString(),
      id,
    );
  });
}

export async function setSessionNote(db: SQLiteDatabase, id: string, note: string): Promise<void> {
  await db.runAsync('UPDATE sessions SET notes = ? WHERE id = ?', note.trim() || null, id);
}

/** Move an exercise block to a new position (swaps ord values). */
export async function moveExercise(db: SQLiteDatabase, sessionId: string, fromOrd: number, toOrd: number): Promise<void> {
  if (fromOrd === toOrd) return;
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE set_logs SET ord = -1 WHERE session_id = ? AND ord = ?', sessionId, fromOrd);
    await db.runAsync('UPDATE set_logs SET ord = ? WHERE session_id = ? AND ord = ?', fromOrd, sessionId, toOrd);
    await db.runAsync('UPDATE set_logs SET ord = ? WHERE session_id = ? AND ord = -1', toOrd, sessionId);
  });
}

/** Add a new exercise at the end of a session. */
export async function addExerciseToSession(db: SQLiteDatabase, sessionId: string, exerciseId: string, sets: number, reps: number, weightKg: number): Promise<void> {
  const row = await db.getFirstAsync<{ n: number | null }>('SELECT MAX(ord) AS n FROM set_logs WHERE session_id = ?', sessionId);
  const ord = (row?.n ?? -1) + 1;
  for (let i = 0; i < sets; i++) {
    await db.runAsync(
      `INSERT INTO set_logs (session_id, exercise_id, slot_exercise_id, ord, set_no, weight_kg, reps, rir, done) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0)`,
      sessionId,
      exerciseId,
      exerciseId,
      ord,
      i + 1,
      weightKg,
      reps,
    );
  }
}

export async function deleteSets(db: SQLiteDatabase, ids: number[]): Promise<void> {
  for (const id of ids) await db.runAsync('DELETE FROM set_logs WHERE id = ?', id);
}

export async function discardSession(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM set_logs WHERE session_id = ?', id);
  await db.runAsync('DELETE FROM sessions WHERE id = ?', id);
}

export async function completedSessions(db: SQLiteDatabase): Promise<SessionLog[]> {
  const rows = await db.getAllAsync<SessionRow>("SELECT * FROM sessions WHERE status = 'completed' ORDER BY date");
  const sets = await db.getAllAsync<SetRow>(
    "SELECT s.* FROM set_logs s JOIN sessions x ON x.id = s.session_id WHERE x.status = 'completed' AND s.done = 1 ORDER BY s.ord, s.set_no",
  );
  const bySession = new Map<string, SetRow[]>();
  for (const s of sets) {
    const arr = bySession.get(s.session_id) ?? [];
    arr.push(s);
    bySession.set(s.session_id, arr);
  }
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    templateId: (r.template_id as TemplateId) ?? null,
    mode: r.mode as SessionMode,
    readiness: r.readiness ? JSON.parse(r.readiness) : undefined,
    sessionRpe: r.session_rpe ?? undefined,
    durationMin: r.duration_min ?? undefined,
    loggedLive: r.variant === 'live',
    notes: r.notes ?? undefined,
    sets: (bySession.get(r.id) ?? []).map((s) => ({
      exerciseId: s.exercise_id,
      setNo: s.set_no,
      weightKg: s.weight_kg,
      reps: s.reps,
      rir: s.rir,
      formFlag: !!s.form_flag,
      painFlag: !!s.pain_flag,
      swappedFrom: s.swapped_from ?? undefined,
      warmup: !!s.warmup,
      failureTest: !!s.failure_test,
      predictedReps: s.predicted_reps ?? undefined,
    })),
  }));
}

// ---------- runs ----------

export async function saveRun(db: SQLiteDatabase, r: Omit<RunLog, 'id'> & { id?: string }): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO runs (id, date, run_type, distance_km, duration_min, rpe, legs_feel, pain, walk_breaks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    r.id ?? uid(),
    r.date,
    r.runType,
    r.distanceKm,
    r.durationMin,
    r.rpe ?? null,
    r.legsFeel ?? null,
    r.pain ? JSON.stringify(r.pain) : null,
    r.walkBreaks ? 1 : 0,
  );
}

export async function allRuns(db: SQLiteDatabase): Promise<RunLog[]> {
  const rows = await db.getAllAsync<{ id: string; date: string; run_type: string; distance_km: number; duration_min: number; rpe: number | null; legs_feel: string | null; pain: string | null; walk_breaks: number }>(
    'SELECT * FROM runs ORDER BY date',
  );
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    runType: r.run_type as RunLog['runType'],
    distanceKm: r.distance_km,
    durationMin: r.duration_min,
    rpe: r.rpe ?? undefined,
    legsFeel: (r.legs_feel as RunLog['legsFeel']) ?? undefined,
    pain: r.pain ? JSON.parse(r.pain) : undefined,
    walkBreaks: !!r.walk_breaks,
  }));
}

export async function deleteRun(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM runs WHERE id = ?', id);
}

// ---------- check-ins, measurements, events ----------

export async function getCheckIn(db: SQLiteDatabase, date: ISODate): Promise<DailyCheckIn | null> {
  const r = await db.getFirstAsync<{ data: string }>('SELECT data FROM check_ins WHERE date = ?', date);
  return r ? JSON.parse(r.data) : null;
}

/** Merge into the day's check-in. */
export async function saveCheckIn(db: SQLiteDatabase, c: DailyCheckIn): Promise<void> {
  const prev = (await getCheckIn(db, c.date)) ?? { date: c.date };
  const merged = { ...prev, ...c };
  await db.runAsync('INSERT OR REPLACE INTO check_ins (date, data) VALUES (?, ?)', c.date, JSON.stringify(merged));
}

export async function allCheckIns(db: SQLiteDatabase): Promise<DailyCheckIn[]> {
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM check_ins ORDER BY date');
  return rows.map((r) => JSON.parse(r.data));
}

export async function saveMeasurement(db: SQLiteDatabase, m: Measurement): Promise<void> {
  const prev = await db.getFirstAsync<{ data: string }>('SELECT data FROM measurements WHERE date = ?', m.date);
  const merged = { ...(prev ? JSON.parse(prev.data) : {}), ...m };
  await db.runAsync('INSERT OR REPLACE INTO measurements (date, data) VALUES (?, ?)', m.date, JSON.stringify(merged));
}

export async function allMeasurements(db: SQLiteDatabase): Promise<Measurement[]> {
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM measurements ORDER BY date');
  return rows.map((r) => JSON.parse(r.data));
}

export async function addWaterEvent(db: SQLiteDatabase, e: WaterEvent): Promise<void> {
  await db.runAsync('INSERT INTO water_events (date, kind) VALUES (?, ?)', e.date, e.kind);
}

export async function allWaterEvents(db: SQLiteDatabase): Promise<WaterEvent[]> {
  return db.getAllAsync<WaterEvent>('SELECT date, kind FROM water_events ORDER BY date');
}

// ---------- nutrition ----------

export interface DayNutrition {
  mode?: DietMode;
  dinnerOut?: boolean;
  choices?: Partial<Record<MealSlot, string>>;
  creatine?: boolean;
  waterL?: number;
  fibreOk?: boolean;
  /** Minimum logging mode: one answer for the day. */
  answer?: 'yes' | 'mostly' | 'no';
  /** Filled in afterwards (story F13): a guess, counted at lower weight. */
  guess?: 'plan' | 'more' | 'less';
  /** Supplement ids ticked today. */
  supps?: string[];
}

export async function getDayNutrition(db: SQLiteDatabase, date: ISODate): Promise<DayNutrition> {
  const r = await db.getFirstAsync<{ data: string }>('SELECT data FROM day_nutrition WHERE date = ?', date);
  return r ? JSON.parse(r.data) : {};
}

export async function saveDayNutrition(db: SQLiteDatabase, date: ISODate, patch: DayNutrition): Promise<DayNutrition> {
  const next = { ...(await getDayNutrition(db, date)), ...patch };
  await db.runAsync('INSERT OR REPLACE INTO day_nutrition (date, data) VALUES (?, ?)', date, JSON.stringify(next));
  return next;
}

interface MealRow {
  id: number;
  date: string;
  slot: string;
  item_id: string | null;
  status: MealStatus;
  kcal: number | null;
  protein: number | null;
  exact?: number;
}

const toLog = (r: MealRow): MealLog & { id: number } => ({
  id: r.id,
  date: r.date,
  slot: r.slot as MealLog['slot'],
  itemId: r.item_id,
  status: r.status,
  kcal: r.kcal ?? undefined,
  protein: r.protein ?? undefined,
  exact: !!r.exact,
});

export async function getMealLogs(db: SQLiteDatabase, date: ISODate): Promise<(MealLog & { id: number })[]> {
  return (await db.getAllAsync<MealRow>('SELECT * FROM meal_logs WHERE date = ? ORDER BY id', date)).map(toLog);
}

/** One log per main slot (replaces any earlier status for that slot). kcal overrides item value (e.g. dinner-out lunch trim). */
export async function setMealStatus(db: SQLiteDatabase, date: ISODate, slot: MealSlot | 'addon', itemId: string, status: MealStatus | null, kcal?: number): Promise<void> {
  await db.runAsync('DELETE FROM meal_logs WHERE date = ? AND slot = ?', date, slot);
  if (status) await db.runAsync('INSERT INTO meal_logs (date, slot, item_id, status, kcal) VALUES (?, ?, ?, ?, ?)', date, slot, itemId, status, kcal ?? null);
}

export async function addExtra(db: SQLiteDatabase, date: ISODate, itemId: string | null, kcal?: number, protein?: number): Promise<void> {
  await db.runAsync("INSERT INTO meal_logs (date, slot, item_id, status, kcal, protein) VALUES (?, 'extra', ?, 'planned', ?, ?)", date, itemId, kcal ?? null, protein ?? null);
}

export async function deleteMealLog(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM meal_logs WHERE id = ?', id);
}

/** Fold meal logs into each day's check-in so the energy model and adherence rules can use them. */
async function mergeIntake(db: SQLiteDatabase, checkIns: DailyCheckIn[], profile: Profile): Promise<DailyCheckIn[]> {
  const rows = await db.getAllAsync<MealRow>('SELECT * FROM meal_logs ORDER BY date, id');
  const days = await db.getAllAsync<{ date: string; data: string }>('SELECT date, data FROM day_nutrition');
  const byDate = new Map<string, MealLog[]>();
  for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), toLog(r)]);
  const answers = new Map(days.map((d) => [d.date, JSON.parse(d.data) as DayNutrition]));
  const out = new Map(checkIns.map((c) => [c.date, { ...c }]));
  const dates = new Set([...byDate.keys(), ...[...answers.entries()].filter(([, v]) => v.answer || v.guess).map(([k]) => k)]);
  for (const date of dates) {
    const logs = byDate.get(date) ?? [];
    let est = logs.length ? estimateIntake(logs) : null;
    const dn = answers.get(date);
    if ((!est || !est.complete) && (dn?.answer || dn?.guess)) {
      const plan = buildDayMeals({ date, mode: dn.mode ?? profile.dietMode ?? 'eggetarian', targetKcal: 0, proteinTarget: profile.proteinTargetG, runDay: false, dinnerOut: !!dn.dinnerOut, week1Ramp: false, programWeek: 99, choices: dn.choices });
      if (dn.guess) {
        const delta = dn.guess === 'more' ? 400 : dn.guess === 'less' ? -400 : 0;
        // A guess counts at lower weight: adherence pulled toward 0.5.
        est = { kcal: plan.plannedKcal + delta, protein: Math.round(plan.plannedProtein * (dn.guess === 'less' ? 0.85 : 1)), loggedSlots: 6, complete: true, adherence: dn.guess === 'plan' ? 0.75 : 0.5 };
      } else if (dn.answer) {
        est = intakeFromDailyAnswer(dn.answer, plan) ?? est;
      }
    }
    if (!est) continue;
    const c = out.get(date) ?? { date };
    if (est.complete) c.intakeKcal = est.kcal;
    c.proteinG = est.protein;
    if (est.adherence != null) c.mealAdherence = est.adherence;
    out.set(date, c);
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- decisions ----------

export async function recordDecisions(db: SQLiteDatabase, decisions: Decision[], paramVersion: number): Promise<void> {
  for (const d of decisions) {
    await db.runAsync(
      'INSERT OR IGNORE INTO decisions (date, rule_id, tier, explanation, target, param_version, engine_version) VALUES (?, ?, ?, ?, ?, ?, ?)',
      d.date,
      d.ruleId,
      d.tier,
      d.explanation,
      d.target ?? '',
      paramVersion,
      ENGINE_VERSION,
    );
  }
}

export async function recentDecisions(db: SQLiteDatabase, limit = 50) {
  return db.getAllAsync<{ id: number; date: string; rule_id: string; tier: number; explanation: string; target: string | null }>('SELECT id, date, rule_id, tier, explanation, target FROM decisions ORDER BY date DESC, id DESC LIMIT ?', limit);
}

export async function deleteDecision(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM decisions WHERE id = ?', id);
}

// ---------- engine input ----------

export async function loadEngineInput(db: SQLiteDatabase, date: ISODate = today()): Promise<EngineInput> {
  const [profile, params, sessions, runs, checkIns, measurements, waterEvents, dayOverrides] = await Promise.all([
    getProfile(db),
    getParams(db),
    completedSessions(db),
    allRuns(db),
    allCheckIns(db),
    allMeasurements(db),
    allWaterEvents(db),
    getOverrides(db),
  ]);
  const merged = await mergeIntake(db, checkIns, profile);
  return { today: date, profile, params, sessions, runs, checkIns: merged, measurements, waterEvents, dayOverrides };
}

// ---------- failure-test sets ----------

export async function markFailureTest(db: SQLiteDatabase, id: number, predictedReps: number | null): Promise<void> {
  await db.runAsync('UPDATE set_logs SET failure_test = ?, predicted_reps = ? WHERE id = ?', predictedReps == null ? 0 : 1, predictedReps, id);
}

// ---------- bi-weekly goals ----------

export interface GoalCycleRecord {
  idx: number;
  start: ISODate;
  goals: Goal[];
  /** Ids of goals the user ticked by hand (personal goal). */
  done: string[];
  acceptedAt?: string;
  reviewedAt?: string;
}

export async function getGoalCycle(db: SQLiteDatabase, idx: number): Promise<GoalCycleRecord | null> {
  const r = await db.getFirstAsync<{ data: string }>('SELECT data FROM goal_cycles WHERE idx = ?', idx);
  return r ? JSON.parse(r.data) : null;
}

export async function saveGoalCycle(db: SQLiteDatabase, c: GoalCycleRecord): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO goal_cycles (idx, start, data) VALUES (?, ?, ?)', c.idx, c.start, JSON.stringify(c));
}

export async function getParamsVersion(db: SQLiteDatabase, version: number): Promise<TunableParams | null> {
  const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM param_versions WHERE version = ?', version);
  return row ? { ...DEFAULT_PARAMS, ...(JSON.parse(row.data) as TunableParams) } : null;
}

/** Undo for deleteSet: put the exact row back. */
export async function restoreSet(db: SQLiteDatabase, r: SetRow): Promise<void> {
  await db.runAsync(
    `INSERT INTO set_logs (id, session_id, exercise_id, slot_exercise_id, ord, set_no, weight_kg, reps, rir, done, form_flag, pain_flag, swapped_from, warmup, logged_at, failure_test, predicted_reps)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    r.id, r.session_id, r.exercise_id, r.slot_exercise_id, r.ord, r.set_no, r.weight_kg, r.reps, r.rir, r.done, r.form_flag, r.pain_flag, r.swapped_from, r.warmup, r.logged_at, r.failure_test ?? 0, r.predicted_reps ?? null,
  );
}
