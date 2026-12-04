import type { Card } from '../types';

export const SUITS: readonly Card['suit'][] = ['s', 'h', 'd', 'c'];
export const RANKS: readonly number[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function createStandardDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

export function cardCode(card: Card): string {
  const rankMap: Record<number, string> = {
    14: 'A',
    13: 'K',
    12: 'Q',
    11: 'J',
    10: 'T',
  };
  const suitSymbol: Record<Card['suit'], string> = {
    s: '♠',
    h: '♥',
    d: '♦',
    c: '♣',
  };
  return `${rankMap[card.rank] ?? card.rank}${suitSymbol[card.suit]}`;
}

export interface EvaluatedHand {
  category: number; // 0 High Card .. 8 Straight Flush
  score: number; // strictly comparable integer
  label: string;
}

function rankName(r: number): string {
  if (r === 14) return 'Ace';
  if (r === 13) return 'King';
  if (r === 12) return 'Queen';
  if (r === 11) return 'Jack';
  return String(r);
}

function encodeScore(category: number, tiebreakers: number[]): number {
  let score = category;
  for (let i = 0; i < 5; i++) {
    score = score * 15 + (tiebreakers[i] ?? 0);
  }
  return score;
}

function evaluateFiveCards(cards: readonly Card[]): EvaluatedHand {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const isFlush = cards.every((c) => c.suit === cards[0].suit);

  const counts = new Map<number, number>();
  for (const r of ranks) {
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }

  const groups = [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  // Straight check
  const uniqueRanks = [...counts.keys()].sort((a, b) => b - a);
  let straightHigh = 0;
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[0] - uniqueRanks[4] === 4) {
      straightHigh = uniqueRanks[0];
    } else if (
      uniqueRanks[0] === 14 &&
      uniqueRanks[1] === 5 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 3 &&
      uniqueRanks[4] === 2
    ) {
      straightHigh = 5; // Wheel A-2-3-4-5
    }
  }

  if (isFlush && straightHigh > 0) {
    return {
      category: 8,
      score: encodeScore(8, [straightHigh]),
      label: straightHigh === 14 ? 'Royal Flush' : `${rankName(straightHigh)}-High Straight Flush`,
    };
  }
  if (groups[0][1] === 4) {
    return {
      category: 7,
      score: encodeScore(7, [groups[0][0], groups[1][0]]),
      label: `Four of a Kind (${rankName(groups[0][0])}s)`,
    };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return {
      category: 6,
      score: encodeScore(6, [groups[0][0], groups[1][0]]),
      label: `Full House (${rankName(groups[0][0])}s full of ${rankName(groups[1][0])}s)`,
    };
  }
  if (isFlush) {
    return {
      category: 5,
      score: encodeScore(5, ranks),
      label: `${rankName(ranks[0])}-High Flush`,
    };
  }
  if (straightHigh > 0) {
    return {
      category: 4,
      score: encodeScore(4, [straightHigh]),
      label: `${rankName(straightHigh)}-High Straight`,
    };
  }
  if (groups[0][1] === 3) {
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      category: 3,
      score: encodeScore(3, [groups[0][0], ...kickers]),
      label: `Three of a Kind (${rankName(groups[0][0])}s)`,
    };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    return {
      category: 2,
      score: encodeScore(2, [groups[0][0], groups[1][0], groups[2][0]]),
      label: `Two Pair (${rankName(groups[0][0])}s & ${rankName(groups[1][0])}s)`,
    };
  }
  if (groups[0][1] === 2) {
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      category: 1,
      score: encodeScore(1, [groups[0][0], ...kickers]),
      label: `Pair of ${rankName(groups[0][0])}s`,
    };
  }
  return {
    category: 0,
    score: encodeScore(0, ranks),
    label: `${rankName(ranks[0])}-High`,
  };
}

/**
 * Evaluates best 5-card Texas Hold'em hand from 5 to 7 cards.
 */
export function evaluateBestHand(cards: readonly Card[]): EvaluatedHand {
  if (cards.length < 5) {
    throw new Error(`evaluateBestHand requires at least 5 cards, received ${cards.length}`);
  }
  if (cards.length === 5) {
    return evaluateFiveCards(cards);
  }

  let best: EvaluatedHand | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const candidate = evaluateFiveCards([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || candidate.score > best.score) {
              best = candidate;
            }
          }
        }
      }
    }
  }
  return best!;
}

/**
 * Estimates visible hand strength (0..1) using strictly the actor's own hole cards + public board.
 * Never accesses opponent hidden cards.
 */
export function estimateVisibleHandStrength(hole: readonly [Card, Card], board: readonly Card[]): {
  strength: number;
  hasDraw: boolean;
  madeCategory: number;
} {
  const [c1, c2] = hole;
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const suited = c1.suit === c2.suit;
  const gap = high - low;

  if (board.length === 0) {
    // Preflop Chen-inspired normalized strength [0.12 .. 0.98]
    if (high === low) {
      return {
        strength: Math.min(0.98, 0.56 + (high - 2) * 0.035),
        hasDraw: false,
        madeCategory: 1,
      };
    }
    let s = (high - 2) * 0.032 + (low - 2) * 0.018;
    if (suited) s += 0.07;
    if (gap === 1) s += 0.05;
    else if (gap === 2) s += 0.025;
    if (high === 14 && low >= 10) s += 0.14;
    if (high >= 12 && low >= 10) s += 0.08;
    return {
      strength: Math.max(0.12, Math.min(0.92, s)),
      hasDraw: suited || gap <= 2,
      madeCategory: 0,
    };
  }

  const all = [c1, c2, ...board];
  const evaluated = evaluateBestHand(all);

  // Check flush draw / open-ended straight draw on flop/turn
  let hasDraw = false;
  if (board.length < 5) {
    const suitCounts = new Map<Card['suit'], number>();
    for (const card of all) {
      suitCounts.set(card.suit, (suitCounts.get(card.suit) ?? 0) + 1);
    }
    for (const count of suitCounts.values()) {
      if (count === 4) hasDraw = true;
    }
    const uniq = [...new Set(all.map((c) => c.rank))].sort((a, b) => a - b);
    for (let i = 0; i <= uniq.length - 4; i++) {
      if (uniq[i + 3] - uniq[i] <= 4) {
        hasDraw = true;
      }
    }
  }

  const boardTopRank = Math.max(...board.map((b) => b.rank));
  let baseStrength = 0.22;
  switch (evaluated.category) {
    case 0:
      baseStrength = 0.18 + (high === 14 ? 0.1 : high >= 12 ? 0.05 : 0);
      break;
    case 1: {
      // Distinguish top pair / overpair vs bottom pair
      const pairMatchesHole =
        c1.rank === c2.rank
          ? c1.rank >= boardTopRank
            ? 0.72
            : 0.56
          : c1.rank === boardTopRank || c2.rank === boardTopRank
            ? 0.68
            : 0.48;
      baseStrength = pairMatchesHole;
      break;
    }
    case 2:
      baseStrength = 0.8;
      break;
    case 3:
      baseStrength = 0.88;
      break;
    case 4:
      baseStrength = 0.92;
      break;
    case 5:
      baseStrength = 0.94;
      break;
    case 6:
      baseStrength = 0.97;
      break;
    default:
      baseStrength = 0.99;
      break;
  }

  if (hasDraw && evaluated.category <= 1) {
    baseStrength = Math.min(0.75, baseStrength + 0.14);
  }

  return {
    strength: Math.max(0.08, Math.min(0.99, baseStrength)),
    hasDraw,
    madeCategory: evaluated.category,
  };
}
