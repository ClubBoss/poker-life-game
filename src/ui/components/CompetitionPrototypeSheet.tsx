import { FastForward, FlaskConical, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import {
  simulateEventCompetition,
  type EventCompetitionResult,
} from '../../core/competition/eventCompetitionPrototype';
import { BottomSheet } from './BottomSheet';

/**
 * Isolated R&D Showcase for SIM-05 Event-Based Competition Prototype.
 * STRICTLY $0 Cash, 0 XP, 0 Save Mutation — playback-only preview for owner evaluation.
 */
export function CompetitionPrototypeSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const state = useGameStore((s) => s.state);
  const [venueId, setVenueId] = useState<'practice_hu' | 'online_micro_hu' | 'live_smalltown_hu'>(
    'online_micro_hu',
  );
  const [seedIndex, setSeedIndex] = useState(1);
  const [result, setResult] = useState<EventCompetitionResult | null>(null);
  const [visibleBeats, setVisibleBeats] = useState(0);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [playing, setPlaying] = useState(false);

  const runSimulation = (nextVenue = venueId, nextSeedIdx = seedIndex) => {
    const sim = simulateEventCompetition({
      seed: `rd_preview_${nextVenue}_${nextSeedIdx}`,
      venueId: nextVenue,
      heroName: state.heroName,
      heroStartingChips: 60,
      heroAttributes: state.attributes,
      heroSkills: state.skills,
      heroNeeds: state.needs,
      heroBuild: state.build,
    });
    setResult(sim);
    setVisibleBeats(1);
    setPlaying(true);
  };

  useEffect(() => {
    if (!open || !playing || !result) return;
    if (visibleBeats >= result.beats.length) {
      setPlaying(false);
      return;
    }
    const delayMs = state.settings.reducedMotion ? 80 : speed === 2 ? 320 : 650;
    const id = setTimeout(() => {
      setVisibleBeats((v) => Math.min(result.beats.length, v + 1));
    }, delayMs);
    return () => clearTimeout(id);
  }, [open, playing, result, visibleBeats, speed, state.settings.reducedMotion]);

  const finished = Boolean(result && visibleBeats >= result.beats.length);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Competition Lab (SIM-05 R&D)"
      subtitle="Isolated Prototype · $0 Cash · 0 XP · Zero save changes"
    >
      <div className="rounded-xl bg-[#211C2E] border border-[#E8A449]/35 px-3 py-2 text-[11px] text-[#D6CDC2] leading-snug">
        <strong className="text-[#E8A449]">Experimental preview only.</strong> Production poker
        tables still use the full seeded NLHE engine. Beats below are abstract competition exchanges
        (not card deals) using virtual chips only.
      </div>

      {/* Scenario Selector */}
      <div className="grid grid-cols-3 gap-1.5">
        {(
          [
            ['online_micro_hu', 'vs Maya (Online)'],
            ['live_smalltown_hu', 'vs Arthur (Live)'],
            ['practice_hu', 'vs Sal (Sparring)'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setVenueId(id);
              runSimulation(id, seedIndex);
            }}
            className={`min-h-[40px] px-2 rounded-xl text-[11px] font-semibold border transition-colors ${
              venueId === id
                ? 'bg-[#E8A449] text-[#14131A] border-[#E8A449]'
                : 'bg-[#13111B] text-[#D4C9BC] border-[#FFE8C8]/12 hover:bg-[#221E30]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            const nextSeed = seedIndex + 1;
            setSeedIndex(nextSeed);
            runSimulation(venueId, nextSeed);
          }}
          data-testid="run-sim05-preview"
          className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#E8A449] hover:bg-[#F2B560] text-[#14131A] text-xs font-bold inline-flex items-center justify-center gap-1.5"
        >
          {result ? (
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{result ? 'Run New Seed' : 'Run Abstract Preview'}</span>
        </button>

        {result && (
          <>
            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
              aria-label="Toggle playback speed"
              className="min-h-[44px] px-3 rounded-xl bg-[#242032] text-xs font-mono-nums font-semibold text-[#F5EFE6] inline-flex items-center gap-1"
            >
              <FastForward className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
              <span>{speed}x</span>
            </button>
            {!finished && (
              <button
                type="button"
                onClick={() => {
                  setVisibleBeats(result.beats.length);
                  setPlaying(false);
                }}
                aria-label="Skip playback to summary"
                className="min-h-[44px] px-3 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#D4C9BC] inline-flex items-center gap-1"
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Skip</span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Beat Feed */}
      {result && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-mono-nums text-[#9A9086]">
            <span>
              Seed: {result.seed} · Virtual start: {result.startingHeroChips} chips
            </span>
            <span>
              Beat {Math.min(visibleBeats, result.beats.length)}/{result.beats.length}
            </span>
          </div>

          <div className="rounded-xl bg-[#13111B] divide-y divide-[#FFE8C8]/8 overflow-hidden">
            {result.beats.slice(0, visibleBeats).map((beat) => (
              <div key={beat.beatIndex} className="px-3 py-2.5 flex flex-col gap-0.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F5EFE6]">{beat.headline}</span>
                  <span
                    className={`font-mono-nums font-bold shrink-0 ${
                      beat.heroChipDelta > 0
                        ? 'text-[#62BF94]'
                        : beat.heroChipDelta < 0
                          ? 'text-[#E37A74]'
                          : 'text-[#B5ABA0]'
                    }`}
                  >
                    {beat.heroChipDelta > 0 ? `+${beat.heroChipDelta}` : beat.heroChipDelta}
                  </span>
                </div>
                <p className="text-[11px] text-[#B5ABA0] leading-snug">{beat.narrative}</p>
                <div className="text-[10px] text-[#8E8696] font-mono-nums">
                  Abstract beat · Primary driver: {beat.driverTag} · Virtual stack:{' '}
                  {beat.heroStackAfter}
                </div>
              </div>
            ))}
          </div>

          {/* Causal Summary */}
          {finished && (
            <div
              data-testid="sim05-causal-summary"
              className="rounded-xl bg-[#1C1828] border border-[#E8A449]/30 p-3 flex flex-col gap-1.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#E8A449]">
                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Virtual Outcome ({result.netChips >= 0 ? '+' : ''}{result.netChips} chips)</span>
                </span>
                <span className="text-[11px] font-mono-nums text-[#62BF94]">$0 · 0 XP</span>
              </div>
              <p className="text-[#F5EFE6] leading-snug">{result.causalSummary.topDriverSummary}</p>
              <p className="text-[11px] text-[#B5ABA0] leading-snug">
                {result.causalSummary.honestVarianceNote}
              </p>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
