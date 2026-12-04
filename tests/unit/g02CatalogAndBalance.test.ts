import { describe, expect, it } from 'vitest';
import {
  runCareerSimulation,
  runV1SaveCompatibilityCheck,
  runZeroCashRecoverySimulation,
} from '../../scripts/balance-sim';
import { EQUIPMENT_CATALOG, NPC_CATALOG, VENUES_CATALOG } from '../../src/content/catalogs/gameCatalog';
import { orderEquipment } from '../../src/core/delivery/delivery';
import {
  canStartActivity,
  createInitialGameState,
  enqueueActivity,
  processClockTick,
  startActivity,
  startCompetitionSession,
} from '../../src/core/engine';
import { previewAttributeUpgrade, previewEquipmentInstall } from '../../src/core/progression/effects';

describe('G02-C Catalog Depth, Prerequisites, Equipment & Balance Invariants', () => {
  const T0 = 1_765_100_000_000;

  it('enforces activity skill and career prerequisites cleanly in start and queue', () => {
    let state = createInitialGameState('student', T0, 'Alex');

    // Night Bookkeeping & Aggression Drills require Study Craft Lv 2
    const nightCheck = canStartActivity(state, 'work_night_ledger');
    expect(nightCheck.allowed).toBe(false);
    expect(nightCheck.reason).toContain('Study Craft Lv 2');

    const queueBlocked = enqueueActivity(state, 'work_night_ledger', T0);
    expect(queueBlocked.error).toContain('Study Craft Lv 2');

    const liveCompCheck = canStartActivity(state, 'study_live_etiquette');
    expect(liveCompCheck.allowed).toBe(false);
    expect(liveCompCheck.reason).toContain('Career Lv 2');

    // Complete 2 Review Hand Ranges sessions to hit Study Craft Lv 2
    let now = T0;
    for (let i = 0; i < 2; i++) {
      const s = startActivity(state, 'study_fundamentals', now);
      expect(s.error).toBeUndefined();
      now += 16_000;
      state = processClockTick(s.state, now);
    }

    expect(state.skills.study_craft.level).toBeGreaterThanOrEqual(2);
    expect(state.story.claimedGoalIds).toContain('goal_study_craft_2');
    expect(canStartActivity(state, 'work_night_ledger').allowed).toBe(true);
    expect(canStartActivity(state, 'study_pressure_drills').allowed).toBe(true);
  });

  it('supports Tier 3 decor_trophy_stand purchase, delivery, auto-install, and exact preview effects', () => {
    let state = createInitialGameState('barista', T0, 'Alex');
    // Give comfortable discretionary balance for Tier 3 test ($250 total -> $200 spendable)
    state = {
      ...state,
      economy: { ...state.economy, cashCents: 25000 },
    };

    const item = EQUIPMENT_CATALOG.decor_trophy_stand;
    expect(item?.tier).toBe(3);
    expect(item?.spriteVariant).toBe('decor_t3');

    const preview = previewEquipmentInstall(state, 'decor_trophy_stand');
    expect(preview.length).toBeGreaterThanOrEqual(2);

    const ordered = orderEquipment(state, 'decor_trophy_stand', T0);
    expect(ordered.error).toBeUndefined();

    const arrived = processClockTick(ordered.state, T0 + (item!.deliveryDurationSec + 2) * 1000);
    expect(arrived.ownedItemIds).toContain('decor_trophy_stand');
    expect(arrived.installedEquipment.decor).toBe('decor_trophy_stand');
  });

  it('supports Clara Lin and After-Hours Bookshop HU deterministic seeded match and replay', () => {
    expect(NPC_CATALOG.npc_clara?.observedTendency.length).toBeGreaterThan(10);
    expect(VENUES_CATALOG.live_bookshop_hu?.npcIds).toEqual(['npc_clara']);

    let state = createInitialGameState('barista', T0, 'Alex');
    state = { ...state, reputation: 2 };

    const s1 = startCompetitionSession(state, 'live_bookshop_hu', 3000, T0, 'clara-fixed-seed');
    const s2 = startCompetitionSession(state, 'live_bookshop_hu', 3000, T0, 'clara-fixed-seed');
    expect(s1.error).toBeUndefined();
    expect(s2.error).toBeUndefined();
    expect(s1.state.pendingCompetition?.result.endingHeroChips).toBe(
      s2.state.pendingCompetition?.result.endingHeroChips,
    );
    expect(s1.state.pendingCompetition?.result.events).toEqual(
      s2.state.pendingCompetition?.result.events,
    );
  });

  it('includes explicit source and scope labels on all 5 attribute upgrade previews', () => {
    const state = createInitialGameState('student', T0, 'Alex');
    for (const attr of ['intelligence', 'perception', 'composure', 'stamina', 'charisma'] as const) {
      const lines = previewAttributeUpgrade(state, attr);
      expect(lines.length).toBeGreaterThanOrEqual(1);
      for (const line of lines) {
        expect(line.sourceLabel).toBeTruthy();
        expect(line.scope).toBeTruthy();
      }
    }
  });

  it('passes deterministic 25-minute balance simulations across two paths without softlock or reserve breach', () => {
    const student = runCareerSimulation('student_study_first', 'student', 'study_focus', 1500);
    const barista = runCareerSimulation('barista_work_live', 'barista', 'work_live_focus', 1500);

    for (const m of [student, barista]) {
      expect(m.softlocked).toBe(false);
      expect(m.protectedReserveBreached).toBe(false);
      expect(m.firstUpgradeSec).not.toBeNull();
      expect(m.firstUpgradeSec!).toBeLessThan(600); // First upgrade within 10 simulated mins
      expect(m.firstMatchSec).not.toBeNull();
      expect(m.firstMatchSec!).toBeLessThan(600); // First match within 10 simulated mins
      expect(m.upgradedItemsOwned.length).toBeGreaterThanOrEqual(2);
      expect(m.sessionsCompleted).toBeGreaterThanOrEqual(2);
      expect(m.endingCashCents).toBeGreaterThanOrEqual(5000);
    }
  });

  it('guarantees zero-cash recovery from $0 cash, 6 energy, 75 tilt and G01 v1 save compatibility', () => {
    const zeroCash = runZeroCashRecoverySimulation();
    expect(zeroCash.recovered).toBe(true);
    expect(zeroCash.endingCashCents).toBeGreaterThanOrEqual(6000);

    const v1 = runV1SaveCompatibilityCheck();
    expect(v1.ok).toBe(true);
    expect(v1.schemaVersion).toBe(1);
  });
});
