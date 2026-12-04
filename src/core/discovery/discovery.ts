import { EQUIPMENT_CATALOG } from '../../content/catalogs/gameCatalog';
import type { DiscoveryState, FeatureId, GameState } from '../types';

export interface FeatureDefinition {
  id: FeatureId;
  label: string;
  requires: FeatureId[];
  route: 'home' | 'world' | 'career' | 'character';
  introTitle: string;
  introLine: string;
  isEarned: (state: GameState) => boolean;
}

const DEFAULT_EQUIPPED_TECHNIQUES = ['disciplined_fold', 'pattern_recognition'];

function hasOwnedUpgrade(state: GameState): boolean {
  return state.ownedItemIds.some((id) => (EQUIPMENT_CATALOG[id]?.tier ?? 1) >= 2);
}

function hasAnyDelivery(state: GameState): boolean {
  return state.deliveries.length > 0;
}

function hasCashSession(state: GameState): boolean {
  return (
    state.matchHistory.some((m) => m.accountingType === 'cash') ||
    state.pendingCompetition?.accountingType === 'cash'
  );
}

function hasSpentAttributePoint(state: GameState): boolean {
  const total =
    state.attributes.intelligence +
    state.attributes.perception +
    state.attributes.composure +
    state.attributes.stamina +
    state.attributes.charisma;
  // Every background starts with sum = 6 (four 1s + one 2)
  return total > 6;
}

function hasCustomBuild(state: GameState): boolean {
  const eq = state.build.equippedTechniqueIds;
  if (eq.length !== DEFAULT_EQUIPPED_TECHNIQUES.length) return true;
  return DEFAULT_EQUIPPED_TECHNIQUES.some((id) => !eq.includes(id));
}

/**
 * Authoritative typed feature-discovery registry.
 * Separates progressive UX discovery from hard domain eligibility (which stays in engine.ts).
 */
