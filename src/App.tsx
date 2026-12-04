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
  const init = useGameStore((s) => s.init);
  const tick = useGameStore((s) => s.tick);
  const clearToast = useGameStore((s) => s.clearToast);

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
      <div className="min-h-dvh flex items-center justify-center bg-[#14131A] text-sm text-[#B5ABA0]">
        Loading Smalltown Room...
      </div>
    );
  }

  if (!careerStarted) {
    return <TitleScreen />;
  }

  return (
    <div className="min-h-dvh w-full bg-[#0F0E14] flex justify-center">
      {/* Mobile-first portrait shell with clean centered desktop preview */}
      <div className="w-full max-w-[460px] min-h-dvh bg-[#14131A] md:border-x md:border-[#FFE8C8]/10 flex flex-col relative">
        <TopStatusBar />

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`mx-4 mt-2.5 px-3.5 py-2 rounded-lg text-xs font-medium border flex items-center justify-between gap-2 ${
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

        <main className="flex-1 px-4 pt-3">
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
