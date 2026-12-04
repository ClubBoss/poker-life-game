import { migrateGameState } from '../src/adapters/storage/saveStorage';
import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  PROTECTED_LIVING_EXPENSES_CENTS,
} from '../src/content/catalogs/gameCatalog';
import { canOrderEquipment, orderEquipment } from '../src/core/delivery/delivery';
import {
  ALL_FEATURE_IDS,
  setGuidanceSkipped,
  syncDiscoveryState,
} from '../src/core/discovery/discovery';
import { selectPrimaryRecommendation } from '../src/core/discovery/recommendation';
import { formatCashCents, getDiscretionaryCashCents } from '../src/core/economy/ledger';
import {
  allocateAttributePoint,
  canStartActivity,
  createInitialGameState,
  enqueueActivity,
  processClockTick,
  startActivity,
  startCompetitionSession,
} from '../src/core/engine';
import { SAVE_SCHEMA_VERSION, type BackgroundId, type GameState } from '../src/core/types';

export interface SimPathMetrics {
  pathId: string;
  backgroundId: BackgroundId;
  simulatedMinutes: number;
  startingCashCents: number;
  endingCashCents: number;
  minCashCents: number;
  careerLevel: number;
  reputation: number;
  studyCraftLevel: number;
  unlockedNightBookkeeping: boolean;
  unlockedFeatureCount: number;
  firstUpgradeSec: number | null;
  firstMatchSec: number | null;
  upgradedItemsOwned: string[];
  sessionsCompleted: number;
  goalsClaimed: string[];
  protectedReserveBreached: boolean;
  softlocked: boolean;
}

const BASE_TS = 1_765_000_000_000;

