import type { EconomyState, LedgerEntry } from '../types';

export function formatCashCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${negative ? '-' : ''}$${dollars.toLocaleString('en-US')}.${rem.toString().padStart(2, '0')}`;
}

/**
 * Uncommitted cash currently sitting at home (not already committed to an active session).
 * Note: In our ledger, reserving a session budget deducts it from cashCents and records it in committedCents
 * so cashCents always reflects freeCash directly and never double-spends.
 */
export function getFreeCashCents(economy: EconomyState): number {
  return Math.max(0, economy.cashCents);
}

/**
 * Max budget allowed for a new cash poker session after protecting essential living expenses.
 * Invariant: maxSessionBudget = max(0, freeCash - protectedExpenses).
 */
export function getMaxSessionBudgetCents(economy: EconomyState): number {
  return Math.max(0, getFreeCashCents(economy) - economy.protectedLivingCents);
}

export function canAffordOrdinaryPurchase(
  economy: EconomyState,
  priceCents: number,
): { allowed: boolean; reason?: string } {
  if (priceCents < 0 || !Number.isInteger(priceCents)) {
    return { allowed: false, reason: 'Invalid amount.' };
  }
  if (economy.cashCents < priceCents) {
    return { allowed: false, reason: 'Not enough Cash available.' };
  }
  return { allowed: true };
}

export function canStartCashSessionBudget(
  economy: EconomyState,
  selectedBudgetCents: number,
  minBudgetCents: number,
  maxBudgetCents: number,
): { allowed: boolean; maxAllowedCents: number; leftAtHomeCents: number; reason?: string } {
  const maxByLiving = getMaxSessionBudgetCents(economy);
  const maxAllowedCents = Math.min(maxBudgetCents, maxByLiving);

  if (maxByLiving < minBudgetCents) {
    return {
      allowed: false,
      maxAllowedCents: 0,
      leftAtHomeCents: economy.cashCents,
      reason: 'I still need money for food and rent.',
    };
  }
  if (selectedBudgetCents < minBudgetCents) {
    return {
      allowed: false,
      maxAllowedCents,
      leftAtHomeCents: economy.cashCents - selectedBudgetCents,
      reason: `Minimum table budget is ${formatCashCents(minBudgetCents)}.`,
    };
  }
  if (selectedBudgetCents > maxAllowedCents) {
    return {
      allowed: false,
      maxAllowedCents,
      leftAtHomeCents: economy.cashCents,
      reason: 'I still need money for food and rent.',
    };
  }

  return {
    allowed: true,
    maxAllowedCents,
    leftAtHomeCents: economy.cashCents - selectedBudgetCents,
  };
}

/**
 * Idempotent integer-cent ledger mutation. Never allows negative cashCents or duplicate tx IDs.
 */
export function applyLedgerTransaction(
  economy: EconomyState,
  params: {
    txId: string;
    timestampMs: number;
    kind: LedgerEntry['kind'];
    deltaCents: number;
    committedDeltaCents?: number;
    referenceId: string;
    note: string;
  },
): { economy: EconomyState; applied: boolean; error?: string } {
  if (economy.processedTxIds.includes(params.txId)) {
    return { economy, applied: false };
  }
  if (!Number.isInteger(params.deltaCents)) {
    return { economy, applied: false, error: 'Ledger delta must be integer cents.' };
  }

  const nextCash = economy.cashCents + params.deltaCents;
  if (nextCash < 0) {
    return { economy, applied: false, error: 'Insufficient Cash; balance cannot go negative.' };
  }

  const nextCommitted = Math.max(0, economy.committedCents + (params.committedDeltaCents ?? 0));

  const entry: LedgerEntry = {
    id: params.txId,
    timestampMs: params.timestampMs,
    kind: params.kind,
    deltaCents: params.deltaCents,
    balanceAfterCents: nextCash,
    referenceId: params.referenceId,
    note: params.note,
  };

  return {
    applied: true,
    economy: {
      ...economy,
      cashCents: nextCash,
      committedCents: nextCommitted,
      ledger: [entry, ...economy.ledger].slice(0, 80),
      processedTxIds: [...economy.processedTxIds, params.txId].slice(-250),
    },
  };
}
