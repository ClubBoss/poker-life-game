# Poker Life: Zero to Legend

A local-first, mobile-portrait incremental career RPG in a fictional poker world built with **React 19 + strict TypeScript + Vite + Phaser 4 + Zustand + Vitest**.

> All Cash and poker chips are fictional game progress. No real-money wagering, deposits, withdrawals, or prizes of real value exist in this application.

## Checkpoint Status

- **Checkpoint A (Foundation & First Connected Loop): Completed**
  - Buildable React/TypeScript/Vite shell with isolated Phaser `RoomScene` (`Phaser.CANVAS`, crisp `pixelArt: true`, depth-sorted modular isometric layers, animated character states for idle/work/study/rest/eat, and golden-hour lighting).
  - Pure TypeScript simulation (`src/core/`) decoupled from React, Phaser, DOM, and Node; injectable `Clock` (`SystemClock` / `FakeClock`), five needs, discrete-unit activities, unified Cash integer-cent ledger, versioned save persistence (`SAVE_SCHEMA_VERSION = 1`) with IndexedDB + localStorage backup checkpoint, independent equipment delivery pipeline with visible isometric room upgrades, and engine-backed Stat Clarity previews.
- **Checkpoint B (Automatic Competition & Builds): Completed**
  - Deterministic NLHE HU & 6-max cash simulator (`src/core/poker/nlheSimulator.ts`) with separate forked `deckRng` and `policyRng` streams, exact 7-card evaluator (`src/core/poker/handEvaluator.ts`), dealer rotation, HU/6-max blind order, min-raise & short all-in reopening rules, uncalled bet returns, multi-way side pots, split pots, exact chip conservation, zero hidden-card leakage, and idempotent cash settlement without rerolls on refresh.
  - 6 persistent NPC regulars, 3 tactical schools (Pressure / Control / Adaptive) with transparent contextual soft-counter diagram (no flat class-win multiplier), 6 techniques with capacity/slot enforcement & mastery tracking, protected living expenses (`$50.00`), Free Practice (0 Cash / 0 repeatable XP), and Phaser `TableScene` replay broadcast with Simple/Advanced action log and independent replay speed controls.
- **Checkpoint C (Coherent First Handoff): Completed**
  - Parallel Online vs Live Smalltown venues (neither locked behind the other), 5 functional room upgrades (Chair, Desk, Daybed, Dual-Screen Rig, Illuminated Reef Aquarium), Mentor Sal intro & Chapter 1 goals, bounded offline activity queue & informational away summary, zero-cash recovery path, and responsive portrait layout tested in headless Chromium at `393x852`, `375x667`, `430x932`, and centered `1440x900` desktop preview.

## Project Structure

- `src/core/` — Pure simulation state, unified Cash ledger, needs, builds, deliveries, Stat Clarity effect engine, and NLHE simulator.
- `src/content/` — Validated data catalogs (`gameCatalog.ts`, `validateCatalog.ts`) and localization dictionary (`locales/en.ts`, RU-ready keys).
- `src/adapters/` — Injectable `Clock`, deterministic `Mulberry32Rng`, versioned IndexedDB/localStorage `SaveStorageAdapter` (plus `InMemoryStorageAdapter`), and optional mute-aware Web Audio tones.
- `src/application/store/gameStore.ts` — Zustand view/application store and command dispatcher.
- `src/game/` — Phaser `RoomScene`, `TableScene`, original procedural pixel-art room generator (`pixelRoomRenderer.ts`), and typed React-to-Phaser `gameBridge.ts`.
- `src/ui/` — Mobile-first portrait screens (`TitleScreen`, `HomeScreen`, `CareerScreen`, `CharacterScreen`, `WorldScreen`) and components (`PhaserCanvasHost`, `CompetitionBroadcastView`, `TopStatusBar`, `BottomNav`).
- `tests/` — Vitest unit and integration test suites (`tests/unit/coreInvariants.test.ts`, `tests/unit/pokerEngine.test.ts`, `tests/integration/fullCareerLoop.test.ts`).

## Commands

```bash
npm run dev        # Start local Vite dev server on port 3000
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm run lint       # Typecheck lint script
npm test           # Run Vitest unit & integration test suite (15 tests)
npm run build      # Production Vite build into dist/
```

## Persistence & Provisional Art Notes

- **Save Schema Version**: `1` (`src/core/types.ts` -> `SAVE_SCHEMA_VERSION`). Stored via IndexedDB with localStorage mirror + checksummed backup checkpoint; corrupt payloads never overwrite valid saves.
- **Provisional Art**: Room architecture, modular furniture tiers, reef aquarium, and animated character frames are original procedural pixel-art canvases authored in `src/game/assets/pixelRoomRenderer.ts` (`public/assets/MANIFEST.json`). Each modular slot (`bed`, `desk`, `chair`, `computer`, `decor`) can be swapped 1-for-1 for hand-authored sprite sheets without changing simulation logic.
- **Browser vs Physical Device Testing**: Layout, Phaser rendering, and user flows were verified in headless Chromium (`393x852`, `375x667`, `430x932`, `1440x900`). Physical iPhone Safari/Capacitor lifecycle and thermal/battery profiling remain a future milestone gate.

## Missing / Deferred Scope (Next Tasks)

1. Chapter 2 Harbor City clubs, MTT/SNG tournament accounting, 9-max tables, and rival boss encounters (Big Mike, The Fox, etc.).
2. Expanded catalog (10–12 techniques, Keystone slot, talent retraining, 20–30 items/events, additional work paths).
3. Bespoke pixel-art sprite sheet pass replacing the provisional procedural room sprites and adding NPC pixel portraits.
4. Capacitor iOS packaging and real-device performance/lifecycle verification.
