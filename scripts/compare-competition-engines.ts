import { performance } from 'node:perf_hooks';
import { simulateEventCompetition } from '../src/core/competition/eventCompetitionPrototype';
import { createInitialGameState } from '../src/core/engine';
import { simulatePokerSession } from '../src/core/poker/nlheSimulator';
import type { AttributesState, BuildLoadout, NeedsState, SkillId, SkillProgress } from '../src/core/types';

interface ScenarioSpec {
  id: string;
  label: string;
  venueId: string;
  heroStartingChips: number;
  attributes?: Partial<AttributesState>;
  skillLevel?: number;
  needs?: Partial<NeedsState>;
  equippedTechniqueIds?: string[];
}

interface EngineMetrics {
  seeds: number;
  winRatePct: number;
  tieRatePct: number;
  meanNetChips: number;
  stdDevNetChips: number;
  minNetChips: number;
  maxNetChips: number;
  negativeStackCount: number;
  runtimeMs: number;
  msPerSession: number;
}

const SEEDS_PER_SCENARIO = 1000;

const SCENARIOS: ScenarioSpec[] = [
  {
    id: 'skill_parity_hu',
    label: 'HU Skill Parity (Starter vs Maya)',
    venueId: 'online_micro_hu',
    heroStartingChips: 60,
  },
  {
    id: 'skill_advantage_hu',
    label: 'HU Trained Hero (Attrs 4, Skills Lv 4 vs Maya)',
    venueId: 'online_micro_hu',
    heroStartingChips: 60,
    attributes: { intelligence: 4, perception: 4, composure: 4, stamina: 4, charisma: 3 },
    skillLevel: 4,
  },
  {
    id: 'strained_tilted_hu',
    label: 'HU Strained/Tilted Form (Energy 18, Focus 22, Tilt 72 vs Arthur)',
    venueId: 'live_smalltown_hu',
    heroStartingChips: 60,
    needs: { energy: 18, focus: 22, tilt: 72, mood: 30, hunger: 35 },
  },
  {
    id: 'sharp_rested_hu',
    label: 'HU Rested/Sharp Form (Energy 95, Focus 94, Tilt 0 vs Arthur)',
    venueId: 'live_smalltown_hu',
    heroStartingChips: 60,
    needs: { energy: 95, focus: 94, tilt: 0, mood: 92, hunger: 90 },
  },
  {
    id: 'style_pressure_vs_control',
    label: 'Style: Pressure Loadout vs Arthur (Control)',
    venueId: 'live_smalltown_hu',
    heroStartingChips: 60,
    equippedTechniqueIds: ['calculated_bluff', 'initiative'],
  },
  {
    id: 'style_control_vs_pressure',
    label: 'Style: Control Loadout vs Maya (Pressure)',
    venueId: 'online_micro_hu',
    heroStartingChips: 60,
    equippedTechniqueIds: ['disciplined_fold', 'trap_line'],
  },
  {
    id: 'style_adaptive_vs_control',
    label: 'Style: Adaptive Loadout vs Arthur (Control)',
    venueId: 'live_smalltown_hu',
    heroStartingChips: 60,
    equippedTechniqueIds: ['pattern_recognition', 'opponent_adjustment'],
  },
  {
    id: 'free_practice_6max',
    label: 'Free Practice 6-Max (Starter vs Smalltown Table)',
    venueId: 'practice_6max',
    heroStartingChips: 60,
  },
  {
    id: 'edge_short_stack_hu',
    label: 'Edge Case: Short-Stack Budget (8 chips / 4 BB HU)',
    venueId: 'online_micro_hu',
    heroStartingChips: 8,
  },
];

function buildSkills(level: number): Record<SkillId, SkillProgress> {
  return {
    study_craft: { level, xp: 0 },
    table_reads: { level, xp: 0 },
    bankroll_discipline: { level, xp: 0 },
    pressure_play: { level, xp: 0 },
    live_presence: { level, xp: 0 },
    endurance: { level, xp: 0 },
  };
}

function summarize(nets: number[], negativeStackCount: number, runtimeMs: number): EngineMetrics {
  const n = nets.length;
  let wins = 0;
  let ties = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const v of nets) {
    if (v > 0) wins += 1;
    else if (v === 0) ties += 1;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const mean = sum / n;
  let sq = 0;
  for (const v of nets) {
    sq += (v - mean) * (v - mean);
  }
  const stdDev = Math.sqrt(sq / n);
  return {
    seeds: n,
    winRatePct: Number(((wins / n) * 100).toFixed(1)),
    tieRatePct: Number(((ties / n) * 100).toFixed(1)),
    meanNetChips: Number(mean.toFixed(2)),
    stdDevNetChips: Number(stdDev.toFixed(2)),
    minNetChips: min,
    maxNetChips: max,
    negativeStackCount,
    runtimeMs: Number(runtimeMs.toFixed(1)),
    msPerSession: Number((runtimeMs / n).toFixed(4)),
  };
}