export function runCareerSimulation(
  pathId: string,
  backgroundId: BackgroundId,
  strategy: 'study_focus' | 'work_live_focus' | 'rest_first_skipped_guidance',
  durationSec = 1500, // 25 minutes
): SimPathMetrics {
  let state = createInitialGameState(backgroundId, BASE_TS, 'Alex');
  state = { ...state, careerStarted: true };

  if (strategy === 'rest_first_skipped_guidance') {
    state = setGuidanceSkipped(state, true);
    // Player deliberately chooses rest/meal before touching any work shift
    const meal = startActivity(state, 'eat_home_meal', BASE_TS);
    if (!meal.error) state = meal.state;
  } else {
    // Spend initial stat point based on strategy
    const initAlloc = allocateAttributePoint(
      state,
      strategy === 'study_focus' ? 'intelligence' : 'charisma',
    );
    state = initAlloc.state;
  }

  const startingCashCents = state.economy.cashCents;
  let minCashCents = startingCashCents;
  let firstUpgradeSec: number | null = null;
  let firstMatchSec: number | null = null;
  let protectedReserveBreached = false;
  let idleTicksInRow = 0;
  let softlocked = false;

  const desiredUpgrades =
    strategy === 'study_focus'
      ? ['chair_ergo', 'desk_walnut', 'pc_dual_rig', 'decor_aquarium', 'decor_trophy_stand']
      : strategy === 'work_live_focus'
        ? ['chair_ergo', 'bed_plush', 'desk_walnut', 'decor_aquarium', 'decor_trophy_stand']
        : ['chair_ergo', 'bed_plush', 'desk_walnut', 'pc_dual_rig'];

  for (let sec = 1; sec <= durationSec; sec += 1) {
    const nowMs = BASE_TS + sec * 1000;
    state = processClockTick(state, nowMs);

    if (state.economy.cashCents < minCashCents) {
      minCashCents = state.economy.cashCents;
    }

    // Track first milestones
    if (
      firstUpgradeSec === null &&
      state.ownedItemIds.some((id) => (EQUIPMENT_CATALOG[id]?.tier ?? 1) >= 2)
    ) {
      firstUpgradeSec = sec;
    }
    if (firstMatchSec === null && state.story.completedSessionsCount >= 1) {
      firstMatchSec = sec;
    }

    // Spend earned attribute points
    if (state.unspentAttributePoints > 0) {
      const targetAttr =
        strategy === 'study_focus'
          ? state.careerLevel % 2 === 0
            ? 'intelligence'
            : 'perception'
          : state.careerLevel % 2 === 0
            ? 'composure'
            : 'charisma';
      state = allocateAttributePoint(state, targetAttr).state;
    }

    // Order next desired upgrade when discretionary cash covers it (respecting protected living reserve)
    for (const itemId of desiredUpgrades) {
      const check = canOrderEquipment(state, itemId);
      if (check.allowed) {
        const beforeCash = state.economy.cashCents;
        const ordered = orderEquipment(state, itemId, nowMs);
        if (!ordered.error) {
          state = ordered.state;
          if (
            state.economy.cashCents < PROTECTED_LIVING_EXPENSES_CENTS &&
            beforeCash >= PROTECTED_LIVING_EXPENSES_CENTS
          ) {
            protectedReserveBreached = true;
          }
          break;
        }
      }
    }

    // If free, choose next sensible player action
    if (!state.activeActivity && (!state.pendingCompetition || state.pendingCompetition.settled)) {
      let acted = false;

      // 1. Recovery priority
      if (state.needs.energy < 24) {
        const res = startActivity(state, 'rest_power_nap', nowMs);
        if (!res.error) {
          state = res.state;
          acted = true;
        }
      } else if (state.needs.tilt >= 35) {
        const res = startActivity(state, 'rest_twilight_walk', nowMs);
        if (!res.error) {
          state = res.state;
          acted = true;
        }
      } else if (state.needs.hunger < 32) {
        const mealId =
          getDiscretionaryCashCents(state.economy) >= 1400 ? 'eat_balanced_bento' : 'eat_home_meal';
        const res = startActivity(state, mealId, nowMs);
        if (!res.error) {
          state = res.state;
          acted = true;
        }
      }

      // 2. Play poker sessions periodically once rested and funded
      if (!acted && sec >= 120 && state.story.completedSessionsCount < Math.floor(sec / 240) + 1) {
        const discretionary = getDiscretionaryCashCents(state.economy);
        let venueId = 'practice_hu';
        let budget = 0;

        if (strategy === 'work_live_focus' && state.reputation >= 1 && discretionary >= 3500) {
          venueId = 'live_bookshop_hu';
          budget = 3000;
        } else if (discretionary >= 3000) {
          venueId = strategy === 'study_focus' ? 'online_micro_hu' : 'live_smalltown_hu';
          budget = venueId === 'online_micro_hu' ? 2500 : 3000;
        }

        const compRes = startCompetitionSession(
          state,
          venueId,
          budget,
          nowMs,
          `sim_${pathId}_${state.story.completedSessionsCount + 1}`,
        );
        if (!compRes.error) {
          state = compRes.state;
          if (state.economy.cashCents < PROTECTED_LIVING_EXPENSES_CENTS) {
            protectedReserveBreached = true;
          }
          acted = true;
        }
      }

      // 3. Alternate Study & Work according to path strategy
      if (!acted) {
        const candidates =
          strategy === 'study_focus'
            ? state.skills.study_craft.level < 2
              ? ['study_fundamentals', 'work_barista', 'work_courier']
              : state.story.completedWorkShifts < state.story.completedStudySessions
                ? ['work_night_ledger', 'work_barista', 'study_pressure_drills', 'study_pot_odds']
                : ['study_pressure_drills', 'study_pot_odds', 'study_table_notes', 'work_night_ledger']
            : state.story.completedStudySessions < 2
              ? ['study_fundamentals', 'work_barista', 'work_courier']
              : state.story.completedWorkShifts % 3 === 2
                ? ['study_live_etiquette', 'study_pot_odds', 'study_fundamentals']
                : ['work_night_ledger', 'work_barista', 'work_courier'];

        for (const actId of candidates) {
          if (canStartActivity(state, actId).allowed) {
            const res = startActivity(state, actId, nowMs);
            if (!res.error) {
              state = res.state;
              acted = true;
              break;
            }
          }
        }
      }

      if (!acted) {
        idleTicksInRow += 1;
        if (idleTicksInRow > 20) {
          softlocked = true;
          break;
        }
      } else {
        idleTicksInRow = 0;
      }
    } else {
      idleTicksInRow = 0;
    }
  }

  const discovery = syncDiscoveryState(state);

  return {
    pathId,
    backgroundId,
    simulatedMinutes: Number((durationSec / 60).toFixed(1)),
    startingCashCents,
    endingCashCents: state.economy.cashCents,
    minCashCents,
    careerLevel: state.careerLevel,
    reputation: state.reputation,
    studyCraftLevel: state.skills.study_craft.level,
    unlockedNightBookkeeping: canStartActivity(
      { ...state, activeActivity: null, pendingCompetition: null, needs: { ...state.needs, energy: 80 } },
      'work_night_ledger',
    ).allowed,
    unlockedFeatureCount: discovery.unlockedIds.length,
    firstUpgradeSec,
    firstMatchSec,
    upgradedItemsOwned: state.ownedItemIds.filter((id) => (EQUIPMENT_CATALOG[id]?.tier ?? 1) >= 2),
    sessionsCompleted: state.story.completedSessionsCount,
    goalsClaimed: [...state.story.claimedGoalIds],
    protectedReserveBreached,
    softlocked,
  };
}

