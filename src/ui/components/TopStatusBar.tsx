import { Volume2, VolumeX } from 'lucide-react';
import { useGameStore } from '../../application/store/gameStore';
import { formatCashCents } from '../../core/economy/ledger';
import { getFormSummary } from '../../core/needs/needs';
import { HeroPortrait } from './NpcPortrait';

export function TopStatusBar() {
  const state = useGameStore((s) => s.state);
  const toggleSoundMuted = useGameStore((s) => s.toggleSoundMuted);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const form = getFormSummary(state.needs);
  const formColor =
    form.tone === 'good'
      ? 'text-[#62BF94]'
      : form.tone === 'strained'
        ? 'text-[#E37A74]'
        : 'text-[#C2B8AC]';

  return (
    <header className="sticky top-0 z-30 safe-top bg-[#15131E]/95 border-b border-[#FFE8C8]/12 px-3 h-[50px] flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={() => setActiveTab('character')}
          aria-label={`Open ${state.heroName} character profile (Level ${state.careerLevel})`}
          className="relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[#E8A449]"
        >
          <HeroPortrait name={state.heroName} size="sm" />
          {state.unspentAttributePoints > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#E8A449] ring-2 ring-[#15131E]"
            />
          )}
        </button>

        <div className="flex items-baseline gap-1.5 min-w-0">
          <span
            className="font-mono-nums text-[16.5px] font-bold text-[#E8A449] whitespace-nowrap tracking-tight"
            aria-label={`Cash ${formatCashCents(state.economy.cashCents)}`}
          >
            {formatCashCents(state.economy.cashCents)}
          </span>
          {state.economy.committedCents > 0 && (
            <span className="font-mono-nums text-[11px] text-[#B5ABA0] whitespace-nowrap truncate">
              +{formatCashCents(state.economy.committedCents)} in play
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs shrink-0">
        <span className="text-[#F5EFE6] font-semibold whitespace-nowrap tabular-nums">
          Lv {state.careerLevel}
        </span>
        <span className="text-[#6E6660]" aria-hidden="true">
          ·
        </span>
        <span className={`font-medium whitespace-nowrap ${formColor}`}>{form.label}</span>
        <button
          type="button"
          onClick={toggleSoundMuted}
          aria-label={state.settings.soundMuted ? 'Unmute audio' : 'Mute audio'}
          className="min-w-[40px] min-h-[40px] -mr-1.5 flex items-center justify-center text-[#B5ABA0] hover:text-[#F5EFE6] transition-colors"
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
