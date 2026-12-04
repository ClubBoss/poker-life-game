import type { NeedsState } from '../types';

export function clampNeed(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function applyNeedsDelta(current: NeedsState, delta: Partial<NeedsState>): NeedsState {
  return {
    energy: clampNeed(current.energy + (delta.energy ?? 0)),
    hunger: clampNeed(current.hunger + (delta.hunger ?? 0)),
    mood: clampNeed(current.mood + (delta.mood ?? 0)),
    focus: clampNeed(current.focus + (delta.focus ?? 0)),
    tilt: clampNeed(current.tilt + (delta.tilt ?? 0)),
  };
}

export function getFormSummary(needs: NeedsState): {
  label: string;
  tone: 'good' | 'steady' | 'strained';
  detail: string;
} {
  if (needs.tilt >= 65) {
    return {
      label: 'Tilted',
      tone: 'strained',
      detail: 'High Tilt increases decision mistakes. Rest or take a break before cash tables.',
    };
  }
  if (needs.energy <= 20 || needs.hunger <= 20) {
    return {
      label: 'Fatigued',
      tone: 'strained',
      detail: 'Low Energy or Fullness slows your day. Grab a free meal or rest on your bed.',
    };
  }
  if (needs.focus >= 70 && needs.energy >= 60 && needs.tilt <= 25) {
    return {
      label: 'Sharp',
      tone: 'good',
      detail: 'Clear head and steady Focus — strong form for study or competition.',
    };
  }
  return {
    label: 'Steady',
    tone: 'steady',
    detail: 'Balanced condition for shifts, study, or Smalltown tables.',
  };
}
