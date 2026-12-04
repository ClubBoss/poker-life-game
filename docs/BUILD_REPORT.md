# Poker Life: Zero to Legend — Wave G04 Build Report

**Wave:** G04 — Living World, Meaningful Idle Progression & Competition R&D (Rev `2026-12-04`)  
**Date:** 2026-12-04  
**Baseline Reference:** `ClubBoss/poker-life-game` baseline `fb3134a783626481156055af8c9aecbed7dcc0ee` *(note: local sandbox workspace contains no `.git` directory; verified directly against latest files in `/app/applet`)*

---

## 1. Per-Lane Delivery & Atlas Status

| Lane | Status | Summary |
| :--- | :---: | :--- |
| **G04-A (`UX-02` — Agency Separation, Queue & Persistent Progress)** | **DONE** | Separated character activity from player camera/agency (`roomCameraMode: 'room' | 'follow'`, view-only, never mutates sim state/clock/RNG/ledger). Room stays visible and interactive by default while Alex is off-home (hero sprite hidden while away, never duplicated). Added persistent docked `<ActiveActivityBar />` across all tabs (`Home`, `World`, `Career`, `Character`) showing real units, credited-vs-expected rewards, `Follow`/`My Room` toggle, and quiet `Stop`. Added visible `Up Next` queue strip on Home, explicit full-queue slot replacement (`replaceQueuedActivity`), truthful stopped-queue revalidation notices (live + offline), reconciled `CompletedActivityReceipt` across queued auto-starts, and pure `selectBusyManagementRecommendation` guaranteeing `>= 3` distinct busy options (`Plan`, `Upgrade`, `Goals`, etc.) without a mandatory `More Actions` funnel. |
| **G04-B (`UX-06` — Incremental Depth, Busy Upgrades, Goals & Field Notes)** | **DONE** | Added minute-0 accessible `UpgradePreviewSheet` with exact before/after `previewEquipmentInstall` math, spare-Cash savings progress bar (never urges poker), active delivery status, and direct ordering while Alex works (preserving snapshotted wages on running shifts). Added `GoalsSheet` wired directly to `CHAPTER_1_GOALS` / `isGoalAchieved` / `story.claimedGoalIds` with retroactive claims and work/study alternative path (`goal_steady_routine`). Added optional `Per block` / `Per min` yield display in `AllActionsSheet`, distinct installation feedback strip, and optional free `$0 / 0 XP` `FieldNotesSheet`. |
| **G04-C (`SIM-05` — Competition R&D & ADR)** | **`REVIEW`** | Built strictly isolated deterministic event-beat prototype (`src/core/competition/eventCompetitionPrototype.ts`, `event-sim-rd-0.1.0`), 1,000-seed × 9-scenario comparison harness (`scripts/compare-competition-engines.ts`, `bun run compare:sim`), explicitly labeled `$0 / 0 XP / zero save writes` preview (`CompetitionPrototypeSheet` under Profile), and `docs/G04_COMPETITION_ADR.md`. Production `nlhe-1.0.0` and Cash accounting remain 100% untouched pending owner decision. |
| **G04-D (`QA-01` / `BAL-01` — Regression, Balance Sim & Chromium Audit)** | **DONE** | Added `tests/unit/g04AgencyProgressionAndSim.test.ts` (**53/53 Vitest tests across 8 files**), expanded `scripts/balance-sim.ts` to **7 deterministic checks** (adding G04 15m active-idle queue + busy upgrade simulation), ran 2-round headless Chromium verification + visual defect fix pass capturing **21 screenshots** in `docs/evidence/g04/` (leaving `docs/evidence/g02/` and `docs/evidence/g03/` untouched), and updated `README.md` + `docs/BUILD_REPORT.md`. |

### Atlas ID Mapping

