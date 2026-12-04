import { TECHNIQUES_CATALOG } from '../../content/catalogs/gameCatalog';
import type { BuildLoadout, GameState, SchoolId } from '../types';

export interface SchoolComposition {
  pressure: number;
  control: number;
  adaptive: number;
  dominant: SchoolId | 'hybrid';
}

export function getBuildCapacityUsed(loadout: BuildLoadout): number {
  return loadout.equippedTechniqueIds.reduce(
    (sum, id) => sum + (TECHNIQUES_CATALOG[id]?.capacityCost ?? 0),
    0,
  );
}

export function canEditBuild(state: GameState): { allowed: boolean; reason?: string } {
  if (state.pendingCompetition && !state.pendingCompetition.settled) {
    return {
      allowed: false,
      reason: 'Build is locked during an active poker match snapshot.',
    };
  }
  return { allowed: true };
}

export function toggleTechniqueInLoadout(
  state: GameState,
  techniqueId: string,
): { loadout: BuildLoadout; changed: boolean; error?: string } {
  const editCheck = canEditBuild(state);
  if (!editCheck.allowed) {
    return { loadout: state.build, changed: false, error: editCheck.reason };
  }

  const tech = TECHNIQUES_CATALOG[techniqueId];
  if (!tech) {
    return { loadout: state.build, changed: false, error: 'Unknown technique.' };
  }

  const isEquipped = state.build.equippedTechniqueIds.includes(techniqueId);
  if (isEquipped) {
    return {
      changed: true,
      loadout: {
        ...state.build,
        equippedTechniqueIds: state.build.equippedTechniqueIds.filter((id) => id !== techniqueId),
      },
    };
  }

  if (state.build.equippedTechniqueIds.length >= state.build.maxSlots) {
    return {
      loadout: state.build,
      changed: false,
      error: `All ${state.build.maxSlots} technique slots are full. Unequip one first.`,
    };
  }

  const used = getBuildCapacityUsed(state.build);
  if (used + tech.capacityCost > state.build.maxCapacity) {
    return {
      loadout: state.build,
      changed: false,
      error: `Needs ${tech.capacityCost} capacity (${state.build.maxCapacity - used} remaining).`,
    };
  }

  return {
    changed: true,
    loadout: {
      ...state.build,
      equippedTechniqueIds: [...state.build.equippedTechniqueIds, techniqueId],
    },
  };
}

export function getSchoolComposition(techniqueIds: readonly string[]): SchoolComposition {
  let pressure = 0;
  let control = 0;
  let adaptive = 0;
  for (const id of techniqueIds) {
    const tech = TECHNIQUES_CATALOG[id];
    if (!tech) continue;
    if (tech.school === 'pressure') pressure += 1;
    if (tech.school === 'control') control += 1;
    if (tech.school === 'adaptive') adaptive += 1;
  }

  const maxCount = Math.max(pressure, control, adaptive);
  if (maxCount === 0) {
    return { pressure, control, adaptive, dominant: 'hybrid' };
  }
  const leaders: SchoolId[] = [];
  if (pressure === maxCount) leaders.push('pressure');
  if (control === maxCount) leaders.push('control');
  if (adaptive === maxCount) leaders.push('adaptive');

  return {
    pressure,
    control,
    adaptive,
    dominant: leaders.length === 1 ? leaders[0] : 'hybrid',
  };
}

export const SOFT_COUNTER_EDGES: {
  from: SchoolId;
  to: SchoolId;
  why: string;
}[] = [
  {
    from: 'pressure',
    to: 'adaptive',
    why: 'Variable early tempo forces hard decisions before Adaptive reads accumulate.',
  },
  {
    from: 'control',
    to: 'pressure',
    why: 'Disciplined folds and trap lines absorb over-aggression without tilting.',
  },
  {
    from: 'adaptive',
    to: 'control',
    why: 'Tracked patterns expose predictable folds and cautious check-backs over time.',
  },
];
