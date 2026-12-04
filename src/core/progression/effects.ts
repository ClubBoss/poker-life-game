import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  SKILL_DEFS,
  type EquipmentItemDef,
} from '../../content/catalogs/gameCatalog';
import type {
  ActivitySnapshot,
  AttributeId,
  AttributesState,
  BuildLoadout,
  GameState,
  RoomSlotId,
  SkillId,
  SkillProgress,
} from '../types';

export interface EffectPreviewLine {
  label: string;
  context: string;
  currentDisplay: string;
  nextDisplay: string;
  deltaDisplay: string;
  scope?: 'permanent' | 'equipment' | 'estimate';
  sourceLabel?: string;
  isEstimate?: boolean;
}

/**
 * Diminishing returns helper: level 1 => 0, level 2 => +1.0, higher levels taper smoothly.
 */
export function diminishingFactor(level: number, slope: number, taper: number): number {
  const effectiveSteps = Math.max(0, level - 1);
  return (effectiveSteps * slope) / (1 + effectiveSteps * taper);
}

export function getInstalledEquipmentDefs(
  installed: Record<RoomSlotId, string>,
): EquipmentItemDef[] {
  return (Object.values(installed) as string[])
    .map((id) => EQUIPMENT_CATALOG[id])
    .filter((item): item is EquipmentItemDef => Boolean(item));
}

export function computeStudyYieldMultiplier(
  attributes: AttributesState,
  skills: Record<SkillId, SkillProgress>,
  installed: Record<RoomSlotId, string>,
): number {
  const intBonus = diminishingFactor(attributes.intelligence, 0.14, 0.08);
  const skillBonus = (skills.study_craft.level - 1) * 0.04;
  const equipBonus = getInstalledEquipmentDefs(installed).reduce(
    (sum, item) => sum + (item.effect.studyXpBonusPct ?? 0) / 100,
    0,
  );
  return Number((1 + intBonus + skillBonus + equipBonus).toFixed(4));
}

export function computePcFatigueMultiplier(
  attributes: AttributesState,
  skills: Record<SkillId, SkillProgress>,
  installed: Record<RoomSlotId, string>,
): number {
  const stamReduction = diminishingFactor(attributes.stamina, 0.1, 0.12);
  const enduranceReduction = (skills.endurance.level - 1) * 0.03;
  const equipReduction = getInstalledEquipmentDefs(installed).reduce(
    (sum, item) => sum + (item.effect.pcFatigueReductionPct ?? 0) / 100,
    0,
  );
  const totalReduction = Math.min(0.6, stamReduction + enduranceReduction + equipReduction);
  return Number((1 - totalReduction).toFixed(4));
}

export function computeSleepRecoveryMultiplier(
  attributes: AttributesState,
  installed: Record<RoomSlotId, string>,
): number {
  const stamBonus = diminishingFactor(attributes.stamina, 0.06, 0.1);
  const equipBonus = getInstalledEquipmentDefs(installed).reduce(
    (sum, item) => sum + (item.effect.sleepRecoveryBonusPct ?? 0) / 100,
    0,
  );
  return Number((1 + stamBonus + equipBonus).toFixed(4));
}

export function computeFocusRecoveryMultiplier(installed: Record<RoomSlotId, string>): number {
  const equipBonus = getInstalledEquipmentDefs(installed).reduce(
    (sum, item) => sum + (item.effect.focusRecoveryBonusPct ?? 0) / 100,
    0,
  );
  return Number((1 + equipBonus).toFixed(4));
}

export function computeExtraTiltClear(installed: Record<RoomSlotId, string>): number {
  return getInstalledEquipmentDefs(installed).reduce(
    (sum, item) => sum + (item.effect.extraTiltClear ?? 0),
    0,
  );
}

export function computeWorkWageBonusCents(attributes: AttributesState): number {
  // Charisma adds modest shift tips ($1.50 -> tapering per point)
  const bonusDollars = diminishingFactor(attributes.charisma, 2.5, 0.12);
  return Math.round(bonusDollars * 100);
}

