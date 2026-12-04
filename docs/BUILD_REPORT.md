# Poker Life: Zero to Legend — Wave G03 Build Report

**Wave**: G03 — Progressive Discovery, UX Architecture & Ergonomics (Rev 1.0)  
**Date**: 2026-12-04  
**Baseline Reference**: `ClubBoss/poker-life-game`, synced G02 baseline `b52a3744cc9e9e44f60ffc34829e5478694dcaee`

---

## 1. Stage & Atlas Task Status

| Stage | Status | Summary |
| :--- | :---: | :--- |
| **G03-A (Progressive Discovery Core, Recommendation & Diagnostics)** | **DONE** | Implemented a typed, acyclic 11-feature discovery registry (`src/core/discovery/discovery.ts`) with monotonic unlock sync, outgrown-tip auto-skipping (`isMomentAlreadyOutgrown`), and conservative legacy G01/G02 v1 migration (`migratedFromLegacyV1`). Added a single deterministic primary recommendation selector (`src/core/discovery/recommendation.ts`) and a local-only 100-event ring buffer (`src/adapters/diagnostics/localDiagnostics.ts`). |
| **G03-B (World-First Home, Zero-Shift Nav, Quiet Settings & Truthful Art)** | **DONE** | Rebuilt Home around the interactive Smalltown room diorama, compact condition HUD + `ConditionSheet`, direct room-object sheets, and a calm single-recommendation `HomeActionDock` with an `Actions` sheet. Shipped zero-shift progressive `BottomNav` (hidden at minute 0; fixed 4-column `col-start-1..4` grid so `Home` stays at `left: 0px`), quiet `ProfileSettingsSheet`, responsive `TitleScreen`, and truthful Tier 3 sprite mapping (`spriteCatalog.ts`, `MANIFEST.json` v`0.4.0`). |
| **G03-C (Consistent Game-Wide IA & Poker Replay)** | **DONE** | Aligned `WorldScreen` (PNG item previews, Equipped vs Upgrade comparison, non-duplicated Recommended Upgrade, functional Room Zones `Workstation \| Rest \| Atmosphere \| Owned`, contextual Locals), `CharacterScreen` (`Stats \| Skills \| Tactics \| Room Gear`, `Show Details` toggle, collapsible Matchup Guide), `CareerScreen` (Free Practice first, parallel `Practice \| Online \| Live Club` after `poker_cash` unlocks, Cash budget confirmation), and `CompetitionBroadcastView`. |
| **G03-D (CI Gate, 6-Path Sim, Chromium Verification & Docs)** | **DONE** | Added `bun run balance:sim` to `.github/workflows/ci.yml`, expanded Vitest to **43 tests across 7 files**, expanded `scripts/balance-sim.ts` to 6 deterministic scenarios, completed 2-round headless Chromium verification + visual critique-and-fix with **21 screenshots** in `docs/evidence/g03/` (leaving `docs/evidence/g02/` untouched), and authored a `TODO` 5–8 participant Human Playtest Protocol. |

### Atlas Task ID Mapping

