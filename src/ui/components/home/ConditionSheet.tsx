import {
  AlertTriangle,
  BatteryCharging,
  Brain,
  Flame,
  Moon,
  Smile,
  Utensils,
} from 'lucide-react';
import { useGameStore } from '../../../application/store/gameStore';
import { ACTIVITIES_CATALOG } from '../../../content/catalogs/gameCatalog';
import { t } from '../../../content/locales/en';
import { formatCashCents, getDiscretionaryCashCents } from '../../../core/economy/ledger';
import { canStartActivity } from '../../../core/engine';
import type { NeedId } from '../../../core/types';
import { BottomSheet } from '../BottomSheet';

const NEED_DETAILS: {
  id: NeedId;
  labelKey: string;
  color: string;
  Icon: typeof BatteryCharging;
  help: string;
  inverted?: boolean;
}[] = [
  {
    id: 'energy',
    labelKey: 'need.energy',
    color: '#E8A449',
    Icon: BatteryCharging,
    help: 'Spent on shifts, study, and poker sessions. Rest on your bed anytime for free.',
  },
  {
    id: 'hunger',
    labelKey: 'need.hunger',
    color: '#4EA87E',
    Icon: Utensils,
    help: 'Staying fed keeps Energy and Mood steady. Pantry Noodles are always free.',
  },
  {
    id: 'mood',
    labelKey: 'need.mood',
    color: '#D48A94',
    Icon: Smile,
    help: 'Good Mood cushions Tilt during rough stretches at the table.',
  },
  {
    id: 'focus',
    labelKey: 'need.focus',
    color: '#5B9BD5',
    Icon: Brain,
    help: 'Sharp Focus supports cleaner reads and steady study gains.',
  },
  {
    id: 'tilt',
    labelKey: 'need.tilt',
    color: '#D95F59',
    Icon: Flame,
    help: 'Lower is better. High Tilt causes loose plays; take a free walk or nap to reset.',
    inverted: true,
  },
];

export function ConditionSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const state = useGameStore((s) => s.state);
  const cmdStartActivity = useGameStore((s) => s.cmdStartActivity);
  const cmdQueueActivity = useGameStore((s) => s.cmdQueueActivity);

  const isBusy = Boolean(
    state.activeActivity || (state.pendingCompetition && !state.pendingCompetition.settled),
  );

  const quickRecoveryIds = ['rest_power_nap', 'eat_home_meal', 'rest_twilight_walk'];
  if (getDiscretionaryCashCents(state.economy) >= 1200) {
    quickRecoveryIds.push('eat_cafe_lunch');
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Condition & Recovery"
      subtitle="Free rest and meals are always available, even at $0 Cash"
    >
      <div className="flex flex-col divide-y divide-[#FFE8C8]/8">
        {NEED_DETAILS.map(({ id, labelKey, color, Icon, help, inverted }) => {
          const val = state.needs[id];
          const strained = inverted ? val >= 45 : val < 25;
          return (
            <div key={id} className="py-2.5 first:pt-0 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#F5EFE6]">
                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color }} aria-hidden="true" />
                  <span>{t(labelKey)}</span>
                  {strained && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#E37A74] font-medium">
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      <span>{inverted ? 'High' : 'Low'}</span>
                    </span>
                  )}
                </div>
                <span className="font-mono-nums font-bold text-[#F5EFE6]">{val}/100</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#262333] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${val}%`, backgroundColor: color }}
                />
              </div>
              <p className="text-[11px] text-[#A89E94] leading-snug">{help}</p>
            </div>
          );
        })}
      </div>

      <div className="pt-2 border-t border-[#FFE8C8]/10 flex flex-col gap-2">
        <div className="text-xs font-semibold text-[#F5EFE6]">Quick Recovery</div>
        <div className="grid grid-cols-1 gap-2">
          {quickRecoveryIds.map((id) => {
            const act = ACTIVITIES_CATALOG[id];
            if (!act) return null;
            const check = canStartActivity(state, id);
            const Icon = act.category === 'rest' ? Moon : Utensils;
            return (
              <button
                key={id}
                type="button"
                disabled={!isBusy && !check.allowed}
                onClick={() => {
                  if (isBusy) cmdQueueActivity(id);
                  else cmdStartActivity(id);
                  onClose();
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#232032] hover:bg-[#2C283E] disabled:opacity-45 text-left flex items-center justify-between gap-2 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-[#62BF94] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F5EFE6] truncate">
                      {isBusy ? `Queue ${act.name}` : act.name}
                    </div>
                    <div className="text-[11px] text-[#A89E94] font-mono-nums">
                      {act.durationSec}s · {act.costCents > 0 ? formatCashCents(act.costCents) : 'Free'}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#E8A449] shrink-0">
                  {isBusy ? 'Queue' : 'Start'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}
