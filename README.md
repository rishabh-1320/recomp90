# Recomp90

Personal Android training coach. On-device only: no login, no server, no backend.

- **Engine** (`src/engine`): pure TypeScript. Logs + profile + knowledge in, plan + decisions out. No UI or storage code. Spec: the "Recomp engine design" doc (Revision 2) and the Recomp90 PRD.
- **Data** (`src/data`): one SQLite database (`expo-sqlite`), versioned engine settings, JSON export/import.
- **App** (`src/app`): Expo Router screens.

## What works now (Phase 1)

- Today screen: readiness tap, today's session or run, nutrition target, coach notes.
- Two gym loggers with equal weight:
  - **Live**: set-by-set, prefilled ghost values, +/- steppers, RIR chips, wall-clock rest timer with haptic, keep-screen-awake toggle, superset-aware rest.
  - **After workout**: every set prefilled as planned and marked done; edit only what differed.
  - Both auto-save every change (crash / lock resume), 1-tap busy-gym swaps (Tier 1 / Tier 2), pain triage that flags the joint and auto-swaps for 2 weeks, plate calculator, barbell ramp-up sets.
- Express 35-min mode, Week 1 assessment prescriptions, missed-session rescheduler (skip or move, no back-to-back gym days), evening fallback check.
- Train tab (this week), Progress tab (e1RM trends, weight trend, weekly hard sets vs targets, load), Coach tab (profile, logging mode, versioned engine settings, water-weight events, link to Backup & restore, decision log).
- Daily check-in (weight, sleep, readiness, energy, soreness, tags, medical red-flag pause) and run log (distance, time, effort, legs, pain).

## Engine rules implemented

Double progression (+2.5 kg upper / +5 kg lower), micro-progression when a jump is > 7.5% of the load, e1RM re-basing capped at +10%, back-off after failed sets, RIR bias correction, readiness score (Green/Yellow/Red adjustments), sleep-debt cap, program-week drift (needs 2+ gym sessions), 4+1 blocks with planned and early deloads, gap step-backs, session time budget with priority fill order, adaptive TDEE with 3-week baseline and water-event freeze, body-composition signal, 10% run progression with pain and missed-long-run rules.

## Phase 2 (nutrition)

- Food tab (design v4): labelled Protein / Calories / Fibre meters, meal rows with their items and Logged / Changed / Skipped, 1-tap "+ Log" as planned. Meal screen: per-item ± portions, Swap for similar (same calories, Only today / Always), add an item, Ate less, Skipped. Add food: ~140 Indian foods in household units (katori, roti, piece, scoop, plate) with gram equivalents, search incl. Hindi names, Home / Restaurant / Packaged / My meals tabs, recent foods, live macros, several foods per save. Recipes (My meals) with per-serving macros. Eating out by cuisine with best picks and Light / Normal / Heavy estimates. Water in 250 ml glasses, supplement ticks, evening protein-gap suggestion, food history (14 days), fill a missed day with a guess (counts half), "Why these?" targets, diet mode for Today / This week / Always.
- Plan-relative intake feeds the adaptive TDEE model; meal adherence gates calorie cuts.
- 4-week body composition review (weight, waist, strength) adjusts calories ±150 kcal.
- Run log warns when weekly distance jumps more than 10%.

## Phase 3 (goals, coaching, integrations)

- Bi-weekly goals: 3 proposed (performance, habit, body) sized ~70% likely, easier/harder/drop, one personal goal, progress bars on Today, review card for the last cycle.
- Plateau breaker on Progress: 3-week swap, paused reps, or sleep/protein audit.
- Disliked exercises: "always use" swap; swaps list with undo.
- Weekly self-tuning of minutes-per-set and RIR correction (shrunk, capped, versioned, rollback in Coach). To-failure calibration sets in the live logger.
- Lighter week shape (low adherence), 2-week diet break (offered after 12 weeks in deficit).
- Measurements (waist, chest, arm, thigh, hips, scale metrics), benchmarks (push-ups, pull-ups, assist, 5 km, dead hang), local progress photos, Day 1 vs now, pull-up assist countdown.
- Reminders (PRD schedule, editable times). Backup: nightly or weekly JSON file to a picked folder (background task + catch-up on app open), keeps 8 plus 8 weekly copies, every attempt in a backup log with plain-words failure reasons, Back up now, share a file, Android Auto Backup to the Google account. Restore: welcome screen on fresh install (Get started / I have a backup), pick from the backup folder or any file, preview counts, restore in 4 parts, safety copy before restore (undo), done screen with what to reconnect.
- Health Connect (Android): steps, sleep, resting HR, scale weight, runs. Manual entries always win.

Out of scope for now: voice/AI assistant.

## Develop

```bash
npm install
npm test            # engine tests (vitest)
npm run typecheck
npx expo lint
npx expo start      # needs a development build (native modules)
```

## Build an APK

Cloud (needs a free Expo account):

```bash
npx eas-cli@latest build -p android --profile preview
```

Local (needs Android SDK + JDK 21):

```bash
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
```