| Atlas ID | Status | Implementation Evidence |
| :--- | :---: | :--- |
| `UX-02` | **DONE** | `roomCameraMode` in `gameStore.ts` + `RoomScene.ts` (hero hidden off-home, room hotspots remain clickable), sticky `<ActiveActivityBar />` in `App.tsx`, visible `Up Next` queue + busy management dock in `HomeActionDock.tsx`, `selectBusyManagementRecommendation` in `recommendation.ts`, explicit `replaceQueuedActivity` & `stoppedQueueNotice` in `engine.ts`. |
| `UX-06` | **DONE** | `getNextImprovementPreview` in `effects.ts`, `UpgradePreviewSheet.tsx` (minute-0 preview + busy ordering), `GoalsSheet.tsx` + `goal_steady_routine` in `gameCatalog.ts` & `engine.ts`, `Per block` / `Per min` yield toggle in `AllActionsSheet.tsx`, free `$0 / 0 XP` `FieldNotesSheet.tsx`, distinct installation feedback in `HomeScreen.tsx`. |
| `UX-03` / `UX-04` | **DONE** | Preserved G03 11-feature acyclic monotonic discovery registry, unlocking `activity_queue` on the first active shift while preserving fresh-start minimal scope and legacy v1 migration. |
| `SIM-05` | **`REVIEW`** | Isolated `src/core/competition/eventCompetitionPrototype.ts`, `scripts/compare-competition-engines.ts`, `CompetitionPrototypeSheet.tsx`, and `docs/G04_COMPETITION_ADR.md`. Production `nlhe-1.0.0` untouched. |
| `QA-01` / `BAL-01` | **DONE** | `tests/unit/g04AgencyProgressionAndSim.test.ts` (10 new tests -> 53/53 passing), `scripts/balance-sim.ts` (7/7 scenarios passing), 2-round headless Chromium visual audit (`docs/evidence/g04/`, 21 captures, 0 console/page errors, 0 horizontal overflow). |
| `UX-05` / `SIM-06` / `ART-01` (Tier 3) | **DEFERRED / PARTIAL** | Dedicated Tier 3 PNGs for 4 remaining items (`chair_velvet_pro`, `desk_studio_oak`, `bed_linen_loft`, `pc_solver_station`) remain honestly disclosed via `sharedVisualNote`; multi-frame micro-animations (`UX-05`) and separate MTT/9-max tournament accounting (`SIM-06`) deferred to G05+. |
| `PLAY-01` / `REL-01` | **TODO / PARTIAL** | Physical iPhone Safari / WKWebView profiling, remote GitHub Actions CI run, and 5–8 participant human playtest remain `TODO` (never fabricated). |

---

## 2. Exact Local Verification Outputs (Post-Final-Edit)

All checks below ran directly in `/app/applet` after the final Round 2 defect fixes:

1. **Strict Typecheck (`bun run typecheck`)**: `tsc --noEmit` — **0 errors (Exit 0)**.
2. **Static Lint (`bun run lint`)**: `Static lint passed: 50 src files + 8 test files checked (0 issues).` **(Exit 0)**.
3. **Vitest Regression Suite (`bun run test`)**: **8 test files passed (8), 53 tests passed (53)** in `1.34s`:
   - `tests/integration/fullCareerLoop.test.ts` (1)
   - `tests/unit/coreInvariants.test.ts` (9)
   - `tests/unit/g01Hardening.test.ts` (6)
   - `tests/unit/g02TrustAndClock.test.ts` (6)
   - `tests/unit/g02CatalogAndBalance.test.ts` (6)
   - `tests/unit/g03DiscoveryAndUx.test.ts` (10)
   - `tests/unit/g04AgencyProgressionAndSim.test.ts` (10)
   - `tests/unit/pokerEngine.test.ts` (5)
4. **7-Scenario Balance & Active-Idle Simulation (`bun run balance:sim`)**:
   - `student_study_first` (25m): `$140.00 -> $754.90` (`min $51.00`), Career Lv 11, Rep 86, Discovery `11/11`, 5 upgrades, 7 goals claimed, `Reserve Breached: false | Softlocked: false`.
   - `barista_work_live` (25m): `$190.00 -> $63.32` (`min $50.32`), Career Lv 10, Rep 79, Discovery `11/11`, 3 upgrades, 7 goals claimed, `Reserve Breached: false | Softlocked: false`.
   - `comeback_rest_first_skipped_guidance` (25m): `$165.00 -> $51.79` (`min $50.00`), Career Lv 10, Rep 78, Discovery `11/11`, 3 upgrades, 7 goals claimed, `Reserve Breached: false | Softlocked: false`.
   - **G04 Active-Idle Queue & Busy Upgrade (15m)**: `ok=true, upgradesWhileWorking=3, steadyRoutine=true, endCash=$737.26`, goals `goal_first_upgrade, goal_first_work, goal_first_study, goal_steady_routine, goal_study_craft_2`.
   - `Post-Cash-Loss Recovery`: `ok=true, rec=post_loss_reset, endTilt=0, endCash=$134.46`.
   - `6h Bounded Offline Return + Delivery`: `ok=true, installed=true, summary=true, endCash=$187.23`.
   - `Zero-Cash Recovery ($0 / 6 Energy / 75 Tilt)`: `recovered=true, endCash=$60.00, endEnergy=48, endTilt=0`.
   - `Legacy G01/G02 v1 Save Migration`: `ok=true, schema=v1, unlocked=11, goals=goal_first_work, goal_first_study, goal_steady_routine, goal_first_match`.
   - **Result**: `All 7 G04 multi-path balance, active-idle, discovery & anti-softlock invariants PASSED.` **(Exit 0)**.