| Atlas ID | Status | Implementation Evidence |
| :--- | :---: | :--- |
| `UX-03` / `UX-04` | **DONE** | `src/core/discovery/discovery.ts` (11-feature acyclic DAG, `validateFeatureRegistry()`, `syncDiscoveryState()`, `isMomentAlreadyOutgrown()`, legacy v1 migration) + `src/core/discovery/recommendation.ts` (single strict-priority primary recommendation) + coalesced non-blocking Mentor tips in `HomeScreen.tsx`. |
| `UX-01` / `UX-02` | **DONE** | World-first `HomeScreen.tsx` (`6` visible buttons / `49` words at minute 0 on `393x852`, `0` nav layers at minute 0, `0` tap targets `<40px`), zero-shift 4-column `BottomNav.tsx`, `BottomSheet.tsx` + `ProfileSettingsSheet.tsx`, responsive `TitleScreen.tsx` (`320px`/`375px`/`393px`), `125%` large-text overflow-free layout. |
| `RPG-05` | **DONE** | Consistent IA across `WorldScreen.tsx` (functional zones, Equipped vs Upgrade comparison, non-duplicated featured card), `CharacterScreen.tsx` (`Stats \| Skills \| Tactics \| Room Gear`, `Show Details`, collapsible Matchup Guide), `CareerScreen.tsx` (Free Practice lead, parallel Cash tabs on unlock, single next-unlock teaser), and `CompetitionBroadcastView.tsx`. |
| `ART-01` | **PARTIAL** | All 29 shipped 16-bit RGBA PNGs are mapped truthfully in `src/game/assets/spriteCatalog.ts` and `public/assets/MANIFEST.json` (`0.4.0`), with dedicated Tier 1 & Tier 2 PNGs across all 5 room slots plus dedicated Tier 3 `decor_t3.png`. **Partial disclosure**: 4 Tier 3 items (`chair_velvet_pro`, `desk_studio_oak`, `bed_linen_loft`, `pc_solver_station`) currently share Tier 2 silhouettes with finish tints and an explicit `sharedVisualNote` disclosure in `spriteCatalog.ts` and `WorldScreen.tsx` (no new images were generated in G03). |
| `SAVE-01` | **DONE** | `SAVE_SCHEMA_VERSION = 1` preserved; `src/core/discovery/discovery.ts` + `src/adapters/storage/saveStorage.ts` migrate G01/G02 v1 saves conservatively (`migratedFromLegacyV1: true`) without resetting Cash, activities, gear, or replaying minute-0 onboarding banners. Verified in `tests/unit/g03DiscoveryAndUx.test.ts` and headless Chromium (`21-mature-legacy-save-home-393x852.png`). |
| `SIM-04` | **DONE** | `scripts/balance-sim.ts` expanded to 6 deterministic scenarios (`student_study_first`, `barista_work_live`, `comeback_rest_first_skipped_guidance`, `Post-Cash-Loss Recovery`, `6h Bounded Offline Return + Delivery`, `Zero-Cash Recovery`, plus `Legacy G01/G02 v1 Save Migration`) and wired into `.github/workflows/ci.yml`. |
| `QA-01` | **DONE** | `tests/unit/g03DiscoveryAndUx.test.ts` (10 tests) -> **43/43 Vitest tests passing** across 7 files; `scripts/lint-static.mjs` (`44 src + 7 test files`, 0 issues); `scripts/smoke-browser.mjs` updated for G03 UX metrics, direct Phaser canvas tap, zero-shift nav assertion, reload persistence, local diagnostics verification, and legacy G02 save migration. |
| `PLAY-01` / `SLICE-01` / `REL-01` | **PARTIAL** | All automated local verification, 6-path deterministic balance simulation, and 2-round headless Chromium visual audits passed (`docs/evidence/g03/`). Marked `PARTIAL` strictly because **real-device iOS testing, remote GitHub Actions CI run, and 5–8 participant human playtesting remain `TODO`** (zero fabricated results). |

---

## 2. UX Inventory & Progressive Discovery Architecture

### 11-Feature Monotonic Discovery Registry (`src/core/discovery/discovery.ts`)
Features unlock strictly monotonically via deterministic state predicates and never re-lock once unlocked (`validateFeatureRegistry()` guarantees zero cycles and valid dependencies):
1. `home_room` (minute 0 — starter interactive room + primary work action)
2. `study_desk` (after first Cash gain or starting energy/cash readiness — unlocks Desk study loop)
3. `room_shop` (after first Work/Study milestone or affordable upgrade — unlocks `World` tab)
4. `activity_queue` (once study or work starts — unlocks 1 queued next action)
5. `career_practice` (after first study or milestone — unlocks `Career` tab with Free Practice first)
6. `character_stats` (on first unspent stat point / Career Lv 2 — unlocks `Character` tab)
7. `poker_cash` (after completing first Free Practice match — opens parallel `Online` & `Live Club` tabs)
8. `character_tactics` (after Career Lv 2 or first match — unlocks Tactics / School focus)
9. `locals_directory` (after `room_shop` + first match or reputation progress — unlocks contextual Locals roster)
10. `advanced_activities` (after Study Craft Lv 2 / Career Lv 2 — unlocks Night Bookkeeping & mid-tier study drills)
11. `replay_details` (after completing a match — surfaces Simple/Advanced hand-history toggle cleanly)

