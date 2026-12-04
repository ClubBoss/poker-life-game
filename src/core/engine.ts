import {
  ACTIVITIES_CATALOG,
  CHAPTER_1_GOALS,
  EQUIPMENT_CATALOG,
  MAX_ACTIVITY_QUEUE_LENGTH,
  MAX_OFFLINE_ELAPSED_MS,
  PROTECTED_LIVING_EXPENSES_CENTS,
  SKILL_DEFS,
  STARTING_BACKGROUNDS,
  TECHNIQUES_CATALOG,
  VENUES_CATALOG,
} from '../content/catalogs/gameCatalog';
import { toggleTechniqueInLoadout } from './builds/builds';
import {
  createInitialDiscoveryState,
  syncDiscoveryState,
} from './discovery/discovery';
import {
  advanceDeliveries,
  cancelDeliveryOrder,
  equipOwnedItem,
  orderEquipment,
} from './delivery/delivery';
import {
  applyLedgerTransaction,
  canAffordOrdinaryPurchase,
  canStartCashSessionBudget,
} from './economy/ledger';
import { applyNeedsDelta } from './needs/needs';
import { simulatePokerSession } from './poker/nlheSimulator';
import {
  addCareerXp,
  addSkillXp,
  computeActivityYieldPreview,
  createActivitySnapshot,
} from './progression/effects';
import {
  SAVE_SCHEMA_VERSION,
  type ActiveActivity,
  type AttributeId,
  type BackgroundId,
  type GameState,
  type OfflineSummary,
  type SkillId,
} from './types';

export function createInitialGameState(
  backgroundId: BackgroundId,
  nowMs: number,
  heroName = 'Alex',
): GameState {
  const bg = STARTING_BACKGROUNDS[backgroundId];
  const safeNow = Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
  const initialTxId = `tx_init_${safeNow}`;

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    createdAtMs: safeNow,
    lastProcessedAtMs: safeNow,
    backgroundId,
    careerStarted: false,
    heroName: heroName.trim() || 'Alex',
    careerLevel: 1,
    careerXp: 0,
    unspentAttributePoints: 1, // Immediate player-directed point allocation available
    talentPoints: 0,
    reputation: 0,
    attributes: { ...bg.startingAttributes },
    needs: {
      energy: 86,
      hunger: 82,
      mood: 76,
      focus: 80,
      tilt: 8,
    },
    skills: {
      study_craft: { level: 1, xp: 0 },
      table_reads: { level: 1, xp: 0 },
      bankroll_discipline: { level: 1, xp: 0 },
      pressure_play: { level: 1, xp: 0 },
      live_presence: { level: 1, xp: 0 },
      endurance: { level: 1, xp: 0 },
    },
    techniqueMastery: {
      calculated_bluff: { level: 1, uses: 0, xp: 0 },
      initiative: { level: 1, uses: 0, xp: 0 },
      disciplined_fold: { level: 1, uses: 0, xp: 0 },
      trap_line: { level: 1, uses: 0, xp: 0 },
      pattern_recognition: { level: 1, uses: 0, xp: 0 },
      opponent_adjustment: { level: 1, uses: 0, xp: 0 },
    },
    build: {
      equippedTechniqueIds: ['disciplined_fold', 'pattern_recognition'],
      keystoneId: null,
      maxSlots: 3,
      maxCapacity: 6,
    },
    economy: {
      cashCents: bg.startingCashCents,
      committedCents: 0,
      protectedLivingCents: PROTECTED_LIVING_EXPENSES_CENTS,
      ledger: [
        {
          id: initialTxId,
          timestampMs: safeNow,
          kind: 'initial_grant',
          deltaCents: bg.startingCashCents,
          balanceAfterCents: bg.startingCashCents,
          referenceId: backgroundId,
          note: `Starting savings (${bg.id})`,
        },
      ],
      processedTxIds: [initialTxId],
    },
    ownedItemIds: [
      'bed_futon',
      'desk_folding',
      'chair_stool',
      'pc_old_laptop',
      'decor_plant',
    ],
    installedEquipment: {
      bed: 'bed_futon',
      desk: 'desk_folding',
      chair: 'chair_stool',
      computer: 'pc_old_laptop',
      decor: 'decor_plant',
    },
    deliveries: [],
    activeActivity: null,
    activityQueue: [],
    pendingCompetition: null,
    lastCompletedCompetition: null,
    matchHistory: [],
    story: {
      mentorIntroSeen: false,
      chapterIndex: 1,
      claimedGoalIds: [],
      completedSessionsCount: 0,
      completedWorkShifts: 0,
      completedStudySessions: 0,
    },
    settings: {
      locale: 'en',
      soundMuted: false,
      reducedMotion: false,
      advancedModeDefault: false,
    },
    offlineSummary: null,
    discovery: createInitialDiscoveryState(),
  };
}

