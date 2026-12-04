# Poker Life: Zero to Legend — Wave G01 Build Report

**Wave**: G01 — Foundation Hardening + Premium First Experience (Rev 1.0)  
**Date**: 2026-12-04  
**Baseline Reference**: `ClubBoss/poker-life-game`, main tree `ea42118a68ff2e837dd27cf0917aacb70c4c5060`

---

## 1. Stage & Atlas Task Status

| Stage | Status | Summary |
| :--- | :---: | :--- |
| **G01-A (P0 Functional Trust & Hardening)** | **DONE** | Clock chronology & 8h cap enforcement, strict integer-cent ledger + discretionary living reserve, deep save validation + monotonic revision + cross-tab sync, deterministic delivery ordering + owned-item equip swap, Vite 8 & `package.json` hygiene, `dist/` reference exclusion. |
| **G01-B (Art Direction & First 5 Minutes)** | **DONE** | Cozy twilight-and-amber isometric room upgrade (`288x224`, dithering, sunbeams, 4-frame hero & aquarium loops, off-home Courier/Barista/Live Club vignettes), room-led `TitleScreen` with above-the-fold CTA across all tested viewports (`393x852`, `430x932`, `375x667`, `320x568`, `1440x900`), compact mobile HUD (`104px` = `12.2%` of `852px`), living-game `HomeScreen`. |
| **G01-C (Coherent Game Feel, Progression & Handoff)** | **DONE** | Cohesive surface/typography pass across `CareerScreen`, `CharacterScreen`, and `WorldScreen`; owned room gear switcher; bespoke pixel-styled SVG portraits for all 6 Smalltown regulars; upgraded Phaser `TableScene` & data-backed `CompetitionBroadcastView` takeaways; 2-round real headless Chromium visual & functional verification; updated `README.md` & `docs/BUILD_REPORT.md`. |

### Atlas Task ID Mapping

| Atlas ID | Status | Implementation Evidence |
| :--- | :---: | :--- |
| `CORE-01` / `CORE-02` | **DONE** | `src/core/engine.ts` chronological event queue; `tests/unit/g01Hardening.test.ts` |
| `IDLE-01` | **DONE** | Bounded 8h offline catch-up with single consumption of `nowMs` and active-activity rebasing (`processClockTick`) |
| `ECO-01` / `ECO-02` / `ECO-03` | **DONE** | `src/core/economy/ledger.ts` strict integer/finite validation, zero silent clamping, discretionary `$50.00` living reserve protection vs essential food/free recovery |
| `DEL-01` / `DEL-02` | **DONE** | `src/core/delivery/delivery.ts` chronological arrival sorting, no unintended downgrade on arrival, intentional `equipOwnedItem` + UI switcher in `WorldScreen.tsx` |
| `SAVE-01` | **DONE** | `src/adapters/storage/saveStorage.ts` deep schema validation, monotonic `saveRevision`, IndexedDB vs localStorage newest-candidate selection, serialized write queue, future-schema guard, and `BroadcastChannel` + `storage` cross-tab conflict recovery in `gameStore.ts` / `App.tsx` |
| `QA-01` | **DONE** | `tests/unit/g01Hardening.test.ts` (6 new regression tests; 21/21 total tests passing) + 2-round headless Chromium verification |
| `ART-01` / `ART-02` / `ART-03` | **DONE** (with provisional procedural disclosure) | `src/game/assets/pixelRoomRenderer.ts`, `src/game/scenes/RoomScene.ts`, `src/ui/components/NpcPortrait.tsx`, `public/assets/MANIFEST.json` |
| `UX-01` / `UX-02` | **DONE** | `src/ui/screens/TitleScreen.tsx`, `src/ui/screens/HomeScreen.tsx`, `src/ui/components/TopStatusBar.tsx`, `src/ui/components/BottomNav.tsx` |
| `RPG-05` | **DONE** | Concrete reward banners (`lastCompletionFeedback`), discretionary spendable budget strip, owned-item equip toggle, and clear Stat Clarity previews |
| `SIM-04` | **DONE** | `src/game/scenes/TableScene.ts` + `src/ui/components/CompetitionBroadcastView.tsx` (visual & clarity upgrade only; deterministic NLHE RNG/settlement completely untouched) |
| `PLAY-01` | **DONE** | Verified full first-career flow in headless Chromium (`Begin Career` -> Work -> Delivery -> Character -> Cash Table -> Reload persistence) |