### Single Primary Recommendation Priority (`src/core/discovery/recommendation.ts`)
Home displays **one** focused primary CTA inside `HomeActionDock` using a deterministic priority ladder:
1. **Critical recovery**: Zero-cash / exhausted / high-tilt rescue (free `Twilight Walk` or `Rest` / safe `Bike Courier`).
2. **Post-cash-loss recovery**: Calm tilt reset or review after a losing cash session (`post_loss_reset`).
3. **Parallel action during active delivery**: Suggests an immediate study/work step while an ordered upgrade is in transit (e.g., `Delivery on the way 15s · +30 XP Review Hand Ranges`).
4. **First-minute onboarding milestones**: First shift -> first study -> first room upgrade -> first Free Practice match -> first stat point allocation.
5. **Steady-state career loop**: Next highest-value step (claim ready goal, study prerequisite, upgrade room gear while respecting the `$50.00` living reserve, or play a Cash session).

### Coalesced Non-Blocking Moments & Zero-Shift Navigation
- **Coalesced Mentor Tips**: At most one compact, dismissible tip banner appears at a time (`section[aria-label="Mentor tip"]`). Outgrown tips (e.g., suggesting Desk study after `Review Hand Ranges` is already completed) are automatically suppressed by `isMomentAlreadyOutgrown()`.
- **Zero-Shift Progressive `BottomNav`**: Hidden completely at minute 0 (`navLayers: 0`). Once unlocked, tabs mount into fixed `grid-cols-4` slots (`col-start-1` Home, `col-start-2` World, `col-start-3` Career, `col-start-4` Character), guaranteeing `Home` stays anchored at `left: 0px` (`0px` horizontal shift from 2 tabs -> 4 tabs).
- **Quiet Settings & Local Diagnostics**: Save export/backup status, Audio mute, Reset Career, and local-only UX diagnostics (`poker_life_diag_v1`, max 100 events, zero network calls) live inside `ProfileSettingsSheet` opened from the avatar button in `TopStatusBar`.

---

## 3. Measured G02 vs G03 UX & Bundle Delta

### Measured Mobile First-Fold UX Metrics (`393x852` Headless Chromium)

| Metric | G02 Baseline (`docs/evidence/g02/`) | G03 Result (`docs/evidence/g03/`) | Notes |
| :--- | :--- | :--- | :--- |
| **Minute-0 Home Navigation Layers** | `2` (4-tab BottomNav + 5-button room hotspot bar) | **`0`** (BottomNav hidden until unlocked; direct canvas tap) | Eliminates premature tab overload |
| **Minute-0 Home Visible Buttons (`393x852`)** | `15+` (header + 5 hotspot bar + multiple action cards + 4 nav tabs) | **`6`** (`firstFoldButtonCount: 6`) | World-first room + single primary CTA |
| **Minute-0 Home First-Fold Word Count** | `~140+` words across banners, cards, and nav | **`49` words** | Scannable in <3 seconds |
| **Tap Targets Under 40px (Home & Shop)** | Not instrumented | **`0` (`under40TapTargets: []`)** | Verified on both Home & Room Shop |
| **BottomNav `Home` Tab Horizontal Shift** | Static 4-tab bar | **`0px`** (`homeLeft: 0` at 2 tabs -> `0` at 4 tabs) | Fixed 4-column coordinate grid |
| **Horizontal Overflow (`320 / 375 / 393 / 430` + `125%` text)** | Verified on Title (`320/375/393`) | **`false` across all viewports + `125%` root font** | Verified in `smoke-browser.mjs` |
| **Direct Phaser Room Canvas Tap** | Toolbar button required in smoke test | **`roomCanvasTapOpenedSheet: true`** | Opens Desk/Bed/Door contextual sheet |

### Measured Production Bundle Delta (G02 vs G03)

