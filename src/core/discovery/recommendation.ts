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
