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
  const afford = canAffordOrdinaryPurchase(state.economy, item.priceCents);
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
  const check = canOrderEquipment(state, itemId);
  if (!check.allowed) {
    return { state, error: check.reason };
  }
  const item = EQUIPMENT_CATALOG[itemId]!;
  const orderId = `del_${itemId}_${nowMs}`;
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
  const order = state.deliveries.find((d) => d.orderId === orderId);
  if (!order) {
    return { state, canceled: false, error: 'Order not found.' };
  }
  if (order.status !== 'ordered' || nowMs >= order.dispatchAtMs) {
    return {
      state,
      canceled: false,
      error: 'Parcel is already in transit and cannot be canceled.',
    };
  }
  if (order.refunded) {
    return { state, canceled: false, error: 'Order already refunded.' };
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
 * Advances deliveries by wall-clock timestamp.
 * Items NEVER apply effects early; they install cleanly only once nowMs >= arrivalAtMs.
 */
export function advanceDeliveries(
  state: GameState,
  nowMs: number,
): { state: GameState; newlyInstalledItemIds: string[] } {
  const newlyInstalledItemIds: string[] = [];
  let ownedItemIds = state.ownedItemIds;
  let installedEquipment = state.installedEquipment;
  let changed = false;

  const nextDeliveries = state.deliveries.map((order) => {
    if (order.status === 'installed' || order.status === 'canceled') {
      return order;
    }
    if (nowMs >= order.arrivalAtMs) {
      changed = true;
      if (!ownedItemIds.includes(order.itemId)) {
        ownedItemIds = [...ownedItemIds, order.itemId];
        installedEquipment = {
          ...installedEquipment,
          [order.slot]: order.itemId,
        };
        newlyInstalledItemIds.push(order.itemId);
      }
      return { ...order, status: 'installed' as const };
    }
    if (order.status === 'ordered' && nowMs >= order.dispatchAtMs) {
      changed = true;
      return { ...order, status: 'in_transit' as const };
    }
    return order;
  });

  if (!changed) {
    return { state, newlyInstalledItemIds };
  }

  return {
    newlyInstalledItemIds,
    state: {
      ...state,
      ownedItemIds,
      installedEquipment,
      deliveries: nextDeliveries,
    },
  };
}
