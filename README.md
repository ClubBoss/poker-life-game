# Poker Life: Zero to Legend

A local-first, mobile-portrait incremental poker career RPG built with **React 19 + strict TypeScript + Vite 8 + Phaser 4 + Zustand 5 + Vitest 5**.

> All Cash and poker chips are fictional game progress. No real-money wagering, deposits, withdrawals, or prizes of real value exist in this application.

## Current Milestone Status

- **Checkpoints A / B / C (Initial Playable Vertical Slice)**: Implemented and preserved.
- **Wave G01 (Foundation Hardening + Premium First Experience)**: Completed and preserved.
- **Wave G02 (Original Art, Living World & First Career Depth)**: Completed and preserved (`docs/evidence/g02/` retained untouched).
- **Wave G03 (Progressive Discovery, UX Architecture & Ergonomics)**: Completed and preserved (`docs/evidence/g03/` retained untouched).
- **Wave G04 (Living World, Meaningful Idle Progression & Competition R&D)**: **Completed** (see `docs/BUILD_REPORT.md` and `docs/G04_COMPETITION_ADR.md` for full Atlas mapping, 1,000-seed benchmark results, Round 1–2 Chromium audit findings, and `TODO` Human Playtest Protocol).
  - **G04-A (`UX-02`) — Character / Player Agency Separation, Queue Control & Persistent Progress Bar**: Players now remain inside their interactive Smalltown room by default while Alex is away on off-home shifts/walks/meals (hero sprite hidden while away, never duplicated), with a pure view-only `Follow` / `My Room` toggle inside the sticky `<ActiveActivityBar />`. Added cross-tab `<ActiveActivityBar />` with real units, credited-vs-expected rewards, and quiet `Stop`; visible `Up Next` queue strip on Home with explicit full-queue slot replacement and truthful stopped-queue revalidation notices (live and offline); reconciled completion receipts across queued auto-starts; and pure `selectBusyManagementRecommendation` guaranteeing `>= 3` distinct busy management options (`Plan`, `Upgrade`, `Goals`, etc.) without a mandatory `More Actions` funnel.
  - **G04-B (`UX-06`) — Incremental Depth, Busy Upgrades, Chapter 1 Goals & Field Notes**: Added minute-0 accessible `UpgradePreviewSheet` showing exact before/after `previewEquipmentInstall` math, savings progress bar without pushing poker, active delivery tracking, and direct ordering while Alex works (keeping snapshotted wages on running shifts). Added `GoalsSheet` wired directly to `CHAPTER_1_GOALS` / `isGoalAchieved` / `story.claimedGoalIds` with retroactive claims and a work/study alternative path (`goal_steady_routine`), optional per-block / per-min yield display in `AllActionsSheet`, distinct installation feedback, and optional free `$0 / 0 XP` `FieldNotesSheet`.
  - **G04-C (`SIM-05` — `REVIEW`) — Isolated Event-Beat Competition R&D & ADR**: Built an isolated, pure deterministic event-based competition simulator (`src/core/competition/eventCompetitionPrototype.ts`, `event-sim-rd-0.1.0`), a 1,000-seed × 9-scenario comparison harness (`scripts/compare-competition-engines.ts`, `bun run compare:sim`), an explicitly labeled `$0 / 0 XP / zero-save-mutation` preview (`CompetitionPrototypeSheet` under Profile), and `docs/G04_COMPETITION_ADR.md` marking `SIM-05` as **`REVIEW`** pending owner decision. Production `nlhe-1.0.0` and Cash accounting remain completely untouched.
  - **G04-D (`QA-01` / `BAL-01`) — Regression Suite, Balance Sim & 2-Round Chromium Audit**: Expanded Vitest to **53 tests across 8 files** (`tests/unit/g04AgencyProgressionAndSim.test.ts`), expanded `scripts/balance-sim.ts` to **7 deterministic checks** (adding the G04 15m active-idle queue + busy upgrade simulation), captured **21 fresh headless Chromium evidence frames** in `docs/evidence/g04/` across Round 1 and Round 2 (fixing 5 visual/UX defects including sticky header clipping and above-the-fold busy layout fit), and kept `docs/evidence/g02/` and `docs/evidence/g03/` untouched.

## Project Structure

