import { create } from 'zustand';
import { playUiTone } from '../../adapters/audio/soundFx';
import { SystemClock, type Clock } from '../../adapters/clock/clock';
import {
  BrowserSaveStorageAdapter,
  type SaveStorageAdapter,
} from '../../adapters/storage/saveStorage';
import { ACTIVITIES_CATALOG, EQUIPMENT_CATALOG } from '../../content/catalogs/gameCatalog';
import { formatCashCents } from '../../core/economy/ledger';
import {
  allocateAttributePoint,
  cancelActiveActivity,
  cancelDeliveryOrder,
  createInitialGameState,
  enqueueActivity,
  equipOwnedItem,
  orderEquipment,
  processClockTick,
  removeQueuedActivity,
  startActivity,
  startCompetitionSession,
  toggleTechniqueInLoadout,
} from '../../core/engine';
import type {
  AttributeId,
  BackgroundId,
  GameState,
  PokerSessionResult,
} from '../../core/types';
import { gameBridge } from '../../game/bridge/gameBridge';

export type NavTab = 'home' | 'career' | 'character' | 'world';

export interface ActivityCompletionFeedback {
  id: string;
  activityName: string;
  category: string;
  cashDeltaCents: number;
  careerXpDelta: number;
  energyDelta: number;
  timestampMs: number;
}

interface GameStoreState {
  hydrated: boolean;
  state: GameState;
  nowMs: number;
  activeTab: NavTab;
  worldSubTab: 'shop' | 'rivals' | 'journal' | 'settings';
  toastMessage: string | null;
  toastTone: 'info' | 'success' | 'error';
  storageWarning: string | null;
  multiTabConflict: boolean;
  futureSchemaLocked: boolean;
  lastCompletionFeedback: ActivityCompletionFeedback | null;
  activeReplayResult: PokerSessionResult | null;

  // Actions
  init: (clock?: Clock, storage?: SaveStorageAdapter) => Promise<void>;
  tick: () => void;
  setActiveTab: (tab: NavTab) => void;
  setWorldSubTab: (sub: 'shop' | 'rivals' | 'journal' | 'settings') => void;
  startNewCareer: (backgroundId: BackgroundId, heroName?: string) => void;
  continueCareer: () => void;
  dismissMentorIntro: () => void;
  dismissOfflineSummary: () => void;
  dismissStorageWarning: () => void;
  reloadLatestFromStorage: () => Promise<void>;
  takeOverMultiTabSession: () => void;
  cmdStartActivity: (activityId: string) => void;
  cmdQueueActivity: (activityId: string) => void;
  cmdRemoveQueuedActivity: (queueId: string) => void;
  cmdCancelActivity: () => void;
  cmdAllocateAttribute: (attributeId: AttributeId) => void;
  cmdToggleTechnique: (techniqueId: string) => void;
  cmdOrderEquipment: (itemId: string) => void;
  cmdCancelDelivery: (orderId: string) => void;
  cmdEquipOwnedItem: (itemId: string) => void;
  cmdStartCompetition: (venueId: string, budgetCents: number) => void;
  openReplay: (result: PokerSessionResult) => void;
  closeReplay: () => void;
  toggleSoundMuted: () => void;
  toggleReducedMotion: () => void;
  toggleAdvancedDefault: () => void;
  resetSave: () => Promise<void>;
  clearToast: () => void;
}

let activeClock: Clock = new SystemClock();
let activeStorage: SaveStorageAdapter = new BrowserSaveStorageAdapter();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let lastSavedAtMs = 0;

// Multi-tab single-writer coordination
const TAB_ID = `tab_${Math.random().toString(36).slice(2, 10)}_${Date.now()}`;
const TAB_CHANNEL_NAME = 'poker_life_tabs_v1';
let tabChannel: BroadcastChannel | null = null;
let tabListenersRegistered = false;

function broadcastTabSave(): void {
  try {
    tabChannel?.postMessage({ type: 'save_written', tabId: TAB_ID, atMs: Date.now() });
  } catch {
    // Ignore channel errors
  }
}

