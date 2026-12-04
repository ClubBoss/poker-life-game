import type {
  ActivityCategory,
  AttributeId,
  AttributesState,
  BackgroundId,
  CompetitionAccountingType,
  CompetitionEnvironment,
  NeedsState,
  RoomSlotId,
  SchoolId,
  SkillId,
  TableFormat,
} from '../../core/types';

export interface BackgroundDef {
  id: BackgroundId;
  nameKey: string;
  descKey: string;
  startingCashCents: number;
  startingAttributes: AttributesState;
}

export interface ActivityDef {
  id: string;
  name: string;
  shortDesc: string;
  category: ActivityCategory;
  durationSec: number;
  discreteUnits: number;
  costCents: number;
  minEnergy: number;
  baseWageCents: number;
  baseCareerXp: number;
  skillId?: SkillId;
  baseSkillXp: number;
  reputationGain: number;
  needsDeltaTotal: Partial<NeedsState>;
  usesComputer: boolean;
  usesBed: boolean;
  isZeroCashSafe: boolean;
  requiredCareerLevel?: number;
  requiredSkill?: { skillId: SkillId; level: number };
  unlockHint?: string;
}

export interface EquipmentItemDef {
  id: string;
  name: string;
  slot: RoomSlotId;
  tier: 1 | 2 | 3;
  styleTag: string;
  priceCents: number;
  deliveryDurationSec: number;
  dispatchDelaySec: number;
  description: string;
  isCosmeticOnly: boolean;
  effect: {
    studyXpBonusPct?: number;
    pcFatigueReductionPct?: number;
    sleepRecoveryBonusPct?: number;
    focusRecoveryBonusPct?: number;
    extraTiltClear?: number;
  };
  spriteVariant: string;
}

export interface TechniqueDef {
  id: string;
  name: string;
  school: SchoolId;
  capacityCost: number;
  context: string;
  effectSummary: string;
  tradeoffSummary: string;
  /** Policy tuning parameters (never alters dealt cards or grants flat class win%) */
  policyModifiers: {
    aggressionDelta?: number;
    bluffTendencyDelta?: number;
    foldDisciplineDelta?: number;
    trapTendencyDelta?: number;
    observationSpeedBonus?: number;
    tiltResistanceBonus?: number;
    valueSizingEdge?: number;
  };
}

export interface NpcProfileDef {
  id: string;
  name: string;
  nickname: string;
  school: SchoolId;
  avatarColor: string;
  accentColor: string;
  bio: string;
  attributes: AttributesState;
  equippedTechniqueIds: string[];
  reputationTier: number;
  baseAggression: number; // 0..1
  baseTightness: number; // 0..1
  baseAdaptability: number; // 0..1
  observedTendency: string;
  rivalIntro: string;
}

export interface VenueDef {
  id: string;
  name: string;
  environment: CompetitionEnvironment;
  format: TableFormat;
  accountingType: CompetitionAccountingType;
  smallBlindChips: number;
  bigBlindChips: number;
  chipValueCents: number; // e.g., 100 cents = 1 chip or 50 cents = 1 chip -> exact integer cents
  minBudgetCents: number;
  maxBudgetCents: number;
  handsCount: number;
  sessionDurationSec: number;
  rakeBps: number; // 0 initially per Master Prompt §08
  npcIds: string[];
  requiredReputation: number;
  description: string;
  environmentNote: string;
}

export interface ChapterGoalDef {
  id: string;
  title: string;
  description: string;
  pathTag: 'core' | 'work_study' | 'learning' | 'table';
  rewardCareerXp: number;
  rewardReputation: number;
  rewardAttributePoints: number;
  mentorQuote: string;
}

export interface FieldNoteDef {
  id: string;
  title: string;
  tag: string;
  summary: string;
  takeaway: string;
}

export const STARTING_BACKGROUNDS: Record<BackgroundId, BackgroundDef> = {
  student: {
    id: 'student',
    nameKey: 'bg.student.name',
    descKey: 'bg.student.desc',
    startingCashCents: 14000, // $140.00
    startingAttributes: {
      intelligence: 2,
      perception: 1,
      composure: 1,
      stamina: 1,
      charisma: 1,
    },
  },
  barista: {
    id: 'barista',
    nameKey: 'bg.barista.name',
    descKey: 'bg.barista.desc',
    startingCashCents: 19000, // $190.00
    startingAttributes: {
      intelligence: 1,
      perception: 1,
      composure: 1,
      stamina: 1,
      charisma: 2,
    },
  },
  comeback: {
    id: 'comeback',
    nameKey: 'bg.comeback.name',
    descKey: 'bg.comeback.desc',
    startingCashCents: 16500, // $165.00
    startingAttributes: {
      intelligence: 1,
      perception: 1,
      composure: 2,
      stamina: 1,
      charisma: 1,
    },
  },
};

export const ATTRIBUTE_ORDER: AttributeId[] = [
  'intelligence',
  'perception',
  'composure',
  'stamina',
  'charisma',
];

