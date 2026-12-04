import { describe, expect, it } from 'vitest';
import { isValidGameState, migrateGameState } from '../../src/adapters/storage/saveStorage';
import { useGameStore } from '../../src/application/store/gameStore';
import {
  ACTIVITIES_CATALOG,
  CHAPTER_1_GOALS,
  EQUIPMENT_CATALOG,
  FIELD_NOTES_GUIDE,
  MAX_ACTIVITY_QUEUE_LENGTH,
  MAX_OFFLINE_ELAPSED_MS,
  VENUES_CATALOG,
} from '../../src/content/catalogs/gameCatalog';
import {
  EVENT_PROTOTYPE_VERSION,
  simulateEventCompetition,
} from '../../src/core/competition/eventCompetitionPrototype';
import { canOrderEquipment, orderEquipment } from '../../src/core/delivery/delivery';
import { isFeatureUnlocked, syncDiscoveryState } from '../../src/core/discovery/discovery';
import { selectBusyManagementRecommendation } from '../../src/core/discovery/recommendation';
import {
  cancelActiveActivity,
  createInitialGameState,
  dismissStoppedQueueNotice,
  enqueueActivity,
  getActiveActivityProgressMetrics,
  getChapterGoalProgress,
  getCompletedActivityReceipt,
  isGoalAchieved,
  processClockTick,
  removeQueuedActivity,
  replaceQueuedActivity,
  startActivity,
  startCompetitionSession,
} from '../../src/core/engine';
import {
  computeActivityYieldPreview,
  getActivityLocationLabel,
  getNextImprovementPreview,
  isActivityOffHome,
} from '../../src/core/progression/effects';
import { SAVE_SCHEMA_VERSION, type GameState } from '../../src/core/types';

const BASE_TS = 1_766_000_000_000;

