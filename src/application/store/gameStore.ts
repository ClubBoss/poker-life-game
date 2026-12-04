import { create } from 'zustand';
import { playUiTone } from '../../adapters/audio/soundFx';
import { SystemClock, type Clock } from '../../adapters/clock/clock';
import {
  BrowserSaveStorageAdapter,
  type SaveStorageAdapter,
} from '../../adapters/storage/saveStorage';
import { EQUIPMENT_CATALOG } from '../../content/catalogs/gameCatalog';
import {
  allocateAttributePoint,
  cancelActiveActivity,
  cancelDeliveryOrder,
  createInitialGameState,
  enqueueActivity,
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

interface GameStoreState {
  hydrated: boolean;
  state: GameState;
  nowMs: number;
  activeTab: NavTab;
  worldSubTab: 'shop' | 'rivals' | 'journal' | 'settings';
  toastMessage: string | null;
  toastTone: 'info' | 'success' | 'error';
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
  cmdStartActivity: (activityId: string) => void;
  cmdQueueActivity: (activityId: string) => void;
  cmdRemoveQueuedActivity: (queueId: string) => void;
  cmdCancelActivity: () => void;
  cmdAllocateAttribute: (attributeId: AttributeId) => void;
  cmdToggleTechnique: (techniqueId: string) => void;
  cmdOrderEquipment: (itemId: string) => void;
  cmdCancelDelivery: (orderId: string) => void;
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

function scheduleSave(state: GameState): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    activeStorage.save(state).catch(() => {});
  }, 120);
}

