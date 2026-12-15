import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * On-device SQLite schema. Logs are append-mostly so past plans can be rebuilt.
 * Migrations run in order using PRAGMA user_version.
 */
const MIGRATIONS: string[] = [
  `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY NOT NULL,
    date TEXT NOT NULL,
    template_id TEXT,
    mode TEXT NOT NULL,
    variant TEXT NOT NULL,             -- 'live' | 'after'
    status TEXT NOT NULL,              -- 'in_progress' | 'completed'
    plan TEXT,                         -- PlannedSession JSON snapshot
    readiness TEXT,                    -- ReadinessInputs JSON
    session_rpe REAL,
    duration_min REAL,
    started_at TEXT NOT NULL,
    completed_at TEXT,
    notes TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date);
  CREATE TABLE IF NOT EXISTS set_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL,
    slot_exercise_id TEXT NOT NULL,
    ord INTEGER NOT NULL,              -- exercise order in session
    set_no INTEGER NOT NULL,
    weight_kg REAL NOT NULL,
    reps INTEGER NOT NULL,
    rir INTEGER,
    done INTEGER NOT NULL DEFAULT 0,
    form_flag INTEGER NOT NULL DEFAULT 0,
    pain_flag INTEGER NOT NULL DEFAULT 0,
    swapped_from TEXT,
    warmup INTEGER NOT NULL DEFAULT 0,
    logged_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_sets_session ON set_logs(session_id);
  CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY NOT NULL,
    date TEXT NOT NULL,
    run_type TEXT NOT NULL,
    distance_km REAL NOT NULL,
    duration_min REAL NOT NULL,
    rpe REAL,
    legs_feel TEXT,
    pain TEXT,
    walk_breaks INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS check_ins (date TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS measurements (date TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS water_events (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, kind TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    rule_id TEXT NOT NULL,
    tier INTEGER NOT NULL,
    explanation TEXT NOT NULL,
    target TEXT,
    param_version INTEGER NOT NULL,
    engine_version TEXT NOT NULL,
    UNIQUE(date, rule_id, target)
  );
  CREATE TABLE IF NOT EXISTS param_versions (
    version INTEGER PRIMARY KEY NOT NULL,
    created_at TEXT NOT NULL,
    reason TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS overrides (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    rule_id TEXT NOT NULL,
    proposed TEXT,
    chosen TEXT,
    reason TEXT
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS meal_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    slot TEXT NOT NULL,                -- meal slot, 'extra' or 'addon'
    item_id TEXT,
    status TEXT NOT NULL,              -- planned | partial | skipped
    kcal REAL,
    protein REAL
  );
  CREATE INDEX IF NOT EXISTS idx_meal_logs_date ON meal_logs(date);
  CREATE TABLE IF NOT EXISTS day_nutrition (
    date TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL                 -- mode, dinnerOut, choices, creatine, waterL, fibreOk, answer
  );
  `,
  // 3: Phase 3 - failure-test calibration sets, bi-weekly goal cycles.
  `
  ALTER TABLE set_logs ADD COLUMN failure_test INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE set_logs ADD COLUMN predicted_reps INTEGER;
  CREATE TABLE IF NOT EXISTS goal_cycles (
    idx INTEGER PRIMARY KEY NOT NULL,
    start TEXT NOT NULL,
    data TEXT NOT NULL                 -- goals[], personal, done{}, reviewedAt
  );
  `,
  // 4: App v2 - item-level food logging, recipes, backup log.
  `
  CREATE TABLE IF NOT EXISTS food_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    slot TEXT NOT NULL,                -- meal slot or 'extra'
    food_id TEXT NOT NULL,
    name TEXT NOT NULL,
    amount REAL NOT NULL,
    unit TEXT NOT NULL,
    grams REAL NOT NULL,
    kcal REAL NOT NULL,
    protein REAL NOT NULL,
    carbs REAL NOT NULL DEFAULT 0,
    fat REAL NOT NULL DEFAULT 0,
    fibre REAL NOT NULL DEFAULT 0,
    kind TEXT NOT NULL DEFAULT 'add',  -- plan | add | estimate
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_food_entries_date ON food_entries(date);
  ALTER TABLE meal_logs ADD COLUMN exact INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS backup_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    kind TEXT NOT NULL,                -- auto | manual | export | restore
    ok INTEGER NOT NULL,
    bytes INTEGER,
    rows INTEGER,
    target TEXT,
    error TEXT
  );
  `,
];

export async function migrate(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let v = row?.user_version ?? 0;
  while (v < MIGRATIONS.length) {
    await db.execAsync(MIGRATIONS[v]);
    v++;
    await db.execAsync(`PRAGMA user_version = ${v}`);
  }
}

export const SCHEMA_VERSION = MIGRATIONS.length;
