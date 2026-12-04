import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import {
  CHAPTER_1_GOALS,
  EQUIPMENT_CATALOG,
  NPC_CATALOG,
  TECHNIQUES_CATALOG,
  VENUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { isFeatureUnlocked } from '../../core/discovery/discovery';
import { getCheapestAffordableUpgrade } from '../../core/discovery/recommendation';
import { canOrderEquipment } from '../../core/delivery/delivery';
import { formatCashCents, getDiscretionaryCashCents } from '../../core/economy/ledger';
import { previewEquipmentInstall } from '../../core/progression/effects';
import type { RoomSlotId } from '../../core/types';
import {
  resolveEquipmentVisual,
  SHOP_ZONES,
  type ShopZoneId,
} from '../../game/assets/spriteCatalog';
import { NpcPortrait } from '../components/NpcPortrait';
import { SchoolBadge } from '../components/SchoolBadge';

const SLOT_ORDER: RoomSlotId[] = ['chair', 'desk', 'bed', 'computer', 'decor'];

function ItemThumbnail({
  itemId,
  size = 'md',
}: {
  itemId: string;
  size?: 'sm' | 'md';
}) {
  const vis = resolveEquipmentVisual(itemId);
  const def = EQUIPMENT_CATALOG[itemId];
  const dim = size === 'sm' ? 'w-10 h-10' : 'w-12 h-12';
  return (
    <div
      className={`${dim} rounded-xl bg-[#13111B] border border-[#FFE8C8]/10 flex items-center justify-center p-1 shrink-0 overflow-hidden`}
    >
      <img
        src={vis.assetUrl}
        alt={def?.name ?? itemId}
        className="w-full h-full object-contain pixelated"
        style={vis.previewFilter ? { filter: vis.previewFilter } : undefined}
      />
    </div>
  );
}

export function WorldScreen() {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const worldSubTab = useGameStore((s) => s.worldSubTab);
  const shopFocusItemId = useGameStore((s) => s.shopFocusItemId);
  const setWorldSubTab = useGameStore((s) => s.setWorldSubTab);
  const setProfileSheetOpen = useGameStore((s) => s.setProfileSheetOpen);
  const cmdOrderEquipment = useGameStore((s) => s.cmdOrderEquipment);
  const cmdCancelDelivery = useGameStore((s) => s.cmdCancelDelivery);
  const cmdEquipOwnedItem = useGameStore((s) => s.cmdEquipOwnedItem);

  const [zoneFilter, setZoneFilter] = useState<ShopZoneId | 'owned'>('workstation');
  const [showAllLocals, setShowAllLocals] = useState(false);

  const rivalsUnlocked = isFeatureUnlocked(state, 'world_rivals');
  const advancedUnlocked = isFeatureUnlocked(state, 'advanced_tracks');
  const activeDeliveries = state.deliveries.filter(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );
  const discretionaryCents = getDiscretionaryCashCents(state.economy);

  // Recommended affordable item (honors explicit focus from Home CTA if valid)
  const featuredItemId =
    shopFocusItemId && canOrderEquipment(state, shopFocusItemId).allowed
      ? shopFocusItemId
      : getCheapestAffordableUpgrade(state);
  const featuredItem = featuredItemId ? EQUIPMENT_CATALOG[featuredItemId] : null;

  const activeZone = SHOP_ZONES.find((z) => z.id === zoneFilter) ?? SHOP_ZONES[0]!;
  const rawZoneShopItems = Object.values(EQUIPMENT_CATALOG)
    .filter((item) => item.priceCents > 0 && activeZone.slots.includes(item.slot))
    .filter((item) => item.tier <= 2 || advancedUnlocked || state.ownedItemIds.includes(item.id))
    .sort((a, b) => a.tier - b.tier || a.priceCents - b.priceCents);
  const zoneShopItems =
    featuredItem && rawZoneShopItems.length > 1
      ? rawZoneShopItems.filter((item) => item.id !== featuredItem.id)
      : rawZoneShopItems;

  const ownedBySlot = SLOT_ORDER.map((slot) => {
    const ownedInSlot = state.ownedItemIds
      .map((id) => EQUIPMENT_CATALOG[id])
      .filter((def): def is NonNullable<typeof def> => Boolean(def && def.slot === slot))
      .sort((a, b) => b.tier - a.tier);
    return { slot, items: ownedInSlot };
  });

  // Contextual locals: prioritize regulars from venues the player has entered or discovered
  const metNpcIds = new Set<string>(['npc_sal']);
  for (const match of state.matchHistory) {
    for (const p of match.participants) {
      if (!p.isHero) metNpcIds.add(p.participantId);
    }
  }
  if (isFeatureUnlocked(state, 'poker_cash')) {
    for (const v of Object.values(VENUES_CATALOG)) {
      if (v.requiredReputation <= state.reputation) {
        for (const id of v.npcIds) metNpcIds.add(id);
      }
    }
  }

  const allNpcs = Object.values(NPC_CATALOG);
  const visibleNpcs = showAllLocals
    ? allNpcs
    : allNpcs.filter((npc) => metNpcIds.has(npc.id));
  const hiddenLocalsCount = allNpcs.length - visibleNpcs.length;

  const tabs: { id: 'shop' | 'rivals' | 'journal'; label: string; Icon: typeof ShoppingBag }[] = [
    { id: 'shop', label: 'Room Shop', Icon: ShoppingBag },
    ...(rivalsUnlocked ? [{ id: 'rivals' as const, label: 'Locals', Icon: Users }] : []),
    { id: 'journal', label: 'Story', Icon: BookMarked },
  ];

  const effectiveTab =
    worldSubTab === 'rivals' && !rivalsUnlocked ? 'shop' : worldSubTab;

  return (
    <div className="flex flex-col gap-3 pb-20">
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-[#F5EFE6]">Smalltown</h1>
          <p className="text-xs text-[#B5ABA0]">Room gear, local regulars, and Chapter 1.</p>
        </div>
        <button
          type="button"
          onClick={() => setProfileSheetOpen(true)}
          aria-label="Open profile and settings"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 flex items-center justify-center text-[#B5ABA0] hover:text-[#F5EFE6] shrink-0"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </button>
      </header>

      {/* Clean Sub-navigation (Settings separated into quiet sheet) */}
      <div
        role="tablist"
        aria-label="Smalltown destinations"
        className={`grid gap-1 bg-[#1A1824] p-1 rounded-xl border border-[#FFE8C8]/10 ${
          tabs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
        }`}
      >
        {tabs.map(({ id, label, Icon }) => {
          const active = effectiveTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setWorldSubTab(id)}
              className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#2B2838] text-[#E8A449]'
                  : 'text-[#9A9086] hover:text-[#F5EFE6]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* ROOM SHOP */}
      {effectiveTab === 'shop' && (
        <section aria-label="Room equipment shop" className="flex flex-col gap-3">
          {/* Reserve & Spendable Bar */}
          <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#B5ABA0] min-w-0 truncate">
              <ShieldCheck className="w-3.5 h-3.5 text-[#62BF94] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {formatCashCents(state.economy.protectedLivingCents)} protected
              </span>
            </span>
            <span className="font-mono-nums font-semibold text-[#E8A449] whitespace-nowrap shrink-0">
              Spendable {formatCashCents(discretionaryCents)}
            </span>
          </div>

          {/* Active Deliveries */}
          {activeDeliveries.length > 0 && (
            <div className="rounded-xl bg-[#1C1E2D] border border-[#5B9BD5]/35 px-3.5 py-2.5 flex flex-col gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7AB3E6]">
                <Package className="w-3.5 h-3.5" aria-hidden="true" />
                <span>In Delivery ({activeDeliveries.length}/2)</span>
              </div>
              {activeDeliveries.map((del) => {
                const item = EQUIPMENT_CATALOG[del.itemId];
                const remSec = Math.max(0, Math.ceil((del.arrivalAtMs - nowMs) / 1000));
                const canCancel = del.status === 'ordered' && nowMs < del.dispatchAtMs;
                return (
                  <div
                    key={del.orderId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ItemThumbnail itemId={del.itemId} size="sm" />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F5EFE6] truncate">{item?.name}</div>
                        <div className="font-mono-nums text-[11px] text-[#B5ABA0]">
                          {remSec}s left · Auto-installs
                        </div>
                      </div>
                    </div>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => cmdCancelDelivery(del.orderId)}
                        className="min-h-[40px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-xs text-[#E37A74] shrink-0"
                      >
                        Cancel Refund
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Featured Recommended Affordable Upgrade with Equipped -> Upgrade Visual Comparison */}
          {featuredItem && (
            <div
              aria-label="Recommended room upgrade"
              className="rounded-2xl bg-[#1F1C2C] border border-[#E8A449]/35 p-3.5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#E8A449]">Recommended Upgrade</span>
                <span className="font-mono-nums font-bold text-[#E8A449]">
                  {formatCashCents(featuredItem.priceCents)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <ItemThumbnail itemId={state.installedEquipment[featuredItem.slot]} />
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[#9A9086]">Equipped</div>
                    <div className="text-xs font-medium text-[#C7BDB2] truncate">
                      {EQUIPMENT_CATALOG[state.installedEquipment[featuredItem.slot]]?.name}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#E8A449] shrink-0" aria-hidden="true" />
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <ItemThumbnail itemId={featuredItem.id} />
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[#62BF94]">Upgrade</div>
                    <div className="text-xs font-bold text-[#F5EFE6] truncate">
                      {featuredItem.name}
                    </div>
                  </div>
                </div>
              </div>

              {resolveEquipmentVisual(featuredItem.id).sharedVisualNote && (
                <div className="text-[11px] text-[#9A9086]">
                  Visual: {resolveEquipmentVisual(featuredItem.id).sharedVisualNote}
                </div>
              )}

              <div className="space-y-1 border-t border-[#FFE8C8]/10 pt-2">
                {previewEquipmentInstall(state, featuredItem.id).map((line) => (
                  <div key={line.label} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#B5ABA0] truncate">{line.label}</span>
                    <span className="font-mono-nums text-[#F5EFE6] inline-flex items-center gap-1 whitespace-nowrap">
                      <span>{line.currentDisplay}</span>
                      <ArrowRight className="w-3 h-3 text-[#E8A449]" aria-hidden="true" />
                      <span className="text-[#62BF94] font-semibold">{line.nextDisplay}</span>
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => cmdOrderEquipment(featuredItem.id)}
                aria-label={`Order ${featuredItem.name}`}
                className="w-full min-h-[46px] rounded-xl bg-[#E8A449] hover:bg-[#F2B560] text-[#14131A] text-xs font-bold transition-colors"
              >
                Order {featuredItem.name} ({featuredItem.deliveryDurationSec}s delivery)
              </button>
            </div>
          )}

          {/* Functional Room Zone Filter */}
          <div className="grid grid-cols-4 gap-1 bg-[#181622] p-1 rounded-xl border border-[#FFE8C8]/8">
            {SHOP_ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setZoneFilter(z.id)}
                className={`min-h-[40px] px-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  zoneFilter === z.id
                    ? 'bg-[#2B273A] text-[#E8A449]'
                    : 'text-[#9A9086] hover:text-[#F5EFE6]'
                }`}
              >
                {z.id === 'rest' ? 'Rest' : z.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setZoneFilter('owned')}
              className={`min-h-[40px] px-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                zoneFilter === 'owned'
                  ? 'bg-[#2B273A] text-[#E8A449]'
                  : 'text-[#9A9086] hover:text-[#F5EFE6]'
              }`}
            >
              Owned
            </button>
          </div>

          {zoneFilter === 'owned' ? (
            <div className="flex flex-col gap-2">
              {ownedBySlot.map(({ slot, items }) => (
                <div
                  key={slot}
                  className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 p-3 flex flex-col gap-2"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9086]">
                    {slot}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {items.map((eq) => {
                      const active = state.installedEquipment[slot] === eq.id;
                      return (
                        <div
                          key={eq.id}
                          className="flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ItemThumbnail itemId={eq.id} size="sm" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#F5EFE6] truncate">
                                {eq.name}
                              </div>
                              <div className="text-[11px] text-[#9A9086]">Tier {eq.tier}</div>
                            </div>
                          </div>
                          {active ? (
                            <span className="text-xs font-semibold text-[#62BF94] inline-flex items-center gap-1 shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Installed</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => cmdEquipOwnedItem(eq.id)}
                              className="min-h-[40px] px-3 rounded-lg bg-[#262235] text-xs font-semibold text-[#E8A449] hover:bg-[#312C44] shrink-0"
                            >
                              Install
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <p className="text-xs text-[#9A9086]">{activeZone.subtitle}</p>
              {zoneShopItems.map((item) => {
                const owned = state.ownedItemIds.includes(item.id);
                const installed = state.installedEquipment[item.slot] === item.id;
                const inTransit = activeDeliveries.some((d) => d.itemId === item.id);
                const orderCheck = canOrderEquipment(state, item.id);
                const effectLines = previewEquipmentInstall(state, item.id);
                const vis = resolveEquipmentVisual(item.id);

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl bg-[#1A1824] border p-3 flex flex-col gap-2.5 ${
                      installed ? 'border-[#4EA87E]/35' : 'border-[#FFE8C8]/10'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <ItemThumbnail itemId={item.id} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#F5EFE6] truncate">
                            {item.name}
                          </h3>
                          <span className="font-mono-nums text-xs font-bold text-[#E8A449] shrink-0">
                            {formatCashCents(item.priceCents)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#9A9086] mt-0.5">
                          Tier {item.tier} · {item.deliveryDurationSec}s delivery
                          {vis.sharedVisualNote ? ` · ${vis.sharedVisualNote}` : ''}
                        </div>
                        <p className="text-xs text-[#B5ABA0] mt-1 leading-snug">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    {effectLines.length > 0 && !installed && (
                      <div className="border-t border-[#FFE8C8]/8 pt-2 space-y-1">
                        {effectLines.map((line) => (
                          <div
                            key={line.label}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-[#9A9086] truncate">{line.label}</span>
                            <span className="font-mono-nums text-[#F5EFE6] inline-flex items-center gap-1 whitespace-nowrap">
                              <span>{line.currentDisplay}</span>
                              <ArrowRight className="w-3 h-3 text-[#E8A449]" aria-hidden="true" />
                              <span className="text-[#62BF94] font-semibold">
                                {line.nextDisplay}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-end">
                      {installed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#62BF94] min-h-[36px]">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>Installed</span>
                        </span>
                      ) : owned ? (
                        <button
                          type="button"
                          onClick={() => cmdEquipOwnedItem(item.id)}
                          className="min-h-[44px] px-3.5 rounded-xl bg-[#2B2838] border border-[#E8A449]/35 text-xs font-semibold text-[#E8A449]"
                        >
                          Install Owned
                        </button>
                      ) : inTransit ? (
                        <span className="text-xs font-medium text-[#7AB3E6] min-h-[36px] flex items-center">
                          In Transit
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!orderCheck.allowed}
                          onClick={() => cmdOrderEquipment(item.id)}
                          aria-label={`Order ${item.name}`}
                          className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors ${
                            orderCheck.allowed
                              ? 'bg-[#E8A449] text-[#14131A] hover:bg-[#F2B560]'
                              : 'bg-[#252230] text-[#7D756D] cursor-not-allowed'
                          }`}
                        >
                          {orderCheck.allowed
                            ? 'Order Delivery'
                            : orderCheck.reason ?? 'Unavailable'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {!advancedUnlocked && (
                <p className="text-[11px] text-[#9A9086]">
                  Next tier: <span className="text-[#D4C9BC]">Tier 3 Pro Room Gear</span> unlocks as
                  your career level or Study Craft rises.
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* CONTEXTUAL LOCAL REGULARS */}
      {effectiveTab === 'rivals' && (
        <section aria-label="Smalltown regulars" className="flex flex-col gap-2.5">
          {visibleNpcs.map((npc) => (
            <div
              key={npc.id}
              className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-3 flex items-start gap-3"
            >
              <NpcPortrait npc={npc} size="md" />
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 truncate">
                    <span className="text-sm font-semibold text-[#F5EFE6]">{npc.name}</span>
                    <span className="text-xs text-[#9A9086] ml-1.5">"{npc.nickname}"</span>
                  </div>
                  <SchoolBadge school={npc.school} compact />
                </div>
                <p className="text-xs text-[#B5ABA0] leading-snug">{npc.observedTendency}</p>
                <div className="text-[11px] text-[#9A9086]">
                  Signature:{' '}
                  <span className="text-[#E8A449]">
                    {npc.equippedTechniqueIds
                      .map((id) => TECHNIQUES_CATALOG[id]?.name ?? id)
                      .join(', ')}
                  </span>
                </div>
              </div>
            </div>
          ))}

          {hiddenLocalsCount > 0 && !showAllLocals && (
            <button
              type="button"
              onClick={() => setShowAllLocals(true)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[#FFE8C8]/12 text-xs font-semibold text-[#B5ABA0] hover:text-[#F5EFE6] hover:bg-[#1E1B2A]"
            >
              View {hiddenLocalsCount} more Smalltown regulars
            </button>
          )}
        </section>
      )}

      {/* CHAPTER 1 STORY */}
      {effectiveTab === 'journal' && (
        <section aria-label="Story chapter progress" className="flex flex-col gap-2.5">
          <div className="rounded-xl bg-[#1F1C2A] border border-[#E8A449]/25 px-3.5 py-3">
            <div className="text-xs text-[#E8A449] font-semibold">Chapter 1: Smalltown Lights</div>
            <p className="text-xs text-[#B5ABA0] mt-1 leading-relaxed">
              Build a steady routine in Smalltown first — then follow Sal&apos;s trail toward the
              city clubs.
            </p>
          </div>

          {CHAPTER_1_GOALS.map((goal) => {
            const done = state.story.claimedGoalIds.includes(goal.id);
            return (
              <div
                key={goal.id}
                className={`rounded-xl px-3.5 py-3 border ${
                  done
                    ? 'bg-[#19231F] border-[#4EA87E]/30'
                    : 'bg-[#1A1824] border-[#FFE8C8]/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F5EFE6]">{goal.title}</span>
                  <span
                    className={`text-xs font-medium ${done ? 'text-[#62BF94]' : 'text-[#9A9086]'}`}
                  >
                    {done ? 'Done' : 'Active'}
                  </span>
                </div>
                <p className="text-xs text-[#B5ABA0] mt-0.5">{goal.description}</p>
                {done && (
                  <p className="text-xs text-[#E8A449] mt-1.5 italic">Sal: "{goal.mentorQuote}"</p>
                )}
              </div>
            );
          })}

          <p className="text-[11px] text-[#8C8278] px-1">
            Chapter 2 (Harbor City clubs and tournament play) is planned for future updates.
          </p>
        </section>
      )}
    </div>
  );
}
