# Poker Life: Zero to Legend

A local-first, mobile-portrait incremental poker career RPG built with **React 19 + strict TypeScript + Vite 8 + Phaser 4 + Zustand 5 + Vitest 5**.

> All Cash and poker chips are fictional game progress. No real-money wagering, deposits, withdrawals, or prizes of real value exist in this application.

## Current Milestone Status

- **Checkpoints A / B / C (Initial Playable Vertical Slice)**: Implemented and preserved.
- **Wave G01 (Foundation Hardening + Premium First Experience)**: Completed and preserved.
- **Wave G02 (Original Art, Living World & First Career Depth)**: **Completed** (see `docs/BUILD_REPORT.md` for full Atlas mapping, evidence, balance metrics, and disclosures).
  - **G02-A — Trust, Reproducibility & Handoff**: Synced `bun.lock` (`bun install --frozen-lockfile`), added strict static analysis (`scripts/lint-static.mjs`), GitHub Actions CI template (`.github/workflows/ci.yml`), and reproducible headless Chromium smoke script (`scripts/smoke-browser.mjs`); hardened integer-cent overflow safety (`Number.isSafeInteger`), multi-tab write leases (`WRITER_LEASE_KEY` + `SaveConflictError` + `FutureSchemaError` + `writeGeneration` cancellation), and exact telescoping activity unit math (`awardDiscreteUnitsForActivity`); lazy-loaded Phaser and secondary screens, dropping the initial entry chunk by **70.6%** (`2,026.50 kB` -> `595.15 kB`).
  - **G02-B — Original Art & Interactive Living Room**: Shipped **29 verified local 16-bit RGBA PNG sprites** under `public/assets/sprites/` (tracked in `public/assets/MANIFEST.json`) covering the cozy Smalltown isometric room shell, modular Tier 1/2/3 furniture slots, animated hero poses, 4 off-home activity vignettes (Courier, Barista, Night Bookkeeping, Live Club), and 8 character portraits (Hero + 7 Smalltown regulars), with automatic fallback to `pixelRoomRenderer.ts` and inline SVG portraits. Added interactive room hotspots (`Desk`, `Bed`, `PC`, `Door`, `Decor`) with contextual action drawers and off-home vignette switching so the hero is never shown at home while working or playing live poker.
  - **G02-C — First 15–30 Minutes Career Depth & Balance**: Added prerequisite-gated progression (`Night Bookkeeping Shift`, `Pot Odds & Stack Sizing`, `Aggression & Bluff Spots`, `Live Table Composure`, free `Twilight Walk` tilt reset, `Balanced Bento Box`), 5 Tier 3 room upgrades, 7th local rival Clara "Bookshop" Lin + `After-Hours Bookshop (HU)` venue, 2 non-luck-gated Chapter 1 goals, exact-vs-estimate stat clarity scopes, and a deterministic 25-minute balance & anti-softlock simulation (`scripts/balance-sim.ts`).

## Project Structure

- `src/core/` — Pure deterministic simulation (`engine.ts`, `economy/ledger.ts`, `delivery/delivery.ts`, `builds/builds.ts`, `progression/effects.ts`, `poker/nlheSimulator.ts`, `poker/handEvaluator.ts`), decoupled from React, Phaser, DOM, and Node.
- `src/content/` — Data catalogs (`catalogs/gameCatalog.ts`, `catalogs/validateCatalog.ts`) and localization dictionary (`locales/en.ts`).
- `src/adapters/` — Injectable `Clock`, deterministic `Mulberry32Rng`, versioned IndexedDB/localStorage `SaveStorageAdapter` (with write-lease & future-schema guards + `SharedInMemoryBacking`), and mute-aware Web Audio UI tones.
- `src/application/store/gameStore.ts` — Zustand store, write-generation save cancellation, cross-tab conflict sync, and React-to-Phaser snapshot publishing.
- `src/game/` — Lazy-loaded Phaser `RoomScene` & `TableScene`, sprite catalog & preloader (`assets/spriteCatalog.ts`), procedural pixel-art fallback (`assets/pixelRoomRenderer.ts`), and `bridge/gameBridge.ts`.
- `src/ui/` — Mobile-first portrait screens (`TitleScreen`, `HomeScreen`, lazy `CareerScreen`, `CharacterScreen`, `WorldScreen`) and reusable components (`PhaserCanvasHost`, `CompetitionBroadcastView`, `NpcPortrait`, `TopStatusBar`, `BottomNav`).
- `public/assets/sprites/` — 29 local 16-bit RGBA PNG assets (indexed in `public/assets/MANIFEST.json`).
- `scripts/` — Static analysis (`lint-static.mjs`), deterministic 25-minute balance simulation (`balance-sim.ts`), and headless Chromium E2E smoke + evidence capture (`smoke-browser.mjs`).
- `tests/` — Vitest unit and integration suites (**33 tests across 6 files**).
- `docs/evidence/g02/` — Shareable headless Chromium screenshots covering Title (`393x852`, `375x667`, `320x568`), Starter Room, Desk Hotspot, Work Vignette, Study Loop, Room Shop, Locals, Character Build, Live Club, Poker Table, Upgraded Room, and Desktop (`1440x900`).

