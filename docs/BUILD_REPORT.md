# Poker Life: Zero to Legend — Wave G02 Build Report

**Wave**: G02 — Original Art, Living World and First Career Depth (Rev 1.0)  
**Date**: 2026-12-04  
**Baseline Reference**: `ClubBoss/poker-life-game`, main tree `3ee936b8782a201175d825e6accaed6f635224f9` (G01)

---

## 1. Stage & Atlas Task Status

| Stage | Status | Summary |
| :--- | :---: | :--- |
| **G02-A (Trust, Reproducibility & Handoff)** | **DONE** | Reproducible `bun.lock` (`bun install --frozen-lockfile`), strict static analysis (`scripts/lint-static.mjs`), minimal GitHub CI workflow (`.github/workflows/ci.yml`), reproducible headless Chromium smoke runner (`scripts/smoke-browser.mjs`), safe-integer overflow ledger guards, write-time multi-tab lease & future-schema protection, exact telescoping clock unit math, and lazy-loaded Phaser/route bundle splitting (`-70.6%` entry reduction). |
| **G02-B (Original Art & Interactive Living Room)** | **DONE** | Produced and verified **29 local 16-bit RGBA PNG sprites** (`public/assets/sprites/`, indexed in `public/assets/MANIFEST.json`) for the Smalltown isometric room, Tier 1/2/3 furniture slots, hero poses, 4 off-home activity vignettes, and 8 character portraits (Hero + 7 Smalltown regulars), with automatic fallback to `pixelRoomRenderer.ts` and inline SVG portraits. Built interactive 5-hotspot living room (`Desk`, `Bed`, `PC`, `Door`, `Decor`) with contextual drawers and off-home vignette switching. |
| **G02-C (First Career Depth, Balance Sim & Verification)** | **DONE** | Expanded Smalltown catalog (6 new activities with prerequisite gating, 5 Tier 3 room upgrades, 7th rival Clara "Bookshop" Lin + `After-Hours Bookshop (HU)` venue, 2 non-luck-gated Chapter 1 goals), exact-vs-estimate attribute scopes, deterministic 25-minute balance & anti-softlock simulation (`scripts/balance-sim.ts`), 2-round headless Chromium visual & functional verification with shareable evidence screenshots (`docs/evidence/g02/`), and handoff docs. |

### Atlas Task ID Mapping