export function isGoalAchieved(state: GameState, goalId: string): boolean {
  switch (goalId) {
    case 'goal_first_work':
      return state.story.completedWorkShifts >= 1;
    case 'goal_first_study':
      return state.story.completedStudySessions >= 1;
    case 'goal_first_upgrade':
      return state.ownedItemIds.some((id) => (EQUIPMENT_CATALOG[id]?.tier ?? 1) >= 2);
    case 'goal_first_match':
      return state.story.completedSessionsCount >= 1;
    case 'goal_study_craft_2':
      return (state.skills.study_craft?.level ?? 1) >= 2;
    case 'goal_smalltown_regular':
      return state.matchHistory.some((m) => m.accountingType === 'cash');
    default:
      return false;
  }
}

export function getActiveChapterGoal(state: GameState) {
  return (
    CHAPTER_1_GOALS.find((g) => !state.story.claimedGoalIds.includes(g.id)) ?? null
  );
}

function awardChapterGoals(state: GameState): GameState {
  let next = state;
  for (const goal of CHAPTER_1_GOALS) {
    if (next.story.claimedGoalIds.includes(goal.id)) continue;
    if (!isGoalAchieved(next, goal.id)) continue;

    const careerRes = addCareerXp(next.careerLevel, next.careerXp, goal.rewardCareerXp);
    next = {
      ...next,
      careerLevel: careerRes.careerLevel,
      careerXp: careerRes.careerXp,
      unspentAttributePoints:
        next.unspentAttributePoints +
        careerRes.attributePointsGained +
        goal.rewardAttributePoints,
      reputation: next.reputation + goal.rewardReputation,
      story: {
        ...next.story,
        claimedGoalIds: [...next.story.claimedGoalIds, goal.id],
      },
    };
  }
  return {
    ...next,
    discovery: syncDiscoveryState(next),
  };
}

