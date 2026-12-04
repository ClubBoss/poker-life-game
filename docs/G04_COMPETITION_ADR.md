# ADR — G04-C (`SIM-05`): Competition Engine R&D Evaluation

- **Status:** `REVIEW` (Isolated R&D prototype only — **production NLHE engine `nlhe-1.0.0` remains authoritative**)
- **Wave:** G04 (`SIM-05`)
- **Date:** 2026-12-04
- **Owner Decision Required:** Keep production `nlhe-1.0.0`, iterate on `event-sim-rd-0.1.0`, or promote `event-sim-rd-0.1.0` in a future wave.

---

## 1. Context

Poker Life currently resolves all Cash matches, Free Practice tables, and replayable sessions with `src/core/poker/nlheEngine.ts` (`nlhe-1.0.0`), a deterministic full-deck seeded No-Limit Hold'em engine supporting 10-hand Heads-Up (HU) and 6-Max sessions.

During early G01–G03 balancing and player UX reviews, two competing tensions surfaced:

1. **Poker authenticity vs. short-session skill readability:** In a 10-hand real-card NLHE session, deck variance (`sd ≈ 24–54` chips) completely dominates skill and condition differences in any single session. A player who studies aggressively and equips starter gear sees almost the same single-session win probability (`45.9%`) as an untrained starter (`45.4%`), and even a heavily tilted/fatigued player (`Energy 18 / Focus 22 / Tilt 72`) wins `55.4%` of 10-hand HU samples because card runouts overwhelm edge over 10 hands.
2. **Mobile legibility & causal explanation:** Reading raw street-by-street NLHE actions (`preflop / flop / turn / river`) takes significant vertical screen space and does not naturally explain *why* a session went well or poorly in terms of the RPG stats (Attributes, Style Loadout, Energy/Focus/Tilt, and Variance).

G04-C builds an isolated, zero-production-impact Event-Beat Competition Prototype (`src/core/competition/eventCompetitionPrototype.ts`, `event-sim-rd-0.1.0`) under a shared input contract so the team can evaluate both architectures with deterministic 1,000-seed data before making any production decision.

---

## 2. Isolation Boundary & Shared Contract

- **Production untouched:** `src/core/poker/nlheEngine.ts`, `src/core/engine.ts` competition settlement, Cash ledger accounting, `GameState`, and `SAVE_SCHEMA_VERSION = 1` saves were **not** modified by `SIM-05`.
- **Isolated prototype module:** `src/core/competition/eventCompetitionPrototype.ts` (`event-sim-rd-0.1.0`) accepts the exact same hero profile (`attributes`, `needs`, `loadout`, `skills`), opponent roster (`NpcProfile[]`), stake config (`format`, `hands`, `smallBlind`, `bigBlind`, `buyInChips`), and deterministic integer seed.
- **Explicitly labeled optional preview:** Accessible under **Profile -> Competition Lab (R&D Preview · $0 · 0 XP)** (`CompetitionPrototypeSheet.tsx`), displaying a clear notice that simulations use `$0`, grant `0 XP`, and never mutate saved career state.
- **Reproducible benchmark harness:** `scripts/compare-competition-engines.ts` (`bun run compare:sim`), running **1,000 seeds per scenario** across 9 test scenarios plus a **100-seed determinism verification** for both engines.

---

## 3. 1,000-Seed Benchmark Results

Command: `bun run compare:sim` (executed locally on 2026-12-04).

- **Determinism (100 seed pairs):** `nlhe-1.0.0 = PASS`, `event-sim-rd-0.1.0 = PASS`
- **Negative virtual stacks across all 9,000 runs per engine:** `nlhe-1.0.0 = 0`, `event-sim-rd-0.1.0 = 0`