5. **SIM-05 1,000-Seed Comparison Benchmark (`bun run compare:sim`)**:
   - Determinism (100 seed pairs): `NLHE=PASS, EventPrototype=PASS`; `negStacks=0` across all 9,000 runs per engine.
   - Trained Hero vs Maya: `nlhe-1.0.0` `win=45.9% mean=+2.33 sd=36.99 (0.64ms/s)` vs `event-sim-rd-0.1.0` `win=85.1% mean=+16.22 sd=14.28 (0.028ms/s)`.
   - Strained/Tilted Hero vs Arthur: `nlhe-1.0.0` `win=55.4% mean=+1.67 sd=23.68 (0.89ms/s)` vs `event-sim-rd-0.1.0` `win=18.4% mean=-13.39 sd=14.89 (0.033ms/s)`.
   - Full 9-scenario table & tradeoff analysis documented in `docs/G04_COMPETITION_ADR.md` (Status: **`REVIEW`**).
6. **Production Build (`bun run build`)**: `vite v8.4.1` built cleanly in `986ms`, `1712 modules transformed`, entry `708.52 kB` (`201.07 kB` gzip) **(Exit 0)**.

---

## 3. Round 1 -> Round 2 Headless Chromium Visual Critique & Fixes

All screenshots were captured in headless Chromium via `playwright-cli` against the live restarted dev server (`http://localhost:3000`) and inspected visually via `view_file` (`docs/evidence/g04/`, **21 files**; `docs/evidence/g02/` and `docs/evidence/g03/` untouched). Zero console errors and zero page errors occurred across all runs.

| Severity | Round 1 Defect Observed in Captures | Root Cause | Concrete Fix Applied | Round 2 Verification |
| :---: | :--- | :--- | :--- | :--- |
| **HIGH** | `<ActiveActivityBar />` scrolled underneath `<TopStatusBar />` and visually clipped mid-line (`05`, `10`, `11`, `12`, `13`). | `TopStatusBar` was `sticky top-0` while `ActiveActivityBar` sat outside it in normal scroll flow. | Wrapped `TopStatusBar` + `ActiveActivityBar` inside one unified `sticky top-0 z-30 bg-[#14121C]` stack in `src/App.tsx` and docked `ActiveActivityBar` cleanly below `TopStatusBar`. | Zero clipping across `393x852`, `375x667`, `320x568`, `125%`, and `1440x900` (`r2_01`–`r2_08`). |
| **HIGH** | Busy Home pushed primary CTA & `Plan`/`Upgrade`/`Goals` buttons below the fold on `393x852` (`02`). | Tall multi-line activity bar + 54px room footer caption + 84px empty `Up Next (0/3)` box added ~160px vertical bloat. | Compacted `ActiveActivityBar`, removed bulky room footer caption, capped busy room stage to `max-h-[222px]`, and collapsed empty `Up Next (0/3)` to a crisp 1-line row. | Entire busy loop (status + active bar + room + needs + goal + queue + primary CTA + 3 buttons) fits cleanly above the fold on `393x852` (`r2_01`, `r2_03`) and even at `125%` zoom (`r2_07`). |
| **HIGH** | Duplicate `Follow` / `Follow Alex` toggles & truncated `"Alex at Smalltown Stre..."` floating over room windows (`02`, `03`). | Both `ActiveActivityBar` and `HomeScreen` rendered camera toggles. | Consolidated to one authoritative `Follow` / `My Room` button in `ActiveActivityBar` and replaced top room pills with a single subtle bottom-left tag (`Room open · Tap furniture` / `Following · Corner Cafe`). | Clean unobstructed room artwork and seamless toggle (`r2_01`, `r2_02`). |
| **MEDIUM** | `UpgradePreviewSheet` subtitle truncated (`$50 reserve kept sa...`) and blocked ordering starter gear during shift 1 (`06`). | Overlong subtitle + gating direct order strictly on `shopUnlocked`. | Shortened subtitle to `Spare Cash: $140.00 · $50 kept safe` and allowed direct starter upgrade ordering while an activity is running (`shopUnlocked || state.activeActivity`). | Verified direct chair purchase while Alex works (`r2_03`, parcel visible by door + `11s` chip). |
| **MEDIUM** | `AllActionsSheet` `Per min` mode repeated `+36 Energy` beside `~+180 Energy/min` (`04`) and `FieldNotesSheet` subtitle truncated (`08`). | Redundant stat chip in `Per min` view and long subtitle copy. | Suppressed redundant energy stat when `rateLabel` already displays `Energy/min` and tightened `FieldNotesSheet` subtitle to `Free player guide · $0 · 0 XP (separate from Study)`. | Clean single-line rate metadata and zero subtitle clipping. |

*Minor polish notes recorded for G05 (non-blocking, zero overflow):* At extreme narrow width (`320px`) or `125%` zoom, the location label inside `ActiveActivityBar` (`Corner Cafe`) and long upgrade CTA titles truncate slightly while remaining legible and tappable with `0px` horizontal scroll (`r2_06`, `r2_07`).