| Asset / Chunk | G02 Baseline | G03 Build (`vite v8.4.1`) | Delta |
| :--- | ---: | ---: | ---: |
| **Initial JS Entry (`index-*.js`)** | `595.15 kB` (`176.50 kB` gzip) | `631.32 kB` (`185.04 kB` gzip) | `+36.17 kB` (`+8.54 kB` gzip — discovery, sheets & diagnostics) |
| **Deferred Phaser Core (`phaser.esm-*.js`)** | `1,367.67 kB` (`357.12 kB` gzip) | `1,367.67 kB` (`357.12 kB` gzip) | `0.00 kB` (lazy-loaded) |
| **Deferred `RoomScene-*.js`** | `32.07 kB` (`11.38 kB` gzip) | `31.22 kB` (`11.18 kB` gzip) | `-0.85 kB` |
| **Deferred `CareerScreen-*.js`** | `31.00 kB` (`7.31 kB` gzip) | `28.65 kB` (`7.06 kB` gzip) | `-2.35 kB` |
| **Deferred `WorldScreen-*.js`** | `21.44 kB` (`4.73 kB` gzip) | `23.69 kB` (`5.13 kB` gzip) | `+2.25 kB` |
| **Deferred `CharacterScreen-*.js`** | `16.21 kB` (`3.25 kB` gzip) | `20.93 kB` (`4.41 kB` gzip) | `+4.72 kB` |
| **Deferred `TableScene-*.js`** | `6.70 kB` (`2.58 kB` gzip) | `6.71 kB` (`2.58 kB` gzip) | `+0.01 kB` |
| **CSS (`index-*.css`)** | `30.98 kB` (`6.97 kB` gzip) | `32.27 kB` (`7.17 kB` gzip) | `+1.29 kB` |

---

## 4. Exact Verification Command Outputs (Local Sandbox)

All commands below were executed directly in `/app/applet` after all final G03 code edits:

1. **Frozen Lockfile Install (`bun install --frozen-lockfile`)**:
   - `bun install v1.4.5 (a7733435c)` — `Checked 196 installs across 309 packages (no changes) [15.00ms]` (**Exit 0**).
2. **Typecheck (`bun run typecheck`)**:
   - `tsc --noEmit` — **0 errors** (**Exit 0**).
3. **Static Lint (`bun run lint`)**:
   - `Static lint passed: 44 src files + 7 test files checked (0 issues).` (**Exit 0**).
4. **Unit & Integration Tests (`bun run test`)**:
   - `tests/integration/fullCareerLoop.test.ts` (1 test) — **PASS**
   - `tests/unit/coreInvariants.test.ts` (9 tests) — **PASS**
   - `tests/unit/g01Hardening.test.ts` (6 tests) — **PASS**
   - `tests/unit/g02TrustAndClock.test.ts` (6 tests) — **PASS**
   - `tests/unit/g02CatalogAndBalance.test.ts` (6 tests) — **PASS**
   - `tests/unit/g03DiscoveryAndUx.test.ts` (10 tests) — **PASS**
   - `tests/unit/pokerEngine.test.ts` (5 tests) — **PASS**
   - **Total**: `7 passed (7)`, `43 passed (43)` in `987ms` (**Exit 0**).
5. **6-Path Deterministic Balance & Discovery Simulation (`bun run balance:sim`)**:
   - `student_study_first` (25m): `$140.00 -> $754.90` (`min $51.00`), Career Lv 10, Rep 85, Study Craft Lv 2, Night Bookkeeping UNLOCKED, Discovery `11/11`, first upgrade `13s`, first match `133s`, 7 sessions, 5 upgrades, 6 goals claimed, `Reserve Breached: false | Softlocked: false`.
   - `barista_work_live` (25m): `$190.00 -> $63.32` (`min $50.32`), Career Lv 10, Rep 78, Study Craft Lv 2, Night Bookkeeping UNLOCKED, Discovery `11/11`, first upgrade `13s`, first match `159s`, 7 sessions, 3 upgrades, 6 goals claimed, `Reserve Breached: false | Softlocked: false`.
   - `comeback_rest_first_skipped_guidance` (25m): `$165.00 -> $51.79` (`min $50.00`), Career Lv 10, Rep 77, Study Craft Lv 2, Night Bookkeeping UNLOCKED, Discovery `11/11`, first upgrade `13s`, first match `138s`, 7 sessions, 3 upgrades, 6 goals claimed, `Reserve Breached: false | Softlocked: false`.
   - `Post-Cash-Loss Recovery`: `ok=true, rec=post_loss_reset, endTilt=0, endCash=$134.46`.
   - `6h Bounded Offline Return + Delivery`: `ok=true, installed=true, summary=true, endCash=$187.23`.
   - `Zero-Cash Recovery ($0 / 6 Energy / 75 Tilt)`: `recovered=true, endCash=$60.00, endEnergy=48, endTilt=0`.
   - `Legacy G01/G02 v1 Save Migration`: `ok=true, schema=v1, unlocked=11, goals=goal_first_work, goal_first_study, goal_first_match`.
   - `All 6 G03 multi-path balance, discovery & anti-softlock invariants PASSED.` (**Exit 0**).
