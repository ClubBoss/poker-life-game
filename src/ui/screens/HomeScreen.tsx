import {
  AlertTriangle,
  BatteryCharging,
  ChevronRight,
  Flame,
  Package,
  Utensils,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  NPC_CATALOG,
} from '../../content/catalogs/gameCatalog';
import {
  isFeatureUnlocked,
  selectActiveDiscoveryMoment,
} from '../../core/discovery/discovery';
import { formatCashCents } from '../../core/economy/ledger';
import { getFormSummary } from '../../core/needs/needs';
import { gameBridge, type RoomHotspotId } from '../../game/bridge/gameBridge';
import { NpcPortrait } from '../components/NpcPortrait';
import { PhaserCanvasHost } from '../components/PhaserCanvasHost';
import { AllActionsSheet } from '../components/home/AllActionsSheet';
import { ConditionSheet } from '../components/home/ConditionSheet';
import { HomeActionDock } from '../components/home/HomeActionDock';
import { RoomObjectSheet } from '../components/home/RoomObjectSheet';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

type ActiveHomeSheet =
  | null
  | { type: 'actions' }
  | { type: 'condition' }
  | { type: 'hotspot'; hotspot: RoomHotspotId };

export function HomeScreen() {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const lastCompletionFeedback = useGameStore((s) => s.lastCompletionFeedback);
  const clearCompletionFeedback = useGameStore((s) => s.clearCompletionFeedback);
  const cmdDismissDiscoveryHint = useGameStore((s) => s.cmdDismissDiscoveryHint);
  const dismissOfflineSummary = useGameStore((s) => s.dismissOfflineSummary);
  const recordHomeRendered = useGameStore((s) => s.recordHomeRendered);

  const [activeSheet, setActiveSheet] = useState<ActiveHomeSheet>(null);

  useEffect(() => {
    recordHomeRendered();
  }, [recordHomeRendered]);

  // Direct taps inside the Phaser isometric room canvas open a single contextual bottom sheet
  useEffect(() => {
    return gameBridge.subscribeHotspotSelect((hotspot) => {
      setActiveSheet({ type: 'hotspot', hotspot });
    });
  }, []);

  const hasBottomNav =
    isFeatureUnlocked(state, 'room_shop') ||
    isFeatureUnlocked(state, 'poker_practice') ||
    isFeatureUnlocked(state, 'character_stats');

  const activeDeliveries = state.deliveries.filter(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );
  const firstDelivery = activeDeliveries[0] ?? null;

  const hasOfflineSummary = Boolean(state.offlineSummary && !state.offlineSummary.acknowledged);
  const discoveryMoment = hasOfflineSummary ? null : selectActiveDiscoveryMoment(state);

  const showRecentFeedback =
    lastCompletionFeedback && nowMs - lastCompletionFeedback.timestampMs < 10_000;

  const form = getFormSummary(state.needs);
  const energyLow = state.needs.energy < 25;
  const hungerLow = state.needs.hunger < 25;
  const tiltHigh = state.needs.tilt >= 40;

  return (
    <div className={`flex flex-col gap-2.5 ${hasBottomNav ? 'pb-20' : 'pb-4'}`}>
      {/* Coalesced Offline Return Summary (only shown after meaningful absence) */}
      {hasOfflineSummary && state.offlineSummary && (
        <section
          aria-label="Away progress summary"
          className="rounded-2xl bg-[#201C2C] border border-[#E8A449]/35 px-3.5 py-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#F5EFE6]">While You Were Away</h2>
              <p className="text-[11px] text-[#B5ABA0] font-mono-nums">
                {formatCountdown(state.offlineSummary.clampedElapsedMs)} credited automatically
              </p>
            </div>
            <button
              type="button"
              onClick={dismissOfflineSummary}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#E8A449] text-[#14131A] text-xs font-bold shrink-0"
            >
              Continue
            </button>
          </div>
          {state.offlineSummary.completedActions.length > 0 && (
            <div className="text-xs text-[#F5EFE6] font-mono-nums flex flex-wrap gap-x-3 gap-y-1">
              {state.offlineSummary.completedActions.map((a, idx) => (
                <span key={idx}>
                  {ACTIVITIES_CATALOG[a.activityId]?.name ?? a.activityId}
                  {a.cashEarnedCents > 0 ? ` +${formatCashCents(a.cashEarnedCents)}` : ''}
                </span>
              ))}
            </div>
          )}
          {state.offlineSummary.deliveredItemIds.length > 0 && (
            <div className="text-xs text-[#62BF94]">
              Installed:{' '}
              {state.offlineSummary.deliveredItemIds
                .map((id) => EQUIPMENT_CATALOG[id]?.name ?? id)
                .join(', ')}
            </div>
          )}
        </section>
      )}

      {/* Living Room Hero Centerpiece */}
      <section aria-label="Smalltown room scene" className="flex flex-col gap-2">
        <div className="relative rounded-2xl overflow-hidden border border-[#FFE8C8]/12 bg-[#14111D] shadow-[0_14px_36px_rgba(0,0,0,0.42)]">
          <PhaserCanvasHost mode="room" testId="home-room-canvas" className="rounded-none" />

          {/* Minimal Diegetic Delivery Chip (only visible when an order is actually in transit) */}
          {firstDelivery && (
            <button
              type="button"
              onClick={() => setActiveSheet({ type: 'actions' })}
              className="absolute top-2.5 left-2.5 min-h-[36px] px-2.5 py-1 rounded-xl bg-[#14111D]/94 border border-[#5B9BD5]/45 text-[11px] font-medium text-[#E5F0FA] inline-flex items-center gap-1.5"
            >
              <Package className="w-3.5 h-3.5 text-[#7AB3E6] shrink-0" aria-hidden="true" />
              <span className="truncate max-w-[160px]">
                {EQUIPMENT_CATALOG[firstDelivery.itemId]?.name ?? 'Parcel'}
              </span>
              <span className="font-mono-nums text-[#7AB3E6] shrink-0">
                {formatCountdown(firstDelivery.arrivalAtMs - nowMs)}
              </span>
            </button>
          )}

          {/* Integrated Completion Reward Strip (replaces duplicate toast on Home) */}
          {showRecentFeedback && lastCompletionFeedback && (
            <div
              role="status"
              aria-live="polite"
              aria-label="Recent completion reward"
              className="px-3 py-2 bg-[#182420] border-t border-[#4EA87E]/30 flex items-center justify-between gap-2 text-xs"
            >
              <span className="text-[#F5EFE6] font-medium truncate">
                {lastCompletionFeedback.activityName} complete
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-nums font-semibold text-[#62BF94] whitespace-nowrap">
                  {lastCompletionFeedback.cashDeltaCents > 0
                    ? `+${formatCashCents(lastCompletionFeedback.cashDeltaCents)} · `
                    : ''}
                  +{lastCompletionFeedback.careerXpDelta} XP
                </span>
                <button
                  type="button"
                  onClick={clearCompletionFeedback}
                  aria-label="Dismiss completion summary"
                  className="text-[#9A9086] hover:text-[#F5EFE6] p-1"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Single Compact Condition Strip (tap to inspect all 5 needs & free recovery) */}
        <button
          type="button"
          onClick={() => setActiveSheet({ type: 'condition' })}
          aria-label={`Condition summary: ${form.label}. Energy ${state.needs.energy}, Fullness ${state.needs.hunger}, Tilt ${state.needs.tilt}. Tap for details.`}
          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1A1824] hover:bg-[#221F30] border border-[#FFE8C8]/10 flex items-center justify-between gap-2 text-xs transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0 font-mono-nums">
            <span
              className={`inline-flex items-center gap-1 whitespace-nowrap ${
                energyLow ? 'text-[#E37A74] font-semibold' : 'text-[#F5EFE6]'
              }`}
            >
              {energyLow ? (
                <AlertTriangle className="w-3.5 h-3.5 text-[#E37A74]" aria-hidden="true" />
              ) : (
                <BatteryCharging className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
              )}
              <span>{state.needs.energy}</span>
            </span>

            <span
              className={`inline-flex items-center gap-1 whitespace-nowrap ${
                hungerLow ? 'text-[#E37A74] font-semibold' : 'text-[#D6CDC2]'
              }`}
            >
              <Utensils className="w-3.5 h-3.5 text-[#4EA87E]" aria-hidden="true" />
              <span>{state.needs.hunger}</span>
            </span>

            {tiltHigh && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-[#E37A74] font-semibold">
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tilt {state.needs.tilt}</span>
              </span>
            )}
          </div>

          <span className="inline-flex items-center gap-1 text-[#B5ABA0] shrink-0 whitespace-nowrap">
            <span
              className={
                form.tone === 'strained'
                  ? 'text-[#E37A74] font-semibold'
                  : form.tone === 'good'
                    ? 'text-[#62BF94] font-medium'
                    : 'text-[#C2B8AC]'
              }
            >
              {form.label}
            </span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </button>
      </section>

      {/* At Most ONE Non-Blocking, Dismissible Discovery Note */}
      {discoveryMoment && (
        <section
          aria-label="Mentor tip"
          className="rounded-xl bg-[#1E1A2A] border border-[#E8A449]/25 px-3 py-2.5 flex items-center gap-2.5"
        >
          {NPC_CATALOG.npc_sal && (
            <div className="shrink-0">
              <NpcPortrait npc={NPC_CATALOG.npc_sal} size="sm" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#E8A449] truncate">
              {discoveryMoment.title}
            </div>
            <p className="text-xs text-[#D4C9BC] leading-snug mt-0.5">{discoveryMoment.body}</p>
          </div>
          <button
            type="button"
            onClick={() => cmdDismissDiscoveryHint(discoveryMoment.id)}
            className="min-h-[44px] px-2.5 rounded-lg text-xs font-semibold text-[#E8A449] hover:bg-[#2A243A] shrink-0 whitespace-nowrap"
          >
            Got it
          </button>
        </section>
      )}

      {/* Thumb-Reachable Single Primary Recommendation Dock */}
      <HomeActionDock onOpenActions={() => setActiveSheet({ type: 'actions' })} />

      {/* Contextual Bottom Sheets (strictly max one open at a time) */}
      <AllActionsSheet
        open={activeSheet?.type === 'actions'}
        onClose={() => setActiveSheet(null)}
      />
      <ConditionSheet
        open={activeSheet?.type === 'condition'}
        onClose={() => setActiveSheet(null)}
      />
      <RoomObjectSheet
        hotspot={activeSheet?.type === 'hotspot' ? activeSheet.hotspot : null}
        onClose={() => setActiveSheet(null)}
      />
    </div>
  );
}