export function computePerceptionReadRate(
  attributes: AttributesState,
  skills: Record<SkillId, SkillProgress>,
): number {
  const base = 1.0;
  const attrBonus = diminishingFactor(attributes.perception, 0.22, 0.1);
  const skillBonus = (skills.table_reads.level - 1) * 0.08;
  return Number((base + attrBonus + skillBonus).toFixed(3));
}

export function computeComposureTiltMitigation(
  attributes: AttributesState,
  skills: Record<SkillId, SkillProgress>,
): number {
  const attrMit = diminishingFactor(attributes.composure, 0.14, 0.11);
  const skillMit = (skills.bankroll_discipline.level - 1) * 0.05;
  return Number(Math.min(0.65, attrMit + skillMit).toFixed(3));
}

export function createActivitySnapshot(state: GameState): ActivitySnapshot {
  return {
    attributes: { ...state.attributes },
    installedEquipmentIds: { ...state.installedEquipment },
    buildLoadout: {
      ...state.build,
      equippedTechniqueIds: [...state.build.equippedTechniqueIds],
    },
    studyYieldMultiplier: computeStudyYieldMultiplier(
      state.attributes,
      state.skills,
      state.installedEquipment,
    ),
    fatigueMultiplier: computePcFatigueMultiplier(
      state.attributes,
      state.skills,
      state.installedEquipment,
    ),
    recoveryMultiplier: computeSleepRecoveryMultiplier(
      state.attributes,
      state.installedEquipment,
    ),
    focusRecoveryMultiplier: computeFocusRecoveryMultiplier(state.installedEquipment),
    wageBonusCents: computeWorkWageBonusCents(state.attributes),
  };
}

export function computeActivityYieldPreview(
  activityId: string,
  snapshot: ActivitySnapshot,
): {
  careerXp: number;
  skillXp: number;
  wageCents: number;
  energyDelta: number;
  focusDelta: number;
  tiltDelta: number;
} {
  const def = ACTIVITIES_CATALOG[activityId];
  if (!def) {
    return { careerXp: 0, skillXp: 0, wageCents: 0, energyDelta: 0, focusDelta: 0, tiltDelta: 0 };
  }

  const careerXp =
    def.category === 'study'
      ? Math.round(def.baseCareerXp * snapshot.studyYieldMultiplier)
      : def.baseCareerXp;
  const skillXp =
    def.category === 'study'
      ? Math.round(def.baseSkillXp * snapshot.studyYieldMultiplier)
      : def.baseSkillXp;
  const wageCents =
    def.category === 'work' ? def.baseWageCents + snapshot.wageBonusCents : 0;

  const baseEnergy = def.needsDeltaTotal.energy ?? 0;
  const baseFocus = def.needsDeltaTotal.focus ?? 0;
  const baseTilt = def.needsDeltaTotal.tilt ?? 0;

  let energyDelta = baseEnergy;
  if (baseEnergy < 0 && def.usesComputer) {
    energyDelta = Math.round(baseEnergy * snapshot.fatigueMultiplier);
  } else if (baseEnergy > 0 && def.usesBed) {
    energyDelta = Math.round(baseEnergy * snapshot.recoveryMultiplier);
  }

  let focusDelta = baseFocus;
  if (baseFocus < 0 && def.usesComputer) {
    focusDelta = Math.round(baseFocus * snapshot.fatigueMultiplier);
  } else if (baseFocus > 0 && def.category === 'rest') {
    focusDelta = Math.round(baseFocus * snapshot.focusRecoveryMultiplier);
  }

  let tiltDelta = baseTilt;
  if (def.usesBed && tiltDelta < 0) {
    tiltDelta -= computeExtraTiltClear(snapshot.installedEquipmentIds);
  }

  return { careerXp, skillXp, wageCents, energyDelta, focusDelta, tiltDelta };
}

/**
 * Generates exact current -> next preview for an attribute increase using the identical engine formulas.
 */