export const FEATURE_REGISTRY: Record<FeatureId, FeatureDefinition> = {
  starter_work: {
    id: 'starter_work',
    label: 'Work Shifts',
    requires: [],
    route: 'home',
    introTitle: 'Start with a shift',
    introLine: 'Run a quick courier or cafe shift to build steady Cash for rent and room gear.',
    isEarned: () => true,
  },
  recovery_essentials: {
    id: 'recovery_essentials',
    label: 'Rest & Meals',
    requires: [],
    route: 'home',
    introTitle: 'Rest and free meals',
    introLine: 'Rest on your bed or cook Pantry Noodles anytime — always free at $0 Cash.',
    isEarned: () => true,
  },
  study_desk: {
    id: 'study_desk',
    label: 'Desk Study',
    requires: ['starter_work'],
    route: 'home',
    introTitle: 'Your desk is ready for study',
    introLine: 'Spend 15s reviewing hand ranges to earn permanent Study Craft that never decays.',
    isEarned: (s) =>
      s.story.completedWorkShifts >= 1 ||
      s.story.completedStudySessions >= 1 ||
      (s.skills.study_craft?.level ?? 1) >= 2 ||
      s.story.completedSessionsCount >= 1,
  },
  room_shop: {
    id: 'room_shop',
    label: 'Room Shop',
    requires: ['starter_work'],
    route: 'world',
    introTitle: 'Smalltown Room Shop open',
    introLine: 'Order better furniture with spare Cash above your $50 reserve — deliveries install automatically.',
    isEarned: (s) =>
      s.story.completedWorkShifts >= 1 ||
      s.story.completedStudySessions >= 1 ||
      hasOwnedUpgrade(s) ||
      hasAnyDelivery(s),
  },
  poker_practice: {
    id: 'poker_practice',
    label: 'Free Practice Tables',
    requires: ['study_desk'],
    route: 'career',
    introTitle: 'Mentor Sal cleared the kitchen table',
    introLine: 'Try Free Practice sparring: automated hands, honest deck, zero Cash at risk.',
    isEarned: (s) =>
      s.story.completedStudySessions >= 1 ||
      hasOwnedUpgrade(s) ||
      s.story.completedSessionsCount >= 1 ||
      Boolean(s.pendingCompetition),
  },
  poker_cash: {
    id: 'poker_cash',
    label: 'Smalltown Cash Rooms',
    requires: ['poker_practice'],
    route: 'career',
    introTitle: 'Online & Live Cash tables open',
    introLine: 'Both tracks run side by side. Only bring Cash above your protected $50 living reserve.',
    isEarned: (s) => s.story.completedSessionsCount >= 1 || hasCashSession(s),
  },
  character_stats: {
    id: 'character_stats',
    label: 'Character Growth',
    requires: ['study_desk'],
    route: 'character',
    introTitle: 'Character growth ready',
    introLine: 'Spend earned stat points for permanent gains — preview the exact effect before committing.',
    isEarned: (s) =>
      (s.story.completedWorkShifts >= 1 && s.story.completedStudySessions >= 1) ||
      s.careerLevel >= 2 ||
      hasSpentAttributePoint(s) ||
      s.story.completedSessionsCount >= 1,
  },
  tactical_build: {
    id: 'tactical_build',
    label: 'Tactical Loadout',
    requires: ['poker_practice', 'character_stats'],
    route: 'character',
    introTitle: 'Tactical techniques unlocked',
    introLine: 'Adjust your equipped techniques between sessions to adapt to aggressive or patient regulars.',
    isEarned: (s) =>
      s.story.completedSessionsCount >= 1 || s.careerLevel >= 3 || hasCustomBuild(s),
  },
  world_rivals: {
    id: 'world_rivals',
    label: 'Smalltown Locals',
    requires: ['room_shop'],
    route: 'world',
    introTitle: 'Meet the Smalltown regulars',
    introLine: 'Check observed habits and play styles for the locals you meet around town.',
    isEarned: (s) =>
      s.story.completedSessionsCount >= 1 || s.reputation >= 1 || hasOwnedUpgrade(s),
  },
  activity_queue: {
    id: 'activity_queue',
    label: 'Next-Step Queue',
    requires: ['starter_work'],
    route: 'home',
    introTitle: 'Plan ahead while busy',
    introLine: 'Queue up to 3 follow-up actions so your routine keeps flowing automatically.',
    isEarned: (s) =>
      s.activeActivity !== null ||
      s.story.completedWorkShifts + s.story.completedStudySessions >= 1 ||
      s.activityQueue.length > 0,
  },
  advanced_tracks: {
    id: 'advanced_tracks',
    label: 'Advanced Smalltown Tracks',
    requires: ['room_shop', 'poker_cash'],
    route: 'world',
    introTitle: 'Deeper Smalltown tracks open',
    introLine: 'Higher-pay bookkeeping, advanced drills, Tier 3 gear, and reputation venues are ready.',
    isEarned: (s) =>
      (s.skills.study_craft?.level ?? 1) >= 2 ||
      s.careerLevel >= 2 ||
      s.reputation >= 1 ||
      s.ownedItemIds.some((id) => (EQUIPMENT_CATALOG[id]?.tier ?? 1) >= 3),
  },
};

export const ALL_FEATURE_IDS = Object.keys(FEATURE_REGISTRY) as FeatureId[];

/**
 * Validates that the feature registry has no unknown prerequisites, no cycles, and valid definitions.
 */
export function validateFeatureRegistry(): string[] {
  const errors: string[] = [];
  const visiting = new Set<FeatureId>();
  const visited = new Set<FeatureId>();

  const visit = (id: FeatureId, stack: FeatureId[]) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      errors.push(`Cycle detected in feature registry: ${[...stack, id].join(' -> ')}`);
      return;
    }
    const def = FEATURE_REGISTRY[id];
    if (!def) {
      errors.push(`Unknown feature id: ${id}`);
      return;
    }
    visiting.add(id);
    for (const req of def.requires) {
      if (!FEATURE_REGISTRY[req]) {
        errors.push(`Feature "${id}" requires unknown feature "${req}"`);
      } else {
        visit(req, [...stack, id]);
      }
    }
    visiting.delete(id);
    visited.add(id);
  };

  for (const id of ALL_FEATURE_IDS) {
    visit(id, []);
  }
  return errors;
}