| Atlas ID | Status | Implementation Evidence |
| :--- | :---: | :--- |
| `CORE-01` / `CORE-02` | **DONE** | `src/core/engine.ts` telescoping cumulative discrete-unit calculation (`awardDiscreteUnitsForActivity`) eliminating fractional rounding drift + prerequisite enforcement (`getActivityRequirementError`); verified in `tests/unit/g02TrustAndClock.test.ts` & `tests/unit/g02CatalogAndBalance.test.ts`. |
| `SAVE-01` | **DONE** | `src/adapters/storage/saveStorage.ts` (`SaveConflictError`, `FutureSchemaError`, `WRITER_LEASE_KEY` write-time verification, mixed old+future schema protection, `SharedInMemoryBacking`) + `src/application/store/gameStore.ts` (`writeGeneration`, `cancelPendingSaves`, `futureSchemaLocked`) + read-only future-schema banner in `TitleScreen.tsx` / `App.tsx`. |
| `QA-01` | **DONE** | `scripts/lint-static.mjs`, `.github/workflows/ci.yml`, `scripts/smoke-browser.mjs`, `tests/unit/g02TrustAndClock.test.ts` (6 tests), `tests/unit/g02CatalogAndBalance.test.ts` (6 tests) — **33/33 Vitest tests passing** across 6 files + 2-round headless Chromium E2E smoke. |
| `ECO-01` / `ECO-02` / `ECO-03` | **DONE** | `src/core/economy/ledger.ts` `Number.isSafeInteger` + `MAX_SAFE_INTEGER` overflow rejection; `$50.00` living reserve upheld across 25-minute balance sim (`min $50.32` / `$51.00`) and `$0 / 6 Energy / 75 Tilt` zero-cash recovery (`recovered=true`, `endCash=$60.00`). |
| `IDLE-01` | **DONE** | Real-time chronological tick loop preserved with zero rounding drift across arbitrary chunk splits (`100ms` vs `1s` vs `50s`) and strict 8-hour offline cap. |
| `ART-01` / `ART-02` / `ART-03` / `ART-04` | **DONE** | 29 static local 16-bit RGBA PNG assets in `public/assets/sprites/` + `public/assets/MANIFEST.json` + `src/game/assets/spriteCatalog.ts` + `RoomScene.ts` (576x448 isometric diorama, modular furniture slots, off-home vignettes) + `NpcPortrait.tsx` (`HeroPortrait` + 7 NPC PNG portraits with automatic SVG fallback). Zero runtime generative APIs. |
| `UX-01` / `UX-02` | **DONE** | Interactive 5-hotspot room toolbar + contextual action drawers (`HomeScreen.tsx`), clickable `HeroPortrait` (`TopStatusBar.tsx`), above-the-fold CTA at `393x852`, `375x667`, and `320x568` (`0` horizontal overflow), concise non-truncating mobile copy verified in Round 2 screenshots. |
| `RPG-01` / `RPG-03` / `RPG-05` | **DONE** | Prerequisite-gated activities (`Study Craft Lv 2`, `Career Lv 2`), exact-vs-estimate stat clarity scopes (`src/core/progression/effects.ts`), skill unlock summaries, and Active Room Gear readout (`CharacterScreen.tsx`). |
| `DEL-01` / `DEL-02` | **DONE** | 5 new Tier 3 equipment upgrades (`chair_velvet_pro`, `desk_studio_oak`, `decor_trophy_stand`, `bed_linen_loft`, `pc_solver_station`), Tier filter (`All` / `Tier 2` / `Tier 3`) in `WorldScreen.tsx`, and verified real-time concurrent delivery + auto-install (`$40` Chair + `$85` Aquarium -> visible in Room & `$65.00` persisted across reload). |
| `WORLD-01` / `STORY-01` | **DONE** | Enriched all 6 existing Smalltown regulars with `observedTendency` & `rivalIntro`; added Clara "Bookshop" Lin (`npc_clara`) + `After-Hours Bookshop (HU)` venue + 2 non-luck-gated Chapter 1 goals (`goal_study_craft_2`, `goal_smalltown_regular`). |
| `PLAY-01` / `SLICE-01` | **DONE** | End-to-end 15–30 minute first-career progression verified deterministically (`scripts/balance-sim.ts`) and live in headless Chromium (`bun run smoke:browser`), preserving fair deterministic NLHE simulation and G01 v1 save compatibility. |

---

## 2. Key Changed & Added Files (from G01 Baseline)

### Trust, Reproducibility & Persistence (G02-A)
- `bun.lock` & `package.json` — Synced single canonical lockfile (`bun install --frozen-lockfile`); added `lint`, `balance:sim`, and `smoke:browser` scripts.
- `.github/workflows/ci.yml` — Minimal CI workflow running frozen-lockfile install, typecheck, static lint, unit/integration tests, balance sim, production build, and `dist/assets/aistudio` exclusion check.
- `scripts/lint-static.mjs` — Narrow static analyzer running `tsc --noEmit --noUnusedLocals --noUnusedParameters` plus checks against accidental `window.alert`/`window.open`, unsafe `as any`, and raw `aistudio` reference imports.
- `scripts/smoke-browser.mjs` — Reproducible headless Chromium E2E test & 14-screenshot evidence capture using global `playwright-cli`.
- `src/core/economy/ledger.ts` — Added `Number.isSafeInteger` + safe-integer sum overflow rejection.
- `src/core/engine.ts` — Fixed discrete unit rounding drift (`awardDiscreteUnitsForActivity`), added prerequisite enforcement (`getActivityRequirementError`), and added Chapter 1 goal checks (`goal_study_craft_2`, `goal_smalltown_regular`).
- `src/adapters/storage/saveStorage.ts` — Added `SaveConflictError`, `FutureSchemaError`, `WRITER_LEASE_KEY` write-time revision/lease verification, mixed old+future schema protection, and `SharedInMemoryBacking`.
- `src/application/store/gameStore.ts` — Added `writeGeneration`, `cancelPendingSaves`, `futureSchemaLocked`, and Phaser snapshot synchronization.
- `src/ui/components/PhaserCanvasHost.tsx` & `src/App.tsx` — Lazy-loaded Phaser (`RoomScene`, `TableScene`) and secondary tabs (`CareerScreen`, `CharacterScreen`, `WorldScreen`) via `React.lazy` / dynamic `import()`.
- `tests/unit/g02TrustAndClock.test.ts` — 6 regression tests covering chunked-tick rounding invariance, integer overflow rejection, multi-tab stale-writer conflict, future-schema non-overwrite, and mixed-store protection.

