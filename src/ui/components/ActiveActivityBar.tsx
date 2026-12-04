import { Eye, Home as HomeIcon, MapPin, Spade, Square } from 'lucide-react';
import { useGameStore } from '../../application/store/gameStore';
import { VENUES_CATALOG } from '../../content/catalogs/gameCatalog';
import { formatCashCents } from '../../core/economy/ledger';
import { getActiveActivityProgressMetrics } from '../../core/engine';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

/**
 * Compact persistent progress strip rendered across Home, World, Career, and Character (G04-A2).
 * Shows real units, credited-so-far vs expected total, location, camera toggle / watch action,
 * and a quiet secondary Stop control with honest completed-unit credit.
 */
export function ActiveActivityBar() {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const activeTab = useGameStore((s) => s.activeTab);
  const roomCameraMode = useGameStore((s) => s.roomCameraMode);
  const futureSchemaLocked = useGameStore((s) => s.futureSchemaLocked);
  const multiTabConflict = useGameStore((s) => s.multiTabConflict);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const setRoomCameraMode = useGameStore((s) => s.setRoomCameraMode);
  const cmdCancelActivity = useGameStore((s) => s.cmdCancelActivity);

  const pendingComp =
    state.pendingCompetition && !state.pendingCompetition.settled
      ? state.pendingCompetition
      : null;

  const metrics = getActiveActivityProgressMetrics(state, nowMs);

  if (!metrics && !pendingComp) {
    return null;
  }

  // Active Competition Strip (when browsing Home / World / Character during a table session)
  if (pendingComp && !metrics) {
    const venue = VENUES_CATALOG[pendingComp.venueId];
    const totalMs = Math.max(1, pendingComp.expectedEndAtMs - pendingComp.startedAtMs);
    const remMs = Math.max(0, pendingComp.expectedEndAtMs - nowMs);
    const pct = Math.min(100, Math.round(((totalMs - remMs) / totalMs) * 100));
    const isLive = pendingComp.result.environment === 'live';

    return (
      <div
        role="region"
        aria-label="Active poker session progress"
        data-testid="active-activity-bar"
        className="bg-[#1A1626] border-b border-[#E8A449]/30 px-3 py-1.5 flex flex-col gap-1"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#F5EFE6]">
              <Spade className="w-3.5 h-3.5 text-[#E8A449] shrink-0" aria-hidden="true" />
              <span className="truncate">{venue?.name ?? 'Poker Session'}</span>
              <span className="font-mono-nums text-[#E8A449] shrink-0">
                {formatCountdown(remMs)}
              </span>
            </div>
            <div className="text-[11px] text-[#B5ABA0] font-mono-nums flex items-center gap-1.5 truncate">
              <span>{isLive ? 'Live Club' : 'Online Table'}</span>
              <span>·</span>
              {pendingComp.accountingType === 'cash' ? (
                <span>{formatCashCents(pendingComp.committedBudgetCents)} on table</span>
              ) : (
                <span className="text-[#62BF94]">$0 Practice</span>
              )}
            </div>
          </div>

          {activeTab !== 'career' ? (
            <button
              type="button"
              onClick={() => setActiveTab('career')}
              className="min-h-[32px] px-2.5 rounded-lg bg-[#E8A449] text-[#14131A] text-xs font-bold shrink-0"
            >
              Watch
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="min-h-[32px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-xs font-semibold text-[#F5EFE6] hover:bg-[#262234] inline-flex items-center gap-1 shrink-0"
            >
              <HomeIcon className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
              <span>Room</span>
            </button>
          )}
        </div>
        <div className="h-1 w-full rounded-full bg-[#2A2638] overflow-hidden">
          <div
            className="h-full bg-[#E8A449] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  if (!metrics) return null;

  const isLocked = futureSchemaLocked || multiTabConflict;
  const rewardSummary =
    metrics.expectedTotalCashCents > 0
      ? `${formatCashCents(metrics.creditedCashCents)}/${formatCashCents(metrics.expectedTotalCashCents)}`
      : metrics.expectedTotalSkillXp > 0
        ? `+${metrics.creditedSkillXp}/+${metrics.expectedTotalSkillXp} XP`
        : metrics.expectedEnergyDelta > 0
          ? `+${metrics.expectedEnergyDelta} Energy`
          : metrics.expectedHungerDelta > 0
            ? `+${metrics.expectedHungerDelta} Full`
            : `Unit ${metrics.awardedUnits}/${metrics.totalUnits}`;

  return (
    <div
      role="region"
      aria-label="Active activity progress"
      data-testid="active-activity-bar"
      className="bg-[#1A1726] border-b border-[#FFE8C8]/12 px-3 py-1.5 flex flex-col gap-1"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#F5EFE6]">
            <span className="w-2 h-2 rounded-full bg-[#E8A449] shrink-0" aria-hidden="true" />
            <span className="truncate">{metrics.name}</span>
            <span className="font-mono-nums text-[#E8A449] shrink-0">
              {formatCountdown(metrics.remainingMs)}
            </span>
          </div>
          <div className="text-[11px] text-[#B5ABA0] font-mono-nums flex items-center gap-1.5 truncate">
            <span className="inline-flex items-center gap-0.5 text-[#D6CDC2] truncate">
              <MapPin className="w-3 h-3 text-[#E8A449] shrink-0" aria-hidden="true" />
              <span className="truncate">{metrics.locationLabel}</span>
            </span>
            <span className="shrink-0">·</span>
            <span className="shrink-0">
              {metrics.awardedUnits}/{metrics.totalUnits}
            </span>
            <span className="shrink-0">·</span>
            <span className="text-[#62BF94] shrink-0">{rewardSummary}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {metrics.isOffHome && activeTab === 'home' && (
            <button
              type="button"
              onClick={() =>
                setRoomCameraMode(roomCameraMode === 'room' ? 'follow' : 'room')
              }
              data-testid="camera-mode-toggle"
              aria-label={
                roomCameraMode === 'room'
                  ? `Follow ${state.heroName} to ${metrics.locationLabel}`
                  : 'Return camera to your room'
              }
              className="min-h-[32px] px-2 rounded-lg bg-[#252134] hover:bg-[#302A42] border border-[#E8A449]/35 text-[11px] font-semibold text-[#F5EFE6] inline-flex items-center gap-1"
            >
              {roomCameraMode === 'room' ? (
                <>
                  <Eye className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
                  <span>Follow</span>
                </>
              ) : (
                <>
                  <HomeIcon className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
                  <span>My Room</span>
                </>
              )}
            </button>
          )}

          {activeTab !== 'home' && (
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              aria-label="Go to your room"
              className="min-h-[32px] px-2 rounded-lg bg-[#252134] hover:bg-[#302A42] text-[11px] font-semibold text-[#F5EFE6] inline-flex items-center gap-1"
            >
              <HomeIcon className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
              <span>Room</span>
            </button>
          )}

          <button
            type="button"
            disabled={isLocked}
            onClick={cmdCancelActivity}
            aria-label={`Stop ${metrics.name} early and keep completed units`}
            title="Stop early (keeps completed units)"
            className="min-h-[32px] px-2 rounded-lg border border-[#FFE8C8]/14 hover:bg-[#2A2029] disabled:opacity-45 text-[11px] font-semibold text-[#D4C9BC] inline-flex items-center gap-1"
          >
            <Square className="w-3 h-3 text-[#E37A74]" aria-hidden="true" />
            <span>Stop</span>
          </button>
        </div>
      </div>

      <div className="h-1 w-full rounded-full bg-[#2A2638] overflow-hidden">
        <div
          className="h-full bg-[#E8A449] transition-all duration-300"
          style={{ width: `${metrics.progressPct}%` }}
        />
      </div>
    </div>
  );
}
