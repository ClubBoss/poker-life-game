import { History, Laptop, MapPin, ShieldCheck, Spade } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import { NPC_CATALOG, VENUES_CATALOG } from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import { isFeatureUnlocked } from '../../core/discovery/discovery';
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
  const careerSubTab = useGameStore((s) => s.careerSubTab);
  const careerFocusVenueId = useGameStore((s) => s.careerFocusVenueId);
  const setCareerSubTab = useGameStore((s) => s.setCareerSubTab);
  const activeReplayResult = useGameStore((s) => s.activeReplayResult);
  const cmdStartCompetition = useGameStore((s) => s.cmdStartCompetition);
  const openReplay = useGameStore((s) => s.openReplay);
  const closeReplay = useGameStore((s) => s.closeReplay);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const cashUnlocked = isFeatureUnlocked(state, 'poker_cash');
  const effectiveTab = cashUnlocked ? careerSubTab : 'practice';

  const allTabVenues = Object.values(VENUES_CATALOG).filter((v) =>
    effectiveTab === 'practice'
      ? v.accountingType === 'practice'
      : v.accountingType === 'cash' && v.environment === effectiveTab,
  );
  const unlockedVenues = allTabVenues.filter((v) => state.reputation >= v.requiredReputation);
  const nextLockedVenue = allTabVenues.find((v) => state.reputation < v.requiredReputation) ?? null;

  const [selectedVenueId, setSelectedVenueId] = useState<string>(
    careerFocusVenueId ?? unlockedVenues[0]?.id ?? 'practice_hu',
  );
  const [budgetCents, setBudgetCents] = useState<number>(2500);

  useEffect(() => {
    if (careerFocusVenueId && unlockedVenues.some((v) => v.id === careerFocusVenueId)) {
      setSelectedVenueId(careerFocusVenueId);
      return;
    }
    if (!unlockedVenues.some((v) => v.id === selectedVenueId) && unlockedVenues[0]) {
      setSelectedVenueId(unlockedVenues[0].id);
    }
  }, [effectiveTab, careerFocusVenueId, selectedVenueId, unlockedVenues]);

  const selectedVenue = VENUES_CATALOG[selectedVenueId] ?? unlockedVenues[0];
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

  // Active session or replay takes full focus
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

  const activityBlocksCash =
    selectedVenue?.accountingType === 'cash' && Boolean(state.activeActivity);
  const energyBlocksCash =
    selectedVenue?.accountingType === 'cash' && state.needs.energy < 10;

  const canEnter =
    Boolean(selectedVenue) &&
    !activityBlocksCash &&
    !energyBlocksCash &&
    budgetCheck.allowed;

  return (
    <div className="flex flex-col gap-3 pb-20">
      <header className="flex flex-col gap-0.5">
        <h1 className="text-lg font-bold text-[#F5EFE6]">
          {cashUnlocked ? 'Smalltown Poker Tables' : 'Free Practice Table'}
        </h1>
        <p className="text-xs text-[#B5ABA0]">
          {cashUnlocked
            ? 'Online and Live rooms run side by side. Choose your format and budget.'
            : 'Automated hands on an honest deck — zero Cash at risk, outcomes never guaranteed.'}
        </p>
      </header>

      {/* Progressive Track Switcher (only shown once Cash tables unlock after first Practice) */}
      {cashUnlocked && (
        <div
          role="tablist"
          aria-label="Poker table track"
          className="grid grid-cols-3 gap-1 bg-[#1A1824] p-1 rounded-xl border border-[#FFE8C8]/10"
        >
          {(
            [
              ['practice', 'Practice', ShieldCheck],
              ['online', 'Online', Laptop],
              ['live', 'Live Club', MapPin],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = effectiveTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCareerSubTab(id)}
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
      )}

      {/* Live Club Atmospheric Banner (only on Live tab) */}
      {effectiveTab === 'live' && (
        <div className="px-3 py-2.5 rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 text-xs text-[#B5ABA0] flex items-center gap-3">
          <img
            src="/assets/sprites/vignette_live_club.png"
            alt="Smalltown live poker room"
            width={68}
            height={50}
            className="w-[68px] h-[50px] rounded-lg object-cover border border-[#E8A449]/30 shrink-0 pixelated"
          />
          <p className="leading-snug">{t('career.live.desc')}</p>
        </div>
      )}

      {/* Available Tables (unlocked only — no wall of locked venues) */}
      <section aria-label="Available tables" className="flex flex-col gap-2">
        {unlockedVenues.map((v) => {
          const isSelected = selectedVenue?.id === v.id;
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
                  {v.format === 'hu' ? 'HU' : '6-Max'} · {v.handsCount} hands
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1 text-xs text-[#9A9086] font-mono-nums">
                <span>
                  {v.accountingType === 'practice'
                    ? 'Free · $0 risk'
                    : `${formatCashCents(v.minBudgetCents)}–${formatCashCents(v.maxBudgetCents)}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{v.sessionDurationSec}s</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                {seatNpcs.slice(0, 3).map((npc) => (
                  <span key={npc.id} className="inline-flex items-center gap-1.5 text-xs text-[#C7BEB4]">
                    <NpcPortrait npc={npc} size="sm" />
                    <span>{npc.name.split(' ')[0]}</span>
                    <SchoolBadge school={npc.school} compact />
                  </span>
                ))}
                {seatNpcs.length > 3 && (
                  <span className="text-xs text-[#9A9086]">+{seatNpcs.length - 3} more</span>
                )}
              </div>
            </button>
          );
        })}

        {nextLockedVenue && (
          <p className="text-[11px] text-[#9A9086] px-1">
            Next unlock: <span className="text-[#D4C9BC]">{nextLockedVenue.name}</span> — requires{' '}
            {nextLockedVenue.requiredReputation} Reputation (You: {state.reputation}).
          </p>
        )}
      </section>

      {/* Budget Confirmation & Launch Panel */}
      {selectedVenue && (
        <section
          aria-label="Session budget and entry"
          className="rounded-2xl bg-[#1A1824] border border-[#FFE8C8]/12 p-3.5 flex flex-col gap-3"
        >
          {selectedVenue.accountingType === 'cash' ? (
            budgetCheck.allowed ? (
              <>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="session-budget-range" className="font-semibold text-[#F5EFE6]">
                    Table Budget (0% rake)
                  </label>
                  <span className="font-mono-nums text-sm font-bold text-[#E8A449]">
                    {formatCashCents(budgetCents)} (
                    {Math.floor(budgetCents / selectedVenue.chipValueCents)} ch)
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
                <div className="grid grid-cols-3 gap-2 text-xs border-t border-[#FFE8C8]/8 pt-2 font-mono-nums">
                  <div>
                    <div className="text-[11px] text-[#9A9086]">Left Home</div>
                    <div className="text-[#F5EFE6] font-semibold mt-0.5">
                      {formatCashCents(state.economy.cashCents - budgetCents)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#9A9086]">Max Loss</div>
                    <div className="text-[#E37A74] font-semibold mt-0.5">
                      {formatCashCents(budgetCents)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#9A9086]">Protected</div>
                    <div className="text-[#62BF94] font-semibold mt-0.5">
                      {formatCashCents(state.economy.protectedLivingCents)}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-medium text-[#F5EFE6]">
                  {budgetCheck.reason ?? t('economy.protected_reason')}
                </p>
                <p className="text-xs text-[#B5ABA0]">
                  {formatCashCents(state.economy.protectedLivingCents)} stays protected for rent and
                  food. Work a steady shift or play Free Practice.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#272336] text-xs font-semibold text-[#F5EFE6]"
                  >
                    Work a Shift
                  </button>
                  <button
                    type="button"
                    onClick={() => setCareerSubTab('practice')}
                    className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#E8A449]"
                  >
                    Free Practice
                  </button>
                </div>
              </div>
            )
          ) : (
            <p className="text-xs text-[#B5ABA0] leading-snug">
              Automated hands using your current attributes and habits. Zero Cash committed, zero
              Cash won, and zero repeatable XP — safe even while busy.
            </p>
          )}

          {activityBlocksCash && (
            <p className="text-xs text-[#E37A74]">
              Finish or stop your current Home activity before sitting at a Cash table.
            </p>
          )}
          {energyBlocksCash && (
            <p className="text-xs text-[#E37A74]">
              Energy is too low (&lt;10). Rest in your room first.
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
            className={`w-full min-h-[48px] rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
              canEnter
                ? 'bg-[#E8A449] text-[#14131A] hover:bg-[#F2B560]'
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

      {!cashUnlocked && (
        <p className="text-[11px] text-[#9A9086] px-1">
          Next unlock: <span className="text-[#D4C9BC]">Online & Live Cash Tables</span> — finish 1
          Free Practice session.
        </p>
      )}

      {/* Match History */}
      {state.matchHistory.length > 0 && (
        <section aria-label="Recent matches" className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B5ABA0]">
            <History className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
            <span>Recent Sessions</span>
          </div>
          {state.matchHistory.slice(0, 5).map((m) => {
            const vName = VENUES_CATALOG[m.venueId]?.name ?? m.venueId;
            const netCents = m.netChips * m.chipValueCents;
            return (
              <div
                key={m.seed}
                className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F5EFE6] truncate">{vName}</div>
                  <div className="text-[11px] text-[#9A9086] font-mono-nums">
                    {m.handsPlayed} hands ·{' '}
                    {m.accountingType === 'practice'
                      ? `${m.netChips >= 0 ? '+' : ''}${m.netChips} ch (Practice)`
                      : `${netCents >= 0 ? '+' : ''}${formatCashCents(netCents)}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openReplay(m)}
                  className="min-h-[44px] px-3 rounded-xl border border-[#FFE8C8]/14 text-xs font-semibold text-[#E8A449] hover:bg-[#262235] whitespace-nowrap"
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