export const SKILL_DEFS: Record<SkillId, { id: SkillId; name: string; context: string }> = {
  study_craft: {
    id: 'study_craft',
    name: 'Study Craft',
    context: 'Improves study session XP efficiency by +4% per level.',
  },
  table_reads: {
    id: 'table_reads',
    name: 'Table Reads',
    context: 'Accelerates opponent pattern tracking during HU and 6-max sessions.',
  },
  bankroll_discipline: {
    id: 'bankroll_discipline',
    name: 'Session Discipline',
    context: 'Reduces Tilt gained from losing pots by 5% per level.',
  },
  pressure_play: {
    id: 'pressure_play',
    name: 'Pressure Tempo',
    context: 'Refines sizing discipline when applying aggressive lines.',
  },
  live_presence: {
    id: 'live_presence',
    name: 'Live Presence',
    context: 'Boosts Reputation earned in live Smalltown rooms.',
  },
  endurance: {
    id: 'endurance',
    name: 'Session Endurance',
    context: 'Reduces Focus drop during multi-hand competitions.',
  },
};

export const ACTIVITIES_CATALOG: Record<string, ActivityDef> = {
  work_courier: {
    id: 'work_courier',
    name: 'Bike Courier Run',
    shortDesc: 'Deliver parcels across Smalltown for steady cash.',
    category: 'work',
    durationSec: 16,
    discreteUnits: 4,
    costCents: 0,
    minEnergy: 10,
    baseWageCents: 2000, // $20.00 ($5/unit)
    baseCareerXp: 12,
    skillId: 'endurance',
    baseSkillXp: 16,
    reputationGain: 0,
    needsDeltaTotal: { energy: -16, hunger: -12, mood: -4, focus: -6, tilt: -2 },
    usesComputer: false,
    usesBed: false,
    isZeroCashSafe: true,
  },
  work_barista: {
    id: 'work_barista',
    name: 'Cafe Barista Shift',
    shortDesc: 'Serve regulars at Corner Cafe. Pays better and builds local charm.',
    category: 'work',
    durationSec: 25,
    discreteUnits: 5,
    costCents: 0,
    minEnergy: 15,
    baseWageCents: 3500, // $35.00 ($7/unit)
    baseCareerXp: 18,
    skillId: 'live_presence',
    baseSkillXp: 20,
    reputationGain: 2,
    needsDeltaTotal: { energy: -22, hunger: -14, mood: 2, focus: -8, tilt: -4 },
    usesComputer: false,
    usesBed: false,
    isZeroCashSafe: true,
  },
  work_night_ledger: {
    id: 'work_night_ledger',
    name: 'Night Bookkeeping Shift',
    shortDesc: 'Audit ledgers for Harbor Supply Co. High pay, builds session discipline.',
    category: 'work',
    durationSec: 26,
    discreteUnits: 5,
    costCents: 0,
    minEnergy: 18,
    baseWageCents: 4800, // $48.00
    baseCareerXp: 24,
    skillId: 'bankroll_discipline',
    baseSkillXp: 24,
    reputationGain: 2,
    needsDeltaTotal: { energy: -24, hunger: -14, mood: -2, focus: -12, tilt: -8 },
    usesComputer: false,
    usesBed: false,
    isZeroCashSafe: true,
    requiredSkill: { skillId: 'study_craft', level: 2 },
    unlockHint: 'Reach Study Craft Lv 2 to unlock Night Bookkeeping.',
  },
  study_fundamentals: {
    id: 'study_fundamentals',
    name: 'Review Hand Ranges',
    shortDesc: 'Study preflop position and pot odds on your computer.',
    category: 'study',
    durationSec: 15,
    discreteUnits: 3,
    costCents: 0,
    minEnergy: 8,
    baseWageCents: 0,
    baseCareerXp: 24,
    skillId: 'study_craft',
    baseSkillXp: 30,
    reputationGain: 0,
    needsDeltaTotal: { energy: -12, hunger: -6, mood: -2, focus: -12, tilt: -5 },
    usesComputer: true,
    usesBed: false,
    isZeroCashSafe: true,
  },
  study_table_notes: {
    id: 'study_table_notes',
    name: 'Log Opponent Tells',
    shortDesc: 'Review recorded hand logs to sharpen pattern recognition.',
    category: 'study',
    durationSec: 20,
    discreteUnits: 4,
    costCents: 0,
    minEnergy: 10,
    baseWageCents: 0,
    baseCareerXp: 30,
    skillId: 'table_reads',
    baseSkillXp: 36,
    reputationGain: 1,
    needsDeltaTotal: { energy: -14, hunger: -8, mood: 0, focus: -14, tilt: -3 },
    usesComputer: true,
    usesBed: false,
    isZeroCashSafe: true,
  },
  study_pot_odds: {
    id: 'study_pot_odds',
    name: 'Pot Odds & Stack Sizing',
    shortDesc: 'Drill SPR math and bankroll limits to stay calm under variance.',
    category: 'study',
    durationSec: 18,
    discreteUnits: 3,
    costCents: 0,
    minEnergy: 10,
    baseWageCents: 0,
    baseCareerXp: 26,
    skillId: 'bankroll_discipline',
    baseSkillXp: 34,
    reputationGain: 0,
    needsDeltaTotal: { energy: -12, hunger: -6, mood: 0, focus: -11, tilt: -8 },
    usesComputer: true,
    usesBed: false,
    isZeroCashSafe: true,
  },
  study_pressure_drills: {
    id: 'study_pressure_drills',
    name: 'Aggression & Bluff Spots',
    shortDesc: 'Map semi-bluff turn barrels and continuation-bet pressure lines.',
    category: 'study',
    durationSec: 20,
    discreteUnits: 4,
    costCents: 0,
    minEnergy: 12,
    baseWageCents: 0,
    baseCareerXp: 32,
    skillId: 'pressure_play',
    baseSkillXp: 38,
    reputationGain: 1,
    needsDeltaTotal: { energy: -15, hunger: -8, mood: 2, focus: -15, tilt: -2 },
    usesComputer: true,
    usesBed: false,
    isZeroCashSafe: true,
    requiredSkill: { skillId: 'study_craft', level: 2 },
    unlockHint: 'Reach Study Craft Lv 2 to drill advanced pressure lines.',
  },
  study_live_etiquette: {
    id: 'study_live_etiquette',
    name: 'Live Table Composure',
    shortDesc: 'Practice breathing cadence, chip handling, and reading live regulars.',
    category: 'study',
    durationSec: 18,
    discreteUnits: 3,
    costCents: 0,
    minEnergy: 8,
    baseWageCents: 0,
    baseCareerXp: 28,
    skillId: 'live_presence',
    baseSkillXp: 34,
    reputationGain: 1,
    needsDeltaTotal: { energy: -10, hunger: -6, mood: 4, focus: -8, tilt: -12 },
    usesComputer: false,
    usesBed: false,
    isZeroCashSafe: true,
    requiredCareerLevel: 2,
    unlockHint: 'Reach Career Lv 2 to practice Live Table Composure.',
  },
  rest_power_nap: {
    id: 'rest_power_nap',
    name: 'Rest on Bed',
    shortDesc: 'Recover Energy and cool off Tilt in your room.',
    category: 'rest',
    durationSec: 12,
    discreteUnits: 3,
    costCents: 0,
    minEnergy: 0,
    baseWageCents: 0,
    baseCareerXp: 4,
    baseSkillXp: 0,
    reputationGain: 0,
    needsDeltaTotal: { energy: 36, hunger: -4, mood: 10, focus: 24, tilt: -24 },
    usesComputer: false,
    usesBed: true,
    isZeroCashSafe: true,
  },
  rest_twilight_walk: {
    id: 'rest_twilight_walk',
    name: 'Twilight Block Walk',
    shortDesc: 'Free fresh-air walk around Smalltown. Rapidly clears Tilt and lifts Mood.',
    category: 'rest',
    durationSec: 10,
    discreteUnits: 2,
    costCents: 0,
    minEnergy: 0,
    baseWageCents: 0,
    baseCareerXp: 4,
    baseSkillXp: 0,
    reputationGain: 0,
    needsDeltaTotal: { energy: 10, hunger: -4, mood: 16, focus: 16, tilt: -28 },
    usesComputer: false,
    usesBed: false,
    isZeroCashSafe: true,
  },
  eat_home_meal: {
    id: 'eat_home_meal',
    name: 'Cook Pantry Noodles',
    shortDesc: 'Free simple home meal so you are never stranded at $0.',
    category: 'eat',
    durationSec: 10,
    discreteUnits: 2,
    costCents: 0,
    minEnergy: 0,
    baseWageCents: 0,
    baseCareerXp: 2,
    baseSkillXp: 0,
    reputationGain: 0,
    needsDeltaTotal: { energy: 8, hunger: 32, mood: 6, focus: 8, tilt: -6 },
    usesComputer: false,
    usesBed: false,
    isZeroCashSafe: true,
  },
  eat_cafe_lunch: {
    id: 'eat_cafe_lunch',
    name: 'Corner Cafe Ramen',
    shortDesc: 'Hot meal from downstairs. Big Fullness, Mood, and Focus boost.',
    category: 'eat',
    durationSec: 10,
    discreteUnits: 2,
    costCents: 800, // $8.00
    minEnergy: 0,
    baseWageCents: 0,
    baseCareerXp: 4,
    baseSkillXp: 0,
    reputationGain: 1,
    needsDeltaTotal: { energy: 14, hunger: 55, mood: 18, focus: 18, tilt: -12 },
    usesComputer: false,
    usesBed: false,
    isZeroCashSafe: false,
  },
  eat_balanced_bento: {
    id: 'eat_balanced_bento',
    name: 'Harbor Market Bento',
    shortDesc: 'Fresh protein & tea set. Restores Fullness, Focus, and clears heavy Tilt.',
    category: 'eat',
    durationSec: 12,
    discreteUnits: 2,
    costCents: 1400, // $14.00
    minEnergy: 0,
    baseWageCents: 0,
    baseCareerXp: 6,
    baseSkillXp: 0,
    reputationGain: 1,
    needsDeltaTotal: { energy: 22, hunger: 72, mood: 24, focus: 26, tilt: -18 },
    usesComputer: false,
    usesBed: false,
    isZeroCashSafe: false,
  },
};

