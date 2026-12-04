# Poker Life: Zero to Legend

A local-first, mobile-portrait incremental poker career RPG built with **React 19 + strict TypeScript + Vite 8 + Phaser 4 + Zustand 5 + Vitest 5**.

> All Cash and poker chips are fictional game progress. No real-money wagering, deposits, withdrawals, or prizes of real value exist in this application.

## Current Milestone Status

- **Checkpoints A / B / C (Initial Playable Vertical Slice)**: Implemented and preserved.
- **Wave G01 (Foundation Hardening + Premium First Experience)**: Completed and preserved.
- **Wave G02 (Original Art, Living World & First Career Depth)**: Completed and preserved (`docs/evidence/g02/` retained untouched as baseline).
- **Wave G03 (Progressive Discovery, UX Architecture & Ergonomics)**: **Completed** (see `docs/BUILD_REPORT.md` for full Atlas mapping, UX telemetry/metrics, Round 1–2 browser audit findings, art disclosures, and human playtest protocol).
  - **G03-A — Progressive Discovery Core, Recommendation Engine & Local Diagnostics**: Added a typed, acyclic 11-feature discovery registry (`src/core/discovery/discovery.ts`) with monotonic unlock sync, automatic skipping of outgrown tips, and conservative legacy G01/G02 v1 save migration (`migratedFromLegacyV1`). Added a single deterministic next-step recommender (`src/core/discovery/recommendation.ts`) plus a local-only, 100-event capped diagnostics ring buffer (`src/adapters/diagnostics/localDiagnostics.ts`).
  - **G03-B — World-First Home, Zero-Shift Nav, Quiet Settings & Truthful Art**: Rebuilt Home around the interactive Smalltown room diorama, a compact condition bar + expandable `ConditionSheet`, direct room-object sheets, and a focused single-recommendation `HomeActionDock` with an `Actions` drawer. Replaced static 4-tab clutter with a zero-shift progressive `BottomNav` (hidden at minute 0; fixed 4-column coordinates so `Home` never moves as `World`, `Career`, and `Character` unlock) and moved Save/Audio/Reset/Local Diagnostics into a quiet `ProfileSettingsSheet`. Updated `spriteCatalog.ts` and `public/assets/MANIFEST.json` (`0.4.0`) to truthfully document Tier 3 sprite reuse.
  - **G03-C — Consistent Game-Wide IA & Replay**: Unified layout grammar across `WorldScreen` (PNG thumbnails, Equipped-vs-Upgrade comparison, non-duplicated Recommended Upgrade, functional Room Zones `Workstation | Rest | Atmosphere | Owned`, contextual Locals), `CharacterScreen` (`Stats | Skills | Tactics | Room Gear`, `Show Details` toggle, collapsible Matchup Guide), `CareerScreen` (Free Practice first, parallel `Practice | Online | Live Club` once `poker_cash` unlocks, clean Cash budget confirmation), and `CompetitionBroadcastView`.
  - **G03-D — Multi-Path Sim, CI Gate & Headless Chromium Audit**: Added `bun run balance:sim` to `.github/workflows/ci.yml`, expanded Vitest to **43 tests across 7 files**, expanded `scripts/balance-sim.ts` to **6 deterministic paths/scenarios**, and captured **21 headless Chromium verification screenshots** in `docs/evidence/g03/` (including responsive `320px`/`375px`/`393px`/`430px`/`1440px`, `125%` large text, direct Phaser canvas tap, progressive nav zero-shift check, reload persistence, and legacy G02 v1 save migration).

## Project Structure

- `src/core/` — Pure deterministic simulation (`engine.ts`, `discovery/discovery.ts`, `discovery/recommendation.ts`, `economy/ledger.ts`, `delivery/delivery.ts`, `builds/builds.ts`, `progression/effects.ts`, `poker/nlheSimulator.ts`, `poker/handEvaluator.ts`), decoupled from React, Phaser, DOM, and Node.
- `src/content/` — Data catalogs (`catalogs/gameCatalog.ts`, `catalogs/validateCatalog.ts`) and localization dictionary (`locales/en.ts`).
- `src/adapters/` — Injectable `Clock`, deterministic `Mulberry32Rng`, versioned IndexedDB/localStorage `SaveStorageAdapter` (with write-lease & future-schema guards + `SharedInMemoryBacking`), local-only diagnostics ring buffer (`diagnostics/localDiagnostics.ts`), and mute-aware Web Audio UI tones.
- `src/application/store/gameStore.ts` — Zustand store, discovery sync, local diagnostics emission, write-generation save cancellation, cross-tab conflict sync, and React-to-Phaser snapshot publishing.
- `src/game/` — Lazy-loaded Phaser `RoomScene` & `TableScene`, truthful sprite catalog (`assets/spriteCatalog.ts`), procedural pixel-art fallback (`assets/pixelRoomRenderer.ts`), and `bridge/gameBridge.ts`.
- `src/ui/` — Mobile-first portrait screens (`TitleScreen`, `HomeScreen`, lazy `CareerScreen`, `CharacterScreen`, `WorldScreen`) and modular components (`BottomSheet`, `ProfileSettingsSheet`, `TopStatusBar`, `BottomNav`, `home/*`, `PhaserCanvasHost`, `CompetitionBroadcastView`, `NpcPortrait`).
- `public/assets/sprites/` — 29 local 16-bit RGBA PNG assets (indexed in `public/assets/MANIFEST.json` v`0.4.0`).
- `scripts/` — Static analysis (`lint-static.mjs`), 6-path deterministic balance & discovery simulation (`balance-sim.ts`), and headless Chromium E2E smoke + UX metrics capture (`smoke-browser.mjs`).
- `tests/` — Vitest unit and integration suites (**43 tests across 7 files**).
- `docs/evidence/g02/` — Preserved G02 baseline screenshots (14 files, untouched).
- `docs/evidence/g03/` — G03 headless Chromium verification screenshots (21 files).

