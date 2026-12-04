import { History, Laptop, MapPin, ShieldCheck, Spade } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import { NPC_CATALOG, VENUES_CATALOG } from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import {
  canStartCashSessionBudget,
  formatCashCents,
  getMaxSessionBudgetCents,
} from '../../core/economy/ledger';
import { CompetitionBroadcastView } from '../components/CompetitionBroadcastView';
import { NpcPortrait } from '../components/NpcPortrait';
import { SchoolBadge } from '../components/SchoolBadge';

export function CareerScreen() {
  const state = useGameStore((s) => s.state);
  const nowMs = useGameStore((s) => s.nowMs);
  const activeReplayResult = useGameStore((s) => s.activeReplayResult);
  const cmdStartCompetition = useGameStore((s) => s.cmdStartCompetition);
  const openReplay = useGameStore((s) => s.openReplay);
  const closeReplay = useGameStore((s) => s.closeReplay);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const [envFilter, setEnvFilter] = useState<'online' | 'live' | 'practice'>('online');
  const [selectedVenueId, setSelectedVenueId] = useState<string>('online_micro_hu');
  const [budgetCents, setBudgetCents] = useState<number>(2500);

  const venuesInTab = Object.values(VENUES_CATALOG).filter((v) =>
    envFilter === 'practice'
      ? v.accountingType === 'practice'
      : v.accountingType === 'cash' && v.environment === envFilter,
  );

  // Keep selectedVenueId aligned with selected environment tab
  useEffect(() => {
    if (!venuesInTab.some((v) => v.id === selectedVenueId) && venuesInTab[0]) {
      setSelectedVenueId(venuesInTab[0].id);
    }
  }, [envFilter, selectedVenueId, venuesInTab]);

  const selectedVenue = VENUES_CATALOG[selectedVenueId] ?? venuesInTab[0];
  const maxByLiving = getMaxSessionBudgetCents(state.economy);
  const maxAllowed = selectedVenue
    ? Math.min(selectedVenue.maxBudgetCents, maxByLiving)
    : 0;

  useEffect(() => {
    if (!selectedVenue || selectedVenue.accountingType === 'practice') return;
    setBudgetCents((prev) => {
      if (maxAllowed < selectedVenue.minBudgetCents) return selectedVenue.minBudgetCents;
      return Math.max(selectedVenue.minBudgetCents, Math.min(maxAllowed, prev));
    });
  }, [selectedVenue?.id, maxAllowed]);

  // If watching an active session or replay, show the Phaser Broadcast View
  const viewingPending =
    state.pendingCompetition &&
    (!activeReplayResult || activeReplayResult.seed === state.pendingCompetition.seed);

  const displayedResult = viewingPending
    ? state.pendingCompetition!.result
    : activeReplayResult;

  if (displayedResult) {
    return (
      <CompetitionBroadcastView
        result={displayedResult}
        isStillSettling={Boolean(viewingPending && !state.pendingCompetition?.settled)}
        remainingRealMs={
          viewingPending
            ? Math.max(0, state.pendingCompetition!.expectedEndAtMs - nowMs)
            : 0
        }
        onClose={closeReplay}
        onBackHome={() => {
          closeReplay();
          setActiveTab('home');
        }}
      />
    );
  }

  const budgetCheck =
    selectedVenue && selectedVenue.accountingType === 'cash'
      ? canStartCashSessionBudget(
          state.economy,
          budgetCents,
          selectedVenue.minBudgetCents,
          selectedVenue.maxBudgetCents,
        )
      : { allowed: true, maxAllowedCents: 0, leftAtHomeCents: state.economy.cashCents };

  const repLocked =
    selectedVenue && state.reputation < selectedVenue.requiredReputation;
  const activityBlocksCash =
    selectedVenue?.accountingType === 'cash' && Boolean(state.activeActivity);
  const energyBlocksCash =
    selectedVenue?.accountingType === 'cash' && state.needs.energy < 10;

  const canEnter =
    Boolean(selectedVenue) &&
    !repLocked &&
    !activityBlocksCash &&
    !energyBlocksCash &&
    budgetCheck.allowed;

  return (
    <div className="flex flex-col gap-3.5 pb-20">
      <header className="flex flex-col gap-0.5">
        <h1 className="text-lg font-bold text-[#F5EFE6]">Smalltown Poker Career</h1>
        <p className="text-xs text-[#B5ABA0]">
          Online and Live tracks progress side by side. Neither is locked behind the other.
        </p>
      </header>

      {/* Parallel Career Environment Switcher */}
      <div
        role="tablist"
        aria-label="Career venue category"
        className="grid grid-cols-3 gap-1.5 bg-[#1A1824] p-1 rounded-xl border border-[#FFE8C8]/10"
      >
        {(
          [
            ['online', 'Online', Laptop],
            ['live', 'Live Club', MapPin],
            ['practice', 'Practice', ShieldCheck],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = envFilter === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setEnvFilter(id)}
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

      {/* Environment Context Explanation */}
      <div className="px-3.5 py-2.5 rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 text-xs text-[#B5ABA0] leading-relaxed flex items-center gap-3">
        {envFilter === 'live' && (
          <img
            src="/assets/sprites/vignette_live_club.png"
            alt="Smalltown live poker room"
            width={72}
            height={54}
            className="w-[72px] h-[54px] rounded-lg object-cover border border-[#E8A449]/35 shrink-0 pixelated"
          />
        )}
        <div className="min-w-0">
          {envFilter === 'online' && (
            <>
              <strong className="text-[#F5EFE6]">{t('career.online.title')}:</strong>{' '}
              {t('career.online.desc')}
            </>
          )}
          {envFilter === 'live' && (
            <>
              <strong className="text-[#F5EFE6]">{t('career.live.title')}:</strong>{' '}
              {t('career.live.desc')}
            </>
          )}
          {envFilter === 'practice' && (
            <>
              <strong className="text-[#F5EFE6]">{t('career.practice.title')}:</strong>{' '}
              {t('career.practice.desc')}
            </>
          )}
        </div>
      </div>

      {/* Venue Cards */}
      <section aria-label="Available tables" className="flex flex-col gap-2">
        {venuesInTab.map((v) => {
          const isSelected = selectedVenue?.id === v.id;
          const lockedByRep = state.reputation < v.requiredReputation;
          const seatNpcs = v.npcIds.map((id) => NPC_CATALOG[id]).filter(Boolean);

          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedVenueId(v.id)}
              className={`w-full text-left rounded-xl px-3.5 py-3 border transition-colors ${
                isSelected
                  ? 'bg-[#242131] border-[#E8A449]'
                  : 'bg-[#1A1824] border-[#FFE8C8]/10 hover:border-[#FFE8C8]/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#F5EFE6]">{v.name}</span>
                <span className="font-mono-nums text-xs text-[#E8A449] whitespace-nowrap">
                  {v.format === 'hu' ? 'HU (2p)' : '6-Max (6p)'} · {v.handsCount} hands
                </span>
              </div>
              <p className="text-xs text-[#B5ABA0] mt-1 leading-snug">{v.description}</p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-2 text-xs text-[#9A9086]">
                <span className="font-mono-nums">
                  {v.accountingType === 'practice'
                    ? 'Free Entry'
                    : `Budget ${formatCashCents(v.minBudgetCents)}–${formatCashCents(v.maxBudgetCents)}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{v.sessionDurationSec}s session</span>
                {lockedByRep && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#E37A74]">
                      Needs {v.requiredReputation} Rep (You: {state.reputation})
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 mt-2.5">
                {seatNpcs.slice(0, 3).map((npc) => (
                  <span key={npc.id} className="inline-flex items-center gap-1.5 text-xs text-[#C7BEB4]">
                    <NpcPortrait npc={npc} size="sm" />
                    <span>{npc.name.split(' ')[0]}</span>
                    <SchoolBadge school={npc.school} compact />
                  </span>
                ))}
                {seatNpcs.length > 3 && (
                  <span className="text-xs text-[#9A9086]">+{seatNpcs.length - 3} regulars</span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* Unified Cash Session Budget Panel (or Free Practice Launch) */}
      {selectedVenue && (
        <section
          aria-label="Session budget and entry"
          className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/12 px-4 py-3.5 flex flex-col gap-3"
        >
          {selectedVenue.accountingType === 'cash' ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#F5EFE6]">Take Cash to Table</span>
                <span className="text-xs text-[#9A9086]">No auto-rebuy · 0% rake</span>
              </div>

              {budgetCheck.allowed ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="session-budget-range" className="text-[#B5ABA0]">
                        Session Budget
                      </label>
                      <span className="font-mono-nums text-base font-bold text-[#E8A449]">
                        {formatCashCents(budgetCents)} (
                        {Math.floor(budgetCents / selectedVenue.chipValueCents)} chips)
                      </span>
                    </div>
                    <input
                      id="session-budget-range"
                      type="range"
                      min={selectedVenue.minBudgetCents}
                      max={Math.max(selectedVenue.minBudgetCents, maxAllowed)}
                      step={500}
                      value={budgetCents}
                      onChange={(e) => setBudgetCents(Number(e.target.value))}
                      className="w-full accent-[#E8A449] h-8"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs border-t border-[#FFE8C8]/10 pt-2.5">
                    <div>
                      <div className="text-[#9A9086]">Cash Left Home</div>
                      <div className="font-mono-nums text-[#F5EFE6] font-semibold mt-0.5">
                        {formatCashCents(state.economy.cashCents - budgetCents)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#9A9086]">Max Loss</div>
                      <div className="font-mono-nums text-[#E37A74] font-semibold mt-0.5">
                        {formatCashCents(budgetCents)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#9A9086]">Rent & Food Safe</div>
                      <div className="font-mono-nums text-[#62BF94] font-semibold mt-0.5">
                        {formatCashCents(state.economy.protectedLivingCents)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-lg bg-[#271F24] border border-[#D95F59]/30 px-3.5 py-3 flex flex-col gap-2">
                  <p className="text-sm font-medium text-[#F5EFE6]">
                    "{budgetCheck.reason ?? t('economy.protected_reason')}"
                  </p>
                  <p className="text-xs text-[#B5ABA0]">
                    {formatCashCents(state.economy.protectedLivingCents)} is automatically protected
                    for upcoming living expenses. Earn wages on a shift or sharpen your build in
                    Free Practice.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('home')}
                      className="min-h-[40px] px-3 rounded-lg bg-[#2A2736] text-xs font-semibold text-[#F5EFE6]"
                    >
                      Go Work a Shift
                    </button>
                    <button
                      type="button"
                      onClick={() => setEnvFilter('practice')}
                      className="min-h-[40px] px-3 rounded-lg border border-[#FFE8C8]/15 text-xs font-semibold text-[#E8A449]"
                    >
                      Free Practice
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-[#B5ABA0] leading-relaxed">
              <div className="text-sm font-semibold text-[#F5EFE6] mb-1">
                Free Sparring Session
              </div>
              Uses the exact same deterministic NLHE engine and your current build. Zero Cash
              committed, zero Cash won, and zero repeatable XP — safe to run even while resting or
              working.
            </div>
          )}

          {activityBlocksCash && (
            <p className="text-xs text-[#E37A74]">
              Finish or stop your current activity in Home before entering a Cash table.
            </p>
          )}
          {energyBlocksCash && (
            <p className="text-xs text-[#E37A74]">
              Energy is too low (&lt;10). Rest on your bed first.
            </p>
          )}

          <button
            type="button"
            disabled={!canEnter}
            onClick={() =>
              cmdStartCompetition(
                selectedVenue.id,
                selectedVenue.accountingType === 'practice' ? 0 : budgetCents,
              )
            }
            className={`w-full min-h-[48px] rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
              canEnter
                ? 'bg-[#E8A449] text-[#14131A] hover:bg-[#F0B35E]'
                : 'bg-[#2A2736] text-[#78706A] cursor-not-allowed'
            }`}
          >
            <Spade className="w-4 h-4" aria-hidden="true" />
            <span>
              {selectedVenue.accountingType === 'practice'
                ? `Start ${selectedVenue.format === 'hu' ? 'HU' : '6-Max'} Practice`
                : `Sit at Table (${formatCashCents(budgetCents)})`}
            </span>
          </button>
        </section>
      )}

      {/* Future Tournament Roadmap (explicitly labeled not available yet) */}
      <section className="rounded-xl bg-[#1A1822] border border-[#FFE8C8]/10 px-4 py-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-[#B5ABA0]">
            Smalltown MTT & SNG Tournaments
          </div>
          <p className="text-xs text-[#8C8278]">
            Separate tournament accounting unlocks in Chapter 2 (Not available yet).
          </p>
        </div>
        <span className="text-[11px] font-mono-nums text-[#78706A] whitespace-nowrap">
          Coming Soon
        </span>
      </section>

      {/* Match History */}
      {state.matchHistory.length > 0 && (
        <section aria-label="Recent matches" className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F5EFE6]">
            <History className="w-4 h-4 text-[#E8A449]" aria-hidden="true" />
            <span>Recent Matches</span>
          </div>
          {state.matchHistory.slice(0, 6).map((m) => {
            const vName = VENUES_CATALOG[m.venueId]?.name ?? m.venueId;
            const netCents = m.netChips * m.chipValueCents;
            return (
              <div
                key={m.seed}
                className="rounded-xl bg-[#1E1C26] border border-[#FFE8C8]/10 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F5EFE6] truncate">{vName}</div>
                  <div className="text-xs text-[#9A9086] font-mono-nums">
                    {m.handsPlayed} hands ·{' '}
                    {m.accountingType === 'practice'
                      ? `${m.netChips >= 0 ? '+' : ''}${m.netChips} chips (Practice)`
                      : `${netCents >= 0 ? '+' : ''}${formatCashCents(netCents)}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openReplay(m)}
                  className="min-h-[40px] px-3 rounded-lg border border-[#FFE8C8]/15 text-xs font-medium text-[#E8A449] hover:bg-[#2A2736] whitespace-nowrap"
                >
                  Replay
                </button>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