function awardDiscreteUnitsForActivity(
  state: GameState,
  activity: ActiveActivity,
  unitsToAward: number,
  timestampMs: number,
  isFinalCompletion: boolean,
): { state: GameState; cashEarnedCents: number; careerXpEarned: number; skillXpEarned: number } {
  const def = ACTIVITIES_CATALOG[activity.activityId];
  if (!def || unitsToAward <= 0) {
    return { state, cashEarnedCents: 0, careerXpEarned: 0, skillXpEarned: 0 };
  }

  const fullPreview = computeActivityYieldPreview(activity.activityId, activity.snapshot);
  const prevUnits = activity.awardedUnits;
  const nextUnits = prevUnits + unitsToAward;
  const cumulativeDelta = (total: number): number =>
    Math.round((total * nextUnits) / activity.totalUnits) -
    Math.round((total * prevUnits) / activity.totalUnits);

  const wageCents = cumulativeDelta(fullPreview.wageCents);
  const careerXpGain = cumulativeDelta(fullPreview.careerXp);
  const skillXpGain = cumulativeDelta(fullPreview.skillXp);

  let nextEconomy = state.economy;
  let actualCashEarned = 0;
  if (wageCents > 0) {
    const txId = `tx_act_${activity.instanceId}_u${nextUnits}`;
    const res = applyLedgerTransaction(nextEconomy, {
      txId,
      timestampMs,
      kind: 'work_wage',
      deltaCents: wageCents,
      referenceId: activity.instanceId,
      note: `${def.name} (${unitsToAward}/${activity.totalUnits} units)`,
    });
    if (res.applied) {
      nextEconomy = res.economy;
      actualCashEarned = wageCents;
    }
  }

  const careerRes = addCareerXp(state.careerLevel, state.careerXp, careerXpGain);

  let nextSkills = state.skills;
  if (def.skillId && skillXpGain > 0) {
    const skillRes = addSkillXp(state.skills[def.skillId], skillXpGain);
    nextSkills = {
      ...state.skills,
      [def.skillId]: skillRes.next,
    };
  }

  const needsDelta = {
    energy: cumulativeDelta(fullPreview.energyDelta),
    hunger: cumulativeDelta(def.needsDeltaTotal.hunger ?? 0),
    mood: cumulativeDelta(def.needsDeltaTotal.mood ?? 0),
    focus: cumulativeDelta(fullPreview.focusDelta),
    tilt: cumulativeDelta(fullPreview.tiltDelta),
  };

  const nextStory = { ...state.story };
  if (isFinalCompletion) {
    if (def.category === 'work') nextStory.completedWorkShifts += 1;
    if (def.category === 'study') nextStory.completedStudySessions += 1;
  }

  const nextState: GameState = {
    ...state,
    economy: nextEconomy,
    careerLevel: careerRes.careerLevel,
    careerXp: careerRes.careerXp,
    unspentAttributePoints: state.unspentAttributePoints + careerRes.attributePointsGained,
    reputation: state.reputation + (isFinalCompletion ? def.reputationGain : 0),
    skills: nextSkills,
    needs: applyNeedsDelta(state.needs, needsDelta),
    story: nextStory,
  };

  return {
    state: nextState,
    cashEarnedCents: actualCashEarned,
    careerXpEarned: careerXpGain,
    skillXpEarned: skillXpGain,
  };
}

export function getActivityRequirementError(
  state: GameState,
  activityId: string,
): string | null {
  const def = ACTIVITIES_CATALOG[activityId];
  if (!def) return 'Activity not found.';
  if (def.requiredCareerLevel && state.careerLevel < def.requiredCareerLevel) {
    return def.unlockHint ?? `Requires Career Lv ${def.requiredCareerLevel}.`;
  }
  if (def.requiredSkill) {
    const currentLv = state.skills[def.requiredSkill.skillId]?.level ?? 1;
    if (currentLv < def.requiredSkill.level) {
      const skillName = SKILL_DEFS[def.requiredSkill.skillId]?.name ?? def.requiredSkill.skillId;
      return def.unlockHint ?? `Requires ${skillName} Lv ${def.requiredSkill.level}.`;
    }
  }
  return null;
}

export function canStartActivity(
  state: GameState,
  activityId: string,
): { allowed: boolean; reason?: string } {
  const def = ACTIVITIES_CATALOG[activityId];
  if (!def) return { allowed: false, reason: 'Activity not found.' };
  const reqErr = getActivityRequirementError(state, activityId);
  if (reqErr) return { allowed: false, reason: reqErr };
  if (state.activeActivity) {
    return { allowed: false, reason: 'Finish or stop your current activity first.' };
  }
  if (state.pendingCompetition && !state.pendingCompetition.settled) {
    return { allowed: false, reason: 'A poker session is currently running.' };
  }
  if (def.minEnergy > 0 && state.needs.energy < def.minEnergy) {
    return {
      allowed: false,
      reason: `Needs at least ${def.minEnergy} Energy. Rest on your bed first.`,
    };
  }
  if (def.costCents > 0) {
    const afford = canAffordOrdinaryPurchase(state.economy, def.costCents, 'essential');
    if (!afford.allowed) return afford;
  }
  return { allowed: true };
}