export function previewAttributeUpgrade(
  state: GameState,
  attributeId: AttributeId,
): EffectPreviewLine[] {
  const nextAttrs: AttributesState = {
    ...state.attributes,
    [attributeId]: state.attributes[attributeId] + 1,
  };

  const currentSnap = createActivitySnapshot(state);
  const nextSnap = createActivitySnapshot({ ...state, attributes: nextAttrs });

  switch (attributeId) {
    case 'intelligence': {
      const curr = computeActivityYieldPreview('study_fundamentals', currentSnap);
      const next = computeActivityYieldPreview('study_fundamentals', nextSnap);
      return [
        {
          label: 'Study XP (Review Hand Ranges)',
          context: 'Exact yield on full completion',
          currentDisplay: `${curr.skillXp} XP`,
          nextDisplay: `${next.skillXp} XP`,
          deltaDisplay: `+${next.skillXp - curr.skillXp} XP`,
          scope: 'permanent',
          sourceLabel: 'Permanent',
        },
        {
          label: 'Study Multiplier',
          context: 'All study tasks · stacks w/ Desk & PC',
          currentDisplay: `${(currentSnap.studyYieldMultiplier * 100).toFixed(1)}%`,
          nextDisplay: `${(nextSnap.studyYieldMultiplier * 100).toFixed(1)}%`,
          deltaDisplay: `+${((nextSnap.studyYieldMultiplier - currentSnap.studyYieldMultiplier) * 100).toFixed(1)}%`,
          scope: 'permanent',
          sourceLabel: 'Permanent',
        },
      ];
    }
    case 'perception': {
      const curr = computePerceptionReadRate(state.attributes, state.skills);
      const next = computePerceptionReadRate(nextAttrs, state.skills);
      return [
        {
          label: 'Opponent Read Speed',
          context: '10-hand cash session estimate',
          currentDisplay: `${curr.toFixed(2)}x`,
          nextDisplay: `${next.toFixed(2)}x`,
          deltaDisplay: `+${(next - curr).toFixed(2)}x`,
          scope: 'estimate',
          sourceLabel: 'Permanent · Est.',
          isEstimate: true,
        },
      ];
    }
    case 'composure': {
      const curr = computeComposureTiltMitigation(state.attributes, state.skills);
      const next = computeComposureTiltMitigation(nextAttrs, state.skills);
      return [
        {
          label: 'Tilt Slippage Reduction',
          context: 'Decision stability when Tilt > 30',
          currentDisplay: `${(curr * 100).toFixed(1)}%`,
          nextDisplay: `${(next * 100).toFixed(1)}%`,
          deltaDisplay: `+${((next - curr) * 100).toFixed(1)}%`,
          scope: 'estimate',
          sourceLabel: 'Permanent · Est.',
          isEstimate: true,
        },
      ];
    }
    case 'stamina': {
      const curr = computeActivityYieldPreview('study_fundamentals', currentSnap);
      const next = computeActivityYieldPreview('study_fundamentals', nextSnap);
      const currRest = computeActivityYieldPreview('rest_power_nap', currentSnap);
      const nextRest = computeActivityYieldPreview('rest_power_nap', nextSnap);
      return [
        {
          label: 'Computer Strain (Study)',
          context: 'Energy drain on Review Hand Ranges',
          currentDisplay: `${curr.energyDelta} Energy`,
          nextDisplay: `${next.energyDelta} Energy`,
          deltaDisplay: `${next.energyDelta - curr.energyDelta >= 0 ? '+' : ''}${next.energyDelta - curr.energyDelta} saved`,
          scope: 'permanent',
          sourceLabel: 'Permanent',
        },
        {
          label: 'Bed Energy Recovery',
          context: 'Rest on Bed · stacks w/ Bed tier',
          currentDisplay: `+${currRest.energyDelta} Energy`,
          nextDisplay: `+${nextRest.energyDelta} Energy`,
          deltaDisplay: `+${nextRest.energyDelta - currRest.energyDelta} Energy`,
          scope: 'permanent',
          sourceLabel: 'Permanent',
        },
      ];
    }
    case 'charisma': {
      const curr = computeActivityYieldPreview('work_barista', currentSnap);
      const next = computeActivityYieldPreview('work_barista', nextSnap);
      return [
        {
          label: 'Shift Pay (Cafe Barista)',
          context: 'Base wage + tips on full shifts',
          currentDisplay: `$${(curr.wageCents / 100).toFixed(2)}`,
          nextDisplay: `$${(next.wageCents / 100).toFixed(2)}`,
          deltaDisplay: `+$${((next.wageCents - curr.wageCents) / 100).toFixed(2)}`,
          scope: 'permanent',
          sourceLabel: 'Permanent',
        },
      ];
    }
  }
}

