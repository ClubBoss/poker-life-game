import {
  NPC_CATALOG,
  TECHNIQUES_CATALOG,
  VENUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { Mulberry32Rng } from '../../adapters/rng/prng';
import type {
  AttributesState,
  BuildLoadout,
  CompetitionEnvironment,
  NeedsState,
  SchoolId,
  SkillId,
  SkillProgress,
  TableFormat,
} from '../types';

/**
 * SIM-05 Isolated Event-Based Competition Prototype (R&D ONLY).
 *
 * STRICT SAFETY BOUNDARIES:
 * - Pure deterministic TypeScript module with zero storage, store, or Cash ledger imports.
 * - NEVER replaces or alters production NLHE simulation (`nlheSimulator.ts`).
 * - Uses isolated virtual chips only; grants $0 Cash and 0 XP in any preview UI.
 * - Explicitly flags every beat as an abstract competition beat (never fakes Hold'em deals or EV).
 */

export const EVENT_PROTOTYPE_VERSION = 'event-sim-rd-0.1.0' as const;

export interface EventCompetitionInput {
  seed: string;
  venueId: string;
  heroName: string;
  heroStartingChips: number;
  heroAttributes: AttributesState;
  heroSkills: Record<SkillId, SkillProgress>;
  heroNeeds: NeedsState;
  heroBuild: BuildLoadout;
  beatCount?: number;
}

export type CompetitionBeatPhase =
  | 'opening_tempo'
  | 'information_read'
  | 'pressure_test'
  | 'composure_check'
  | 'momentum_shift'
  | 'adaptation_window'
  | 'endurance_stretch'
  | 'closing_decision';

export type BeatDriverTag = 'preparation' | 'style' | 'condition' | 'variance';

export interface EventCompetitionBeat {
  beatIndex: number;
  phase: CompetitionBeatPhase;
  phaseLabel: string;
  isAbstractBeat: true;
  rivalId: string;
  rivalName: string;
  rivalSchool: SchoolId;
  headline: string;
  narrative: string;
  driverTag: BeatDriverTag;
  techniqueTriggered?: string;
  heroChipDelta: number;
  heroStackAfter: number;
  preparationEdge: number;
  styleEdge: number;
  conditionEdge: number;
  varianceSwing: number;
}

export interface EventCompetitionCausalSummary {
  preparationContributionChips: number;
  styleContributionChips: number;
  conditionContributionChips: number;
  varianceContributionChips: number;
  heroPrimarySchool: SchoolId;
  topDriverSummary: string;
  honestVarianceNote: string;
}

export interface EventCompetitionResult {
  prototypeVersion: typeof EVENT_PROTOTYPE_VERSION;
  isIsolatedPrototype: true;
  accountingPolicy: 'isolated_virtual_only';
  seed: string;
  venueId: string;
  venueName: string;
  format: TableFormat;
  environment: CompetitionEnvironment;
  beatsPlayed: number;
  startingHeroChips: number;
  endingHeroChips: number;
  netChips: number;
  chipValueCents: number;
  beats: EventCompetitionBeat[];
  causalSummary: EventCompetitionCausalSummary;
}

const PHASE_SEQUENCE: { phase: CompetitionBeatPhase; label: string }[] = [
  { phase: 'opening_tempo', label: 'Opening Tempo' },
  { phase: 'information_read', label: 'Information Read' },
  { phase: 'pressure_test', label: 'Pressure Test' },
  { phase: 'composure_check', label: 'Composure Check' },
  { phase: 'momentum_shift', label: 'Momentum Shift' },
  { phase: 'adaptation_window', label: 'Adaptation Window' },
  { phase: 'endurance_stretch', label: 'Endurance Stretch' },
  { phase: 'closing_decision', label: 'Closing Decision' },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function inferHeroSchool(build: BuildLoadout): SchoolId {
  const counts: Record<SchoolId, number> = { pressure: 0, control: 0, adaptive: 0 };
  for (const tid of build.equippedTechniqueIds) {
    const def = TECHNIQUES_CATALOG[tid];
    if (def) counts[def.school] += 1;
  }
  if (counts.pressure >= counts.control && counts.pressure >= counts.adaptive && counts.pressure > 0) {
    return 'pressure';
  }
  if (counts.control >= counts.pressure && counts.control >= counts.adaptive && counts.control > 0) {
    return 'control';
  }
  return 'adaptive';
}

function computeHeroPreparationRating(
  input: EventCompetitionInput,
  environment: CompetitionEnvironment,
): number {
  const { heroAttributes: a, heroSkills: s } = input;
  const attrScore =
    a.intelligence * 0.24 +
    a.perception * 0.24 +
    a.composure * 0.22 +
    a.stamina * 0.16 +
    a.charisma * (environment === 'live' ? 0.2 : 0.08);
  const skillScore =
    ((s.study_craft?.level ?? 1) - 1) * 0.14 +
    ((s.table_reads?.level ?? 1) - 1) * 0.22 +
    ((s.bankroll_discipline?.level ?? 1) - 1) * 0.18 +
    ((s.pressure_play?.level ?? 1) - 1) * 0.16 +
    ((s.live_presence?.level ?? 1) - 1) * (environment === 'live' ? 0.22 : 0.06) +
    ((s.endurance?.level ?? 1) - 1) * 0.16;
  return attrScore + skillScore;
}

function computeRivalPreparationRating(
  rivalId: string,
  environment: CompetitionEnvironment,
): number {
  const npc = NPC_CATALOG[rivalId];
  if (!npc) return 1.8;
  const a = npc.attributes;
  return (
    a.intelligence * 0.24 +
    a.perception * 0.24 +
    a.composure * 0.22 +
    a.stamina * 0.16 +
    a.charisma * (environment === 'live' ? 0.2 : 0.08) +
    npc.reputationTier * 0.18
  );
}

/**
 * Contextual soft-counter style interaction (bounded, situational by beat phase, NEVER a flat class auto-win).
 */
function computeContextualStyleEdge(
  heroSchool: SchoolId,
  rivalSchool: SchoolId,
  phase: CompetitionBeatPhase,
  beatIndex: number,
  equippedIds: string[],
): { edge: number; triggeredTechnique?: string } {
  let edge = 0;
  let triggeredTechnique: string | undefined;

  // Early beats favor Pressure seizing initiative before reads develop
  if (beatIndex <= 2 && heroSchool === 'pressure') {
    edge += rivalSchool === 'adaptive' ? 0.12 : rivalSchool === 'control' ? -0.06 : 0.04;
    if (equippedIds.includes('initiative')) {
      edge += 0.05;
      triggeredTechnique = 'Initiative';
    }
  }

  // Mid-session pressure & composure beats favor Control trapping over-aggression
  if ((phase === 'pressure_test' || phase === 'composure_check') && heroSchool === 'control') {
    edge += rivalSchool === 'pressure' ? 0.14 : rivalSchool === 'adaptive' ? -0.08 : 0.04;
    if (equippedIds.includes('trap_line') && rivalSchool === 'pressure') {
      edge += 0.06;
      triggeredTechnique = 'Trap Line';
    } else if (equippedIds.includes('disciplined_fold')) {
      edge += 0.04;
      triggeredTechnique = 'Disciplined Fold';
    }
  }

  // Later beats favor Adaptive once patterns are observed
  if (beatIndex >= 3 && heroSchool === 'adaptive') {
    edge += rivalSchool === 'control' ? 0.13 : rivalSchool === 'pressure' ? 0.02 : 0.04;
    if (equippedIds.includes('opponent_adjustment')) {
      edge += 0.06;
      triggeredTechnique = 'Opponent Adjustment';
    } else if (equippedIds.includes('pattern_recognition')) {
      edge += 0.04;
      triggeredTechnique = 'Pattern Recognition';
    }
  }

  // Secondary cross-school technique procs
  if (!triggeredTechnique && phase === 'closing_decision' && equippedIds.includes('calculated_bluff')) {
    edge += rivalSchool === 'control' ? -0.05 : 0.08;
    triggeredTechnique = 'Calculated Bluff';
  }

  // Hard cap: style interaction alone can never dictate outcomes over skill + honest variance
  return { edge: clamp(edge, -0.22, 0.22), triggeredTechnique };
}

function computeConditionEdge(needs: NeedsState, beatIndex: number, enduranceLv: number): number {
  const energyTerm = ((needs.energy - 55) / 100) * 0.09;
  const focusTerm = ((needs.focus - 55) / 100) * 0.11;
  const tiltPenalty = (Math.max(0, needs.tilt - 15) / 100) * -0.18;
  const lateFatiguePenalty =
    beatIndex >= 4 && needs.energy < 40 ? -0.04 * Math.max(0.4, 1 - (enduranceLv - 1) * 0.12) : 0;
  return clamp(energyTerm + focusTerm + tiltPenalty + lateFatiguePenalty, -0.19, 0.11);
}

function buildBeatText(
  phaseLabel: string,
  rivalName: string,
  heroName: string,
  delta: number,
  driverTag: BeatDriverTag,
  technique?: string,
): { headline: string; narrative: string } {
  const absDelta = Math.abs(delta);
  if (delta > 0) {
    if (driverTag === 'style' && technique) {
      return {
        headline: `${phaseLabel}: ${technique} pays off (+${absDelta})`,
        narrative: `${heroName} read ${rivalName}'s tempo and leaned on ${technique} to take a +${absDelta}-chip swing.`,
      };
    }
    if (driverTag === 'preparation') {
      return {
        headline: `${phaseLabel}: Preparation edge (+${absDelta})`,
        narrative: `${heroName}'s study and composure outpaced ${rivalName} across this abstract exchange (+${absDelta} chips).`,
      };
    }
    if (driverTag === 'condition') {
      return {
        headline: `${phaseLabel}: Sharp form holds (+${absDelta})`,
        narrative: `Steady Focus kept ${heroName} disciplined while ${rivalName} forced the pace (+${absDelta} chips).`,
      };
    }
    return {
      headline: `${phaseLabel}: Variance breaks your way (+${absDelta})`,
      narrative: `In a close spot against ${rivalName}, timing and luck favored ${heroName} (+${absDelta} chips).`,
    };
  }
  if (delta < 0) {
    if (driverTag === 'condition') {
      return {
        headline: `${phaseLabel}: Strain costs chips (-${absDelta})`,
        narrative: `Fatigue or Tilt loosened ${heroName}'s decision line against ${rivalName} (-${absDelta} chips).`,
      };
    }
    if (driverTag === 'style') {
      return {
        headline: `${phaseLabel}: ${rivalName} counters tempo (-${absDelta})`,
        narrative: `${rivalName}'s style caught ${heroName}'s line off-balance in this exchange (-${absDelta} chips).`,
      };
    }
    if (driverTag === 'preparation') {
      return {
        headline: `${phaseLabel}: ${rivalName} edges the spot (-${absDelta})`,
        narrative: `${rivalName}'s deeper experience edged out ${heroName} in this abstract beat (-${absDelta} chips).`,
      };
    }
    return {
      headline: `${phaseLabel}: Variance swings to ${rivalName} (-${absDelta})`,
      narrative: `Solid line by ${heroName}, but short-run variance went ${rivalName}'s way (-${absDelta} chips).`,
    };
  }
  return {
    headline: `${phaseLabel}: Standoff (0)`,
    narrative: `${heroName} and ${rivalName} traded small probes with neither side over-committing.`,
  };
}

/**
 * Runs an isolated, deterministic event-based competition simulation.
 * Strictly R&D — zero side effects, zero production Cash writes, zero card-dealing fiction.
 */
export function simulateEventCompetition(input: EventCompetitionInput): EventCompetitionResult {
  const venue = VENUES_CATALOG[input.venueId] ?? VENUES_CATALOG.practice_hu!;
  const safeSeed = String(input.seed || 'default_event_seed').trim();
  const startingHeroChips = Math.max(
    venue.bigBlindChips * 2,
    Math.floor(Number.isFinite(input.heroStartingChips) ? input.heroStartingChips : 40),
  );
  const beatCount = clamp(
    Math.floor(input.beatCount ?? (venue.format === 'hu' ? 6 : 8)),
    4,
    8,
  );

  const rng = new Mulberry32Rng(safeSeed).fork('sim05_event_beats');
  const heroSchool = inferHeroSchool(input.heroBuild);
  const heroPrep = computeHeroPreparationRating(input, venue.environment);
  const enduranceLv = input.heroSkills.endurance?.level ?? 1;

  let heroStack = startingHeroChips;
  const rivalStacks: Record<string, number> = {};
  const rivalIds = venue.npcIds.length > 0 ? venue.npcIds : ['npc_sal'];
  for (const rid of rivalIds) {
    rivalStacks[rid] = Math.max(startingHeroChips, venue.bigBlindChips * 30);
  }

  let prepSum = 0;
  let styleSum = 0;
  let condSum = 0;
  let varSum = 0;

  const beats: EventCompetitionBeat[] = [];

  for (let i = 0; i < beatCount; i++) {
    if (heroStack <= 0) break;

    const phaseMeta = PHASE_SEQUENCE[i % PHASE_SEQUENCE.length]!;
    const rivalId = rivalIds[i % rivalIds.length]!;
    const rival = NPC_CATALOG[rivalId] ?? NPC_CATALOG.npc_sal!;
    const rivalStack = rivalStacks[rivalId] ?? startingHeroChips;
    if (rivalStack <= 0) continue;

    const rivalPrep = computeRivalPreparationRating(rivalId, venue.environment);
    const prepEdge = clamp((heroPrep - rivalPrep) * 0.09, -0.18, 0.18);
    const { edge: styleEdge, triggeredTechnique } = computeContextualStyleEdge(
      heroSchool,
      rival.school,
      phaseMeta.phase,
      i,
      input.heroBuild.equippedTechniqueIds,
    );
    const condEdge = computeConditionEdge(input.heroNeeds, i, enduranceLv);

    // Zero-mean honest variance (centered triangular swing preserving realistic short-session upsets)
    const centeredNoise = rng.next() - rng.next();
    const varianceScale = venue.format === '6max' ? 1.85 : 1.65;
    const varianceSwing = centeredNoise * varianceScale;

    const totalSignal = prepEdge + styleEdge + condEdge + varianceSwing;

    // Stake sizing bounded by both stacks & venue big blind
    const effectiveStack = Math.min(heroStack, rivalStack);
    const baseBeatPot = Math.max(
      venue.bigBlindChips,
      Math.round(Math.min(effectiveStack * 0.34, venue.bigBlindChips * (3.2 + (i % 3) * 1.1))),
    );
    const rawChipDelta = Math.round(totalSignal * baseBeatPot);
    const clampedDelta = clamp(rawChipDelta, -heroStack, rivalStack);

    heroStack += clampedDelta;
    rivalStacks[rivalId] = rivalStack - clampedDelta;

    // Attribute proportional chip contributions for causal transparency
    const absSum =
      Math.abs(prepEdge) + Math.abs(styleEdge) + Math.abs(condEdge) + Math.abs(varianceSwing) + 1e-6;
    const prepChips = (prepEdge / absSum) * Math.abs(clampedDelta);
    const styleChips = (styleEdge / absSum) * Math.abs(clampedDelta);
    const condChips = (condEdge / absSum) * Math.abs(clampedDelta);
    const varChips = (varianceSwing / absSum) * Math.abs(clampedDelta);

    prepSum += prepChips;
    styleSum += styleChips;
    condSum += condChips;
    varSum += varChips;

    const driverCandidates: { tag: BeatDriverTag; mag: number }[] = [
      { tag: 'preparation', mag: Math.abs(prepEdge) },
      { tag: 'style', mag: Math.abs(styleEdge) },
      { tag: 'condition', mag: Math.abs(condEdge) },
      { tag: 'variance', mag: Math.abs(varianceSwing) * 0.85 },
    ];
    driverCandidates.sort((a, b) => b.mag - a.mag);
    const driverTag = driverCandidates[0]!.tag;

    const text = buildBeatText(
      phaseMeta.label,
      rival.name,
      input.heroName,
      clampedDelta,
      driverTag,
      triggeredTechnique,
    );

    beats.push({
      beatIndex: i + 1,
      phase: phaseMeta.phase,
      phaseLabel: phaseMeta.label,
      isAbstractBeat: true,
      rivalId,
      rivalName: rival.name,
      rivalSchool: rival.school,
      headline: text.headline,
      narrative: text.narrative,
      driverTag,
      techniqueTriggered: triggeredTechnique,
      heroChipDelta: clampedDelta,
      heroStackAfter: heroStack,
      preparationEdge: Number(prepEdge.toFixed(3)),
      styleEdge: Number(styleEdge.toFixed(3)),
      conditionEdge: Number(condEdge.toFixed(3)),
      varianceSwing: Number(varianceSwing.toFixed(3)),
    });
  }

  const netChips = heroStack - startingHeroChips;
  const roundedPrep = Math.round(prepSum);
  const roundedStyle = Math.round(styleSum);
  const roundedCond = Math.round(condSum);
  const roundedVar = Math.round(varSum);

  const summaryParts: string[] = [];
  if (Math.abs(roundedPrep) >= 2) {
    summaryParts.push(
      roundedPrep > 0
        ? `Preparation & skills added steady edge (+${roundedPrep})`
        : `Rival experience created pressure (${roundedPrep})`,
    );
  }
  if (Math.abs(roundedCond) >= 2) {
    summaryParts.push(
      roundedCond > 0
        ? `Rested form kept decisions crisp (+${roundedCond})`
        : `Fatigue/Tilt leaked value (${roundedCond})`,
    );
  }
  if (Math.abs(roundedStyle) >= 2) {
    summaryParts.push(
      roundedStyle > 0
        ? `${heroSchool[0]!.toUpperCase()}${heroSchool.slice(1)} style fit the tempo (+${roundedStyle})`
        : `Rival style countered key beats (${roundedStyle})`,
    );
  }

  const topDriverSummary =
    summaryParts.length > 0
      ? summaryParts.join(' · ')
      : 'Evenly matched session decided mainly by close tempo exchanges.';

  const honestVarianceNote =
    Math.abs(roundedVar) >= Math.max(3, Math.abs(roundedPrep + roundedCond))
      ? `Short-run variance swung significantly (${roundedVar >= 0 ? '+' : ''}${roundedVar} virtual chips) — abstract beats preserve realistic luck.`
      : `Variance stayed moderate (${roundedVar >= 0 ? '+' : ''}${roundedVar} virtual chips), letting preparation and form show through.`;

  return {
    prototypeVersion: EVENT_PROTOTYPE_VERSION,
    isIsolatedPrototype: true,
    accountingPolicy: 'isolated_virtual_only',
    seed: safeSeed,
    venueId: venue.id,
    venueName: venue.name,
    format: venue.format,
    environment: venue.environment,
    beatsPlayed: beats.length,
    startingHeroChips,
    endingHeroChips: heroStack,
    netChips,
    chipValueCents: venue.chipValueCents,
    beats,
    causalSummary: {
      preparationContributionChips: roundedPrep,
      styleContributionChips: roundedStyle,
      conditionContributionChips: roundedCond,
      varianceContributionChips: roundedVar,
      heroPrimarySchool: heroSchool,
      topDriverSummary,
      honestVarianceNote,
    },
  };
}