function publishRoomSnapshot(state: GameState): void {
  const hasPendingDelivery = state.deliveries.some(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );
  const hasOnlineCompetition = Boolean(
    state.pendingCompetition &&
      !state.pendingCompetition.settled &&
      state.pendingCompetition.result.environment === 'online',
  );
  const activeCategory = state.pendingCompetition
    ? 'competition'
    : state.activeActivity?.category ?? 'idle';

  gameBridge.publishRoom({
    installedEquipment: { ...state.installedEquipment },
    activeCategory,
    activeActivityId: state.activeActivity?.activityId ?? null,
    hasPendingDelivery,
    hasOnlineCompetition,
    reducedMotion: state.settings.reducedMotion,
    energy: state.needs.energy,
    tilt: state.needs.tilt,
  });
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  hydrated: false,
  state: createInitialGameState('student', Date.now()),
  nowMs: Date.now(),
  activeTab: 'home',
  worldSubTab: 'shop',
  toastMessage: null,
  toastTone: 'info',
  activeReplayResult: null,

  init: async (clock, storage) => {
    if (clock) activeClock = clock;
    if (storage) activeStorage = storage;

    const nowMs = activeClock.now();
    const loaded = await activeStorage.load();
    const urlAutostart =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';

    let nextState: GameState;
    if (loaded) {
      nextState = processClockTick(loaded, nowMs, {
        recordOfflineSummaryIfSignificant: true,
      });
      if (urlAutostart) {
        nextState = {
          ...nextState,
          careerStarted: true,
          story: { ...nextState.story, mentorIntroSeen: true },
        };
      }
      await activeStorage.save(nextState);
    } else {
      nextState = createInitialGameState('student', nowMs);
      if (urlAutostart) {
        nextState = {
          ...nextState,
          careerStarted: true,
          story: { ...nextState.story, mentorIntroSeen: true },
        };
        await activeStorage.save(nextState);
      }
    }

    publishRoomSnapshot(nextState);
    set({ hydrated: true, state: nextState, nowMs });
  },

  tick: () => {
    const nowMs = activeClock.now();
    const prev = get().state;
    const next = processClockTick(prev, nowMs);

    if (next !== prev) {
      const prevInstalledCount = prev.ownedItemIds.length;
      const nextInstalledCount = next.ownedItemIds.length;
      const justSettledComp =
        prev.pendingCompetition !== null && next.pendingCompetition === null;

      let toastMessage = get().toastMessage;
      let toastTone = get().toastTone;

      if (nextInstalledCount > prevInstalledCount) {
        const addedId = next.ownedItemIds.find((id) => !prev.ownedItemIds.includes(id));
        const itemName = addedId ? EQUIPMENT_CATALOG[addedId]?.name ?? 'Upgrade' : 'Upgrade';
        toastMessage = `${itemName} arrived and was installed in your room.`;
        toastTone = 'success';
        playUiTone('complete', next.settings.soundMuted);
      } else if (justSettledComp && next.lastCompletedCompetition) {
        toastMessage = 'Poker session completed and settled.';
        toastTone = 'success';
        playUiTone('complete', next.settings.soundMuted);
      } else if (prev.activeActivity && !next.activeActivity) {
        toastMessage = 'Activity finished — progress saved.';
        toastTone = 'success';
        playUiTone('earn', next.settings.soundMuted);
      }

      publishRoomSnapshot(next);
      scheduleSave(next);
      set({
        state: next,
        nowMs,
        toastMessage,
        toastTone,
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
    publishRoomSnapshot(fresh);
    activeStorage.save(fresh).catch(() => {});
    set({
      state: fresh,
      nowMs,
      activeTab: 'home',
      activeReplayResult: null,
    });
  },

  continueCareer: () => {
    const prev = get().state;
    const next = { ...prev, careerStarted: true };
    playUiTone('click', next.settings.soundMuted);
    publishRoomSnapshot(next);
    scheduleSave(next);
    set({ state: next });
  },

  dismissMentorIntro: () => {
    const prev = get().state;
    const next: GameState = {
      ...prev,
      story: { ...prev.story, mentorIntroSeen: true },
    };
    playUiTone('click', next.settings.soundMuted);
    scheduleSave(next);
    set({ state: next });
  },

  dismissOfflineSummary: () => {
    const prev = get().state;
    const next: GameState = { ...prev, offlineSummary: null };
    scheduleSave(next);
    set({ state: next });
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
    publishRoomSnapshot(res.state);
    scheduleSave(res.state);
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
    publishRoomSnapshot(res.state);
    scheduleSave(res.state);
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
    scheduleSave(next);
    set({ state: next });
  },

  cmdCancelActivity: () => {
    const nowMs = activeClock.now();
    const next = cancelActiveActivity(get().state, nowMs);
    playUiTone('click', next.settings.soundMuted);
    publishRoomSnapshot(next);
    scheduleSave(next);
    set({
      state: next,
      nowMs,
      toastMessage: 'Stopped early — completed units awarded.',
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
    scheduleSave(res.state);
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
    scheduleSave(next);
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
    publishRoomSnapshot(res.state);
    scheduleSave(res.state);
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
    publishRoomSnapshot(res.state);
    scheduleSave(res.state);
    set({
      state: res.state,
      nowMs,
      toastMessage: 'Order canceled before dispatch — full Cash refunded.',
      toastTone: 'info',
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
    publishRoomSnapshot(res.state);
    activeStorage.save(res.state).catch(() => {});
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
    scheduleSave(next);
    set({ state: next });
  },

  toggleReducedMotion: () => {
    const prev = get().state;
    const next: GameState = {
      ...prev,
      settings: { ...prev.settings, reducedMotion: !prev.settings.reducedMotion },
    };
    publishRoomSnapshot(next);
    scheduleSave(next);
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
    scheduleSave(next);
    set({ state: next });
  },

  resetSave: async () => {
    await activeStorage.clear();
    const nowMs = activeClock.now();
    const fresh = createInitialGameState('student', nowMs);
    publishRoomSnapshot(fresh);
    set({
      state: fresh,
      nowMs,
      activeTab: 'home',
      activeReplayResult: null,
      toastMessage: 'Career save cleared.',
      toastTone: 'info',
    });
  },

  clearToast: () => set({ toastMessage: null }),
}));
