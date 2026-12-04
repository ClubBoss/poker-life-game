import { Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import { STARTING_BACKGROUNDS } from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import { formatCashCents } from '../../core/economy/ledger';
import type { BackgroundId } from '../../core/types';
import { PhaserCanvasHost } from '../components/PhaserCanvasHost';

const BG_OPTIONS: { id: BackgroundId; shortLabel: string; edgeLabel: string }[] = [
  { id: 'student', shortLabel: 'Student', edgeLabel: '+1 Intelligence' },
  { id: 'barista', shortLabel: 'Barista', edgeLabel: '+1 Charisma' },
  { id: 'comeback', shortLabel: 'Analyst', edgeLabel: '+1 Composure' },
];

export function TitleScreen() {
  const state = useGameStore((s) => s.state);
  const futureSchemaLocked = useGameStore((s) => s.futureSchemaLocked);
  const startNewCareer = useGameStore((s) => s.startNewCareer);
  const continueCareer = useGameStore((s) => s.continueCareer);

  const hasExistingProgress =
    !futureSchemaLocked &&
    (state.story.mentorIntroSeen ||
      state.story.completedWorkShifts > 0 ||
      state.story.completedStudySessions > 0 ||
      state.story.completedSessionsCount > 0 ||
      state.ownedItemIds.length > 5 ||
      state.economy.ledger.length > 1);

  const [selectedBg, setSelectedBg] = useState<BackgroundId>(state.backgroundId);
  const [heroName, setHeroName] = useState<string>(state.heroName || 'Alex');
  const [editingName, setEditingName] = useState(false);

  const selectedDef = STARTING_BACKGROUNDS[selectedBg];
  const selectedMeta = BG_OPTIONS.find((o) => o.id === selectedBg) ?? BG_OPTIONS[0]!;

  const handleStart = () => {
    if (futureSchemaLocked) return;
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
    <main className="min-h-dvh w-full flex flex-col items-center justify-center px-3 py-2 sm:py-5 bg-[#121019]">
      <div className="w-full max-w-[420px] flex flex-col gap-2 sm:gap-3">
        {futureSchemaLocked && (
          <div
            role="alert"
            className="rounded-xl bg-[#2C1E22] border border-[#D95F59]/50 px-3.5 py-2.5 text-xs text-[#F5EFE6]"
          >
            A save created by a newer version of Poker Life is protected in this browser. Update to
            the newer build to continue without overwriting your career.
          </div>
        )}

        {/* Room-Led Atmospheric Stage with Integrated Bespoke Title Crest */}
        <section
          aria-label="Poker Life title showcase"
          className="relative rounded-2xl overflow-hidden border border-[#FFE8C8]/14 bg-[#171522] shadow-[0_18px_42px_rgba(0,0,0,0.45)]"
        >
          {/* Bespoke inline SVG Title Lockup */}
          <div className="px-3 pt-2 pb-1 flex flex-col items-center text-center bg-gradient-to-b from-[#1D1929] to-[#171522]">
            <svg
              viewBox="0 0 280 54"
              className="w-[228px] sm:w-[248px] h-[42px] sm:h-[48px] max-w-full"
              role="img"
              aria-label="Poker Life: Zero to Legend"
            >
              <line x1="18" y1="27" x2="54" y2="27" stroke="#E8A449" strokeWidth="1" strokeOpacity="0.55" />
              <line x1="226" y1="27" x2="262" y2="27" stroke="#E8A449" strokeWidth="1" strokeOpacity="0.55" />
              <path
                d="M140 5 C140 2 135 6 135 9.5 C135 12 137.2 12.6 138.8 11.4 L137.8 15 L142.2 15 L141.2 11.4 C142.8 12.6 145 12 145 9.5 C145 6 140 2 140 5 Z"
                fill="#E8A449"
              />
              <text
                x="140"
                y="34"
                textAnchor="middle"
                fill="#F7F1E8"
                fontFamily="Fraunces, Georgia, serif"
                fontSize="24"
                fontWeight="700"
              >
                Poker Life
              </text>
              <text
                x="140"
                y="49"
                textAnchor="middle"
                fill="#E8A449"
                fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                fontSize="9.5"
                fontWeight="700"
                letterSpacing="3.2"
              >
                ZERO TO LEGEND
              </text>
            </svg>
            <p className="text-[11px] text-[#BEB4A8] leading-tight">
              Smalltown lights, honest cards, real-time career growth.
            </p>
          </div>

          {/* Heroic Live Cozy Isometric Room */}
          <div className="px-1 pb-1">
            <PhaserCanvasHost
              mode="room"
              testId="title-room-canvas"
              className="rounded-xl"
            />
          </div>
        </section>

        {/* Compact, Non-Form Starting Path & Name Bar (fits above the fold at 393x852, 430x932, 375x667, and 320x568) */}
        {!hasExistingProgress ? (
          <section
            aria-label={t('title.choose_bg')}
            className="rounded-2xl bg-[#1A1824] border border-[#FFE8C8]/12 px-3 py-2.5 sm:px-3.5 sm:py-3 flex flex-col gap-2"
          >
            {/* Segmented Path Selector */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#B5ABA0]">{t('title.choose_bg')}</span>
              {!editingName ? (
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  aria-label="Edit player name"
                  className="inline-flex items-center gap-1 text-xs text-[#E8A449] hover:text-[#F5EFE6] min-h-[44px] -my-2 px-2"
                >
                  <span className="max-w-[100px] truncate">{heroName.trim() || 'Alex'}</span>
                  <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <label htmlFor="hero-name-input" className="sr-only">
                    Player Name
                  </label>
                  <input
                    id="hero-name-input"
                    type="text"
                    value={heroName}
                    maxLength={16}
                    autoFocus
                    onChange={(e) => setHeroName(e.target.value)}
                    onBlur={() => setEditingName(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setEditingName(false);
                    }}
                    className="w-28 h-8 px-2.5 rounded-lg bg-[#121019] border border-[#E8A449]/60 text-xs text-[#F5EFE6]"
                  />
                </div>
              )}
            </div>

            <div
              role="radiogroup"
              aria-label={t('title.choose_bg')}
              className="grid grid-cols-3 gap-1.5 bg-[#121019] p-1 rounded-xl border border-[#FFE8C8]/10"
            >
              {BG_OPTIONS.map((opt) => {
                const def = STARTING_BACKGROUNDS[opt.id];
                const active = selectedBg === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedBg(opt.id)}
                    className={`min-h-[44px] px-2 py-1.5 rounded-lg text-center transition-colors flex flex-col items-center justify-center ${
                      active
                        ? 'bg-[#282436] text-[#F5EFE6] ring-1 ring-[#E8A449]/70'
                        : 'text-[#9A9086] hover:text-[#F5EFE6]'
                    }`}
                  >
                    <span className="text-xs font-semibold leading-tight whitespace-nowrap">
                      {opt.shortLabel}
                    </span>
                    <span className="font-mono-nums text-[11px] text-[#E8A449] mt-0.5">
                      {formatCashCents(def.startingCashCents)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Single Focused Detail Line for Selected Path */}
            <div className="flex items-start justify-between gap-2 text-xs leading-snug pt-0.5">
              <div className="min-w-0">
                <div className="font-semibold text-[#F5EFE6]">
                  {t(selectedDef.nameKey)}{' '}
                  <span className="text-[#62BF94] font-mono-nums font-medium">
                    · {selectedMeta.edgeLabel}
                  </span>
                </div>
                <p className="text-[#B5ABA0] mt-0.5">{t(selectedDef.descKey)}</p>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-2xl bg-[#1A1824] border border-[#E8A449]/25 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F5EFE6] truncate">
                Welcome back, {state.heroName}
              </div>
              <div className="text-xs text-[#B5ABA0] mt-0.5 font-mono-nums">
                Lv {state.careerLevel} · {formatCashCents(state.economy.cashCents)} Cash · Rep{' '}
                {state.reputation}
              </div>
            </div>
            <span className="text-xs text-[#62BF94] font-medium whitespace-nowrap">Saved</span>
          </section>
        )}

        {/* Primary CTA Always Visible Without Scrolling */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            data-start="true"
            disabled={futureSchemaLocked}
            onClick={handleStart}
            className="w-full min-h-[48px] rounded-xl bg-[#E8A449] hover:bg-[#F2B560] disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99] text-[#14131A] font-bold text-base tracking-tight transition-all shadow-[0_8px_24px_rgba(232,164,73,0.22)]"
          >
            {futureSchemaLocked
              ? 'Save Protected (Newer Version)'
              : hasExistingProgress
                ? t('title.cta.continue')
                : t('title.cta.new')}
          </button>
          <p className="text-[10.5px] text-center text-[#8C8278] leading-snug px-2">
            {t('app.disclaimer')}
          </p>
        </div>
      </div>
    </main>
  );
}
