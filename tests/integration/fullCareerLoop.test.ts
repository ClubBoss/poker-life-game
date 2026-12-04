import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../src/adapters/clock/clock';
import { InMemoryStorageAdapter } from '../../src/adapters/storage/saveStorage';
import {
  allocateAttributePoint,
  createInitialGameState,
  orderEquipment,
  processClockTick,
  startActivity,
  startCompetitionSession,
  toggleTechniqueInLoadout,
} from '../../src/core/engine';

describe('Full Career Vertical Slice Integration Loop', () => {
  it('completes start -> work -> study -> buy/deliver -> build -> cash session -> reload cleanly', async () => {
    const clock = new FakeClock(1_700_000_000_000);
    const storage = new InMemoryStorageAdapter();

    let state = {
      ...createInitialGameState('barista', clock.now(), 'Jordan'),
      careerStarted: true,
    };

    // 1. Work a Courier shift
    state = startActivity(state, 'work_courier', clock.now()).state;
    clock.advance(20_000);
    state = processClockTick(state, clock.now());
    expect(state.story.completedWorkShifts).toBe(1);
    expect(state.story.claimedGoalIds).toContain('goal_first_work');

    // 2. Study hand ranges
    state = startActivity(state, 'study_fundamentals', clock.now()).state;
    clock.advance(18_000);
    state = processClockTick(state, clock.now());
    expect(state.story.completedStudySessions).toBe(1);
    expect(state.story.claimedGoalIds).toContain('goal_first_study');

    // 3. Allocate attribute point & edit tactical build
    const attrRes = allocateAttributePoint(state, 'intelligence');
    expect(attrRes.error).toBeUndefined();
    state = attrRes.state;
    const buildRes = toggleTechniqueInLoadout(state, 'calculated_bluff');
    expect(buildRes.changed).toBe(true);
    state = { ...state, build: buildRes.loadout };

    // 4. Order room upgrade (Ergonomic Studio Chair) and wait for independent delivery
    const orderRes = orderEquipment(state, 'chair_ergo', clock.now());
    expect(orderRes.error).toBeUndefined();
    state = orderRes.state;
    clock.advance(15_000);
    state = processClockTick(state, clock.now());
    expect(state.installedEquipment.chair).toBe('chair_ergo');
    expect(state.story.claimedGoalIds).toContain('goal_first_upgrade');

    // 5. Play a 6-max cash session and settle
    const compRes = startCompetitionSession(
      state,
      'online_micro_6max',
      3000,
      clock.now(),
      'integration-6max-seed',
    );
    expect(compRes.error).toBeUndefined();
    state = compRes.state;
    clock.advance(25_000);
    state = processClockTick(state, clock.now());
    expect(state.pendingCompetition).toBeNull();
    expect(state.matchHistory).toHaveLength(1);
    expect(state.story.claimedGoalIds).toContain('goal_first_match');

    // 6. Persist and reload -> state remains identical without double-credits
    await storage.save(state);
    const loaded = await storage.load();
    expect(loaded).not.toBeNull();
    const afterReloadTick = processClockTick(loaded!, clock.now() + 10_000);
    expect(afterReloadTick.economy.cashCents).toBe(state.economy.cashCents);
    expect(afterReloadTick.installedEquipment.chair).toBe('chair_ergo');
    expect(afterReloadTick.matchHistory).toHaveLength(1);
  });
});