export function runPostLossRecoverySimulation(): {
  ok: boolean;
  recommendedActionId: string;
  endingTilt: number;
  endingCashCents: number;
} {
  let state = createInitialGameState('barista', BASE_TS, 'Alex');
  state = {
    ...state,
    careerStarted: true,
    ownedItemIds: [...state.ownedItemIds, 'chair_ergo'],
    economy: { ...state.economy, cashCents: 6000, committedCents: 0 },
    needs: { energy: 55, hunger: 65, mood: 40, focus: 45, tilt: 34 },
    story: {
      ...state.story,
      mentorIntroSeen: true,
      completedWorkShifts: 2,
      completedStudySessions: 2,
      completedSessionsCount: 2,
    },
    matchHistory: [
      {
        engineVersion: '1.0',
        seed: 'sim_loss_seed',
        venueId: 'online_micro_hu',
        format: 'hu',
        environment: 'online',
        accountingType: 'cash',
        handsPlayed: 6,
        startingHeroChips: 100,
        endingHeroChips: 20,
        netChips: -80,
        chipValueCents: 25,
        rakeTotalChips: 4,
        participants: [],
        hands: [],
        events: [],
        techniqueTriggers: [],
        skillXpEarned: {},
        careerXpEarned: 10,
        reputationDelta: 0,
        needsDelta: {},
      },
    ],
  };
  state = { ...state, discovery: syncDiscoveryState(state) };
  if (state.discovery && !state.discovery.seenIds.includes('character_stats')) {
    state = {
      ...state,
      discovery: {
        ...state.discovery,
        seenIds: [...state.discovery.seenIds, 'character_stats'],
      },
    };
  }

  const rec = selectPrimaryRecommendation(state, BASE_TS);
  const recommendedActionId = rec.id;

  // Follow the calm recommendation (walk to clear tilt), then run 2 steady shifts
  let nowMs = BASE_TS;
  const sequence =
    rec.command.type === 'start_activity'
      ? [rec.command.activityId, 'work_barista', 'work_barista']
      : ['rest_twilight_walk', 'work_barista', 'work_barista'];

  for (const actId of sequence) {
    const def = ACTIVITIES_CATALOG[actId]!;
    const res = startActivity(state, actId, nowMs);
    if (res.error) {
      return { ok: false, recommendedActionId, endingTilt: state.needs.tilt, endingCashCents: state.economy.cashCents };
    }
    state = res.state;
    nowMs += (def.durationSec + 1) * 1000;
    state = processClockTick(state, nowMs);
  }

  return {
    ok:
      recommendedActionId === 'post_loss_reset' &&
      state.needs.tilt < 20 &&
      state.economy.cashCents >= 8500,
    recommendedActionId,
    endingTilt: Math.round(state.needs.tilt),
    endingCashCents: state.economy.cashCents,
  };
}