export function startActivity(
  state: GameState,
  activityId: string,
  nowMs: number,
): { state: GameState; error?: string } {
  if (!Number.isFinite(nowMs)) {
    return { state, error: 'Invalid timestamp.' };
  }
  const check = canStartActivity(state, activityId);
  if (!check.allowed) {
    return { state, error: check.reason };
  }
  const def = ACTIVITIES_CATALOG[activityId]!;
  const instanceId = `act_${activityId}_${nowMs}`;

  let nextEconomy = state.economy;
  if (def.costCents > 0) {
    const txRes = applyLedgerTransaction(nextEconomy, {
      txId: `tx_act_cost_${instanceId}`,
      timestampMs: nowMs,
      kind: 'consumable_purchase',
      deltaCents: -def.costCents,
      referenceId: instanceId,
      note: def.name,
    });
    if (!txRes.applied) {
      return { state, error: txRes.error ?? 'Could not afford activity.' };
    }
    nextEconomy = txRes.economy;
  }

  const activeActivity: ActiveActivity = {
    instanceId,
    activityId: def.id,
    category: def.category,
    startedAtMs: nowMs,
    expectedEndAtMs: nowMs + def.durationSec * 1000,
    totalUnits: def.discreteUnits,
    awardedUnits: 0,
    snapshot: createActivitySnapshot(state),
  };

  return {
    state: {
      ...state,
      economy: nextEconomy,
      activeActivity,
      lastProcessedAtMs: Math.max(state.lastProcessedAtMs, nowMs),
    },
  };
}

export function enqueueActivity(
  state: GameState,
  activityId: string,
  nowMs: number,
): { state: GameState; error?: string } {
  if (!Number.isFinite(nowMs)) {
    return { state, error: 'Invalid timestamp.' };
  }
  const def = ACTIVITIES_CATALOG[activityId];
  if (!def) return { state, error: 'Activity not found.' };
  const reqErr = getActivityRequirementError(state, activityId);
  if (reqErr) return { state, error: reqErr };
  if (state.activityQueue.length >= MAX_ACTIVITY_QUEUE_LENGTH) {
    return {
      state,
      error: `Queue holds up to ${MAX_ACTIVITY_QUEUE_LENGTH} planned activities.`,
    };
  }
  if (!state.activeActivity && !state.pendingCompetition) {
    return startActivity(state, activityId, nowMs);
  }
  return {
    state: {
      ...state,
      activityQueue: [
        ...state.activityQueue,
        {
          queueId: `q_${activityId}_${nowMs}_${state.activityQueue.length}`,
          activityId,
          addedAtMs: nowMs,
        },
      ],
    },
  };
}

export function removeQueuedActivity(state: GameState, queueId: string): GameState {
  return {
    ...state,
    activityQueue: state.activityQueue.filter((q) => q.queueId !== queueId),
  };
}

export function cancelActiveActivity(state: GameState, nowMs: number): GameState {
  const act = state.activeActivity;
  if (!act || !Number.isFinite(nowMs)) return state;

  const safeNow = Math.max(act.startedAtMs, nowMs);
  const totalDuration = Math.max(1, act.expectedEndAtMs - act.startedAtMs);
  const elapsed = Math.min(totalDuration, Math.max(0, safeNow - act.startedAtMs));
  const completedUnits = Math.floor((elapsed / totalDuration) * act.totalUnits);
  const unitsToAward = Math.max(0, completedUnits - act.awardedUnits);

  const awarded = awardDiscreteUnitsForActivity(state, act, unitsToAward, safeNow, false);
  return awardChapterGoals({
    ...awarded.state,
    activeActivity: null,
    lastProcessedAtMs: Math.max(state.lastProcessedAtMs, safeNow),
  });
}