6. **Production Build (`bun run build`)**:
   - `vite v8.4.1` — `✓ built in 1.13s`, `1706 modules transformed`, entry `631.32 kB` (`185.04 kB` gzip) (**Exit 0**).
7. **Reference Exposure Audit**:
   - `test ! -d dist/assets/aistudio` — **PASS (`DIST_AISTUDIO_EXCLUDED=true`, Exit 0)**.
8. **Headless Chromium E2E Smoke & UX Audit (`bun run smoke:browser`, Round 2)**:
   - Title viewports: `393x852` (`overflowX: false, ctaVisible: true, ctaBottom: 705`), `375x667` (`overflowX: false, ctaVisible: true, ctaBottom: 605`), `320x568` (`overflowX: false, ctaVisible: true, ctaBottom: 557`).
   - Minute-0 Home (`393x852`): `canvasOk: true`, `overflowX: false`, `visibleButtonCount: 6`, `firstFoldButtonCount: 6`, `under40TapTargets: []`, `navLayers: 0`, `firstFoldWordCount: 49`, `bottomNavAtMinute0: 0`.
   - Responsive & Accessibility: `home320Overflow: false`, `home430Overflow: false`, `largeTextOverflow: false` (`125%`).
   - Interactions & Zero-Shift Nav: `actionsSheetVisible: 1`, `roomCanvasTapOpenedSheet: true`, `navAfterWork: { count: 2, homeLeft: 0, labels: ["Home", "World"] }`, `navAfterStudy: { count: 4, homeLeft: 0, labels: ["Home", "World", "Career", "Character +3"] }`.
   - Shop (`393x852`): `overflowX: false`, `visibleButtonCount: 17`, `firstFoldButtonCount: 16`, `under40TapTargets: []`, `navLayers: 2`, `firstFoldWordCount: 128`.
   - Delivery Parallel Recommendation: `"Delivery on the way 15s · +30 XP Review Hand Ranges Actions Room Shop"`.
   - Career Post-Practice: `cashTabsAfterPractice: 3` (`Practice | Online | Live Club`).
   - Reload & Diagnostics: `navAfterReload: 4`, `diagCount: 19`.
   - Mature Legacy G02 v1 Save Migration: `legacyNavCount: 4`, `legacyHasWelcomeBanner: 0`.
   - Integrity: `brokenImgs: []`, `errors: []`, `failedRequests: []` (**Exit 0**).

---

## 5. Browser Audit Critique & Round 2 Defect Fixes

During Round 1 headless Chromium inspection, six concrete performance, functional, and visual defects were discovered and resolved before Round 2 verification:

| Defect Found in Round 1 | Root Cause | Fix Applied | Round 2 Verification |
| :--- | :--- | :--- | :--- |
| **BottomSheet focus/scroll-lock thrashing + `backdrop-blur` freeze over live 60fps Phaser canvas** | `BottomSheet.tsx` included inline `onClose` in `useEffect` deps (re-running every 500ms tick), and `backdrop-blur` over a WebGL/canvas element stalled headless Chromium compositor frames. | Stored `onClose` in `onCloseRef` (`useEffect(..., [open])`) and replaced `backdrop-blur` with crisp opaque/translucent twilight scrims (`bg-[#09080F]/78`). | Instant sheet transitions and screenshots; zero focus flicker. |
| **Non-existent study IDs in `RoomObjectSheet` & `AllActionsSheet`** | Referenced `'study_hand_review'` and `'study_live_tells'` instead of real catalog IDs. | Corrected to `'study_pot_odds'`, `'study_table_notes'`, `'study_pressure_drills'`, `'study_live_etiquette'` and calmed secondary `Start` buttons. | All Desk/Actions starts execute real catalog activities cleanly. |
| **Stale `"Your desk is ready for study"` mentor tip persisted after finishing `Review Hand Ranges`** | Discovery moments stayed queued even after the player already completed the action being introduced. | Added `isMomentAlreadyOutgrown()` in `src/core/discovery/discovery.ts` and marked `study_desk` / `activity_queue` seen upon completion in `gameStore.ts`. | Verified gone in `12-home-post-unlock-393x852.png` and `19-home-upgraded-393x852.png`. |
| **Action Dock header truncated on 393px / 125% text (`"Next step · Upgrade y..."`)** | Verbose `contextLabel` + `metaLine` overflowed single-line header beside CTA. | Tightened `contextLabel` and `metaLine` strings in `src/core/discovery/recommendation.ts`. | Verified clean zero-truncation fit in `04`, `07`, `12`, and `19`. |
| **Featured `Ergonomic Studio Chair` duplicated right below in `Workstation` zone** | `WorldScreen.tsx` rendered the recommended upgrade card and also kept the same item in the first filtered list slot. | Filtered the featured item out of the duplicate zone card when already shown at top of `WorldScreen.tsx`. | Verified single clear listing in `13-world-shop-393x852.png`. |
| **Singular/plural grammar bug (`"Spend +6 stat point"`)** | Hardcoded singular `"point"` in `CharacterScreen.tsx`. | Pluralized cleanly (`point` vs `points`). | Verified in `17-character-stats-393x852.png`. |

