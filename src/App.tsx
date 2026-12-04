import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { useGameStore } from './application/store/gameStore';
import { BottomNav } from './ui/components/BottomNav';
import { TopStatusBar } from './ui/components/TopStatusBar';
import { CareerScreen } from './ui/screens/CareerScreen';
import { CharacterScreen } from './ui/screens/CharacterScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { TitleScreen } from './ui/screens/TitleScreen';
import { WorldScreen } from './ui/screens/WorldScreen';

export default function App() {
  const hydrated = useGameStore((s) => s.hydrated);
  const careerStarted = useGameStore((s) => s.state.careerStarted);
  const activeTab = useGameStore((s) => s.activeTab);
  const toastMessage = useGameStore((s) => s.toastMessage);
  const toastTone = useGameStore((s) => s.toastTone);
  const storageWarning = useGameStore((s) => s.storageWarning);
  const multiTabConflict = useGameStore((s) => s.multiTabConflict);
  const init = useGameStore((s) => s.init);
  const tick = useGameStore((s) => s.tick);
  const clearToast = useGameStore((s) => s.clearToast);
  const dismissStorageWarning = useGameStore((s) => s.dismissStorageWarning);
  const reloadLatestFromStorage = useGameStore((s) => s.reloadLatestFromStorage);
  const takeOverMultiTabSession = useGameStore((s) => s.takeOverMultiTabSession);

  useEffect(() => {
    init();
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
        <TopStatusBar />

        {multiTabConflict && (
          <div
            role="alert"
            className="mx-3.5 mt-2.5 px-3.5 py-2.5 rounded-xl bg-[#2A2029] border border-[#E8A449]/45 text-xs text-[#F5EFE6] flex flex-col gap-2"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#E8A449] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Another browser tab updated this career. Saving is paused here to prevent overwriting
                newer progress.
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
                onClick={takeOverMultiTabSession}
                className="min-h-[38px] px-3 rounded-lg border border-[#FFE8C8]/15 text-[#B5ABA0] hover:text-[#F5EFE6]"
              >
                Keep This Tab
              </button>
            </div>
          </div>
        )}

        {storageWarning && !multiTabConflict && (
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
          {activeTab === 'career' && <CareerScreen />}
          {activeTab === 'character' && <CharacterScreen />}
          {activeTab === 'world' && <WorldScreen />}
        </main>

        <BottomNav />
      </div>
    </div>
  );
}