export function allocateAttributePoint(
  state: GameState,
  attributeId: AttributeId,
): { state: GameState; error?: string } {
  if (state.unspentAttributePoints <= 0) {
    return { state, error: 'No attribute points available yet.' };
  }
  const next: GameState = {
    ...state,
    unspentAttributePoints: state.unspentAttributePoints - 1,
    attributes: {
      ...state.attributes,
      [attributeId]: state.attributes[attributeId] + 1,
    },
  };
  return {
    state: {
      ...next,
      discovery: syncDiscoveryState(next),
    },
  };
}

export function startCompetitionSession(
  state: GameState,
  venueId: string,
  budgetCents: number,
  nowMs: number,
  explicitSeed?: string,
): { state: GameState; error?: string } {
  if (!Number.isFinite(nowMs)) {
    return { state, error: 'Invalid timestamp.' };
  }
  const venue = VENUES_CATALOG[venueId];
  if (!venue) return { state, error: 'Venue not found.' };
  if (state.pendingCompetition && !state.pendingCompetition.settled) {
    return { state, error: 'A poker session is already active.' };
  }
  if (state.reputation < venue.requiredReputation) {
    return {
      state,
      error: `Requires ${venue.requiredReputation} Reputation to enter this room.`,
    };
  }

  const isPractice = venue.accountingType === 'practice';
  // Master Prompt §04: While sleeping/working, user can use no-reward practice,
  // but cash competition uses the main character action slot.
  if (!isPractice && state.activeActivity) {
    return {
      state,
      error: 'Finish or stop your current activity before sitting at a cash table.',
    };
  }
  if (!isPractice && state.needs.energy < 10) {
    return { state, error: 'Too exhausted for a cash session. Rest first.' };
  }

  let nextEconomy = state.economy;
  const sessionId = `sess_${venue.id}_${nowMs}`;
  const reserveTxId = `tx_reserve_${sessionId}`;
  let committedBudgetCents = 0;

  if (!isPractice) {
    const budgetCheck = canStartCashSessionBudget(
      state.economy,
      budgetCents,
      venue.minBudgetCents,
      venue.maxBudgetCents,
    );
    if (!budgetCheck.allowed) {
      return { state, error: budgetCheck.reason };
    }
    const txRes = applyLedgerTransaction(state.economy, {
      txId: reserveTxId,
      timestampMs: nowMs,
      kind: 'session_reserve',
      deltaCents: -budgetCents,
      committedDeltaCents: budgetCents,
      referenceId: sessionId,
      note: `Committed table budget for ${venue.name}`,
    });
    if (!txRes.applied) {
      return { state, error: txRes.error ?? 'Could not commit session budget.' };
    }
    nextEconomy = txRes.economy;
    committedBudgetCents = budgetCents;
  }

  const seed = explicitSeed ?? `${sessionId}:${state.story.completedSessionsCount + 1}`;
  const heroStartingChips = isPractice
    ? 60
    : Math.max(venue.bigBlindChips * 2, Math.floor(committedBudgetCents / venue.chipValueCents));

  // Compute deterministic result ONCE at commit time (refresh cannot reroll!)
  const result = simulatePokerSession({
    seed,
    venueId: venue.id,
    heroName: state.heroName,
    heroStartingChips,
    heroAttributes: state.attributes,
    heroSkills: state.skills,
    heroNeeds: state.needs,
    heroBuild: state.build,
  });

  return {
    state: {
      ...state,
      economy: nextEconomy,
      pendingCompetition: {
        sessionId,
        venueId: venue.id,
        accountingType: venue.accountingType,
        startedAtMs: nowMs,
        expectedEndAtMs: nowMs + venue.sessionDurationSec * 1000,
        committedBudgetCents,
        reserveTxId,
        seed,
        settled: false,
        result,
      },
      lastProcessedAtMs: Math.max(state.lastProcessedAtMs, nowMs),
    },
  };
}