export const EQUIPMENT_CATALOG: Record<string, EquipmentItemDef> = {
  // Starter items (Tier 1, installed by default)
  bed_futon: {
    id: 'bed_futon',
    name: 'Fold-Out Sofa Bed',
    slot: 'bed',
    tier: 1,
    styleTag: 'Starter Cozy',
    priceCents: 0,
    deliveryDurationSec: 0,
    dispatchDelaySec: 0,
    description: 'Modest cushion sofa that doubles as a bed.',
    isCosmeticOnly: false,
    effect: {},
    spriteVariant: 'bed_t1',
  },
  desk_folding: {
    id: 'desk_folding',
    name: 'Compact Pine Desk',
    slot: 'desk',
    tier: 1,
    styleTag: 'Starter Cozy',
    priceCents: 0,
    deliveryDurationSec: 0,
    dispatchDelaySec: 0,
    description: 'Small table with room for one screen and a warm lamp.',
    isCosmeticOnly: false,
    effect: {},
    spriteVariant: 'desk_t1',
  },
  chair_stool: {
    id: 'chair_stool',
    name: 'Worn Office Chair',
    slot: 'chair',
    tier: 1,
    styleTag: 'Starter Cozy',
    priceCents: 0,
    deliveryDurationSec: 0,
    dispatchDelaySec: 0,
    description: 'Squeaks on every lean, but gets you seated.',
    isCosmeticOnly: false,
    effect: {},
    spriteVariant: 'chair_t1',
  },
  pc_old_laptop: {
    id: 'pc_old_laptop',
    name: 'Secondhand Monitor Setup',
    slot: 'computer',
    tier: 1,
    styleTag: 'Starter Cozy',
    priceCents: 0,
    deliveryDurationSec: 0,
    dispatchDelaySec: 0,
    description: 'Reliable single display for study notes and micro online tables.',
    isCosmeticOnly: false,
    effect: {},
    spriteVariant: 'pc_t1',
  },
  decor_plant: {
    id: 'decor_plant',
    name: 'Side Stand & Plant',
    slot: 'decor',
    tier: 1,
    styleTag: 'Starter Cozy',
    priceCents: 0,
    deliveryDurationSec: 0,
    dispatchDelaySec: 0,
    description: 'Simple wooden stand with a leafy indoor plant.',
    isCosmeticOnly: false,
    effect: {},
    spriteVariant: 'decor_t1',
  },

  // Purchasable functional upgrades (each goes through real-time Delivery -> auto-install)
  chair_ergo: {
    id: 'chair_ergo',
    name: 'Ergonomic Studio Chair',
    slot: 'chair',
    tier: 2,
    styleTag: 'Warm Slate',
    priceCents: 4000, // $40.00
    deliveryDurationSec: 12,
    dispatchDelaySec: 4,
    description: 'Supports posture during long study sessions and online matches.',
    isCosmeticOnly: false,
    effect: { pcFatigueReductionPct: 22 },
    spriteVariant: 'chair_t2',
  },
  desk_walnut: {
    id: 'desk_walnut',
    name: 'Walnut Grinder Desk',
    slot: 'desk',
    tier: 2,
    styleTag: 'Walnut Craft',
    priceCents: 6000, // $60.00
    deliveryDurationSec: 18,
    dispatchDelaySec: 5,
    description: 'Wide warm-wood desk with dedicated notebook space and amber lamp.',
    isCosmeticOnly: false,
    effect: { studyXpBonusPct: 14 },
    spriteVariant: 'desk_t2',
  },
  bed_plush: {
    id: 'bed_plush',
    name: 'Cedar Cushioned Daybed',
    slot: 'bed',
    tier: 2,
    styleTag: 'Warm Cedar',
    priceCents: 7500, // $75.00
    deliveryDurationSec: 20,
    dispatchDelaySec: 6,
    description: 'Deep cushions that speed up Energy recovery and clear extra Tilt.',
    isCosmeticOnly: false,
    effect: { sleepRecoveryBonusPct: 25, extraTiltClear: 8 },
    spriteVariant: 'bed_t2',
  },
  pc_dual_rig: {
    id: 'pc_dual_rig',
    name: 'Dual-Screen Study Rig',
    slot: 'computer',
    tier: 2,
    styleTag: 'Dual Display',
    priceCents: 9500, // $95.00
    deliveryDurationSec: 24,
    dispatchDelaySec: 6,
    description: 'Track hand history alongside study charts with less mental strain.',
    isCosmeticOnly: false,
    effect: { studyXpBonusPct: 20, pcFatigueReductionPct: 10 },
    spriteVariant: 'pc_t2',
  },
  decor_aquarium: {
    id: 'decor_aquarium',
    name: 'Illuminated Reef Aquarium',
    slot: 'decor',
    tier: 2,
    styleTag: 'Cozy Glow',
    priceCents: 8500, // $85.00
    deliveryDurationSec: 18,
    dispatchDelaySec: 5,
    description: 'A glowing centerpiece tank that calms nerves and speeds Focus recovery during rest.',
    isCosmeticOnly: false,
    effect: { focusRecoveryBonusPct: 25, extraTiltClear: 6 },
    spriteVariant: 'decor_t2',
  },

  // Tier 3 Smalltown Career Upgrades (mid-chapter progression goals)
  chair_velvet_pro: {
    id: 'chair_velvet_pro',
    name: 'Executive Lounge Chair',
    slot: 'chair',
    tier: 3,
    styleTag: 'Club Edition',
    priceCents: 10500, // $105.00
    deliveryDurationSec: 20,
    dispatchDelaySec: 5,
    description: 'Deep lumbar support built for back-to-back study blocks and 6-max sessions.',
    isCosmeticOnly: false,
    effect: { pcFatigueReductionPct: 32, extraTiltClear: 5 },
    spriteVariant: 'chair_t2',
  },
  desk_studio_oak: {
    id: 'desk_studio_oak',
    name: 'Master Strategist Desk',
    slot: 'desk',
    tier: 3,
    styleTag: 'Studio Oak',
    priceCents: 12000, // $120.00
    deliveryDurationSec: 22,
    dispatchDelaySec: 6,
    description: 'Wide oak workstation with range charts and warm desk lamp.',
    isCosmeticOnly: false,
    effect: { studyXpBonusPct: 24, pcFatigueReductionPct: 8 },
    spriteVariant: 'desk_t2',
  },
  decor_trophy_stand: {
    id: 'decor_trophy_stand',
    name: 'Walnut Chip Cabinet & Lantern',
    slot: 'decor',
    tier: 3,
    styleTag: 'Harbor Craft',
    priceCents: 13500, // $135.00
    deliveryDurationSec: 22,
    dispatchDelaySec: 6,
    description: 'Handcrafted poker-chip showcase with brass lantern that steadies Focus and study flow.',
    isCosmeticOnly: false,
    effect: { focusRecoveryBonusPct: 35, extraTiltClear: 12, studyXpBonusPct: 8 },
    spriteVariant: 'decor_t3',
  },
  bed_linen_loft: {
    id: 'bed_linen_loft',
    name: 'Heirloom Linen Daybed',
    slot: 'bed',
    tier: 3,
    styleTag: 'Harbor Linen',
    priceCents: 14500, // $145.00
    deliveryDurationSec: 24,
    dispatchDelaySec: 6,
    description: 'Plush hotel-grade bedding for fast Energy recovery and deep Tilt reset.',
    isCosmeticOnly: false,
    effect: { sleepRecoveryBonusPct: 38, focusRecoveryBonusPct: 12, extraTiltClear: 12 },
    spriteVariant: 'bed_t3',
  },
  pc_solver_station: {
    id: 'pc_solver_station',
    name: 'Range Analyzer Dual-Rig',
    slot: 'computer',
    tier: 3,
    styleTag: 'Pro Studio',
    priceCents: 16500, // $165.00
    deliveryDurationSec: 26,
    dispatchDelaySec: 6,
    description: 'Tuned twin-monitor setup for fast hand-log drills and smooth online play.',
    isCosmeticOnly: false,
    effect: { studyXpBonusPct: 30, pcFatigueReductionPct: 18 },
    spriteVariant: 'pc_t2',
  },
};