- `src/core/` — Pure deterministic simulation (`engine.ts`, `discovery/discovery.ts`, `discovery/recommendation.ts`, `economy/ledger.ts`, `delivery/delivery.ts`, `builds/builds.ts`, `progression/effects.ts`, `poker/nlheSimulator.ts`, `poker/handEvaluator.ts`, plus isolated R&D `competition/eventCompetitionPrototype.ts`).
- `src/content/` — Data catalogs (`catalogs/gameCatalog.ts`, `catalogs/validateCatalog.ts`) and localization dictionary (`locales/en.ts`).
- `src/adapters/` — Injectable `Clock`, deterministic `Mulberry32Rng`, versioned IndexedDB/localStorage `SaveStorageAdapter` (write-lease & future-schema guards + `SharedInMemoryBacking`), local-only diagnostics ring buffer (`diagnostics/localDiagnostics.ts`), and mute-aware Web Audio UI tones.
- `src/application/store/gameStore.ts` — Zustand store, view-only `roomCameraMode`, discovery sync, reconciled completion/install feedback, safety-lock command guards, and React-to-Phaser snapshot publishing.
- `src/game/` — Lazy-loaded Phaser `RoomScene` & `TableScene`, truthful sprite catalog (`assets/spriteCatalog.ts`), procedural pixel-art fallback (`assets/pixelRoomRenderer.ts`), and `bridge/gameBridge.ts`.
- `src/ui/` — Mobile-first portrait screens (`TitleScreen`, `HomeScreen`, lazy `CareerScreen`, `CharacterScreen`, `WorldScreen`) and modular components (`ActiveActivityBar`, `BottomSheet`, `CompetitionPrototypeSheet`, `ProfileSettingsSheet`, `TopStatusBar`, `BottomNav`, `home/*`, `PhaserCanvasHost`, `CompetitionBroadcastView`, `NpcPortrait`).
- `public/assets/sprites/` — 29 local 16-bit RGBA PNG assets (indexed in `public/assets/MANIFEST.json` v`0.4.0`).
- `scripts/` — Static analysis (`lint-static.mjs`), 7-scenario deterministic balance simulation (`balance-sim.ts`), 1,000-seed `SIM-05` engine benchmark (`compare-competition-engines.ts`), and G03 browser smoke script (`smoke-browser.mjs`).
- `tests/` — Vitest unit and integration suites (**53 tests across 8 files**).
- `docs/` — `BUILD_REPORT.md`, `G04_COMPETITION_ADR.md`, and preserved browser evidence (`evidence/g02/` 14 files, `evidence/g03/` 21 files, `evidence/g04/` 21 files).

## Commands (Bun — Single Canonical Lockfile `bun.lock`)

```bash
bun install --frozen-lockfile   # Reproducible install
bun run dev                     # Local Vite dev server on port 3000
bun run typecheck               # Strict TypeScript check (tsc --noEmit)
bun run lint                    # Strict unused-symbol + static pattern lint (scripts/lint-static.mjs)
bun run test                    # Vitest unit & integration suite (53 tests across 8 files)
bun run balance:sim             # 7-scenario deterministic career, active-idle, discovery & anti-softlock sim
bun run compare:sim             # 1,000-seed SIM-05 comparison benchmark (nlhe-1.0.0 vs event-sim-rd-0.1.0)
bun run build                   # Production Vite build into dist/ (excludes reference attachments)
```

## Persistence, Art Coverage & Verification Disclosures

- **Save Compatibility**: Local-first Schema v1 (`SAVE_SCHEMA_VERSION = 1`). All G01/G02/G03 v1 saves migrate cleanly with append-only optional `stoppedQueueNotice` and retroactive Chapter 1 goal awards (`goal_steady_routine`); future schema versions remain protected in non-destructive read-only mode.
- **Competition Engine Status (`SIM-05: REVIEW`)**: Production matches continue using seeded `nlhe-1.0.0`. `event-sim-rd-0.1.0` is strictly isolated R&D (`$0 / 0 XP / zero save writes`) awaiting owner review of `docs/G04_COMPETITION_ADR.md`.
- **Truthful Tier 3 Art Coverage (`PARTIAL`)**: All 29 shipped runtime PNGs in `public/assets/sprites/` are static local build assets (zero runtime generative APIs). Tier 1 and Tier 2 have dedicated PNGs across all 5 furniture slots, and Tier 3 has dedicated `decor_t3.png`; the other 4 Tier 3 items honestly disclose shared Tier 2 silhouettes via `sharedVisualNote`.
- **Verification Scope**: Browser verification ran in **headless Chromium** (`320x568`, `375x667`, `393x852`, `125%` large text, `1440x900`) — physical iPhone Safari / WKWebView testing, remote GitHub Actions CI, and 5–8 participant human playtesting remain **`TODO`** (see `docs/BUILD_REPORT.md`).

## Ranked Recommendations for G05 (Not Implemented in G04)

1. **Owner Decision on `SIM-05` (`docs/G04_COMPETITION_ADR.md`)**: Approve either a Hybrid Attribution layer on top of `nlhe-1.0.0` (recommended) or calibrated event-beat promotion before modifying production competition resolution.
2. **Execute 5–8 Participant Human Playtest (`TODO`)**: Run real mobile sessions against the G04 active-idle room loop and tune shift pacing, queue ergonomics, and upgrade pricing from observed friction.
3. **Dedicated Tier 3 Room Silhouettes & Multi-Frame Micro-Life (`UX-05`)**: Add dedicated static PNG silhouettes for the remaining 4 Tier 3 items (`chair_t3`, `desk_t3`, `bed_t3`, `pc_t3`) and subtle room micro-animations.
4. **Chapter 2 Harbor City, Deeper Rival Arcs & Separate MTT/SNG Engine (`SIM-06`)**: Introduce the next city hub and isolated tournament/9-max accounting without altering Cash NLHE invariants.
5. **Physical iOS Safari / Capacitor WKWebView Profiling & Full Localization Extraction**: Profile real-device touch ergonomics, background resume, and complete `src/content/locales/en.ts` extraction.