---

## 2. Changed & Added Files

### Core Simulation & Adapters (G01-A)
- `src/core/economy/ledger.ts` — Strict integer validation, removed silent `Math.max(0, ...)` clamping, added `PurchaseCategory` (`essential` vs `discretionary`) and `getDiscretionaryCashCents`, expanded `processedTxIds` rolling buffer to 500.
- `src/core/delivery/delivery.ts` — Enforced discretionary living-reserve check on `canOrderEquipment`, deterministic arrival sort `(arrivalAtMs, orderedAtMs, orderId)`, downgrade guard on arrival, and new `equipOwnedItem(state, itemId)`.
- `src/core/engine.ts` — Refactored `processClockTick` into a chronological event loop across deliveries, competition settlements, and queued activities with strict 8h offline cap enforcement and activity rebasing; re-exported `equipOwnedItem`.
- `src/adapters/storage/saveStorage.ts` — Added deep `isValidGameState`, monotonic `saveRevision`, newest-candidate reconciliation (`selectBestSaveCandidate`), future schema detection, serialized `writeQueue`, and error surfacing.
- `src/application/store/gameStore.ts` — Added smart save cadence (immediate on critical transitions, 10s periodic during active loops), multi-tab conflict handling (`BroadcastChannel` + `storage`), `cmdEquipOwnedItem`, `lastCompletionFeedback`, and extended `RoomViewModel` publishing.
- `tests/unit/g01Hardening.test.ts` — Added 6 unit tests covering offline cap non-double-catchup, chronological delivery-vs-queue ordering, ledger invalid-number/underflow rejection, discretionary reserve enforcement, multi-tab/newest-save selection & corrupt save preservation, and owned-item downgrade safety + intentional equip swap.

### Project Hygiene & Build (G01-A5)
- `vite.config.ts` — Replaced `__dirname` with `import.meta.dirname` (zero Vite 8 deprecation warnings) and added `exclude-aistudio-reference-attachments` `closeBundle` hook to strip `dist/assets/aistudio/` while keeping workspace `public/assets/aistudio/` intact.
- `package.json` — Removed unused template dependencies (`@google/genai`, `dotenv`, `express`, `motion`, `autoprefixer`, `@types/express`).
- `public/assets/MANIFEST.json` — Updated provenance separating shipped original runtime art from reference-only attachments.

