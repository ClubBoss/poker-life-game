import { ArrowRight, CheckCircle2, Package, ShoppingBag, Sparkles } from 'lucide-react';
import { useGameStore } from '../../../application/store/gameStore';
import { EQUIPMENT_CATALOG } from '../../../content/catalogs/gameCatalog';
import { isFeatureUnlocked } from '../../../core/discovery/discovery';
import { formatCashCents, getDiscretionaryCashCents } from '../../../core/economy/ledger';
import { getNextImprovementPreview } from '../../../core/progression/effects';
import { BottomSheet } from '../BottomSheet';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

/**
 * Compact Next Improvement preview & comparison sheet (G04-B1).
 * Accessible even at minute 0 so players can inspect starter upgrade value, savings progress,
 * exact before/after diffs, and order deliveries while Alex is working.
 */
export function UpgradePreviewSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const futureSchemaLocked = useGameStore((s) => s.futureSchemaLocked);
  const multiTabConflict = useGameStore((s) => s.multiTabConflict);
  const cmdOrderEquipment = useGameStore((s) => s.cmdOrderEquipment);
  const cmdCancelDelivery = useGameStore((s) => s.cmdCancelDelivery);
  const openShopFocused = useGameStore((s) => s.openShopFocused);

  const preview = getNextImprovementPreview(state);
  const shopUnlocked = isFeatureUnlocked(state, 'room_shop');
  const spendableCents = getDiscretionaryCashCents(state.economy);
  const activeDeliveries = state.deliveries.filter(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );
  const isLocked = futureSchemaLocked || multiTabConflict;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Next Room Improvement"
      subtitle={`Spare Cash: ${formatCashCents(spendableCents)} · $50 kept safe`}
    >
      {/* Active Deliveries First (honest status, never suggests duplicate order) */}
      {activeDeliveries.length > 0 && (
        <div className="rounded-xl bg-[#141A24] border border-[#5B9BD5]/35 px-3 py-2.5 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7AB3E6]">
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Delivery In Transit (Current gear stays active until arrival)</span>
          </div>
          {activeDeliveries.map((del) => {
            const item = EQUIPMENT_CATALOG[del.itemId];
            const remMs = Math.max(0, del.arrivalAtMs - nowMs);
            const canCancel = del.status === 'ordered' && nowMs < del.dispatchAtMs && !isLocked;
            return (
              <div key={del.orderId} className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#F5EFE6] truncate">
                    {item?.name ?? del.itemId}
                  </div>
                  <div className="text-[11px] text-[#B5ABA0] font-mono-nums">
                    {del.status === 'ordered' ? 'Packing order' : 'Courier on the way'} ·{' '}
                    {formatCountdown(remMs)}
                  </div>
                </div>
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => cmdCancelDelivery(del.orderId)}
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-xs text-[#E37A74] shrink-0"
                  >
                    Refund
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Next Recommended Room Upgrade */}
      {preview ? (
        <div
          data-testid="next-improvement-card"
          className="rounded-xl bg-[#1D192B] border border-[#FFE8C8]/14 p-3.5 flex flex-col gap-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E8A449]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Tier {preview.item.tier} · {preview.item.slot.toUpperCase()}
                </span>
              </div>
              <div className="text-sm font-bold text-[#F5EFE6] mt-0.5">{preview.item.name}</div>
              {preview.installedCurrentItem && (
                <div className="text-[11px] text-[#9A9086]">
                  Replaces: {preview.installedCurrentItem.name}
                </div>
              )}
            </div>
            <div className="text-right font-mono-nums shrink-0">
              <div className="text-sm font-bold text-[#E8A449]">
                {formatCashCents(preview.priceCents)}
              </div>
              <div className="text-[11px] text-[#9A9086]">
                {preview.item.deliveryDurationSec}s delivery
              </div>
            </div>
          </div>

          <p className="text-xs text-[#C6BCB0] leading-snug">{preview.item.description}</p>

          {/* Exact Before / After Engine Preview */}
          {preview.effectLines.length > 0 && (
            <div className="rounded-lg bg-[#13111B] px-3 py-2 flex flex-col gap-1.5">
              {preview.effectLines.map((line) => (
                <div key={line.label} className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-[#E6DDD2] font-medium truncate">{line.label}</div>
                    <div className="text-[11px] text-[#9A9086] font-mono-nums">
                      {line.currentDisplay} → {line.nextDisplay}
                    </div>
                  </div>
                  <span className="font-mono-nums font-bold text-[#62BF94] shrink-0">
                    {line.deltaDisplay}
                  </span>
                </div>
              ))}
            </div>
          )}

          {preview.sharedVisualNote && (
            <p className="text-[11px] text-[#9A9086]">{preview.sharedVisualNote}</p>
          )}

          {/* Savings Progress Bar (when unaffordable — never pushes gambling) */}
          {preview.shortfallCents > 0 && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px] font-mono-nums">
                <span className="text-[#B5ABA0]">Spare Cash Progress</span>
                <span className="text-[#E8A449]">
                  {formatCashCents(preview.spendableCashCents)} /{' '}
                  {formatCashCents(preview.priceCents)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#2A2638] overflow-hidden">
                <div
                  className="h-full bg-[#E8A449]"
                  style={{ width: `${preview.progressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-[#9A9086]">
                Earn {formatCashCents(preview.shortfallCents)} more from shifts while keeping your
                $50 living reserve protected.
              </p>
            </div>
          )}

          {/* Action Button (direct ordering allowed while working or once Room Shop unlocks) */}
          {!shopUnlocked && !state.activeActivity ? (
            <div className="rounded-xl bg-[#242032] px-3 py-2.5 text-xs text-[#D4C9BC]">
              Previewing starter gear — start your first shift to order deliveries while Alex works.
            </div>
          ) : (
            <button
              type="button"
              disabled={!preview.canOrderNow || isLocked}
              onClick={() => {
                cmdOrderEquipment(preview.item.id);
                onClose();
              }}
              data-testid="order-next-improvement-btn"
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#E8A449] hover:bg-[#F2B560] disabled:bg-[#272336] disabled:text-[#8B827B] text-[#14131A] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>
                {preview.canOrderNow
                  ? `Order Delivery (${formatCashCents(preview.priceCents)})`
                  : preview.blockedReason ?? 'Not Ready Yet'}
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-[#182520] border border-[#4EA87E]/35 p-3.5 flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-[#62BF94] shrink-0" aria-hidden="true" />
          <div>
            <div className="text-sm font-bold text-[#F5EFE6]">All Smalltown Gear Owned</div>
            <p className="text-xs text-[#C6BCB0] mt-0.5">
              Every Smalltown upgrade is installed or stored in your room inventory.
            </p>
          </div>
        </div>
      )}

      {shopUnlocked && (
        <button
          type="button"
          onClick={() => {
            openShopFocused(preview?.item.id);
            onClose();
          }}
          className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/14 hover:bg-[#242032] text-xs font-semibold text-[#E8A449] flex items-center justify-between"
        >
          <span>Open Full Room Shop & Owned Gear</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </BottomSheet>
  );
}
