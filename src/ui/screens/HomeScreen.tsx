import {
  ArrowRight,
  BatteryCharging,
  BedDouble,
  BookOpen,
  Brain,
  Briefcase,
  Clock,
  DoorOpen,
  Flame,
  LampDesk,
  Monitor,
  Moon,
  Package,
  Plus,
  ShoppingBag,
  Smile,
  Spade,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  NPC_CATALOG,
  VENUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import { formatCashCents } from '../../core/economy/ledger';
import {
  canStartActivity,
  getActiveChapterGoal,
  getActivityRequirementError,
} from '../../core/engine';
import {
  computeActivityYieldPreview,
  createActivitySnapshot,
} from '../../core/progression/effects';
import type { NeedId, RoomSlotId } from '../../core/types';
import { gameBridge, type RoomHotspotId } from '../../game/bridge/gameBridge';
import { NpcPortrait } from '../components/NpcPortrait';
import { PhaserCanvasHost } from '../components/PhaserCanvasHost';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

function summarizeItemEffect(itemId: string): string {
  const def = EQUIPMENT_CATALOG[itemId];
  if (!def) return 'Installed in room.';
  const parts: string[] = [];
  if (def.effect.studyXpBonusPct) parts.push(`+${def.effect.studyXpBonusPct}% Study XP`);
  if (def.effect.pcFatigueReductionPct) parts.push(`-${def.effect.pcFatigueReductionPct}% PC strain`);
  if (def.effect.sleepRecoveryBonusPct) parts.push(`+${def.effect.sleepRecoveryBonusPct}% Energy rest`);
  if (def.effect.focusRecoveryBonusPct) parts.push(`+${def.effect.focusRecoveryBonusPct}% Focus rest`);
  if (def.effect.extraTiltClear) parts.push(`-${def.effect.extraTiltClear} extra Tilt`);
  return parts.length > 0 ? parts.join(' · ') : 'Starter tier — upgradeable in Room Shop.';
}

const HOTSPOT_ITEMS: {
  id: RoomHotspotId;
  label: string;
  slot?: RoomSlotId;
  Icon: typeof LampDesk;
}[] = [
  { id: 'desk', label: 'Desk', slot: 'desk', Icon: LampDesk },
  { id: 'bed', label: 'Bed', slot: 'bed', Icon: BedDouble },
  { id: 'computer', label: 'PC', slot: 'computer', Icon: Monitor },
  { id: 'door', label: 'Door', Icon: DoorOpen },
  { id: 'decor', label: 'Decor', slot: 'decor', Icon: Sparkles },
];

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
    help: 'Lower is better. High Tilt causes loose plays; rest or walk calmly to cool off.',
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
  const [activeHotspot, setActiveHotspot] = useState<RoomHotspotId | null>(null);

  // Subscribe to direct taps inside the Phaser isometric room canvas
  useEffect(() => {
    return gameBridge.subscribeHotspotSelect((hotspot) => {
      setActiveHotspot((prev) => (prev === hotspot ? null : hotspot));
      if (hotspot === 'desk') setActionFilter('study');
      if (hotspot === 'bed') setActionFilter('recover');
      if (hotspot === 'door') setActionFilter('work');
    });
  }, []);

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
  const isBusy = Boolean(state.activeActivity || pendingComp);

  const sceneStatusLine = pendingComp
    ? `${pendingComp.result.environment === 'live' ? 'At Live Club' : 'Online Table'} · ${
        VENUES_CATALOG[pendingComp.venueId]?.name ?? 'Match'
      }`
    : activeDef
      ? activeDef.category === 'work'
        ? `Out on Shift · ${activeDef.name}`
        : `${activeDef.name}`
      : 'Smalltown Room · Tap furniture';

  const inspectedMeta = inspectedNeed
    ? NEED_META.find((m) => m.id === inspectedNeed) ?? null
    : null;

  const showRecentFeedback =
    lastCompletionFeedback && nowMs - lastCompletionFeedback.timestampMs < 14_000;

  const handleHotspotTap = (id: RoomHotspotId) => {
    setActiveHotspot((prev) => (prev === id ? null : id));
    if (id === 'desk') setActionFilter('study');
    if (id === 'bed') setActionFilter('recover');
    if (id === 'door') setActionFilter('work');
  };

  const renderHotspotDrawer = () => {
    if (!activeHotspot) return null;

    if (activeHotspot === 'desk') {
      const deskItem = EQUIPMENT_CATALOG[state.installedEquipment.desk];
      const studyActs = Object.values(ACTIVITIES_CATALOG).filter((a) => a.category === 'study');
      return (
        <div
          role="region"
          aria-label="Desk study options"
          className="rounded-xl bg-[#1E1A2B] border border-[#FFE8C8]/14 px-3.5 py-2.5 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#F5EFE6]">
                {deskItem?.name ?? 'Desk'} · Study Station
              </div>
              <div className="text-[11px] text-[#B5ABA0]">
                {summarizeItemEffect(state.installedEquipment.desk)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveHotspot(null)}
              aria-label="Close desk drawer"
              className="text-[#9A9086] hover:text-[#F5EFE6] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {studyActs.map((act) => {
              const check = canStartActivity(state, act.id);
              const reqErr = getActivityRequirementError(state, act.id);
              const disabled = Boolean(reqErr) || (!isBusy && !check.allowed);
              return (
                <button
                  key={act.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => (isBusy ? cmdQueueActivity(act.id) : cmdStartActivity(act.id))}
                  title={reqErr ?? check.reason}
                  className="min-h-[38px] px-3 rounded-lg bg-[#2A253B] hover:bg-[#352F4A] disabled:opacity-45 text-xs font-medium text-[#F5EFE6] inline-flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
                  <span>{reqErr ? `${act.name} (Locked)` : isBusy ? `Queue ${act.name}` : act.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={openShop}
              className="min-h-[38px] px-3 rounded-lg border border-[#FFE8C8]/14 text-xs text-[#E8A449] hover:bg-[#2A253B]"
            >
              Upgrade Desk
            </button>
          </div>
        </div>
      );
    }

    if (activeHotspot === 'bed') {
      const bedItem = EQUIPMENT_CATALOG[state.installedEquipment.bed];
      const recoverActs = Object.values(ACTIVITIES_CATALOG).filter(
        (a) => a.category === 'rest' || a.category === 'eat',
      );
      return (
        <div
          role="region"
          aria-label="Bed recovery options"
          className="rounded-xl bg-[#1E1A2B] border border-[#FFE8C8]/14 px-3.5 py-2.5 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#F5EFE6]">
                {bedItem?.name ?? 'Bed'} · Rest & Reset
              </div>
              <div className="text-[11px] text-[#B5ABA0]">
                {summarizeItemEffect(state.installedEquipment.bed)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveHotspot(null)}
              aria-label="Close bed drawer"
              className="text-[#9A9086] hover:text-[#F5EFE6] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recoverActs.map((act) => {
              const check = canStartActivity(state, act.id);
              return (
                <button
                  key={act.id}
                  type="button"
                  disabled={!isBusy && !check.allowed}
                  onClick={() => (isBusy ? cmdQueueActivity(act.id) : cmdStartActivity(act.id))}
                  title={check.reason}
                  className="min-h-[38px] px-3 rounded-lg bg-[#2A253B] hover:bg-[#352F4A] disabled:opacity-45 text-xs font-medium text-[#F5EFE6] inline-flex items-center gap-1.5"
                >
                  {act.category === 'rest' ? (
                    <Moon className="w-3.5 h-3.5 text-[#7AB3E6]" aria-hidden="true" />
                  ) : (
                    <Utensils className="w-3.5 h-3.5 text-[#62BF94]" aria-hidden="true" />
                  )}
                  <span>
                    {act.name}
                    {act.costCents > 0 ? ` (${formatCashCents(act.costCents)})` : ' (Free)'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (activeHotspot === 'computer') {
      const pcItem = EQUIPMENT_CATALOG[state.installedEquipment.computer];
      return (
        <div
          role="region"
          aria-label="Computer online options"
          className="rounded-xl bg-[#1E1A2B] border border-[#FFE8C8]/14 px-3.5 py-2.5 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#F5EFE6]">
                {pcItem?.name ?? 'Computer'} · Online Tables & Study
              </div>
              <div className="text-[11px] text-[#B5ABA0]">
                {summarizeItemEffect(state.installedEquipment.computer)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveHotspot(null)}
              aria-label="Close computer drawer"
              className="text-[#9A9086] hover:text-[#F5EFE6] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('career')}
              className="min-h-[38px] px-3 rounded-lg bg-[#E8A449] text-[#14131A] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Spade className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Browse Online Venues</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={openShop}
              className="min-h-[38px] px-3 rounded-lg border border-[#FFE8C8]/14 text-xs text-[#F5EFE6] hover:bg-[#2A253B]"
            >
              Upgrade Rig
            </button>
          </div>
        </div>
      );
    }

    if (activeHotspot === 'door') {
      const workActs = Object.values(ACTIVITIES_CATALOG).filter((a) => a.category === 'work');
      return (
        <div
          role="region"
          aria-label="Smalltown exit options"
          className="rounded-xl bg-[#1E1A2B] border border-[#FFE8C8]/14 px-3.5 py-2.5 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#F5EFE6]">
                Exit to Smalltown · Work Shifts & Live Clubs
              </div>
              <div className="text-[11px] text-[#B5ABA0]">
                Head out for honest wages or walk over to Corner Cafe Backroom.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveHotspot(null)}
              aria-label="Close door drawer"
              className="text-[#9A9086] hover:text-[#F5EFE6] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {workActs.map((act) => {
              const check = canStartActivity(state, act.id);
              const reqErr = getActivityRequirementError(state, act.id);
              const disabled = Boolean(reqErr) || (!isBusy && !check.allowed);
              return (
                <button
                  key={act.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => (isBusy ? cmdQueueActivity(act.id) : cmdStartActivity(act.id))}
                  title={reqErr ?? check.reason}
                  className="min-h-[38px] px-3 rounded-lg bg-[#2A253B] hover:bg-[#352F4A] disabled:opacity-45 text-xs font-medium text-[#F5EFE6] inline-flex items-center gap-1.5"
                >
                  <Briefcase className="w-3.5 h-3.5 text-[#62BF94]" aria-hidden="true" />
                  <span>{reqErr ? `${act.name} (Locked)` : act.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveTab('career')}
              className="min-h-[38px] px-3 rounded-lg bg-[#E8A449] text-[#14131A] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <span>Live Poker Rooms</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      );
    }

    // decor
    const decorItem = EQUIPMENT_CATALOG[state.installedEquipment.decor];
    return (
      <div
        role="region"
        aria-label="Decor upgrade options"
        className="rounded-xl bg-[#1E1A2B] border border-[#FFE8C8]/14 px-3.5 py-2.5 flex flex-col gap-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-[#F5EFE6]">
              {decorItem?.name ?? 'Decor'} · Atmosphere & Focus
            </div>
            <div className="text-[11px] text-[#B5ABA0]">
              {summarizeItemEffect(state.installedEquipment.decor)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveHotspot(null)}
            aria-label="Close decor drawer"
            className="text-[#9A9086] hover:text-[#F5EFE6] p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openShop}
            className="min-h-[38px] px-3 rounded-lg bg-[#E8A449] text-[#14131A] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Room Shop & Swap Gear</span>
          </button>
        </div>
      </div>
    );
  };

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

      {/* Living Room Hero Stage + Interactive Furniture Hotspots + Diegetic Status */}
      <section aria-label="Smalltown room scene" className="flex flex-col gap-2">
        <div className="rounded-2xl overflow-hidden border border-[#FFE8C8]/12 bg-[#14111D] shadow-[0_14px_36px_rgba(0,0,0,0.42)]">
          <PhaserCanvasHost mode="room" testId="home-room-canvas" className="rounded-none" />

          {/* Accessible Interactive Room Hotspot Bar (mirrors direct canvas taps) */}
          <div
            role="toolbar"
            aria-label="Room furniture hotspots"
            className="grid grid-cols-5 divide-x divide-[#FFE8C8]/8 bg-[#181523] border-t border-[#FFE8C8]/10"
          >
            {HOTSPOT_ITEMS.map(({ id, label, Icon }) => {
              const active = activeHotspot === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleHotspotTap(id)}
                  className={`min-h-[38px] px-1 py-1.5 flex items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#29233A] text-[#E8A449]'
                      : 'text-[#B5ABA0] hover:text-[#F5EFE6] hover:bg-[#1F1B2C]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Integrated Room Activity & Status Bar */}
          <div className="px-3.5 py-2.5 bg-[#1B1825] border-t border-[#FFE8C8]/8 flex flex-col gap-2">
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
                    className="min-h-[38px] px-3 rounded-lg bg-[#262233] hover:bg-[#312C42] text-[#E8A449] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('home.cta.shop')}</span>
                  </button>
                )}
              </div>
            </div>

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

        {/* Contextual Room Object Action Drawer */}
        {renderHotspotDrawer()}

        {/* Compact 5-Need Condition Strip */}
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-5 gap-1" aria-label="Character condition">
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
                  className={`rounded-lg px-1.5 py-1.5 text-left transition-colors ${
                    selected
                      ? 'bg-[#262135] ring-1 ring-[#E8A449]/50'
                      : 'bg-[#191723] hover:bg-[#201D2C]'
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
            <div className="px-3 py-2 rounded-lg bg-[#1E1B29] text-xs text-[#C7BDB2] flex items-center justify-between gap-2">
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

      {/* Mentor Welcome (Compact, Dismissible, with Sal's Pixel Portrait) */}
      {!state.story.mentorIntroSeen ? (
        <section
          aria-label="Mentor introduction"
          className="rounded-xl bg-[#211D2D] border border-[#E8A449]/30 px-3.5 py-3 flex flex-col gap-2"
        >
          <div className="flex items-center gap-2.5">
            {NPC_CATALOG.npc_sal && <NpcPortrait npc={NPC_CATALOG.npc_sal} size="md" />}
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#E8A449]">{t('mentor.name')}</div>
              <div className="text-[11px] text-[#9A9086]">Smalltown Mentor · Optional Guidance</div>
            </div>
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
            className="rounded-xl bg-[#1A1824] px-3.5 py-2.5 flex items-center justify-between gap-3 border-l-2 border-[#E8A449]"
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

      {/* Concrete Completion Reward Summary */}
      {showRecentFeedback && lastCompletionFeedback && (
        <div
          aria-label="Recent completion reward"
          className="rounded-xl bg-[#1B2622] px-3.5 py-2 flex items-center justify-between gap-2 text-xs border-l-2 border-[#4EA87E]"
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

      {/* Active Queue Strip */}
      {state.activityQueue.length > 0 && (
        <section
          aria-label="Planned activity queue"
          className="rounded-xl bg-[#1A1824] px-3.5 py-2.5 flex flex-col gap-1.5"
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

      {/* Active Deliveries Strip */}
      {activeDeliveries.length > 0 && (
        <section
          aria-label="Active equipment deliveries"
          className="rounded-xl bg-[#1B1D2B] border-l-2 border-[#5B9BD5] px-3.5 py-2.5 flex flex-col gap-2"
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
                className="flex items-center justify-between gap-2 border-t border-[#FFE8C8]/8 pt-2 first:border-t-0 first:pt-0"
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
          <div className="flex items-center gap-0.5 bg-[#181622] p-0.5 rounded-lg">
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

        <div className="rounded-2xl bg-[#1A1824] divide-y divide-[#FFE8C8]/8 overflow-hidden">
          {allActivities.map((act) => {
            const preview = computeActivityYieldPreview(act.id, liveSnapshot);
            const startCheck = canStartActivity(state, act.id);
            const reqErr = getActivityRequirementError(state, act.id);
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
                className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                  reqErr ? 'opacity-75' : ''
                }`}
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

                  {reqErr ? (
                    <div className="text-[11px] text-[#E8A449] mt-0.5">{reqErr}</div>
                  ) : (
                    !isBusy &&
                    !startCheck.allowed &&
                    startCheck.reason && (
                      <div className="text-[11px] text-[#E37A74] mt-0.5">{startCheck.reason}</div>
                    )
                  )}
                </div>

                <div className="shrink-0">
                  {reqErr ? (
                    <button
                      type="button"
                      disabled
                      title={reqErr}
                      className="min-h-[44px] px-3 rounded-lg bg-[#232030] text-[#78706A] text-xs font-semibold cursor-not-allowed whitespace-nowrap"
                    >
                      Locked
                    </button>
                  ) : !isBusy ? (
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