### Art Direction, UI & Phaser Rendering (G01-B & G01-C)
- `src/game/bridge/gameBridge.ts` — Extended `RoomViewModel` (`hasLiveCompetition`, `clockHour`, `justInstalledSlot`) and `TableSeatViewModel` (`allIn`, `avatarColor`, `accentColor`).
- `src/game/assets/pixelRoomRenderer.ts` — Rebuilt cozy isometric room (`288x224`), 3D cutaway slab, dithering, golden-hour windows, organic monstera plant, grounded sofa pillow, 4-frame hero & aquarium sprites, visibly distinct Tier 2 upgrades, and clipped off-home pixel-art vignettes (`courier`, `barista`, `live_club`).
- `src/game/scenes/RoomScene.ts` — Wired 4-frame animations, off-home visibility toggle + vignette layer, clock-hour lighting tint, and newly-installed furniture highlight pulse.
- `src/game/scenes/TableScene.ts` — Upgraded online/live table aesthetics, brass-trimmed rail, felt spotlight, pot chip plaque, seat portrait medallions, clear `FOLDED`/`ALL-IN` badges, and non-overlapping active-turn action pills.
- `src/ui/components/NpcPortrait.tsx` — Added original pixel-styled SVG portraits for all 6 Smalltown regulars.
- `src/ui/components/CompetitionBroadcastView.tsx` — Passed `allIn` and NPC avatar colors to `TableScene`, added honest data-backed `sessionTakeaway` summary line, and harmonized twilight surfaces.
- `src/ui/components/TopStatusBar.tsx` & `src/ui/components/BottomNav.tsx` — Tightened mobile sticky chrome to `48px` + `56px` (`104px` total = `12.2%` of `852px`).
- `src/ui/screens/TitleScreen.tsx` — Redesigned room-led title with inline SVG crest, compact 3-way path selector, click-to-edit name, and above-the-fold CTA across all tested viewports including `320x568`.
- `src/ui/screens/HomeScreen.tsx` — Living-game room centerpiece + diegetic active-progress strip, tappable 5-need condition meters, completion reward banner, delivery/queue strips, and unified Daily Actions deck.
- `src/ui/screens/WorldScreen.tsx`, `src/ui/screens/CareerScreen.tsx`, `src/ui/screens/CharacterScreen.tsx`, `src/App.tsx` — Harmonized twilight surfaces, added living-reserve spendable readout + owned room gear switcher (`cmdEquipOwnedItem`), added `NpcPortrait` medallions on Locals & Career venue cards, and added non-blocking multi-tab/storage warning banners.
- `README.md` & `docs/BUILD_REPORT.md` — Updated handoff documentation truthfully.

---

## 3. Bugs Found, Root Causes, Fixes & Residual Risks

| Issue Found | Root Cause | Fix Applied | Verification Evidence | Residual Risk |
| :--- | :--- | :--- | :--- | :--- |
| **Offline cap double-crediting** | Prior `processClockTick` could leave `lastProcessedAtMs` behind real `nowMs` after capping elapsed time, allowing a second tick to re-consume capped offline time. | Always advance `lastProcessedAtMs = nowMs` and rebase still-running activities past the 8h horizon. | `tests/unit/g01Hardening.test.ts` (offline cap regression test) | Low — covered by deterministic `FakeClock` tests. |
| **Retroactive delivery boost on queued tasks** | Prior loop resolved all deliveries before advancing earlier queued activities. | Unified chronological event loop processing earliest `(arrivalAtMs, expectedEndAtMs, nextUnitAtMs)` in exact timestamp order. | `tests/unit/g01Hardening.test.ts` (chronological delivery-vs-queue test) | Low — unit-tested with interleaved timestamps. |
| **Silent balance clamping & discretionary overspending** | Prior ledger used `Math.max(0, ...)` on committed balance underflow and allowed equipment purchases to dip into `$50.00` protected living reserve. | Replaced silent clamping with strict integer validation & explicit refusal; enforced `'discretionary'` reserve check on `canOrderEquipment` while preserving `'essential'` food and free actions. | `tests/unit/g01Hardening.test.ts` + headless Chromium test showing `Dual-Screen Study Rig` disabled with `"I still need money for food and rent ($50.00 protected)."` | Low — essential vs discretionary categories are explicit in ledger API. |
| **Vite 8 `__dirname` deprecation & reference assets leaking into `dist/`** | `vite.config.ts` used CommonJS `__dirname` and Vite copied `public/assets/aistudio/` into `dist/`. | Switched to `import.meta.dirname` and added `exclude-aistudio-reference-attachments` `closeBundle` plugin. | `npm run build` zero config warnings + `test ! -d dist/assets/aistudio && test -d public/assets/aistudio` exit 0. | None for `vite build`. |
| **Round 1 Visual Defect: Courier road dash overflow** | `drawOffHomeVignette` drew wrapped road dashes at `vx + dx` without canvas clipping, bleeding 6px past the right border of the inset box. | Added `ctx.save() / ctx.rect(...) / ctx.clip() / ctx.restore()` around vignette drawing and refined street/bicycle details. | Verified clean clipping in `.playwright-cli/g01_r2_home_work_393.png`. | None. |
| **Round 1 Visual Defect: Table action pill overlapping top cards** | Top-seat `SB`/`BB` badge placed at `sy + boxH/2 + 8` collided with opponent hole cards. | Repositioned center-seat action pill beside the seat plaque (`sx - boxW/2 - 26`, `sy`) away from cards and Dealer puck. | Verified zero overlap in `.playwright-cli/g01_r2_table_393.png`. | Low — 6-max side badges stay clear of inward-facing cards. |
| **Round 1 Visual Defect: `320x568` CTA 25px below fold & redundant Character banner** | Title vertical padding pushed CTA to `593px` on `320x568`; `CharacterScreen` duplicated global Toast text. | Tightened narrow-viewport Title padding (`ctaBottom: 561 <= 568`) and removed redundant local Character banner. | Verified `aboveFold: true` at `320x568` in `.playwright-cli/g01_r2_title_320.png`. | None. |
| **Residual Risk: Bundle size & ESLint** | Phaser 4 keeps main JS chunk at ~2.03 MB minified (~548 kB gzipped); `npm run lint` runs `tsc --noEmit` (no ESLint config installed yet). | Preserved existing architecture without introducing churn; logged as top next tasks. | Observed in `npm run build` output. | Medium for future mobile load-time budget; split Phaser chunk in next wave. |