export function settlePendingCompetition(state: GameState, nowMs: number): GameState {
  const pending = state.pendingCompetition;
  if (!pending || pending.settled || !Number.isFinite(nowMs)) return state;

  const result = pending.result;
  const isPractice = pending.accountingType === 'practice';

  let nextEconomy = state.economy;
  if (!isPractice) {
    // Exact integer settlement: return final chips converted at fixed session unit rate
    // (plus any integer remainder cents that could not form a full chip at buy-in)
    const buyInRemainderCents =
      pending.committedBudgetCents - result.startingHeroChips * result.chipValueCents;
    const returnedCents =
      Math.max(0, result.endingHeroChips * result.chipValueCents) +
      Math.max(0, buyInRemainderCents);

    const settleTxId = `tx_settle_${pending.sessionId}`;
    const res = applyLedgerTransaction(nextEconomy, {
      txId: settleTxId,
      timestampMs: nowMs,
      kind: 'session_settle',
      deltaCents: returnedCents,
      committedDeltaCents: -pending.committedBudgetCents,
      referenceId: pending.sessionId,
      note: `Settled ${VENUES_CATALOG[pending.venueId]?.name ?? pending.venueId}`,
    });
    if (res.applied) {
      nextEconomy = res.economy;
    }
  }

  // Apply Skill XP, Career XP, Technique Mastery (zero XP in practice mode)
  let nextSkills = { ...state.skills };
  for (const [skillId, xp] of Object.entries(result.skillXpEarned)) {
    if (!xp) continue;
    const sid = skillId as SkillId;
    nextSkills[sid] = addSkillXp(nextSkills[sid], xp).next;
  }

  const careerRes = addCareerXp(state.careerLevel, state.careerXp, result.careerXpEarned);

  const nextMastery = { ...state.techniqueMastery };
  if (!isPractice) {
    for (const trigger of result.techniqueTriggers) {
      if (!TECHNIQUES_CATALOG[trigger.techniqueId]) continue;
      const prev = nextMastery[trigger.techniqueId] ?? { level: 1, uses: 0, xp: 0 };
      const nextUses = prev.uses + trigger.count;
      let xp = prev.xp + trigger.count * 12;
      let level = prev.level;
      while (xp >= 24 + (level - 1) * 18) {
        xp -= 24 + (level - 1) * 18;
        level += 1;
      }
      nextMastery[trigger.techniqueId] = { level, uses: nextUses, xp };
    }
  }

  const settledState: GameState = {
    ...state,
    economy: nextEconomy,
    careerLevel: careerRes.careerLevel,
    careerXp: careerRes.careerXp,
    unspentAttributePoints: state.unspentAttributePoints + careerRes.attributePointsGained,
    reputation: state.reputation + result.reputationDelta,
    skills: nextSkills,
    techniqueMastery: nextMastery,
    needs: applyNeedsDelta(state.needs, result.needsDelta),
    pendingCompetition: null,
    lastCompletedCompetition: result,
    matchHistory: [result, ...state.matchHistory].slice(0, 20),
    story: {
      ...state.story,
      completedSessionsCount: state.story.completedSessionsCount + 1,
    },
    lastProcessedAtMs: Math.max(state.lastProcessedAtMs, nowMs),
  };

  return awardChapterGoals(settledState);
}

/**
 * Pure wall-clock advancement & chronological bounded offline processor.
 * - Clock rollback or non-finite timestamps never create negative elapsed time or duplicate rewards.
 * - Offline activity/queue credit is strictly bounded to MAX_OFFLINE_ELAPSED_MS per absence,
 *   while real wall-clock time is consumed so subsequent ticks NEVER re-credit another capped chunk.
 * - Events (delivery arrivals, competition settlements, activity completions, queued starts) are
 *   processed in strict chronological timestamp order so later deliveries NEVER retroactively
 *   modify earlier queued activities.
 * - Legitimate deliveries whose arrivalAtMs <= nowMs are never arbitrarily delayed behind the offline cap.
 */