| Scenario (1,000 seeds each) | Engine | Win % | Tie % | Mean Net (chips) | StdDev | Range (chips) | ms / session | Neg Stacks |
| --- | --- | ---: | ---: | ---: | ---: | :---: | ---: | ---: |
| **1. HU Skill Parity** (Starter vs Maya) | `nlhe-1.0.0` | 45.4% | 2.0% | +1.65 | 35.48 | [-60, +60] | 1.4025 | 0 |
| | `event-sim-rd-0.1.0` | 57.6% | 3.5% | +2.99 | 13.84 | [-42, +48] | 0.0458 | 0 |
| **2. HU Trained Hero** (Attrs 4, Skills Lv 4 vs Maya) | `nlhe-1.0.0` | 45.9% | 1.8% | +2.33 | 36.99 | [-60, +60] | 0.6444 | 0 |
| | `event-sim-rd-0.1.0` | 85.1% | 1.4% | +16.22 | 14.28 | [-29, +54] | 0.0277 | 0 |
| **3. HU Strained / Tilted** (E18 / F22 / T72 vs Arthur) | `nlhe-1.0.0` | 55.4% | 6.0% | +1.67 | 23.68 | [-60, +60] | 0.8914 | 0 |
| | `event-sim-rd-0.1.0` | 18.4% | 1.5% | -13.39 | 14.89 | [-50, +35] | 0.0331 | 0 |
| **4. HU Sharp / Rested** (E95 / F94 / T0 vs Arthur) | `nlhe-1.0.0` | 48.8% | 8.5% | +0.15 | 25.79 | [-60, +60] | 0.5192 | 0 |
| | `event-sim-rd-0.1.0` | 50.6% | 3.0% | +0.97 | 14.43 | [-43, +42] | 0.0150 | 0 |
| **5. Style: Pressure vs Control** (vs Arthur) | `nlhe-1.0.0` | 52.3% | 4.2% | -1.81 | 30.09 | [-60, +60] | 0.9695 | 0 |
| | `event-sim-rd-0.1.0` | 42.2% | 3.3% | -1.97 | 15.03 | [-45, +41] | 0.0402 | 0 |
| **6. Style: Control vs Pressure** (vs Maya) | `nlhe-1.0.0` | 42.8% | 2.5% | -0.48 | 33.72 | [-60, +60] | 0.8055 | 0 |
| | `event-sim-rd-0.1.0` | 56.7% | 2.9% | +3.16 | 14.61 | [-36, +44] | 0.0332 | 0 |
| **7. Style: Adaptive vs Control** (vs Arthur) | `nlhe-1.0.0` | 52.9% | 4.2% | +0.35 | 27.51 | [-60, +60] | 0.5340 | 0 |
| | `event-sim-rd-0.1.0` | 57.5% | 2.5% | +3.55 | 15.15 | [-45, +43] | 0.0296 | 0 |
| **8. Free Practice 6-Max** (Starter vs Smalltown Table) | `nlhe-1.0.0` | 38.3% | 5.7% | +1.30 | 53.78 | [-60, +244] | 0.9444 | 0 |
| | `event-sim-rd-0.1.0` | 45.4% | 3.1% | -1.94 | 18.05 | [-49, +51] | 0.0157 | 0 |
| **9. Short-Stack Edge Case** (8 chips / 4 BB HU) | `nlhe-1.0.0` | 27.3% | 3.7% | -1.37 | 11.28 | [-8, +50] | 0.3597 | 0 |
| | `event-sim-rd-0.1.0` | 46.0% | 8.8% | +0.98 | 5.27 | [-8, +37] | 0.0223 | 0 |

---

## 4. Architectural Tradeoff Analysis