## Commands (Bun — Single Canonical Lockfile `bun.lock`)

```bash
bun install --frozen-lockfile   # Reproducible install (verified with Bun 1.4.5)
bun run dev                     # Local Vite dev server on port 3000
bun run typecheck               # Strict TypeScript check (tsc --noEmit)
bun run lint                    # Strict unused-symbol + static pattern lint (scripts/lint-static.mjs)
bun run test                    # Vitest unit & integration suite (33 tests across 6 files)
bun run balance:sim             # Deterministic 25-minute career balance & anti-softlock simulation
bun run build                   # Production Vite build into dist/ (excludes reference attachments)
bun run smoke:browser           # Headless Chromium E2E smoke + evidence capture (requires dev server on :3000)
```

> **Note on Lint & CI**: TypeScript 7.0 is incompatible with current `typescript-eslint`, so `bun run lint` runs `scripts/lint-static.mjs` (`tsc --noEmit --noUnusedLocals --noUnusedParameters` plus targeted runtime-safety checks). `.github/workflows/ci.yml` defines a minimal CI workflow mirroring local checks; **local verification passed, while remote GitHub Actions execution has not been triggered from this sandbox**.

## Persistence, Assets & Verification Disclosures

- **Save Compatibility**: Local-first Schema v1 (`SAVE_SCHEMA_VERSION = 1`). Existing G01 v1 saves load cleanly without resetting progress; unknown future schema versions trigger a non-destructive read-only lock (`FutureSchemaError`) and never overwrite newer data.
- **Asset Provenance**: All 29 shipped runtime PNGs in `public/assets/sprites/` are static local build assets generated and alpha-cleaned during G02 production (zero runtime generative APIs, zero copied third-party artwork). If any PNG fails to load, `RoomScene` and `NpcPortrait` automatically fall back to the original procedural canvas/SVG layer (`pixelRoomRenderer.ts` / `NpcPortrait.tsx`). Reference attachments in `public/assets/aistudio/` are never loaded at runtime and are automatically stripped from `dist/` during `vite build`.
- **Verification Scope**: Browser checks (`bun run smoke:browser`) ran in **headless Chromium** across `393x852`, `375x667`, `320x568`, and `1440x900` — physical iPhone Safari / Capacitor WebView testing has **not** been executed. Economy balance was verified via deterministic simulation (`scripts/balance-sim.ts`), not human playtesting.

## Next Ranked Tasks (Deferred to G03 — Not Started)

1. **Multi-Frame Sprite Sheets & Room Micro-Animation**: Upgrade single-frame furniture/character PNGs to dedicated multi-frame sprite sheets (typing hands, swimming aquarium fish, window dust motes) and add audio/visual arrival fanfare.
2. **Chapter 2 Harbor City & Mid-Career Progression**: Introduce a second city hub, higher-stakes cash rooms, rival rematch arcs, and deeper Technique unlocks.
3. **Separate MTT / SNG Tournament Accounting & 9-Max Tables**: Build isolated tournament buy-in/payout accounting and 9-max table layouts without altering the deterministic Cash NLHE core.
4. **Playtest Tuning & Localization Pass**: Run real human playtests on the first 30-minute curve and extract all remaining UI strings into `src/content/locales/en.ts` for multi-language readiness.
5. **Capacitor iOS Packaging & Physical Device Profiling**: Package for iOS WKWebView and profile real-device touch ergonomics, background clock resume, memory footprint, and thermal/battery behavior.