### G04 Evidence Index (`docs/evidence/g04/` — 21 files)
- **Round 1 baseline captures (13 files):** `01_home_fresh_393x852.png` through `13_desktop_1440x900.png` (fresh start, busy room, follow mode, Plan/Queue sheet with `Per min`, Upgrade preview, Goals sheet, Field Notes sheet, SIM-05 Lab, and `375x667` / `320x568` / `125%` / `1440x900`).
- **Round 2 verified captures after defect fixes (8 files):** `r2_01_busy_in_room_393x852.png`, `r2_02_busy_follow_mode_393x852.png`, `r2_03_busy_ordered_and_queued_393x852.png`, `r2_04_sim05_lab_result_393x852.png`, `r2_05_busy_375x667.png`, `r2_06_busy_320x568.png`, `r2_07_busy_125pct_393x852.png`, `r2_08_desktop_1440x900.png`.

---

## 4. Human Playtest Protocol (`TODO` — Not Executed Yet)

> **Honest Disclosure:** No human playtests were conducted during G04. Zero participant metrics or quotes are fabricated. Run this protocol before G05 tuning.

- **Status:** `TODO`
- **Participants:** **5–8 players** (half casual mobile/idle players, half poker/RPG players) on real iOS Safari and Android Chrome portrait devices.
- **Session Structure:** 20-minute unassisted session + 5-minute debrief; collect exported local-only diagnostics JSON from `ProfileSettingsSheet`.
- **G04-Specific Tasks & Acceptance Targets (`TODO`):**
  1. **Busy Room Agency (`0–3m`):** Start a first work shift and verify players immediately notice they remain in their room, understand Alex is away, and can toggle `Follow` / `My Room` without confusion. *Target:* >=85% use `Plan`, `Upgrade`, or room furniture during shift 1 without waiting idly.
  2. **Queue & Replacement (`3–7m`):** Add a follow-up action to `Up Next`, watch it auto-start cleanly, and test replacing a full queue slot. *Target:* 0 confusion about why a queued item starts or stops.
  3. **Busy Upgrade & Delivery (`7–12m`):** Inspect `Next Room Improvement`, order a Tier 2 upgrade while working, and confirm the `$50` reserve feels protective rather than buggy. *Target:* >=80% accurately describe what the upgrade changed.
  4. **Goals & Alternative Path (`12–18m`):** Open `Goals`, check `Build a Steady Routine` vs poker paths, and optionally skim `Field Notes`.
  5. **Optional `SIM-05` Feedback (`18–20m`):** Show 2–3 participants both production `nlhe-1.0.0` replay and `Competition Lab (SIM-05 R&D)` preview and record which feels more authentic vs readable.

---

## 5. Honest Remaining Gaps & G05 Recommendations (Not Implemented)

### Explicitly Unfinished / Out of Scope for G04
- **`SIM-05` Production Decision (`REVIEW`):** `event-sim-rd-0.1.0` stays isolated; production `nlhe-1.0.0` and Cash accounting were not altered.
- **Dedicated Tier 3 Art (`PARTIAL`):** 4 Tier 3 items still share Tier 2 silhouettes with honest `sharedVisualNote` disclosure.
- **Deferred Systems:** `UX-05` multi-frame room micro-animations, `SIM-06` MTT/SNG tournament & 9-max tables, Chapter 2 Harbor City, full `locales/en.ts` extraction.
- **External / Real-Device Gates (`TODO`):** Physical iPhone Safari / Capacitor WKWebView profiling, remote GitHub Actions CI run, and 5–8 participant Human Playtest.

### Ranked Recommendations for G05
1. **Owner Decision on `SIM-05` (`docs/G04_COMPETITION_ADR.md`)**: Recommend **Option A (Hybrid Attribution Layer on top of `nlhe-1.0.0`)** so players keep 100% authentic dealt cards while gaining clear coaching attribution (preparation vs. style vs. condition vs. variance).
2. **Execute the 5–8 Participant Human Playtest (`TODO`)**: Validate busy-state retention, first-15m pacing, and queue discoverability on physical phones.
3. **Dedicated Tier 3 Furniture Art & Room Micro-Life (`UX-05`)**: Add dedicated PNGs for `chair_t3`, `desk_t3`, `bed_t3`, `pc_t3` and subtle ambient room animations.
4. **Chapter 2 Harbor City & Isolated Tournament/9-Max Engine (`SIM-06`)**: Expand mid-career progression with strictly separated tournament buy-in/payout accounting.
5. **Physical iOS / WKWebView Profiling & Full Localization Extraction**: Profile battery, background clock resume, and extract remaining inline copy to `src/content/locales/en.ts`.