export const TECHNIQUES_CATALOG: Record<string, TechniqueDef> = {
  calculated_bluff: {
    id: 'calculated_bluff',
    name: 'Calculated Bluff',
    school: 'pressure',
    capacityCost: 2,
    context: 'Postflop when holding missed draws or blockers against passive checks.',
    effectSummary: 'Raises timely semi-bluff frequency by +16% in low-commitment spots.',
    tradeoffSummary: 'Vulnerable against patient Control traps that call down wide.',
    policyModifiers: { bluffTendencyDelta: 0.16, aggressionDelta: 0.08 },
  },
  initiative: {
    id: 'initiative',
    name: 'Initiative',
    school: 'pressure',
    capacityCost: 2,
    context: 'Preflop open-raising and flop continuation bets in position.',
    effectSummary: 'Increases first-in betting pressure by +14% before opponents gather reads.',
    tradeoffSummary: 'Builds bigger pots out of position when called.',
    policyModifiers: { aggressionDelta: 0.14 },
  },
  disciplined_fold: {
    id: 'disciplined_fold',
    name: 'Disciplined Fold',
    school: 'control',
    capacityCost: 2,
    context: 'Facing heavy turn or river raises with marginal one-pair hands.',
    effectSummary: 'Improves pot-odds fold discipline by +18% and cushions Tilt loss.',
    tradeoffSummary: 'Can be exploited by Adaptive opponents who notice frequent folds.',
    policyModifiers: { foldDisciplineDelta: 0.18, tiltResistanceBonus: 0.15 },
  },
  trap_line: {
    id: 'trap_line',
    name: 'Trap Line',
    school: 'control',
    capacityCost: 2,
    context: 'Holding two pair or stronger against aggressive Pressure opponents.',
    effectSummary: 'Mixes slow-play checks and check-raises (+18% trap frequency) to punish over-aggression.',
    tradeoffSummary: 'Gives free cards to drawing hands when opponents check back.',
    policyModifiers: { trapTendencyDelta: 0.18 },
  },
  pattern_recognition: {
    id: 'pattern_recognition',
    name: 'Pattern Recognition',
    school: 'adaptive',
    capacityCost: 2,
    context: 'Multi-hand sessions where opponents repeat bet/fold lines.',
    effectSummary: 'Speeds up opponent read confidence by +25% after 3+ observed hands.',
    tradeoffSummary: 'Offers smaller impact during rapid early-session tempo spikes.',
    policyModifiers: { observationSpeedBonus: 0.25 },
  },
  opponent_adjustment: {
    id: 'opponent_adjustment',
    name: 'Opponent Adjustment',
    school: 'adaptive',
    capacityCost: 2,
    context: 'Once an opponent shows repeated tightness or aggression in the session log.',
    effectSummary: 'Shifts value betting (+14%) vs Control and call-down calibration vs Pressure.',
    tradeoffSummary: 'Relies on observed hands; ineffective on Hand 1.',
    policyModifiers: { valueSizingEdge: 0.14, observationSpeedBonus: 0.1 },
  },
};