export function runOfflineSixHourSimulation(): {
  ok: boolean;
  deliveryInstalled: boolean;
  offlineSummaryPresent: boolean;
  endingCashCents: number;
} {
  let state = createInitialGameState('barista', BASE_TS, 'Alex');
  state = { ...state, careerStarted: true };
  const ordered = orderEquipment(state, 'chair_ergo', BASE_TS);
  if (ordered.error) {
    return { ok: false, deliveryInstalled: false, offlineSummaryPresent: false, endingCashCents: state.economy.cashCents };
  }
  const started = startActivity(ordered.state, 'work_barista', BASE_TS + 1000);
  if (started.error) {
    return { ok: false, deliveryInstalled: false, offlineSummaryPresent: false, endingCashCents: ordered.state.economy.cashCents };
  }

  const sixHoursLater = BASE_TS + 6 * 60 * 60 * 1000;
  const resumed = processClockTick(started.state, sixHoursLater, {
    recordOfflineSummaryIfSignificant: true,
  });

  const deliveryInstalled = resumed.ownedItemIds.includes('chair_ergo') && resumed.installedEquipment.chair === 'chair_ergo';
  const offlineSummaryPresent = Boolean(resumed.offlineSummary);
  const validNumbers =
    Number.isFinite(resumed.economy.cashCents) &&
    resumed.economy.cashCents >= PROTECTED_LIVING_EXPENSES_CENTS &&
    resumed.needs.energy >= 0 &&
    resumed.needs.energy <= 100;

  return {
    ok: deliveryInstalled && offlineSummaryPresent && validNumbers,
    deliveryInstalled,
    offlineSummaryPresent,
    endingCashCents: resumed.economy.cashCents,
  };
}

export function runZeroCashRecoverySimulation(): {
  recovered: boolean;
  endingCashCents: number;
  endingEnergy: number;
  endingTilt: number;
  stepsTaken: number;
} {
  let state: GameState = createInitialGameState('student', BASE_TS, 'Alex');
  state = {
    ...state,
    careerStarted: true,
    needs: { energy: 6, hunger: 18, mood: 22, focus: 20, tilt: 75 },
    economy: {
      ...state.economy,
      cashCents: 0,
      committedCents: 0,
    },
  };

  let nowMs = BASE_TS;
  let steps = 0;
  const plan = [
    'rest_power_nap',
    'rest_twilight_walk',
    'eat_home_meal',
    'work_courier',
    'rest_power_nap',
    'work_courier',
    'work_courier',
  ];

  for (const actId of plan) {
    const def = ACTIVITIES_CATALOG[actId]!;
    const res = startActivity(state, actId, nowMs);
    if (res.error) {
      return {
        recovered: false,
        endingCashCents: state.economy.cashCents,
        endingEnergy: state.needs.energy,
        endingTilt: state.needs.tilt,
        stepsTaken: steps,
      };
    }
    state = res.state;
    nowMs += (def.durationSec + 1) * 1000;
    state = processClockTick(state, nowMs);
    steps += 1;
  }

  return {
    recovered:
      state.economy.cashCents >= 6000 && state.needs.energy >= 25 && state.needs.tilt < 35,
    endingCashCents: state.economy.cashCents,
    endingEnergy: state.needs.energy,
    endingTilt: state.needs.tilt,
    stepsTaken: steps,
  };
}

export function runV1SaveCompatibilityCheck(): {
  ok: boolean;
  schemaVersion: number;
  goalsClaimedAfterTick: string[];
  migratedDiscoveryUnlocked: number;
} {
  // Simulate an older G01/G02 v1 save snapshot WITHOUT the G03 discovery field
  const base = createInitialGameState('comeback', BASE_TS, 'Alex');
  const rawLegacy = {
    ...base,
    schemaVersion: SAVE_SCHEMA_VERSION,
    careerStarted: true,
    story: {
      mentorIntroSeen: true,
      chapterIndex: 1,
      claimedGoalIds: ['goal_first_work'],
      completedSessionsCount: 1,
      completedWorkShifts: 2,
      completedStudySessions: 1,
    },
  } as Record<string, unknown>;
  delete rawLegacy.discovery;

  const migrated = migrateGameState(rawLegacy);
  if (!migrated) {
    return { ok: false, schemaVersion: 0, goalsClaimedAfterTick: [], migratedDiscoveryUnlocked: 0 };
  }
  const ticked = processClockTick(migrated, BASE_TS + 5000);
  const started = startActivity(ticked, 'study_pot_odds', BASE_TS + 6000);
  return {
    ok:
      !started.error &&
      ticked.schemaVersion === 1 &&
      ticked.story.claimedGoalIds.includes('goal_first_match') &&
      Boolean(ticked.discovery?.migratedFromLegacyV1) &&
      (ticked.discovery?.unlockedIds.length ?? 0) >= 7,
    schemaVersion: ticked.schemaVersion,
    goalsClaimedAfterTick: ticked.story.claimedGoalIds,
    migratedDiscoveryUnlocked: ticked.discovery?.unlockedIds.length ?? 0,
  };
}