function hasMeaningfulStateChange(prev: GameState, next: GameState): boolean {
  return (
    prev.economy.cashCents !== next.economy.cashCents ||
    prev.economy.committedCents !== next.economy.committedCents ||
    prev.careerLevel !== next.careerLevel ||
    prev.careerXp !== next.careerXp ||
    prev.reputation !== next.reputation ||
    prev.ownedItemIds.length !== next.ownedItemIds.length ||
    prev.activeActivity?.instanceId !== next.activeActivity?.instanceId ||
    prev.activeActivity?.awardedUnits !== next.activeActivity?.awardedUnits ||
    prev.activityQueue.length !== next.activityQueue.length ||
    prev.pendingCompetition?.sessionId !== next.pendingCompetition?.sessionId ||
    prev.story.claimedGoalIds.length !== next.story.claimedGoalIds.length ||
    prev.deliveries.some((d, i) => d.status !== next.deliveries[i]?.status)
  );
}

function publishRoomSnapshot(state: GameState, nowMs: number, justInstalledSlot?: string | null): void {
  const hasPendingDelivery = state.deliveries.some(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );
  const pendingComp = state.pendingCompetition && !state.pendingCompetition.settled
    ? state.pendingCompetition
    : null;
  const hasOnlineCompetition = Boolean(
    pendingComp && pendingComp.result.environment === 'online',
  );
  const hasLiveCompetition = Boolean(
    pendingComp && pendingComp.result.environment === 'live',
  );
  const activeCategory = pendingComp
    ? 'competition'
    : state.activeActivity?.category ?? 'idle';

  gameBridge.publishRoom({
    installedEquipment: { ...state.installedEquipment },
    activeCategory,
    activeActivityId: state.activeActivity?.activityId ?? null,
    hasPendingDelivery,
    hasOnlineCompetition,
    hasLiveCompetition,
    reducedMotion: state.settings.reducedMotion,
    energy: state.needs.energy,
    tilt: state.needs.tilt,
    clockHour: new Date(nowMs).getHours(),
    justInstalledSlot: justInstalledSlot ?? null,
  });
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const persistState = async (state: GameState, immediate = false): Promise<void> => {
    if (get().multiTabConflict || get().futureSchemaLocked) {
      return;
    }
    const runSave = async () => {
      try {
        await activeStorage.save(state);
        lastSavedAtMs = activeClock.now();
        broadcastTabSave();
        if (get().storageWarning) {
          set({ storageWarning: null });
        }
      } catch (err) {
        set({
          storageWarning:
            err instanceof Error
              ? `Save failed: ${err.message}`
              : 'Could not save progress to local storage.',
        });
      }
    };

    if (immediate) {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      await runSave();
      return;
    }

    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void runSave();
    }, 150);
  };

  const setupMultiTabGuard = () => {
    if (tabListenersRegistered || typeof window === 'undefined') return;
    tabListenersRegistered = true;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        tabChannel = new BroadcastChannel(TAB_CHANNEL_NAME);
        tabChannel.onmessage = (event: MessageEvent<{ type?: string; tabId?: string }>) => {
          if (event.data?.type === 'save_written' && event.data.tabId !== TAB_ID) {
            set({ multiTabConflict: true });
          }
        };
      } catch {
        tabChannel = null;
      }
    }

    window.addEventListener('storage', (event) => {
      if (event.key === 'poker_life_save_v1' && event.newValue) {
        set({ multiTabConflict: true });
      }
    });
  };

  return {
    hydrated: false,
    state: createInitialGameState('student', Date.now()),
    nowMs: Date.now(),
    activeTab: 'home',
    worldSubTab: 'shop',
    toastMessage: null,
    toastTone: 'info',
    storageWarning: null,
    multiTabConflict: false,
    futureSchemaLocked: false,
    lastCompletionFeedback: null,
    activeReplayResult: null,

    init: async (clock, storage) => {
      if (clock) activeClock = clock;
      if (storage) activeStorage = storage;
      setupMultiTabGuard();

      const nowMs = activeClock.now();
      const detailed = activeStorage.loadDetailed
        ? await activeStorage.loadDetailed()
        : {
            state: await activeStorage.load(),
            revision: 0,
            source: 'none' as const,
            recoveredFromBackup: false,
            futureSchemaDetected: false,
          };

      const urlAutostart =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('autostart') === '1';

      if (detailed.futureSchemaDetected && !detailed.state) {
        const fresh = createInitialGameState('student', nowMs);
        publishRoomSnapshot(fresh, nowMs);
        set({
          hydrated: true,
          state: fresh,
          nowMs,
          futureSchemaLocked: true,
          storageWarning:
            'A newer version of Poker Life saved data on this browser. Saving is paused to protect that save.',
        });
        return;
      }

      let nextState: GameState;
      let storageWarning: string | null = null;
      if (detailed.recoveredFromBackup) {
        storageWarning = 'Recovered your career from the backup checkpoint after a storage hiccup.';
      }

      if (detailed.state) {
        nextState = processClockTick(detailed.state, nowMs, {
          recordOfflineSummaryIfSignificant: true,
        });
        if (urlAutostart) {
          nextState = {
            ...nextState,
            careerStarted: true,
            story: { ...nextState.story, mentorIntroSeen: true },
          };
        }
        await persistState(nextState, true);
      } else {
        nextState = createInitialGameState('student', nowMs);
        if (urlAutostart) {
          nextState = {
            ...nextState,
            careerStarted: true,
            story: { ...nextState.story, mentorIntroSeen: true },
          };
          await persistState(nextState, true);
        }
      }

      publishRoomSnapshot(nextState, nowMs);
      set({
        hydrated: true,
        state: nextState,
        nowMs,
        storageWarning,
        multiTabConflict: false,
        futureSchemaLocked: false,
      });
    },

    tick: () => {
      if (get().multiTabConflict) {
        return;
      }
      const nowMs = activeClock.now();
      const prev = get().state;
      const next = processClockTick(prev, nowMs);

      if (next !== prev) {
        const meaningful = hasMeaningfulStateChange(prev, next);
        const prevInstalledCount = prev.ownedItemIds.length;
        const nextInstalledCount = next.ownedItemIds.length;
        const justSettledComp =
          prev.pendingCompetition !== null && next.pendingCompetition === null;
        const justFinishedAct = prev.activeActivity !== null && next.activeActivity === null;

        let toastMessage = get().toastMessage;
        let toastTone = get().toastTone;
        let justInstalledSlot: string | null = null;
        let lastCompletionFeedback = get().lastCompletionFeedback;

        if (nextInstalledCount > prevInstalledCount) {
          const addedId = next.ownedItemIds.find((id) => !prev.ownedItemIds.includes(id));
          const def = addedId ? EQUIPMENT_CATALOG[addedId] : undefined;
          const itemName = def?.name ?? 'Upgrade';
          justInstalledSlot = def?.slot ?? null;
          toastMessage = `${itemName} arrived and was installed in your room.`;
          toastTone = 'success';
          playUiTone('complete', next.settings.soundMuted);
        } else if (justSettledComp && next.lastCompletedCompetition) {
          const netCents = next.lastCompletedCompetition.netChips * next.lastCompletedCompetition.chipValueCents;
          toastMessage =
            next.lastCompletedCompetition.accountingType === 'practice'
              ? 'Practice sparring finished — hand log ready.'
              : `Session settled (${netCents >= 0 ? '+' : ''}${formatCashCents(netCents)}).`;
          toastTone = 'success';
          playUiTone('complete', next.settings.soundMuted);
        } else if (justFinishedAct && prev.activeActivity) {
          const def = ACTIVITIES_CATALOG[prev.activeActivity.activityId];
          const cashDelta = next.economy.cashCents - prev.economy.cashCents;
          const energyDelta = Math.round(next.needs.energy - prev.needs.energy);
          const xpDelta =
            (next.careerLevel - prev.careerLevel) * 100 + (next.careerXp - prev.careerXp);
          lastCompletionFeedback = {
            id: prev.activeActivity.instanceId,
            activityName: def?.name ?? 'Activity',
            category: prev.activeActivity.category,
            cashDeltaCents: cashDelta,
            careerXpDelta: Math.max(0, xpDelta),
            energyDelta,
            timestampMs: nowMs,
          };
          toastMessage =
            cashDelta > 0
              ? `${def?.name ?? 'Shift'} complete · +${formatCashCents(cashDelta)} earned.`
              : `${def?.name ?? 'Activity'} complete — progress saved.`;
          toastTone = 'success';
          playUiTone('earn', next.settings.soundMuted);
        }

        if (meaningful) {
          publishRoomSnapshot(next, nowMs, justInstalledSlot);
          void persistState(next, justSettledComp || nextInstalledCount > prevInstalledCount);
        } else if (next.activeActivity && nowMs - lastSavedAtMs >= 10_000) {
          // Periodic checkpoint during long activities without hammering disk every 500ms
          void persistState(next, false);
        }

        set({
          state: next,
          nowMs,
          toastMessage,
          toastTone,
          lastCompletionFeedback,
          activeReplayResult:
            justSettledComp && next.lastCompletedCompetition
              ? next.lastCompletedCompetition
              : get().activeReplayResult,
        });
      } else {
        set({ nowMs });
      }
    },

    setActiveTab: (tab) => {
      playUiTone('click', get().state.settings.soundMuted);
      set({ activeTab: tab });
    },

    setWorldSubTab: (sub) => {
      playUiTone('click', get().state.settings.soundMuted);
      set({ worldSubTab: sub });
    },

    startNewCareer: (backgroundId, heroName = 'Alex') => {
      const nowMs = activeClock.now();
      const fresh = {
        ...createInitialGameState(backgroundId, nowMs, heroName),
        careerStarted: true,
      };
      playUiTone('complete', fresh.settings.soundMuted);
      set({
        state: fresh,
        nowMs,
        activeTab: 'home',
        activeReplayResult: null,
        multiTabConflict: false,
        futureSchemaLocked: false,
        lastCompletionFeedback: null,
      });
      publishRoomSnapshot(fresh, nowMs);
      void persistState(fresh, true);
    },

    continueCareer: () => {
      const prev = get().state;
      const nowMs = activeClock.now();
      const next = { ...prev, careerStarted: true };
      playUiTone('click', next.settings.soundMuted);
      publishRoomSnapshot(next, nowMs);
      void persistState(next, true);
      set({ state: next, nowMs });
    },

    dismissMentorIntro: () => {
      const prev = get().state;
      const next: GameState = {
        ...prev,
        story: { ...prev.story, mentorIntroSeen: true },
      };
      playUiTone('click', next.settings.soundMuted);
      void persistState(next, true);
      set({ state: next });
    },

    dismissOfflineSummary: () => {
      const prev = get().state;
      const next: GameState = { ...prev, offlineSummary: null };
      void persistState(next, false);
      set({ state: next });
    },

    dismissStorageWarning: () => set({ storageWarning: null }),

    reloadLatestFromStorage: async () => {
      set({ multiTabConflict: false });
      await get().init();
    },

    takeOverMultiTabSession: () => {
      set({ multiTabConflict: false });
      void persistState(get().state, true);
    },

    cmdStartActivity: (activityId) => {
      const nowMs = activeClock.now();
      const res = startActivity(get().state, activityId, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      playUiTone('click', res.state.settings.soundMuted);
      publishRoomSnapshot(res.state, nowMs);
      void persistState(res.state, true);
      set({ state: res.state, nowMs, toastMessage: null });
    },

    cmdQueueActivity: (activityId) => {
      const nowMs = activeClock.now();
      const res = enqueueActivity(get().state, activityId, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      playUiTone('click', res.state.settings.soundMuted);
      publishRoomSnapshot(res.state, nowMs);
      void persistState(res.state, false);
      set({
        state: res.state,
        nowMs,
        toastMessage: 'Added to your upcoming queue.',
        toastTone: 'info',
      });
    },

    cmdRemoveQueuedActivity: (queueId) => {
      const next = removeQueuedActivity(get().state, queueId);
      playUiTone('click', next.settings.soundMuted);
      void persistState(next, false);
      set({ state: next });
    },

    cmdCancelActivity: () => {
      const nowMs = activeClock.now();
      const prev = get().state;
      const next = cancelActiveActivity(prev, nowMs);
      const cashDelta = next.economy.cashCents - prev.economy.cashCents;
      playUiTone('click', next.settings.soundMuted);
      publishRoomSnapshot(next, nowMs);
      void persistState(next, true);
      set({
        state: next,
        nowMs,
        toastMessage:
          cashDelta > 0
            ? `Stopped early · Kept +${formatCashCents(cashDelta)} for completed units.`
            : 'Stopped early — completed units awarded.',
        toastTone: 'info',
      });
    },

    cmdAllocateAttribute: (attributeId) => {
      const res = allocateAttributePoint(get().state, attributeId);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      playUiTone('earn', res.state.settings.soundMuted);
      void persistState(res.state, true);
      set({
        state: res.state,
        toastMessage: `Increased ${attributeId[0].toUpperCase()}${attributeId.slice(1)} by +1.`,
        toastTone: 'success',
      });
    },

    cmdToggleTechnique: (techniqueId) => {
      const res = toggleTechniqueInLoadout(get().state, techniqueId);
      if (!res.changed) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error ?? 'Could not update build.', toastTone: 'error' });
        return;
      }
      const next: GameState = { ...get().state, build: res.loadout };
      playUiTone('click', next.settings.soundMuted);
      void persistState(next, true);
      set({ state: next, toastMessage: null });
    },

    cmdOrderEquipment: (itemId) => {
      const nowMs = activeClock.now();
      const res = orderEquipment(get().state, itemId, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      playUiTone('order', res.state.settings.soundMuted);
      publishRoomSnapshot(res.state, nowMs);
      void persistState(res.state, true);
      set({
        state: res.state,
        nowMs,
        toastMessage: `Delivery ordered — arrives in ${EQUIPMENT_CATALOG[itemId]?.deliveryDurationSec ?? 15}s.`,
        toastTone: 'success',
      });
    },

    cmdCancelDelivery: (orderId) => {
      const nowMs = activeClock.now();
      const res = cancelDeliveryOrder(get().state, orderId, nowMs);
      if (!res.canceled) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error ?? 'Cannot cancel.', toastTone: 'error' });
        return;
      }
      playUiTone('click', res.state.settings.soundMuted);
      publishRoomSnapshot(res.state, nowMs);
      void persistState(res.state, true);
      set({
        state: res.state,
        nowMs,
        toastMessage: 'Order canceled before dispatch — full Cash refunded.',
        toastTone: 'info',
      });
    },

    cmdEquipOwnedItem: (itemId) => {
      const nowMs = activeClock.now();
      const res = equipOwnedItem(get().state, itemId);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      const def = EQUIPMENT_CATALOG[itemId];
      playUiTone('click', res.state.settings.soundMuted);
      publishRoomSnapshot(res.state, nowMs, def?.slot ?? null);
      void persistState(res.state, true);
      set({
        state: res.state,
        nowMs,
        toastMessage: def ? `Installed ${def.name} in your room.` : 'Room item updated.',
        toastTone: 'success',
      });
    },

    cmdStartCompetition: (venueId, budgetCents) => {
      const nowMs = activeClock.now();
      const res = startCompetitionSession(get().state, venueId, budgetCents, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      playUiTone('card', res.state.settings.soundMuted);
      publishRoomSnapshot(res.state, nowMs);
      void persistState(res.state, true);
      set({
        state: res.state,
        nowMs,
        activeTab: 'career',
        activeReplayResult: res.state.pendingCompetition?.result ?? null,
        toastMessage: null,
      });
    },

    openReplay: (result) => {
      playUiTone('click', get().state.settings.soundMuted);
      set({ activeReplayResult: result, activeTab: 'career' });
    },

    closeReplay: () => {
      playUiTone('click', get().state.settings.soundMuted);
      set({ activeReplayResult: null });
    },

    toggleSoundMuted: () => {
      const prev = get().state;
      const next: GameState = {
        ...prev,
        settings: { ...prev.settings, soundMuted: !prev.settings.soundMuted },
      };
      void persistState(next, false);
      set({ state: next });
    },

    toggleReducedMotion: () => {
      const prev = get().state;
      const nowMs = activeClock.now();
      const next: GameState = {
        ...prev,
        settings: { ...prev.settings, reducedMotion: !prev.settings.reducedMotion },
      };
      publishRoomSnapshot(next, nowMs);
      void persistState(next, false);
      set({ state: next });
    },

    toggleAdvancedDefault: () => {
      const prev = get().state;
      const next: GameState = {
        ...prev,
        settings: {
          ...prev.settings,
          advancedModeDefault: !prev.settings.advancedModeDefault,
        },
      };
      void persistState(next, false);
      set({ state: next });
    },

    resetSave: async () => {
      await activeStorage.clear();
      const nowMs = activeClock.now();
      const fresh = createInitialGameState('student', nowMs);
      publishRoomSnapshot(fresh, nowMs);
      set({
        state: fresh,
        nowMs,
        activeTab: 'home',
        activeReplayResult: null,
        storageWarning: null,
        multiTabConflict: false,
        futureSchemaLocked: false,
        lastCompletionFeedback: null,
        toastMessage: 'Career save cleared.',
        toastTone: 'info',
      });
    },

    clearToast: () => set({ toastMessage: null }),
  };
});
