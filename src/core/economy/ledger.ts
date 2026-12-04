import type { EconomyState, LedgerEntry } from '../types';

export type PurchaseCategory = 'essential' | 'discretionary';

export function isValidInt(value: number): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function isValidNonNegativeInt(value: number): boolean {
  return isValidInt(value) && value >= 0;
}

export function isValidEconomyState(economy: EconomyState): boolean {
  return (
    Boolean(economy) &&
    isValidNonNegativeInt(economy.cashCents) &&
    isValidNonNegativeInt(economy.committedCents) &&
    isValidNonNegativeInt(economy.protectedLivingCents)
  );
}

export function formatCashCents(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  const negative = safe < 0;
  const abs = Math.abs(Math.round(safe));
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
  if (!isValidNonNegativeInt(economy.cashCents)) return 0;
  return economy.cashCents;
}

/**
 * Max budget allowed for a new cash poker session or discretionary purchase after protecting essential living expenses.
 * Invariant: maxSessionBudget = max(0, freeCash - protectedExpenses).
 */
export function getMaxSessionBudgetCents(economy: EconomyState): number {
  if (!isValidEconomyState(economy)) return 0;
  return Math.max(0, economy.cashCents - economy.protectedLivingCents);
}

export function getDiscretionaryCashCents(economy: EconomyState): number {
  return getMaxSessionBudgetCents(economy);
}

/**
 * Evaluates ordinary non-session purchases:
 * - 'essential' (food/recovery consumables): allowed down to $0 Cash.
 * - 'discretionary' (room equipment/upgrades): protects protectedLivingCents so gear never eats rent/food reserve.
 */
export function canAffordOrdinaryPurchase(
  economy: EconomyState,
  priceCents: number,
  category: PurchaseCategory = 'essential',
): { allowed: boolean; reason?: string } {
  if (!isValidNonNegativeInt(priceCents)) {
    return { allowed: false, reason: 'Invalid amount.' };
  }
  if (!isValidEconomyState(economy)) {
    return { allowed: false, reason: 'Invalid Cash ledger state.' };
  }
  if (economy.cashCents < priceCents) {
    return { allowed: false, reason: 'Not enough Cash available.' };
  }
  if (category === 'discretionary' && priceCents > 0) {
    const discretionary = getDiscretionaryCashCents(economy);
    if (priceCents > discretionary) {
      return {
        allowed: false,
        reason: `I still need money for food and rent (${formatCashCents(economy.protectedLivingCents)} protected).`,
      };
    }
  }
  return { allowed: true };
}

export function canStartCashSessionBudget(
  economy: EconomyState,
  selectedBudgetCents: number,
  minBudgetCents: number,
  maxBudgetCents: number,
): { allowed: boolean; maxAllowedCents: number; leftAtHomeCents: number; reason?: string } {
  if (!isValidEconomyState(economy)) {
    return {
      allowed: false,
      maxAllowedCents: 0,
      leftAtHomeCents: 0,
      reason: 'Invalid Cash ledger state.',
    };
  }
  const freeCash = economy.cashCents;
  if (
    !isValidNonNegativeInt(selectedBudgetCents) ||
    !isValidNonNegativeInt(minBudgetCents) ||
    !isValidNonNegativeInt(maxBudgetCents) ||
    minBudgetCents > maxBudgetCents
  ) {
    return {
      allowed: false,
      maxAllowedCents: 0,
      leftAtHomeCents: freeCash,
      reason: 'Invalid session budget.',
    };
  }

  const maxByLiving = getMaxSessionBudgetCents(economy);
  const maxAllowedCents = Math.min(maxBudgetCents, maxByLiving);

  if (maxByLiving < minBudgetCents) {
    return {
      allowed: false,
      maxAllowedCents: 0,
      leftAtHomeCents: freeCash,
      reason: 'I still need money for food and rent.',
    };
  }
  if (selectedBudgetCents < minBudgetCents) {
    return {
      allowed: false,
      maxAllowedCents,
      leftAtHomeCents: freeCash - selectedBudgetCents,
      reason: `Minimum table budget is ${formatCashCents(minBudgetCents)}.`,
    };
  }
  if (selectedBudgetCents > maxAllowedCents) {
    return {
      allowed: false,
      maxAllowedCents,
      leftAtHomeCents: freeCash,
      reason: 'I still need money for food and rent.',
    };
  }

  return {
    allowed: true,
    maxAllowedCents,
    leftAtHomeCents: freeCash - selectedBudgetCents,
  };
}

/**
 * Idempotent integer-cent ledger mutation.
 * Rejects non-safe-integer amounts, overflow beyond MAX_SAFE_INTEGER, negative Cash,
 * committed underflow, invalid economy fields, and duplicate tx IDs.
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
  if (!params.txId || typeof params.txId !== 'string') {
    return { economy, applied: false, error: 'Missing transaction ID.' };
  }
  if (economy.processedTxIds.includes(params.txId)) {
    return { economy, applied: false };
  }
  if (!Number.isFinite(params.timestampMs)) {
    return { economy, applied: false, error: 'Invalid transaction timestamp.' };
  }
  if (!isValidInt(params.deltaCents)) {
    return { economy, applied: false, error: 'Ledger delta must be a safe integer in cents.' };
  }
  const committedDelta = params.committedDeltaCents ?? 0;
  if (!isValidInt(committedDelta)) {
    return { economy, applied: false, error: 'Committed delta must be a safe integer in cents.' };
  }
  if (!isValidEconomyState(economy)) {
    return { economy, applied: false, error: 'Economy state is invalid.' };
  }

  const nextCash = economy.cashCents + params.deltaCents;
  if (!Number.isSafeInteger(nextCash)) {
    return { economy, applied: false, error: 'Cash balance overflow rejected.' };
  }
  if (nextCash < 0) {
    return { economy, applied: false, error: 'Insufficient Cash; balance cannot go negative.' };
  }

  const nextCommitted = economy.committedCents + committedDelta;
  if (!Number.isSafeInteger(nextCommitted)) {
    return { economy, applied: false, error: 'Committed balance overflow rejected.' };
  }
  if (nextCommitted < 0) {
    return { economy, applied: false, error: 'Committed balance underflow rejected.' };
  }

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
      processedTxIds: [...economy.processedTxIds, params.txId].slice(-500),
    },
  };
}