export function processClockTick(
  state: GameState,
  nowMs: number,
  options?: { recordOfflineSummaryIfSignificant?: boolean },
): GameState {
  if (!Number.isFinite(nowMs) || nowMs <= state.lastProcessedAtMs) {
    return state;
  }

  const startMs = state.lastProcessedAtMs;
  const rawElapsedMs = nowMs - startMs;
  const clampedElapsedMs = Math.min(rawElapsedMs, MAX_OFFLINE_ELAPSED_MS);
  const activityHorizonMs = startMs + clampedElapsedMs;

  let next = state;
  let cursorMs = startMs;
  const completedOfflineActions: OfflineSummary['completedActions'] = [];
  const deliveredOfflineItems: string[] = [];

  // Strict chronological event loop up to activityHorizonMs
  let safetyLoop = 0;
  while (safetyLoop < 40) {
    safetyLoop += 1;

    // Candidate 1: Earliest pending delivery arrival <= activityHorizonMs
    let nextDeliveryAtMs = Infinity;
    for (const d of next.deliveries) {
      if (d.status !== 'installed' && d.status !== 'canceled' && d.arrivalAtMs <= activityHorizonMs) {
        if (d.arrivalAtMs < nextDeliveryAtMs) {
          nextDeliveryAtMs = d.arrivalAtMs;
        }
      }
    }

    // Candidate 2: Pending competition completion <= activityHorizonMs
    const nextCompAtMs =
      next.pendingCompetition &&
      !next.pendingCompetition.settled &&
      next.pendingCompetition.expectedEndAtMs <= activityHorizonMs
        ? next.pendingCompetition.expectedEndAtMs
        : Infinity;

    // Candidate 3: Active activity completion <= activityHorizonMs
    const nextActivityEndAtMs =
      next.activeActivity && next.activeActivity.expectedEndAtMs <= activityHorizonMs
        ? next.activeActivity.expectedEndAtMs
        : Infinity;

    // Candidate 4: Immediate queued activity start if main slot is free
    let nextQueueStartAtMs = Infinity;
    if (
      !next.activeActivity &&
      (!next.pendingCompetition || next.pendingCompetition.settled) &&
      next.activityQueue.length > 0
    ) {
      const head = next.activityQueue[0]!;
      const candidateStart = Math.max(cursorMs, head.addedAtMs);
      if (candidateStart <= activityHorizonMs) {
        nextQueueStartAtMs = candidateStart;
      }
    }

    const earliestMs = Math.min(
      nextDeliveryAtMs,
      nextCompAtMs,
      nextActivityEndAtMs,
      nextQueueStartAtMs,
    );

    if (!Number.isFinite(earliestMs)) {
      break;
    }

    cursorMs = Math.max(cursorMs, earliestMs);

    // Deterministic tie-breaking at identical timestamp earliestMs:
    // 1. Delivery arrival (installs before any queued activity starting at earliestMs; active activities use their start snapshot)
    if (nextDeliveryAtMs === earliestMs) {
      const delRes = advanceDeliveries(next, earliestMs);
      next = delRes.state;
      deliveredOfflineItems.push(...delRes.newlyOwnedItemIds);
      continue;
    }

    // 2. Pending competition settlement
    if (nextCompAtMs === earliestMs && next.pendingCompetition) {
      next = settlePendingCompetition(next, earliestMs);
      continue;
    }

    // 3. Active activity completion
    if (nextActivityEndAtMs === earliestMs && next.activeActivity) {
      const act = next.activeActivity;
      const remainingUnits = Math.max(0, act.totalUnits - act.awardedUnits);
      const awarded = awardDiscreteUnitsForActivity(next, act, remainingUnits, earliestMs, true);
      completedOfflineActions.push({
        activityId: act.activityId,
        unitsCompleted: remainingUnits,
        cashEarnedCents: awarded.cashEarnedCents,
        careerXp: awarded.careerXpEarned,
      });
      next = {
        ...awarded.state,
        activeActivity: null,
        lastProcessedAtMs: Math.max(next.lastProcessedAtMs, earliestMs),
      };
      continue;
    }

    // 4. Queued activity start (snapshots state AFTER all earlier deliveries/activities at <= earliestMs)
    if (nextQueueStartAtMs === earliestMs && next.activityQueue.length > 0) {
      const [head, ...rest] = next.activityQueue;
      const started = startActivity({ ...next, activityQueue: rest }, head.activityId, earliestMs);
      if (started.error) {
        // Drop unstartable queued item safely (e.g. low energy or cash) and stop queue chain
        next = { ...next, activityQueue: rest };
        break;
      }
      next = started.state;
      continue;
    }
  }

  // Partial discrete unit progress for any activity still running at activityHorizonMs
  if (next.activeActivity && activityHorizonMs < next.activeActivity.expectedEndAtMs) {
    const act = next.activeActivity;
    const totalDuration = Math.max(1, act.expectedEndAtMs - act.startedAtMs);
    const elapsed = Math.max(0, activityHorizonMs - act.startedAtMs);
    const targetUnits = Math.min(
      act.totalUnits - 1,
      Math.floor((elapsed / totalDuration) * act.totalUnits),
    );
    if (targetUnits > act.awardedUnits) {
      const deltaUnits = targetUnits - act.awardedUnits;
      const awarded = awardDiscreteUnitsForActivity(
        next,
        act,
        deltaUnits,
        activityHorizonMs,
        false,
      );
      next = {
        ...awarded.state,
        activeActivity: {
          ...act,
          awardedUnits: targetUnits,
        },
      };
    }

    // If offline absence exceeded MAX_OFFLINE_ELAPSED_MS and an activity is still in progress,
    // rebase its remaining wall-clock duration to real nowMs so the next foreground tick
    // cannot grant a second uncapped offline chunk.
    if (nowMs > activityHorizonMs && next.activeActivity) {
      const cur = next.activeActivity;
      const remainingMs = Math.max(1000, cur.expectedEndAtMs - activityHorizonMs);
      const elapsedCreditedMs = Math.max(0, activityHorizonMs - cur.startedAtMs);
      next = {
        ...next,
        activeActivity: {
          ...cur,
          startedAtMs: nowMs - elapsedCreditedMs,
          expectedEndAtMs: nowMs + remainingMs,
        },
      };
    }
  }

  // Advance any remaining delivery dispatches and legitimate arrivals up to real nowMs
  // (never delaying legitimate deliveries behind the offline activity cap, and never
  // retroactively applying them to offline activities that already ran above).
  const postHorizonDel = advanceDeliveries(next, nowMs);
  next = postHorizonDel.state;
  deliveredOfflineItems.push(...postHorizonDel.newlyOwnedItemIds);

  // Settle any pending competition whose expectedEndAtMs <= real nowMs
  if (
    next.pendingCompetition &&
    !next.pendingCompetition.settled &&
    nowMs >= next.pendingCompetition.expectedEndAtMs
  ) {
    next = settlePendingCompetition(next, next.pendingCompetition.expectedEndAtMs);
  }

  // Always consume real nowMs so subsequent ticks never re-credit capped offline time
  next = awardChapterGoals({
    ...next,
    lastProcessedAtMs: nowMs,
  });

  if (
    options?.recordOfflineSummaryIfSignificant &&
    rawElapsedMs >= 15_000 &&
    (completedOfflineActions.length > 0 || deliveredOfflineItems.length > 0)
  ) {
    next = {
      ...next,
      offlineSummary: {
        fromMs: startMs,
        toMs: nowMs,
        clampedElapsedMs,
        completedActions: completedOfflineActions,
        deliveredItemIds: deliveredOfflineItems,
        acknowledged: false,
      },
    };
  }

  return next;
}

export { orderEquipment, cancelDeliveryOrder, equipOwnedItem, toggleTechniqueInLoadout };
