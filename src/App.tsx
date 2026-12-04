import { AlertTriangle, RefreshCw } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { useGameStore } from './application/store/gameStore';
import { ActiveActivityBar } from './ui/components/ActiveActivityBar';
import { BottomNav } from './ui/components/BottomNav';
import { ProfileSettingsSheet } from './ui/components/ProfileSettingsSheet';
import { TopStatusBar } from './ui/components/TopStatusBar';
import { HomeScreen } from './ui/screens/HomeScreen';
import { TitleScreen } from './ui/screens/TitleScreen';

const CareerScreen = lazy(() =>
  import('./ui/screens/CareerScreen').then((m) => ({ default: m.CareerScreen })),
);
const CharacterScreen = lazy(() =>
  import('./ui/screens/CharacterScreen').then((m) => ({ default: m.CharacterScreen })),
);
const WorldScreen = lazy(() =>
  import('./ui/screens/WorldScreen').then((m) => ({ default: m.WorldScreen })),
);

function ScreenLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#9A9086]"
    >
      <div className="w-6 h-6 rounded-full border-2 border-[#E8A449]/35 border-t-[#E8A449] animate-spin" />
      <span>Opening screen...</span>
    </div>
  );
}

export default function App() {
  const hydrated = useGameStore((s) => s.hydrated);
  const careerStarted = useGameStore((s) => s.state.careerStarted);
  const activeTab = useGameStore((s) => s.activeTab);
  const toastMessage = useGameStore((s) => s.toastMessage);
  const toastTone = useGameStore((s) => s.toastTone);
  const storageWarning = useGameStore((s) => s.storageWarning);
  const multiTabConflict = useGameStore((s) => s.multiTabConflict);
  const futureSchemaLocked = useGameStore((s) => s.futureSchemaLocked);
  const init = useGameStore((s) => s.init);
  const tick = useGameStore((s) => s.tick);
  const clearToast = useGameStore((s) => s.clearToast);
  const dismissStorageWarning = useGameStore((s) => s.dismissStorageWarning);
  const reloadLatestFromStorage = useGameStore((s) => s.reloadLatestFromStorage);
  const takeOverMultiTabSession = useGameStore((s) => s.takeOverMultiTabSession);

  useEffect(() => {
    void init();
  }, [init]);

  // Persistent real-time wall-clock tick (countdowns derive from nowMs, never frame counters)
  useEffect(() => {
    if (!hydrated) return;
    const id = setInterval(() => {
      tick();
    }, 500);
    return () => clearInterval(id);
  }, [hydrated, tick]);

  // Mirror game state to document.body.dataset.state for predictable accessibility & smoke checks
  useEffect(() => {
    document.body.dataset.state = careerStarted ? 'playing' : 'title';
  }, [careerStarted]);

  // Auto-dismiss transient feedback toast
  useEffect(() => {
    if (!toastMessage) return;
    const id = setTimeout(() => clearToast(), 3800);
    return () => clearTimeout(id);
  }, [toastMessage, clearToast]);

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#121019] text-sm text-[#B5ABA0]">
        Loading Smalltown Room...
      </div>
    );
  }

  if (!careerStarted) {
    return <TitleScreen />;
  }

  return (
    <div className="min-h-dvh w-full bg-[#0E0C14] flex justify-center">
      {/* Mobile-first portrait shell with refined centered desktop stage */}
      <div className="w-full max-w-[460px] min-h-dvh bg-[#14121C] md:border-x md:border-[#FFE8C8]/10 md:shadow-[0_0_60px_rgba(0,0,0,0.6)] flex flex-col relative">
        <div className="sticky top-0 z-30 bg-[#14121C]">
          <TopStatusBar />
          <ActiveActivityBar />
        </div>

        {futureSchemaLocked && (
          <div
            role="alert"
            className="mx-3.5 mt-2.5 px-3.5 py-2.5 rounded-xl bg-[#2C1E22] border border-[#D95F59]/50 text-xs text-[#F5EFE6] flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-[#E8A449] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              A save from a newer version of Poker Life is protected in this browser. Saving is
              paused to prevent downgrading your career.
            </span>
          </div>
        )}

        {multiTabConflict && !futureSchemaLocked && (
          <div
            role="alert"
            className="mx-3.5 mt-2.5 px-3.5 py-2.5 rounded-xl bg-[#2A2029] border border-[#E8A449]/45 text-xs text-[#F5EFE6] flex flex-col gap-2"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#E8A449] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Another browser tab holds or updated this career. Saving is paused here to prevent
                overwriting newer progress.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void reloadLatestFromStorage()}
                className="min-h-[38px] px-3 rounded-lg bg-[#E8A449] text-[#14131A] font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reload Latest</span>
              </button>
              <button
                type="button"
                onClick={() => void takeOverMultiTabSession()}
                className="min-h-[38px] px-3 rounded-lg border border-[#FFE8C8]/15 text-[#B5ABA0] hover:text-[#F5EFE6]"
              >
                Keep This Tab
              </button>
            </div>
          </div>
        )}

        {storageWarning && !multiTabConflict && !futureSchemaLocked && (
          <div
            role="status"
            className="mx-3.5 mt-2.5 px-3.5 py-2 rounded-xl bg-[#2A1F24] border border-[#D95F59]/45 text-xs text-[#F5EFE6] flex items-center justify-between gap-2"
          >
            <span>{storageWarning}</span>
            <button
              type="button"
              onClick={dismissStorageWarning}
              aria-label="Dismiss storage notice"
              className="text-[#B5ABA0] hover:text-[#F5EFE6] px-1 shrink-0"
            >
              ×
            </button>
          </div>
        )}

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`mx-3.5 mt-2.5 px-3.5 py-2 rounded-xl text-xs font-medium border flex items-center justify-between gap-2 ${
              toastTone === 'error'
                ? 'bg-[#2C1E22] border-[#D95F59]/45 text-[#F5EFE6]'
                : toastTone === 'success'
                  ? 'bg-[#1D2A24] border-[#4EA87E]/45 text-[#F5EFE6]'
                  : 'bg-[#22202E] border-[#E8A449]/35 text-[#F5EFE6]'
            }`}
          >
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={clearToast}
              className="text-[#B5ABA0] hover:text-[#F5EFE6] px-1"
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        <main className="flex-1 px-3.5 pt-2.5">
          {activeTab === 'home' && <HomeScreen />}
          <Suspense fallback={<ScreenLoadingFallback />}>
            {activeTab === 'career' && <CareerScreen />}
            {activeTab === 'character' && <CharacterScreen />}
            {activeTab === 'world' && <WorldScreen />}
          </Suspense>
        </main>

        <BottomNav />
        <ProfileSettingsSheet />
      </div>
    </div>
  );
}
