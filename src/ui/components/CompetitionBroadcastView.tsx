import { FastForward, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import { NPC_CATALOG, TECHNIQUES_CATALOG, VENUES_CATALOG } from '../../content/catalogs/gameCatalog';
import { formatCashCents } from '../../core/economy/ledger';
import type { PokerSessionResult } from '../../core/types';
import { gameBridge, type TableSeatViewModel } from '../../game/bridge/gameBridge';
import { PhaserCanvasHost } from './PhaserCanvasHost';

interface CompetitionBroadcastViewProps {
  result: PokerSessionResult;
  isStillSettling: boolean;
  remainingRealMs: number;
  onClose: () => void;
  onBackHome: () => void;
}

export function CompetitionBroadcastView({
  result,
  isStillSettling,
  remainingRealMs,
  onClose,
  onBackHome,
}: CompetitionBroadcastViewProps) {
  const advancedDefault = useGameStore((s) => s.state.settings.advancedModeDefault);
  const reducedMotion = useGameStore((s) => s.state.settings.reducedMotion);

  const [eventIdx, setEventIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const [advancedMode, setAdvancedMode] = useState(advancedDefault);

  const totalEvents = result.events.length;
  const clampedIdx = Math.min(eventIdx, Math.max(0, totalEvents - 1));
  const currentEvent = result.events[clampedIdx];
  const venue = VENUES_CATALOG[result.venueId];

  // Replay animation timer — strictly separate from real-time activity duration!
  useEffect(() => {
    if (!playing || totalEvents === 0) return;
    if (clampedIdx >= totalEvents - 1) {
      setPlaying(false);
      return;
    }
    const baseDelay = reducedMotion ? 900 : 750;
    const id = setTimeout(() => {
      setEventIdx((prev) => Math.min(totalEvents - 1, prev + 1));
    }, Math.round(baseDelay / speed));
    return () => clearTimeout(id);
  }, [playing, clampedIdx, totalEvents, speed, reducedMotion]);

  // Derive current table view model strictly from the deterministic event log up to clampedIdx
  const tableViewModel = useMemo(() => {
    const handIdx = currentEvent?.handIndex ?? 1;
    const handSummary = result.hands.find((h) => h.handIndex === handIdx) ?? result.hands[0];

    const foldedSet = new Set<string>();
    const allInSet = new Set<string>();
    const lastActionMap = new Map<string, string>();
    let revealedShowdown: Record<string, [import('../../core/types').Card, import('../../core/types').Card]> | undefined;

    for (let i = 0; i <= clampedIdx; i++) {
      const ev = result.events[i];
      if (!ev || ev.handIndex !== handIdx) continue;
      if (ev.action === 'fold' && ev.actorId) {
        foldedSet.add(ev.actorId);
      }
      if (ev.action === 'all_in' && ev.actorId) {
        allInSet.add(ev.actorId);
      }
      if (ev.actorId) {
        lastActionMap.set(ev.actorId, ev.action);
      }
      if (ev.revealedShowdownCards) {
        revealedShowdown = ev.revealedShowdownCards;
      }
    }

    const seats: TableSeatViewModel[] = result.participants.map((p) => {
      const stackNow = currentEvent?.stacksAfter[p.participantId] ?? p.startingChips;
      const holeCards = p.isHero
        ? handSummary?.heroHoleCards ?? null
        : revealedShowdown?.[p.participantId] ?? null;
      const npcMeta = p.isHero ? null : NPC_CATALOG[p.participantId];
      const folded = foldedSet.has(p.participantId);
      const isAllIn = !folded && (allInSet.has(p.participantId) || (stackNow === 0 && (currentEvent?.potAfterChips ?? 0) > 0));

      return {
        seatIndex: p.seatIndex,
        participantId: p.participantId,
        name: p.name,
        isHero: p.isHero,
        school: p.school,
        stackChips: stackNow,
        holeCards,
        isDealer: handSummary?.buttonSeatIndex === p.seatIndex,
        isActiveActor: currentEvent?.actorId === p.participantId,
        folded,
        allIn: isAllIn,
        avatarColor: p.isHero ? '#E8A449' : npcMeta?.avatarColor,
        accentColor: p.isHero ? '#F7D08A' : npcMeta?.accentColor,
        lastActionLabel: lastActionMap.get(p.participantId) ?? '',
      };
    });

    return {
      format: result.format,
      environment: result.environment,
      handIndex: handIdx,
      totalHands: result.handsPlayed,
      potChips: currentEvent?.potAfterChips ?? 0,
      board: currentEvent?.board ?? [],
      seats,
      bannerText: currentEvent
        ? advancedMode
          ? currentEvent.advancedText
          : currentEvent.simpleText
        : 'Ready to deal...',
      reducedMotion,
    };
  }, [result, clampedIdx, currentEvent, advancedMode, reducedMotion]);

  // Publish to Phaser TableScene whenever the replay frame changes
  useEffect(() => {
    gameBridge.publishTable(tableViewModel);
  }, [tableViewModel]);

  const recentFeed = useMemo(() => {
    const start = Math.max(0, clampedIdx - 5);
    return result.events.slice(start, clampedIdx + 1).reverse();
  }, [result.events, clampedIdx]);

  const sessionTakeaway = useMemo(() => {
    const wonHands = result.hands.filter((h) => h.heroNetChips > 0).length;
    const showdowns = result.hands.filter((h) => h.wentToShowdown).length;
    const biggestWin = result.hands.reduce((best, h) => Math.max(best, h.heroNetChips), 0);
    const biggestLoss = result.hands.reduce((worst, h) => Math.min(worst, h.heroNetChips), 0);
    const totalTriggers = result.techniqueTriggers.reduce((sum, t) => sum + t.count, 0);

    if (result.netChips > 0) {
      return `Won ${wonHands} of ${result.handsPlayed} hands (${showdowns} showdowns, best pot +${biggestWin} ch) with ${totalTriggers} build trigger${totalTriggers === 1 ? '' : 's'}.`;
    }
    if (result.netChips < 0) {
      return `Won ${wonHands} of ${result.handsPlayed} hands (${showdowns} showdowns, toughest swing ${biggestLoss} ch). Review build matchups or study ranges before the rematch.`;
    }
    return `Finished even across ${result.handsPlayed} hands (${showdowns} showdowns) with ${totalTriggers} build trigger${totalTriggers === 1 ? '' : 's'}.`;
  }, [result]);

  const isReplayFinished = clampedIdx >= totalEvents - 1;
  const netCents = result.netChips * result.chipValueCents;

  return (
    <div className="flex flex-col gap-3.5 pb-24">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs text-[#E8A449] font-medium">
            {result.accountingType === 'practice'
              ? 'Free Practice Replay'
              : isStillSettling
                ? `Live Session · Settles in ${Math.max(1, Math.ceil(remainingRealMs / 1000))}s`
                : 'Completed Cash Session'}
          </div>
          <h2 className="text-base font-semibold text-[#F5EFE6] truncate">
            {venue?.name ?? result.venueId}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-3 rounded-lg border border-[#FFE8C8]/15 text-xs font-medium text-[#F5EFE6] hover:bg-[#272432] whitespace-nowrap shrink-0"
        >
          All Venues
        </button>
      </div>

      {/* Phaser Competition Table Visualization */}
      <div className="rounded-2xl overflow-hidden border border-[#FFE8C8]/14 bg-[#14121C] shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
        <PhaserCanvasHost mode="table" testId="competition-table-canvas" />
        <div className="px-3.5 py-2 bg-[#1A1824] border-t border-[#FFE8C8]/10 flex flex-col gap-1">
          <div className="text-xs font-medium text-[#F5EFE6] truncate">
            {tableViewModel.bannerText}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-nums text-[#9A9086]">
            <span>
              Hand {tableViewModel.handIndex}/{Math.max(1, result.handsPlayed)}
            </span>
            <span>
              Event {clampedIdx + 1}/{Math.max(1, totalEvents)}
            </span>
          </div>
        </div>
      </div>

      {/* Replay Controls (Single compact row, independent of real-time activity timer) */}
      <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-2.5 py-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause replay' : 'Play replay'}
            className="min-w-[40px] min-h-[40px] rounded-lg bg-[#272434] text-[#F5EFE6] flex items-center justify-center hover:bg-[#332F44]"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setEventIdx((i) => Math.min(totalEvents - 1, i + 1));
            }}
            aria-label="Next event"
            className="min-w-[40px] min-h-[40px] rounded-lg bg-[#272434] text-[#F5EFE6] flex items-center justify-center hover:bg-[#332F44]"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEventIdx(0);
              setPlaying(true);
            }}
            aria-label="Restart replay"
            className="min-w-[40px] min-h-[40px] rounded-lg bg-[#272434] text-[#B5ABA0] flex items-center justify-center hover:text-[#F5EFE6]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {([1, 2, 4] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              className={`min-h-[40px] px-2.5 rounded-lg text-xs font-mono-nums font-semibold ${
                speed === s
                  ? 'bg-[#E8A449] text-[#14131A]'
                  : 'bg-[#272434] text-[#B5ABA0] hover:text-[#F5EFE6]'
              }`}
            >
              {s}x
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setEventIdx(Math.max(0, totalEvents - 1));
            }}
            className="min-h-[40px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-xs font-medium text-[#F5EFE6] inline-flex items-center gap-1 hover:bg-[#272434] whitespace-nowrap"
          >
            <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Result</span>
          </button>
        </div>
      </div>

      {/* Simple vs Advanced Action Feed */}
      <section className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-3 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#F5EFE6]">Action Feed</h3>
          <div className="flex items-center gap-1 bg-[#14121C] p-0.5 rounded-lg border border-[#FFE8C8]/10">
            <button
              type="button"
              onClick={() => setAdvancedMode(false)}
              className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                !advancedMode ? 'bg-[#2A2736] text-[#E8A449]' : 'text-[#9A9086]'
              }`}
            >
              Simple
            </button>
            <button
              type="button"
              onClick={() => setAdvancedMode(true)}
              className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                advancedMode ? 'bg-[#2A2736] text-[#E8A449]' : 'text-[#9A9086]'
              }`}
            >
              Advanced
            </button>
          </div>
        </div>

        <ul className="space-y-1.5 text-xs">
          {recentFeed.map((ev, i) => (
            <li
              key={ev.seq}
              className={`leading-snug ${i === 0 ? 'text-[#F5EFE6] font-medium' : 'text-[#9A9086]'}`}
            >
              <span className="font-mono-nums text-[#78706A] mr-1.5">H{ev.handIndex}</span>
              <span>{advancedMode ? ev.advancedText : ev.simpleText}</span>
              {ev.techniqueId && (
                <span className="ml-1.5 text-[#E8A449]">
                  [{TECHNIQUES_CATALOG[ev.techniqueId]?.name ?? ev.techniqueId}]
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Settlement & Match Highlights (Visible once replay reaches end or settled) */}
      {(isReplayFinished || !isStillSettling) && (
        <section
          aria-label="Session result summary"
          className="rounded-xl bg-[#201D2A] border border-[#E8A449]/35 px-4 py-3.5 flex flex-col gap-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-xs text-[#B5ABA0]">
                {result.accountingType === 'practice'
                  ? 'Practice Summary (No Cash Risk)'
                  : isStillSettling
                    ? 'Pending Real-Time Settlement'
                    : 'Final Cash Settlement'}
              </div>
              <div
                className={`font-mono-nums text-xl font-bold mt-0.5 ${
                  result.netChips > 0
                    ? 'text-[#62BF94]'
                    : result.netChips < 0
                      ? 'text-[#E37A74]'
                      : 'text-[#F5EFE6]'
                }`}
              >
                {result.accountingType === 'practice'
                  ? `${result.netChips >= 0 ? '+' : ''}${result.netChips} practice chips`
                  : `${netCents >= 0 ? '+' : ''}${formatCashCents(netCents)}`}
              </div>
            </div>
            <div className="text-right text-xs font-mono-nums text-[#B5ABA0]">
              <div>
                Chips: {result.startingHeroChips} → {result.endingHeroChips}
              </div>
              <div>
                Hands: {result.handsPlayed} · Rake: {result.rakeTotalChips}
              </div>
            </div>
          </div>

          <p className="text-xs text-[#D3C9BE] leading-snug">{sessionTakeaway}</p>

          {result.accountingType === 'cash' && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#B5ABA0] border-t border-[#FFE8C8]/10 pt-2">
              <span className="text-[#7AB3E6] font-mono-nums">
                +{result.careerXpEarned} Career XP
              </span>
              {result.reputationDelta > 0 && (
                <span className="text-[#E8A449] font-mono-nums">
                  +{result.reputationDelta} Reputation
                </span>
              )}
              {result.needsDelta.tilt !== undefined && result.needsDelta.tilt !== 0 && (
                <span className="font-mono-nums">
                  Tilt {result.needsDelta.tilt > 0 ? `+${result.needsDelta.tilt}` : result.needsDelta.tilt}
                </span>
              )}
            </div>
          )}

          {/* Evidence-Backed Technique Highlights */}
          <div className="border-t border-[#FFE8C8]/10 pt-2.5 flex flex-col gap-1.5">
            <div className="text-xs font-semibold text-[#F5EFE6]">
              Equipped Technique Highlights
            </div>
            {result.techniqueTriggers.length > 0 ? (
              result.techniqueTriggers.map((trig) => (
                <div key={trig.techniqueId} className="text-xs text-[#B5ABA0] leading-snug">
                  <span className="text-[#E8A449] font-medium">
                    {TECHNIQUES_CATALOG[trig.techniqueId]?.name ?? trig.techniqueId}
                  </span>{' '}
                  ({trig.count}x): {trig.sampleReason}
                </div>
              ))
            ) : (
              <p className="text-xs text-[#9A9086]">
                Standard base actions covered every spot in this match — no specialized technique
                trigger condition fired.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onBackHome}
              className="flex-1 min-h-[44px] rounded-lg bg-[#E8A449] text-[#14131A] text-sm font-semibold hover:bg-[#F0B35E]"
            >
              Back to Room
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
