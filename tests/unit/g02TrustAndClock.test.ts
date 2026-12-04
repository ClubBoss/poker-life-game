import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../src/adapters/clock/clock';
import {
  createSharedInMemoryBacking,
  FutureSchemaError,
  InMemoryStorageAdapter,
  SaveConflictError,
  selectBestSaveCandidate,
  serializeSaveEnvelope,
  type SaveStorageAdapter,
} from '../../src/adapters/storage/saveStorage';
import { useGameStore } from '../../src/application/store/gameStore';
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
import type { GameState } from '../../src/core/types';

const BASE_TIME = 1_780_000_000_000;

describe('G02-A Save Protection, Multi-Tab Lease, Safe-Int Ledger & Clock Equivalence', () => {
  it('blocks loading and overwriting when an older v1 save and a future v2 save coexist across stores', async () => {
    const v1State = createInitialGameState('student', BASE_TIME, 'Alex');
    const v1Raw = serializeSaveEnvelope(v1State, 5);
    const v2Raw = JSON.stringify({
      schemaVersion: 2,
      saveRevision: 9,
      savedAtMs: BASE_TIME + 5000,
      checksum: 'future_checksum',
      state: { ...v1State, schemaVersion: 2 },
    });

    // Mixed IDB (v2) + localStorage (v1) must lock and refuse returning stale v1
    const mixed = selectBestSaveCandidate([
      { source: 'idb_primary', isBackup: false, raw: v2Raw },
      { source: 'ls_primary', isBackup: false, raw: v1Raw },
      { source: 'ls_backup', isBackup: true, raw: v1Raw },
    ]);
    expect(mixed.futureSchemaDetected).toBe(true);
    expect(mixed.state).toBeNull();

    // Mixed primary (v1) + backup (v2) must also lock and block save/clear
    const backing = createSharedInMemoryBacking();
    backing.primary = v1Raw;
    backing.backup = v2Raw;
    const storage = new InMemoryStorageAdapter(backing);

    await expect(storage.save(v1State)).rejects.toBeInstanceOf(FutureSchemaError);
    await expect(storage.clear()).rejects.toBeInstanceOf(FutureSchemaError);

    // Store init must stay futureSchemaLocked and ignore startNewCareer / continueCareer / resetSave
    const clock = new FakeClock(BASE_TIME + 10_000);
    await useGameStore.getState().init(clock, storage);
    expect(useGameStore.getState().futureSchemaLocked).toBe(true);

    useGameStore.getState().startNewCareer('barista', 'Blocked');
    expect(useGameStore.getState().futureSchemaLocked).toBe(true);
    expect(useGameStore.getState().state.careerStarted).toBe(false);

    useGameStore.getState().continueCareer();
    expect(useGameStore.getState().state.careerStarted).toBe(false);

    await useGameStore.getState().resetSave();
    expect(useGameStore.getState().futureSchemaLocked).toBe(true);
    // Future save remains intact in backing store
    expect(backing.backup).toBe(v2Raw);
  });

  it('preserves hydration storageWarning when initial persistence fails', async () => {
    const validState = createInitialGameState('student', BASE_TIME, 'Alex');
    const failingWriteStorage: SaveStorageAdapter = {
      async load() {
        return validState;
      },
      async loadDetailed() {
        return {
          state: validState,
          revision: 2,
          source: 'memory',
          recoveredFromBackup: false,
          futureSchemaDetected: false,
        };
      },
      async save() {
        throw new Error('QuotaExceededError: disk full');
      },
      async clear() {},
    };

    const clock = new FakeClock(BASE_TIME + 2_000);
    await useGameStore.getState().init(clock, failingWriteStorage);
    expect(useGameStore.getState().storageWarning).toContain('QuotaExceededError');
  });

  it('enforces single-writer tab lease, rejects delayed stale writes, and bumps revision on takeover', async () => {
    const backing = createSharedInMemoryBacking();
    const tabA = new InMemoryStorageAdapter(backing);
    const tabB = new InMemoryStorageAdapter(backing);

    const state0 = createInitialGameState('student', BASE_TIME, 'Alex');
    await tabA.save(state0, { tabId: 'tab_A', expectedRevision: 0 });
    expect(tabA.getKnownRevision()).toBe(1);

    // Tab B loads revision 1, but Tab A owns the active lease
    const loadedB = await tabB.loadDetailed();
    expect(loadedB.revision).toBe(1);
    expect(tabB.acquireLease('tab_B', false)).toBe(false);

    // Tab B attempting to write without takeover must be rejected with SaveConflictError
    const staleB = { ...state0, reputation: 7 };
    await expect(
      tabB.save(staleB, { tabId: 'tab_B', expectedRevision: 1 }),
    ).rejects.toBeInstanceOf(SaveConflictError);

    // Tab A writes revision 2
    const stateA2 = { ...state0, reputation: 12 };
    await tabA.save(stateA2, { tabId: 'tab_A', expectedRevision: 1 });
    expect(tabA.getKnownRevision()).toBe(2);

    // Even after Tab A releases its lease, Tab B still has stale expectedRevision=1 -> rejected!
    tabA.releaseLease('tab_A');
    await expect(
      tabB.save(staleB, { tabId: 'tab_B', expectedRevision: 1 }),
    ).rejects.toBeInstanceOf(SaveConflictError);

    // Explicit takeover succeeds and advances revision strictly above remote (2 -> 3)
    await tabB.save(staleB, { tabId: 'tab_B', expectedRevision: 1, forceTakeover: true });
    expect(tabB.getKnownRevision()).toBe(3);

    // Delayed write from Tab A (which still thinks revision=2) is now rejected!
    await expect(
      tabA.save({ ...stateA2, reputation: 15 }, { tabId: 'tab_A', expectedRevision: 2 }),
    ).rejects.toBeInstanceOf(SaveConflictError);

    const finalLoaded = await tabA.loadDetailed();
    expect(finalLoaded.revision).toBe(3);
    expect(finalLoaded.state?.reputation).toBe(7);
  });

  it('rejects non-safe integers, overflow additions, and corrupted economy fields in ledger helpers', () => {
    const base = createInitialGameState('student', BASE_TIME).economy;

    // Unsafe integer input
    const unsafeDelta = applyLedgerTransaction(base, {
      txId: 'tx_unsafe_1',
      timestampMs: BASE_TIME,
      kind: 'work_wage',
      deltaCents: Number.MAX_SAFE_INTEGER + 10,
      referenceId: 'test',
      note: 'overflow input',
    });
    expect(unsafeDelta.applied).toBe(false);

    // Safe delta causing safe-integer overflow on sum
    const nearMaxEconomy = { ...base, cashCents: Number.MAX_SAFE_INTEGER - 5 };
    const overflowSum = applyLedgerTransaction(nearMaxEconomy, {
      txId: 'tx_overflow_sum',
      timestampMs: BASE_TIME,
      kind: 'work_wage',
      deltaCents: 100,
      referenceId: 'test',
      note: 'sum overflow',
    });
    expect(overflowSum.applied).toBe(false);
    expect(overflowSum.error).toContain('overflow');

    // Invalid protectedLivingCents or committedCents must not be treated as valid 0
    const badProtected = { ...base, protectedLivingCents: -500 };
    expect(canAffordOrdinaryPurchase(badProtected, 100, 'essential').allowed).toBe(false);
    expect(canStartCashSessionBudget(badProtected, 2000, 1500, 3000).allowed).toBe(false);

    const nanCommitted = { ...base, committedCents: Number.NaN };
    expect(canAffordOrdinaryPurchase(nanCommitted, 100, 'discretionary').allowed).toBe(false);
    expect(canStartCashSessionBudget(nanCommitted, 2000, 1500, 3000).allowed).toBe(false);
  });

  it('produces equivalent results for small ticks vs a single large elapsed interval (within 8h policy horizon)', () => {
    // Scenario: start work shift + order upgrade arriving mid-shift + queue a study session + queue a rest
    let init = createInitialGameState('student', BASE_TIME);
    // Add discretionary cash so chair_ergonomic ($55) can be ordered cleanly
    init = {
      ...init,
      economy: applyLedgerTransaction(init.economy, {
        txId: 'tx_seed_test',
        timestampMs: BASE_TIME,
        kind: 'work_wage',
        deltaCents: 10_000,
        referenceId: 'seed',
        note: 'test funding',
      }).economy,
    };

    const ordered = orderEquipment(init, 'chair_ergo', BASE_TIME);
    expect(ordered.error).toBeUndefined();

    const started = startActivity(ordered.state, 'work_courier', BASE_TIME);
    expect(started.error).toBeUndefined();

    const q1 = enqueueActivity(started.state, 'study_fundamentals', BASE_TIME + 500);
    const q2 = enqueueActivity(q1.state, 'rest_power_nap', BASE_TIME + 1_000);
    const initialState: GameState = q2.state;

    // Total elapsed: 90s (covers 12s delivery, 16s work shift, 15s study with installed chair, 12s nap)
    const endMs = BASE_TIME + 90_000;

    // Path 1: single jump
    const singleJump = processClockTick(initialState, endMs);

    // Path 2: incremental 500ms ticks (exactly like the live UI interval)
    let stepped = initialState;
    for (let t = BASE_TIME + 500; t <= endMs; t += 500) {
      stepped = processClockTick(stepped, t);
    }

    expect(stepped.economy.cashCents).toBe(singleJump.economy.cashCents);
    expect(stepped.careerLevel).toBe(singleJump.careerLevel);
    expect(stepped.careerXp).toBe(singleJump.careerXp);
    expect(stepped.reputation).toBe(singleJump.reputation);
    expect(stepped.skills).toEqual(singleJump.skills);
    expect(stepped.ownedItemIds).toEqual(singleJump.ownedItemIds);
    expect(stepped.installedEquipment).toEqual(singleJump.installedEquipment);
    expect(stepped.activeActivity).toBeNull();
    expect(singleJump.activeActivity).toBeNull();
    expect(stepped.activityQueue).toEqual([]);
    expect(singleJump.activityQueue).toEqual([]);
    expect(stepped.needs).toEqual(singleJump.needs);
  });

  it('handles same-timestamp delivery + queued start deterministically and drops blocked queued actions cleanly', () => {
    // 1. Same-timestamp delivery + queued start:
    // desk_walnut arrives in 18s (ordered at BASE_TIME -> arrivalAt = BASE_TIME + 18_000).
    // Start work_courier (16s) at BASE_TIME + 2_000 -> completes at exact BASE_TIME + 18_000!
    let base = createInitialGameState('student', BASE_TIME);
    base = {
      ...base,
      economy: applyLedgerTransaction(base.economy, {
        txId: 'tx_fund_desk',
        timestampMs: BASE_TIME,
        kind: 'work_wage',
        deltaCents: 20_000,
        referenceId: 'seed',
        note: 'fund desk',
      }).economy,
    };

    const ord = orderEquipment(base, 'desk_walnut', BASE_TIME);
    expect(ord.error).toBeUndefined();
    const arrivalAt = ord.order!.arrivalAtMs; // BASE_TIME + 18_000
    const act = startActivity(ord.state, 'work_courier', BASE_TIME + 2_000);
    expect(act.error).toBeUndefined();
    expect(act.state.activeActivity!.expectedEndAtMs).toBe(arrivalAt);
    const queued = enqueueActivity(act.state, 'study_fundamentals', BASE_TIME + 3_000);

    // Tick to exact arrivalAt: delivery resolves BEFORE queued study_fundamentals starts at arrivalAt!
    const atBoundary = processClockTick(queued.state, arrivalAt);
    expect(atBoundary.installedEquipment.desk).toBe('desk_walnut');
    expect(atBoundary.activeActivity?.activityId).toBe('study_fundamentals');
    // Study snapshot must see the newly installed desk_walnut bonus (+14% studyXpBonusPct)!
    expect(atBoundary.activeActivity?.snapshot.studyYieldMultiplier).toBeGreaterThanOrEqual(1.14);

    // 2. Blocked queued action: player has low energy (8) -> work_barista requires minEnergy 15
    const exhausted: GameState = {
      ...base,
      needs: { ...base.needs, energy: 8 },
      activityQueue: [
        { queueId: 'q_blocked', activityId: 'work_barista', addedAtMs: BASE_TIME + 500 },
      ],
    };
    const afterBlocked = processClockTick(exhausted, BASE_TIME + 5_000);
    expect(afterBlocked.activeActivity).toBeNull();
    expect(afterBlocked.activityQueue).toEqual([]);
  });
});
