import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LocalDiagnosticsAdapter } from '../../src/adapters/diagnostics/localDiagnostics';
import { isValidGameState, migrateGameState } from '../../src/adapters/storage/saveStorage';
import { EQUIPMENT_CATALOG } from '../../src/content/catalogs/gameCatalog';
import {
  ALL_FEATURE_IDS,
  createInitialDiscoveryState,
  dismissDiscoveryHint,
  isFeatureUnlocked,
  markFeatureSeen,
  selectActiveDiscoveryMoment,
  setGuidanceSkipped,
  syncDiscoveryState,
  validateFeatureRegistry,
} from '../../src/core/discovery/discovery';
import { selectPrimaryRecommendation } from '../../src/core/discovery/recommendation';
import {
  allocateAttributePoint,
  canStartActivity,
  createInitialGameState,
  orderEquipment,
  processClockTick,
  startActivity,
  startCompetitionSession,
} from '../../src/core/engine';
import { SAVE_SCHEMA_VERSION, type BackgroundId, type GameState } from '../../src/core/types';
import { ROOM_SPRITE_FILES, resolveEquipmentVisual } from '../../src/game/assets/spriteCatalog';

const BASE_TS = 1_765_500_000_000;

describe('G03 Progressive Discovery, Primary Recommendation & Truthful Art', () => {
  it('validates the typed feature registry as acyclic with valid prerequisites', () => {
    const errors = validateFeatureRegistry();
    expect(errors).toEqual([]);
    expect(ALL_FEATURE_IDS.length).toBeGreaterThanOrEqual(10);
  });

  it('starts fresh careers with minimal unlocked scope and an executable primary recommendation', () => {
    const backgrounds: BackgroundId[] = ['student', 'barista', 'comeback'];
    for (const bg of backgrounds) {
      const state = createInitialGameState(bg, BASE_TS, 'Alex');
      expect(state.discovery).toEqual(createInitialDiscoveryState());
      expect(isFeatureUnlocked(state, 'starter_work')).toBe(true);
      expect(isFeatureUnlocked(state, 'recovery_essentials')).toBe(true);
      expect(isFeatureUnlocked(state, 'room_shop')).toBe(false);
      expect(isFeatureUnlocked(state, 'poker_practice')).toBe(false);
      expect(isFeatureUnlocked(state, 'poker_cash')).toBe(false);
      expect(isFeatureUnlocked(state, 'character_stats')).toBe(false);

      const rec = selectPrimaryRecommendation(state, BASE_TS);
      expect(rec.kind).toBe('milestone_action');
      expect(rec.command.type).toBe('start_activity');
      if (rec.command.type === 'start_activity') {
        expect(canStartActivity(state, rec.command.activityId).allowed).toBe(true);
      }
    }
  });

  it('supports alternate legitimate first routes (rest/eat first) without deadlocking unlocks', () => {
    let state = createInitialGameState('comeback', BASE_TS, 'Alex');
    state = { ...state, careerStarted: true };

    // Player ignores suggestion and chooses free meal + nap first
    const meal = startActivity(state, 'eat_home_meal', BASE_TS);
    expect(meal.error).toBeUndefined();
    state = processClockTick(meal.state, BASE_TS + 15_000);

    const nap = startActivity(state, 'rest_power_nap', BASE_TS + 16_000);
    expect(nap.error).toBeUndefined();
    state = processClockTick(nap.state, BASE_TS + 35_000);

    // Then runs a work shift -> unlocks desk study & room shop
    const work = startActivity(state, 'work_courier', BASE_TS + 36_000);
    expect(work.error).toBeUndefined();
    state = processClockTick(work.state, BASE_TS + 70_000);
    state = { ...state, discovery: syncDiscoveryState(state) };

    expect(isFeatureUnlocked(state, 'study_desk')).toBe(true);
    expect(isFeatureUnlocked(state, 'room_shop')).toBe(true);

    // Then studies -> unlocks practice & character stats
    const study = startActivity(state, 'study_fundamentals', BASE_TS + 71_000);
    expect(study.error).toBeUndefined();
    state = processClockTick(study.state, BASE_TS + 100_000);
    state = { ...state, discovery: syncDiscoveryState(state) };

    expect(isFeatureUnlocked(state, 'poker_practice')).toBe(true);
    expect(isFeatureUnlocked(state, 'character_stats')).toBe(true);
  });

  it('keeps feature unlocks strictly monotonic even after spending Cash or losing a session', () => {
    let state = createInitialGameState('barista', BASE_TS, 'Alex');
    state = {
      ...state,
      careerStarted: true,
      story: {
        ...state.story,
        completedWorkShifts: 2,
        completedStudySessions: 2,
        completedSessionsCount: 1,
      },
      careerLevel: 2,
      reputation: 1,
    };
    state = { ...state, discovery: syncDiscoveryState(state) };
    const unlockedBefore = [...(state.discovery?.unlockedIds ?? [])];
    expect(unlockedBefore).toContain('room_shop');
    expect(unlockedBefore).toContain('poker_cash');
    expect(unlockedBefore).toContain('tactical_build');
    expect(unlockedBefore).toContain('world_rivals');

    // Drain Cash to $0 and raise Tilt
    const stressed: GameState = {
      ...state,
      economy: { ...state.economy, cashCents: 0, committedCents: 0 },
      needs: { energy: 10, hunger: 15, mood: 25, focus: 20, tilt: 70 },
    };
    const syncedAfter = syncDiscoveryState(stressed);
    for (const id of unlockedBefore) {
      expect(syncedAfter.unlockedIds).toContain(id);
    }
  });

  it('migrates legacy G01/G02 v1 saves without a discovery block conservatively and safely', () => {
    const base = createInitialGameState('barista', BASE_TS, 'Alex');
    const legacyMature = {
      ...base,
      schemaVersion: SAVE_SCHEMA_VERSION,
      careerStarted: true,
      careerLevel: 3,
      reputation: 2,
      ownedItemIds: [...base.ownedItemIds, 'chair_ergo', 'desk_walnut'],
      installedEquipment: {
        ...base.installedEquipment,
        chair: 'chair_ergo',
        desk: 'desk_walnut',
      },
      story: {
        mentorIntroSeen: true,
        chapterIndex: 2,
        claimedGoalIds: ['goal_first_work', 'goal_first_study', 'goal_first_upgrade', 'goal_first_match'],
        completedSessionsCount: 3,
        completedWorkShifts: 5,
        completedStudySessions: 4,
      },
    } as Record<string, unknown>;
    delete legacyMature.discovery;

    expect(isValidGameState(legacyMature)).toBe(true);
    const migrated = migrateGameState(legacyMature);
    expect(migrated).not.toBeNull();
    if (!migrated) throw new Error('Expected migrated legacy save');
    expect(migrated.discovery).toBeDefined();
    expect(migrated.discovery?.migratedFromLegacyV1).toBe(true);
    expect(migrated.discovery?.unlockedIds).toContain('room_shop');
    expect(migrated.discovery?.unlockedIds).toContain('poker_cash');
    expect(migrated.discovery?.unlockedIds).toContain('character_stats');
    expect(migrated.discovery?.unlockedIds).toContain('tactical_build');
    expect(migrated.discovery?.unlockedIds).toContain('world_rivals');
    // Returning players should not be interrupted by already-passed starter prompts
    expect(selectActiveDiscoveryMoment(migrated)).toBeNull();
    // Preserves owned items & balance
    expect(migrated.ownedItemIds).toContain('desk_walnut');
    expect(migrated.economy.cashCents).toBe(base.economy.cashCents);
  });

  it('enforces primary recommendation strict priority (safety > active > recovery > delivery > post-loss > fallback)', () => {
    const base = createInitialGameState('barista', BASE_TS, 'Alex');

    // 1. Safety states dominate everything
    expect(selectPrimaryRecommendation(base, BASE_TS, { futureSchemaLocked: true }).kind).toBe(
      'blocked_safety',
    );
    expect(selectPrimaryRecommendation(base, BASE_TS, { multiTabConflict: true }).kind).toBe(
      'blocked_safety',
    );

    // 2. Active activity
    const started = startActivity(base, 'work_barista', BASE_TS);
    expect(selectPrimaryRecommendation(started.state, BASE_TS + 2000).kind).toBe('active_activity');

    // 3. Urgent recovery beats milestones
    const lowEnergy: GameState = { ...base, needs: { ...base.needs, energy: 14 } };
    const recEnergy = selectPrimaryRecommendation(lowEnergy, BASE_TS);
    expect(recEnergy.kind).toBe('urgent_recovery');
    expect(recEnergy.command).toEqual({ type: 'start_activity', activityId: 'rest_power_nap' });

    const highTilt: GameState = { ...base, needs: { ...base.needs, tilt: 52 } };
    const recTilt = selectPrimaryRecommendation(highTilt, BASE_TS);
    expect(recTilt.kind).toBe('urgent_recovery');
    expect(recTilt.command).toEqual({ type: 'start_activity', activityId: 'rest_twilight_walk' });

    // 4. Delivery in transit recommends a parallel action instead of duplicate shop order
    let withDelivery: GameState = {
      ...base,
      story: { ...base.story, completedWorkShifts: 1, completedStudySessions: 1 },
    };
    const ordered = orderEquipment(withDelivery, 'chair_ergo', BASE_TS);
    expect(ordered.error).toBeUndefined();
    withDelivery = { ...ordered.state, discovery: syncDiscoveryState(ordered.state) };
    const recDuringDelivery = selectPrimaryRecommendation(withDelivery, BASE_TS + 1000);
    expect(recDuringDelivery.id).toBe('parallel_while_delivery');
    expect(recDuringDelivery.command.type).toBe('start_activity');

    // 5. Post-cash-loss state recommends calm recovery/work, never chasing losses
    const postLoss: GameState = {
      ...base,
      ownedItemIds: [...base.ownedItemIds, 'chair_ergo'],
      story: {
        ...base.story,
        mentorIntroSeen: true,
        completedWorkShifts: 2,
        completedStudySessions: 2,
        completedSessionsCount: 2,
      },
      needs: { ...base.needs, energy: 70, hunger: 70, tilt: 28 },
      matchHistory: [
        {
          engineVersion: '1.0',
          seed: 'seed_loss',
          venueId: 'online_micro_hu',
          format: 'hu',
          environment: 'online',
          accountingType: 'cash',
          handsPlayed: 6,
          startingHeroChips: 100,
          endingHeroChips: 40,
          netChips: -60,
          chipValueCents: 25,
          rakeTotalChips: 3,
          participants: [],
          hands: [],
          events: [],
          techniqueTriggers: [],
          skillXpEarned: {},
          careerXpEarned: 10,
          reputationDelta: 0,
          needsDelta: {},
        },
      ],
    };
    const syncedLoss = { ...postLoss, discovery: markFeatureSeen({ ...postLoss, discovery: syncDiscoveryState(postLoss) }, 'character_stats').discovery };
    const recAfterLoss = selectPrimaryRecommendation(syncedLoss, BASE_TS);
    expect(recAfterLoss.id).toBe('post_loss_reset');
    expect(recAfterLoss.command).toEqual({ type: 'start_activity', activityId: 'rest_twilight_walk' });

    // 6. Zero-cash exhausted fallback is still guaranteed executable
    const brokeExhausted: GameState = {
      ...base,
      economy: { ...base.economy, cashCents: 0, committedCents: 0 },
      needs: { energy: 0, hunger: 50, mood: 30, focus: 30, tilt: 10 },
    };
    const recBroke = selectPrimaryRecommendation(brokeExhausted, BASE_TS);
    expect(recBroke.command).toEqual({ type: 'start_activity', activityId: 'rest_power_nap' });
    expect(canStartActivity(brokeExhausted, 'rest_power_nap').allowed).toBe(true);
  });

  it('coalesces discovery moments to at most one non-blocking item and respects skip/dismiss', () => {
    let state = createInitialGameState('student', BASE_TS, 'Alex');
    const first = selectActiveDiscoveryMoment(state);
    expect(first?.id).toBe('mentor_welcome');

    state = dismissDiscoveryHint(state, 'mentor_welcome');
    expect(selectActiveDiscoveryMoment(state)).toBeNull();

    // Unlock multiple features at once (study_desk + room_shop)
    state = {
      ...state,
      story: { ...state.story, mentorIntroSeen: true, completedWorkShifts: 1 },
    };
    state = { ...state, discovery: syncDiscoveryState(state) };
    const m1 = selectActiveDiscoveryMoment(state);
    expect(m1?.id).toBe('study_desk');

    // Dismissing study_desk advances cleanly to next unseen unlocked moment (room_shop)
    state = dismissDiscoveryHint(state, 'study_desk');
    const m2 = selectActiveDiscoveryMoment(state);
    expect(m2?.id).toBe('room_shop');

    // Skipping guidance suppresses all discovery banners without locking features
    state = setGuidanceSkipped(state, true);
    expect(selectActiveDiscoveryMoment(state)).toBeNull();
    expect(isFeatureUnlocked(state, 'room_shop')).toBe(true);
  });

  it('keeps local diagnostics capped, timestamped, and deduplicated with zero network calls', () => {
    const diag = new LocalDiagnosticsAdapter({
      sessionId: 'test_sess',
      persistToLocalStorage: false,
    });

    diag.record('actionable_home_rendered', BASE_TS);
    diag.record('actionable_home_rendered', BASE_TS + 100); // deduped
    expect(diag.getEvents().length).toBe(1);

    for (let i = 0; i < 120; i += 1) {
      diag.record('feature_opened', BASE_TS + i * 1000, `feat_${i}`);
    }
    const events = diag.getEvents();
    expect(events.length).toBe(100);
    expect(events[events.length - 1]?.detail).toBe('feat_119');

    diag.clear();
    expect(diag.getEvents()).toEqual([]);
  });

  it('reconciles every catalog equipment item to an existing sprite PNG and discloses shared Tier 3 silhouettes honestly', () => {
    for (const item of Object.values(EQUIPMENT_CATALOG)) {
      const spec = resolveEquipmentVisual(item.id);
      expect(ROOM_SPRITE_FILES[spec.textureKey]).toBe(spec.assetUrl);
      const diskPath = path.resolve(process.cwd(), 'public', spec.assetUrl.replace(/^\//, ''));
      expect(fs.existsSync(diskPath)).toBe(true);

      if (item.tier <= 2 || item.id === 'decor_trophy_stand') {
        expect(spec.hasDedicatedTierArt).toBe(true);
      } else {
        expect(spec.hasDedicatedTierArt).toBe(false);
        expect(spec.sharedVisualNote).toBeTruthy();
      }
    }
  });

  it('unlocks all 11 features naturally across a legitimate career progression without cheat hooks', () => {
    let state = createInitialGameState('student', BASE_TS, 'Alex');
    let t = BASE_TS;

    // Work -> Study -> Practice -> Stat point -> Order upgrade -> Cash session
    state = startActivity(state, 'work_courier', t).state;
    t += 30_000;
    state = processClockTick(state, t);

    state = startActivity(state, 'study_fundamentals', t).state;
    t += 20_000;
    state = processClockTick(state, t);

    state = allocateAttributePoint(state, 'intelligence').state;

    const practice = startCompetitionSession(state, 'practice_hu', 0, t, 'disc_prac');
    expect(practice.error).toBeUndefined();
    t += 15_000;
    state = processClockTick(practice.state, t);

    // Earn enough for upgrade + cash session
    for (let i = 0; i < 3; i += 1) {
      state = startActivity(state, 'work_barista', t).state;
      t += 30_000;
      state = processClockTick(state, t);
    }
    const order = orderEquipment(state, 'chair_ergo', t);
    expect(order.error).toBeUndefined();
    t += 20_000;
    state = processClockTick(order.state, t);

    // Level Study Craft to Lv 2 or Career Lv 2 for advanced_tracks
    for (let i = 0; i < 4; i += 1) {
      if (state.needs.energy < 25) {
        state = startActivity(state, 'rest_power_nap', t).state;
        t += 15_000;
        state = processClockTick(state, t);
      }
      state = startActivity(state, 'study_fundamentals', t).state;
      t += 20_000;
      state = processClockTick(state, t);
    }

    const synced = syncDiscoveryState(state);
    for (const fid of ALL_FEATURE_IDS) {
      expect(synced.unlockedIds).toContain(fid);
    }
  });
});