---

## 4. Exact Verification Command Outputs

- **Typecheck (`npm run typecheck`)**: `tsc --noEmit` — **0 errors** (Exit 0).
- **Lint (`npm run lint`)**: `tsc --noEmit` — **0 errors** (Exit 0).
- **Unit & Integration Tests (`npm test`)**:
  - `tests/integration/fullCareerLoop.test.ts` (1 test) — **PASS**
  - `tests/unit/g01Hardening.test.ts` (6 tests) — **PASS**
  - `tests/unit/coreInvariants.test.ts` (9 tests) — **PASS**
  - `tests/unit/pokerEngine.test.ts` (5 tests) — **PASS**
  - **Total**: `4 passed (4)`, `21 passed (21)` (Exit 0).
- **Production Build (`npm run build`)**:
  - `dist/index.html` `1.60 kB` (gzip `0.71 kB`)
  - `dist/assets/index-*.css` `26.79 kB` (gzip `6.28 kB`)
  - `dist/assets/index-*.js` `2,026.50 kB` (gzip `547.98 kB`)
  - Zero Vite config warnings.
- **Reference Attachment Exclusion Check**:
  - `test ! -d dist/assets/aistudio && test -d public/assets/aistudio` — **PASS (Exit 0)**.
- **Headless Chromium Verification (`playwright-cli` on `http://localhost:3000`)**:
  - Console errors / warnings: **0 errors, 0 warnings**.
  - Viewport layout & CTA checks (`overflowX: false` on all 5):
    - `393x852`: `aboveFold: true` (`ctaBottom: 720`)
    - `430x932`: `aboveFold: true` (`ctaBottom: 774`)
    - `375x667`: `aboveFold: true` (`ctaBottom: 620`)
    - `320x568`: `aboveFold: true` (`ctaBottom: 561` after Round 2 fix)
    - `1440x900`: `aboveFold: true` (`ctaBottom: 772`)
  - Home sticky HUD at `393x852`: `TopStatusBar (48px) + BottomNav (56px) = 104px` (`12.2%`, under 15% cap).
  - First-career smoke flow verified live: `Begin Career` -> Mentor dismiss -> `Bike Courier Run` (off-home vignette shown, `Stop & Keep` paid wages) -> World Shop (`Ergonomic Studio Chair` `$40.00` ordered; `Dual-Screen Study Rig` `$95.00` refused with `"I still need money for food and rent ($50.00 protected)."`) -> Character `+1 Intelligence` allocation -> Career `MicroNet Heads-Up Room` `$25.00` cash table (`TableScene` rendered, `Simple`/`Advanced` feed toggled, settled to Career Lv 2) -> Real-time Chair arrival auto-installed Tier 2 Chair in Room + enabled `Owned Room Gear` switcher -> `playwright-cli reload` restored exact `$100.00 · Lv 2 · Steady` state without duplicate crediting.

