import {
  ArrowRight,
  CalendarClock,
  ListChecks,
  ShoppingBag,
  Spade,
  Target,
  X,
} from 'lucide-react';
import { useGameStore } from '../../../application/store/gameStore';
import {
  ACTIVITIES_CATALOG,
  MAX_ACTIVITY_QUEUE_LENGTH,
} from '../../../content/catalogs/gameCatalog';
import {
  selectBusyManagementRecommendation,
  selectPrimaryRecommendation,
  type BusyManagementCommand,
} from '../../../core/discovery/recommendation';
import { getNextImprovementPreview } from '../../../core/progression/effects';

export function HomeActionDock({
  onOpenActions,
  onOpenUpgrade,
  onOpenGoals,
  onOpenFieldNotes,
}: {
  onOpenActions: () => void;
  onOpenUpgrade: () => void;
  onOpenGoals: () => void;
  onOpenFieldNotes: () => void;
}) {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const futureSchemaLocked = useGameStore((s) => s.futureSchemaLocked);
  const multiTabConflict = useGameStore((s) => s.multiTabConflict);
  const cmdStartActivity = useGameStore((s) => s.cmdStartActivity);
  const cmdRemoveQueuedActivity = useGameStore((s) => s.cmdRemoveQueuedActivity);
  const openShopFocused = useGameStore((s) => s.openShopFocused);
  const openCareerFocused = useGameStore((s) => s.openCareerFocused);
  const openCharacterFocused = useGameStore((s) => s.openCharacterFocused);
  const openReplay = useGameStore((s) => s.openReplay);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const opts = { futureSchemaLocked, multiTabConflict };
  const rec = selectPrimaryRecommendation(state, nowMs, opts);
  const busyRec = selectBusyManagementRecommendation(state, nowMs, opts);
  const nextImprovement = getNextImprovementPreview(state);
  const queueCount = state.activityQueue.length;
  const isLocked = futureSchemaLocked || multiTabConflict;

  const executePrimaryRecommendation = () => {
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

  const executeBusyCommand = (cmd: BusyManagementCommand) => {
    if (cmd.type === 'open_plan') {
      onOpenActions();
    } else if (cmd.type === 'open_upgrade') {
      onOpenUpgrade();
    } else if (cmd.type === 'open_goals') {
      onOpenGoals();
    } else if (cmd.type === 'open_field_notes') {
      onOpenFieldNotes();
    } else if (cmd.type === 'open_character') {
      openCharacterFocused(cmd.subTab);
    } else if (cmd.type === 'review_last_match' && state.lastCompletedCompetition) {
      openReplay(state.lastCompletedCompetition);
    } else if (cmd.type === 'watch_competition') {
      setActiveTab('career');
    }
  };

  const pendingComp =
    state.pendingCompetition && !state.pendingCompetition.settled
      ? state.pendingCompetition
      : null;

  // Active Management Dock while Alex is working, studying, resting, eating, or competing (G04-A2/A3)
  if (state.activeActivity || pendingComp) {
    const primaryBusy = busyRec.primary;

    return (
      <section
        aria-label="Manage while busy"
        data-testid="home-busy-dock"
        className="rounded-2xl bg-[#1B1826] border border-[#FFE8C8]/12 p-3.5 flex flex-col gap-2.5"
      >
        {/* Visible Up-Next Queue Strip directly on Home (compact 1-line when empty) */}
        {state.activeActivity && (
          <div
            data-testid="home-queue-strip"
            className="rounded-xl bg-[#13111B] border border-[#FFE8C8]/10 px-3 py-1.5 flex flex-col gap-1"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#E8A449] truncate">
                <CalendarClock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Up Next ({queueCount}/{MAX_ACTIVITY_QUEUE_LENGTH})
                </span>
                {queueCount === 0 && (
                  <span className="text-[#9A9086] font-normal truncate">· Auto-chains next</span>
                )}
              </span>
              <button
                type="button"
                onClick={onOpenActions}
                className="text-[#D4C9BC] hover:text-[#F5EFE6] font-semibold shrink-0"
              >
                {queueCount > 0 ? 'Edit' : '+ Queue'}
              </button>
            </div>

            {queueCount > 0 && (
              <div className="flex flex-col gap-0.5">
                {state.activityQueue.map((q, idx) => {
                  const qDef = ACTIVITIES_CATALOG[q.activityId];
                  return (
                    <div
                      key={q.queueId}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-[#F5EFE6] truncate">
                        {idx + 1}. {qDef?.name ?? q.activityId}
                        {qDef ? (
                          <span className="text-[#9A9086] font-mono-nums ml-1.5">
                            {qDef.durationSec}s
                          </span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => cmdRemoveQueuedActivity(q.queueId)}
                        aria-label={`Remove ${qDef?.name ?? 'queued activity'}`}
                        className="min-w-[26px] min-h-[26px] flex items-center justify-center text-[#9A9086] hover:text-[#E37A74] disabled:opacity-40"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ONE dominant contextual management CTA */}
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-[#B5ABA0] truncate">
            {pendingComp ? 'Session live · manage meanwhile' : 'While Alex is busy'}
          </span>
          <span className="text-[11px] font-mono-nums text-[#E8A449] shrink-0 whitespace-nowrap">
            {primaryBusy.metaLine}
          </span>
        </div>

        <button
          type="button"
          onClick={() => executeBusyCommand(primaryBusy.command)}
          data-testid="busy-primary-cta"
          className="w-full min-h-[48px] px-4 rounded-xl bg-[#E8A449] hover:bg-[#F2B560] active:scale-[0.99] text-[#14131A] text-sm font-bold flex items-center justify-between gap-2 transition-all shadow-[0_6px_20px_rgba(232,164,73,0.18)]"
        >
          <span className="truncate inline-flex items-center gap-2">
            {primaryBusy.command.type === 'watch_competition' && (
              <Spade className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{primaryBusy.ctaLabel}</span>
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>

        {/* Up to 3 compact, differentiated secondary management affordances (zero More Actions funnel) */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onOpenActions}
            data-testid="home-plan-btn"
            className="min-h-[44px] px-2.5 rounded-xl bg-[#242032] hover:bg-[#2E2942] text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <CalendarClock className="w-3.5 h-3.5 text-[#E8A449] shrink-0" aria-hidden="true" />
            <span className="truncate">{queueCount > 0 ? `Plan (${queueCount})` : 'Plan'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenUpgrade}
            data-testid="home-upgrade-btn"
            className="min-h-[44px] px-2.5 rounded-xl bg-[#242032] hover:bg-[#2E2942] border border-[#FFE8C8]/10 text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#E8A449] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {nextImprovement?.canOrderNow ? 'Upgrade!' : 'Upgrade'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenGoals}
            data-testid="home-goals-btn"
            className="min-h-[44px] px-2.5 rounded-xl bg-[#242032] hover:bg-[#2E2942] border border-[#FFE8C8]/10 text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Target className="w-3.5 h-3.5 text-[#62BF94] shrink-0" aria-hidden="true" />
            <span className="truncate">Goals</span>
          </button>
        </div>
      </section>
    );
  }

  // Standard Idle / Ready Action Dock: ONE clear primary CTA + 3 compact direct affordances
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
        onClick={executePrimaryRecommendation}
        data-testid="primary-action-cta"
        className="w-full min-h-[48px] px-4 rounded-xl bg-[#E8A449] hover:bg-[#F2B560] active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed text-[#14131A] text-sm font-bold flex items-center justify-between gap-2 transition-all shadow-[0_6px_20px_rgba(232,164,73,0.18)]"
      >
        <span className="truncate">{rec.ctaLabel}</span>
        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
      </button>

      {rec.reason && <p className="text-[11px] text-[#9A9086] leading-snug">{rec.reason}</p>}

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onOpenActions}
          data-testid="open-actions-sheet"
          className="min-h-[44px] px-2.5 rounded-xl bg-[#242032] hover:bg-[#2D2840] text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <ListChecks className="w-3.5 h-3.5 text-[#E8A449] shrink-0" aria-hidden="true" />
          <span className="truncate">{queueCount > 0 ? `Actions (${queueCount})` : 'Actions'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenUpgrade}
          data-testid="home-upgrade-btn"
          className="min-h-[44px] px-2.5 rounded-xl bg-[#242032] hover:bg-[#2D2840] border border-[#FFE8C8]/10 text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <ShoppingBag className="w-3.5 h-3.5 text-[#E8A449] shrink-0" aria-hidden="true" />
          <span className="truncate">
            {nextImprovement?.canOrderNow ? 'Upgrade!' : 'Upgrade'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenGoals}
          data-testid="home-goals-btn"
          className="min-h-[44px] px-2.5 rounded-xl bg-[#242032] hover:bg-[#2D2840] border border-[#FFE8C8]/10 text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <Target className="w-3.5 h-3.5 text-[#62BF94] shrink-0" aria-hidden="true" />
          <span className="truncate">Goals</span>
        </button>
      </div>
    </section>
  );
}