export function createInitialDiscoveryState(): DiscoveryState {
  return {
    unlockedIds: ['starter_work', 'recovery_essentials'],
    seenIds: ['starter_work', 'recovery_essentials'],
    dismissedHintIds: [],
    guidanceSkipped: false,
  };
}

function isLegacyProgressedSave(state: GameState): boolean {
  return (
    state.story.mentorIntroSeen ||
    state.story.completedWorkShifts > 0 ||
    state.story.completedStudySessions > 0 ||
    state.story.completedSessionsCount > 0 ||
    hasOwnedUpgrade(state) ||
    hasAnyDelivery(state) ||
    state.careerLevel > 1 ||
    state.reputation > 0 ||
    hasSpentAttributePoint(state) ||
    hasCustomBuild(state)
  );
}

/**
 * Pure monotonic derivation of DiscoveryState from authoritative GameState facts.
 * - Never re-locks previously unlocked features.
 * - Migrates legacy G01/G02 v1 saves conservatively so returning players keep access and skip starter prompts.
 */
export function syncDiscoveryState(state: GameState): DiscoveryState {
  const existing = state.discovery;
  const unlockedSet = new Set<FeatureId>(
    existing?.unlockedIds?.filter((id): id is FeatureId => id in FEATURE_REGISTRY) ?? [
      'starter_work',
      'recovery_essentials',
    ],
  );
  unlockedSet.add('starter_work');
  unlockedSet.add('recovery_essentials');

  // Iteratively evaluate earned unlocks so transitive chains unlock cleanly in one pass
  let changed = true;
  let guard = 0;
  while (changed && guard < ALL_FEATURE_IDS.length + 2) {
    changed = false;
    guard += 1;
    for (const id of ALL_FEATURE_IDS) {
      if (unlockedSet.has(id)) continue;
      const def = FEATURE_REGISTRY[id];
      const reqsMet = def.requires.every((req) => unlockedSet.has(req));
      if (reqsMet && def.isEarned(state)) {
        unlockedSet.add(id);
        changed = true;
      }
    }
  }

  // Legacy migration: if an existing G01/G02 save had no discovery block and already progressed,
  // grant safe access to already-used destinations and mark them seen so we never force a tutorial.
  const isMigratingLegacy = !existing && isLegacyProgressedSave(state);
  if (isMigratingLegacy) {
    // If legacy player already saw mentor intro or played shifts/matches, preserve smooth access
    if (state.story.mentorIntroSeen) {
      unlockedSet.add('study_desk');
      unlockedSet.add('room_shop');
      unlockedSet.add('poker_practice');
      unlockedSet.add('character_stats');
      unlockedSet.add('world_rivals');
    }
    if (state.story.completedSessionsCount > 0 || state.careerLevel >= 2) {
      unlockedSet.add('poker_cash');
      unlockedSet.add('tactical_build');
      unlockedSet.add('activity_queue');
    }
  }

  const orderedUnlocked = ALL_FEATURE_IDS.filter((id) => unlockedSet.has(id));

  const seenSet = new Set<FeatureId>(
    existing?.seenIds?.filter((id): id is FeatureId => id in FEATURE_REGISTRY) ?? [
      'starter_work',
      'recovery_essentials',
    ],
  );
  if (isMigratingLegacy) {
    for (const id of orderedUnlocked) {
      seenSet.add(id);
    }
  }

  const dismissedHintIds = Array.from(new Set(existing?.dismissedHintIds ?? []));
  const guidanceSkipped = existing?.guidanceSkipped ?? false;
  const migratedFromLegacyV1 = existing?.migratedFromLegacyV1 ?? (isMigratingLegacy ? true : undefined);

  return {
    unlockedIds: orderedUnlocked,
    seenIds: ALL_FEATURE_IDS.filter((id) => seenSet.has(id)),
    dismissedHintIds,
    guidanceSkipped,
    ...(migratedFromLegacyV1 ? { migratedFromLegacyV1: true } : {}),
  };
}

export function isFeatureUnlocked(state: GameState, featureId: FeatureId): boolean {
  const discovery = state.discovery ?? syncDiscoveryState(state);
  return discovery.unlockedIds.includes(featureId);
}