### Art Assets, Living Room & UI (G02-B)
- `public/assets/sprites/*.png` (29 files) & `public/assets/MANIFEST.json` — Local 16-bit RGBA pixel-art PNGs: `room_shell.png`, 3 chairs (`chair_t1/t2/t3.png`), 3 desks (`desk_t1/t2/t3.png`), 3 beds (`bed_t1/t2/t3.png`), 3 PCs (`pc_t1/t2/t3.png`), 3 decor items (`decor_t1/t2/t3.png`), 3 hero poses (`hero_idle/study/rest.png`), 4 off-home vignettes (`vignette_courier/barista/office/live_club.png`), and 8 portraits (`portrait_hero.png`, `portrait_npc_maya/arthur/diego/nina/sal/sam/clara.png`).
- `src/game/assets/spriteCatalog.ts` — Sprite manifest registry, texture preloader, and slot-to-sprite resolver.
- `src/game/scenes/RoomScene.ts` — Upgraded to `576x448` isometric room diorama layering real PNG room/furniture/hero sprites, interactive click hitboxes, off-home vignette switching, automatic fallback to `pixelRoomRenderer.ts`, and safe `SHUTDOWN` + `DESTROY` cleanup.
- `src/game/scenes/TableScene.ts` & `src/game/bridge/gameBridge.ts` — Added `DESTROY` listener safety guards and snapshot listener iteration.
- `src/ui/components/NpcPortrait.tsx` & `src/ui/components/TopStatusBar.tsx` — Upgraded to render local 16-bit PNG portraits (with automatic SVG fallback) and clickable `HeroPortrait` in header.
- `src/ui/screens/HomeScreen.tsx` & `src/ui/screens/TitleScreen.tsx` — Added 5-button room hotspot toolbar, contextual object action drawer, prerequisite lock indicators, Mentor Sal portrait, and future-schema read-only notice.

### First Career Depth & Balance (G02-C)
- `src/content/catalogs/gameCatalog.ts` — Preserved all existing IDs; added 6 activities (`work_night_ledger`, `study_pot_odds`, `study_pressure_drills`, `study_live_etiquette`, `rest_twilight_walk`, `eat_balanced_bento`), 5 Tier 3 upgrades (`chair_velvet_pro`, `desk_studio_oak`, `decor_trophy_stand`, `bed_linen_loft`, `pc_solver_station`), Clara "Bookshop" Lin (`npc_clara`), `live_bookshop_hu`, rival intros & observed tendencies, and 2 non-luck-gated Chapter 1 goals.
- `src/core/progression/effects.ts` — Added explicit `scope` & `sourceLabel` clarity metadata (`Permanent` vs `Permanent · Est.`) and `getSkillUnlockSummary`.
- `src/ui/screens/CharacterScreen.tsx`, `src/ui/screens/WorldScreen.tsx`, `src/ui/screens/CareerScreen.tsx` — Added Hero portrait + Active Room Gear summary + skill unlock paths (`CharacterScreen`), Tier 2/3 filter + rival intros/tendencies (`WorldScreen`), and Live Club pixel vignette banner (`CareerScreen`).
- `scripts/balance-sim.ts` & `tests/unit/g02CatalogAndBalance.test.ts` — 25-minute deterministic progression & zero-cash recovery simulator + 6 unit tests verifying catalog integrity, prerequisites, Tier 3 gear, zero-farming Practice preservation, and G01 v1 save compatibility.