| Criterion | Production `nlhe-1.0.0` (Full-Deck NLHE) | R&D `event-sim-rd-0.1.0` (Event-Beat Sim) |
| --- | --- | --- |
| **Poker Authenticity** | **High.** Real 52-card Fisher-Yates shuffled deck, exact 7-card hand evaluation, genuine flop/turn/river runouts, fair deck (skills never rig cards). | **Abstracted.** Models pivotal poker spots (3-bet squeeze, bluff catch, turn barrel, river trap, tilt check) rather than literal dealt cards. |
| **Skill & Preparation Signal (10-hand window)** | **Weak.** Trained hero vs. starter shows only `+0.5%` win-rate lift (`45.4% -> 45.9%`) and tilted hero (`55.4%`) out-wins rested hero (`48.8%`) due to extreme 10-hand card variance (`sd 24–54`). | **Strong & Honest.** Trained hero lifts win rate to `85.1%` (`+16.22` chips) while still losing `~13.5%` to variance; tilted hero drops to `18.4%` (`-13.39` chips) while still able to spike lucky runs (`+35` max). |
| **Style Triangle Legibility** | **Obscured.** Style matchups are buried under deck noise over 10 hands. | **Clear.** Control beats Pressure (`56.7%`), Pressure loses to Control (`42.2%`), Adaptive beats Control (`57.5%`). |
| **Mobile Readability & Explanation** | Compact hand log requires poker literacy to diagnose whether a loss came from tilt, style mismatch, or cooler variance. | Each beat explicitly attributes outcome to **Preparation**, **Style**, **Condition**, and **Variance**, producing an immediate coaching summary (`keyTakeaway`). |
| **CPU Performance** | `0.36–1.40 ms/session` (still fast for single sessions; heavier for 10,000-seed batch balancing). | `0.015–0.046 ms/session` (**~20–35× faster**). |
| **Maintenance & Replay Trust** | High player trust for poker enthusiasts because every hand can be audited down to hole cards and board texture. | Requires careful narrative variety and calibration so players never suspect "scripted" outcomes; loses literal hole-card inspection. |

---

## 5. Unresolved Risks

1. **Core Poker Identity Risk:** Poker players expecting real cards and auditable hand histories may perceive an event-beat engine as less authentic if it completely replaces `nlhe-1.0.0` for headline Cash matches.
2. **Calibration Sensitivity:** Notice that in Scenario 1 (`Starter vs Maya`), `event-sim-rd-0.1.0` currently gives the starter `57.6%` win rate because Maya's `Pressure` archetype is slightly more tilt-prone than starter Alex's neutral baseline. Production use would require per-NPC difficulty curve calibration (`Starter vs Maya ≈ 48–52%`).
3. **Narrative Repetition:** Without a larger beat template pool or hybrid card-context flavor, repeated event-beat sessions could start reading repetitively after 20+ matches.
4. **Short-Stack Multiway Fidelity:** In 6-max and 4-BB edge cases, abstract beats approximate side pots rather than resolving exact multiway equity splits.

---

## 6. Recommendation & Owner Decision Gate

- **Current Status:** **`REVIEW`** (do not switch production in G04).
- **Recommended Path:** **`ITERATE` (Hybrid / Dual-Layer Direction)** rather than an immediate full replacement:
  1. **Keep `nlhe-1.0.0` authoritative for production Cash matches and Free Practice** right now to preserve 100% fair-deck poker authenticity and existing replay compatibility.
  2. **Consider two concrete options for G05+ owner approval:**
     - **Option A — Hybrid Attribution Layer on top of `nlhe-1.0.0`:** Keep real cards in `nlhe-1.0.0`, increase decision-weight separation for trained skills/fatigue/tilt across 15–20 hand sessions (or add an explicit coaching attribution summary derived from actual NLHE decision mistakes vs. showdown equity variance).
     - **Option B — Promote `event-sim-rd-0.1.0` for Fast/Idle Career Events or Full Replacement:** Calibrate Scenario 1 parity to `49–51%`, expand beat templates with authentic poker board context, and run human playtest A/B feedback comparing literal card replay vs. event-beat coaching replay before replacing production Cash resolution.

No production engine switch will occur until the project owner reviews this ADR and approves a path.