/**
 * Generates exact current -> next preview if an equipment item were installed into its room slot.
 */
export function previewEquipmentInstall(
  state: GameState,
  itemId: string,
): EffectPreviewLine[] {
  const item = EQUIPMENT_CATALOG[itemId];
  if (!item) return [];

  const nextInstalled: Record<RoomSlotId, string> = {
    ...state.installedEquipment,
    [item.slot]: item.id,
  };

  const currSnap = createActivitySnapshot(state);
  const nextSnap = createActivitySnapshot({ ...state, installedEquipment: nextInstalled });
  const lines: EffectPreviewLine[] = [];

  if (item.effect.studyXpBonusPct) {
    const curr = computeActivityYieldPreview('study_fundamentals', currSnap);
    const next = computeActivityYieldPreview('study_fundamentals', nextSnap);
    lines.push({
      label: 'Study Skill XP (Review Hand Ranges)',
      context: 'Applies after delivery installs',
      currentDisplay: `${curr.skillXp} XP`,
      nextDisplay: `${next.skillXp} XP`,
      deltaDisplay: `+${next.skillXp - curr.skillXp} XP`,
    });
  }
  if (item.effect.pcFatigueReductionPct) {
    const curr = computeActivityYieldPreview('study_fundamentals', currSnap);
    const next = computeActivityYieldPreview('study_fundamentals', nextSnap);
    lines.push({
      label: 'PC Fatigue (Focus Drain)',
      context: 'Computer study & online tables',
      currentDisplay: `${curr.focusDelta} Focus`,
      nextDisplay: `${next.focusDelta} Focus`,
      deltaDisplay: `+${next.focusDelta - curr.focusDelta} saved`,
    });
  }
  if (item.effect.sleepRecoveryBonusPct) {
    const curr = computeActivityYieldPreview('rest_power_nap', currSnap);
    const next = computeActivityYieldPreview('rest_power_nap', nextSnap);
    lines.push({
      label: 'Energy Recovery (Rest on Bed)',
      context: 'Applies to room sleep actions',
      currentDisplay: `+${curr.energyDelta} Energy`,
      nextDisplay: `+${next.energyDelta} Energy`,
      deltaDisplay: `+${next.energyDelta - curr.energyDelta} Energy`,
    });
  }
  if (item.effect.focusRecoveryBonusPct || item.effect.extraTiltClear) {
    const curr = computeActivityYieldPreview('rest_power_nap', currSnap);
    const next = computeActivityYieldPreview('rest_power_nap', nextSnap);
    lines.push({
      label: 'Focus & Calm (Rest on Bed)',
      context: 'Room rest recovery after installation',
      currentDisplay: `+${curr.focusDelta} Focus / ${curr.tiltDelta} Tilt`,
      nextDisplay: `+${next.focusDelta} Focus / ${next.tiltDelta} Tilt`,
      deltaDisplay: `+${next.focusDelta - curr.focusDelta} Focus`,
    });
  }

  return lines;
}

export function careerXpForNextLevel(level: number): number {
  return 60 + (level - 1) * 45;
}

export function skillXpForNextLevel(level: number): number {
  return 40 + (level - 1) * 35;
}

