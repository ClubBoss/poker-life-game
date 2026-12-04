import {
  EQUIPMENT_CATALOG,
  MAX_CONCURRENT_DELIVERIES,
} from '../../content/catalogs/gameCatalog';
import { applyLedgerTransaction, canAffordOrdinaryPurchase } from '../economy/ledger';
import type { DeliveryOrder, GameState } from '../types';

export function getActiveDeliveries(state: GameState): DeliveryOrder[] {
  return state.deliveries.filter(
    (d) => d.status === 'ordered' || d.status === 'in_transit' || d.status === 'delivered',
  );
}

export function canOrderEquipment(
  state: GameState,
  itemId: string,
): { allowed: boolean; reason?: string } {
  const item = EQUIPMENT_CATALOG[itemId];
  if (!item) {
    return { allowed: false, reason: 'Item not found.' };
  }
  if (item.priceCents <= 0) {
    return { allowed: false, reason: 'Starter item already included.' };
  }
  if (state.ownedItemIds.includes(itemId)) {
    return { allowed: false, reason: 'Already owned.' };
  }
  const active = getActiveDeliveries(state);
  if (active.some((d) => d.itemId === itemId)) {
    return { allowed: false, reason: 'Already on its way.' };
  }
  if (active.length >= MAX_CONCURRENT_DELIVERIES) {
    return {
      allowed: false,
      reason: `Delivery limit reached (${MAX_CONCURRENT_DELIVERIES} active orders max).`,
    };
  }
  const afford = canAffordOrdinaryPurchase(state.economy, item.priceCents, 'discretionary');
  if (!afford.allowed) {
    return afford;
  }
  return { allowed: true };
}

export function orderEquipment(
  state: GameState,
  itemId: string,
  nowMs: number,
): { state: GameState; order?: DeliveryOrder; error?: string } {
  if (!Number.isFinite(nowMs)) {
    return { state, error: 'Invalid timestamp.' };
  }
  const check = canOrderEquipment(state, itemId);
  if (!check.allowed) {
    return { state, error: check.reason };
  }
  const item = EQUIPMENT_CATALOG[itemId]!;
  const orderId = `del_${itemId}_${nowMs}_${state.deliveries.length}`;
  const txId = `tx_order_${orderId}`;

  const ledgerRes = applyLedgerTransaction(state.economy, {
    txId,
    timestampMs: nowMs,
    kind: 'equipment_order',
    deltaCents: -item.priceCents,
    referenceId: orderId,
    note: `Ordered ${item.name}`,
  });
  if (!ledgerRes.applied) {
    return { state, error: ledgerRes.error ?? 'Could not charge Cash for order.' };
  }

  const order: DeliveryOrder = {
    orderId,
    itemId: item.id,
    slot: item.slot,
    priceCents: item.priceCents,
    orderedAtMs: nowMs,
    dispatchAtMs: nowMs + item.dispatchDelaySec * 1000,
    arrivalAtMs: nowMs + item.deliveryDurationSec * 1000,
    status: 'ordered',
    txId,
    refunded: false,
  };

  return {
    order,
    state: {
      ...state,
      economy: ledgerRes.economy,
      deliveries: [order, ...state.deliveries],
    },
  };
}

export function cancelDeliveryOrder(
  state: GameState,
  orderId: string,
  nowMs: number,
): { state: GameState; canceled: boolean; error?: string } {
  if (!Number.isFinite(nowMs)) {
    return { state, canceled: false, error: 'Invalid timestamp.' };
  }
  const order = state.deliveries.find((d) => d.orderId === orderId);
  if (!order) {
    return { state, canceled: false, error: 'Order not found.' };
  }
  if (order.refunded || order.status === 'canceled') {
    return { state, canceled: false, error: 'Order already refunded.' };
  }
  if (order.status !== 'ordered' || nowMs >= order.dispatchAtMs) {
    return {
      state,
      canceled: false,
      error: 'Parcel is already in transit and cannot be canceled.',
    };
  }

  const refundTxId = `tx_refund_${order.orderId}`;
  const ledgerRes = applyLedgerTransaction(state.economy, {
    txId: refundTxId,
    timestampMs: nowMs,
    kind: 'equipment_refund',
    deltaCents: order.priceCents,
    referenceId: order.orderId,
    note: `Canceled order before dispatch`,
  });

  if (!ledgerRes.applied) {
    return { state, canceled: false, error: ledgerRes.error };
  }

  return {
    canceled: true,
    state: {
      ...state,
      economy: ledgerRes.economy,
      deliveries: state.deliveries.map((d) =>
        d.orderId === orderId ? { ...d, status: 'canceled', refunded: true } : d,
      ),
    },
  };
}

