# Poker Life: Zero to Legend

A local-first, mobile-portrait incremental poker career RPG built with **React 19 + strict TypeScript + Vite 8 + Phaser 4 + Zustand 5 + Vitest 5**.

> All Cash and poker chips are fictional game progress. No real-money wagering, deposits, withdrawals, or prizes of real value exist in this application.

## Current Milestone Status

- **Checkpoints A / B / C (Initial Playable Vertical Slice)**: Implemented and preserved.
- **Wave G01 (Foundation Hardening + Premium First Experience)**: **Completed** (see `docs/BUILD_REPORT.md` for full evidence and residual risks).
  - **G01-A — Technical Hardening**: Chronological real-time clock event processing across deliveries, competition settlements, and queued activities with strict 8-hour offline cap enforcement (no second-chunk double catch-up); strict integer-cent ledger invariants rejecting `NaN`/`Infinity`/negative underflows and protecting `$50.00` living expenses on discretionary upgrades while keeping essential food and free actions available; deep save validation + monotonic `saveRevision` selection across IndexedDB/localStorage + serialized write queue + cross-tab conflict detection (`BroadcastChannel` + `storage`); deterministic delivery arrival ordering, downgrade protection, and intentional owned-item slot switching; clean Vite 8 config and automated exclusion of `public/assets/aistudio/` reference attachments from `dist/`.
  - **G01-B — Art Direction & First 5 Minutes**: Upgraded cozy twilight-and-amber isometric pixel-art room (`288x224` heroic framing, 3D cutaway slab, Bayer dithering, golden-hour window sunbeams, time-of-day tinting, visibly distinct Tier 1 vs Tier 2 furniture, 4-frame animated protagonist & reef aquarium, and diegetic off-home pixel-art vignettes for Bike Courier, Cafe Barista, and Live Club); room-led `TitleScreen` with bespoke SVG crest and above-the-fold CTA across `393x852`, `430x932`, `375x667`, `320x568`, and `1440x900`; compact mobile HUD (`48px` top bar + `56px` bottom nav = `12.2%` of `852px`) and living-game `HomeScreen`.
  - **G01-C — Coherent Game Feel & Verification**: Polished Phaser `TableScene` (online vs live table styling, seat portrait medallions, clear `FOLDED`/`ALL-IN`/active-turn badges without card overlap), data-backed session takeaways, pixel-styled SVG portraits for all 6 Smalltown regulars, owned room gear switcher in World Shop, and end-to-end headless Chromium verification.

## Project Structure

- `src/core/` — Pure deterministic simulation (`engine.ts`, `economy/ledger.ts`, `delivery/delivery.ts`, `builds/builds.ts`, `progression/effects.ts`, `poker/nlheSimulator.ts`, `poker/handEvaluator.ts`), decoupled from React, Phaser, DOM, and Node.
- `src/content/` — Data catalogs (`catalogs/gameCatalog.ts`, `catalogs/validateCatalog.ts`) and localization dictionary (`locales/en.ts`).
- `src/adapters/` — Injectable `Clock`, deterministic `Mulberry32Rng`, versioned IndexedDB/localStorage `SaveStorageAdapter` (plus `InMemoryStorageAdapter`), and mute-aware Web Audio UI tones.
- `src/application/store/gameStore.ts` — Zustand store, smart save cadence, cross-tab sync, and React-to-Phaser snapshot publishing.
- `src/game/` — Phaser `RoomScene`, `TableScene`, modular procedural pixel-art renderer (`assets/pixelRoomRenderer.ts`), and `bridge/gameBridge.ts`.
- `src/ui/` — Mobile-first portrait screens (`TitleScreen`, `HomeScreen`, `CareerScreen`, `CharacterScreen`, `WorldScreen`) and reusable components (`PhaserCanvasHost`, `CompetitionBroadcastView`, `NpcPortrait`, `TopStatusBar`, `BottomNav`).
- `tests/` — Vitest unit and integration suites (`tests/unit/coreInvariants.test.ts`, `tests/unit/g01Hardening.test.ts`, `tests/unit/pokerEngine.test.ts`, `tests/integration/fullCareerLoop.test.ts`).

## Commands

```bash
npm run dev        # Local Vite dev server on port 3000
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm run lint       # TypeScript lint check (ESLint is not configured yet)
npm test           # Vitest unit & integration test suite (21 tests across 4 files)
npm run build      # Production Vite build into dist/ (excludes reference attachments)
```

## Persistence, Assets & Testing Disclosures

- **Save Compatibility**: Local-first Schema v1 (`SAVE_SCHEMA_VERSION = 1`). Existing v1 saves load cleanly without resetting progress; unknown future schema versions are detected and blocked from silent overwrite.
- **Provisional Original Art**: Room architecture, modular furniture tiers, protagonist loops, off-home vignettes, and Smalltown NPC portraits are original procedural pixel-art canvases and SVGs authored in `src/game/assets/pixelRoomRenderer.ts` and `src/ui/components/NpcPortrait.tsx` (tracked in `public/assets/MANIFEST.json`). Reference images in `public/assets/aistudio/` are never loaded at runtime and are stripped from `dist/` during build. Each room slot (`bed`, `desk`, `chair`, `computer`, `decor`) remains cleanly modular for future bespoke hand-painted sprite sheets.
- **Headless Chromium vs Physical Devices**: Responsive layouts, Phaser canvases, interactive loops, overspend protection, real-time delivery, and reload persistence were verified in headless Chromium (`393x852`, `430x932`, `375x667`, `320x568`, `1440x900`). Physical iPhone Safari / Capacitor runtime, touch ergonomics, and thermal/battery profiling have **not** been executed yet.

## Next Ranked Tasks (Deferred Scope)

1. Hand-authored pixel-art sprite sheet pass for the isometric room, Tier 1/2/3 furniture, and protagonist animations (replacing procedural canvas primitives).
2. Add ESLint + Prettier CI config and automated Playwright end-to-end regression suite in repo scripts.
3. Expand Smalltown early-to-mid content depth (additional jobs, food/recovery items, study modules, and rival storylines before Chapter 2).
4. Chapter 2 Harbor City clubs, separate MTT/SNG tournament accounting engine, and 9-max table support.
5. Capacitor iOS packaging and real-device iPhone Safari/WKWebView lifecycle & performance profiling.
