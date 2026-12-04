import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Moon,
  ShoppingBag,
  Spade,
  Utensils,
} from 'lucide-react';
import { useGameStore } from '../../../application/store/gameStore';
import { ACTIVITIES_CATALOG, EQUIPMENT_CATALOG } from '../../../content/catalogs/gameCatalog';
import { isFeatureUnlocked } from '../../../core/discovery/discovery';
import { formatCashCents } from '../../../core/economy/ledger';
import { canStartActivity, getActivityRequirementError } from '../../../core/engine';
import { computeActivityYieldPreview, createActivitySnapshot } from '../../../core/progression/effects';
import type { RoomHotspotId } from '../../../game/bridge/gameBridge';
import { BottomSheet } from '../BottomSheet';

function summarizeSlotBonus(itemId: string): string {
  const def = EQUIPMENT_CATALOG[itemId];
  if (!def) return 'Installed in room';
  const parts: string[] = [];
  if (def.effect.studyXpBonusPct) parts.push(`+${def.effect.studyXpBonusPct}% Study XP`);
  if (def.effect.pcFatigueReductionPct) parts.push(`-${def.effect.pcFatigueReductionPct}% PC strain`);
  if (def.effect.sleepRecoveryBonusPct) parts.push(`+${def.effect.sleepRecoveryBonusPct}% Energy rest`);
  if (def.effect.focusRecoveryBonusPct) parts.push(`+${def.effect.focusRecoveryBonusPct}% Focus rest`);
  if (def.effect.extraTiltClear) parts.push(`-${def.effect.extraTiltClear} extra Tilt`);
  return parts.length > 0 ? parts.join(' · ') : 'Starter tier';
}