export function runG04BusyQueueAndGoalsSimulation(): {
  ok: boolean;
  simulatedMinutes: number;
  endingCashCents: number;
  upgradesWhileWorking: number;
  steadyRoutineClaimed: boolean;
  goalsClaimed: string[];
  protectedReserveBreached: boolean;
} {
  let state = createInitialGameState('barista', BASE_TS, 'Alex');
  state = { ...state, careerStarted: true };

  let upgradesWhileWorking = 0;
  let protectedReserveBreached = false;
  const durationSec = 900; // 15-minute first-session active-idle loop

  for (let sec = 1; sec <= durationSec; sec += 1) {
    const nowMs = BASE_TS + sec * 1000;
    state = processClockTick(state, nowMs);

    // Order upgrades directly while busy (G04-B core active-idle agency)
    if (state.activeActivity) {
      for (const itemId of ['chair_ergo', 'desk_walnut', 'bed_plush']) {
        if (canOrderEquipment(state, itemId).allowed) {
          const beforeCash = state.economy.cashCents;
          const ordered = orderEquipment(state, itemId, nowMs);
          if (!ordered.error) {
            state = ordered.state;
            upgradesWhileWorking += 1;
            if (
              state.economy.cashCents < PROTECTED_LIVING_EXPENSES_CENTS &&
              beforeCash >= PROTECTED_LIVING_EXPENSES_CENTS
            ) {
              protectedReserveBreached = true;
            }
            break;
          }
        }
      }
    }

    // Start first activity if idle
    if (!state.activeActivity) {
      const nextAct =
        state.needs.energy < 24
          ? 'rest_power_nap'
          : state.needs.hunger < 30
            ? 'eat_home_meal'
            : state.story.completedWorkShifts <= state.story.completedStudySessions
              ? 'work_barista'
              : 'study_fundamentals';
      const started = startActivity(state, nextAct, nowMs);
      if (!started.error) {
        state = started.state;
      }
    }

    // Keep Up Next queue topped up with 1 planned follow-up while busy
    if (state.activeActivity && state.activityQueue.length === 0) {
      const plannedAct =
        state.needs.energy < 35
          ? 'rest_power_nap'
          : state.activeActivity.activityId === 'work_barista'
            ? 'study_fundamentals'
            : 'work_barista';
      const queued = enqueueActivity(state, plannedAct, nowMs);
      if (!queued.error) {
        state = queued.state;
      }
    }
  }

  return {
    ok:
      upgradesWhileWorking >= 1 &&
      state.story.claimedGoalIds.includes('goal_steady_routine') &&
      !protectedReserveBreached &&
      state.economy.cashCents >= PROTECTED_LIVING_EXPENSES_CENTS,
    simulatedMinutes: Number((durationSec / 60).toFixed(1)),
    endingCashCents: state.economy.cashCents,
    upgradesWhileWorking,
    steadyRoutineClaimed: state.story.claimedGoalIds.includes('goal_steady_routine'),
    goalsClaimed: [...state.story.claimedGoalIds],
    protectedReserveBreached,
  };
}

const isCli =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('balance-sim.ts');

