import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  PROTECTED_LIVING_EXPENSES_CENTS,
} from '../src/content/catalogs/gameCatalog';
import { canOrderEquipment, orderEquipment } from '../src/core/delivery/delivery';
import { formatCashCents, getDiscretionaryCashCents } from '../src/core/economy/ledger';
import {
  allocateAttributePoint,
  canStartActivity,
  createInitialGameState,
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
  strategy: 'study_focus' | 'work_live_focus',
  durationSec = 1500, // 25 minutes
): SimPathMetrics {
  let state = createInitialGameState(backgroundId, BASE_TS, 'Alex');
  state = { ...state, careerStarted: true };

  // Spend initial stat point based on strategy
  const initAlloc = allocateAttributePoint(
    state,
    strategy === 'study_focus' ? 'intelligence' : 'charisma',
  );
  state = initAlloc.state;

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
      : ['chair_ergo', 'bed_plush', 'desk_walnut', 'decor_aquarium', 'decor_trophy_stand'];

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
          if (state.economy.cashCents < PROTECTED_LIVING_EXPENSES_CENTS && beforeCash >= PROTECTED_LIVING_EXPENSES_CENTS) {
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
              ? ['study_fundamentals', 'work_barista']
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
    firstUpgradeSec,
    firstMatchSec,
    upgradedItemsOwned: state.ownedItemIds.filter((id) => (EQUIPMENT_CATALOG[id]?.tier ?? 1) >= 2),
    sessionsCompleted: state.story.completedSessionsCount,
    goalsClaimed: [...state.story.claimedGoalIds],
    protectedReserveBreached,
    softlocked,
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
  // Sequence: free rest -> free walk -> free meal -> free bike courier x3 -> rebuild > $50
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
} {
  // Simulate an older G01 v1 save snapshot with only starter items and initial goals
  const base = createInitialGameState('comeback', BASE_TS, 'Alex');
  const legacyV1: GameState = {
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
  };
  const ticked = processClockTick(legacyV1, BASE_TS + 5000);
  const started = startActivity(ticked, 'study_pot_odds', BASE_TS + 6000);
  return {
    ok: !started.error && ticked.schemaVersion === 1 && ticked.story.claimedGoalIds.includes('goal_first_match'),
    schemaVersion: ticked.schemaVersion,
    goalsClaimedAfterTick: ticked.story.claimedGoalIds,
  };
}

const isCli =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('balance-sim.ts');

if (isCli) {
  const studentPath = runCareerSimulation('student_study_first', 'student', 'study_focus', 1500);
  const baristaPath = runCareerSimulation('barista_work_live', 'barista', 'work_live_focus', 1500);
  const zeroCash = runZeroCashRecoverySimulation();
  const v1Compat = runV1SaveCompatibilityCheck();

  console.log('=== Poker Life G02 Deterministic Balance Simulation (25m simulated) ===');
  for (const m of [studentPath, baristaPath]) {
    console.log(
      [
        `Path: ${m.pathId} (${m.backgroundId})`,
        `  Cash: ${formatCashCents(m.startingCashCents)} -> ${formatCashCents(m.endingCashCents)} (min ${formatCashCents(m.minCashCents)})`,
        `  Career Lv ${m.careerLevel} | Rep ${m.reputation} | Study Craft Lv ${m.studyCraftLevel} | Night Bookkeeping: ${m.unlockedNightBookkeeping ? 'UNLOCKED' : 'LOCKED'}`,
        `  First Upgrade: ${m.firstUpgradeSec !== null ? `${m.firstUpgradeSec}s` : 'none'} | First Match: ${m.firstMatchSec !== null ? `${m.firstMatchSec}s` : 'none'} | Sessions: ${m.sessionsCompleted}`,
        `  Upgrades Owned (${m.upgradedItemsOwned.length}): ${m.upgradedItemsOwned.join(', ')}`,
        `  Goals Claimed (${m.goalsClaimed.length}): ${m.goalsClaimed.join(', ')}`,
        `  Reserve Breached: ${m.protectedReserveBreached} | Softlocked: ${m.softlocked}`,
      ].join('\n'),
    );
  }
  console.log(
    `Zero-Cash Recovery ($0 / 6 Energy / 75 Tilt): recovered=${zeroCash.recovered}, endCash=${formatCashCents(zeroCash.endingCashCents)}, endEnergy=${zeroCash.endingEnergy}, endTilt=${zeroCash.endingTilt}`,
  );
  console.log(
    `G01 v1 Save Compatibility: ok=${v1Compat.ok}, schema=v${v1Compat.schemaVersion}, goals=${v1Compat.goalsClaimedAfterTick.join(', ')}`,
  );

  const failed =
    studentPath.softlocked ||
    baristaPath.softlocked ||
    studentPath.protectedReserveBreached ||
    baristaPath.protectedReserveBreached ||
    !zeroCash.recovered ||
    !v1Compat.ok ||
    studentPath.firstUpgradeSec === null ||
    baristaPath.firstUpgradeSec === null ||
    studentPath.firstMatchSec === null ||
    baristaPath.firstMatchSec === null;

  if (failed) {
    console.error('Balance simulation invariant check FAILED.');
    process.exit(1);
  }
  console.log('All balance & anti-softlock invariants PASSED.');
}