/**
 * Allows the player to intentionally equip any already-owned item in its matching room slot.
 */
export function equipOwnedItem(
  state: GameState,
  itemId: string,
): { state: GameState; error?: string } {
  const item = EQUIPMENT_CATALOG[itemId];
  if (!item) {
    return { state, error: 'Item not found.' };
  }
  if (!state.ownedItemIds.includes(itemId)) {
    return { state, error: 'You do not own this item yet.' };
  }
  if (state.installedEquipment[item.slot] === itemId) {
    return { state };
  }
  return {
    state: {
      ...state,
      installedEquipment: {
        ...state.installedEquipment,
        [item.slot]: itemId,
      },
    },
  };
}

/**
 * Advances deliveries by wall-clock timestamp in deterministic chronological order:
 * (arrivalAtMs, orderedAtMs, orderId).
 * - Items NEVER apply effects early; they install only once nowMs >= arrivalAtMs.
 * - Arriving items never unintentionally downgrade a higher-tier item already installed in the same slot.
 */
export function advanceDeliveries(
  state: GameState,
  nowMs: number,
): { state: GameState; newlyInstalledItemIds: string[]; newlyOwnedItemIds: string[] } {
  if (!Number.isFinite(nowMs)) {
    return { state, newlyInstalledItemIds: [], newlyOwnedItemIds: [] };
  }

  const newlyInstalledItemIds: string[] = [];
  const newlyOwnedItemIds: string[] = [];
  let ownedItemIds = state.ownedItemIds;
  let installedEquipment = state.installedEquipment;
  let changed = false;

  const arriving = state.deliveries
    .filter((order) => order.status !== 'installed' && order.status !== 'canceled' && nowMs >= order.arrivalAtMs)
    .sort(
      (a, b) =>
        a.arrivalAtMs - b.arrivalAtMs ||
        a.orderedAtMs - b.orderedAtMs ||
        a.orderId.localeCompare(b.orderId),
    );

  const arrivingIds = new Set<string>();
  for (const order of arriving) {
    arrivingIds.add(order.orderId);
    changed = true;
    if (!ownedItemIds.includes(order.itemId)) {
      ownedItemIds = [...ownedItemIds, order.itemId];
      newlyOwnedItemIds.push(order.itemId);
    }

    const incomingDef = EQUIPMENT_CATALOG[order.itemId];
    const currentId = installedEquipment[order.slot];
    const currentDef = EQUIPMENT_CATALOG[currentId];
    const incomingTier = incomingDef?.tier ?? 1;
    const currentTier = currentDef?.tier ?? 1;

    // Auto-install upgrades or equal-tier newer arrivals; never downgrade a higher-tier installed item.
    if (incomingTier >= currentTier && currentId !== order.itemId) {
      installedEquipment = {
        ...installedEquipment,
        [order.slot]: order.itemId,
      };
      newlyInstalledItemIds.push(order.itemId);
    }
  }

  const nextDeliveries = state.deliveries.map((order) => {
    if (order.status === 'installed' || order.status === 'canceled') {
      return order;
    }
    if (arrivingIds.has(order.orderId)) {
      return { ...order, status: 'installed' as const };
    }
    if (order.status === 'ordered' && nowMs >= order.dispatchAtMs) {
      changed = true;
      return { ...order, status: 'in_transit' as const };
    }
    return order;
  });

  if (!changed) {
    return { state, newlyInstalledItemIds, newlyOwnedItemIds };
  }

  return {
    newlyInstalledItemIds,
    newlyOwnedItemIds,
    state: {
      ...state,
      ownedItemIds,
      installedEquipment,
      deliveries: nextDeliveries,
    },
  };
}
