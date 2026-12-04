import {
  ArrowLeftRight,
  BookOpen,
  Briefcase,
  Clock,
  Moon,
  Package,
  Plus,
  Utensils,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useGameStore } from '../../../application/store/gameStore';
import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  MAX_ACTIVITY_QUEUE_LENGTH,
} from '../../../content/catalogs/gameCatalog';
import { isFeatureUnlocked } from '../../../core/discovery/discovery';
import { formatCashCents, getDiscretionaryCashCents } from '../../../core/economy/ledger';
import { canStartActivity, getActivityRequirementError } from '../../../core/engine';
import {
  computeActivityYieldPreview,
  createActivitySnapshot,
  formatActivityRateLabel,
} from '../../../core/progression/effects';
import { BottomSheet } from '../BottomSheet';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

export function AllActionsSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const futureSchemaLocked = useGameStore((s) => s.futureSchemaLocked);
  const multiTabConflict = useGameStore((s) => s.multiTabConflict);
  const cmdStartActivity = useGameStore((s) => s.cmdStartActivity);
  const cmdQueueActivity = useGameStore((s) => s.cmdQueueActivity);
  const cmdReplaceQueuedActivity = useGameStore((s) => s.cmdReplaceQueuedActivity);
  const cmdRemoveQueuedActivity = useGameStore((s) => s.cmdRemoveQueuedActivity);
  const cmdCancelDelivery = useGameStore((s) => s.cmdCancelDelivery);

  const [rateMode, setRateMode] = useState<'per_shift' | 'per_min'>('per_shift');
  const [replacingForActivityId, setReplacingForActivityId] = useState<string | null>(null);

  const studyUnlocked = isFeatureUnlocked(state, 'study_desk');
  const queueUnlocked = isFeatureUnlocked(state, 'activity_queue');
  const advancedUnlocked = isFeatureUnlocked(state, 'advanced_tracks');
  const isLocked = futureSchemaLocked || multiTabConflict;
  const isBusy = Boolean(
    state.activeActivity || (state.pendingCompetition && !state.pendingCompetition.settled),
  );
  const queueFull = state.activityQueue.length >= MAX_ACTIVITY_QUEUE_LENGTH;
  const snap = createActivitySnapshot(state);
  const spendable = getDiscretionaryCashCents(state.economy);

  const activeDeliveries = state.deliveries.filter(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );

  // Curated discovered actions only — never dump walls of locked cards!
  const workIds = ['work_courier', 'work_barista'];
  if (advancedUnlocked || !getActivityRequirementError(state, 'work_night_ledger')) {
    workIds.push('work_night_ledger');
  }
  const studyIds =
    studyUnlocked || isBusy
      ? [
          'study_fundamentals',
          ...(state.story.completedStudySessions >= 1 || advancedUnlocked
            ? ['study_pot_odds', 'study_table_notes']
            : []),
          ...(advancedUnlocked || !getActivityRequirementError(state, 'study_pressure_drills')
            ? ['study_pressure_drills']
            : []),
          ...(advancedUnlocked || !getActivityRequirementError(state, 'study_live_etiquette')
            ? ['study_live_etiquette']
            : []),
        ]
      : [];
  const recoverIds = [
    'rest_power_nap',
    'eat_home_meal',
    'rest_twilight_walk',
    ...(spendable >= 800 ? ['eat_cafe_lunch'] : []),
    ...(spendable >= 1800 && advancedUnlocked ? ['eat_balanced_bento'] : []),
  ];

  const groups: { title: string; ids: string[] }[] = [
    { title: 'Work Shifts', ids: workIds },
    ...(studyIds.length > 0 ? [{ title: 'Desk Study', ids: studyIds }] : []),
    { title: 'Rest & Meals', ids: recoverIds },
  ];

  // Single concise next-unlock teaser
  const nextLocked = Object.values(ACTIVITIES_CATALOG).find((act) =>
    Boolean(getActivityRequirementError(state, act.id)),
  );

  const handleClose = () => {
    setReplacingForActivityId(null);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title={isBusy ? 'Plan Next & Queue' : 'Room & Town Actions'}
      subtitle={
        isBusy
          ? 'Plan up to 3 follow-up actions — revalidated honestly on start'
          : 'Choose your next activity or compare efficiency'
      }
    >
      {/* Compact Efficiency Display Toggle (uses pure computeActivityYieldPreview only) */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[#9A9086]">Yield preview</span>
        <div
          role="group"
          aria-label="Yield display unit"
          className="inline-flex rounded-lg bg-[#13111B] p-0.5 border border-[#FFE8C8]/10"
        >
          <button
            type="button"
            onClick={() => setRateMode('per_shift')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
              rateMode === 'per_shift'
                ? 'bg-[#E8A449] text-[#14131A]'
                : 'text-[#B5ABA0] hover:text-[#F5EFE6]'
            }`}
          >
            Per block
          </button>
          <button
            type="button"
            onClick={() => setRateMode('per_min')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
              rateMode === 'per_min'
                ? 'bg-[#E8A449] text-[#14131A]'
                : 'text-[#B5ABA0] hover:text-[#F5EFE6]'
            }`}
          >
            Per min
          </button>
        </div>
      </div>

      {/* Explicit Replace Slot Picker when queue is full (never silently discard) */}
      {replacingForActivityId && (
        <div
          role="region"
          aria-label="Choose queue slot to replace"
          className="rounded-xl bg-[#241E30] border border-[#E8A449]/45 px-3 py-2.5 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#E8A449]">
              Replace which slot with {ACTIVITIES_CATALOG[replacingForActivityId]?.name}?
            </span>
            <button
              type="button"
              onClick={() => setReplacingForActivityId(null)}
              className="text-xs text-[#B5ABA0] hover:text-[#F5EFE6] px-1"
            >
              Cancel
            </button>
          </div>
          <div className="flex flex-col gap-1.5">
            {state.activityQueue.map((q, idx) => (
              <button
                key={q.queueId}
                type="button"
                onClick={() => {
                  cmdReplaceQueuedActivity(q.queueId, replacingForActivityId);
                  setReplacingForActivityId(null);
                }}
                className="min-h-[40px] px-3 rounded-lg bg-[#161320] hover:bg-[#1E1A2C] border border-[#FFE8C8]/12 text-xs text-[#F5EFE6] flex items-center justify-between gap-2"
              >
                <span className="truncate">
                  Slot {idx + 1}: {ACTIVITIES_CATALOG[q.activityId]?.name ?? q.activityId}
                </span>
                <span className="text-[11px] font-semibold text-[#E8A449] shrink-0">Replace</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Deliveries (if any) */}
      {activeDeliveries.length > 0 && (
        <div className="rounded-xl bg-[#13111B] border border-[#5B9BD5]/30 px-3 py-2.5 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7AB3E6]">
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Deliveries In Transit</span>
          </div>
          {activeDeliveries.map((del) => {
            const item = EQUIPMENT_CATALOG[del.itemId];
            const remMs = Math.max(0, del.arrivalAtMs - nowMs);
            const canCancel = del.status === 'ordered' && nowMs < del.dispatchAtMs && !isLocked;
            return (
              <div key={del.orderId} className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#F5EFE6] truncate">
                    {item?.name ?? del.itemId}
                  </div>
                  <div className="text-[11px] text-[#B5ABA0] font-mono-nums">
                    {del.status === 'ordered' ? 'Preparing dispatch' : 'In transit'} ·{' '}
                    {formatCountdown(remMs)}
                  </div>
                </div>
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => cmdCancelDelivery(del.orderId)}
                    className="min-h-[40px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-xs text-[#E37A74] shrink-0"
                  >
                    Refund
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Active Queue (shows prerequisites & remove control) */}
      {state.activityQueue.length > 0 && (
        <div
          data-testid="sheet-queue-list"
          className="rounded-xl bg-[#13111B] border border-[#E8A449]/25 px-3 py-2.5 flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[#E8A449]">
              Up Next ({state.activityQueue.length}/{MAX_ACTIVITY_QUEUE_LENGTH})
            </span>
            <span className="text-[#9A9086]">Auto-starts when current finishes</span>
          </div>
          {state.activityQueue.map((q, idx) => {
            const def = ACTIVITIES_CATALOG[q.activityId];
            return (
              <div key={q.queueId} className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="text-[#F5EFE6] font-medium truncate">
                    {idx + 1}. {def?.name ?? q.activityId}
                  </div>
                  {def && (
                    <div className="text-[10px] text-[#9A9086] font-mono-nums">
                      {def.durationSec}s
                      {def.minEnergy > 0 ? ` · Needs ${def.minEnergy}+ Energy` : ' · Always ready'}
                      {def.costCents > 0 ? ` · Costs ${formatCashCents(def.costCents)}` : ''}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => cmdRemoveQueuedActivity(q.queueId)}
                  aria-label={`Remove ${def?.name ?? 'activity'} from queue`}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#9A9086] hover:text-[#E37A74] disabled:opacity-40"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Discovered Action Groups */}
      {groups.map((group) => {
        const items = group.ids
          .map((id) => ACTIVITIES_CATALOG[id])
          .filter(
            (act): act is NonNullable<typeof act> =>
              Boolean(act) && !getActivityRequirementError(state, act.id),
          );
        if (items.length === 0) return null;

        return (
          <div key={group.title} className="flex flex-col gap-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9086]">
              {group.title}
            </div>
            <div className="rounded-xl bg-[#13111B] divide-y divide-[#FFE8C8]/8 overflow-hidden">
              {items.map((act) => {
                const preview = computeActivityYieldPreview(act.id, snap);
                const rateLabel = formatActivityRateLabel(act.id, snap, rateMode);
                const check = canStartActivity(state, act.id);
                const Icon =
                  act.category === 'work'
                    ? Briefcase
                    : act.category === 'study'
                      ? BookOpen
                      : act.category === 'rest'
                        ? Moon
                        : Utensils;

                return (
                  <div
                    key={act.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-[#E8A449] shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold text-[#F5EFE6] truncate">
                          {act.name}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-[#9A9086] font-mono-nums shrink-0">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {act.durationSec}s
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 mt-0.5 text-[11px] font-mono-nums">
                        {rateMode === 'per_min' ? (
                          <span className="text-[#E8A449] font-semibold">{rateLabel}</span>
                        ) : (
                          <>
                            {preview.wageCents > 0 && (
                              <span className="text-[#62BF94]">
                                +{formatCashCents(preview.wageCents)}
                              </span>
                            )}
                            {act.costCents > 0 && (
                              <span className="text-[#E37A74]">
                                -{formatCashCents(act.costCents)}
                              </span>
                            )}
                            {act.costCents === 0 &&
                              act.category !== 'work' &&
                              act.category !== 'study' && (
                                <span className="text-[#62BF94]">Free</span>
                              )}
                            {preview.skillXp > 0 && (
                              <span className="text-[#7AB3E6]">+{preview.skillXp} XP</span>
                            )}
                          </>
                        )}
                        {preview.energyDelta !== 0 &&
                          !(rateMode === 'per_min' && rateLabel.includes('Energy/min')) && (
                            <span
                              className={
                                preview.energyDelta > 0 ? 'text-[#62BF94]' : 'text-[#A89E94]'
                              }
                            >
                              {preview.energyDelta > 0
                                ? `+${preview.energyDelta}`
                                : preview.energyDelta}{' '}
                              Energy
                            </span>
                          )}
                        {preview.tiltDelta < 0 && (
                          <span className="text-[#7AB3E6]">{preview.tiltDelta} Tilt</span>
                        )}
                      </div>
                      {!isBusy && !check.allowed && check.reason && (
                        <div className="text-[11px] text-[#E37A74] mt-0.5">{check.reason}</div>
                      )}
                    </div>

                    {!isBusy ? (
                      <button
                        type="button"
                        disabled={!check.allowed || isLocked}
                        onClick={() => {
                          cmdStartActivity(act.id);
                          handleClose();
                        }}
                        aria-label={`Start ${act.name}`}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[#272336] hover:bg-[#332D47] border border-[#E8A449]/35 disabled:bg-[#221F2D] disabled:border-transparent disabled:text-[#78706A] text-[#F5EFE6] text-xs font-semibold shrink-0 transition-colors"
                      >
                        Start
                      </button>
                    ) : queueFull ? (
                      <button
                        type="button"
                        disabled={!queueUnlocked || isLocked}
                        onClick={() => setReplacingForActivityId(act.id)}
                        aria-label={`Replace a queued slot with ${act.name}`}
                        className="min-h-[44px] px-3 rounded-xl border border-[#E8A449]/35 text-xs font-semibold text-[#E8A449] hover:bg-[#272336] disabled:opacity-45 inline-flex items-center gap-1 shrink-0"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Replace</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!queueUnlocked || isLocked}
                        onClick={() => {
                          cmdQueueActivity(act.id);
                        }}
                        aria-label={`Queue ${act.name}`}
                        className="min-h-[44px] px-3 rounded-xl border border-[#FFE8C8]/15 hover:bg-[#272336] text-xs font-medium text-[#F5EFE6] disabled:opacity-45 inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Queue</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* At most ONE quiet next-unlock teaser */}
      {!studyUnlocked && !isBusy ? (
        <p className="text-[11px] text-[#9A9086]">
          Next unlock: <span className="text-[#D4C9BC]">Desk Study & Room Shop</span> — finish your
          first shift.
        </p>
      ) : nextLocked ? (
        <p className="text-[11px] text-[#9A9086]">
          Next unlock: <span className="text-[#D4C9BC]">{nextLocked.name}</span> —{' '}
          {getActivityRequirementError(state, nextLocked.id)}
        </p>
      ) : null}
    </BottomSheet>
  );
}