export function addSkillXp(
  progress: SkillProgress,
  xpGain: number,
): { next: SkillProgress; levelsGained: number } {
  let level = progress.level;
  let xp = progress.xp + Math.max(0, Math.round(xpGain));
  let levelsGained = 0;
  while (xp >= skillXpForNextLevel(level)) {
    xp -= skillXpForNextLevel(level);
    level += 1;
    levelsGained += 1;
  }
  return { next: { level, xp }, levelsGained };
}

export function addCareerXp(
  careerLevel: number,
  careerXp: number,
  xpGain: number,
): { careerLevel: number; careerXp: number; attributePointsGained: number } {
  let level = careerLevel;
  let xp = careerXp + Math.max(0, Math.round(xpGain));
  let attributePointsGained = 0;
  while (xp >= careerXpForNextLevel(level)) {
    xp -= careerXpForNextLevel(level);
    level += 1;
    attributePointsGained += 1;
  }
  return { careerLevel: level, careerXp: xp, attributePointsGained };
}

export function getSkillDescription(skillId: SkillId): string {
  return SKILL_DEFS[skillId]?.context ?? '';
}

export function getSkillUnlockSummary(skillId: SkillId): string {
  switch (skillId) {
    case 'study_craft':
      return 'Lv 2 unlocks Night Bookkeeping Shift ($48) & Aggression Drills.';
    case 'bankroll_discipline':
      return 'Trained via Pot Odds Study & Night Bookkeeping; lowers Tilt loss.';
    case 'table_reads':
      return 'Trained via Opponent Tells & Matches; speeds up in-match reads.';
    case 'pressure_play':
      return 'Trained via Aggression Drills & Matches; sharpens semi-bluff sizing.';
    case 'live_presence':
      return 'Trained via Barista Shifts & Live Composure; boosts Live Club Rep.';
    case 'endurance':
      return 'Trained via Bike Courier & Matches; reduces Focus drop at tables.';
  }
}

export function getUsedBuildCapacity(loadout: BuildLoadout, costLookup: (id: string) => number): number {
  return loadout.equippedTechniqueIds.reduce((sum, id) => sum + costLookup(id), 0);
}

export function getActivityLocationLabel(activityId: string): string {
  switch (activityId) {
    case 'work_barista':
      return 'Corner Cafe';
    case 'work_courier':
      return 'Smalltown Streets';
    case 'work_night_ledger':
      return 'Harbor Supply Co.';
    case 'rest_twilight_walk':
      return 'Smalltown Block';
    case 'eat_cafe_lunch':
      return 'Corner Cafe';
    case 'eat_balanced_bento':
      return 'Harbor Market';
    case 'study_fundamentals':
    case 'study_table_notes':
    case 'study_pot_odds':
    case 'study_pressure_drills':
    case 'study_live_etiquette':
      return 'Study Desk';
    case 'rest_power_nap':
    case 'eat_home_meal':
    default:
      return 'Your Room';
  }
}

export function isActivityOffHome(activityId: string): boolean {
  const def = ACTIVITIES_CATALOG[activityId];
  if (!def) return false;
  return (
    def.category === 'work' ||
    activityId === 'rest_twilight_walk' ||
    activityId === 'eat_cafe_lunch' ||
    activityId === 'eat_balanced_bento'
  );
}

export function formatActivityRateLabel(
  activityId: string,
  snapshot: ActivitySnapshot,
  mode: 'per_shift' | 'per_min' = 'per_shift',
): string {
  const def = ACTIVITIES_CATALOG[activityId];
  if (!def) return '';
  const preview = computeActivityYieldPreview(activityId, snapshot);
  if (mode === 'per_shift') {
    if (preview.wageCents > 0) {
      return `+$${(preview.wageCents / 100).toFixed(2)} / shift`;
    }
    if (preview.skillXp > 0) {
      return `+${preview.skillXp} Skill XP / block`;
    }
    if (preview.energyDelta > 0) {
      return `+${preview.energyDelta} Energy / rest`;
    }
    if ((def.needsDeltaTotal.hunger ?? 0) > 0) {
      return `+${def.needsDeltaTotal.hunger} Fullness / meal`;
    }
    return `${def.durationSec}s`;
  }
  const mins = Math.max(0.05, def.durationSec / 60);
  if (preview.wageCents > 0) {
    const perMinDollars = preview.wageCents / 100 / mins;
    return `~$${perMinDollars.toFixed(0)}/min`;
  }
  if (preview.skillXp > 0) {
    return `~${Math.round(preview.skillXp / mins)} XP/min`;
  }
  if (preview.energyDelta > 0) {
    return `~+${Math.round(preview.energyDelta / mins)} Energy/min`;
  }
  if ((def.needsDeltaTotal.hunger ?? 0) > 0) {
    return `~+${Math.round((def.needsDeltaTotal.hunger ?? 0) / mins)} Full/min`;
  }
  return `${def.durationSec}s`;
}

