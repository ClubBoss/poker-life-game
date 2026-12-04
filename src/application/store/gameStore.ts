import { create } from 'zustand';
import { playUiTone } from '../../adapters/audio/soundFx';
import { SystemClock, type Clock } from '../../adapters/clock/clock';
import { localDiagnostics } from '../../adapters/diagnostics/localDiagnostics';
import {
  BrowserSaveStorageAdapter,
  FutureSchemaError,
  SaveConflictError,
  WRITER_LEASE_KEY,
  type SaveStorageAdapter,
} from '../../adapters/storage/saveStorage';
import { ACTIVITIES_CATALOG, EQUIPMENT_CATALOG, VENUES_CATALOG } from '../../content/catalogs/gameCatalog';
import {
  dismissDiscoveryHint,
  markFeatureSeen,
  setGuidanceSkipped,
  syncDiscoveryState,
} from '../../core/discovery/discovery';
import { formatCashCents } from '../../core/economy/ledger';
import {
  allocateAttributePoint,
  cancelActiveActivity,
  cancelDeliveryOrder,
  createInitialGameState,
  dismissStoppedQueueNotice,
  enqueueActivity,
  equipOwnedItem,
  getCompletedActivityReceipt,
  orderEquipment,
  processClockTick,
  removeQueuedActivity,
  replaceQueuedActivity,
  startActivity,
  startCompetitionSession,
  toggleTechniqueInLoadout,
} from '../../core/engine';
import { isActivityOffHome } from '../../core/progression/effects';
import type {
  AttributeId,
  BackgroundId,
  FeatureId,
  GameState,
  PokerSessionResult,
} from '../../core/types';
import { gameBridge, type RoomCameraMode } from '../../game/bridge/gameBridge';

export type NavTab = 'home' | 'career' | 'character' | 'world';
export type WorldSubTab = 'shop' | 'rivals' | 'journal';
export type CareerSubTab = 'practice' | 'online' | 'live';
export type CharacterSubTab = 'attributes' | 'skills' | 'tactics' | 'gear';

export interface ActivityCompletionFeedback {
  id: string;
  activityName: string;
  category: string;
  cashDeltaCents: number;
  careerXpDelta: number;
  skillXpDelta: number;
  skillName?: string;
  energyDelta: number;
  endedEarly: boolean;
  unitsCompleted: number;
  totalUnits: number;
  nextStartedActivityName: string | null;
  timestampMs: number;
}

export interface InstalledItemFeedback {
  itemId: string;
  itemName: string;
  slot: string;
  timestampMs: number;
}

interface GameStoreState {
  hydrated: boolean;
  state: GameState;
  nowMs: number;
  activeTab: NavTab;
  worldSubTab: WorldSubTab;
  careerSubTab: CareerSubTab;
  characterSubTab: CharacterSubTab;
  shopFocusItemId: string | null;
  careerFocusVenueId: string | null;
  roomCameraMode: RoomCameraMode;
  profileSheetOpen: boolean;
  toastMessage: string | null;
  toastTone: 'info' | 'success' | 'error';
  storageWarning: string | null;
  multiTabConflict: boolean;
  futureSchemaLocked: boolean;
  lastCompletionFeedback: ActivityCompletionFeedback | null;
  lastInstalledFeedback: InstalledItemFeedback | null;
  activeReplayResult: PokerSessionResult | null;

  // Actions
  init: (clock?: Clock, storage?: SaveStorageAdapter) => Promise<void>;
  tick: () => void;
  setActiveTab: (tab: NavTab) => void;
  setWorldSubTab: (sub: WorldSubTab) => void;
  setCareerSubTab: (sub: CareerSubTab) => void;
  setCharacterSubTab: (sub: CharacterSubTab) => void;
  setRoomCameraMode: (mode: RoomCameraMode) => void;
  openShopFocused: (itemId?: string) => void;
  openCareerFocused: (subTab: CareerSubTab, venueId?: string) => void;
  openCharacterFocused: (subTab?: CharacterSubTab) => void;
  setProfileSheetOpen: (open: boolean) => void;
  recordHomeRendered: () => void;
  startNewCareer: (backgroundId: BackgroundId, heroName?: string) => void;
  continueCareer: () => void;
  dismissMentorIntro: () => void;
  cmdMarkFeatureSeen: (featureId: FeatureId) => void;
  cmdDismissDiscoveryHint: (hintId: string) => void;
  cmdSetGuidanceSkipped: (skipped: boolean) => void;
  dismissOfflineSummary: () => void;
  dismissStorageWarning: () => void;
  cmdDismissStoppedQueueNotice: () => void;
  clearCompletionFeedback: () => void;
  clearInstalledFeedback: () => void;
  reloadLatestFromStorage: () => Promise<void>;
  takeOverMultiTabSession: () => Promise<void>;
  cmdStartActivity: (activityId: string) => void;
  cmdQueueActivity: (activityId: string) => void;
  cmdReplaceQueuedActivity: (queueId: string, newActivityId: string) => void;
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
  resetSave: (options?: { forceClearFutureSchema?: boolean }) => Promise<void>;
  clearToast: () => void;
}

