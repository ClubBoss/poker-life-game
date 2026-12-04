import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  PROTECTED_LIVING_EXPENSES_CENTS,
  VENUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { canOrderEquipment } from '../delivery/delivery';
import {
  canStartCashSessionBudget,
  formatCashCents,
  getDiscretionaryCashCents,
} from '../economy/ledger';
import { canStartActivity, getActiveChapterGoal } from '../engine';
import { computeActivityYieldPreview, createActivitySnapshot } from '../progression/effects';
import type { GameState } from '../types';
import { syncDiscoveryState } from './discovery';

export type PrimaryRecommendationKind =
  | 'blocked_safety'
  | 'active_activity'
  | 'active_competition'
  | 'urgent_recovery'
  | 'milestone_action'
  | 'contextual_next'
  | 'fallback';

export type RecommendationCommand =
  | { type: 'start_activity'; activityId: string }
  | { type: 'open_shop'; focusItemId?: string }
  | { type: 'open_career'; subTab: 'practice' | 'online' | 'live'; venueId?: string }
  | { type: 'open_character'; subTab?: 'attributes' | 'tactics' }
  | { type: 'watch_competition' }
  | { type: 'none' };

export interface PrimaryRecommendation {
  kind: PrimaryRecommendationKind;
  id: string;
  contextLabel: string;
  title: string;
  ctaLabel: string;
  metaLine: string;
  reason?: string;
  command: RecommendationCommand;
}

export interface RecommendationOptions {
  futureSchemaLocked?: boolean;
  multiTabConflict?: boolean;
}

function hasOwnedUpgrade(state: GameState): boolean {
  return state.ownedItemIds.some((id) => (EQUIPMENT_CATALOG[id]?.tier ?? 1) >= 2);
}

function hasCashSession(state: GameState): boolean {
  return (
    state.matchHistory.some((m) => m.accountingType === 'cash') ||
    state.pendingCompetition?.accountingType === 'cash'
  );
}

export function getCheapestAffordableUpgrade(state: GameState): string | null {
  const candidates = Object.values(EQUIPMENT_CATALOG)
    .filter((item) => item.priceCents > 0)
    .sort((a, b) => a.tier - b.tier || a.priceCents - b.priceCents);
  for (const item of candidates) {
    if (canOrderEquipment(state, item.id).allowed) {
      return item.id;
    }
  }
  return null;
}

function makeActivityRec(
  state: GameState,
  kind: PrimaryRecommendationKind,
  id: string,
  contextLabel: string,
  activityId: string,
  reason?: string,
): PrimaryRecommendation {
  const def = ACTIVITIES_CATALOG[activityId]!;
  const snap = createActivitySnapshot(state);
  const preview = computeActivityYieldPreview(activityId, snap);
  const parts: string[] = [`${def.durationSec}s`];
  if (preview.wageCents > 0) parts.push(`+${formatCashCents(preview.wageCents)}`);
  else if (def.costCents > 0) parts.push(`-${formatCashCents(def.costCents)}`);
  else if (def.category === 'rest' || def.category === 'eat') parts.push('Free');

  if (preview.skillXp > 0) parts.push(`+${preview.skillXp} XP`);
  else if (preview.energyDelta > 0) parts.push(`+${preview.energyDelta} Energy`);
  else if ((def.needsDeltaTotal.hunger ?? 0) > 0) parts.push(`+${def.needsDeltaTotal.hunger} Fullness`);
  else if (preview.tiltDelta < 0) parts.push(`${preview.tiltDelta} Tilt`);

  return {
    kind,
    id,
    contextLabel,
    title: def.name,
    ctaLabel: def.name,
    metaLine: parts.join(' · '),
    reason,
    command: { type: 'start_activity', activityId },
  };
}

/**
 * Pure single primary recommendation selector.
 * Strict priority:
 *  1. Blocking storage/conflict safety state
 *  2. Active competition or active activity
 *  3. Urgent recovery (Energy < 22, Fullness < 25, Tilt >= 45)
 *  4. Next valid milestone / parallel action during delivery
 *  5. Contextual next step (never pushes gambling after a cash loss or when strained)
 *  6. Guaranteed executable fallback
 */