export function RoomObjectSheet({
  hotspot,
  onClose,
  onOpenUpgrade,
}: {
  hotspot: RoomHotspotId | null;
  onClose: () => void;
  onOpenUpgrade?: () => void;
}) {
  const state = useGameStore((s) => s.state);
  const cmdStartActivity = useGameStore((s) => s.cmdStartActivity);
  const cmdQueueActivity = useGameStore((s) => s.cmdQueueActivity);
  const openShopFocused = useGameStore((s) => s.openShopFocused);
  const openCareerFocused = useGameStore((s) => s.openCareerFocused);

  if (!hotspot) return null;

  const isBusy = Boolean(
    state.activeActivity || (state.pendingCompetition && !state.pendingCompetition.settled),
  );
  const canQueue = isFeatureUnlocked(state, 'activity_queue');
  const shopUnlocked = isFeatureUnlocked(state, 'room_shop');
  const studyUnlocked = isFeatureUnlocked(state, 'study_desk');
  const practiceUnlocked = isFeatureUnlocked(state, 'poker_practice');
  const cashUnlocked = isFeatureUnlocked(state, 'poker_cash');
  const snap = createActivitySnapshot(state);

  const runActivity = (activityId: string) => {
    if (isBusy) {
      if (canQueue) cmdQueueActivity(activityId);
    } else {
      cmdStartActivity(activityId);
    }
    onClose();
  };

  const renderActivityButtons = (ids: string[]) => {
    const visible = ids
      .map((id) => ACTIVITIES_CATALOG[id])
      .filter((act): act is NonNullable<typeof act> => Boolean(act));
    const unlocked = visible.filter((act) => !getActivityRequirementError(state, act.id));
    const firstLocked = visible.find((act) => Boolean(getActivityRequirementError(state, act.id)));

    return (
      <div className="flex flex-col gap-2">
        {unlocked.map((act) => {
          const check = canStartActivity(state, act.id);
          const preview = computeActivityYieldPreview(act.id, snap);
          const disabled = isBusy ? !canQueue : !check.allowed;
          const Icon =
            act.category === 'work'
              ? Briefcase
              : act.category === 'study'
                ? BookOpen
                : act.category === 'rest'
                  ? Moon
                  : Utensils;

          return (
            <button
              key={act.id}
              type="button"
              disabled={disabled}
              onClick={() => runActivity(act.id)}
              className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#232032] hover:bg-[#2D2940] disabled:opacity-45 text-left flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 text-[#E8A449] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F5EFE6] truncate">{act.name}</div>
                  <div className="text-[11px] text-[#B5ABA0] font-mono-nums mt-0.5">
                    {act.durationSec}s
                    {preview.wageCents > 0 ? ` · +${formatCashCents(preview.wageCents)}` : ''}
                    {act.costCents > 0 ? ` · -${formatCashCents(act.costCents)}` : ''}
                    {act.costCents === 0 && act.category !== 'work' && act.category !== 'study'
                      ? ' · Free'
                      : ''}
                    {preview.skillXp > 0 ? ` · +${preview.skillXp} XP` : ''}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-[#E8A449] shrink-0">
                {isBusy ? (canQueue ? 'Queue' : 'Busy') : 'Start'}
              </span>
            </button>
          );
        })}

        {firstLocked && (
          <p className="text-[11px] text-[#9A9086] pt-1">
            Next unlock: <span className="text-[#D4C9BC]">{firstLocked.name}</span> —{' '}
            {getActivityRequirementError(state, firstLocked.id)}
          </p>
        )}
      </div>
    );
  };

  if (hotspot === 'door') {
    return (
      <BottomSheet
        open
        onClose={onClose}
        title="Exit to Smalltown"
        subtitle="Work shifts and local rooms"
      >
        {renderActivityButtons(['work_courier', 'work_barista', 'work_night_ledger'])}
        {cashUnlocked && (
          <button
            type="button"
            onClick={() => {
              openCareerFocused('live');
              onClose();
            }}
            className="min-h-[46px] px-3.5 rounded-xl bg-[#E8A449] text-[#14131A] text-xs font-bold flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-2">
              <Spade className="w-4 h-4" aria-hidden="true" />
              <span>Walk to Live Poker Rooms</span>
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </BottomSheet>
    );
  }

  if (hotspot === 'desk') {
    const desk = EQUIPMENT_CATALOG[state.installedEquipment.desk];
    return (
      <BottomSheet
        open
        onClose={onClose}
        title={desk?.name ?? 'Study Desk'}
        subtitle={summarizeSlotBonus(state.installedEquipment.desk)}
      >
        {studyUnlocked || isBusy ? (
          renderActivityButtons([
            'study_fundamentals',
            'study_pot_odds',
            'study_table_notes',
            'study_pressure_drills',
            'study_live_etiquette',
          ])
        ) : (
          <p className="text-xs text-[#B5ABA0] leading-relaxed">
            Finish your first shift to settle into Smalltown and open your desk study drills.
          </p>
        )}
        {shopUnlocked ? (
          <button
            type="button"
            onClick={() => {
              openShopFocused();
              onClose();
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#E8A449] hover:bg-[#232032] flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upgrade Desk in Room Shop</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : onOpenUpgrade ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUpgrade();
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#E8A449] hover:bg-[#232032] flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Preview Next Room Upgrade</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </BottomSheet>
    );
  }

  if (hotspot === 'bed') {
    const bed = EQUIPMENT_CATALOG[state.installedEquipment.bed];
    return (
      <BottomSheet
        open
        onClose={onClose}
        title={bed?.name ?? 'Bed'}
        subtitle={summarizeSlotBonus(state.installedEquipment.bed)}
      >
        {renderActivityButtons(['rest_power_nap', 'rest_twilight_walk'])}
        {shopUnlocked ? (
          <button
            type="button"
            onClick={() => {
              openShopFocused();
              onClose();
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#E8A449] hover:bg-[#232032] flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upgrade Bed in Room Shop</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : onOpenUpgrade ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUpgrade();
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#E8A449] hover:bg-[#232032] flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Preview Next Room Upgrade</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </BottomSheet>
    );
  }

  if (hotspot === 'computer') {
    const pc = EQUIPMENT_CATALOG[state.installedEquipment.computer];
    return (
      <BottomSheet
        open
        onClose={onClose}
        title={pc?.name ?? 'Monitor Rig'}
        subtitle={summarizeSlotBonus(state.installedEquipment.computer)}
      >
        {practiceUnlocked ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                openCareerFocused(cashUnlocked ? 'online' : 'practice');
                onClose();
              }}
              className="min-h-[46px] px-3.5 rounded-xl bg-[#E8A449] text-[#14131A] text-xs font-bold flex items-center justify-between"
            >
              <span className="inline-flex items-center gap-2">
                <Spade className="w-4 h-4" aria-hidden="true" />
                <span>{cashUnlocked ? 'Open Online Tables' : 'Open Free Practice Table'}</span>
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            {shopUnlocked && (
              <button
                type="button"
                onClick={() => {
                  openShopFocused();
                  onClose();
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#F5EFE6] hover:bg-[#232032] flex items-center justify-between"
              >
                <span>Upgrade Computer Rig</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#B5ABA0] leading-relaxed">
              Finish a quick shift and study session first — Sal will open your first risk-free
              practice table right after.
            </p>
            {onOpenUpgrade && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUpgrade();
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#E8A449] hover:bg-[#232032] flex items-center justify-between"
              >
                <span>Preview Room Gear Upgrades</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </BottomSheet>
    );
  }

  if (hotspot === 'decor') {
    const decor = EQUIPMENT_CATALOG[state.installedEquipment.decor];
    return (
      <BottomSheet
        open
        onClose={onClose}
        title={decor?.name ?? 'Room Decor'}
        subtitle={summarizeSlotBonus(state.installedEquipment.decor)}
      >
        {shopUnlocked ? (
          <button
            type="button"
            onClick={() => {
              openShopFocused();
              onClose();
            }}
            className="min-h-[46px] px-3.5 rounded-xl bg-[#E8A449] text-[#14131A] text-xs font-bold flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>Browse Room Shop & Owned Gear</span>
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#B5ABA0] leading-relaxed">
              Earn wages from your first shift to open the Smalltown Room Shop and order upgrades.
            </p>
            {onOpenUpgrade && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUpgrade();
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#232032] hover:bg-[#2D2940] text-xs font-semibold text-[#E8A449] flex items-center justify-between"
              >
                <span>Preview Starter Room Upgrades</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </BottomSheet>
    );
  }

  // hero
  return (
    <BottomSheet
      open
      onClose={onClose}
      title={`${state.heroName} · Quick Recovery`}
      subtitle={`Energy ${state.needs.energy} · Fullness ${state.needs.hunger} · Tilt ${state.needs.tilt}`}
    >
      {renderActivityButtons(['eat_home_meal', 'rest_power_nap', 'rest_twilight_walk', 'eat_cafe_lunch'])}
    </BottomSheet>
  );
}