---

## 5. Visual Verification, Assets & Provisional Art Disclosure

- **Screenshots Inspected (`.playwright-cli/`)**:
  - Round 1: `g01_r1_title_393.png`, `g01_r1_title_320.png`, `g01_r1_title_1440.png`, `g01_r1_home_393.png`, `g01_r1_home_work_393.png`, `g01_r1_world_shop_393.png`, `g01_r1_world_locals_393.png`, `g01_r1_character_393.png`, `g01_r1_career_393.png`, `g01_r1_table_393.png`, `g01_r1_result_393.png`, `g01_r1_home_upgraded_393.png`.
  - Round 2 (post-fix verification): `g01_r2_title_320.png`, `g01_r2_home_work_393.png`, `g01_r2_table_393.png`, `g01_r2_home_upgraded_393.png`.
- **Asset Sources & Honest Provisional Art Disclosure**:
  - All shipped visual assets are **100% original procedural pixel-art canvases and inline SVGs** (`src/game/assets/pixelRoomRenderer.ts`, `src/ui/components/NpcPortrait.tsx`, `src/ui/screens/TitleScreen.tsx`), authored without copying third-party art or calling runtime AI services.
  - While the isometric room, lighting, furniture tiers, protagonist loops, and vignettes are substantially closer to the cozy pixel-art diorama target, **procedural canvas art remains a modular provisional tier** compared to hand-painted pixel-art sprite sheets by a dedicated pixel artist. Every slot (`bed`, `desk`, `chair`, `computer`, `decor`, `hero`) is isolated by texture key so external sprite sheets can be dropped in 1-for-1 without touching simulation code.
  - Physical iPhone / Capacitor WebView testing has **not** been run in this environment; all browser assertions apply strictly to headless Chromium.

---

## 6. First-Career Flow & Save Compatibility

- Existing `SAVE_SCHEMA_VERSION = 1` saves remain 100% readable (`saveRevision` defaults cleanly to `0` when upgrading an older v1 record).
- Corrupt JSON or schema-invalid payloads are quarantined and never overwrite valid primary/backup saves; unknown future schema versions trigger a non-destructive read-only lock instead of wiping data.
- `public/assets/aistudio/` remains present in the workspace for design reference and is automatically removed from `dist/assets/aistudio/` on every production build.

---

## 7. Next 3–5 Ranked Tasks (Not Started)

1. **Hand-Authored Pixel-Art Sprite Sheet Pass**: Replace the procedural isometric room, Tier 1/2 furniture, and protagonist canvas layers with bespoke hand-authored pixel-art atlases using the existing modular slot keys.
2. **Code Splitting & Static Analysis Hygiene**: Dynamic-import Phaser scenes to drop the initial JS bundle well under 500 kB, and add ESLint + automated Playwright E2E scripts.
3. **Smalltown Content Expansion**: Add 2–3 additional work paths, meal/recovery items, study modules, and rival progression events to deepen the first 30–60 minutes before Chapter 2.
4. **Chapter 2 Harbor City & Tournament Engine**: Introduce Harbor City venues, separate MTT/SNG tournament accounting, 9-max table support, and rival boss matches.
5. **Capacitor iOS Packaging & Physical Device Profiling**: Build and profile on real iPhone Safari / WKWebView for touch ergonomics, background/foreground clock resume, and thermal/battery budgets.
