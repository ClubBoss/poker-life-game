import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../src/adapters/clock/clock';
import {
  createInitialGameState,
  processClockTick,
  settlePendingCompetition,
  startCompetitionSession,
} from '../../src/core/engine';
import { cardCode, evaluateBestHand } from '../../src/core/poker/handEvaluator';
import { simulatePokerSession } from '../../src/core/poker/nlheSimulator';
import type { Card } from '../../src/core/types';

const c = (rank: number, suit: Card['suit']): Card => ({ rank, suit });

describe('NLHE Poker Engine & Settlement Invariants', () => {
  it('ranks hand categories accurately including wheel straight and exact ties', () => {
    const royal = evaluateBestHand([
      c(14, 's'),
      c(13, 's'),
      c(12, 's'),
      c(11, 's'),
      c(10, 's'),
      c(2, 'd'),
      c(3, 'c'),
    ]);
    const quads = evaluateBestHand([
      c(9, 's'),
      c(9, 'h'),
      c(9, 'd'),
      c(9, 'c'),
      c(14, 's'),
      c(4, 'd'),
      c(2, 'c'),
    ]);
    const fullHouse = evaluateBestHand([
      c(13, 's'),
      c(13, 'h'),
      c(13, 'd'),
      c(5, 'c'),
      c(5, 's'),
      c(2, 'd'),
      c(7, 'c'),
    ]);
    const wheel = evaluateBestHand([
      c(14, 's'),
      c(2, 'h'),
      c(3, 'd'),
      c(4, 'c'),
      c(5, 's'),
      c(13, 'd'),
      c(9, 'c'),
    ]);
    const tieA = evaluateBestHand([
      c(14, 's'),
      c(13, 'h'),
      c(10, 'd'),
      c(9, 'c'),
      c(8, 's'),
      c(7, 'd'),
      c(6, 'c'),
    ]);
    const tieB = evaluateBestHand([
      c(14, 'h'),
      c(13, 'd'),
      c(10, 's'),
      c(9, 'h'),
      c(8, 'c'),
      c(7, 's'),
      c(6, 'd'),
    ]);

    expect(royal.category).toBe(8);
    expect(royal.score).toBeGreaterThan(quads.score);
    expect(quads.score).toBeGreaterThan(fullHouse.score);
    expect(fullHouse.score).toBeGreaterThan(wheel.score);
    expect(wheel.category).toBe(4);
    expect(tieA.score).toBe(tieB.score);
  });

  it('produces strictly deterministic replay for identical seed and inputs', () => {
    const base = createInitialGameState('comeback', 1_700_000_000_000);
    const input = {
      seed: 'deterministic-seed-42',
      venueId: 'online_micro_6max',
      heroName: base.heroName,
      heroStartingChips: 60,
      heroAttributes: base.attributes,
      heroSkills: base.skills,
      heroNeeds: base.needs,
      heroBuild: base.build,
    };

    const runA = simulatePokerSession(input);
    const runB = simulatePokerSession(input);

    expect(runA).toEqual(runB);
    expect(runA.handsPlayed).toBeGreaterThan(0);
    expect(runA.events.length).toBeGreaterThan(10);
  });

  it('conserves total table chips, guarantees deck uniqueness, and hides non-showdown opponent cards across 20 HU and 6-max seeds', () => {
    const base = createInitialGameState('student', 1_700_000_000_000);
    const venues = ['online_micro_hu', 'online_micro_6max', 'live_smalltown_hu', 'live_club_6max'];

    for (let i = 0; i < 20; i++) {
      const venueId = venues[i % venues.length];
      const res = simulatePokerSession({
        seed: `conservation-seed-${i}`,
        venueId,
        heroName: base.heroName,
        heroStartingChips: 40 + (i % 4) * 10,
        heroAttributes: base.attributes,
        heroSkills: base.skills,
        heroNeeds: base.needs,
        heroBuild: base.build,
      });

      const startSum = res.participants.reduce((s, p) => s + p.startingChips, 0);
      const endSum = res.participants.reduce((s, p) => s + p.endingChips, 0);
      expect(endSum + res.rakeTotalChips).toBe(startSum);

      // No negative stacks anywhere
      for (const p of res.participants) {
        expect(p.endingChips).toBeGreaterThanOrEqual(0);
      }

      // Check deck uniqueness per hand and hidden-card barrier
      for (const hand of res.hands) {
        const handEvents = res.events.filter((e) => e.handIndex === hand.handIndex);
        const showdownEv = handEvents.find((e) => e.revealedShowdownCards);
        const nonShowdownLeak = handEvents.find(
          (e) => e.street !== 'showdown' && Boolean(e.revealedShowdownCards),
        );
        expect(nonShowdownLeak).toBeUndefined();

        const seenCards = new Set<string>();
        for (const card of hand.board) {
          const code = cardCode(card);
          expect(seenCards.has(code)).toBe(false);
          seenCards.add(code);
        }
        if (hand.heroHoleCards) {
          for (const card of hand.heroHoleCards) {
            const code = cardCode(card);
            expect(seenCards.has(code)).toBe(false);
            seenCards.add(code);
          }
        }
        if (showdownEv?.revealedShowdownCards) {
          for (const [pid, cards] of Object.entries(showdownEv.revealedShowdownCards)) {
            if (pid === 'hero') continue;
            for (const card of cards) {
              const code = cardCode(card);
              expect(seenCards.has(code)).toBe(false);
              seenCards.add(code);
            }
          }
        }
      }
    }
  });

  it('settles cash session exactly once with zero reroll or double settlement after refresh', () => {
    const clock = new FakeClock(1_700_000_000_000);
    let state = createInitialGameState('barista', clock.now()); // $190.00
    const startCash = state.economy.cashCents;

    const started = startCompetitionSession(
      state,
      'online_micro_hu',
      4000, // $40.00 budget -> $150.00 left at home
      clock.now(),
      'settle-once-seed',
    );
    expect(started.error).toBeUndefined();
    state = started.state;

    expect(state.economy.cashCents).toBe(startCash - 4000);
    expect(state.economy.committedCents).toBe(4000);
    const expectedNetCents =
      state.pendingCompetition!.result.netChips *
      state.pendingCompetition!.result.chipValueCents;

    // Advance past 14s session duration -> settles once
    clock.advance(20_000);
    state = processClockTick(state, clock.now());
    expect(state.pendingCompetition).toBeNull();
    expect(state.economy.committedCents).toBe(0);
    expect(state.economy.cashCents).toBe(startCash + expectedNetCents);

    // Attempt redundant settle or tick -> idempotent, zero change
    const afterAgain = settlePendingCompetition(state, clock.now() + 5000);
    expect(afterAgain.economy.cashCents).toBe(startCash + expectedNetCents);
  });

  it('keeps free practice strictly zero-cash and zero-XP to prevent farming exploits', () => {
    const clock = new FakeClock(1_700_000_000_000);
    let state = createInitialGameState('student', clock.now());
    const startCash = state.economy.cashCents;
    const startCareerXp = state.careerXp;

    state = startCompetitionSession(state, 'practice_6max', 0, clock.now(), 'practice-seed').state;
    clock.advance(15_000);
    state = processClockTick(state, clock.now());

    expect(state.economy.cashCents).toBe(startCash);
    // Career XP only changes if Chapter 1 milestone 'goal_first_match' triggered once (not from practice result itself)
    expect(state.lastCompletedCompetition!.careerXpEarned).toBe(0);
    expect(Object.keys(state.lastCompletedCompetition!.skillXpEarned)).toHaveLength(0);

    // Second practice session adds zero XP total
    const xpAfterFirst = state.careerXp;
    state = startCompetitionSession(state, 'practice_6max', 0, clock.now(), 'practice-seed-2').state;
    clock.advance(15_000);
    state = processClockTick(state, clock.now());
    expect(state.careerXp).toBe(xpAfterFirst);
    expect(state.economy.cashCents).toBe(startCash);
    expect(startCareerXp).toBe(0);
  });
});