### Shareable Evidence Screenshots (`docs/evidence/g03/` — 21 files; `docs/evidence/g02/` untouched)
- `01-title-393x852.png`, `02-title-375x667.png`, `03-title-320x568.png` — Responsive room-led Title screens (`ctaVisible: true`, `0` horizontal overflow).
- `04-home-minute0-393x852.png`, `05-home-minute0-320x568.png`, `06-home-minute0-430x932.png` — Minute-0 world-first Home across portrait widths (`BottomNav` hidden, `6` buttons, `49` words).
- `07-home-large-text-125pct-393x852.png` — Accessibility check at `125%` root font size (`0` horizontal overflow).
- `08-home-actions-sheet-393x852.png` — `AllActionsSheet` calm activity picker.
- `09-profile-settings-sheet-393x852.png` — Quiet `ProfileSettingsSheet` (audio, backup, local diagnostics, reset).
- `10-home-room-object-sheet-393x852.png` — Contextual `RoomObjectSheet` opened via direct Phaser canvas click.
- `11-home-active-shift-393x852.png` — Off-home active Barista shift vignette with live progress dock.
- `12-home-post-unlock-393x852.png` — Post-study Home with zero-shift progressive `BottomNav` (`4` tabs, `Home` anchored at `left: 0px`).
- `13-world-shop-393x852.png` — Room Shop with PNG thumbnails, Equipped vs Upgrade comparison, non-duplicated Recommended Upgrade, and Room Zones.
- `14-career-practice-393x852.png` — Career screen leading with Free Practice before Cash tables unlock.
- `15-poker-replay-table-393x852.png` — Lazy-loaded Phaser poker replay table (`Simple` / `Advanced` feed).
- `16-career-cash-unlocked-393x852.png` — Career screen post-Practice with parallel `Practice | Online | Live Club` tabs.
- `17-character-stats-393x852.png` — Character Stats view with `Show Details` toggle and fixed pluralization.
- `18-character-tactics-393x852.png` — Character Tactics view with school selection and collapsible Matchup Guide.
- `19-home-upgraded-393x852.png` — Home with installed room upgrades and parallel delivery recommendation.
- `20-desktop-1440x900.png` — Centered mobile-portrait frame on desktop.
- `21-mature-legacy-save-home-393x852.png` — Loaded mature G02 v1 save migrated into G03 (`4` tabs visible, `0` replayed minute-0 banners).

---

## 6. Human Playtest Protocol (`TODO` — Not Executed Yet)

> **Honest Disclosure**: Zero human playtest sessions have been run yet. No participant metrics, completion times, or quotes are fabricated below. Execute this protocol before G04 tuning.

