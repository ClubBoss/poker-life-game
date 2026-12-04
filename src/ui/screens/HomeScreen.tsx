import {
  BatteryCharging,
  BookOpen,
  Brain,
  Briefcase,
  Clock,
  Flame,
  Moon,
  Package,
  Plus,
  ShoppingBag,
  Smile,
  Spade,
  Utensils,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  VENUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import { formatCashCents } from '../../core/economy/ledger';
import { canStartActivity, getActiveChapterGoal } from '../../core/engine';
import {
  computeActivityYieldPreview,
  createActivitySnapshot,
} from '../../core/progression/effects';
import type { NeedId } from '../../core/types';
import { PhaserCanvasHost } from '../components/PhaserCanvasHost';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

const NEED_META: {
  id: NeedId;
  labelKey: string;
  color: string;
  Icon: typeof BatteryCharging;
  help: string;
}[] = [
  {
    id: 'energy',
    labelKey: 'need.energy',
    color: '#E8A449',
    Icon: BatteryCharging,
    help: 'Spent during shifts, study, and matches. Rest on your bed to recover fast.',
  },
  {
    id: 'hunger',
    labelKey: 'need.hunger',
    color: '#4EA87E',
    Icon: Utensils,
    help: 'Fullness keeps Mood and Energy steady. Pantry Noodles are always free.',
  },
  {
    id: 'mood',
    labelKey: 'need.mood',
    color: '#D48A94',
    Icon: Smile,
    help: 'Good Mood cushions Tilt during rough poker runs.',
  },
  {
    id: 'focus',
    labelKey: 'need.focus',
    color: '#5B9BD5',
    Icon: Brain,
    help: 'Sharp Focus improves table reads and decision discipline.',
  },
  {
    id: 'tilt',
    labelKey: 'need.tilt',
    color: '#D95F59',
    Icon: Flame,
    help: 'Lower is better. High Tilt causes loose plays; rest or study calmly to cool off.',
  },
];

export function HomeScreen() {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const lastCompletionFeedback = useGameStore((s) => s.lastCompletionFeedback);
  const cmdStartActivity = useGameStore((s) => s.cmdStartActivity);
  const cmdQueueActivity = useGameStore((s) => s.cmdQueueActivity);
  const cmdRemoveQueuedActivity = useGameStore((s) => s.cmdRemoveQueuedActivity);
  const cmdCancelActivity = useGameStore((s) => s.cmdCancelActivity);
  const cmdCancelDelivery = useGameStore((s) => s.cmdCancelDelivery);
  const dismissMentorIntro = useGameStore((s) => s.dismissMentorIntro);
  const dismissOfflineSummary = useGameStore((s) => s.dismissOfflineSummary);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const setWorldSubTab = useGameStore((s) => s.setWorldSubTab);

  const [actionFilter, setActionFilter] = useState<'all' | 'work' | 'study' | 'recover'>('all');
  const [inspectedNeed, setInspectedNeed] = useState<NeedId | null>(null);

  const activeGoal = getActiveChapterGoal(state);
  const activeDeliveries = state.deliveries.filter(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );
  const liveSnapshot = createActivitySnapshot(state);

  const allActivities = Object.values(ACTIVITIES_CATALOG).filter((act) => {
    if (actionFilter === 'work') return act.category === 'work';
    if (actionFilter === 'study') return act.category === 'study';
    if (actionFilter === 'recover') return act.category === 'rest' || act.category === 'eat';
    return true;
  });

  const activeDef = state.activeActivity
    ? ACTIVITIES_CATALOG[state.activeActivity.activityId]
    : null;
  const activeRemainingMs = state.activeActivity
    ? Math.max(0, state.activeActivity.expectedEndAtMs - nowMs)
    : 0;
  const activeProgressPct = state.activeActivity
    ? Math.min(
        100,
        Math.max(
          0,
          ((nowMs - state.activeActivity.startedAtMs) /
            Math.max(1, state.activeActivity.expectedEndAtMs - state.activeActivity.startedAtMs)) *
            100,
        ),
      )
    : 0;

  const openShop = () => {
    setWorldSubTab('shop');
    setActiveTab('world');
  };

  const pendingComp =
    state.pendingCompetition && !state.pendingCompetition.settled ? state.pendingCompetition : null;

  const sceneStatusLine = pendingComp
    ? `${pendingComp.result.environment === 'live' ? 'At Live Club' : 'Online Table'} · ${
        VENUES_CATALOG[pendingComp.venueId]?.name ?? 'Match'
      }`
    : activeDef
      ? activeDef.category === 'work'
        ? `Out on Shift · ${activeDef.name}`
        : `${activeDef.name}`
      : 'Smalltown Room · Ready';

  const inspectedMeta = inspectedNeed
    ? NEED_META.find((m) => m.id === inspectedNeed) ?? null
    : null;

  const showRecentFeedback =
    lastCompletionFeedback && nowMs - lastCompletionFeedback.timestampMs < 14_000;

  return (
    <div className="flex flex-col gap-3 pb-24">
      {/* Offline Return Summary (informational only, rewards already applied) */}
      {state.offlineSummary && !state.offlineSummary.acknowledged && (
        <section
          aria-label="Away progress summary"
          className="rounded-xl bg-[#221E2E] border border-[#E8A449]/35 px-3.5 py-2.5 flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#F5EFE6]">While You Were Away</h2>
            <button
              type="button"
              onClick={dismissOfflineSummary}
              className="min-h-[36px] px-2.5 text-xs font-semibold text-[#E8A449] hover:text-[#F5EFE6]"
            >
              Close
            </button>
          </div>
          <p className="text-xs text-[#B5ABA0]">
            Elapsed: {formatCountdown(state.offlineSummary.clampedElapsedMs)}. All completed units
            were credited automatically.
          </p>
          {state.offlineSummary.completedActions.length > 0 && (
            <ul className="text-xs text-[#F5EFE6] space-y-0.5 font-mono-nums">
              {state.offlineSummary.completedActions.map((a, idx) => (
                <li key={idx}>
                  {ACTIVITIES_CATALOG[a.activityId]?.name ?? a.activityId}: +
                  {formatCashCents(a.cashEarnedCents)} · +{a.careerXp} XP
                </li>
              ))}
            </ul>
          )}
          {state.offlineSummary.deliveredItemIds.length > 0 && (
            <p className="text-xs text-[#62BF94]">
              Installed:{' '}
              {state.offlineSummary.deliveredItemIds
                .map((id) => EQUIPMENT_CATALOG[id]?.name ?? id)
                .join(', ')}
            </p>
          )}
        </section>
      )}

      {/* Living Room Hero Frame + Attached Diegetic Status & Active Action HUD */}
      <section aria-label="Smalltown room scene" className="flex flex-col gap-2">
        <div className="rounded-2xl overflow-hidden border border-[#FFE8C8]/14 bg-[#14121C] shadow-[0_12px_32px_rgba(0,0,0,0.35)]">
          <PhaserCanvasHost mode="room" testId="home-room-canvas" className="rounded-none" />

          {/* Integrated Room HUD Bar */}
          <div className="px-3.5 py-2.5 bg-[#1B1825] border-t border-[#FFE8C8]/10 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[#F5EFE6] truncate">
                  {sceneStatusLine}
                </div>
                {state.activeActivity && activeDef && (
                  <div className="text-[11px] text-[#B5ABA0] font-mono-nums mt-0.5">
                    {formatCountdown(activeRemainingMs)} left · Unit{' '}
                    {state.activeActivity.awardedUnits}/{state.activeActivity.totalUnits}
                  </div>
                )}
                {pendingComp && (
                  <div className="text-[11px] text-[#E8A449] font-mono-nums mt-0.5">
                    Settles in {formatCountdown(pendingComp.expectedEndAtMs - nowMs)}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {pendingComp ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab('career')}
                    className="min-h-[38px] px-3 rounded-lg bg-[#E8A449] text-[#14131A] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Spade className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Watch Table</span>
                  </button>
                ) : state.activeActivity ? (
                  <button
                    type="button"
                    onClick={cmdCancelActivity}
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-xs font-medium text-[#F5EFE6] hover:bg-[#282436] whitespace-nowrap"
                  >
                    {t('home.cta.cancel')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openShop}
                    className="min-h-[38px] px-3 rounded-lg bg-[#262233] hover:bg-[#312C42] border border-[#E8A449]/30 text-[#E8A449] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('home.cta.shop')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Live Progress Bar Inside Room HUD When Activity Is Active */}
            {state.activeActivity && (
              <div className="h-1.5 w-full rounded-full bg-[#2A2638] overflow-hidden">
                <div
                  className="h-full bg-[#E8A449] transition-all duration-300"
                  style={{ width: `${activeProgressPct}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Interactive 5-Need Condition Strip (Tap Any Need for Clear Explanation) */}
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-5 gap-1.5" aria-label="Character condition">
            {NEED_META.map(({ id, labelKey, color, Icon }) => {
              const val = state.needs[id];
              const selected = inspectedNeed === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInspectedNeed(selected ? null : id)}
                  aria-expanded={selected}
                  aria-label={`${t(labelKey)} ${val} of 100`}
                  className={`rounded-lg px-1.5 py-1.5 text-left transition-colors border ${
                    selected
                      ? 'bg-[#242031] border-[#E8A449]/50'
                      : 'bg-[#191722] border-[#FFE8C8]/8 hover:border-[#FFE8C8]/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-0.5 text-[10.5px]">
                    <Icon className="w-3 h-3 shrink-0" style={{ color }} aria-hidden="true" />
                    <span className="font-mono-nums font-semibold text-[#F5EFE6]">{val}</span>
                  </div>
                  <div className="text-[10px] text-[#A89E94] truncate mt-0.5">{t(labelKey)}</div>
                  <div className="h-1 w-full rounded-full bg-[#2A2736] overflow-hidden mt-1">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${val}%`, backgroundColor: color }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
          {inspectedMeta && (
            <div className="px-3 py-2 rounded-lg bg-[#1E1B29] border border-[#FFE8C8]/12 text-xs text-[#C7BDB2] flex items-center justify-between gap-2">
              <span>
                <strong className="text-[#F5EFE6]">{t(inspectedMeta.labelKey)}:</strong>{' '}
                {inspectedMeta.help}
              </span>
              <button
                type="button"
                onClick={() => setInspectedNeed(null)}
                aria-label="Close need info"
                className="text-[#9A9086] hover:text-[#F5EFE6] px-1 shrink-0"
              >
                ×
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Mentor Welcome (Compact, Dismissible, Below Room Centerpiece) */}
      {!state.story.mentorIntroSeen ? (
        <section
          aria-label="Mentor introduction"
          className="rounded-xl bg-[#211D2D] border border-[#E8A449]/35 px-3.5 py-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#E8A449]">{t('mentor.name')}</span>
            <span className="text-[11px] text-[#9A9086]">Mentor Note</span>
          </div>
          <p className="text-xs text-[#F5EFE6] leading-relaxed">{t('mentor.intro.1')}</p>
          <p className="text-xs text-[#B5ABA0] leading-relaxed">{t('mentor.intro.2')}</p>
          <button
            type="button"
            onClick={dismissMentorIntro}
            className="self-start min-h-[40px] px-4 rounded-lg bg-[#E8A449] text-[#14131A] text-xs font-bold hover:bg-[#F2B560] transition-colors"
          >
            {t('mentor.intro.cta')}
          </button>
        </section>
      ) : (
        activeGoal && (
          <section
            aria-label="Current chapter objective"
            className="rounded-xl bg-[#1B1925] border border-[#FFE8C8]/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-[11px] text-[#E8A449] font-semibold">
                Chapter 1 · {activeGoal.title}
              </div>
              <p className="text-xs text-[#B5ABA0] mt-0.5 leading-snug">{activeGoal.description}</p>
            </div>
            <div className="text-right text-[11px] font-mono-nums text-[#62BF94] shrink-0 whitespace-nowrap">
              +{activeGoal.rewardCareerXp} XP
              {activeGoal.rewardAttributePoints > 0 && (
                <div className="text-[#E8A449]">+{activeGoal.rewardAttributePoints} Stat</div>
              )}
            </div>
          </section>
        )
      )}

      {/* Concrete Completion Reward Summary (Work / Study / Recovery Feedback) */}
      {showRecentFeedback && lastCompletionFeedback && (
        <div
          aria-label="Recent completion reward"
          className="rounded-xl bg-[#1B2622] border border-[#4EA87E]/35 px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
        >
          <span className="text-[#F5EFE6] font-medium truncate">
            Finished {lastCompletionFeedback.activityName}
          </span>
          <span className="font-mono-nums text-[#62BF94] whitespace-nowrap shrink-0">
            {lastCompletionFeedback.cashDeltaCents > 0
              ? `+${formatCashCents(lastCompletionFeedback.cashDeltaCents)} · `
              : ''}
            +{lastCompletionFeedback.careerXpDelta} XP
          </span>
        </div>
      )}

      {/* Compact Active Queue & Active Deliveries Strips */}
      {state.activityQueue.length > 0 && (
        <section
          aria-label="Planned activity queue"
          className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-2.5 flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between text-[11px] text-[#9A9086]">
            <span>Up Next ({state.activityQueue.length}/3)</span>
            <span>Auto-runs sequentially</span>
          </div>
          {state.activityQueue.map((q, idx) => (
            <div
              key={q.queueId}
              className="flex items-center justify-between gap-2 text-xs text-[#F5EFE6]"
            >
              <span className="truncate">
                {idx + 1}. {ACTIVITIES_CATALOG[q.activityId]?.name ?? q.activityId}
              </span>
              <button
                type="button"
                onClick={() => cmdRemoveQueuedActivity(q.queueId)}
                aria-label={`Remove ${ACTIVITIES_CATALOG[q.activityId]?.name ?? 'activity'} from queue`}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#9A9086] hover:text-[#E37A74]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </section>
      )}

      {activeDeliveries.length > 0 && (
        <section
          aria-label="Active equipment deliveries"
          className="rounded-xl bg-[#1B1C29] border border-[#5B9BD5]/35 px-3.5 py-2.5 flex flex-col gap-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7AB3E6]">
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('home.section.delivery')}</span>
          </div>
          {activeDeliveries.map((del) => {
            const item = EQUIPMENT_CATALOG[del.itemId];
            const remMs = Math.max(0, del.arrivalAtMs - nowMs);
            const canCancel = del.status === 'ordered' && nowMs < del.dispatchAtMs;
            return (
              <div
                key={del.orderId}
                className="flex items-center justify-between gap-2 border-t border-[#FFE8C8]/10 pt-2 first:border-t-0 first:pt-0"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F5EFE6] truncate">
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
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-xs text-[#E37A74] hover:bg-[#282436] whitespace-nowrap"
                  >
                    Cancel Refund
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Daily Actions Deck */}
      <section aria-label="Daily actions" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#F5EFE6]">{t('home.section.actions')}</h2>
          <div className="flex items-center gap-0.5 bg-[#181622] p-0.5 rounded-lg border border-[#FFE8C8]/10">
            {(
              [
                ['all', 'All'],
                ['work', 'Work'],
                ['study', 'Study'],
                ['recover', 'Recover'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActionFilter(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  actionFilter === key
                    ? 'bg-[#2B273A] text-[#E8A449]'
                    : 'text-[#9A9086] hover:text-[#F5EFE6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-[#1A1824] border border-[#FFE8C8]/10 divide-y divide-[#FFE8C8]/8 overflow-hidden">
          {allActivities.map((act) => {
            const preview = computeActivityYieldPreview(act.id, liveSnapshot);
            const startCheck = canStartActivity(state, act.id);
            const Icon =
              act.category === 'work'
                ? Briefcase
                : act.category === 'study'
                  ? BookOpen
                  : act.category === 'rest'
                    ? Moon
                    : Utensils;

            const isBusy = Boolean(state.activeActivity || pendingComp);

            return (
              <div
                key={act.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5 text-[#E8A449] shrink-0" aria-hidden="true" />
                    <span className="text-sm font-semibold text-[#F5EFE6] truncate">
                      {act.name}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-[#9A9086] font-mono-nums shrink-0">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {act.durationSec}s
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs font-mono-nums">
                    {preview.wageCents > 0 && (
                      <span className="text-[#62BF94]">+{formatCashCents(preview.wageCents)}</span>
                    )}
                    {act.costCents > 0 && (
                      <span className="text-[#E37A74]">-{formatCashCents(act.costCents)}</span>
                    )}
                    {act.costCents === 0 && act.category !== 'work' && (
                      <span className="text-[#62BF94]">Free</span>
                    )}
                    {preview.skillXp > 0 && (
                      <span className="text-[#7AB3E6]">+{preview.skillXp} Skill XP</span>
                    )}
                    {preview.energyDelta !== 0 && (
                      <span
                        className={
                          preview.energyDelta > 0 ? 'text-[#62BF94]' : 'text-[#A89E94]'
                        }
                      >
                        {preview.energyDelta > 0 ? `+${preview.energyDelta}` : preview.energyDelta}{' '}
                        Energy
                      </span>
                    )}
                    {preview.tiltDelta < 0 && (
                      <span className="text-[#7AB3E6]">{preview.tiltDelta} Tilt</span>
                    )}
                  </div>

                  {!isBusy && !startCheck.allowed && startCheck.reason && (
                    <div className="text-[11px] text-[#E37A74] mt-0.5">{startCheck.reason}</div>
                  )}
                </div>

                <div className="shrink-0">
                  {!isBusy ? (
                    <button
                      type="button"
                      disabled={!startCheck.allowed}
                      onClick={() => cmdStartActivity(act.id)}
                      aria-label={`Start ${act.name}`}
                      title={startCheck.reason}
                      className={`min-h-[44px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                        startCheck.allowed
                          ? 'bg-[#E8A449] text-[#14131A] hover:bg-[#F2B560]'
                          : 'bg-[#262333] text-[#78706A] cursor-not-allowed'
                      }`}
                    >
                      Start
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => cmdQueueActivity(act.id)}
                      aria-label={`Queue ${act.name}`}
                      className="min-h-[44px] px-3 rounded-lg border border-[#FFE8C8]/15 text-xs font-medium text-[#F5EFE6] hover:bg-[#282436] inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Queue</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