export const NPC_CATALOG: Record<string, NpcProfileDef> = {
  npc_maya: {
    id: 'npc_maya',
    name: 'Maya Chen',
    nickname: 'Spark',
    school: 'pressure',
    avatarColor: '#D95F59',
    accentColor: '#F4A69E',
    bio: 'Fast-talking courier turned micro-stakes regular. Loves seizing initiative before you settle in.',
    attributes: { intelligence: 2, perception: 2, composure: 1, stamina: 2, charisma: 2 },
    equippedTechniqueIds: ['calculated_bluff', 'initiative'],
    reputationTier: 1,
    baseAggression: 0.72,
    baseTightness: 0.38,
    baseAdaptability: 0.35,
    observedTendency: 'Fires frequent flop continuation bets and semi-bluffs missed draws.',
    rivalIntro: '"Check to me twice and the pot is already mine."',
  },
  npc_arthur: {
    id: 'npc_arthur',
    name: 'Arthur Pendelton',
    nickname: 'Anchor',
    school: 'control',
    avatarColor: '#4EA87E',
    accentColor: '#98D9B8',
    bio: 'Retired bookkeeper who folds marginal hands without blinking and springs traps with monsters.',
    attributes: { intelligence: 2, perception: 2, composure: 3, stamina: 2, charisma: 1 },
    equippedTechniqueIds: ['disciplined_fold', 'trap_line'],
    reputationTier: 1,
    baseAggression: 0.32,
    baseTightness: 0.72,
    baseAdaptability: 0.4,
    observedTendency: 'Folds weak one-pair hands early, then check-raises two pair or better.',
    rivalIntro: '"Patience pays more rent in Smalltown than hero calls ever did."',
  },
  npc_diego: {
    id: 'npc_diego',
    name: 'Diego Morales',
    nickname: 'Lens',
    school: 'adaptive',
    avatarColor: '#5B9BD5',
    accentColor: '#A4CCF0',
    bio: 'Quiet note-taker at Corner Cafe. Watches how often you fold and adjusts by hand four.',
    attributes: { intelligence: 3, perception: 3, composure: 2, stamina: 1, charisma: 2 },
    equippedTechniqueIds: ['pattern_recognition', 'opponent_adjustment'],
    reputationTier: 2,
    baseAggression: 0.48,
    baseTightness: 0.52,
    baseAdaptability: 0.78,
    observedTendency: 'Tracks repeated check-fold patterns and widens value bets after hand 3.',
    rivalIntro: '"Every player tells a story by the fourth orbit. I just read carefully."',
  },
  npc_nina: {
    id: 'npc_nina',
    name: 'Nina Volkov',
    nickname: 'Tempo',
    school: 'pressure',
    avatarColor: '#C97B4B',
    accentColor: '#F2C099',
    bio: 'Hybrid player who mixes aggressive flop pressure with sharp river adjustments.',
    attributes: { intelligence: 2, perception: 2, composure: 2, stamina: 2, charisma: 2 },
    equippedTechniqueIds: ['initiative', 'opponent_adjustment'],
    reputationTier: 2,
    baseAggression: 0.64,
    baseTightness: 0.46,
    baseAdaptability: 0.58,
    observedTendency: 'Applies preflop initiative and sizes up thin river value against passive callers.',
    rivalIntro: '"Keep the tempo fast and most tables hand you the wheel."',
  },
  npc_frank: {
    id: 'npc_frank',
    name: 'Frank Kowalski',
    nickname: 'Steady',
    school: 'control',
    avatarColor: '#6B8F71',
    accentColor: '#B5D1B9',
    bio: 'Local night-shift mechanic who plays straightforward, patient value poker.',
    attributes: { intelligence: 1, perception: 2, composure: 2, stamina: 3, charisma: 2 },
    equippedTechniqueIds: ['disciplined_fold'],
    reputationTier: 1,
    baseAggression: 0.36,
    baseTightness: 0.65,
    baseAdaptability: 0.32,
    observedTendency: 'Plays tight preflop ranges and rarely bluffs the river without equity.',
    rivalIntro: '"Show me a clean hand and I will pay it off. Otherwise I am folding."',
  },
  npc_sal: {
    id: 'npc_sal',
    name: 'Sal Vance',
    nickname: 'Old Deck',
    school: 'adaptive',
    avatarColor: '#E8A449',
    accentColor: '#F7D08A',
    bio: 'Your mentor and former Harbor Open captain. Spars for free to test your tactical setup.',
    attributes: { intelligence: 3, perception: 3, composure: 3, stamina: 2, charisma: 3 },
    equippedTechniqueIds: ['pattern_recognition', 'disciplined_fold'],
    reputationTier: 1,
    baseAggression: 0.5,
    baseTightness: 0.55,
    baseAdaptability: 0.65,
    observedTendency: 'Balances disciplined folds with sharp adjustments once he spots a habit.',
    rivalIntro: '"Protect your living reserve first; the cards will still be here tomorrow."',
  },
  npc_clara: {
    id: 'npc_clara',
    name: 'Clara Lin',
    nickname: 'Bookshop',
    school: 'adaptive',
    avatarColor: '#6D83B8',
    accentColor: '#B6C5EB',
    bio: 'Runs Smalltown Secondhand Books and hosts quiet heads-up games after closing time. Remembers Sal’s old Harbor Open crew.',
    attributes: { intelligence: 3, perception: 2, composure: 3, stamina: 2, charisma: 2 },
    equippedTechniqueIds: ['pattern_recognition', 'trap_line'],
    reputationTier: 2,
    baseAggression: 0.44,
    baseTightness: 0.58,
    baseAdaptability: 0.72,
    observedTendency: 'Slow-plays strong made hands after testing whether you over-bet turns.',
    rivalIntro: '"Sal sent you? Good — sit down and show me if you actually study your logs."',
  },
};