function runScenario(spec: ScenarioSpec) {
  const base = createInitialGameState('student', 1_764_850_000_000);
  const heroAttributes: AttributesState = { ...base.attributes, ...spec.attributes };
  const heroSkills = buildSkills(spec.skillLevel ?? 1);
  const heroNeeds: NeedsState = { ...base.needs, ...spec.needs };
  const heroBuild: BuildLoadout = {
    ...base.build,
    equippedTechniqueIds: spec.equippedTechniqueIds ?? base.build.equippedTechniqueIds,
  };

  // 1. Production NLHE benchmark
  const nlheNets: number[] = [];
  let nlheNeg = 0;
  const t0 = performance.now();
  for (let i = 0; i < SEEDS_PER_SCENARIO; i++) {
    const res = simulatePokerSession({
      seed: `${spec.id}:seed_${i}`,
      venueId: spec.venueId,
      heroName: 'Alex',
      heroStartingChips: spec.heroStartingChips,
      heroAttributes,
      heroSkills,
      heroNeeds,
      heroBuild,
    });
    nlheNets.push(res.netChips);
    if (res.endingHeroChips < 0) nlheNeg += 1;
  }
  const nlheMs = performance.now() - t0;

  // 2. Isolated SIM-05 Event-Beat benchmark
  const evtNets: number[] = [];
  let evtNeg = 0;
  const t1 = performance.now();
  for (let i = 0; i < SEEDS_PER_SCENARIO; i++) {
    const res = simulateEventCompetition({
      seed: `${spec.id}:seed_${i}`,
      venueId: spec.venueId,
      heroName: 'Alex',
      heroStartingChips: spec.heroStartingChips,
      heroAttributes,
      heroSkills,
      heroNeeds,
      heroBuild,
    });
    evtNets.push(res.netChips);
    if (res.endingHeroChips < 0) evtNeg += 1;
  }
  const evtMs = performance.now() - t1;

  return {
    scenario: spec.id,
    label: spec.label,
    nlhe: summarize(nlheNets, nlheNeg, nlheMs),
    eventPrototype: summarize(evtNets, evtNeg, evtMs),
  };
}

// Determinism check (100 repeated seed pairs on both engines)
function verifyDeterminism(): { nlheDeterministic: boolean; eventDeterministic: boolean } {
  const base = createInitialGameState('student', 1_764_850_000_000);
  let nlheOk = true;
  let evtOk = true;
  for (let i = 0; i < 100; i++) {
    const seed = `det_check_${i}`;
    const input = {
      seed,
      venueId: i % 2 === 0 ? 'online_micro_hu' : 'practice_6max',
      heroName: 'Alex',
      heroStartingChips: 60,
      heroAttributes: base.attributes,
      heroSkills: base.skills,
      heroNeeds: base.needs,
      heroBuild: base.build,
    };
    const n1 = simulatePokerSession(input);
    const n2 = simulatePokerSession(input);
    if (n1.netChips !== n2.netChips || n1.events.length !== n2.events.length) nlheOk = false;

    const e1 = simulateEventCompetition(input);
    const e2 = simulateEventCompetition(input);
    if (e1.netChips !== e2.netChips || e1.beats.length !== e2.beats.length) evtOk = false;
  }
  return { nlheDeterministic: nlheOk, eventDeterministic: evtOk };
}

const results = SCENARIOS.map(runScenario);
const determinism = verifyDeterminism();

console.log(`SIM-05 Benchmark Comparison (${SEEDS_PER_SCENARIO} seeds per scenario)`);
console.log(
  `Determinism (100 seed pairs): NLHE=${determinism.nlheDeterministic ? 'PASS' : 'FAIL'}, EventPrototype=${determinism.eventDeterministic ? 'PASS' : 'FAIL'}`,
);
console.log('');

for (const row of results) {
  console.log(`[${row.scenario}] ${row.label}`);
  console.log(
    `  NLHE  : win=${row.nlhe.winRatePct}% tie=${row.nlhe.tieRatePct}% mean=${row.nlhe.meanNetChips} sd=${row.nlhe.stdDevNetChips} range=[${row.nlhe.minNetChips}, ${row.nlhe.maxNetChips}] time=${row.nlhe.runtimeMs}ms (${row.nlhe.msPerSession}ms/s) negStacks=${row.nlhe.negativeStackCount}`,
  );
  console.log(
    `  EVENT : win=${row.eventPrototype.winRatePct}% tie=${row.eventPrototype.tieRatePct}% mean=${row.eventPrototype.meanNetChips} sd=${row.eventPrototype.stdDevNetChips} range=[${row.eventPrototype.minNetChips}, ${row.eventPrototype.maxNetChips}] time=${row.eventPrototype.runtimeMs}ms (${row.eventPrototype.msPerSession}ms/s) negStacks=${row.eventPrototype.negativeStackCount}`,
  );
}

if (!determinism.nlheDeterministic || !determinism.eventDeterministic) {
  process.exit(1);
}
if (results.some((r) => r.nlhe.negativeStackCount > 0 || r.eventPrototype.negativeStackCount > 0)) {
  console.error('Invariant violation: negative ending stack detected.');
  process.exit(1);
}