let activeClock: Clock = new SystemClock();
let activeStorage: SaveStorageAdapter = new BrowserSaveStorageAdapter();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let lastSavedAtMs = 0;
let writeGeneration = 0;

// Multi-tab single-writer coordination
const TAB_ID = `tab_${Math.random().toString(36).slice(2, 10)}_${Date.now()}`;
const TAB_CHANNEL_NAME = 'poker_life_tabs_v1';
let tabChannel: BroadcastChannel | null = null;
let tabListenersRegistered = false;

function cancelPendingSaves(): void {
  writeGeneration += 1;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
}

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
    (prev.discovery?.unlockedIds.length ?? 0) !== (next.discovery?.unlockedIds.length ?? 0) ||
    prev.deliveries.some((d, i) => d.status !== next.deliveries[i]?.status)
  );
}

function publishRoomSnapshot(
  state: GameState,
  nowMs: number,
  justInstalledSlot?: string | null,
  cameraMode: RoomCameraMode = 'room',
): void {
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
    cameraMode,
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
  const persistState = async (
    state: GameState,
    immediate = false,
    forceTakeover = false,
  ): Promise<string | null> => {
    if (get().futureSchemaLocked) {
      return null;
    }
    if (!forceTakeover && get().multiTabConflict) {
      return null;
    }

    const expectedGen = writeGeneration;

    const runSave = async (): Promise<string | null> => {
      if (expectedGen !== writeGeneration) {
        return null;
      }
      if (get().futureSchemaLocked || (!forceTakeover && get().multiTabConflict)) {
        return null;
      }
      try {
        await activeStorage.save(state, {
          tabId: TAB_ID,
          expectedRevision: activeStorage.getKnownRevision?.(),
          forceTakeover,
        });
        lastSavedAtMs = activeClock.now();
        broadcastTabSave();
        if (get().storageWarning && !get().futureSchemaLocked) {
          set({ storageWarning: null });
        }
        return null;
      } catch (err) {
        if (err instanceof FutureSchemaError) {
          cancelPendingSaves();
          const msg =
            'A newer version of Poker Life saved data on this browser. Saving is paused to protect that save.';
          set({
            futureSchemaLocked: true,
            storageWarning: msg,
          });
          return msg;
        }
        if (err instanceof SaveConflictError) {
          cancelPendingSaves();
          set({ multiTabConflict: true });
          return null;
        }
        const msg =
          err instanceof Error
            ? `Save failed: ${err.message}`
            : 'Could not save progress to local storage.';
        set({ storageWarning: msg });
        return msg;
      }
    };

    if (immediate) {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      return await runSave();
    }

    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void runSave();
    }, 150);
    return null;
  };

  const setupMultiTabGuard = () => {
    if (tabListenersRegistered || typeof window === 'undefined') return;
    tabListenersRegistered = true;

    const onExternalConflict = () => {
      cancelPendingSaves();
      set({ multiTabConflict: true });
    };

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        tabChannel = new BroadcastChannel(TAB_CHANNEL_NAME);
        tabChannel.onmessage = (event: MessageEvent<{ type?: string; tabId?: string }>) => {
          if (event.data?.type === 'save_written' && event.data.tabId !== TAB_ID) {
            onExternalConflict();
          }
        };
      } catch {
        tabChannel = null;
      }
    }

    window.addEventListener('storage', (event) => {
      if (event.key === 'poker_life_save_v1' && event.newValue) {
        onExternalConflict();
      } else if (event.key === WRITER_LEASE_KEY && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue) as { tabId?: string };
          if (parsed.tabId && parsed.tabId !== TAB_ID) {
            onExternalConflict();
          }
        } catch {
          // Ignore malformed lease event
        }
      }
    });

    const release = () => {
      activeStorage.releaseLease?.(TAB_ID);
    };
    window.addEventListener('pagehide', release);
    window.addEventListener('beforeunload', release);
  };

  return {
    hydrated: false,
    state: createInitialGameState('student', Date.now()),
    nowMs: Date.now(),
    activeTab: 'home',
    worldSubTab: 'shop',
    careerSubTab: 'practice',
    characterSubTab: 'attributes',
    shopFocusItemId: null,
    careerFocusVenueId: null,
    roomCameraMode: 'room',
    profileSheetOpen: false,
    toastMessage: null,
    toastTone: 'info',
    storageWarning: null,
    multiTabConflict: false,
    futureSchemaLocked: false,
    lastCompletionFeedback: null,
    lastInstalledFeedback: null,
    activeReplayResult: null,

    init: async (clock, storage) => {
      cancelPendingSaves();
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

      if (detailed.futureSchemaDetected) {
        const fresh = createInitialGameState('student', nowMs);
        publishRoomSnapshot(fresh, nowMs);
        set({
          hydrated: true,
          state: fresh,
          nowMs,
          futureSchemaLocked: true,
          multiTabConflict: false,
          storageWarning:
            'A newer version of Poker Life saved data on this browser. Saving is paused to protect that save.',
        });
        return;
      }

      // Acquire single-writer lease; if another live tab already owns it, pause writes cleanly
      const leaseGranted = activeStorage.acquireLease
        ? activeStorage.acquireLease(TAB_ID, false)
        : true;

      let nextState: GameState;
      let storageWarning: string | null = null;
      if (detailed.recoveredFromBackup) {
        storageWarning = 'Recovered your career from the backup checkpoint after a storage hiccup.';
      }

      // Reset conflict/lock flags before hydration save attempt
      set({
        multiTabConflict: !leaseGranted,
        futureSchemaLocked: false,
        storageWarning,
      });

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
        if (leaseGranted) {
          const persistErr = await persistState(nextState, true);
          if (persistErr) {
            storageWarning = persistErr;
          }
        }
      } else {
        nextState = createInitialGameState('student', nowMs);
        if (urlAutostart) {
          nextState = {
            ...nextState,
            careerStarted: true,
            story: { ...nextState.story, mentorIntroSeen: true },
          };
          if (leaseGranted) {
            const persistErr = await persistState(nextState, true);
            if (persistErr) {
              storageWarning = persistErr;
            }
          }
        }
      }

      publishRoomSnapshot(nextState, nowMs);
      set({
        hydrated: true,
        state: nextState,
        nowMs,
        storageWarning: get().storageWarning ?? storageWarning,
        multiTabConflict: get().multiTabConflict || !leaseGranted,
        futureSchemaLocked: get().futureSchemaLocked,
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
        const completedReceipt = getCompletedActivityReceipt(prev, next, nowMs, false);

        const nextIsOffHome =
          (next.activeActivity ? isActivityOffHome(next.activeActivity.activityId) : false) ||
          Boolean(
            next.pendingCompetition &&
              !next.pendingCompetition.settled &&
              next.pendingCompetition.result.environment === 'live',
          );
        const nextCameraMode: RoomCameraMode = nextIsOffHome ? get().roomCameraMode : 'room';

        let toastMessage = get().toastMessage;
        let toastTone = get().toastTone;
        let justInstalledSlot: string | null = null;
        let lastCompletionFeedback = get().lastCompletionFeedback;
        let lastInstalledFeedback = get().lastInstalledFeedback;

        if (nextInstalledCount > prevInstalledCount) {
          const addedId = next.ownedItemIds.find((id) => !prev.ownedItemIds.includes(id));
          const def = addedId ? EQUIPMENT_CATALOG[addedId] : undefined;
          const itemName = def?.name ?? 'Upgrade';
          justInstalledSlot = def?.slot ?? null;
          lastInstalledFeedback = {
            itemId: addedId ?? 'upgrade',
            itemName,
            slot: def?.slot ?? 'room',
            timestampMs: nowMs,
          };
          toastMessage = `${itemName} installed in your room.`;
          toastTone = 'success';
          playUiTone('complete', next.settings.soundMuted);
        }

        if (justSettledComp && next.lastCompletedCompetition) {
          const netCents =
            next.lastCompletedCompetition.netChips * next.lastCompletedCompetition.chipValueCents;
          toastMessage =
            next.lastCompletedCompetition.accountingType === 'practice'
              ? 'Practice sparring finished — hand log ready.'
              : `Session settled (${netCents >= 0 ? '+' : ''}${formatCashCents(netCents)}).`;
          toastTone = 'success';
          playUiTone('complete', next.settings.soundMuted);
        }

        if (completedReceipt && prev.activeActivity) {
          const energyDelta = Math.round(next.needs.energy - prev.needs.energy);
          lastCompletionFeedback = {
            id: completedReceipt.instanceId,
            activityName: completedReceipt.title,
            category: prev.activeActivity.category,
            cashDeltaCents: completedReceipt.cashEarnedCents,
            careerXpDelta: completedReceipt.careerXpEarned,
            skillXpDelta: completedReceipt.skillXpEarned,
            skillName: completedReceipt.skillName,
            energyDelta,
            endedEarly: false,
            unitsCompleted: completedReceipt.unitsCompleted,
            totalUnits: completedReceipt.totalUnits,
            nextStartedActivityName: completedReceipt.nextStartedActivityName,
            timestampMs: nowMs,
          };
          localDiagnostics.record('first_action_completed', nowMs, prev.activeActivity.activityId);
          if (completedReceipt.cashEarnedCents > 0 || completedReceipt.careerXpEarned > 0) {
            localDiagnostics.record('first_reward_received', nowMs, prev.activeActivity.activityId);
          }
          // Single coalesced toast when away from Home (Home shows integrated completion receipt)
          if (get().activeTab !== 'home' && nextInstalledCount === prevInstalledCount) {
            const rewardStr =
              completedReceipt.cashEarnedCents > 0
                ? `+${formatCashCents(completedReceipt.cashEarnedCents)}`
                : completedReceipt.skillXpEarned > 0
                  ? `+${completedReceipt.skillXpEarned} XP`
                  : 'Done';
            const nextSuffix = completedReceipt.nextStartedActivityName
              ? ` · Up next: ${completedReceipt.nextStartedActivityName}`
              : '';
            toastMessage = `${completedReceipt.title} complete (${rewardStr})${nextSuffix}`;
            toastTone = 'success';
          }
          playUiTone('earn', next.settings.soundMuted);
        }

        // Record newly unlocked discovery features in local-only diagnostics
        const prevUnlocked = new Set(prev.discovery?.unlockedIds ?? []);
        for (const fid of next.discovery?.unlockedIds ?? []) {
          if (!prevUnlocked.has(fid)) {
            localDiagnostics.record('feature_introduced', nowMs, fid);
          }
        }

        if (meaningful || nextCameraMode !== get().roomCameraMode) {
          publishRoomSnapshot(next, nowMs, justInstalledSlot, nextCameraMode);
          void persistState(next, justSettledComp || nextInstalledCount > prevInstalledCount);
        } else if (next.activeActivity && nowMs - lastSavedAtMs >= 10_000) {
          // Periodic checkpoint during long activities without hammering disk every 500ms
          void persistState(next, false);
        }

        set({
          state: next,
          nowMs,
          roomCameraMode: nextCameraMode,
          toastMessage,
          toastTone,
          lastCompletionFeedback,
          lastInstalledFeedback,
          activeReplayResult:
            justSettledComp && next.lastCompletedCompetition && get().activeTab === 'career'
              ? next.lastCompletedCompetition
              : get().activeReplayResult,
        });
      } else {
        // Renew writer lease periodically while this tab is actively driving the clock
        if (!get().futureSchemaLocked && nowMs - lastSavedAtMs >= 4_000) {
          activeStorage.acquireLease?.(TAB_ID, false);
        }
        set({ nowMs });
      }
    },

    setActiveTab: (tab) => {
      const prev = get().state;
      const nowMs = activeClock.now();
      playUiTone('click', prev.settings.soundMuted);

      let next = prev;
      if (tab === 'world') {
        next = markFeatureSeen(next, 'room_shop');
        if (get().worldSubTab === 'rivals') {
          next = markFeatureSeen(next, 'world_rivals');
        }
        localDiagnostics.record('feature_opened', nowMs, 'room_shop');
      } else if (tab === 'career') {
        next = markFeatureSeen(next, 'poker_practice');
        if (next.discovery?.unlockedIds.includes('poker_cash')) {
          next = markFeatureSeen(next, 'poker_cash');
        }
        localDiagnostics.record('feature_opened', nowMs, 'poker_practice');
      } else if (tab === 'character') {
        next = markFeatureSeen(next, 'character_stats');
        localDiagnostics.record('feature_opened', nowMs, 'character_stats');
      }

      if (next !== prev) {
        void persistState(next, false);
      }
      set({
        activeTab: tab,
        state: next,
        profileSheetOpen: false,
      });
    },

    setWorldSubTab: (sub) => {
      const prev = get().state;
      const nowMs = activeClock.now();
      playUiTone('click', prev.settings.soundMuted);
      let next = prev;
      if (sub === 'shop') next = markFeatureSeen(next, 'room_shop');
      if (sub === 'rivals') {
        next = markFeatureSeen(next, 'world_rivals');
        localDiagnostics.record('feature_opened', nowMs, 'world_rivals');
      }
      if (next !== prev) void persistState(next, false);
      set({ worldSubTab: sub, state: next });
    },

    setCareerSubTab: (sub) => {
      const prev = get().state;
      playUiTone('click', prev.settings.soundMuted);
      let next = prev;
      if (sub === 'online' || sub === 'live') {
        next = markFeatureSeen(next, 'poker_cash');
      }
      if (next !== prev) void persistState(next, false);
      set({ careerSubTab: sub, state: next });
    },

    setCharacterSubTab: (sub) => {
      const prev = get().state;
      const nowMs = activeClock.now();
      playUiTone('click', prev.settings.soundMuted);
      let next = prev;
      if (sub === 'tactics') {
        next = markFeatureSeen(next, 'tactical_build');
        localDiagnostics.record('feature_opened', nowMs, 'tactical_build');
      }
      if (next !== prev) void persistState(next, false);
      set({ characterSubTab: sub, state: next });
    },

    setRoomCameraMode: (mode) => {
      const state = get().state;
      const nowMs = activeClock.now();
      playUiTone('click', state.settings.soundMuted);
      // Pure view toggle: never mutates GameState, clock, RNG, or ledger
      publishRoomSnapshot(state, nowMs, null, mode);
      set({ roomCameraMode: mode });
    },

    openShopFocused: (itemId) => {
      const prev = get().state;
      const nowMs = activeClock.now();
      const next = markFeatureSeen(prev, 'room_shop');
      playUiTone('click', next.settings.soundMuted);
      localDiagnostics.record('feature_opened', nowMs, 'room_shop');
      if (next !== prev) void persistState(next, false);
      set({
        activeTab: 'world',
        worldSubTab: 'shop',
        shopFocusItemId: itemId ?? null,
        profileSheetOpen: false,
        state: next,
      });
    },

    openCareerFocused: (subTab, venueId) => {
      const prev = get().state;
      const nowMs = activeClock.now();
      let next = markFeatureSeen(prev, 'poker_practice');
      if (subTab === 'online' || subTab === 'live') {
        next = markFeatureSeen(next, 'poker_cash');
      }
      playUiTone('click', next.settings.soundMuted);
      localDiagnostics.record('feature_opened', nowMs, subTab === 'practice' ? 'poker_practice' : 'poker_cash');
      if (next !== prev) void persistState(next, false);
      set({
        activeTab: 'career',
        careerSubTab: subTab,
        careerFocusVenueId: venueId ?? null,
        profileSheetOpen: false,
        state: next,
      });
    },

    openCharacterFocused: (subTab = 'attributes') => {
      const prev = get().state;
      const nowMs = activeClock.now();
      let next = markFeatureSeen(prev, 'character_stats');
      if (subTab === 'tactics') {
        next = markFeatureSeen(next, 'tactical_build');
      }
      playUiTone('click', next.settings.soundMuted);
      localDiagnostics.record('feature_opened', nowMs, 'character_stats');
      if (next !== prev) void persistState(next, false);
      set({
        activeTab: 'character',
        characterSubTab: subTab,
        profileSheetOpen: false,
        state: next,
      });
    },

    setProfileSheetOpen: (open) => {
      playUiTone('click', get().state.settings.soundMuted);
      set({ profileSheetOpen: open });
    },

    recordHomeRendered: () => {
      localDiagnostics.record('actionable_home_rendered', activeClock.now());
    },

    startNewCareer: (backgroundId, heroName = 'Alex') => {
      if (get().futureSchemaLocked) {
        set({
          toastMessage:
            'A newer-version save is protected on this browser. Saving remains paused.',
          toastTone: 'error',
        });
        return;
      }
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
        worldSubTab: 'shop',
        careerSubTab: 'practice',
        characterSubTab: 'attributes',
        shopFocusItemId: null,
        careerFocusVenueId: null,
        roomCameraMode: 'room',
        profileSheetOpen: false,
        activeReplayResult: null,
        multiTabConflict: false,
        lastCompletionFeedback: null,
        lastInstalledFeedback: null,
      });
      publishRoomSnapshot(fresh, nowMs, null, 'room');
      void persistState(fresh, true);
    },

    continueCareer: () => {
      if (get().futureSchemaLocked) {
        set({
          toastMessage:
            'A newer-version save is protected on this browser and cannot be loaded by this build.',
          toastTone: 'error',
        });
        return;
      }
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
      const nowMs = activeClock.now();
      const next = dismissDiscoveryHint(
        {
          ...prev,
          story: { ...prev.story, mentorIntroSeen: true },
        },
        'mentor_welcome',
      );
      localDiagnostics.record('hint_dismissed', nowMs, 'mentor_welcome');
      playUiTone('click', next.settings.soundMuted);
      void persistState(next, true);
      set({ state: next });
    },

    cmdMarkFeatureSeen: (featureId) => {
      const prev = get().state;
      const next = markFeatureSeen(prev, featureId);
      if (next !== prev) {
        void persistState(next, false);
        set({ state: next });
      }
    },

    cmdDismissDiscoveryHint: (hintId) => {
      const prev = get().state;
      const nowMs = activeClock.now();
      let next = dismissDiscoveryHint(prev, hintId);
      if (hintId === 'mentor_welcome') {
        next = {
          ...next,
          story: { ...next.story, mentorIntroSeen: true },
        };
      }
      localDiagnostics.record('hint_dismissed', nowMs, hintId);
      playUiTone('click', next.settings.soundMuted);
      void persistState(next, true);
      set({ state: next });
    },

    cmdSetGuidanceSkipped: (skipped) => {
      const prev = get().state;
      const next = setGuidanceSkipped(prev, skipped);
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

    cmdDismissStoppedQueueNotice: () => {
      const next = dismissStoppedQueueNotice(get().state);
      if (next !== get().state) {
        void persistState(next, false);
        set({ state: next });
      }
    },

    clearCompletionFeedback: () => set({ lastCompletionFeedback: null }),

    clearInstalledFeedback: () => set({ lastInstalledFeedback: null }),

    reloadLatestFromStorage: async () => {
      cancelPendingSaves();
      set({ multiTabConflict: false });
      await get().init();
    },

    takeOverMultiTabSession: async () => {
      if (get().futureSchemaLocked) return;
      cancelPendingSaves();
      activeStorage.acquireLease?.(TAB_ID, true);
      set({ multiTabConflict: false });
      await persistState(get().state, true, true);
    },

    cmdStartActivity: (activityId) => {
      if (get().futureSchemaLocked || get().multiTabConflict) {
        set({ toastMessage: 'Saving is paused. Resolve the safety banner above first.', toastTone: 'error' });
        return;
      }
      const nowMs = activeClock.now();
      const res = startActivity(get().state, activityId, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      let next: GameState = { ...res.state, discovery: syncDiscoveryState(res.state) };
      const startedDef = ACTIVITIES_CATALOG[activityId];
      if (startedDef?.category === 'study') {
        next = markFeatureSeen(next, 'study_desk');
      }
      localDiagnostics.record('first_action_started', nowMs, activityId);
      playUiTone('click', next.settings.soundMuted);
      // G04-A1: Stay in your room by default when Alex leaves for work!
      publishRoomSnapshot(next, nowMs, null, 'room');
      void persistState(next, true);
      set({
        state: next,
        nowMs,
        roomCameraMode: 'room',
        toastMessage: null,
        lastCompletionFeedback: null,
      });
    },

    cmdQueueActivity: (activityId) => {
      if (get().futureSchemaLocked || get().multiTabConflict) {
        set({ toastMessage: 'Saving is paused. Resolve the safety banner above first.', toastTone: 'error' });
        return;
      }
      const nowMs = activeClock.now();
      const res = enqueueActivity(get().state, activityId, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      const next = markFeatureSeen(
        { ...res.state, discovery: syncDiscoveryState(res.state) },
        'activity_queue',
      );
      const actName = ACTIVITIES_CATALOG[activityId]?.name ?? 'Activity';
      playUiTone('click', next.settings.soundMuted);
      publishRoomSnapshot(next, nowMs, null, get().roomCameraMode);
      void persistState(next, false);
      set({
        state: next,
        nowMs,
        toastMessage: `Planned next: ${actName}.`,
        toastTone: 'info',
      });
    },

    cmdReplaceQueuedActivity: (queueId, newActivityId) => {
      if (get().futureSchemaLocked || get().multiTabConflict) {
        set({ toastMessage: 'Saving is paused. Resolve the safety banner above first.', toastTone: 'error' });
        return;
      }
      const nowMs = activeClock.now();
      const res = replaceQueuedActivity(get().state, queueId, newActivityId, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      const actName = ACTIVITIES_CATALOG[newActivityId]?.name ?? 'Activity';
      playUiTone('click', res.state.settings.soundMuted);
      void persistState(res.state, false);
      set({
        state: res.state,
        nowMs,
        toastMessage: `Replaced planned slot with ${actName}.`,
        toastTone: 'info',
      });
    },

    cmdRemoveQueuedActivity: (queueId) => {
      if (get().futureSchemaLocked || get().multiTabConflict) return;
      const next = removeQueuedActivity(get().state, queueId);
      playUiTone('click', next.settings.soundMuted);
      void persistState(next, false);
      set({ state: next });
    },

    cmdCancelActivity: () => {
      if (get().futureSchemaLocked || get().multiTabConflict) return;
      const nowMs = activeClock.now();
      const prev = get().state;
      const next = cancelActiveActivity(prev, nowMs);
      const receipt = getCompletedActivityReceipt(prev, next, nowMs, true);
      const energyDelta = Math.round(next.needs.energy - prev.needs.energy);
      playUiTone('click', next.settings.soundMuted);
      publishRoomSnapshot(next, nowMs, null, 'room');
      void persistState(next, true);
      set({
        state: next,
        nowMs,
        roomCameraMode: 'room',
        lastCompletionFeedback: receipt
          ? {
              id: `${receipt.instanceId}_early`,
              activityName: receipt.title,
              category: prev.activeActivity?.category ?? 'work',
              cashDeltaCents: receipt.cashEarnedCents,
              careerXpDelta: receipt.careerXpEarned,
              skillXpDelta: receipt.skillXpEarned,
              skillName: receipt.skillName,
              energyDelta,
              endedEarly: true,
              unitsCompleted: receipt.unitsCompleted,
              totalUnits: receipt.totalUnits,
              nextStartedActivityName: null,
              timestampMs: nowMs,
            }
          : null,
        toastMessage:
          receipt && receipt.cashEarnedCents > 0
            ? `Stopped early · Kept +${formatCashCents(receipt.cashEarnedCents)} (${receipt.unitsCompleted}/${receipt.totalUnits} units).`
            : 'Stopped early — completed units kept.',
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
      if (get().futureSchemaLocked || get().multiTabConflict) {
        set({ toastMessage: 'Saving is paused. Resolve the safety banner above first.', toastTone: 'error' });
        return;
      }
      const nowMs = activeClock.now();
      const res = orderEquipment(get().state, itemId, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      const next = { ...res.state, discovery: syncDiscoveryState(res.state) };
      playUiTone('order', next.settings.soundMuted);
      publishRoomSnapshot(next, nowMs, null, get().roomCameraMode);
      void persistState(next, true);
      set({
        state: next,
        nowMs,
        shopFocusItemId: null,
        toastMessage: `Ordered — arrives in ${EQUIPMENT_CATALOG[itemId]?.deliveryDurationSec ?? 15}s.`,
        toastTone: 'success',
      });
    },

    cmdCancelDelivery: (orderId) => {
      if (get().futureSchemaLocked || get().multiTabConflict) return;
      const nowMs = activeClock.now();
      const res = cancelDeliveryOrder(get().state, orderId, nowMs);
      if (!res.canceled) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error ?? 'Cannot cancel.', toastTone: 'error' });
        return;
      }
      playUiTone('click', res.state.settings.soundMuted);
      publishRoomSnapshot(res.state, nowMs, null, get().roomCameraMode);
      void persistState(res.state, true);
      set({
        state: res.state,
        nowMs,
        toastMessage: 'Order canceled before dispatch — full Cash refunded.',
        toastTone: 'info',
      });
    },

    cmdEquipOwnedItem: (itemId) => {
      if (get().futureSchemaLocked || get().multiTabConflict) return;
      const nowMs = activeClock.now();
      const res = equipOwnedItem(get().state, itemId);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      const def = EQUIPMENT_CATALOG[itemId];
      playUiTone('click', res.state.settings.soundMuted);
      publishRoomSnapshot(res.state, nowMs, def?.slot ?? null, get().roomCameraMode);
      void persistState(res.state, true);
      set({
        state: res.state,
        nowMs,
        toastMessage: def ? `Installed ${def.name} in your room.` : 'Room item updated.',
        toastTone: 'success',
      });
    },

    cmdStartCompetition: (venueId, budgetCents) => {
      if (get().futureSchemaLocked || get().multiTabConflict) {
        set({ toastMessage: 'Saving is paused. Resolve the safety banner above first.', toastTone: 'error' });
        return;
      }
      const nowMs = activeClock.now();
      const res = startCompetitionSession(get().state, venueId, budgetCents, nowMs);
      if (res.error) {
        playUiTone('error', get().state.settings.soundMuted);
        set({ toastMessage: res.error, toastTone: 'error' });
        return;
      }
      const next = { ...res.state, discovery: syncDiscoveryState(res.state) };
      const venue = VENUES_CATALOG[venueId];
      if (venue?.accountingType === 'practice') {
        localDiagnostics.record('first_practice_started', nowMs, venueId);
      } else {
        localDiagnostics.record('first_cash_started', nowMs, venueId);
      }
      playUiTone('card', next.settings.soundMuted);
      publishRoomSnapshot(next, nowMs, null, 'room');
      void persistState(next, true);
      set({
        state: next,
        nowMs,
        roomCameraMode: 'room',
        activeTab: 'career',
        careerFocusVenueId: null,
        activeReplayResult: next.pendingCompetition?.result ?? null,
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
      publishRoomSnapshot(next, nowMs, null, get().roomCameraMode);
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

    resetSave: async (options) => {
      if (get().futureSchemaLocked && !options?.forceClearFutureSchema) {
        set({
          toastMessage:
            'Protected newer-version save cannot be reset without updating the app.',
          toastTone: 'error',
        });
        return;
      }
      cancelPendingSaves();
      try {
        await activeStorage.clear(options);
      } catch (err) {
        if (err instanceof FutureSchemaError) {
          set({
            futureSchemaLocked: true,
            toastMessage: err.message,
            toastTone: 'error',
          });
          return;
        }
        throw err;
      }
      const nowMs = activeClock.now();
      const fresh = createInitialGameState('student', nowMs);
      publishRoomSnapshot(fresh, nowMs, null, 'room');
      set({
        state: fresh,
        nowMs,
        activeTab: 'home',
        worldSubTab: 'shop',
        careerSubTab: 'practice',
        characterSubTab: 'attributes',
        shopFocusItemId: null,
        careerFocusVenueId: null,
        roomCameraMode: 'room',
        profileSheetOpen: false,
        activeReplayResult: null,
        storageWarning: null,
        multiTabConflict: false,
        futureSchemaLocked: false,
        lastCompletionFeedback: null,
        lastInstalledFeedback: null,
        toastMessage: 'Career save cleared.',
        toastTone: 'info',
      });
    },

    clearToast: () => set({ toastMessage: null }),
  };
});
