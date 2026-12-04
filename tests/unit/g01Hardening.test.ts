import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../src/adapters/clock/clock';
import {
  InMemoryStorageAdapter,
  isValidGameState,
  selectBestSaveCandidate,
  serializeSaveEnvelope,
} from '../../src/adapters/storage/saveStorage';
import { MAX_OFFLINE_ELAPSED_MS } from '../../src/content/catalogs/gameCatalog';
import { advanceDeliveries, equipOwnedItem } from '../../src/core/delivery/delivery';
import {
  applyLedgerTransaction,
  canAffordOrdinaryPurchase,
  canStartCashSessionBudget,
} from '../../src/core/economy/ledger';
import {
  createInitialGameState,
  enqueueActivity,
  orderEquipment,
  processClockTick,
  startActivity,
} from '../../src/core/engine';
import { SAVE_SCHEMA_VERSION } from '../../src/core/types';

describe('G01-A Hardening Regression Suite (A1-A4)', () => {
  it('A1: consumes real wall-clock timestamp after >8h offline so subsequent ticks NEVER grant another capped chunk', () => {
    const startMs = 1_700_000_000_000;
    const clock = new FakeClock(startMs);
    let state = createInitialGameState('student', clock.now());

    // Start a work shift and queue a study session
    state = startActivity(state, 'work_courier', clock.now()).state;
    state = enqueueActivity(state, 'study_fundamentals', clock.now()).state;

    // Simulate a hypothetical long-running 10-hour activity to prove cap rebasing
    const tenHoursMs = 10 * 60 * 60 * 1000;
    state = {
      ...state,
      activeActivity: {
        ...state.activeActivity!,
        expectedEndAtMs: startMs + tenHoursMs,
        totalUnits: 10,
      },
      activityQueue: [],
    };

    // Player leaves for 24 hours (3x the 8h cap)
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;
    clock.advance(twentyFourHoursMs);
    state = processClockTick(state, clock.now(), { recordOfflineSummaryIfSignificant: true });

    // Real wall-clock must be consumed completely!
    expect(state.lastProcessedAtMs).toBe(startMs + twentyFourHoursMs);
    // Only 8 of 10 units (80% of 10h) should be awarded from the 8h cap
    expect(state.activeActivity).not.toBeNull();
    expect(state.activeActivity!.awardedUnits).toBe(8);
    const cashAfterReturn = state.economy.cashCents;

    // Next foreground tick (+500ms) MUST NOT grant another 8h chunk or insta-complete the activity
    clock.advance(500);
    state = processClockTick(state, clock.now());
    expect(state.activeActivity).not.toBeNull();
    expect(state.activeActivity!.awardedUnits).toBe(8);
    expect(state.economy.cashCents).toBe(cashAfterReturn);
    expect(state.lastProcessedAtMs).toBe(startMs + twentyFourHoursMs + 500);

    // Remaining 2h must still require 2h of real elapsed time to complete
    clock.advance(2 * 60 * 60 * 1000);
    state = processClockTick(state, clock.now());
    expect(state.activeActivity).toBeNull();
    expect(state.story.completedWorkShifts).toBe(1);
  });

  it('A1: processes deliveries and queued activities in strict chronological order (no retroactive equipment bonus)', () => {
    const startMs = 1_700_000_000_000;
    const clock = new FakeClock(startMs);
    // Barista has $190 ($140 discretionary)
    let state = createInitialGameState('barista', clock.now());

    // Start work_courier (16s), queue study_fundamentals (15s -> runs t+16s to t+31s)
    state = startActivity(state, 'work_courier', clock.now()).state;
    state = enqueueActivity(state, 'study_fundamentals', clock.now()).state;

    // Order Walnut Desk (+14% study XP, arrival 18s), wait: push arrival to t+40s via a later order or test at t+18s!
    // At t+0s: work ends at t+16s, study starts at t+16s, desk arrives at t+18s (AFTER study started!)
    const ord = orderEquipment(state, 'desk_walnut', clock.now());
    expect(ord.error).toBeUndefined();
    state = ord.state;

    // Compare against baseline study_fundamentals skill XP WITHOUT walnut desk
    const baseline = createInitialGameState('barista', startMs);
    const baselineStudy = startActivity(baseline, 'study_fundamentals', startMs).state;
    const baselineDone = processClockTick(baselineStudy, startMs + 20_000);
    const expectedNoDeskSkillXp = baselineDone.skills.study_craft.xp;

    // Advance 60 seconds in one offline jump (past work t+16s, desk arrival t+18s, study end t+31s)
    clock.advance(60_000);
    state = processClockTick(state, clock.now());

    // Desk IS installed now
    expect(state.installedEquipment.desk).toBe('desk_walnut');
    // Study completed WITHOUT retroactive desk bonus because study started at t+16s before desk arrived at t+18s!
    expect(state.story.completedStudySessions).toBe(1);
    expect(state.skills.study_craft.xp).toBe(expectedNoDeskSkillXp);

    // Now start a SECOND study session AFTER desk arrived -> MUST receive the +14% desk bonus
    const beforeSecondXp = state.skills.study_craft.xp;
    const beforeSecondLevel = state.skills.study_craft.level;
    state = startActivity(state, 'study_fundamentals', clock.now()).state;
    clock.advance(20_000);
    state = processClockTick(state, clock.now());
    const gainedSecond =
      (state.skills.study_craft.level - beforeSecondLevel) * 60 +
      (state.skills.study_craft.xp - beforeSecondXp);
    expect(gainedSecond).toBeGreaterThan(expectedNoDeskSkillXp);
  });

  it('A1: delivers legitimate long-haul orders whose arrivalAtMs <= nowMs even when absence exceeds MAX_OFFLINE_ELAPSED_MS', () => {
    const startMs = 1_700_000_000_000;
    let state = createInitialGameState('barista', startMs);
    const ord = orderEquipment(state, 'chair_ergo', startMs);
    state = ord.state;

    // Artificially set a delivery arriving at 9 hours (past 8h activity cap), user returns at 10 hours
    state = {
      ...state,
      deliveries: state.deliveries.map((d) => ({
        ...d,
        arrivalAtMs: startMs + MAX_OFFLINE_ELAPSED_MS + 60 * 60 * 1000,
      })),
    };

    const next = processClockTick(state, startMs + MAX_OFFLINE_ELAPSED_MS + 2 * 60 * 60 * 1000);
    expect(next.installedEquipment.chair).toBe('chair_ergo');
    expect(next.ownedItemIds).toContain('chair_ergo');
  });

  it('A2: rejects NaN, Infinity, fractional cents, committed underflow, and protects living reserve on discretionary orders', () => {
    const state = createInitialGameState('student', 1_700_000_000_000); // $140.00, protected $50.00

    // Reject NaN / Infinity / float deltas
    expect(
      applyLedgerTransaction(state.economy, {
        txId: 'tx_nan',
        timestampMs: 1_700_000_000_000,
        kind: 'work_wage',
        deltaCents: Number.NaN,
        referenceId: 'x',
        note: 'bad',
      }).applied,
    ).toBe(false);

    expect(
      applyLedgerTransaction(state.economy, {
        txId: 'tx_inf',
        timestampMs: 1_700_000_000_000,
        kind: 'work_wage',
        deltaCents: Number.POSITIVE_INFINITY,
        referenceId: 'x',
        note: 'bad',
      }).applied,
    ).toBe(false);

    expect(
      applyLedgerTransaction(state.economy, {
        txId: 'tx_float',
        timestampMs: 1_700_000_000_000,
        kind: 'work_wage',
        deltaCents: 12.5,
        referenceId: 'x',
        note: 'bad',
      }).applied,
    ).toBe(false);

    // Reject committed underflow instead of clamping silently
    const underflow = applyLedgerTransaction(state.economy, {
      txId: 'tx_comm_underflow',
      timestampMs: 1_700_000_000_000,
      kind: 'session_settle',
      deltaCents: 0,
      committedDeltaCents: -500,
      referenceId: 'x',
      note: 'underflow',
    });
    expect(underflow.applied).toBe(false);
    expect(underflow.error).toMatch(/underflow/i);

    // Reject invalid session budget values
    expect(canStartCashSessionBudget(state.economy, Number.NaN, 2000, 6000).allowed).toBe(false);
    expect(canStartCashSessionBudget(state.economy, 2500.5, 2000, 6000).allowed).toBe(false);
    expect(canStartCashSessionBudget(state.economy, 2500, 6000, 2000).allowed).toBe(false);

    // Discretionary purchase protects protectedLivingCents ($50.00):
    // With $75 cash and $50 protected, only $25 is discretionary -> $40 chair MUST be blocked
    const tightState = {
      ...state,
      economy: { ...state.economy, cashCents: 7500 },
    };
    expect(canAffordOrdinaryPurchase(tightState.economy, 4000, 'discretionary').allowed).toBe(false);
    const blockedOrder = orderEquipment(tightState, 'chair_ergo', 1_700_000_000_000);
    expect(blockedOrder.error).toMatch(/food and rent/i);
    expect(blockedOrder.state.economy.cashCents).toBe(7500);

    // Essential food ($8 Cafe Ramen) IS still allowed using reserve cash
    expect(canAffordOrdinaryPurchase(tightState.economy, 800, 'essential').allowed).toBe(true);
  });

  it('A3: selects newest save revision across IDB vs localStorage, validates deep schema, and rejects unknown future schema', async () => {
    const s1 = createInitialGameState('student', 1_700_000_000_000);
    const s2 = { ...s1, reputation: 7, lastProcessedAtMs: s1.lastProcessedAtMs + 5000 };

    // Simulate stale IDB (revision 2) vs newer localStorage (revision 3)
    const idbRaw = serializeSaveEnvelope(s1, 2);
    const lsRaw = serializeSaveEnvelope(s2, 3);
    const best = selectBestSaveCandidate([
      { source: 'idb_primary', isBackup: false, raw: idbRaw },
      { source: 'ls_primary', isBackup: false, raw: lsRaw },
    ]);
    expect(best.source).toBe('ls_primary');
    expect(best.revision).toBe(3);
    expect(best.state?.reputation).toBe(7);

    // Deep validation rejects NaN needs or invalid equipment IDs
    const badNeed = { ...s1, needs: { ...s1.needs, energy: Number.NaN } };
    expect(isValidGameState(badNeed)).toBe(false);
    const badSlot = {
      ...s1,
      installedEquipment: { ...s1.installedEquipment, bed: 'chair_ergo' },
    };
    expect(isValidGameState(badSlot)).toBe(false);

    // Unknown future schema version is flagged and not silently accepted
    const futureRaw = JSON.stringify({
      schemaVersion: SAVE_SCHEMA_VERSION + 99,
      saveRevision: 10,
      savedAtMs: Date.now(),
      checksum: 'deadbeef',
      state: { ...s1, schemaVersion: SAVE_SCHEMA_VERSION + 99 },
    });
    const mem = new InMemoryStorageAdapter();
    mem.injectRawPrimaryForTest(futureRaw);
    const detailed = await mem.loadDetailed();
    expect(detailed.state).toBeNull();
    expect(detailed.futureSchemaDetected).toBe(true);
  });

  it('A4: installs same-slot deliveries chronologically, never downgrades higher tier, and supports manual equip swap', () => {
    const t0 = 1_700_000_000_000;
    let state = createInitialGameState('barista', t0);

    // Suppose two deliveries for chair slot arrive together in reverse array order (newest-first in array)
    // Order A (chair_stool, tier 1, arrives t0 + 10s) and Order B (chair_ergo, tier 2, arrives t0 + 5s)
    // Even if Order A arrives AFTER Order B, tier 1 must NOT downgrade tier 2!
    state = {
      ...state,
      deliveries: [
        {
          orderId: 'del_late_lower',
          itemId: 'chair_stool',
          slot: 'chair',
          priceCents: 0,
          orderedAtMs: t0 + 1000,
          dispatchAtMs: t0 + 2000,
          arrivalAtMs: t0 + 10_000,
          status: 'in_transit',
          txId: 'tx_a',
          refunded: false,
        },
        {
          orderId: 'del_early_higher',
          itemId: 'chair_ergo',
          slot: 'chair',
          priceCents: 4000,
          orderedAtMs: t0,
          dispatchAtMs: t0 + 1000,
          arrivalAtMs: t0 + 5_000,
          status: 'in_transit',
          txId: 'tx_b',
          refunded: false,
        },
      ],
    };

    const res = advanceDeliveries(state, t0 + 20_000);
    expect(res.state.installedEquipment.chair).toBe('chair_ergo');
    expect(res.state.ownedItemIds).toContain('chair_ergo');

    // Manual equip swap allows intentional switch back to owned starter item and back to upgrade
    const swapToStarter = equipOwnedItem(res.state, 'chair_stool');
    expect(swapToStarter.error).toBeUndefined();
    expect(swapToStarter.state.installedEquipment.chair).toBe('chair_stool');

    const swapToErgo = equipOwnedItem(swapToStarter.state, 'chair_ergo');
    expect(swapToErgo.error).toBeUndefined();
    expect(swapToErgo.state.installedEquipment.chair).toBe('chair_ergo');

    // Unowned item equip is rejected
    const badSwap = equipOwnedItem(swapToErgo.state, 'bed_plush');
    expect(badSwap.error).toBeDefined();
  });
});