---

## 3. Measured Bundle Delta (G01 Baseline vs G02)

| Asset / Chunk | G01 Baseline | G02 Post-Split | Delta |
| :--- | ---: | ---: | ---: |
| **Initial JS Entry (`index-*.js`)** | `2,026.50 kB` (`547.98 kB` gzip) | `595.15 kB` (`176.50 kB` gzip) | **-70.6% raw / -67.8% gzip** |
| **Deferred Phaser Core (`phaser.esm-*.js`)** | Bundled in entry | `1,367.67 kB` (`357.12 kB` gzip) | Lazy-loaded on canvas mount |
| **Deferred `RoomScene-*.js`** | Bundled in entry | `32.07 kB` (`11.38 kB` gzip) | Lazy-loaded |
| **Deferred `CareerScreen-*.js`** | Bundled in entry | `31.00 kB` (`7.31 kB` gzip) | Lazy-loaded on tab open |
| **Deferred `WorldScreen-*.js`** | Bundled in entry | `21.44 kB` (`4.73 kB` gzip) | Lazy-loaded on tab open |
| **Deferred `CharacterScreen-*.js`** | Bundled in entry | `16.21 kB` (`3.25 kB` gzip) | Lazy-loaded on tab open |
| **Deferred `TableScene-*.js`** | Bundled in entry | `6.70 kB` (`2.58 kB` gzip) | Lazy-loaded on match view |
| **CSS (`index-*.css`)** | `26.79 kB` (`6.28 kB` gzip) | `30.98 kB` (`6.97 kB` gzip) | `+4.19 kB` |

---

## 4. Exact Verification Command Outputs (Local Sandbox)

All commands below were executed directly in `/app/applet` after the final Round 2 fixes:

1. **Frozen Lockfile Install (`bun install --frozen-lockfile`)**:
   - `bun install v1.4.5 (a7733435c)` — `Checked 196 installs across 309 packages (no changes) [15.00ms]` (**Exit 0**).
2. **Typecheck (`bun run typecheck`)**:
   - `tsc --noEmit` — **0 errors** (**Exit 0**).
3. **Static Lint (`bun run lint`)**:
   - `Static lint passed: 34 src files + 6 test files checked (0 issues).` (**Exit 0**).
4. **Unit & Integration Tests (`bun run test`)**:
   - `tests/integration/fullCareerLoop.test.ts` (1 test) — **PASS**
   - `tests/unit/coreInvariants.test.ts` (9 tests) — **PASS**
   - `tests/unit/g01Hardening.test.ts` (6 tests) — **PASS**
   - `tests/unit/g02TrustAndClock.test.ts` (6 tests) — **PASS**
   - `tests/unit/g02CatalogAndBalance.test.ts` (6 tests) — **PASS**
   - `tests/unit/pokerEngine.test.ts` (5 tests) — **PASS**
   - **Total**: `6 passed (6)`, `33 passed (33)` in `926ms` (**Exit 0**).