describe('G04-A Agency, Queue Control, Camera Independence & Completion Reconciliation', () => {
  it('marks off-home activities accurately and keeps camera toggle strictly view-only without mutating sim state', () => {
    expect(isActivityOffHome('work_barista')).toBe(true);
    expect(isActivityOffHome('work_courier')).toBe(true);
    expect(isActivityOffHome('work_night_ledger')).toBe(true);
    expect(isActivityOffHome('rest_twilight_walk')).toBe(true);
    expect(isActivityOffHome('eat_cafe_lunch')).toBe(true);
    expect(isActivityOffHome('eat_balanced_bento')).toBe(true);

    expect(isActivityOffHome('study_fundamentals')).toBe(false);
    expect(isActivityOffHome('rest_power_nap')).toBe(false);
    expect(isActivityOffHome('eat_home_meal')).toBe(false);

    expect(getActivityLocationLabel('work_barista')).toBe('Corner Cafe');
    expect(getActivityLocationLabel('study_fundamentals')).toBe('Study Desk');

    // Camera toggle in store must never alter GameState, clock, or Cash ledger
    useGameStore.getState().setRoomCameraMode('room');
    const stateBefore = useGameStore.getState().state;
    const cashBefore = stateBefore.economy.cashCents;
    const ledgerLenBefore = stateBefore.economy.ledger.length;
    const processedBefore = stateBefore.lastProcessedAtMs;

    useGameStore.getState().setRoomCameraMode('follow');
    expect(useGameStore.getState().roomCameraMode).toBe('follow');
    useGameStore.getState().setRoomCameraMode('room');
    expect(useGameStore.getState().roomCameraMode).toBe('room');

    const stateAfter = useGameStore.getState().state;
    expect(stateAfter).toBe(stateBefore);
    expect(stateAfter.economy.cashCents).toBe(cashBefore);
    expect(stateAfter.economy.ledger.length).toBe(ledgerLenBefore);
    expect(stateAfter.lastProcessedAtMs).toBe(processedBefore);
  });

  it('unlocks planning queue on first active shift and guarantees >= 3 distinct busy management options across busy states', () => {
    const base = createInitialGameState('barista', BASE_TS, 'Alex');

    const busyActivityIds = [
      'work_barista',
      'study_fundamentals',
      'rest_power_nap',
      'eat_home_meal',
    ];

    for (const actId of busyActivityIds) {
      const started = startActivity(base, actId, BASE_TS);
      expect(started.error).toBeUndefined();
      expect(isFeatureUnlocked(started.state, 'activity_queue')).toBe(true);

      const busy = selectBusyManagementRecommendation(started.state, BASE_TS + 2000);
      expect(busy.allOptions.length).toBeGreaterThanOrEqual(3);
      expect(busy.primary.ctaLabel.length).toBeGreaterThan(0);

      const ids = busy.allOptions.map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
    }

    // Active competition busy state offers Watch + read-only room/goals/guide options
    const comp = startCompetitionSession(base, 'practice_hu', 0, BASE_TS, 'g04_busy_comp');
    expect(comp.error).toBeUndefined();
    const busyComp = selectBusyManagementRecommendation(comp.state, BASE_TS + 1000);
    expect(busyComp.allOptions.length).toBeGreaterThanOrEqual(3);
    expect(busyComp.primary.command.type).toBe('watch_competition');

    // Safety-locked states never expose mutating queue/stat options
    const locked = selectBusyManagementRecommendation(
      startActivity(base, 'work_barista', BASE_TS).state,
      BASE_TS + 2000,
      { futureSchemaLocked: true },
    );
    expect(locked.allOptions.some((o) => o.command.type === 'open_plan')).toBe(false);
    expect(locked.allOptions.some((o) => o.command.type === 'open_character')).toBe(false);

    const conflict = selectBusyManagementRecommendation(
      startActivity(base, 'work_barista', BASE_TS).state,
      BASE_TS + 2000,
      { multiTabConflict: true },
    );
    expect(conflict.allOptions.some((o) => o.command.type === 'open_plan')).toBe(false);
  });

  it('never pushes cash gambling in busy management right after a cash loss', () => {
    const base = createInitialGameState('barista', BASE_TS, 'Alex');
    const postLoss: GameState = {
      ...base,
      story: {
        ...base.story,
        completedWorkShifts: 3,
        completedStudySessions: 2,
        completedSessionsCount: 2,
      },
      needs: { ...base.needs, energy: 65, hunger: 65, tilt: 30 },
      matchHistory: [
        {
          engineVersion: '1.0',
          seed: 'g04_loss',
          venueId: 'online_micro_hu',
          format: 'hu',
          environment: 'online',
          accountingType: 'cash',
          handsPlayed: 8,
          startingHeroChips: 100,
          endingHeroChips: 30,
          netChips: -70,
          chipValueCents: 25,
          rakeTotalChips: 3,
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
    const started = startActivity(postLoss, 'work_barista', BASE_TS);
    const busy = selectBusyManagementRecommendation(started.state, BASE_TS + 2000);
    // Busy options must remain calm planning/upgrade/goals/notes — never pushing a cash table
    expect(busy.allOptions.length).toBeGreaterThanOrEqual(3);
    expect(busy.primary.command.type).toBe('open_plan');
    if (busy.primary.command.type === 'open_plan') {
      expect(busy.primary.command.suggestedActivityId).toBe('study_fundamentals');
    }
    expect(busy.allOptions.every((o) => o.command.type !== 'watch_competition')).toBe(true);
  });

  it('supports queue add, remove, explicit full-queue replacement, revalidation stop notice, and reload persistence', () => {
    let state = createInitialGameState('barista', BASE_TS, 'Alex');
    state = startActivity(state, 'work_barista', BASE_TS).state;

    // Fill queue to MAX_ACTIVITY_QUEUE_LENGTH (3)
    const toQueue = ['rest_power_nap', 'eat_home_meal', 'study_fundamentals'];
    for (let i = 0; i < MAX_ACTIVITY_QUEUE_LENGTH; i += 1) {
      const res = enqueueActivity(state, toQueue[i]!, BASE_TS + (i + 1) * 1000);
      expect(res.error).toBeUndefined();
      state = res.state;
    }
    expect(state.activityQueue.length).toBe(MAX_ACTIVITY_QUEUE_LENGTH);

    // Adding beyond cap fails truthfully
    const overflow = enqueueActivity(state, 'work_courier', BASE_TS + 5000);
    expect(overflow.error).toContain('Queue is full');

    // Explicit replacement of slot 1 succeeds
    const slot1Id = state.activityQueue[1]!.queueId;
    const replaced = replaceQueuedActivity(state, slot1Id, 'work_courier', BASE_TS + 6000);
    expect(replaced.error).toBeUndefined();
    expect(replaced.state.activityQueue[1]?.activityId).toBe('work_courier');

    // Removing slot 0 shrinks queue cleanly
    const slot0Id = replaced.state.activityQueue[0]!.queueId;
    const removed = removeQueuedActivity(replaced.state, slot0Id);
    expect(removed.activityQueue.length).toBe(MAX_ACTIVITY_QUEUE_LENGTH - 1);
    expect(removed.activityQueue[0]?.activityId).toBe('work_courier');

    // Force energy too low so queued shift fails revalidation when active shift ends
    const drained: GameState = {
      ...state,
      needs: { ...state.needs, energy: 2 },
      activityQueue: [
        {
          queueId: 'q_blocked_shift',
          activityId: 'work_courier',
          addedAtMs: BASE_TS + 500,
        },
      ],
    };
    const afterFinish = processClockTick(drained, BASE_TS + 30_000);
    expect(afterFinish.activeActivity).toBeNull();
    expect(afterFinish.activityQueue.length).toBe(0);
    expect(afterFinish.stoppedQueueNotice).not.toBeNull();
    expect(afterFinish.stoppedQueueNotice?.activityId).toBe('work_courier');
    expect(afterFinish.stoppedQueueNotice?.reason.toLowerCase()).toContain('energy');

    // Survives save validation/reload and can be dismissed
    expect(isValidGameState(afterFinish)).toBe(true);
    const reloaded = migrateGameState(JSON.parse(JSON.stringify(afterFinish)));
    expect(reloaded?.stoppedQueueNotice?.activityId).toBe('work_courier');
    const dismissed = dismissStoppedQueueNotice(reloaded!);
    expect(dismissed.stoppedQueueNotice).toBeNull();
  });

  it('reconciles completion receipts accurately even when a queued activity auto-starts in the same tick', () => {
    let state = createInitialGameState('barista', BASE_TS, 'Alex');
    state = startActivity(state, 'work_barista', BASE_TS).state;
    state = enqueueActivity(state, 'rest_power_nap', BASE_TS + 1000).state;

    const prev = state;
    const completeTs = BASE_TS + 26_000;
    const next = processClockTick(prev, completeTs);

    // Queued nap auto-started cleanly
    expect(next.activeActivity?.activityId).toBe('rest_power_nap');
    expect(next.activityQueue.length).toBe(0);

    // Reconciled receipt still reports exact ledger cash & XP for the finished work shift
    const receipt = getCompletedActivityReceipt(prev, next, completeTs, false);
    expect(receipt).not.toBeNull();
    expect(receipt?.activityId).toBe('work_barista');
    expect(receipt?.cashEarnedCents).toBeGreaterThan(0);
    expect(receipt?.cashEarnedCents).toBe(next.economy.cashCents - prev.economy.cashCents);
    expect(receipt?.nextStartedActivityId).toBe('rest_power_nap');
    expect(receipt?.nextStartedActivityName).toBe(ACTIVITIES_CATALOG.rest_power_nap.name);
  });

  it('computes accurate active progress metrics and handles clock rollback + bounded 8h offline cap with stopped queue notice', () => {
    let state = createInitialGameState('barista', BASE_TS, 'Alex');
    state = startActivity(state, 'work_barista', BASE_TS).state;

    const metricsMid = getActiveActivityProgressMetrics(state, BASE_TS + 12_500);
    expect(metricsMid).not.toBeNull();
    expect(metricsMid!.progressPct).toBe(50);
    expect(metricsMid!.expectedTotalCashCents).toBeGreaterThan(0);
    expect(metricsMid!.creditedCashCents).toBe(0); // no units awarded yet before ticking mid-shift

    // Clock rollback must never move lastProcessedAtMs backward or credit phantom cash
    const rolledBack = processClockTick(state, BASE_TS - 10_000);
    expect(rolledBack.lastProcessedAtMs).toBe(state.lastProcessedAtMs);
    expect(rolledBack.economy.cashCents).toBe(state.economy.cashCents);

    // Partial cancel credits proportional units cleanly
    const cancelled = cancelActiveActivity(state, BASE_TS + 12_500);
    expect(cancelled.activeActivity).toBeNull();
    expect(cancelled.economy.cashCents).toBeGreaterThan(state.economy.cashCents);
    expect(cancelled.economy.cashCents).toBeLessThan(
      state.economy.cashCents + metricsMid!.expectedTotalCashCents,
    );

    // Offline return > 8h caps elapsed to 8h and records unpayable queued meal in stoppedQueueNotices
    let offlineStart = createInitialGameState('student', BASE_TS, 'Alex');
    offlineStart = {
      ...offlineStart,
      economy: { ...offlineStart.economy, cashCents: 0, committedCents: 0 },
    };
    offlineStart = startActivity(offlineStart, 'rest_power_nap', BASE_TS).state;
    offlineStart = enqueueActivity(offlineStart, 'eat_balanced_bento', BASE_TS + 1000).state;

    const twelveHoursLater = BASE_TS + 12 * 60 * 60 * 1000;
    const resumed = processClockTick(offlineStart, twelveHoursLater, {
      recordOfflineSummaryIfSignificant: true,
    });
    expect(resumed.offlineSummary).not.toBeNull();
    expect(resumed.offlineSummary!.clampedElapsedMs).toBe(MAX_OFFLINE_ELAPSED_MS);
    expect(resumed.offlineSummary!.stoppedQueueNotices?.length).toBe(1);
    expect(resumed.offlineSummary!.stoppedQueueNotices?.[0]?.activityId).toBe('eat_balanced_bento');
  });
});

describe('G04-B Upgrades While Working, Chapter 1 Goals & Legacy Save Compatibility', () => {
  it('allows ordering and receiving an upgrade while working without mutating the current snapshotted shift yield', () => {
    let state = createInitialGameState('barista', BASE_TS, 'Alex');
    state = {
      ...state,
      economy: { ...state.economy, cashCents: 18_000, committedCents: 0 },
    };

    // Next Improvement preview is available at minute 0
    const preview = getNextImprovementPreview(state);
    expect(preview).not.toBeNull();
    expect(preview!.item.id).toBe('chair_ergo');
    expect(preview!.canOrderNow).toBe(true);
    expect(preview!.effectLines.length).toBeGreaterThan(0);

    // Start shift first -> snapshots current modifiers
    const started = startActivity(state, 'work_barista', BASE_TS);
    expect(started.error).toBeUndefined();
    const expectedSnapshotWage = computeActivityYieldPreview(
      'work_barista',
      started.state.activeActivity!.snapshot,
    ).wageCents;

    // Order chair while working
    const ordered = orderEquipment(started.state, 'chair_ergo', BASE_TS + 2000);
    expect(ordered.error).toBeUndefined();
    // Duplicate order is rejected
    expect(canOrderEquipment(ordered.state, 'chair_ergo').allowed).toBe(false);

    // Delivery arrives at +20s while 25s shift is still running
    const afterDelivery = processClockTick(ordered.state, BASE_TS + 20_000);
    expect(afterDelivery.ownedItemIds).toContain('chair_ergo');
    expect(afterDelivery.installedEquipment.chair).toBe('chair_ergo');
    // Active shift snapshot remains unchanged
    expect(afterDelivery.activeActivity?.snapshot).toEqual(started.state.activeActivity?.snapshot);

    // Complete shift -> total wage credited for this instance equals snapshotted wage
    const afterShift = processClockTick(afterDelivery, BASE_TS + 26_000);
    const totalCreditedForShift = afterShift.economy.ledger
      .filter(
        (e) =>
          e.kind === 'work_wage' && e.referenceId === started.state.activeActivity!.instanceId,
      )
      .reduce((sum, e) => sum + e.deltaCents, 0);
    expect(totalCreditedForShift).toBe(expectedSnapshotWage);

    // Tier 3 preview honestly discloses shared silhouette note
    const tier3Preview = getNextImprovementPreview({
      ...afterShift,
      ownedItemIds: [
        ...afterShift.ownedItemIds,
        'desk_walnut',
        'bed_plush',
        'pc_dual_rig',
        'decor_aquarium',
        'decor_trophy_stand',
      ],
    });
    expect(tier3Preview).not.toBeNull();
    expect(tier3Preview!.item.tier).toBe(3);
    expect(tier3Preview!.sharedVisualNote).toBeTruthy();
  });

  it('tracks Chapter 1 goals including work/study alternative path retroactively and claims each exactly once', () => {
    const state = createInitialGameState('student', BASE_TS, 'Alex');
    expect(CHAPTER_1_GOALS.some((g) => g.id === 'goal_steady_routine')).toBe(true);
    expect(FIELD_NOTES_GUIDE.length).toBeGreaterThanOrEqual(4);

    // Partial progress (1 shift + 1 study) without touching poker
    const partialState: GameState = {
      ...state,
      story: {
        ...state.story,
        completedWorkShifts: 1,
        completedStudySessions: 1,
      },
    };
    const partialProgress = getChapterGoalProgress(partialState, 'goal_steady_routine');
    expect(partialProgress.current).toBe(2);
    expect(partialProgress.target).toBe(3);
    expect(isGoalAchieved(partialState, 'goal_steady_routine')).toBe(false);

    const readyState: GameState = {
      ...partialState,
      story: {
        ...partialState.story,
        completedWorkShifts: 2,
      },
    };
    expect(isGoalAchieved(readyState, 'goal_steady_routine')).toBe(true);

    // Claims once on tick
    const claimedOnce = processClockTick(readyState, BASE_TS + 1000);
    expect(claimedOnce.story.claimedGoalIds).toContain('goal_steady_routine');
    const xpAfterFirst = claimedOnce.careerXp;
    const repAfterFirst = claimedOnce.reputation;

    // Never double-claims
    const claimedTwice = processClockTick(claimedOnce, BASE_TS + 2000);
    expect(
      claimedTwice.story.claimedGoalIds.filter((id) => id === 'goal_steady_routine').length,
    ).toBe(1);
    expect(claimedTwice.careerXp).toBe(xpAfterFirst);
    expect(claimedTwice.reputation).toBe(repAfterFirst);

    // Legacy v1 save without stoppedQueueNotice migrates cleanly and awards steady routine retroactively
    const legacyRaw = {
      ...readyState,
      schemaVersion: SAVE_SCHEMA_VERSION,
      story: {
        ...readyState.story,
        claimedGoalIds: ['goal_first_work', 'goal_first_study'],
      },
    } as Record<string, unknown>;
    delete legacyRaw.stoppedQueueNotice;
    const migrated = migrateGameState(legacyRaw);
    expect(migrated).not.toBeNull();
    const ticked = processClockTick(migrated!, BASE_TS + 5000);
    expect(ticked.story.claimedGoalIds).toContain('goal_steady_routine');
    expect(ticked.schemaVersion).toBe(1);
  });
});

describe('G04-C Isolated SIM-05 Event Competition Prototype', () => {
  it('is strictly deterministic, keeps stacks non-negative, never touches production Cash, and preserves honest variance', () => {
    const base = createInitialGameState('barista', BASE_TS, 'Alex');
    const cashBefore = base.economy.cashCents;
    const venue = VENUES_CATALOG.live_smalltown_hu!;

    const baseInput = {
      seed: 'g04_sim05_seed_42',
      venueId: venue.id,
      heroName: base.heroName,
      heroStartingChips: 60,
      heroAttributes: base.attributes,
      heroSkills: base.skills,
      heroNeeds: base.needs,
      heroBuild: base.build,
    };

    const runA = simulateEventCompetition(baseInput);
    const runB = simulateEventCompetition(baseInput);
    expect(runA.prototypeVersion).toBe(EVENT_PROTOTYPE_VERSION);
    expect(runA.isIsolatedPrototype).toBe(true);
    expect(runA.accountingPolicy).toBe('isolated_virtual_only');
    expect(runA).toEqual(runB);
    expect(runA.beats.length).toBeGreaterThanOrEqual(4);
    expect(runA.endingHeroChips).toBeGreaterThanOrEqual(0);
    expect(runA.endingHeroChips - runA.startingHeroChips).toBe(runA.netChips);
    // Zero production Cash/save contact
    expect(base.economy.cashCents).toBe(cashBefore);

    // 100-seed trained vs strained distribution: clear skill/condition signal, yet honest variance remains
    let trainedWins = 0;
    let strainedWins = 0;
    for (let s = 1; s <= 100; s += 1) {
      const trained = simulateEventCompetition({
        ...baseInput,
        seed: `g04_trained_${s}`,
        heroAttributes: {
          intelligence: 4,
          perception: 4,
          composure: 4,
          charisma: 4,
          stamina: 4,
        },
        heroSkills: {
          study_craft: { level: 4, xp: 0 },
          table_reads: { level: 4, xp: 0 },
          bankroll_discipline: { level: 4, xp: 0 },
          pressure_play: { level: 4, xp: 0 },
          live_presence: { level: 4, xp: 0 },
          endurance: { level: 4, xp: 0 },
        },
      });
      if (trained.netChips > 0) trainedWins += 1;
      expect(trained.endingHeroChips).toBeGreaterThanOrEqual(0);

      const strained = simulateEventCompetition({
        ...baseInput,
        seed: `g04_strained_${s}`,
        heroNeeds: { energy: 18, hunger: 35, mood: 30, focus: 22, tilt: 72 },
      });
      if (strained.netChips > 0) strainedWins += 1;
      expect(strained.endingHeroChips).toBeGreaterThanOrEqual(0);
    }

    expect(trainedWins).toBeGreaterThan(strainedWins + 30);
    expect(trainedWins).toBeLessThan(100); // honest variance remains
    expect(strainedWins).toBeGreaterThan(0); // lucky upsets remain possible
  });

  it('maintains valid catalog items for all equipment upgrades referenced by Next Improvement', () => {
    const state = createInitialGameState('student', BASE_TS, 'Alex');
    const preview = getNextImprovementPreview(state);
    expect(preview).not.toBeNull();
    expect(EQUIPMENT_CATALOG[preview!.item.id]).toBeDefined();
    expect(syncDiscoveryState(state).unlockedIds.length).toBeGreaterThan(0);
  });
});
