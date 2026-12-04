import {
  ArrowRight,
  ListChecks,
  ShoppingBag,
  Spade,
  Square,
} from 'lucide-react';
import { useGameStore } from '../../../application/store/gameStore';
import { ACTIVITIES_CATALOG } from '../../../content/catalogs/gameCatalog';
import { isFeatureUnlocked } from '../../../core/discovery/discovery';
import { selectPrimaryRecommendation } from '../../../core/discovery/recommendation';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

export function HomeActionDock({ onOpenActions }: { onOpenActions: () => void }) {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const futureSchemaLocked = useGameStore((s) => s.futureSchemaLocked);
  const multiTabConflict = useGameStore((s) => s.multiTabConflict);
  const cmdStartActivity = useGameStore((s) => s.cmdStartActivity);
  const cmdCancelActivity = useGameStore((s) => s.cmdCancelActivity);
  const openShopFocused = useGameStore((s) => s.openShopFocused);
  const openCareerFocused = useGameStore((s) => s.openCareerFocused);
  const openCharacterFocused = useGameStore((s) => s.openCharacterFocused);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const rec = selectPrimaryRecommendation(state, nowMs, {
    futureSchemaLocked,
    multiTabConflict,
  });

  const shopUnlocked = isFeatureUnlocked(state, 'room_shop');
  const queueCount = state.activityQueue.length;

  const executeRecommendation = () => {
    const cmd = rec.command;
    if (cmd.type === 'start_activity') {
      cmdStartActivity(cmd.activityId);
    } else if (cmd.type === 'open_shop') {
      openShopFocused(cmd.focusItemId);
    } else if (cmd.type === 'open_career') {
      openCareerFocused(cmd.subTab, cmd.venueId);
    } else if (cmd.type === 'open_character') {
      openCharacterFocused(cmd.subTab ?? 'attributes');
    } else if (cmd.type === 'watch_competition') {
      setActiveTab('career');
    }
  };

  // Dedicated Active Activity Dock
  if (state.activeActivity) {
    const def = ACTIVITIES_CATALOG[state.activeActivity.activityId];
    const remMs = Math.max(0, state.activeActivity.expectedEndAtMs - nowMs);
    const pct = Math.min(
      100,
      Math.max(
        0,
        ((nowMs - state.activeActivity.startedAtMs) /
          Math.max(1, state.activeActivity.expectedEndAtMs - state.activeActivity.startedAtMs)) *
          100,
      ),
    );

    return (
      <section
        aria-label="Active activity controls"
        className="rounded-2xl bg-[#1B1826] border border-[#FFE8C8]/12 p-3.5 flex flex-col gap-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#E8A449]">
              {def?.category === 'work' ? 'Out on shift' : 'In progress'}
            </div>
            <div className="text-sm font-bold text-[#F5EFE6] truncate">
              {def?.name ?? 'Activity'}
            </div>
          </div>
          <div className="text-right font-mono-nums shrink-0">
            <div className="text-sm font-bold text-[#F5EFE6]">{formatCountdown(remMs)}</div>
            <div className="text-[11px] text-[#9A9086]">
              Unit {state.activeActivity.awardedUnits}/{state.activeActivity.totalUnits}
            </div>
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-[#2A2638] overflow-hidden">
          <div
            className="h-full bg-[#E8A449] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cmdCancelActivity}
            className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#FFE8C8]/15 text-xs font-semibold text-[#F5EFE6] hover:bg-[#262234] inline-flex items-center justify-center gap-1.5"
          >
            <Square className="w-3.5 h-3.5 text-[#E37A74]" aria-hidden="true" />
            <span>Stop Early</span>
          </button>
          <button
            type="button"
            onClick={onOpenActions}
            className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#252134] hover:bg-[#2F2A42] text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5"
          >
            <ListChecks className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
            <span>{queueCount > 0 ? `Actions (${queueCount} queued)` : 'Actions'}</span>
          </button>
        </div>
      </section>
    );
  }

  // Dedicated Active Competition Dock
  const pendingComp =
    state.pendingCompetition && !state.pendingCompetition.settled ? state.pendingCompetition : null;
  if (pendingComp) {
    return (
      <section
        aria-label="Live poker session controls"
        className="rounded-2xl bg-[#1B1826] border border-[#E8A449]/30 p-3.5 flex flex-col gap-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#E8A449]">{rec.contextLabel}</div>
            <div className="text-sm font-bold text-[#F5EFE6] truncate">{rec.title}</div>
          </div>
          <div className="text-xs font-mono-nums text-[#B5ABA0] shrink-0">{rec.metaLine}</div>
        </div>
        <button
          type="button"
          onClick={executeRecommendation}
          className="w-full min-h-[48px] px-4 rounded-xl bg-[#E8A449] hover:bg-[#F2B560] text-[#14131A] text-sm font-bold inline-flex items-center justify-center gap-2"
        >
          <Spade className="w-4 h-4" aria-hidden="true" />
          <span>Watch Table</span>
        </button>
      </section>
    );
  }

  // Standard Idle / Ready Action Dock: ONE clear primary CTA + at most 2 quiet secondary buttons
  const primaryDisabled = rec.command.type === 'none';

  return (
    <section
      aria-label="Recommended next action"
      data-testid="home-action-dock"
      className="rounded-2xl bg-[#1B1826] border border-[#FFE8C8]/12 p-3.5 flex flex-col gap-2.5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-[#B5ABA0] truncate">{rec.contextLabel}</span>
        <span className="text-[11px] font-mono-nums text-[#E8A449] shrink-0 whitespace-nowrap">
          {rec.metaLine}
        </span>
      </div>

      <button
        type="button"
        disabled={primaryDisabled}
        onClick={executeRecommendation}
        data-testid="primary-action-cta"
        className="w-full min-h-[48px] px-4 rounded-xl bg-[#E8A449] hover:bg-[#F2B560] active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed text-[#14131A] text-sm font-bold flex items-center justify-between gap-2 transition-all shadow-[0_6px_20px_rgba(232,164,73,0.18)]"
      >
        <span className="truncate">{rec.ctaLabel}</span>
        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
      </button>

      {rec.reason && (
        <p className="text-[11px] text-[#9A9086] leading-snug">{rec.reason}</p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenActions}
          data-testid="open-actions-sheet"
          className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#242032] hover:bg-[#2D2840] text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <ListChecks className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
          <span>{queueCount > 0 ? `Actions (${queueCount})` : 'Actions'}</span>
        </button>

        {shopUnlocked && rec.command.type !== 'open_shop' && (
          <button
            type="button"
            onClick={() => openShopFocused()}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/12 hover:bg-[#242032] text-xs font-semibold text-[#E8A449] inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Room Shop</span>
          </button>
        )}
      </div>
    </section>
  );
}
