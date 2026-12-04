import { Mulberry32Rng, type SeededRng } from '../../adapters/rng/prng';
import {
  NPC_CATALOG,
  POKER_ENGINE_VERSION,
  TECHNIQUES_CATALOG,
  VENUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { getSchoolComposition } from '../builds/builds';
import {
  computeComposureTiltMitigation,
  computePerceptionReadRate,
} from '../progression/effects';
import type {
  AttributesState,
  BuildLoadout,
  Card,
  NeedsState,
  PokerActionType,
  PokerEventRecord,
  PokerHandSummary,
  PokerSessionResult,
  SchoolId,
  SkillId,
  SkillProgress,
  Street,
} from '../types';
import { cardCode, createStandardDeck, estimateVisibleHandStrength, evaluateBestHand } from './handEvaluator';

export interface SessionSimulationInput {
  seed: string;
  venueId: string;
  heroName: string;
  heroStartingChips: number;
  heroAttributes: AttributesState;
  heroSkills: Record<SkillId, SkillProgress>;
  heroNeeds: NeedsState;
  heroBuild: BuildLoadout;
}

interface TablePlayer {
  seatIndex: number;
  participantId: string;
  name: string;
  isHero: boolean;
  school: SchoolId;
  stackChips: number;
  startingChips: number;
  attributes: AttributesState;
  equippedTechniqueIds: string[];
  baseAggression: number;
  baseTightness: number;
  baseAdaptability: number;
  readSpeedMultiplier: number;
  tiltSlippage: number; // 0..0.22 decision noise
  // Per-hand mutable fields
  holeCards: [Card, Card] | null;
  folded: boolean;
  allIn: boolean;
  sittingOut: boolean;
  streetContribution: number;
  handContribution: number;
  actedThisRound: boolean;
  actedAtBetLevel: number;
}

interface ObservedOpponentStats {
  handsSeen: number;
  voluntaryBetsOrRaises: number;
  foldsToBet: number;
  facedBets: number;
}

interface PolicyDecision {
  action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in';
  totalBetTargetChips?: number;
  techniqueId?: string;
  techniqueReason?: string;
}

function deriveHeroProfile(input: SessionSimulationInput): {
  school: SchoolId;
  aggression: number;
  tightness: number;
  adaptability: number;
  readSpeed: number;
  tiltSlippage: number;
} {
  const comp = getSchoolComposition(input.heroBuild.equippedTechniqueIds);
  const school: SchoolId =
    comp.dominant === 'hybrid'
      ? comp.pressure > 0
        ? 'pressure'
        : comp.control > 0
          ? 'control'
          : 'adaptive'
      : comp.dominant;

  let aggression = 0.5;
  let tightness = 0.52;
  let adaptability = 0.5;
  let tiltResist = computeComposureTiltMitigation(input.heroAttributes, input.heroSkills);

  for (const techId of input.heroBuild.equippedTechniqueIds) {
    const t = TECHNIQUES_CATALOG[techId];
    if (!t) continue;
    aggression += t.policyModifiers.aggressionDelta ?? 0;
    tightness += (t.policyModifiers.foldDisciplineDelta ?? 0) * 0.45;
    adaptability += t.policyModifiers.observationSpeedBonus ?? 0;
    tiltResist += t.policyModifiers.tiltResistanceBonus ?? 0;
  }

  const readSpeed = computePerceptionReadRate(input.heroAttributes, input.heroSkills);
  const effectiveTilt = Math.max(0, input.heroNeeds.tilt - 20) / 100;
  const focusPenalty = Math.max(0, 50 - input.heroNeeds.focus) / 250;
  const tiltSlippage = Math.max(
    0,
    (effectiveTilt * 0.18 + focusPenalty) * (1 - Math.min(0.7, tiltResist)),
  );

  return {
    school,
    aggression: Math.max(0.2, Math.min(0.88, aggression)),
    tightness: Math.max(0.25, Math.min(0.85, tightness)),
    adaptability: Math.max(0.25, Math.min(0.95, adaptability)),
    readSpeed,
    tiltSlippage,
  };
}

function snapshotStacks(players: readonly TablePlayer[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of players) {
    out[p.participantId] = p.stackChips;
  }
  return out;
}

/**
 * Policy decision function.
 * STRICT INFORMATION BARRIER: Only receives the acting player's own holeCards, public board,
 * public pot/betting state, and public observed action counts. NEVER sees any opponent's holeCards.
 */
function decidePlayerAction(params: {
  actor: TablePlayer;
  street: Street;
  board: readonly Card[];
  potChips: number;
  currentBetChips: number;
  minRaiseIncrement: number;
  bigBlindChips: number;
  canReopenBetting: boolean;
  activeOpponents: readonly { participantId: string; school: SchoolId }[];
  observations: ReadonlyMap<string, ObservedOpponentStats>;
  policyRng: SeededRng;
}): PolicyDecision {
  const {
    actor,
    street,
    board,
    potChips,
    currentBetChips,
    minRaiseIncrement,
    bigBlindChips,
    canReopenBetting,
    activeOpponents,
    observations,
    policyRng,
  } = params;

  const toCall = Math.max(0, currentBetChips - actor.streetContribution);
  const canCheck = toCall === 0;
  const visible = estimateVisibleHandStrength(actor.holeCards!, board);

  // Aggregate technique modifiers
  let bluffDelta = 0;
  let aggrDelta = 0;
  let foldDiscipline = 0;
  let trapDelta = 0;
  let obsSpeed = 0;
  let valueEdge = 0;

  for (const id of actor.equippedTechniqueIds) {
    const t = TECHNIQUES_CATALOG[id];
    if (!t) continue;
    bluffDelta += t.policyModifiers.bluffTendencyDelta ?? 0;
    aggrDelta += t.policyModifiers.aggressionDelta ?? 0;
    foldDiscipline += t.policyModifiers.foldDisciplineDelta ?? 0;
    trapDelta += t.policyModifiers.trapTendencyDelta ?? 0;
    obsSpeed += t.policyModifiers.observationSpeedBonus ?? 0;
    valueEdge += t.policyModifiers.valueSizingEdge ?? 0;
  }

  // Analyze observable public opponent tendencies (never hidden cards, no flat class win multiplier)
  let observedAggroScore = 0;
  let observedTightScore = 0;
  let maxHandsObserved = 0;

  for (const opp of activeOpponents) {
    const obs = observations.get(opp.participantId);
    if (!obs || obs.handsSeen === 0) continue;
    maxHandsObserved = Math.max(maxHandsObserved, obs.handsSeen);
    const effectiveSamples = obs.handsSeen * actor.readSpeedMultiplier * (1 + obsSpeed);
    if (effectiveSamples >= 2.5) {
      const aggRate = obs.voluntaryBetsOrRaises / Math.max(1, obs.handsSeen);
      const foldRate = obs.facedBets > 0 ? obs.foldsToBet / obs.facedBets : 0.4;
      observedAggroScore = Math.max(observedAggroScore, aggRate);
      observedTightScore = Math.max(observedTightScore, foldRate);
    }
  }

  // Apply composure/tilt decision noise
  const noise = (policyRng.next() - 0.5) * 2 * (0.06 + actor.tiltSlippage);
  const perceivedStrength = Math.max(0.05, Math.min(0.99, visible.strength + noise));
  const potOdds = toCall > 0 ? toCall / Math.max(1, potChips + toCall) : 0;
  const roll = policyRng.next();

  let triggeredTechniqueId: string | undefined;
  let triggeredReason: string | undefined;

  // Check whether Adaptive reads apply meaningfully on observed data
  const hasSolidReads = maxHandsObserved >= 3 && actor.equippedTechniqueIds.includes('pattern_recognition');
  const canAdjustToOpp =
    maxHandsObserved >= 3 && actor.equippedTechniqueIds.includes('opponent_adjustment');

  // Helper to produce legal bet/raise target capped by stack
  const makeBetOrRaise = (desiredExtra: number): PolicyDecision => {
    const maxTotal = actor.streetContribution + actor.stackChips;
    if (currentBetChips === 0) {
      const target = Math.min(maxTotal, Math.max(bigBlindChips, Math.round(desiredExtra)));
      if (target >= maxTotal) {
        return {
          action: 'all_in',
          totalBetTargetChips: maxTotal,
          techniqueId: triggeredTechniqueId,
          techniqueReason: triggeredReason,
        };
      }
      return {
        action: 'bet',
        totalBetTargetChips: target,
        techniqueId: triggeredTechniqueId,
        techniqueReason: triggeredReason,
      };
    }

    if (!canReopenBetting) {
      return toCall >= actor.stackChips
        ? { action: 'all_in', totalBetTargetChips: maxTotal }
        : { action: 'call' };
    }

    const minRaiseTotal = currentBetChips + Math.max(bigBlindChips, minRaiseIncrement);
    const desiredTotal = Math.max(minRaiseTotal, currentBetChips + Math.round(desiredExtra));
    const target = Math.min(maxTotal, desiredTotal);
    if (target >= maxTotal) {
      return {
        action: 'all_in',
        totalBetTargetChips: maxTotal,
        techniqueId: triggeredTechniqueId,
        techniqueReason: triggeredReason,
      };
    }
    return {
      action: 'raise',
      totalBetTargetChips: target,
      techniqueId: triggeredTechniqueId,
      techniqueReason: triggeredReason,
    };
  };

  // CASE 1: Facing no bet (can check or bet)
  if (canCheck) {
    // Control Trap Line: slow-play strong hands against observed aggressive opponents
    if (
      street !== 'preflop' &&
      visible.madeCategory >= 2 &&
      trapDelta > 0 &&
      (observedAggroScore > 0.55 || activeOpponents.length === 1) &&
      roll < 0.35 + trapDelta
    ) {
      return {
        action: 'check',
        techniqueId: 'trap_line',
        techniqueReason: 'Slow-played strong hand to invite aggression.',
      };
    }

    // Value betting with strong/medium-strong hands
    const valueThreshold = 0.62 - valueEdge * 0.25 - (actor.baseAggression - 0.5) * 0.14;
    if (perceivedStrength >= valueThreshold) {
      if (canAdjustToOpp && observedTightScore < 0.35) {
        triggeredTechniqueId = 'opponent_adjustment';
        triggeredReason = 'Sized up value bet after observing frequent opponent calls.';
      } else if (actor.equippedTechniqueIds.includes('initiative') && (street === 'preflop' || street === 'flop')) {
        triggeredTechniqueId = 'initiative';
        triggeredReason = 'Seized betting lead early in the hand.';
      }
      const sizing = Math.max(
        bigBlindChips,
        Math.round(potChips * (0.5 + (canAdjustToOpp ? 0.15 : 0))),
      );
      return makeBetOrRaise(sizing);
    }

    // Calculated Bluff / Initiative semi-bluff
    const bluffChance =
      (actor.baseAggression - 0.35) * 0.45 +
      bluffDelta +
      aggrDelta * 0.5 +
      (observedTightScore > 0.55 && hasSolidReads ? 0.14 : 0) +
      (visible.hasDraw ? 0.15 : 0);

    if (roll < bluffChance && actor.stackChips > bigBlindChips * 2) {
      if (actor.equippedTechniqueIds.includes('calculated_bluff') && street !== 'preflop') {
        triggeredTechniqueId = 'calculated_bluff';
        triggeredReason = visible.hasDraw
          ? 'Applied semi-bluff pressure with a live draw.'
          : 'Applied calculated pressure after passive checks.';
      } else if (actor.equippedTechniqueIds.includes('initiative')) {
        triggeredTechniqueId = 'initiative';
        triggeredReason = 'Applied early tempo pressure before reads settled.';
      } else if (hasSolidReads && observedTightScore > 0.55) {
        triggeredTechniqueId = 'pattern_recognition';
        triggeredReason = 'Targeted an opponent showing frequent folds.';
      }
      return makeBetOrRaise(Math.max(bigBlindChips, Math.round(potChips * 0.55)));
    }

    return { action: 'check' };
  }

  // CASE 2: Facing a bet or raise (fold / call / raise / all_in)
  const effectiveCallThreshold =
    potOdds +
    0.16 +
    (actor.baseTightness - 0.5) * 0.18 +
    foldDiscipline * 0.16 -
    (observedAggroScore > 0.65 && hasSolidReads ? 0.1 : 0);

  // Strong hand: raise for value or trap-call
  if (perceivedStrength >= 0.78 && canReopenBetting) {
    if (
      trapDelta > 0 &&
      street === 'flop' &&
      roll < 0.32 + trapDelta
    ) {
      return toCall >= actor.stackChips
        ? {
            action: 'all_in',
            totalBetTargetChips: actor.streetContribution + actor.stackChips,
            techniqueId: 'trap_line',
            techniqueReason: 'Flat-called strong hand to spring a later trap.',
          }
        : {
            action: 'call',
            techniqueId: 'trap_line',
            techniqueReason: 'Flat-called strong hand to keep opponent bluffing.',
          };
    }

    if (roll < 0.62 + actor.baseAggression * 0.25) {
      if (actor.equippedTechniqueIds.includes('trap_line') && street !== 'preflop') {
        triggeredTechniqueId = 'trap_line';
        triggeredReason = 'Sprung check-raise / raise trap with a premium holding.';
      } else if (canAdjustToOpp && observedAggroScore > 0.6) {
        triggeredTechniqueId = 'opponent_adjustment';
        triggeredReason = 'Counter-raised an opponent showing sustained aggression.';
      }
      const raiseExtra = Math.max(minRaiseIncrement, Math.round(potChips * 0.65));
      return makeBetOrRaise(raiseExtra);
    }
  }

  // Occasional bluff-raise with draws + Calculated Bluff
  if (
    canReopenBetting &&
    visible.hasDraw &&
    actor.equippedTechniqueIds.includes('calculated_bluff') &&
    toCall <= potChips * 0.75 &&
    roll < 0.12 + bluffDelta * 0.7
  ) {
    triggeredTechniqueId = 'calculated_bluff';
    triggeredReason = 'Semi-bluff raised with draw equity against a moderate bet.';
    return makeBetOrRaise(Math.max(minRaiseIncrement, Math.round(potChips * 0.6)));
  }

  // Call decision
  if (perceivedStrength >= effectiveCallThreshold) {
    if (hasSolidReads && observedAggroScore > 0.65 && perceivedStrength < potOdds + 0.26) {
      triggeredTechniqueId = 'pattern_recognition';
      triggeredReason = 'Called down after recognizing repeated aggressive betting.';
    }
    if (toCall >= actor.stackChips) {
      return {
        action: 'all_in',
        totalBetTargetChips: actor.streetContribution + actor.stackChips,
        techniqueId: triggeredTechniqueId,
        techniqueReason: triggeredReason,
      };
    }
    return {
      action: 'call',
      techniqueId: triggeredTechniqueId,
      techniqueReason: triggeredReason,
    };
  }

  // Disciplined Fold trigger when folding a marginal hand to a big bet
  if (
    actor.equippedTechniqueIds.includes('disciplined_fold') &&
    visible.madeCategory === 1 &&
    toCall >= bigBlindChips * 3
  ) {
    return {
      action: 'fold',
      techniqueId: 'disciplined_fold',
      techniqueReason: 'Laid down a marginal pair facing heavy pressure.',
    };
  }

  return { action: 'fold' };
}

function buildSidePots(
  players: readonly TablePlayer[],
): { amountChips: number; eligibleIds: string[] }[] {
  const contributors = players.filter((p) => p.handContribution > 0);
  const levels = [...new Set(contributors.map((p) => p.handContribution))].sort((a, b) => a - b);

  const pots: { amountChips: number; eligibleIds: string[] }[] = [];
  let prevLevel = 0;

  for (const level of levels) {
    const slice = level - prevLevel;
    if (slice <= 0) continue;
    let potAmount = 0;
    const eligibleIds: string[] = [];
    for (const p of contributors) {
      if (p.handContribution >= level) {
        potAmount += slice;
        if (!p.folded) {
          eligibleIds.push(p.participantId);
        }
      }
    }
    if (potAmount > 0) {
      pots.push({ amountChips: potAmount, eligibleIds });
    }
    prevLevel = level;
  }

  return pots;
}

function formatActionCopy(
  actorName: string,
  action: PokerActionType,
  amountChips: number,
  street: Street,
  techniqueId?: string,
): { simpleText: string; advancedText: string } {
  const streetLabel = street === 'preflop' ? 'preflop' : `on the ${street}`;
  switch (action) {
    case 'post_sb':
      return {
        simpleText: `${actorName} posts small blind (${amountChips}).`,
        advancedText: `${actorName} posts SB ${amountChips} chips.`,
      };
    case 'post_bb':
      return {
        simpleText: `${actorName} posts big blind (${amountChips}).`,
        advancedText: `${actorName} posts BB ${amountChips} chips.`,
      };
    case 'fold':
      return {
        simpleText:
          techniqueId === 'disciplined_fold'
            ? `${actorName} steps aside calmly.`
            : `${actorName} folds.`,
        advancedText: `${actorName} folds ${streetLabel}.`,
      };
    case 'check':
      return {
        simpleText:
          techniqueId === 'trap_line'
            ? `${actorName} checks patiently.`
            : `${actorName} checks.`,
        advancedText: `${actorName} checks ${streetLabel}.`,
      };
    case 'call':
      return {
        simpleText: `${actorName} matches the bet (${amountChips}).`,
        advancedText: `${actorName} calls ${amountChips} chips ${streetLabel}.`,
      };
    case 'bet':
      return {
        simpleText: `${actorName} applies pressure (${amountChips}).`,
        advancedText: `${actorName} bets ${amountChips} chips ${streetLabel}.`,
      };
    case 'raise':
      return {
        simpleText: `${actorName} raises the tempo (${amountChips}).`,
        advancedText: `${actorName} raises to ${amountChips} chips ${streetLabel}.`,
      };
    case 'all_in':
      return {
        simpleText: `${actorName} commits the full stack (${amountChips})!`,
        advancedText: `${actorName} moves all-in for ${amountChips} chips ${streetLabel}.`,
      };
    case 'uncalled_return':
      return {
        simpleText: `Uncalled chips (${amountChips}) returned to ${actorName}.`,
        advancedText: `Uncalled bet of ${amountChips} chips returned to ${actorName}.`,
      };
    case 'win_pot':
      return {
        simpleText: `${actorName} collects ${amountChips} chips.`,
        advancedText: `${actorName} wins ${amountChips} chips from the pot.`,
      };
  }
}

export function simulatePokerSession(input: SessionSimulationInput): PokerSessionResult {
  const venue = VENUES_CATALOG[input.venueId];
  if (!venue) {
    throw new Error(`Unknown venue: ${input.venueId}`);
  }

  // Separate deterministic RNG streams: deck randomness is strictly isolated from decision policies.
  const rootRng = new Mulberry32Rng(input.seed);
  const deckRng = rootRng.fork('deck');
  const policyRng = rootRng.fork('policy');

  const heroProfile = deriveHeroProfile(input);
  const startingHeroChips = Math.max(
    venue.bigBlindChips * 2,
    Math.floor(input.heroStartingChips),
  );

  // Build seat list (Seat 0 = Hero, remaining seats = venue NPCs)
  const npcStartingChips =
    venue.accountingType === 'practice'
      ? Math.max(50, startingHeroChips)
      : Math.max(venue.bigBlindChips * 25, startingHeroChips);

  const players: TablePlayer[] = [
    {
      seatIndex: 0,
      participantId: 'hero',
      name: input.heroName,
      isHero: true,
      school: heroProfile.school,
      stackChips: startingHeroChips,
      startingChips: startingHeroChips,
      attributes: { ...input.heroAttributes },
      equippedTechniqueIds: [...input.heroBuild.equippedTechniqueIds],
      baseAggression: heroProfile.aggression,
      baseTightness: heroProfile.tightness,
      baseAdaptability: heroProfile.adaptability,
      readSpeedMultiplier: heroProfile.readSpeed,
      tiltSlippage: heroProfile.tiltSlippage,
      holeCards: null,
      folded: false,
      allIn: false,
      sittingOut: false,
      streetContribution: 0,
      handContribution: 0,
      actedThisRound: false,
      actedAtBetLevel: 0,
    },
  ];

  venue.npcIds.forEach((npcId, idx) => {
    const npc = NPC_CATALOG[npcId];
    if (!npc) return;
    players.push({
      seatIndex: idx + 1,
      participantId: npc.id,
      name: npc.name,
      isHero: false,
      school: npc.school,
      stackChips: npcStartingChips,
      startingChips: npcStartingChips,
      attributes: { ...npc.attributes },
      equippedTechniqueIds: [...npc.equippedTechniqueIds],
      baseAggression: npc.baseAggression,
      baseTightness: npc.baseTightness,
      baseAdaptability: npc.baseAdaptability,
      readSpeedMultiplier: 1 + (npc.attributes.perception - 1) * 0.16,
      tiltSlippage: Math.max(0.01, 0.07 - npc.attributes.composure * 0.015),
      holeCards: null,
      folded: false,
      allIn: false,
      sittingOut: false,
      streetContribution: 0,
      handContribution: 0,
      actedThisRound: false,
      actedAtBetLevel: 0,
    });
  });

  const observations = new Map<string, ObservedOpponentStats>();
  for (const p of players) {
    observations.set(p.participantId, {
      handsSeen: 0,
      voluntaryBetsOrRaises: 0,
      foldsToBet: 0,
      facedBets: 0,
    });
  }

  const events: PokerEventRecord[] = [];
  const hands: PokerHandSummary[] = [];
  const heroTechTriggers = new Map<string, { count: number; sampleReason: string }>();
  let seq = 1;
  let rakeTotalChips = 0;
  let buttonSeatPos = 0;

  const pushEvent = (ev: Omit<PokerEventRecord, 'seq' | 'stacksAfter'>) => {
    events.push({
      ...ev,
      seq: seq++,
      stacksAfter: snapshotStacks(players),
    });
  };

  for (let handIndex = 1; handIndex <= venue.handsCount; handIndex++) {
    // Sit-out anyone with 0 chips; stop safely if Hero cannot continue or <2 funded seats
    for (const p of players) {
      p.sittingOut = p.stackChips <= 0;
      p.folded = p.sittingOut;
      p.allIn = false;
      p.holeCards = null;
      p.streetContribution = 0;
      p.handContribution = 0;
      p.actedThisRound = false;
      p.actedAtBetLevel = 0;
    }

    const activeAtStart = players.filter((p) => !p.sittingOut);
    const hero = players[0];
    if (hero.sittingOut || activeAtStart.length < 2) {
      break;
    }

    const heroStackStart = hero.stackChips;
    // Rotate dealer button among active seats
    const buttonIdxInActive = buttonSeatPos % activeAtStart.length;
    buttonSeatPos += 1;
    const buttonPlayer = activeAtStart[buttonIdxInActive];
    const isHeadsUp = activeAtStart.length === 2;

    const sbPlayer = isHeadsUp
      ? buttonPlayer
      : activeAtStart[(buttonIdxInActive + 1) % activeAtStart.length];
    const bbPlayer = isHeadsUp
      ? activeAtStart[(buttonIdxInActive + 1) % activeAtStart.length]
      : activeAtStart[(buttonIdxInActive + 2) % activeAtStart.length];

    // Deal unique 52-card deck from deckRng
    const deck = deckRng.shuffle(createStandardDeck());
    let deckCursor = 0;
    for (const p of activeAtStart) {
      p.holeCards = [deck[deckCursor++], deck[deckCursor++]];
      const obs = observations.get(p.participantId)!;
      obs.handsSeen += 1;
    }

    let potChips = 0;
    const board: Card[] = [];
    const highlightedTechniques: { techniqueId: string; actorId: string; reason: string }[] = [];

    pushEvent({
      handIndex,
      street: 'preflop',
      actorId: null,
      actorName: null,
      action: 'deal_hand',
      amountChips: 0,
      potAfterChips: 0,
      board: [],
      simpleText: `Hand #${handIndex} dealt (Dealer: ${buttonPlayer.name}).`,
      advancedText: `Hand #${handIndex} starts · Button Seat ${buttonPlayer.seatIndex + 1} (${buttonPlayer.name}) · Blinds ${venue.smallBlindChips}/${venue.bigBlindChips}.`,
    });

    // Helper to commit chips cleanly
    const commitChips = (player: TablePlayer, amount: number): number => {
      const actual = Math.min(player.stackChips, Math.max(0, Math.floor(amount)));
      player.stackChips -= actual;
      player.streetContribution += actual;
      player.handContribution += actual;
      potChips += actual;
      if (player.stackChips === 0) {
        player.allIn = true;
      }
      return actual;
    };

    // Post blinds
    const sbPosted = commitChips(sbPlayer, venue.smallBlindChips);
    const sbCopy = formatActionCopy(sbPlayer.name, 'post_sb', sbPosted, 'preflop');
    pushEvent({
      handIndex,
      street: 'preflop',
      actorId: sbPlayer.participantId,
      actorName: sbPlayer.name,
      action: 'post_sb',
      amountChips: sbPosted,
      potAfterChips: potChips,
      board: [],
      ...sbCopy,
    });

    const bbPosted = commitChips(bbPlayer, venue.bigBlindChips);
    const bbCopy = formatActionCopy(bbPlayer.name, 'post_bb', bbPosted, 'preflop');
    pushEvent({
      handIndex,
      street: 'preflop',
      actorId: bbPlayer.participantId,
      actorName: bbPlayer.name,
      action: 'post_bb',
      amountChips: bbPosted,
      potAfterChips: potChips,
      board: [],
      ...bbCopy,
    });

    const runBettingRound = (street: Street) => {
      const nonFolded = () => activeAtStart.filter((p) => !p.folded);
      if (nonFolded().length <= 1) return;

      const canActCount = activeAtStart.filter((p) => !p.folded && !p.allIn).length;
      if (canActCount <= 1) return;

      let currentBet = street === 'preflop' ? Math.max(sbPosted, bbPosted) : 0;
      let lastFullRaiseSize = venue.bigBlindChips;
      let fullRaiseBetLevel = currentBet;

      for (const p of activeAtStart) {
        if (street !== 'preflop') {
          p.streetContribution = 0;
        }
        p.actedThisRound = false;
        p.actedAtBetLevel = -1;
      }

      // First to act index in activeAtStart
      let cursor = 0;
      if (street === 'preflop') {
        cursor = isHeadsUp
          ? activeAtStart.indexOf(sbPlayer)
          : (activeAtStart.indexOf(bbPlayer) + 1) % activeAtStart.length;
      } else {
        cursor = (buttonIdxInActive + 1) % activeAtStart.length;
      }

      let safetySteps = 0;
      while (safetySteps < 60) {
        safetySteps += 1;
        if (nonFolded().length <= 1) break;

        // Check if betting round is complete: every non-folded, non-all-in player has acted AND matched currentBet
        const pendingActors = activeAtStart.filter(
          (p) => !p.folded && !p.allIn && (!p.actedThisRound || p.streetContribution < currentBet),
        );
        if (pendingActors.length === 0) break;

        const actor = activeAtStart[cursor % activeAtStart.length];
        cursor = (cursor + 1) % activeAtStart.length;

        if (actor.folded || actor.allIn) continue;
        if (actor.actedThisRound && actor.streetContribution === currentBet) continue;

        // Reopen check: if actor already acted at fullRaiseBetLevel, a short all-in did NOT reopen raising
        const canReopenBetting = actor.actedAtBetLevel !== fullRaiseBetLevel;
        const activeOpponents = activeAtStart
          .filter((p) => !p.folded && p.participantId !== actor.participantId)
          .map((p) => ({ participantId: p.participantId, school: p.school }));

        const decision = decidePlayerAction({
          actor,
          street,
          board,
          potChips,
          currentBetChips: currentBet,
          minRaiseIncrement: lastFullRaiseSize,
          bigBlindChips: venue.bigBlindChips,
          canReopenBetting,
          activeOpponents,
          observations,
          policyRng,
        });

        const toCall = Math.max(0, currentBet - actor.streetContribution);
        const obs = observations.get(actor.participantId)!;
        if (toCall > 0) obs.facedBets += 1;

        let loggedAction: PokerActionType = decision.action;
        let loggedAmount = 0;

        if (decision.action === 'fold' && toCall > 0) {
          actor.folded = true;
          actor.actedThisRound = true;
          actor.actedAtBetLevel = fullRaiseBetLevel;
          obs.foldsToBet += 1;
          loggedAction = 'fold';
          loggedAmount = 0;
        } else if (decision.action === 'check' || (decision.action === 'fold' && toCall === 0)) {
          actor.actedThisRound = true;
          actor.actedAtBetLevel = fullRaiseBetLevel;
          loggedAction = 'check';
          loggedAmount = 0;
        } else if (decision.action === 'call') {
          const paid = commitChips(actor, toCall);
          actor.actedThisRound = true;
          actor.actedAtBetLevel = fullRaiseBetLevel;
          loggedAction = actor.allIn ? 'all_in' : 'call';
          loggedAmount = paid;
        } else {
          // bet / raise / all_in
          const maxPossibleTotal = actor.streetContribution + actor.stackChips;
          const desiredTotal = Math.min(
            maxPossibleTotal,
            Math.max(currentBet, decision.totalBetTargetChips ?? maxPossibleTotal),
          );
          const extraNeeded = desiredTotal - actor.streetContribution;
          const paid = commitChips(actor, extraNeeded);
          const newTotal = actor.streetContribution;

          if (newTotal > currentBet) {
            const raiseIncrement = newTotal - currentBet;
            const isFullRaise = raiseIncrement >= lastFullRaiseSize || currentBet === 0;
            currentBet = newTotal;
            if (isFullRaise) {
              lastFullRaiseSize = Math.max(venue.bigBlindChips, raiseIncrement);
              fullRaiseBetLevel = currentBet;
              // Reopen for others
              for (const other of activeAtStart) {
                if (other.participantId !== actor.participantId && !other.folded && !other.allIn) {
                  other.actedThisRound = false;
                }
              }
            }
            obs.voluntaryBetsOrRaises += 1;
          }

          actor.actedThisRound = true;
          actor.actedAtBetLevel = fullRaiseBetLevel;
          if (actor.allIn) {
            loggedAction = 'all_in';
            loggedAmount = paid;
          } else if (decision.action === 'bet') {
            loggedAction = 'bet';
            loggedAmount = newTotal;
          } else {
            loggedAction = 'raise';
            loggedAmount = newTotal;
          }
        }

        if (decision.techniqueId && decision.techniqueReason) {
          highlightedTechniques.push({
            techniqueId: decision.techniqueId,
            actorId: actor.participantId,
            reason: decision.techniqueReason,
          });
          if (actor.isHero) {
            const prev = heroTechTriggers.get(decision.techniqueId);
            heroTechTriggers.set(decision.techniqueId, {
              count: (prev?.count ?? 0) + 1,
              sampleReason: prev?.sampleReason ?? decision.techniqueReason,
            });
          }
        }

        const copy = formatActionCopy(
          actor.name,
          loggedAction,
          loggedAmount,
          street,
          decision.techniqueId,
        );
        pushEvent({
          handIndex,
          street,
          actorId: actor.participantId,
          actorName: actor.name,
          action: loggedAction,
          amountChips: loggedAmount,
          potAfterChips: potChips,
          board: [...board],
          techniqueId: decision.techniqueId,
          techniqueReason: decision.techniqueReason,
          ...copy,
        });
      }
    };

    // Preflop betting
    runBettingRound('preflop');

    // Deal flop, turn, river if >1 non-folded player remains
    const streets: { street: Street; count: number }[] = [
      { street: 'flop', count: 3 },
      { street: 'turn', count: 1 },
      { street: 'river', count: 1 },
    ];

    for (const st of streets) {
      const remaining = activeAtStart.filter((p) => !p.folded);
      if (remaining.length <= 1) break;
      for (let i = 0; i < st.count; i++) {
        board.push(deck[deckCursor++]);
      }
      const boardStr = board.map(cardCode).join(' ');
      pushEvent({
        handIndex,
        street: st.street,
        actorId: null,
        actorName: null,
        action: 'deal_board',
        amountChips: 0,
        potAfterChips: potChips,
        board: [...board],
        simpleText: `${st.street[0].toUpperCase()}${st.street.slice(1)} revealed: ${boardStr}`,
        advancedText: `Board (${st.street}): ${boardStr} · Pot ${potChips} chips.`,
      });
      runBettingRound(st.street);
    }

    // Uncalled bet return invariant:
    // If one player contributed strictly more than the second-highest contributor, return the uncalled excess.
    const sortedByContrib = [...activeAtStart].sort(
      (a, b) => b.handContribution - a.handContribution,
    );
    if (sortedByContrib.length >= 2) {
      const top = sortedByContrib[0];
      const second = sortedByContrib[1];
      if (top.handContribution > second.handContribution) {
        const uncalled = top.handContribution - second.handContribution;
        top.handContribution -= uncalled;
        top.stackChips += uncalled;
        potChips -= uncalled;
        const copy = formatActionCopy(top.name, 'uncalled_return', uncalled, 'showdown');
        pushEvent({
          handIndex,
          street: 'showdown',
          actorId: top.participantId,
          actorName: top.name,
          action: 'uncalled_return',
          amountChips: uncalled,
          potAfterChips: potChips,
          board: [...board],
          ...copy,
        });
      }
    }

    // Explicit rake (0 bps in Smalltown prototype, exact integer math if configured)
    let handRake = 0;
    if (venue.rakeBps > 0 && potChips > 0) {
      handRake = Math.floor((potChips * venue.rakeBps) / 10000);
      potChips -= handRake;
      rakeTotalChips += handRake;
    }

    const contenders = activeAtStart.filter((p) => !p.folded);
    const winnerIdSet = new Set<string>();
    let wentToShowdown = false;

    if (contenders.length === 1) {
      const winner = contenders[0];
      winner.stackChips += potChips;
      winnerIdSet.add(winner.participantId);
      const copy = formatActionCopy(winner.name, 'win_pot', potChips, 'showdown');
      pushEvent({
        handIndex,
        street: 'showdown',
        actorId: winner.participantId,
        actorName: winner.name,
        action: 'win_pot',
        amountChips: potChips,
        potAfterChips: 0,
        board: [...board],
        ...copy,
      });
    } else {
      wentToShowdown = true;
      // Reveal showdown cards ONLY for contenders reaching showdown
      const revealedShowdownCards: Record<string, [Card, Card]> = {};
      const handEvalById = new Map<string, ReturnType<typeof evaluateBestHand>>();
      for (const c of contenders) {
        revealedShowdownCards[c.participantId] = c.holeCards!;
        handEvalById.set(c.participantId, evaluateBestHand([...c.holeCards!, ...board]));
      }

      const sidePots = buildSidePots(activeAtStart);
      let remainingRakeToDeduct = handRake;
      let potAfter = potChips;

      for (const sp of sidePots) {
        let spAmount = sp.amountChips;
        if (remainingRakeToDeduct > 0) {
          const take = Math.min(spAmount, remainingRakeToDeduct);
          spAmount -= take;
          remainingRakeToDeduct -= take;
        }
        if (spAmount <= 0) continue;

        const eligible = sp.eligibleIds
          .map((id) => players.find((p) => p.participantId === id)!)
          .filter(Boolean);

        let bestScore = -1;
        for (const e of eligible) {
          const score = handEvalById.get(e.participantId)!.score;
          if (score > bestScore) bestScore = score;
        }
        const potWinners = eligible.filter(
          (e) => handEvalById.get(e.participantId)!.score === bestScore,
        );

        // Sort winners deterministically clockwise starting left of dealer for odd chip rule
        const orderedWinners = [...potWinners].sort((a, b) => {
          const distA =
            (activeAtStart.indexOf(a) - buttonIdxInActive - 1 + activeAtStart.length) %
            activeAtStart.length;
          const distB =
            (activeAtStart.indexOf(b) - buttonIdxInActive - 1 + activeAtStart.length) %
            activeAtStart.length;
          return distA - distB;
        });

        const baseShare = Math.floor(spAmount / orderedWinners.length);
        let oddChips = spAmount % orderedWinners.length;

        for (const w of orderedWinners) {
          const gain = baseShare + (oddChips > 0 ? 1 : 0);
          if (oddChips > 0) oddChips -= 1;
          w.stackChips += gain;
          potAfter = Math.max(0, potAfter - gain);
          winnerIdSet.add(w.participantId);
          const handLabel = handEvalById.get(w.participantId)!.label;
          pushEvent({
            handIndex,
            street: 'showdown',
            actorId: w.participantId,
            actorName: w.name,
            action: 'win_pot',
            amountChips: gain,
            potAfterChips: potAfter,
            board: [...board],
            revealedShowdownCards,
            simpleText: `${w.name} wins ${gain} chips with ${handLabel}.`,
            advancedText: `Showdown: ${w.name} wins ${gain} chips (${handLabel}${orderedWinners.length > 1 ? ' · split pot' : ''}).`,
          });
        }
      }
    }

    const totalPotContributed = activeAtStart.reduce((sum, p) => sum + p.handContribution, 0);
    hands.push({
      handIndex,
      buttonSeatIndex: buttonPlayer.seatIndex,
      heroHoleCards: hero.holeCards,
      board: [...board],
      heroNetChips: hero.stackChips - heroStackStart,
      potTotalChips: totalPotContributed,
      wentToShowdown,
      winnerIds: [...winnerIdSet],
      highlightedTechniques,
    });
  }

  const endingHeroChips = players[0].stackChips;
  const netChips = endingHeroChips - startingHeroChips;

  // Practice mode grants ZERO Cash and ZERO repeatable XP (prevents XP farming exploit)
  const isPractice = venue.accountingType === 'practice';
  const handsPlayed = hands.length;
  const skillXpEarned: Partial<Record<SkillId, number>> = isPractice
    ? {}
    : {
        table_reads: Math.max(6, handsPlayed * 2),
        bankroll_discipline: Math.max(4, handsPlayed),
        ...(venue.environment === 'live'
          ? { live_presence: Math.max(6, handsPlayed * 2) }
          : { endurance: Math.max(6, handsPlayed) }),
        ...(heroProfile.school === 'pressure' ? { pressure_play: Math.max(6, handsPlayed) } : {}),
      };

  const careerXpEarned = isPractice ? 0 : Math.max(12, handsPlayed * 3);
  const reputationDelta = isPractice
    ? 0
    : venue.environment === 'live'
      ? netChips >= 0
        ? 2
        : 1
      : netChips > 0
        ? 1
        : 0;

  // Form changes: losing chips raises Tilt (mitigated by Composure); playing drains Energy/Focus
  const tiltMit = computeComposureTiltMitigation(input.heroAttributes, input.heroSkills);
  const rawTiltGain = netChips < 0 ? Math.min(26, Math.round(Math.abs(netChips) * 0.45)) : -4;
  const tiltDelta = rawTiltGain > 0 ? Math.round(rawTiltGain * (1 - tiltMit)) : rawTiltGain;

  const needsDelta: Partial<NeedsState> = isPractice
    ? { energy: -4, focus: -5, tilt: 0 }
    : {
        energy: -Math.max(8, Math.round(handsPlayed * 1.1)),
        hunger: -6,
        focus: -Math.max(10, Math.round(handsPlayed * 1.2)),
        mood: netChips >= 0 ? 6 : -6,
        tilt: tiltDelta,
      };

  return {
    engineVersion: POKER_ENGINE_VERSION,
    seed: input.seed,
    venueId: venue.id,
    format: venue.format,
    environment: venue.environment,
    accountingType: venue.accountingType,
    handsPlayed,
    startingHeroChips,
    endingHeroChips,
    netChips,
    chipValueCents: venue.chipValueCents,
    rakeTotalChips,
    participants: players.map((p) => ({
      participantId: p.participantId,
      name: p.name,
      isHero: p.isHero,
      school: p.school,
      seatIndex: p.seatIndex,
      startingChips: p.startingChips,
      endingChips: p.stackChips,
    })),
    hands,
    events,
    techniqueTriggers: [...heroTechTriggers.entries()].map(([techniqueId, info]) => ({
      techniqueId,
      count: info.count,
      sampleReason: info.sampleReason,
    })),
    skillXpEarned,
    careerXpEarned,
    reputationDelta,
    needsDelta,
  };
}