export const VENUES_CATALOG: Record<string, VenueDef> = {
  practice_hu: {
    id: 'practice_hu',
    name: 'Kitchen Table Sparring (HU)',
    environment: 'live',
    format: 'hu',
    accountingType: 'practice',
    smallBlindChips: 1,
    bigBlindChips: 2,
    chipValueCents: 100,
    minBudgetCents: 0,
    maxBudgetCents: 0,
    handsCount: 8,
    sessionDurationSec: 8,
    rakeBps: 0,
    npcIds: ['npc_sal'],
    requiredReputation: 0,
    description: 'No-stakes heads-up drills against Mentor Sal. Test builds safely.',
    environmentNote: 'Zero Cash committed · Zero repeatable XP farming.',
  },
  practice_6max: {
    id: 'practice_6max',
    name: 'Free 6-Max Study Table',
    environment: 'online',
    format: '6max',
    accountingType: 'practice',
    smallBlindChips: 1,
    bigBlindChips: 2,
    chipValueCents: 100,
    minBudgetCents: 0,
    maxBudgetCents: 0,
    handsCount: 8,
    sessionDurationSec: 10,
    rakeBps: 0,
    npcIds: ['npc_maya', 'npc_arthur', 'npc_diego', 'npc_nina', 'npc_frank'],
    requiredReputation: 0,
    description: 'Full 6-max practice simulation with Smalltown regulars. Zero Cash risk.',
    environmentNote: 'Zero Cash committed · Observe all 3 schools in action.',
  },
  online_micro_hu: {
    id: 'online_micro_hu',
    name: 'MicroNet Heads-Up Room',
    environment: 'online',
    format: 'hu',
    accountingType: 'cash',
    smallBlindChips: 1,
    bigBlindChips: 2,
    chipValueCents: 50, // 1 chip = $0.50 -> $20 = 40 chips (20 BB), $50 = 100 chips (50 BB)
    minBudgetCents: 2000,
    maxBudgetCents: 6000,
    handsCount: 10,
    sessionDurationSec: 14,
    rakeBps: 0,
    npcIds: ['npc_maya'],
    requiredReputation: 0,
    description: 'Fast online heads-up cash table against Maya "Spark" Chen.',
    environmentNote: 'Online: Computer & Chair reduce Focus strain. Zero rake in Smalltown tier.',
  },
  online_micro_6max: {
    id: 'online_micro_6max',
    name: 'MicroNet 6-Max Ring',
    environment: 'online',
    format: '6max',
    accountingType: 'cash',
    smallBlindChips: 1,
    bigBlindChips: 2,
    chipValueCents: 50,
    minBudgetCents: 2500,
    maxBudgetCents: 7500,
    handsCount: 12,
    sessionDurationSec: 18,
    rakeBps: 0,
    npcIds: ['npc_maya', 'npc_arthur', 'npc_diego', 'npc_nina', 'npc_frank'],
    requiredReputation: 0,
    description: 'Six-handed online cash game featuring mixed Pressure, Control, and Adaptive regulars.',
    environmentNote: 'Online 6-Max: Full side-pot and position rules. Zero rake.',
  },
  live_smalltown_hu: {
    id: 'live_smalltown_hu',
    name: 'Corner Cafe Backroom (HU)',
    environment: 'live',
    format: 'hu',
    accountingType: 'cash',
    smallBlindChips: 1,
    bigBlindChips: 2,
    chipValueCents: 100, // 1 chip = $1.00
    minBudgetCents: 3000,
    maxBudgetCents: 9000,
    handsCount: 10,
    sessionDurationSec: 16,
    rakeBps: 0,
    npcIds: ['npc_arthur'],
    requiredReputation: 0,
    description: 'Quiet live match against Arthur "Anchor" Pendelton. Rewards patience and reads.',
    environmentNote: 'Live: Rewards Perception, Composure & earns extra local Reputation.',
  },
  live_club_6max: {
    id: 'live_club_6max',
    name: 'Smalltown Friday 6-Max',
    environment: 'live',
    format: '6max',
    accountingType: 'cash',
    smallBlindChips: 1,
    bigBlindChips: 2,
    chipValueCents: 100,
    minBudgetCents: 4000,
    maxBudgetCents: 10000,
    handsCount: 12,
    sessionDurationSec: 20,
    rakeBps: 0,
    npcIds: ['npc_arthur', 'npc_diego', 'npc_maya', 'npc_frank', 'npc_nina'],
    requiredReputation: 2,
    description: 'The weekly six-handed live club game where Smalltown rumors start.',
    environmentNote: 'Live 6-Max: Requires 2 Reputation. Higher local standing on completion.',
  },
  live_bookshop_hu: {
    id: 'live_bookshop_hu',
    name: 'After-Hours Bookshop (HU)',
    environment: 'live',
    format: 'hu',
    accountingType: 'cash',
    smallBlindChips: 1,
    bigBlindChips: 2,
    chipValueCents: 100,
    minBudgetCents: 2500,
    maxBudgetCents: 8000,
    handsCount: 10,
    sessionDurationSec: 16,
    rakeBps: 0,
    npcIds: ['npc_clara'],
    requiredReputation: 1,
    description: 'Late-evening live heads-up match with Clara "Bookshop" Lin. Sharp Adaptive traps.',
    environmentNote: 'Live HU: Requires 1 Reputation. Great test for Pressure vs Adaptive reads.',
  },
};