## Commands (Bun — Single Canonical Lockfile `bun.lock`)

```bash
bun install --frozen-lockfile   # Reproducible install (verified with Bun 1.4.5)
bun run dev                     # Local Vite dev server on port 3000
bun run typecheck               # Strict TypeScript check (tsc --noEmit)
bun run lint                    # Strict unused-symbol + static pattern lint (scripts/lint-static.mjs)
bun run test                    # Vitest unit & integration suite (43 tests across 7 files)
bun run balance:sim             # 6-path deterministic career, discovery & anti-softlock simulation
bun run build                   # Production Vite build into dist/ (excludes reference attachments)
bun run smoke:browser           # Headless Chromium E2E smoke, UX metrics & evidence capture (:3000)
```

> **Note on Lint & CI**: TypeScript 7.0 is incompatible with current `typescript-eslint`, so `bun run lint` runs `scripts/lint-static.mjs` (`tsc --noEmit --noUnusedLocals --noUnusedParameters` plus targeted runtime-safety checks). `.github/workflows/ci.yml` includes `bun run balance:sim` alongside install, typecheck, lint, test, build, and reference-exclusion checks; **local verification passed, while remote GitHub Actions execution has not been triggered from this sandbox**.

## Persistence, Art Coverage & Verification Disclosures

- **Save Compatibility**: Local-first Schema v1 (`SAVE_SCHEMA_VERSION = 1`). Existing G01/G02 v1 saves load cleanly without resetting progress and migrate conservatively into G03 progressive discovery without replaying early onboarding banners; unknown future schema versions trigger a non-destructive read-only lock (`FutureSchemaError`).
- **Truthful Tier 3 Art Coverage (`PARTIAL`)**: All 29 shipped runtime PNGs in `public/assets/sprites/` are static local build assets (zero runtime generative APIs, zero copied third-party artwork). Tier 1 and Tier 2 have dedicated PNGs across all 5 furniture slots (`chair`, `desk`, `bed`, `pc`, `decor`). For Tier 3, `decor_trophy_stand` has a dedicated PNG (`decor_t3.png`), while the remaining 4 Tier 3 items (`chair_velvet_pro`, `desk_studio_oak`, `bed_linen_loft`, `pc_solver_station`) currently share their Tier 2 silhouettes with finish tints and an explicit `sharedVisualNote` disclosure in `spriteCatalog.ts`, `WorldScreen.tsx`, and `MANIFEST.json`.
- **Verification Scope**: Browser checks (`bun run smoke:browser`) ran in **headless Chromium** (`320x568`, `375x667`, `393x852`, `430x932`, `1440x900`, plus `125%` root font size) — physical iPhone Safari / Capacitor WebView testing has **not** been executed. Economy and onboarding paths were verified via deterministic simulation (`scripts/balance-sim.ts`); **human playtesting has not been run yet** (a 5–8 participant protocol is prepared and marked `TODO` in `docs/BUILD_REPORT.md`).

## Next Ranked Tasks (Deferred to G04 — Not Started)

1. **Human Playtest Execution (5–8 Participants)**: Execute the G03 Playtest Protocol in `docs/BUILD_REPORT.md`, export anonymized local diagnostics from real sessions, and tune first-15-minute pacing and tip timing based on observed friction.
2. **Dedicated Tier 3 Furniture Art & Multi-Frame Micro-Life**: Commission dedicated static PNG silhouettes for the 4 remaining Tier 3 items (`chair_t3`, `desk_t3`, `bed_t3`, `pc_t3`) and add subtle multi-frame idle animation (aquarium fish, desk lamp, typing cadence).
3. **Chapter 2 Harbor City & Mid-Career Progression**: Introduce a second city hub, higher-stakes cash rooms, rival rematch arcs, and deeper Technique unlocks while keeping the G03 progressive discovery architecture.
4. **Separate MTT / SNG Tournament Accounting & 9-Max Tables**: Build isolated tournament buy-in/payout accounting and 9-max table layouts without altering the deterministic Cash NLHE core.
5. **Capacitor iOS Packaging, Full Localization Extraction & Real-Device Profiling**: Finish extracting UI copy into `src/content/locales/en.ts`, package for iOS WKWebView, and profile real-device touch ergonomics, background clock resume, and thermal/battery budgets.