export interface NextImprovementPreview {
  item: EquipmentItemDef;
  installedCurrentItem: EquipmentItemDef | null;
  priceCents: number;
  spendableCashCents: number;
  shortfallCents: number;
  progressPct: number;
  canOrderNow: boolean;
  blockedReason?: string;
  effectLines: EffectPreviewLine[];
  activeDeliveryOrderId: string | null;
  sharedVisualNote: string | null;
}

const SHARED_TIER2_ART_ITEM_IDS = new Set([
  'chair_velvet_pro',
  'desk_studio_oak',
  'pc_solver_station',
]);

/**
 * Pure selector for the single best next room improvement preview (never suggests duplicates or owned items).
 */
export function getNextImprovementPreview(state: GameState): NextImprovementPreview | null {
  const pendingItemIds = new Set(
    state.deliveries
      .filter((d) => d.status === 'ordered' || d.status === 'in_transit')
      .map((d) => d.itemId),
  );
  const ownedSet = new Set(state.ownedItemIds);
  const spendableCashCents = Math.max(
    0,
    state.economy.cashCents - state.economy.protectedLivingCents,
  );

  const candidates = Object.values(EQUIPMENT_CATALOG)
    .filter((item) => item.priceCents > 0 && !ownedSet.has(item.id))
    .sort((a, b) => a.tier - b.tier || a.priceCents - b.priceCents);

  if (candidates.length === 0) return null;

  // Prefer the cheapest non-pending upgrade; if all remaining are pending, show the first pending one honestly
  const chosen =
    candidates.find((c) => !pendingItemIds.has(c.id)) ?? candidates[0]!;

  const activeDelivery = state.deliveries.find(
    (d) =>
      d.itemId === chosen.id &&
      (d.status === 'ordered' || d.status === 'in_transit'),
  );
  const activeCount = state.deliveries.filter(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  ).length;

  const shortfallCents = Math.max(0, chosen.priceCents - spendableCashCents);
  const progressPct =
    chosen.priceCents > 0
      ? Math.min(100, Math.round((spendableCashCents / chosen.priceCents) * 100))
      : 100;

  let canOrderNow = true;
  let blockedReason: string | undefined;
  if (activeDelivery) {
    canOrderNow = false;
    blockedReason = 'Already ordered — arriving shortly.';
  } else if (activeCount >= 2) {
    canOrderNow = false;
    blockedReason = '2 deliveries already in transit.';
  } else if (shortfallCents > 0) {
    canOrderNow = false;
    blockedReason = `Need $${(shortfallCents / 100).toFixed(2)} more spare Cash (above $50 reserve).`;
  }

  const installedId = state.installedEquipment[chosen.slot];
  const installedCurrentItem = EQUIPMENT_CATALOG[installedId] ?? null;

  return {
    item: chosen,
    installedCurrentItem,
    priceCents: chosen.priceCents,
    spendableCashCents,
    shortfallCents,
    progressPct,
    canOrderNow,
    blockedReason,
    effectLines: previewEquipmentInstall(state, chosen.id),
    activeDeliveryOrderId: activeDelivery?.orderId ?? null,
    sharedVisualNote: SHARED_TIER2_ART_ITEM_IDS.has(chosen.id)
      ? 'Full stat upgrade · shares Tier 2 room silhouette in this build.'
      : null,
  };
}