export const CHAPTER_1_GOALS: ChapterGoalDef[] = [
  {
    id: 'goal_first_work',
    title: 'Earn Your First Shift Pay',
    description: 'Complete a Bike Courier Run or Cafe Barista Shift to keep rent covered.',
    pathTag: 'core',
    rewardCareerXp: 25,
    rewardReputation: 1,
    rewardAttributePoints: 1,
    mentorQuote: 'Good. Steady cash keeps your head cool when the deck goes sideways.',
  },
  {
    id: 'goal_first_study',
    title: 'Sharpen Your Fundamentals',
    description: 'Finish one Study activity at your desk to build permanent knowledge.',
    pathTag: 'learning',
    rewardCareerXp: 30,
    rewardReputation: 1,
    rewardAttributePoints: 0,
    mentorQuote: 'Even a losing session cannot erase what you learned here.',
  },
  {
    id: 'goal_first_upgrade',
    title: 'Upgrade Your Room',
    description: 'Order any furniture or gear upgrade and let delivery install it in your room.',
    pathTag: 'core',
    rewardCareerXp: 35,
    rewardReputation: 1,
    rewardAttributePoints: 1,
    mentorQuote: 'Better chair, calmer mind. Small comforts add up over a thousand hands.',
  },
  {
    id: 'goal_steady_routine',
    title: 'Build a Steady Routine',
    description: 'Complete 2 work shifts and 1 study session — grow your cushion without touching cash tables.',
    pathTag: 'work_study',
    rewardCareerXp: 35,
    rewardReputation: 1,
    rewardAttributePoints: 0,
    mentorQuote: 'Discipline off the felt pays your rent before luck ever gets a vote.',
  },
  {
    id: 'goal_first_match',
    title: 'Play Your First Table',
    description: 'Complete either a Free Practice sparring session or a Smalltown Cash session.',
    pathTag: 'table',
    rewardCareerXp: 50,
    rewardReputation: 2,
    rewardAttributePoints: 1,
    mentorQuote: 'You survived the table and kept the log. Now let us see who else from my old team is hiding in this town.',
  },
  {
    id: 'goal_study_craft_2',
    title: 'Build Study Craft Level 2',
    description: 'Reach Study Craft Lv 2 through desk study to unlock Night Bookkeeping and Aggression Drills.',
    pathTag: 'learning',
    rewardCareerXp: 40,
    rewardReputation: 1,
    rewardAttributePoints: 1,
    mentorQuote: 'Now your notes work for you. Harbor Supply is looking for an evening bookkeeper if you want steadier pay.',
  },
  {
    id: 'goal_smalltown_regular',
    title: 'Take a Seat for Real Stakes',
    description: 'Complete 1 Smalltown Cash poker session (Online or Live, win or lose) to earn respect around town.',
    pathTag: 'table',
    rewardCareerXp: 65,
    rewardReputation: 2,
    rewardAttributePoints: 1,
    mentorQuote: 'Clara at the Bookshop asked about you. Keep sharpening your build — Harbor City will be waiting when Chapter 2 opens.',
  },
];

