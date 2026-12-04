import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../src/adapters/clock/clock';
import { InMemoryStorageAdapter } from '../../src/adapters/storage/saveStorage';
import { validateCatalogIntegrity } from '../../src/content/validation/validateCatalog';
import { toggleTechniqueInLoadout } from '../../src/core/builds/builds';
import {
  allocateAttributePoint,
  cancelActiveActivity,
  cancelDeliveryOrder,
  canStartActivity,
  createInitialGameState,
  enqueueActivity,
  orderEquipment,
  processClockTick,
  startActivity,
  startCompetitionSession,
} from '../../src/core/engine';
import {
  applyLedgerTransaction,
  canStartCashSessionBudget,
  getMaxSessionBudgetCents,
} from '../../src/core/economy/ledger';
import {
  computeActivityYieldPreview,
  createActivitySnapshot,
  previewAttributeUpgrade,
  previewEquipmentInstall,
} from '../../src/core/progression/effects';

describe('Core Invariants: Catalog, Time, Economy, Deliveries, Builds & Persistence', () => {
  it('validates all catalog references cleanly', () => {
    expect(validateCatalogIntegrity()).toEqual([]);
  });

  it('prevents negative elapsed time on clock rollback and never doubles rewards on reload', async () => {
    const clock = new FakeClock(1_700_000_000_000);
    const storage = new InMemoryStorageAdapter();
    let state = createInitialGameState('student', clock.now());
    const startCash = state.economy.cashCents;

    const started = startActivity(state, 'work_courier', clock.now());
    expect(started.error).toBeUndefined();
    state = started.state;

    // Roll clock backwards — must be a safe no-op
    clock.advance(-5_000);
    const rolled = processClockTick(state, clock.now());
    expect(rolled.economy.cashCents).toBe(startCash);
    expect(rolled.lastProcessedAtMs).toBe(state.lastProcessedAtMs);

    // Advance past full duration (16s)
    clock.set(1_700_000_000_000 + 20_000);
    state = processClockTick(state, clock.now());
    expect(state.activeActivity).toBeNull();
    const earnedAfterFirst = state.economy.cashCents - startCash;
    expect(earnedAfterFirst).toBe(2000);

    // Save, reload, and tick again — reward must NOT duplicate
    await storage.save(state);
    const reloaded = await storage.load();
    expect(reloaded).not.toBeNull();
    const reticked = processClockTick(reloaded!, clock.now() + 10_000);
    expect(reticked.economy.cashCents).toBe(state.economy.cashCents);
  });

  it('recovers from corrupted primary save using backup checkpoint', async () => {
    const storage = new InMemoryStorageAdapter();
    const s1 = createInitialGameState('barista', 1_700_000_000_000);
    await storage.save(s1);
    const s2 = { ...s1, reputation: 4 };
    await storage.save(s2);

    storage.corruptPrimaryForTest();
    const recovered = await storage.load();
    expect(recovered).not.toBeNull();
    expect(recovered!.economy.cashCents).toBe(s1.economy.cashCents);
  });

  it('enforces at most one main activity and awards partial completed units on early cancellation', () => {
    const clock = new FakeClock(1_700_000_000_000);
    let state = createInitialGameState('student', clock.now());
    const startCash = state.economy.cashCents;

    state = startActivity(state, 'work_courier', clock.now()).state;
    // Cannot start second simultaneous main activity
    const second = startActivity(state, 'study_fundamentals', clock.now());
    expect(second.error).toBeDefined();

    // Advance halfway (8s of 16s -> 2 of 4 units = $10.00)
    clock.advance(8_000);
    state = cancelActiveActivity(state, clock.now());
    expect(state.activeActivity).toBeNull();
    expect(state.economy.cashCents - startCash).toBe(1000);
  });

  it('delivers equipment asynchronously, never applies effect early, and refunds pre-dispatch cancel once', () => {
    const clock = new FakeClock(1_700_000_000_000);
    let state = createInitialGameState('barista', clock.now()); // $190.00
    const beforeCash = state.economy.cashCents;

    // Order Ergonomic Studio Chair ($40.00, dispatch 4s, arrival 12s)
    const ord = orderEquipment(state, 'chair_ergo', clock.now());
    expect(ord.error).toBeUndefined();
    state = ord.state;
    expect(state.economy.cashCents).toBe(beforeCash - 4000);
    // Effect MUST NOT apply early
    expect(state.installedEquipment.chair).toBe('chair_stool');
    expect(state.ownedItemIds).not.toContain('chair_ergo');

    // Cancel before dispatch (at +2s) -> exact refund once
    clock.advance(2_000);
    const cancelRes = cancelDeliveryOrder(state, ord.order!.orderId, clock.now());
    expect(cancelRes.canceled).toBe(true);
    expect(cancelRes.state.economy.cashCents).toBe(beforeCash);
    // Double cancel is rejected
    const cancelAgain = cancelDeliveryOrder(cancelRes.state, ord.order!.orderId, clock.now());
    expect(cancelAgain.canceled).toBe(false);
    expect(cancelAgain.state.economy.cashCents).toBe(beforeCash);

    // Re-order and let it dispatch & arrive
    const ord2 = orderEquipment(cancelRes.state, 'chair_ergo', clock.now());
    state = ord2.state;
    clock.advance(5_000); // past 4s dispatch
    state = processClockTick(state, clock.now());
    const lateCancel = cancelDeliveryOrder(state, ord2.order!.orderId, clock.now());
    expect(lateCancel.canceled).toBe(false);
    expect(state.installedEquipment.chair).toBe('chair_stool');

    clock.advance(8_000); // past 12s arrival
    state = processClockTick(state, clock.now());
    expect(state.installedEquipment.chair).toBe('chair_ergo');
    expect(state.ownedItemIds).toContain('chair_ergo');
  });

  it('enforces unified Cash, protected living expenses, non-negative balance, and zero-cash recovery', () => {
    const clock = new FakeClock(1_700_000_000_000);
    let state = createInitialGameState('student', clock.now()); // $140.00, protected $50.00
    expect(getMaxSessionBudgetCents(state.economy)).toBe(9000);

    // Spend down to $0.00 cleanly
    const drain = applyLedgerTransaction(state.economy, {
      txId: 'tx_test_drain',
      timestampMs: clock.now(),
      kind: 'consumable_purchase',
      deltaCents: -14000,
      referenceId: 'test',
      note: 'Test drain',
    });
    expect(drain.applied).toBe(true);
    state = { ...state, economy: drain.economy };
    expect(state.economy.cashCents).toBe(0);

    // Negative balance blocked
    const negAttempt = applyLedgerTransaction(state.economy, {
      txId: 'tx_neg',
      timestampMs: clock.now(),
      kind: 'consumable_purchase',
      deltaCents: -100,
      referenceId: 'test',
      note: 'Should fail',
    });
    expect(negAttempt.applied).toBe(false);
    expect(state.economy.cashCents).toBe(0);

    // Cash session blocked with natural explanation
    const sessCheck = canStartCashSessionBudget(state.economy, 2000, 2000, 6000);
    expect(sessCheck.allowed).toBe(false);
    expect(sessCheck.reason).toBe('I still need money for food and rent.');

    // Zero-cash recovery paths remain fully available!
    expect(canStartActivity(state, 'work_courier').allowed).toBe(true);
    expect(canStartActivity(state, 'eat_home_meal').allowed).toBe(true);
    expect(canStartActivity(state, 'rest_power_nap').allowed).toBe(true);
    const freePractice = startCompetitionSession(state, 'practice_hu', 0, clock.now(), 'zero-cash-seed');
    expect(freePractice.error).toBeUndefined();
  });

  it('keeps Stat Clarity previews equal to exact engine execution formulas', () => {
    const state = createInitialGameState('student', 1_700_000_000_000);
    const previewInt = previewAttributeUpgrade(state, 'intelligence');
    const studyLine = previewInt.find((l) => l.label.includes('Review Hand Ranges'))!;

    const upgraded = allocateAttributePoint(state, 'intelligence').state;
    const actualYield = computeActivityYieldPreview(
      'study_fundamentals',
      createActivitySnapshot(upgraded),
    );
    expect(studyLine.nextDisplay).toBe(`${actualYield.skillXp} XP`);

    // Equipment preview matches exact installed snapshot
    const eqPreview = previewEquipmentInstall(state, 'desk_walnut');
    const withDesk = {
      ...state,
      installedEquipment: { ...state.installedEquipment, desk: 'desk_walnut' },
    };
    const actualDeskYield = computeActivityYieldPreview(
      'study_fundamentals',
      createActivitySnapshot(withDesk),
    );
    expect(eqPreview[0].nextDisplay).toBe(`${actualDeskYield.skillXp} XP`);
  });

  it('enforces build capacity/slots and locks build swaps during an active cash competition', () => {
    const clock = new FakeClock(1_700_000_000_000);
    let state = createInitialGameState('barista', clock.now()); // starts with 2 techniques (4/6 cap)

    // Equip 3rd technique (6/6 cap) -> allowed
    const r1 = toggleTechniqueInLoadout(state, 'initiative');
    expect(r1.changed).toBe(true);
    state = { ...state, build: r1.loadout };

    // Equip 4th technique -> blocked by maxSlots/maxCapacity
    const r2 = toggleTechniqueInLoadout(state, 'calculated_bluff');
    expect(r2.changed).toBe(false);

    // Start cash session -> build editing locked while session active
    const started = startCompetitionSession(state, 'online_micro_hu', 2500, clock.now(), 'lock-seed');
    expect(started.error).toBeUndefined();
    const duringMatch = toggleTechniqueInLoadout(started.state, 'initiative');
    expect(duringMatch.changed).toBe(false);
  });

  it('processes bounded offline activity queue and generates offline summary', () => {
    const clock = new FakeClock(1_700_000_000_000);
    let state = createInitialGameState('student', clock.now());
    state = startActivity(state, 'work_courier', clock.now()).state; // 16s
    state = enqueueActivity(state, 'study_fundamentals', clock.now()).state; // 15s

    // Jump 2 minutes offline
    clock.advance(120_000);
    state = processClockTick(state, clock.now(), { recordOfflineSummaryIfSignificant: true });
    expect(state.activeActivity).toBeNull();
    expect(state.activityQueue).toHaveLength(0);
    expect(state.story.completedWorkShifts).toBe(1);
    expect(state.story.completedStudySessions).toBe(1);
    expect(state.offlineSummary).not.toBeNull();
    expect(state.offlineSummary!.completedActions).toHaveLength(2);
  });
});