export function selectPrimaryRecommendation(
  state: GameState,
  nowMs: number,
  options?: RecommendationOptions,
): PrimaryRecommendation {
  // 1. Safety / conflict blocking states
  if (options?.futureSchemaLocked) {
    return {
      kind: 'blocked_safety',
      id: 'safety_future_schema',
      contextLabel: 'Save protected',
      title: 'Newer career save detected',
      ctaLabel: 'Saving paused',
      metaLine: 'Update app to continue writing',
      command: { type: 'none' },
    };
  }
  if (options?.multiTabConflict) {
    return {
      kind: 'blocked_safety',
      id: 'safety_multi_tab',
      contextLabel: 'Another tab is active',
      title: 'Resolve tab conflict first',
      ctaLabel: 'Use banner above to sync',
      metaLine: 'Saving paused to prevent overwrites',
      command: { type: 'none' },
    };
  }

  // 2. Running competition or activity
  const pendingComp =
    state.pendingCompetition && !state.pendingCompetition.settled ? state.pendingCompetition : null;
  if (pendingComp) {
    const venue = VENUES_CATALOG[pendingComp.venueId];
    const remSec = Math.max(0, Math.ceil((pendingComp.expectedEndAtMs - nowMs) / 1000));
    return {
      kind: 'active_competition',
      id: 'active_comp',
      contextLabel: pendingComp.result.environment === 'live' ? 'At Live Club' : 'Online Table',
      title: venue?.name ?? 'Poker Session',
      ctaLabel: 'Watch Table',
      metaLine: `Settles in ${remSec}s`,
      command: { type: 'watch_competition' },
    };
  }

  if (state.activeActivity) {
    const def = ACTIVITIES_CATALOG[state.activeActivity.activityId];
    const remSec = Math.max(0, Math.ceil((state.activeActivity.expectedEndAtMs - nowMs) / 1000));
    return {
      kind: 'active_activity',
      id: 'active_act',
      contextLabel: def?.category === 'work' ? 'Out on shift' : 'In progress',
      title: def?.name ?? 'Activity',
      ctaLabel: 'In Progress',
      metaLine: `${remSec}s left · Unit ${state.activeActivity.awardedUnits}/${state.activeActivity.totalUnits}`,
      command: { type: 'none' },
    };
  }

  // 3. Urgent recovery or resource need
  if (state.needs.energy < 22) {
    return makeActivityRec(
      state,
      'urgent_recovery',
      'recover_energy',
      'Low energy — recover first',
      'rest_power_nap',
      'Resting restores Energy so shifts and tables stay sharp.',
    );
  }
  if (state.needs.hunger < 25) {
    const mealId =
      getDiscretionaryCashCents(state.economy) >= 1000 &&
      canStartActivity(state, 'eat_cafe_lunch').allowed
        ? 'eat_cafe_lunch'
        : 'eat_home_meal';
    return makeActivityRec(
      state,
      'urgent_recovery',
      'recover_hunger',
      'Getting hungry — grab a meal',
      mealId,
      'Pantry Noodles are always free; cafe meals restore extra Focus.',
    );
  }
  if (state.needs.tilt >= 45) {
    return makeActivityRec(
      state,
      'urgent_recovery',
      'recover_tilt',
      'High tilt — reset your head',
      'rest_twilight_walk',
      'A free walk clears Tilt fast so you do not leak chips.',
    );
  }

  const discovery = syncDiscoveryState(state);
  const hasPendingDelivery = state.deliveries.some(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );
  const activeGoal = getActiveChapterGoal(state);

  // 4. First-career natural milestone progression (never blocks alternate routes)
  if (state.story.completedWorkShifts === 0) {
    const workId =
      state.backgroundId === 'barista' && canStartActivity(state, 'work_barista').allowed
        ? 'work_barista'
        : 'work_courier';
    if (canStartActivity(state, workId).allowed) {
      return makeActivityRec(
        state,
        'milestone_action',
        'milestone_first_work',
        'First shift',
        workId,
      );
    }
  }

  if (state.story.completedStudySessions === 0 && canStartActivity(state, 'study_fundamentals').allowed) {
    return makeActivityRec(
      state,
      'milestone_action',
      'milestone_first_study',
      'Desk study',
      'study_fundamentals',
    );
  }

  // If a delivery is already on the way, recommend a useful parallel activity (never a duplicate order)
  if (hasPendingDelivery) {
    const parallelId =
      state.skills.study_craft.level < 2 && canStartActivity(state, 'study_fundamentals').allowed
        ? 'study_fundamentals'
        : canStartActivity(state, 'work_courier').allowed
          ? 'work_courier'
          : 'rest_power_nap';
    return makeActivityRec(
      state,
      'contextual_next',
      'parallel_while_delivery',
      'Delivery on the way',
      parallelId,
    );
  }

  // Recommend an affordable first room upgrade once work + study started
  if (!hasOwnedUpgrade(state) && discovery.unlockedIds.includes('room_shop')) {
    const affordableItemId = getCheapestAffordableUpgrade(state);
    if (affordableItemId) {
      const item = EQUIPMENT_CATALOG[affordableItemId]!;
      return {
        kind: 'milestone_action',
        id: 'milestone_first_upgrade',
        contextLabel: 'Room upgrade',
        title: item.name,
        ctaLabel: `Upgrade Room (${formatCashCents(item.priceCents)})`,
        metaLine: `${item.deliveryDurationSec}s · Auto-installs`,
        command: { type: 'open_shop', focusItemId: item.id },
      };
    }
    if (canStartActivity(state, 'work_barista').allowed) {
      return makeActivityRec(
        state,
        'milestone_action',
        'earn_for_upgrade',
        'Save for room gear',
        'work_barista',
        'Keep $50 protected for food and rent while saving for a studio chair.',
      );
    }
  }

  // Recommend Free Practice before any Cash stakes
  if (state.story.completedSessionsCount === 0 && discovery.unlockedIds.includes('poker_practice')) {
    return {
      kind: 'milestone_action',
      id: 'milestone_first_practice',
      contextLabel: 'Free sparring',
      title: 'Kitchen Table Sparring (HU)',
      ctaLabel: 'Free Practice vs Sal',
      metaLine: '8s · $0 risk',
      command: { type: 'open_career', subTab: 'practice', venueId: 'practice_hu' },
    };
  }

  // Prompt first stat point spend once Character growth is discovered and unseen
  if (
    state.unspentAttributePoints > 0 &&
    discovery.unlockedIds.includes('character_stats') &&
    !discovery.seenIds.includes('character_stats')
  ) {
    return {
      kind: 'milestone_action',
      id: 'milestone_spend_stat',
      contextLabel: 'Character growth ready',
      title: 'Spend your stat point',
      ctaLabel: `Grow Character (+${state.unspentAttributePoints} pt)`,
      metaLine: 'Permanent bonus · Exact preview',
      command: { type: 'open_character', subTab: 'attributes' },
    };
  }

  // If last completed session was a cash loss and cash is tight or tilt elevated, recommend calm recovery/work
  const lastMatch = state.matchHistory[0];
  const justLostCash =
    lastMatch &&
    lastMatch.accountingType === 'cash' &&
    lastMatch.netChips < 0 &&
    (state.needs.tilt >= 22 || getDiscretionaryCashCents(state.economy) < 2500);
  if (justLostCash) {
    if (state.needs.tilt >= 22) {
      return makeActivityRec(
        state,
        'contextual_next',
        'post_loss_reset',
        'Tough session — cool off first',
        'rest_twilight_walk',
        'Never chase a losing session. Clear Tilt or earn steady shift pay.',
      );
    }
    if (canStartActivity(state, 'work_barista').allowed) {
      return makeActivityRec(
        state,
        'contextual_next',
        'post_loss_work',
        'Rebuild your cushion steadily',
        'work_barista',
      );
    }
  }

  // Study Craft Lv 2 milestone
  if (
    activeGoal?.id === 'goal_study_craft_2' &&
    canStartActivity(state, 'study_fundamentals').allowed
  ) {
    return makeActivityRec(
      state,
      'milestone_action',
      'milestone_study_craft_2',
      'Chapter 1 · Reach Study Craft Lv 2',
      'study_fundamentals',
    );
  }

  // First Cash Session (only if comfortably eligible above $50 living reserve & rested)
  if (!hasCashSession(state) && discovery.unlockedIds.includes('poker_cash')) {
    const venue = VENUES_CATALOG.online_micro_hu!;
    const cashCheck = canStartCashSessionBudget(
      state.economy,
      venue.minBudgetCents,
      venue.minBudgetCents,
      venue.maxBudgetCents,
    );
    if (cashCheck.allowed && state.needs.energy >= 25 && state.needs.tilt < 35) {
      return {
        kind: 'milestone_action',
        id: 'milestone_first_cash',
        contextLabel: 'Ready for Smalltown stakes',
        title: venue.name,
        ctaLabel: `Play Cash Table (${formatCashCents(venue.minBudgetCents)}+)`,
        metaLine: `${venue.sessionDurationSec}s · ${formatCashCents(PROTECTED_LIVING_EXPENSES_CENTS)} reserve kept safe`,
        command: { type: 'open_career', subTab: 'online', venueId: venue.id },
      };
    }
  }

  // 5. Contextual next step for mature careers
  const nextUpgradeId = getCheapestAffordableUpgrade(state);
  if (
    nextUpgradeId &&
    getDiscretionaryCashCents(state.economy) >= (EQUIPMENT_CATALOG[nextUpgradeId]?.priceCents ?? 0) + 2000
  ) {
    const item = EQUIPMENT_CATALOG[nextUpgradeId]!;
    return {
      kind: 'contextual_next',
      id: `contextual_upgrade_${item.id}`,
      contextLabel: 'Room upgrade affordable',
      title: item.name,
      ctaLabel: `Browse ${item.name}`,
      metaLine: `${formatCashCents(item.priceCents)} · ${item.deliveryDurationSec}s delivery`,
      command: { type: 'open_shop', focusItemId: item.id },
    };
  }

  if (canStartActivity(state, 'work_night_ledger').allowed) {
    return makeActivityRec(
      state,
      'contextual_next',
      'contextual_night_ledger',
      'High-pay shift available',
      'work_night_ledger',
    );
  }

  if (canStartActivity(state, 'work_barista').allowed) {
    return makeActivityRec(
      state,
      'contextual_next',
      'contextual_barista',
      'Grow your bankroll safely',
      'work_barista',
    );
  }

  // 6. Guaranteed safe fallback (always legal even at $0 Cash and 0 Energy)
  return makeActivityRec(
    state,
    'fallback',
    'fallback_rest',
    'Recharge in your room',
    'rest_power_nap',
  );
}