5. **Deterministic 25-Minute Balance Simulation (`bun run balance:sim`)**:
   - `student_study_first`: `$140.00 -> $754.90` (`min $51.00`), Career Lv 10, Rep 85, Study Craft Lv 2, Night Bookkeeping UNLOCKED, first upgrade `13s`, first match `133s`, 7 sessions, 5 upgrades (`chair_ergo, desk_walnut, decor_aquarium, pc_dual_rig, decor_trophy_stand`), 6 goals claimed, `Reserve Breached: false | Softlocked: false`.
   - `barista_work_live`: `$190.00 -> $63.32` (`min $50.32`), Career Lv 10, Rep 78, Study Craft Lv 2, Night Bookkeeping UNLOCKED, first upgrade `13s`, first match `159s`, 7 sessions, 3 upgrades (`chair_ergo, bed_plush, desk_walnut`), 6 goals claimed, `Reserve Breached: false | Softlocked: false`.
   - Zero-Cash Recovery (`$0 / 6 Energy / 75 Tilt`): `recovered=true, endCash=$60.00, endEnergy=48, endTilt=0`.
   - G01 v1 Save Compatibility: `ok=true, schema=v1, goals=goal_first_work, goal_first_study, goal_first_match`.
   - `All balance & anti-softlock invariants PASSED.` (**Exit 0**).
6. **Production Build (`bun run build`)**:
   - `vite v8.4.1` — `✓ built in 1.09s`, `1696 modules transformed`, entry `595.15 kB` (`176.50 kB` gzip) (**Exit 0**).
7. **Reference Exposure Audit**:
   - `test ! -d dist/assets/aistudio && test -d public/assets/aistudio` — **PASS (`REF_EXCLUSION_OK`, Exit 0)**.
8. **Headless Chromium E2E Smoke (`bun run smoke:browser`)**:
   - Title viewports (`overflowX: false`, `ctaVisible: true` on all):
     - `393x852`: `scrollW: 393, ctaBottom: 707`
     - `375x667`: `scrollW: 375, ctaBottom: 607`
     - `320x568`: `scrollW: 320, ctaBottom: 561`
   - E2E flow report: `canvasOk: true`, `cashAfterUpgrades: "$65.00Lv 2·Sharp"`, `restoredState: { bodyState: "playing", headerText: "$65.00Lv 2·Sharp" }`, `brokenImgs: []`, `errors: []`, `failedRequests: []`.
   - `ALL BROWSER SMOKE CHECKS PASSED.` (**Exit 0**).

---

## 5. Browser Audit Findings & Round 2 Resolution

During Round 1 headless Chromium inspection (`docs/evidence/g02/r1/`), four concrete defects were identified and resolved before Round 2 verification (`docs/evidence/g02/`):

| Defect Found in Round 1 | Root Cause | Fix Applied | Round 2 Verification |
| :--- | :--- | :--- | :--- |
| **`TypeError: Cannot read properties of undefined (reading 'sys')` on first actions** | Phaser 4 emits `Phaser.Scenes.Events.DESTROY` rather than `SHUTDOWN` when `TitleScreen`'s Phaser host unmounts; stale `RoomScene` stayed registered in `gameBridge.roomListeners` and threw during snapshot publish. | Added `DESTROY` cleanup + `!this.sys` guards in `RoomScene.ts` & `TableScene.ts`, plus snapshot listener iteration in `gameBridge.ts`. | `errors: []` (0 page/console errors), all work/study/order/match actions executed cleanly. |
| **Idle room subtitle truncation on 393px (`Smalltown Room · Tap furniture or pi...`)** | Copy exceeded available width beside the `Room Shop` button at `393px`. | Tightened copy in `HomeScreen.tsx` to `Smalltown Room · Tap furniture`. | Verified zero truncation in `docs/evidence/g02/04-home-room-starter-393x852.png` and `13-home-upgraded-393x852.png`. |
| **Attribute preview sublines wrapping awkwardly on 393px** | Long `context` and `sourceLabel` strings in `effects.ts`. | Shortened to crisp labels (`Exact yield on full completion`, `All study tasks · stacks w/ Desk & PC`, `Permanent`, `Permanent · Est.`). | Verified clean alignment in `docs/evidence/g02/10-character-build-393x852.png`. |
| **Anti-farming goal regression during unit tests** | `goal_smalltown_regular` initially counted Practice sessions, awarding Career XP on a 2nd Free Practice run. | Scoped `goal_smalltown_regular` to require 1 completed Cash session (`accountingType === 'cash'`, win or lose). | `pokerEngine.test.ts` zero-farming invariant + all 33 tests passing. |

