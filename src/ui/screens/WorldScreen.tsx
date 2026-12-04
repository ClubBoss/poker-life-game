import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Package,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import {
  CHAPTER_1_GOALS,
  EQUIPMENT_CATALOG,
  NPC_CATALOG,
  TECHNIQUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import { canOrderEquipment } from '../../core/delivery/delivery';
import { formatCashCents, getDiscretionaryCashCents } from '../../core/economy/ledger';
import { previewEquipmentInstall } from '../../core/progression/effects';
import type { RoomSlotId } from '../../core/types';
import { NpcPortrait } from '../components/NpcPortrait';
import { SchoolBadge } from '../components/SchoolBadge';

const SLOT_ORDER: RoomSlotId[] = ['chair', 'desk', 'bed', 'computer', 'decor'];

export function WorldScreen() {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const worldSubTab = useGameStore((s) => s.worldSubTab);
  const setWorldSubTab = useGameStore((s) => s.setWorldSubTab);
  const cmdOrderEquipment = useGameStore((s) => s.cmdOrderEquipment);
  const cmdCancelDelivery = useGameStore((s) => s.cmdCancelDelivery);
  const cmdEquipOwnedItem = useGameStore((s) => s.cmdEquipOwnedItem);
  const toggleSoundMuted = useGameStore((s) => s.toggleSoundMuted);
  const toggleReducedMotion = useGameStore((s) => s.toggleReducedMotion);
  const toggleAdvancedDefault = useGameStore((s) => s.toggleAdvancedDefault);
  const resetSave = useGameStore((s) => s.resetSave);

  const [confirmReset, setConfirmReset] = useState(false);
  const [shopTierFilter, setShopTierFilter] = useState<'all' | 2 | 3>('all');

  const shopItems = Object.values(EQUIPMENT_CATALOG)
    .filter((item) => item.priceCents > 0)
    .filter((item) => shopTierFilter === 'all' || item.tier === shopTierFilter)
    .sort((a, b) => a.tier - b.tier || a.priceCents - b.priceCents);
  const activeDeliveries = state.deliveries.filter(
    (d) => d.status === 'ordered' || d.status === 'in_transit',
  );
  const discretionaryCents = getDiscretionaryCashCents(state.economy);

  const ownedBySlot = SLOT_ORDER.map((slot) => {
    const ownedInSlot = state.ownedItemIds
      .map((id) => EQUIPMENT_CATALOG[id])
      .filter((def): def is NonNullable<typeof def> => Boolean(def && def.slot === slot))
      .sort((a, b) => b.tier - a.tier);
    return { slot, items: ownedInSlot };
  }).filter((entry) => entry.items.length > 1);

  return (
    <div className="flex flex-col gap-3.5 pb-20">
      <header className="flex flex-col gap-0.5">
        <h1 className="text-lg font-bold text-[#F5EFE6]">Smalltown</h1>
        <p className="text-xs text-[#B5ABA0]">
          Order real-time room upgrades, meet local regulars, and track Chapter 1.
        </p>
      </header>

      {/* Sub-navigation */}
      <div
        role="tablist"
        aria-label="World sections"
        className="grid grid-cols-4 gap-1 bg-[#1A1824] p-1 rounded-xl border border-[#FFE8C8]/10"
      >
        {(
          [
            ['shop', t('world.tab.shop'), ShoppingBag],
            ['rivals', t('world.tab.rivals'), Users],
            ['journal', t('world.tab.journal'), BookMarked],
            ['settings', t('world.tab.settings'), Sliders],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = worldSubTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setWorldSubTab(id)}
              className={`min-h-[44px] rounded-lg text-xs font-medium flex flex-col items-center justify-center gap-0.5 transition-colors whitespace-nowrap ${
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

      {/* SHOP & DELIVERY QUEUE */}
      {worldSubTab === 'shop' && (
        <section aria-label="Room equipment shop" className="flex flex-col gap-2.5">
          {/* Discretionary Upgrade Budget Strip */}
          <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-[#B5ABA0] min-w-0">
              <ShieldCheck className="w-3.5 h-3.5 text-[#62BF94] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {formatCashCents(state.economy.protectedLivingCents)} living reserve protected
              </span>
            </div>
            <span className="font-mono-nums font-semibold text-[#E8A449] whitespace-nowrap shrink-0">
              Spendable {formatCashCents(discretionaryCents)}
            </span>
          </div>

          {/* Tier Filter Strip */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#B5ABA0]">Room Upgrades</span>
            <div className="flex items-center gap-0.5 bg-[#181622] p-0.5 rounded-lg">
              {(
                [
                  ['all', 'All'],
                  [2, 'Tier 2'],
                  [3, 'Tier 3'],
                ] as const
              ).map(([tierVal, label]) => (
                <button
                  key={String(tierVal)}
                  type="button"
                  onClick={() => setShopTierFilter(tierVal)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    shopTierFilter === tierVal
                      ? 'bg-[#2B273A] text-[#E8A449]'
                      : 'text-[#9A9086] hover:text-[#F5EFE6]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {activeDeliveries.length > 0 && (
            <div className="rounded-xl bg-[#1F1D2C] border border-[#5B9BD5]/35 px-3.5 py-3 flex flex-col gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7AB3E6]">
                <Package className="w-4 h-4" aria-hidden="true" />
                <span>In Delivery Queue ({activeDeliveries.length}/2)</span>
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
                    <span className="text-[#F5EFE6]">
                      {item?.name} ·{' '}
                      <span className="font-mono-nums text-[#B5ABA0]">{remSec}s left</span>
                    </span>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => cmdCancelDelivery(del.orderId)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#FFE8C8]/15 text-[#E37A74]"
                      >
                        Cancel Refund
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {shopItems.map((item) => {
            const owned = state.ownedItemIds.includes(item.id);
            const installed = state.installedEquipment[item.slot] === item.id;
            const inTransit = activeDeliveries.some((d) => d.itemId === item.id);
            const orderCheck = canOrderEquipment(state, item.id);
            const effectLines = previewEquipmentInstall(state, item.id);

            return (
              <div
                key={item.id}
                className={`rounded-xl bg-[#1A1824] border px-3.5 py-3 flex flex-col gap-2.5 ${
                  installed ? 'border-[#4EA87E]/35' : 'border-[#FFE8C8]/10'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="text-sm font-semibold text-[#F5EFE6]">{item.name}</h3>
                      <span className="text-[11px] font-mono-nums text-[#E8A449]">
                        Tier {item.tier}
                      </span>
                      <span className="text-[11px] text-[#9A9086] capitalize">{item.slot}</span>
                    </div>
                    <p className="text-xs text-[#B5ABA0] mt-0.5 leading-snug">{item.description}</p>
                    <div className="text-[11px] text-[#9A9086] mt-1">
                      Delivery: <span className="font-mono-nums">{item.deliveryDurationSec}s</span>{' '}
                      · Auto-installs on arrival
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-nums text-sm font-bold text-[#E8A449]">
                      {formatCashCents(item.priceCents)}
                    </div>
                  </div>
                </div>

                {/* Exact Current -> Next Effect Preview */}
                {effectLines.length > 0 && !installed && (
                  <div className="border-t border-[#FFE8C8]/10 pt-2 space-y-1">
                    {effectLines.map((line) => (
                      <div
                        key={line.label}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-[#9A9086] truncate">{line.label}</span>
                        <span className="font-mono-nums text-[#F5EFE6] inline-flex items-center gap-1 whitespace-nowrap">
                          <span>{line.currentDisplay}</span>
                          <ArrowRight className="w-3 h-3 text-[#E8A449]" aria-hidden="true" />
                          <span className="text-[#62BF94] font-semibold">{line.nextDisplay}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  {installed ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#62BF94] min-h-[36px]">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Installed in Room</span>
                    </span>
                  ) : owned ? (
                    <button
                      type="button"
                      onClick={() => cmdEquipOwnedItem(item.id)}
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#2B2838] border border-[#E8A449]/40 text-xs font-semibold text-[#E8A449] hover:bg-[#363247]"
                    >
                      Equip Owned
                    </button>
                  ) : inTransit ? (
                    <span className="text-xs font-medium text-[#7AB3E6] min-h-[36px] flex items-center">
                      Delivery in progress...
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!orderCheck.allowed}
                      onClick={() => cmdOrderEquipment(item.id)}
                      aria-label={`Order ${item.name}`}
                      title={orderCheck.reason}
                      className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold transition-colors ${
                        orderCheck.allowed
                          ? 'bg-[#E8A449] text-[#14131A] hover:bg-[#F0B35E]'
                          : 'bg-[#252230] text-[#7D756D] cursor-not-allowed'
                      }`}
                    >
                      {orderCheck.allowed ? 'Order Delivery' : orderCheck.reason ?? 'Unavailable'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Intentional Owned-Equipment Switcher (visible once at least 1 upgrade is owned) */}
          {ownedBySlot.length > 0 && (
            <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-3 flex flex-col gap-2">
              <div className="text-xs font-semibold text-[#F5EFE6]">Owned Room Gear</div>
              <div className="space-y-2">
                {ownedBySlot.map(({ slot, items }) => (
                  <div key={slot} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#9A9086] capitalize">{slot}</span>
                    <div className="flex items-center gap-1.5">
                      {items.map((eq) => {
                        const active = state.installedEquipment[slot] === eq.id;
                        return (
                          <button
                            key={eq.id}
                            type="button"
                            onClick={() => cmdEquipOwnedItem(eq.id)}
                            aria-pressed={active}
                            className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium transition-colors ${
                              active
                                ? 'bg-[#E8A449] text-[#14131A] font-semibold'
                                : 'bg-[#262333] text-[#B5ABA0] hover:text-[#F5EFE6]'
                            }`}
                          >
                            {eq.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* LOCAL RIVALS */}
      {worldSubTab === 'rivals' && (
        <section aria-label="Smalltown regulars" className="flex flex-col gap-2.5">
          {Object.values(NPC_CATALOG).map((npc) => (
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
                <p className="text-xs text-[#B5ABA0] leading-snug">{npc.bio}</p>
                <p className="text-xs text-[#E8A449]/95 italic leading-snug">{npc.rivalIntro}</p>
                <div className="text-[11px] text-[#9A9086] pt-0.5 leading-snug">
                  Observed:{' '}
                  <span className="text-[#D8CFC4]">{npc.observedTendency}</span>
                </div>
                <div className="text-[11px] text-[#9A9086]">
                  Techniques:{' '}
                  <span className="text-[#F5EFE6]">
                    {npc.equippedTechniqueIds
                      .map((id) => TECHNIQUES_CATALOG[id]?.name ?? id)
                      .join(', ')}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* STORY JOURNAL */}
      {worldSubTab === 'journal' && (
        <section aria-label="Story chapter progress" className="flex flex-col gap-2.5">
          <div className="rounded-xl bg-[#201D2A] border border-[#E8A449]/30 px-4 py-3">
            <div className="text-xs text-[#E8A449] font-semibold">
              Chapter 1: Smalltown Lights
            </div>
            <p className="text-xs text-[#B5ABA0] mt-1 leading-relaxed">
              Mentor Sal's former Harbor Open squad broke up five years ago under strange
              circumstances. Build a steady routine in Smalltown first — then follow the trail to
              the city clubs.
            </p>
          </div>

          {CHAPTER_1_GOALS.map((goal) => {
            const done = state.story.claimedGoalIds.includes(goal.id);
            return (
              <div
                key={goal.id}
                className={`rounded-xl px-4 py-3 border ${
                  done
                    ? 'bg-[#1A2420] border-[#4EA87E]/35'
                    : 'bg-[#1A1824] border-[#FFE8C8]/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F5EFE6]">{goal.title}</span>
                  <span
                    className={`text-xs font-medium ${done ? 'text-[#62BF94]' : 'text-[#9A9086]'}`}
                  >
                    {done ? 'Completed' : 'In Progress'}
                  </span>
                </div>
                <p className="text-xs text-[#B5ABA0] mt-0.5">{goal.description}</p>
                {done && (
                  <p className="text-xs text-[#E8A449] mt-1.5 italic">
                    Sal: "{goal.mentorQuote}"
                  </p>
                )}
              </div>
            );
          })}

          <div className="rounded-xl bg-[#16141E] border border-[#FFE8C8]/8 px-4 py-3 text-xs text-[#8C8278]">
            Future Chapters (Harbor City Clubs, Rival Bosses Big Mike & The Fox, Balanced League)
            are planned for upcoming updates and are not enabled in this baseline.
          </div>
        </section>
      )}

      {/* SETTINGS & SAVE MANAGEMENT */}
      {worldSubTab === 'settings' && (
        <section aria-label="Game settings" className="flex flex-col gap-3">
          <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 divide-y divide-[#FFE8C8]/10">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[#F5EFE6]">Sound Effects</div>
                <div className="text-xs text-[#9A9086]">Subtle synthesized UI tones</div>
              </div>
              <button
                type="button"
                onClick={toggleSoundMuted}
                className="min-h-[44px] px-3.5 rounded-lg bg-[#272434] text-xs font-semibold text-[#F5EFE6]"
              >
                {state.settings.soundMuted ? 'Muted' : 'On'}
              </button>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[#F5EFE6]">Reduced Motion</div>
                <div className="text-xs text-[#9A9086]">Pauses ambient room particles & bobbing</div>
              </div>
              <button
                type="button"
                onClick={toggleReducedMotion}
                className="min-h-[44px] px-3.5 rounded-lg bg-[#272434] text-xs font-semibold text-[#F5EFE6]"
              >
                {state.settings.reducedMotion ? 'On' : 'Off'}
              </button>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[#F5EFE6]">Advanced Poker Feed</div>
                <div className="text-xs text-[#9A9086]">Default event log detail during replays</div>
              </div>
              <button
                type="button"
                onClick={toggleAdvancedDefault}
                className="min-h-[44px] px-3.5 rounded-lg bg-[#272434] text-xs font-semibold text-[#F5EFE6]"
              >
                {state.settings.advancedModeDefault ? 'Advanced' : 'Simple'}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-4 py-3.5 flex flex-col gap-2.5">
            <div className="text-xs text-[#9A9086]">
              Local-first storage (IndexedDB + backup checkpoint) · Schema v{state.schemaVersion}
            </div>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[44px] px-4 rounded-lg border border-[#D95F59]/40 text-xs font-semibold text-[#E37A74] inline-flex items-center justify-center gap-1.5 hover:bg-[#2A1E24]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Local Career Save</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    resetSave();
                  }}
                  className="flex-1 min-h-[44px] rounded-lg bg-[#D95F59] text-white text-xs font-semibold"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 min-h-[44px] rounded-lg bg-[#272434] text-[#F5EFE6] text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