- **Status**: `TODO`
- **Target Sample**: **5–8 participants** (mix of 3–4 casual mobile/idle players unfamiliar with NLHE terminology and 2–4 players familiar with poker or management RPGs) on personal mobile phones (iOS Safari + Android Chrome) in portrait orientation.
- **Session Format**: 20-minute unassisted first-time playtest (think-aloud) + 5-minute structured debrief; record screen + audio and export the local-only `poker_life_diag_v1` JSON from `ProfileSettingsSheet`.
- **Core Tasks & Pass Criteria (`TODO`)**:
  1. **Minute 0–2 Orientation**: Start a career and begin a first activity without moderator hints. *Target*: >=80% start within 30s without asking what to tap.
  2. **Minute 2–5 Room Interaction**: Tap furniture directly in the room, complete a Study session, and discover `Room Shop`. *Target*: >=80% find the Desk or Room Shop without confusion.
  3. **Minute 5–10 First Upgrade & Delivery**: Purchase a Tier 2 upgrade while understanding the `$50.00` living reserve protection and notice the item arrive in the room. *Target*: 0 participants believe the reserve is a bug.
  4. **Minute 10–15 First Poker Match & Progression**: Play Free Practice, read the replay outcome, spend stat points in `Character`, and unlock Cash tables (`Online` / `Live Club`). *Target*: >=75% accurately explain one effect of upgrading a stat or gear item.
  5. **Recovery & Ergonomics Check**: Inspect one-handed thumb comfort, text legibility at system Dynamic Type / large font, and clarity of `Profile & Settings`.
- **Metrics to Capture from Real Participants (`TODO`)**: Time to first shift, time to first study, time to first upgrade, time to first practice match, mis-tap count, abandoned-sheet count, self-reported clarity rating (1–5), and verbatim confusion notes.

---

## 7. Honest Environment & Asset Disclosures

- **Truthful Tier 3 Art Coverage (`PARTIAL`)**: All 29 shipped PNGs in `public/assets/sprites/` are static local build assets (zero runtime generative APIs, zero copied third-party artwork). Tier 1 and Tier 2 have dedicated PNGs for all 5 room slots, and Tier 3 has a dedicated `decor_t3.png`. The other 4 Tier 3 items (`chair_velvet_pro`, `desk_studio_oak`, `bed_linen_loft`, `pc_solver_station`) honestly reuse Tier 2 silhouettes with subtle finish differentiation and an explicit `sharedVisualNote` in `spriteCatalog.ts`, `WorldScreen.tsx`, and `MANIFEST.json` (`0.4.0`).
- **Reference Exclusion**: `public/assets/aistudio/` remains in the workspace strictly as design reference and is stripped automatically from `dist/assets/aistudio/` on every build (`DIST_AISTUDIO_EXCLUDED=true`).
- **Local vs Remote & Real-Device Verification**:
  - All frozen-lockfile install, typecheck, lint, 43-test Vitest, 6-path `balance:sim`, production build, and headless Chromium checks passed **locally** in this environment; remote GitHub Actions CI has **not** been triggered from this sandbox.
  - Browser verification ran in **headless Chromium**, not on physical iPhone Safari, Android Chrome, or Capacitor WKWebView.
  - Progression and discovery pacing were verified by deterministic simulation (`scripts/balance-sim.ts`), **not** real human playtesting (`TODO` above).

---

## 8. Ranked Next Tasks for G04 (Not Started)

1. **Execute 5–8 Participant Human Playtest & Telemetry Review**: Run the `TODO` protocol above on real mobile devices, analyze exported local diagnostics, and tune first-15-minute pacing, tip cadence, and copy.
2. **Dedicated Tier 3 Furniture Silhouettes & Subtle Micro-Animation**: Add dedicated static PNG art for the 4 remaining Tier 3 items (`chair_t3`, `desk_t3`, `bed_t3`, `pc_t3`) and subtle multi-frame room micro-life (aquarium fish, warm desk lamp glow, typing pose cadence).
3. **Chapter 2 Harbor City & Mid-Career Progression**: Introduce a second city hub, higher-stakes online/live rooms, rival rematch arcs, and mid-career housing upgrades integrated into the G03 progressive discovery registry.
4. **Isolated MTT / SNG Tournament Engine & 9-Max Tables**: Build separate tournament buy-in/blind/payout accounting and 9-max table layouts while keeping the deterministic Cash NLHE core untouched.
5. **Capacitor iOS Packaging, Full Localization Extraction & Physical Device Profiling**: Move remaining UI copy into `src/content/locales/en.ts`, package for iOS WKWebView, and measure real-device touch ergonomics, background clock resume, memory, and battery/thermal budgets.