### Shareable Evidence Screenshots (`docs/evidence/g02/`)
- `01-title-393x852.png`, `02-title-375x667.png`, `03-title-320x568.png` — Responsive room-led title screens (CTA above fold on all 3).
- `04-home-room-starter-393x852.png` — Starter Smalltown 16-bit living room + 5-hotspot bar + needs HUD.
- `05-home-hotspot-desk-393x852.png` — Interactive Desk hotspot contextual drawer.
- `06-home-work-vignette-393x852.png` — Off-home Bike Courier pixel vignette (hero away from room) + Door drawer with locked `Night Bookkeeping Shift`.
- `07-home-study-393x852.png` — Hero studying at Desk with live countdown/unit progress bar.
- `08-world-shop-393x852.png` — Room Shop with `$50.00` living reserve strip, Tier 2/3 filter, and concrete before/after previews.
- `09-world-rivals-393x852.png` — Locals roster with 16-bit PNG portraits, rival intros, and observed play tendencies.
- `10-character-build-393x852.png` — Hero portrait, Active Room Gear bonuses, and exact-vs-estimate attribute previews.
- `11-career-live-393x852.png` — Live Smalltown Clubs pixel vignette banner + Clara "Bookshop" Lin venue.
- `12-career-table-393x852.png` — Lazy-loaded Phaser poker table broadcast & Simple/Advanced feed.
- `13-home-upgraded-393x852.png` — Post-delivery living room displaying visibly installed Illuminated Reef Aquarium + Ergonomic Studio Chair (`$65.00`, `Lv 2`).
- `14-desktop-1440x900.png` — Centered mobile-portrait frame on desktop.

---

## 6. Art Provenance & Honest Environment Disclosures

- **Art Provenance**: All 29 runtime PNGs in `public/assets/sprites/` are static local build-time assets verified in `public/assets/MANIFEST.json`. Zero runtime generative APIs are called and zero third-party copyrighted assets were copied. Automatic fallback to procedural pixel art (`pixelRoomRenderer.ts`) and inline SVG portraits (`NpcPortrait.tsx`) remains intact if any PNG fails to load.
- **Reference Exclusion**: `public/assets/aistudio/` remains in the workspace strictly as design reference and is stripped automatically from `dist/assets/aistudio/` on every build.
- **Local vs Remote Verification**:
  - All build, lint, test, balance, and headless Chromium checks passed **locally** in this environment; remote GitHub Actions CI execution was **not** triggered here.
  - Browser verification used **headless Chromium**, not a physical iPhone or Capacitor WKWebView.
  - Economy pacing was validated by a **deterministic simulator** (`scripts/balance-sim.ts`), not human playtesting.

---

## 7. Ranked Next Tasks for G03 (Not Started)

1. **Animated Multi-Frame Sprite Sheets & Room Micro-Life**: Upgrade key single-frame room/character PNGs to multi-frame animated sheets (typing posture, aquarium fish loops, warm lamp flicker) and add arrival fanfare cues.
2. **Chapter 2 Harbor City & Rival Arcs**: Unlock a second city tier with higher-stakes online/live rooms, story beats for Smalltown graduates, and mid-career room housing upgrade.
3. **Tournament Engine (MTT/SNG) & 9-Max Table Support**: Build isolated tournament buy-in/blind-level/payout accounting and 9-max seat layouts while keeping the deterministic Cash NLHE simulator untouched.
4. **Human Playtesting & Full Localization Extraction**: Run real-player 30-minute balance sessions and move all remaining UI copy strings into `src/content/locales/en.ts`.
5. **Capacitor iOS Packaging & Physical Device Profiling**: Build and profile on real iPhone hardware for touch target ergonomics, WKWebView storage/resume behavior, and battery/thermal budgets.