export type BusyManagementCommand =
  | { type: 'open_plan'; suggestedActivityId?: string }
  | { type: 'open_upgrade'; focusItemId?: string }
  | { type: 'open_goals' }
  | { type: 'open_field_notes' }
  | { type: 'open_character'; subTab: 'attributes' | 'tactics' }
  | { type: 'review_last_match' }
  | { type: 'watch_competition' };

export interface BusyManagementOption {
  id: string;
  shortLabel: string;
  title: string;
  ctaLabel: string;
  metaLine: string;
  badge?: string;
  command: BusyManagementCommand;
}

export interface BusyManagementSelection {
  primary: BusyManagementOption;
  alternatives: BusyManagementOption[];
  allOptions: BusyManagementOption[];
}

function pickBestQueuedFollowup(state: GameState): string {
  // Never recommend cash play here; suggest safe recovery, study, or steady work
  const activeDef = state.activeActivity
    ? ACTIVITIES_CATALOG[state.activeActivity.activityId]
    : null;
  const projectedEnergy =
    state.needs.energy + (activeDef?.needsDeltaTotal.energy ?? 0);
  const projectedHunger =
    state.needs.hunger + (activeDef?.needsDeltaTotal.hunger ?? 0);
  const projectedTilt =
    state.needs.tilt + (activeDef?.needsDeltaTotal.tilt ?? 0);

  if (projectedEnergy < 26) return 'rest_power_nap';
  if (projectedHunger < 30) return 'eat_home_meal';
  if (projectedTilt >= 38) return 'rest_twilight_walk';
  if (state.story.completedStudySessions === 0 && activeDef?.category !== 'study') {
    return 'study_fundamentals';
  }
  if (activeDef?.category === 'work') {
    return 'study_fundamentals';
  }
  if (activeDef?.category === 'study') {
    return 'work_courier';
  }
  return 'work_barista';
}