if (isCli) {
  const studentPath = runCareerSimulation('student_study_first', 'student', 'study_focus', 1500);
  const baristaPath = runCareerSimulation('barista_work_live', 'barista', 'work_live_focus', 1500);
  const comebackPath = runCareerSimulation(
    'comeback_rest_first_skipped_guidance',
    'comeback',
    'rest_first_skipped_guidance',
    1500,
  );
  const g04BusyLoop = runG04BusyQueueAndGoalsSimulation();
  const postLoss = runPostLossRecoverySimulation();
  const offline6h = runOfflineSixHourSimulation();
  const zeroCash = runZeroCashRecoverySimulation();
  const v1Compat = runV1SaveCompatibilityCheck();

  console.log('=== Poker Life G04 Multi-Path Deterministic Balance Simulation ===');
  for (const m of [studentPath, baristaPath, comebackPath]) {
    console.log(
      [
        `Path: ${m.pathId} (${m.backgroundId}, ${m.simulatedMinutes}m)`,
        `  Cash: ${formatCashCents(m.startingCashCents)} -> ${formatCashCents(m.endingCashCents)} (min ${formatCashCents(m.minCashCents)})`,
        `  Career Lv ${m.careerLevel} | Rep ${m.reputation} | Study Craft Lv ${m.studyCraftLevel} | Night Bookkeeping: ${m.unlockedNightBookkeeping ? 'UNLOCKED' : 'LOCKED'}`,
        `  Discovery Unlocks: ${m.unlockedFeatureCount}/${ALL_FEATURE_IDS.length} | First Upgrade: ${m.firstUpgradeSec !== null ? `${m.firstUpgradeSec}s` : 'none'} | First Match: ${m.firstMatchSec !== null ? `${m.firstMatchSec}s` : 'none'} | Sessions: ${m.sessionsCompleted}`,
        `  Upgrades Owned (${m.upgradedItemsOwned.length}): ${m.upgradedItemsOwned.join(', ')}`,
        `  Goals Claimed (${m.goalsClaimed.length}): ${m.goalsClaimed.join(', ')}`,
        `  Reserve Breached: ${m.protectedReserveBreached} | Softlocked: ${m.softlocked}`,
      ].join('\n'),
    );
  }
  console.log(
    `G04 Active-Idle Queue & Busy Upgrade (${g04BusyLoop.simulatedMinutes}m): ok=${g04BusyLoop.ok}, upgradesWhileWorking=${g04BusyLoop.upgradesWhileWorking}, steadyRoutine=${g04BusyLoop.steadyRoutineClaimed}, endCash=${formatCashCents(g04BusyLoop.endingCashCents)}, goals=${g04BusyLoop.goalsClaimed.join(', ')}`,
  );
  console.log(
    `Post-Cash-Loss Recovery: ok=${postLoss.ok}, rec=${postLoss.recommendedActionId}, endTilt=${postLoss.endingTilt}, endCash=${formatCashCents(postLoss.endingCashCents)}`,
  );
  console.log(
    `6h Bounded Offline Return + Delivery: ok=${offline6h.ok}, installed=${offline6h.deliveryInstalled}, summary=${offline6h.offlineSummaryPresent}, endCash=${formatCashCents(offline6h.endingCashCents)}`,
  );
  console.log(
    `Zero-Cash Recovery ($0 / 6 Energy / 75 Tilt): recovered=${zeroCash.recovered}, endCash=${formatCashCents(zeroCash.endingCashCents)}, endEnergy=${zeroCash.endingEnergy}, endTilt=${zeroCash.endingTilt}`,
  );
  console.log(
    `Legacy G01/G02 v1 Save Migration: ok=${v1Compat.ok}, schema=v${v1Compat.schemaVersion}, unlocked=${v1Compat.migratedDiscoveryUnlocked}, goals=${v1Compat.goalsClaimedAfterTick.join(', ')}`,
  );

  const paths = [studentPath, baristaPath, comebackPath];
  const failed =
    paths.some(
      (p) =>
        p.softlocked ||
        p.protectedReserveBreached ||
        p.firstUpgradeSec === null ||
        p.firstMatchSec === null ||
        p.unlockedFeatureCount < ALL_FEATURE_IDS.length,
    ) ||
    !g04BusyLoop.ok ||
    !postLoss.ok ||
    !offline6h.ok ||
    !zeroCash.recovered ||
    !v1Compat.ok;

  if (failed) {
    console.error('Balance simulation invariant check FAILED.');
    process.exit(1);
  }
  console.log('All 7 G04 multi-path balance, active-idle, discovery & anti-softlock invariants PASSED.');
}