export function isFeatureSeen(state: GameState, featureId: FeatureId): boolean {
  const discovery = state.discovery ?? syncDiscoveryState(state);
  return discovery.seenIds.includes(featureId);
}

export function markFeatureSeen(state: GameState, featureId: FeatureId): GameState {
  const discovery = syncDiscoveryState(state);
  if (discovery.seenIds.includes(featureId)) {
    return state.discovery ? state : { ...state, discovery };
  }
  return {
    ...state,
    discovery: {
      ...discovery,
      seenIds: [...discovery.seenIds, featureId],
    },
  };
}

export function dismissDiscoveryHint(state: GameState, hintId: string): GameState {
  const discovery = syncDiscoveryState(state);
  const nextDismissed = discovery.dismissedHintIds.includes(hintId)
    ? discovery.dismissedHintIds
    : [...discovery.dismissedHintIds, hintId];
  const nextSeen =
    hintId in FEATURE_REGISTRY && !discovery.seenIds.includes(hintId as FeatureId)
      ? [...discovery.seenIds, hintId as FeatureId]
      : discovery.seenIds;
  return {
    ...state,
    discovery: {
      ...discovery,
      dismissedHintIds: nextDismissed,
      seenIds: nextSeen,
    },
  };
}

export function setGuidanceSkipped(state: GameState, skipped: boolean): GameState {
  const discovery = syncDiscoveryState(state);
  return {
    ...state,
    discovery: {
      ...discovery,
      guidanceSkipped: skipped,
    },
  };
}

export interface DiscoveryMoment {
  id: string;
  featureId?: FeatureId;
  title: string;
  body: string;
  ctaLabel?: string;
  route?: 'home' | 'world' | 'career' | 'character';
}

const MOMENT_PRIORITY: FeatureId[] = [
  'study_desk',
  'room_shop',
  'poker_practice',
  'poker_cash',
  'character_stats',
  'tactical_build',
  'world_rivals',
  'activity_queue',
  'advanced_tracks',
];

function isMomentAlreadyOutgrown(state: GameState, fid: FeatureId): boolean {
  switch (fid) {
    case 'study_desk':
      return state.story.completedStudySessions >= 1;
    case 'room_shop':
      return hasOwnedUpgrade(state) || hasAnyDelivery(state);
    case 'poker_practice':
      return state.story.completedSessionsCount >= 1 || Boolean(state.pendingCompetition);
    case 'poker_cash':
      return hasCashSession(state);
    case 'character_stats':
      return hasSpentAttributePoint(state);
    case 'tactical_build':
      return hasCustomBuild(state);
    case 'activity_queue':
      return state.activityQueue.length > 0;
    default:
      return false;
  }
}

/**
 * Selects AT MOST ONE non-blocking discovery moment at a time.
 * Respects guidanceSkipped, seenIds, dismissedHintIds, outgrown milestones, and coalesces cleanly.
 */
export function selectActiveDiscoveryMoment(state: GameState): DiscoveryMoment | null {
  const discovery = syncDiscoveryState(state);
  if (discovery.guidanceSkipped) return null;

  // Compact first-run welcome from Sal (dismissible, never blocks CTA)
  if (
    !state.story.mentorIntroSeen &&
    !discovery.dismissedHintIds.includes('mentor_welcome') &&
    state.story.completedWorkShifts === 0
  ) {
    return {
      id: 'mentor_welcome',
      title: 'Sal "Old Deck" Vance',
      body: 'Start with a quick shift to build savings. Keep $50 protected for food and rent — everything else grows your room and game.',
    };
  }

  for (const fid of MOMENT_PRIORITY) {
    if (
      discovery.unlockedIds.includes(fid) &&
      !discovery.seenIds.includes(fid) &&
      !discovery.dismissedHintIds.includes(fid) &&
      !isMomentAlreadyOutgrown(state, fid)
    ) {
      const def = FEATURE_REGISTRY[fid];
      return {
        id: fid,
        featureId: fid,
        title: def.introTitle,
        body: def.introLine,
        route: def.route,
      };
    }
  }

  return null;
}