/**
 * Pure busy-state management recommendation selector (G04-A3).
 * Guarantees >= 3 usable, genuinely distinct management options while Alex is working,
 * studying, resting, eating, or in an active competition — without ever mutating the clock
 * or urging cash play after a loss.
 */
export function selectBusyManagementRecommendation(
  state: GameState,
  _nowMs: number,
  options?: RecommendationOptions,
): BusyManagementSelection {
  const locked = Boolean(options?.futureSchemaLocked || options?.multiTabConflict);
  const pendingComp =
    state.pendingCompetition && !state.pendingCompetition.settled ? state.pendingCompetition : null;
  const activeGoal = getActiveChapterGoal(state);
  const upgradeCandidates = Object.values(EQUIPMENT_CATALOG)
    .filter((item) => item.priceCents > 0 && !state.ownedItemIds.includes(item.id))
    .sort((a, b) => a.tier - b.tier || a.priceCents - b.priceCents);
  const pendingDeliveryIds = new Set(
    state.deliveries
      .filter((d) => d.status === 'ordered' || d.status === 'in_transit')
      .map((d) => d.itemId),
  );
  const nextUpgrade =
    upgradeCandidates.find((c) => !pendingDeliveryIds.has(c.id)) ?? upgradeCandidates[0] ?? null;
  const spendableCents = getDiscretionaryCashCents(state.economy);
  const canOrderUpgradeNow =
    !locked &&
    Boolean(nextUpgrade) &&
    canOrderEquipment(state, nextUpgrade!.id).allowed;

  const suggestedNextId = pickBestQueuedFollowup(state);
  const suggestedNextDef = ACTIVITIES_CATALOG[suggestedNextId]!;

  const queueOption: BusyManagementOption = {
    id: 'busy_plan_next',
    shortLabel: 'Plan',
    title:
      state.activityQueue.length > 0
        ? `Manage Queue (${state.activityQueue.length}/3)`
        : `Plan Next: ${suggestedNextDef.name}`,
    ctaLabel:
      state.activityQueue.length > 0
        ? `Edit Up Next (${state.activityQueue.length}/3)`
        : `Plan Next: ${suggestedNextDef.name}`,
    metaLine:
      state.activityQueue.length > 0
        ? 'Review, remove, or replace upcoming actions'
        : `Auto-starts next · ${suggestedNextDef.durationSec}s`,
    badge: state.activityQueue.length > 0 ? `${state.activityQueue.length}/3` : 'Next',
    command: { type: 'open_plan', suggestedActivityId: suggestedNextId },
  };

  const upgradeOption: BusyManagementOption = nextUpgrade
    ? {
        id: 'busy_upgrade_preview',
        shortLabel: 'Upgrade',
        title: nextUpgrade.name,
        ctaLabel: canOrderUpgradeNow
          ? `Order ${nextUpgrade.name} (${formatCashCents(nextUpgrade.priceCents)})`
          : `Inspect ${nextUpgrade.name}`,
        metaLine: canOrderUpgradeNow
          ? `Affordable now · ${nextUpgrade.deliveryDurationSec}s delivery`
          : pendingDeliveryIds.has(nextUpgrade.id)
            ? 'Delivery already in transit'
            : `${formatCashCents(spendableCents)} / ${formatCashCents(nextUpgrade.priceCents)} spare Cash`,
        badge: canOrderUpgradeNow ? 'Ready' : undefined,
        command: { type: 'open_upgrade', focusItemId: nextUpgrade.id },
      }
    : {
        id: 'busy_upgrade_complete',
        shortLabel: 'Room',
        title: 'Inspect Room Gear',
        ctaLabel: 'Compare Room Gear',
        metaLine: 'All Smalltown upgrades owned · swap anytime',
        command: { type: 'open_upgrade' },
      };

  const goalsOption: BusyManagementOption = {
    id: 'busy_goals',
    shortLabel: 'Goals',
    title: activeGoal ? activeGoal.title : 'Chapter 1 Complete',
    ctaLabel: activeGoal ? 'Track Chapter 1 Goals' : 'View Completed Milestones',
    metaLine: activeGoal
      ? `+${activeGoal.rewardCareerXp} Career XP · +${activeGoal.rewardReputation} Rep`
      : 'All Chapter 1 milestones claimed',
    command: { type: 'open_goals' },
  };

  const fieldNotesOption: BusyManagementOption = {
    id: 'busy_field_notes',
    shortLabel: 'Guide',
    title: 'Smalltown Field Notes',
    ctaLabel: 'Read Field Notes',
    metaLine: 'Free player guide · $0 · 0 XP',
    command: { type: 'open_field_notes' },
  };

  const optionsPool: BusyManagementOption[] = [];

  if (pendingComp) {
    const venue = VENUES_CATALOG[pendingComp.venueId];
    optionsPool.push({
      id: 'busy_watch_comp',
      shortLabel: 'Watch',
      title: venue?.name ?? 'Active Table',
      ctaLabel: 'Watch Table Broadcast',
      metaLine: 'Live hand playback · build locked until settled',
      badge: 'Live',
      command: { type: 'watch_competition' },
    });
  }

  // Prioritize executable queue planning or affordable upgrade during work/study/rest
  if (!locked && !pendingComp && canOrderUpgradeNow && state.activityQueue.length > 0) {
    optionsPool.push(upgradeOption, queueOption, goalsOption);
  } else if (!locked && !pendingComp) {
    optionsPool.push(queueOption, upgradeOption, goalsOption);
  } else {
    // Locked safety mode or active competition: read-only inspection & goals stay fully usable
    optionsPool.push(upgradeOption, goalsOption);
  }

  if (!locked && state.unspentAttributePoints > 0 && !pendingComp) {
    optionsPool.push({
      id: 'busy_spend_stat',
      shortLabel: 'Stats',
      title: 'Spend Attribute Point',
      ctaLabel: `Grow Character (+${state.unspentAttributePoints} pt)`,
      metaLine: 'Preview exact permanent gains before confirming',
      badge: `+${state.unspentAttributePoints}`,
      command: { type: 'open_character', subTab: 'attributes' },
    });
  }

  if (state.lastCompletedCompetition && !pendingComp) {
    optionsPool.push({
      id: 'busy_review_match',
      shortLabel: 'Replay',
      title: 'Review Last Table Log',
      ctaLabel: 'Review Last Match',
      metaLine: 'Inspect hands & triggers while Alex is busy',
      command: { type: 'review_last_match' },
    });
  }

  optionsPool.push(fieldNotesOption);

  // Deduplicate by id
  const seen = new Set<string>();
  const unique = optionsPool.filter((opt) => {
    if (seen.has(opt.id)) return false;
    seen.add(opt.id);
    return true;
  });

  const [primary, ...rest] = unique;
  return {
    primary: primary ?? goalsOption,
    alternatives: rest.slice(0, 3),
    allOptions: unique,
  };
}
