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

async function getKv<T>(db: SQLiteDatabase, key: string): Promise<T | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row ? (JSON.parse(row.value) as T) : null;
}

async function setKv(db: SQLiteDatabase, key: string, value: unknown): Promise<void> {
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
      `UPDATE sessions SET status = 'completed', session_rpe = ?, duration_min = ?, notes = ?, completed_at = ? WHERE id = ?`,
      args.sessionRpe,
      args.durationMin,
      args.notes ?? null,
      new Date().toISOString(),
      id,
    );
  });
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
  await db.runAsync('INSERT OR REPLACE INTO measurements (date, data) VALUES (?, ?)', m.date, JSON.stringify(m));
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
  return db.getAllAsync<{ date: string; rule_id: string; tier: number; explanation: string }>('SELECT date, rule_id, tier, explanation FROM decisions ORDER BY id DESC LIMIT ?', limit);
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
  return { today: date, profile, params, sessions, runs, checkIns, measurements, waterEvents, dayOverrides };
}