export const FIELD_NOTES_GUIDE: FieldNoteDef[] = [
  {
    id: 'note_living_reserve',
    title: 'Why $50 stays protected',
    tag: 'Bankroll Safety',
    summary: 'Your first $50 of Cash is automatically set aside for food and rent. Only spare Cash above $50 goes toward room upgrades or cash tables.',
    takeaway: 'Even after a rough session, free Pantry Noodles, Bed Rest, and starter shifts always stay open.',
  },
  {
    id: 'note_room_gear',
    title: 'How room gear pays off over time',
    tag: 'Incremental Edge',
    summary: 'Chairs and dual rigs reduce mental drain on every study block and online table. Beds and decor clear Tilt and restore Energy faster.',
    takeaway: 'Deliveries run while Alex works or studies — your current item stays active until the package installs.',
  },
  {
    id: 'note_three_schools',
    title: 'Reading table styles without jargon',
    tag: 'Matchups',
    summary: 'Pressure regulars bet early to test hesitation. Control regulars wait patiently to spring traps. Adaptive regulars adjust after watching 3+ hands.',
    takeaway: 'No single school wins automatically — fair cards still decide individual pots, while your skills and condition tilt the long run.',
  },
  {
    id: 'note_tilt_energy',
    title: 'When to step back and reset',
    tag: 'Condition',
    summary: 'High Tilt and low Focus cause sloppy calls and missed reads at real stakes. A free Twilight Walk or quick nap resets your head in seconds.',
    takeaway: 'Queue a nap or study block while working so Alex transitions cleanly without wasted downtime.',
  },
];

export const PROTECTED_LIVING_EXPENSES_CENTS = 5000; // $50.00 automatically protected for food & rent
export const MAX_CONCURRENT_DELIVERIES = 2;
export const MAX_ACTIVITY_QUEUE_LENGTH = 3;
export const MAX_OFFLINE_ELAPSED_MS = 8 * 60 * 60 * 1000; // Bounded 8h local cap
export const POKER_ENGINE_VERSION = 'nlhe-1.0.0';
