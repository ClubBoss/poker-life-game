import { Volume2, VolumeX } from 'lucide-react';
import { useGameStore } from '../../application/store/gameStore';
import { formatCashCents } from '../../core/economy/ledger';
import { getFormSummary } from '../../core/needs/needs';

export function TopStatusBar() {
  const state = useGameStore((s) => s.state);
  const toggleSoundMuted = useGameStore((s) => s.toggleSoundMuted);

  const form = getFormSummary(state.needs);
  const formColor =
    form.tone === 'good'
      ? 'text-[#62BF94]'
      : form.tone === 'strained'
        ? 'text-[#E37A74]'
        : 'text-[#B5ABA0]';

  return (
    <header className="sticky top-0 z-30 safe-top bg-[#14131A]/95 border-b border-[#FFE8C8]/10 px-4 h-[50px] flex items-center justify-between gap-2">
      <div className="flex items-baseline gap-2.5 min-w-0">
        <span
          className="font-mono-nums text-base font-semibold text-[#E8A449] whitespace-nowrap"
          aria-label={`Cash ${formatCashCents(state.economy.cashCents)}`}
        >
          {formatCashCents(state.economy.cashCents)}
        </span>
        {state.economy.committedCents > 0 && (
          <span className="font-mono-nums text-xs text-[#B5ABA0] whitespace-nowrap">
            ({formatCashCents(state.economy.committedCents)} at table)
          </span>
        )}
      </div>

      <div className="flex items-center gap-3 text-xs shrink-0">
        <span className="text-[#F5EFE6] font-medium whitespace-nowrap tabular-nums">
          Lv {state.careerLevel}
        </span>
        <span className="text-[#B5ABA0]" aria-hidden="true">
          ·
        </span>
        <span className={`font-medium whitespace-nowrap ${formColor}`}>{form.label}</span>
        <button
          type="button"
          onClick={toggleSoundMuted}
          aria-label={state.settings.soundMuted ? 'Unmute audio' : 'Mute audio'}
          className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#B5ABA0] hover:text-[#F5EFE6] transition-colors"
        >
          {state.settings.soundMuted ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
