import {
  Briefcase,
  BookOpen,
  Moon,
  Utensils,
  Package,
  ShoppingBag,
  Clock,
  Plus,
  X,
  Spade,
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
import { PhaserCanvasHost } from '../components/PhaserCanvasHost';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

export function HomeScreen() {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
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

  const needMeters: { label: string; value: number; color: string; inverse?: boolean }[] = [
    { label: t('need.energy'), value: state.needs.energy, color: '#E8A449' },
    { label: t('need.hunger'), value: state.needs.hunger, color: '#4EA87E' },
    { label: t('need.mood'), value: state.needs.mood, color: '#C98B7C' },
    { label: t('need.focus'), value: state.needs.focus, color: '#5B9BD5' },
    { label: t('need.tilt'), value: state.needs.tilt, color: '#D95F59', inverse: true },
  ];

  const openShop = () => {
    setWorldSubTab('shop');
    setActiveTab('world');
  };

  return (
    <div className="flex flex-col gap-4 pb-24">
      {/* Offline Return Summary (informational only, rewards already applied) */}
      {state.offlineSummary && !state.offlineSummary.acknowledged && (
        <section
          aria-label="Away progress summary"
          className="rounded-xl bg-[#221F2D] border border-[#E8A449]/35 px-4 py-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#F5EFE6]">While You Were Away</h2>
            <button
              type="button"
              onClick={dismissOfflineSummary}
              className="min-h-[36px] px-2.5 text-xs font-medium text-[#E8A449] hover:text-[#F5EFE6]"
            >
              Close
            </button>
          </div>
          <p className="text-xs text-[#B5ABA0]">
            Time elapsed: {formatCountdown(state.offlineSummary.clampedElapsedMs)}. Completed events
            were credited automatically.
          </p>
          {state.offlineSummary.completedActions.length > 0 && (
            <ul className="text-xs text-[#F5EFE6] space-y-1">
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

      {/* Central Emotional Anchor: Phaser Isometric Cozy Room (Always First Above the Fold) */}
      <section aria-label="Smalltown room scene" className="flex flex-col gap-2.5">
        <div className="relative rounded-2xl overflow-hidden border border-[#FFE8C8]/12 bg-[#14131A]">
          <PhaserCanvasHost mode="room" testId="home-room-canvas" />
          <div className="px-3.5 py-2 bg-[#1B1924] border-t border-[#FFE8C8]/10 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#F5EFE6] font-medium truncate">
              {state.pendingCompetition
                ? `At Table: ${VENUES_CATALOG[state.pendingCompetition.venueId]?.name ?? 'Match'}`
                : activeDef
                  ? `Doing: ${activeDef.name}`
                  : 'Smalltown Room · Idle'}
            </span>
            <button
              type="button"
              onClick={openShop}
              className="inline-flex items-center gap-1.5 text-[#E8A449] hover:text-[#F5EFE6] font-medium whitespace-nowrap min-h-[32px] px-1"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('home.cta.shop')}</span>
            </button>
          </div>
        </div>

        {/* Compact Five-Need Condition Strip */}
        <div className="grid grid-cols-5 gap-1.5 px-1" aria-label="Character condition">
          {needMeters.map((m) => (
            <div key={m.label} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#B5ABA0] truncate">{m.label}</span>
                <span className="font-mono-nums text-[#F5EFE6]">{m.value}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#2A2736] overflow-hidden">
                <div
                  className="h-full rounded-full transition-transform origin-left"
                  style={{
                    width: `${m.value}%`,
                    backgroundColor: m.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Short Mentor Intro (dismissible, non-blocking, below room centerpiece) */}
      {!state.story.mentorIntroSeen && (
        <section
          aria-label="Mentor introduction"
          className="rounded-xl bg-[#211E2B] border border-[#E8A449]/30 px-4 py-3 flex flex-col gap-2"
        >
          <div className="text-xs font-semibold text-[#E8A449]">{t('mentor.name')}</div>
          <p className="text-sm text-[#F5EFE6] leading-relaxed">{t('mentor.intro.1')}</p>
          <p className="text-xs text-[#B5ABA0] leading-relaxed">{t('mentor.intro.2')}</p>
          <div className="pt-0.5">
            <button
              type="button"
              onClick={dismissMentorIntro}
              className="min-h-[44px] px-4 rounded-lg bg-[#E8A449] text-[#14131A] text-sm font-semibold hover:bg-[#F0B35E]"
            >
              {t('mentor.intro.cta')}
            </button>
          </div>
        </section>
      )}

      {/* Current Chapter Goal */}
      {activeGoal && (
        <section
          aria-label="Current chapter objective"
          className="rounded-xl bg-[#1E1C26] border border-[#FFE8C8]/10 px-4 py-3 flex items-start justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-xs text-[#E8A449] font-medium">Chapter 1 Objective</div>
            <h2 className="text-sm font-semibold text-[#F5EFE6] mt-0.5">{activeGoal.title}</h2>
            <p className="text-xs text-[#B5ABA0] mt-0.5 leading-snug">{activeGoal.description}</p>
          </div>
          <div className="text-right text-xs font-mono-nums text-[#62BF94] shrink-0">
            +{activeGoal.rewardCareerXp} XP
            {activeGoal.rewardAttributePoints > 0 && (
              <div className="text-[#E8A449]">+{activeGoal.rewardAttributePoints} Stat Pt</div>
            )}
          </div>
        </section>
      )}

      {/* Pending Poker Session Banner */}
      {state.pendingCompetition && !state.pendingCompetition.settled && (
        <section className="rounded-xl bg-[#221F2E] border border-[#E8A449]/40 px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-[#E8A449] font-medium">Poker Session Active</div>
            <div className="text-sm font-semibold text-[#F5EFE6] truncate">
              {VENUES_CATALOG[state.pendingCompetition.venueId]?.name}
            </div>
            <div className="text-xs text-[#B5ABA0] font-mono-nums">
              Settles in {formatCountdown(state.pendingCompetition.expectedEndAtMs - nowMs)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('career')}
            className="min-h-[44px] px-3.5 rounded-lg bg-[#E8A449] text-[#14131A] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Spade className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Watch Table</span>
          </button>
        </section>
      )}

      {/* Active Main Activity Card */}
      {state.activeActivity && activeDef && (
        <section
          aria-label="Current activity progress"
          className="rounded-xl bg-[#1E1C26] border border-[#E8A449]/35 px-4 py-3.5 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-[#E8A449] font-medium">{t('home.section.activity')}</div>
              <h3 className="text-base font-semibold text-[#F5EFE6]">{activeDef.name}</h3>
            </div>
            <div className="text-right">
              <div className="font-mono-nums text-base font-semibold text-[#F5EFE6]">
                {formatCountdown(activeRemainingMs)}
              </div>
              <div className="text-[11px] text-[#B5ABA0] font-mono-nums">
                Unit {state.activeActivity.awardedUnits}/{state.activeActivity.totalUnits}
              </div>
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-[#2B2838] overflow-hidden">
            <div
              className="h-full bg-[#E8A449] transition-all duration-300"
              style={{ width: `${activeProgressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-xs text-[#B5ABA0]">
              Completed units are credited safely if stopped early.
            </span>
            <button
              type="button"
              onClick={cmdCancelActivity}
              className="min-h-[44px] px-3 rounded-lg border border-[#FFE8C8]/15 text-xs font-medium text-[#F5EFE6] hover:bg-[#2A2736] whitespace-nowrap shrink-0"
            >
              {t('home.cta.cancel')}
            </button>
          </div>
        </section>
      )}

      {/* Planned Activity Queue */}
      {state.activityQueue.length > 0 && (
        <section
          aria-label="Planned activity queue"
          className="rounded-xl bg-[#1B1923] border border-[#FFE8C8]/10 px-4 py-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between text-xs text-[#B5ABA0]">
            <span>Up Next ({state.activityQueue.length}/3)</span>
            <span>Runs automatically while away</span>
          </div>
          <div className="flex flex-col gap-1.5">
            {state.activityQueue.map((q, idx) => (
              <div
                key={q.queueId}
                className="flex items-center justify-between gap-2 text-sm text-[#F5EFE6]"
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
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Independent Active Deliveries Card */}
      {activeDeliveries.length > 0 && (
        <section
          aria-label="Active equipment deliveries"
          className="rounded-xl bg-[#1E1C26] border border-[#5B9BD5]/35 px-4 py-3 flex flex-col gap-2.5"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#7AB3E6]">
            <Package className="w-4 h-4" aria-hidden="true" />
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
                  <div className="text-sm font-semibold text-[#F5EFE6] truncate">
                    {item?.name ?? del.itemId}
                  </div>
                  <div className="text-xs text-[#B5ABA0] font-mono-nums">
                    {del.status === 'ordered' ? 'Preparing dispatch' : 'In transit'} · Arrives in{' '}
                    {formatCountdown(remMs)}
                  </div>
                </div>
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => cmdCancelDelivery(del.orderId)}
                    className="min-h-[40px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-xs text-[#E37A74] hover:bg-[#2A2736] whitespace-nowrap"
                  >
                    Cancel Refund
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Daily Actions Picker */}
      <section aria-label="Daily actions" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#F5EFE6]">{t('home.section.actions')}</h2>
          <div className="flex items-center gap-1 bg-[#1B1923] p-1 rounded-lg border border-[#FFE8C8]/10">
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
                    ? 'bg-[#2B2838] text-[#E8A449]'
                    : 'text-[#9A9086] hover:text-[#F5EFE6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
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

            const isBusy = Boolean(state.activeActivity || state.pendingCompetition);

            return (
              <div
                key={act.id}
                className="rounded-xl bg-[#1E1C26] border border-[#FFE8C8]/10 px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[#E8A449] shrink-0" aria-hidden="true" />
                    <span className="text-sm font-semibold text-[#F5EFE6] truncate">
                      {act.name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-[#9A9086] font-mono-nums shrink-0">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {act.durationSec}s
                    </span>
                  </div>
                  <p className="text-xs text-[#B5ABA0] mt-0.5 leading-snug">{act.shortDesc}</p>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1.5 text-xs font-mono-nums">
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
                          preview.energyDelta > 0 ? 'text-[#62BF94]' : 'text-[#B5ABA0]'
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
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  {!isBusy ? (
                    <button
                      type="button"
                      disabled={!startCheck.allowed}
                      onClick={() => cmdStartActivity(act.id)}
                      aria-label={`Start ${act.name}`}
                      title={startCheck.reason}
                      className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        startCheck.allowed
                          ? 'bg-[#E8A449] text-[#14131A] hover:bg-[#F0B35E]'
                          : 'bg-[#2A2736] text-[#78706A] cursor-not-allowed'
                      }`}
                    >
                      Start
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => cmdQueueActivity(act.id)}
                      aria-label={`Queue ${act.name}`}
                      className="min-h-[44px] px-3 rounded-lg border border-[#FFE8C8]/15 text-xs font-medium text-[#F5EFE6] hover:bg-[#2A2736] inline-flex items-center gap-1 whitespace-nowrap"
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
