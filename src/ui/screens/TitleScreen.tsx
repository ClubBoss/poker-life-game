import { useEffect, useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import { STARTING_BACKGROUNDS } from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import { formatCashCents } from '../../core/economy/ledger';
import type { BackgroundId } from '../../core/types';
import { PhaserCanvasHost } from '../components/PhaserCanvasHost';

const BG_OPTIONS: BackgroundId[] = ['student', 'barista', 'comeback'];

export function TitleScreen() {
  const state = useGameStore((s) => s.state);
  const startNewCareer = useGameStore((s) => s.startNewCareer);
  const continueCareer = useGameStore((s) => s.continueCareer);

  const hasExistingProgress =
    state.story.completedWorkShifts > 0 ||
    state.story.completedStudySessions > 0 ||
    state.story.completedSessionsCount > 0 ||
    state.ownedItemIds.length > 5;

  const [selectedBg, setSelectedBg] = useState<BackgroundId>(state.backgroundId);
  const [heroName, setHeroName] = useState<string>(state.heroName || 'Alex');

  const handleStart = () => {
    if (hasExistingProgress) {
      continueCareer();
    } else {
      const cleaned = heroName.trim().slice(0, 16) || 'Alex';
      startNewCareer(selectedBg, cleaned);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <main className="min-h-dvh w-full flex flex-col items-center justify-center px-4 py-6 bg-[#14131A]">
      <div className="w-full max-w-[430px] flex flex-col gap-5">
        {/* Bespoke inline SVG Title Crest Lockup */}
        <div className="flex flex-col items-center text-center gap-1.5">
          <svg
            viewBox="0 0 260 64"
            className="w-[240px] h-[60px]"
            role="img"
            aria-label="Poker Life: Zero to Legend"
          >
            <rect
              x="6"
              y="6"
              width="248"
              height="52"
              rx="10"
              fill="#1E1C26"
              stroke="#E8A449"
              strokeWidth="1.5"
            />
            <path
              d="M28 24 C28 19 22 25 22 31 C22 35 25 36 27 34 L25 40 L31 40 L29 34 C31 36 34 35 34 31 C34 25 28 19 28 24 Z"
              fill="#E8A449"
            />
            <text
              x="140"
              y="32"
              textAnchor="middle"
              fill="#F5EFE6"
              fontFamily="Fraunces, Georgia, serif"
              fontSize="20"
              fontWeight="700"
            >
              Poker Life
            </text>
            <text
              x="140"
              y="48"
              textAnchor="middle"
              fill="#D9A05B"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontSize="10"
              fontWeight="600"
              letterSpacing="2"
            >
              ZERO TO LEGEND
            </text>
          </svg>
          <p className="text-xs text-[#B5ABA0]">{t('app.subtitle')}</p>
        </div>

        {/* Live cozy isometric room preview */}
        <div className="rounded-2xl overflow-hidden border border-[#FFE8C8]/12 bg-[#1A1822]">
          <PhaserCanvasHost mode="room" testId="title-room-canvas" />
        </div>

        {!hasExistingProgress ? (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="hero-name-input" className="text-xs font-medium text-[#B5ABA0]">
                Player Name
              </label>
              <input
                id="hero-name-input"
                type="text"
                value={heroName}
                maxLength={16}
                onChange={(e) => setHeroName(e.target.value)}
                className="w-40 h-9 px-3 rounded-lg bg-[#1E1C26] border border-[#FFE8C8]/15 text-sm text-[#F5EFE6]"
              />
            </div>

            <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('title.choose_bg')}>
              <span className="text-xs font-medium text-[#B5ABA0]">{t('title.choose_bg')}</span>
              {BG_OPTIONS.map((bgId) => {
                const def = STARTING_BACKGROUNDS[bgId];
                const active = selectedBg === bgId;
                return (
                  <button
                    key={bgId}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedBg(bgId)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors min-h-[44px] ${
                      active
                        ? 'bg-[#262230] border-[#E8A449] text-[#F5EFE6]'
                        : 'bg-[#1B1923] border-[#FFE8C8]/10 text-[#B5ABA0] hover:border-[#FFE8C8]/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#F5EFE6]">{t(def.nameKey)}</span>
                      <span className="font-mono-nums text-xs text-[#E8A449]">
                        {formatCashCents(def.startingCashCents)}
                      </span>
                    </div>
                    <p className="text-xs text-[#B5ABA0] mt-0.5 leading-snug">{t(def.descKey)}</p>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <div className="px-4 py-3 rounded-xl bg-[#1E1C26] border border-[#FFE8C8]/10 text-sm text-[#B5ABA0]">
            Welcome back, <span className="text-[#F5EFE6] font-semibold">{state.heroName}</span>.
            Your Smalltown room and career ledger are ready.
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={handleStart}
            className="w-full min-h-[48px] rounded-xl bg-[#E8A449] hover:bg-[#F0B35E] active:scale-[0.99] text-[#14131A] font-semibold text-base transition-all"
          >
            {hasExistingProgress ? t('title.cta.continue') : t('title.cta.new')}
          </button>
          <p className="text-[11px] text-center text-[#8C8278] leading-snug">
            {t('app.disclaimer')}
          </p>
        </div>
      </div>
    </main>
  );
}
