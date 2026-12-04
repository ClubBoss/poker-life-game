export const SAVE_SCHEMA_VERSION = 1 as const;

export type AttributeId = 'intelligence' | 'perception' | 'composure' | 'stamina' | 'charisma';

export type NeedId = 'energy' | 'hunger' | 'mood' | 'focus' | 'tilt';

export type SchoolId = 'pressure' | 'control' | 'adaptive';

export type SkillId =
  | 'study_craft'
  | 'table_reads'
  | 'bankroll_discipline'
  | 'pressure_play'
  | 'live_presence'
  | 'endurance';

export type RoomSlotId = 'bed' | 'desk' | 'chair' | 'computer' | 'decor';

export type ActivityCategory = 'work' | 'study' | 'rest' | 'eat' | 'competition';

export type CompetitionEnvironment = 'online' | 'live';
export type TableFormat = 'hu' | '6max';
export type CompetitionAccountingType = 'cash' | 'practice' | 'tournament';

export type BackgroundId = 'student' | 'barista' | 'comeback';

export interface AttributesState {
  intelligence: number;
  perception: number;
  composure: number;
  stamina: number;
  charisma: number;
}

export interface NeedsState {
  energy: number; // 0..100 (higher is better)
  hunger: number; // 0..100 (higher = more fed/satiated, 0 = starving)
  mood: number; // 0..100 (higher is calmer/happier)
  focus: number; // 0..100 (higher is sharper)
  tilt: number; // 0..100 (lower is better; 0 = cool-headed, 100 = tilted)
}

export interface SkillProgress {
  level: number;
  xp: number;
}

export interface TechniqueMastery {
  level: number;
  uses: number;
  xp: number;
}

export interface BuildLoadout {
  equippedTechniqueIds: string[];
  keystoneId: string | null;
  maxSlots: number;
  maxCapacity: number;
}

export interface LedgerEntry {
  id: string;
  timestampMs: number;
  kind:
    | 'initial_grant'
    | 'work_wage'
    | 'consumable_purchase'
    | 'equipment_order'
    | 'equipment_refund'
    | 'session_reserve'
    | 'session_settle';
  deltaCents: number;
  balanceAfterCents: number;
  referenceId: string;
  note: string;
}

export interface EconomyState {
  cashCents: number;
  committedCents: number;
  protectedLivingCents: number;
  ledger: LedgerEntry[];
  processedTxIds: string[];
}

export interface ActiveActivity {
  instanceId: string;
  activityId: string;
  category: ActivityCategory;
  startedAtMs: number;
  expectedEndAtMs: number;
  totalUnits: number;
  awardedUnits: number;
  snapshot: ActivitySnapshot;
}

export interface QueuedActivityItem {
  queueId: string;
  activityId: string;
  addedAtMs: number;
}

export interface ActivitySnapshot {
  attributes: AttributesState;
  installedEquipmentIds: Record<RoomSlotId, string>;
  buildLoadout: BuildLoadout;
  studyYieldMultiplier: number;
  fatigueMultiplier: number;
  recoveryMultiplier: number;
  focusRecoveryMultiplier: number;
  wageBonusCents: number;
}

export type DeliveryStatus = 'ordered' | 'in_transit' | 'delivered' | 'installed' | 'canceled';

export interface DeliveryOrder {
  orderId: string;
  itemId: string;
  slot: RoomSlotId;
  priceCents: number;
  orderedAtMs: number;
  dispatchAtMs: number;
  arrivalAtMs: number;
  status: DeliveryStatus;
  txId: string;
  refunded: boolean;
}

export interface Card {
  rank: number; // 2..14 (14 = Ace)
  suit: 's' | 'h' | 'd' | 'c';
}

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export type PokerActionType =
  | 'post_sb'
  | 'post_bb'
  | 'fold'
  | 'check'
  | 'call'
  | 'bet'
  | 'raise'
  | 'all_in'
  | 'uncalled_return'
  | 'win_pot';

export interface PokerSeatSnapshot {
  seatIndex: number;
  participantId: string;
  name: string;
  isHero: boolean;
  school: SchoolId;
  stackChips: number;
  startingStackChips: number;
  holeCards: [Card, Card] | null;
  folded: boolean;
  allIn: boolean;
  sittingOut: boolean;
  currentBetChips: number;
}

export interface PokerEventRecord {
  seq: number;
  handIndex: number;
  street: Street;
  actorId: string | null;
  actorName: string | null;
  action: PokerActionType | 'deal_hand' | 'deal_board' | 'hand_end';
  amountChips: number;
  potAfterChips: number;
  board: Card[];
  techniqueId?: string;
  techniqueReason?: string;
  simpleText: string;
  advancedText: string;
  revealedShowdownCards?: Record<string, [Card, Card]>;
  stacksAfter: Record<string, number>;
}

export interface PokerHandSummary {
  handIndex: number;
  buttonSeatIndex: number;
  heroHoleCards: [Card, Card] | null;
  board: Card[];
  heroNetChips: number;
  potTotalChips: number;
  wentToShowdown: boolean;
  winnerIds: string[];
  highlightedTechniques: { techniqueId: string; actorId: string; reason: string }[];
}

export interface PokerSessionResult {
  engineVersion: string;
  seed: string;
  venueId: string;
  format: TableFormat;
  environment: CompetitionEnvironment;
  accountingType: CompetitionAccountingType;
  handsPlayed: number;
  startingHeroChips: number;
  endingHeroChips: number;
  netChips: number;
  chipValueCents: number;
  rakeTotalChips: number;
  participants: {
    participantId: string;
    name: string;
    isHero: boolean;
    school: SchoolId;
    seatIndex: number;
    startingChips: number;
    endingChips: number;
  }[];
  hands: PokerHandSummary[];
  events: PokerEventRecord[];
  techniqueTriggers: { techniqueId: string; count: number; sampleReason: string }[];
  skillXpEarned: Partial<Record<SkillId, number>>;
  careerXpEarned: number;
  reputationDelta: number;
  needsDelta: Partial<NeedsState>;
}

export interface PendingCompetitionSession {
  sessionId: string;
  venueId: string;
  accountingType: CompetitionAccountingType;
  startedAtMs: number;
  expectedEndAtMs: number;
  committedBudgetCents: number;
  reserveTxId: string;
  seed: string;
  settled: boolean;
  result: PokerSessionResult;
}

export interface StoppedQueueNotice {
  activityId: string;
  reason: string;
  atMs: number;
}

export interface OfflineSummary {
  fromMs: number;
  toMs: number;
  clampedElapsedMs: number;
  completedActions: { activityId: string; unitsCompleted: number; cashEarnedCents: number; careerXp: number }[];
  deliveredItemIds: string[];
  stoppedQueueNotices?: StoppedQueueNotice[];
  acknowledged: boolean;
}

export interface StoryState {
  mentorIntroSeen: boolean;
  chapterIndex: number;
  claimedGoalIds: string[];
  completedSessionsCount: number;
  completedWorkShifts: number;
  completedStudySessions: number;
}

export interface SettingsState {
  locale: 'en';
  soundMuted: boolean;
  reducedMotion: boolean;
  advancedModeDefault: boolean;
}

export type FeatureId =
  | 'starter_work'
  | 'recovery_essentials'
  | 'study_desk'
  | 'room_shop'
  | 'poker_practice'
  | 'poker_cash'
  | 'character_stats'
  | 'tactical_build'
  | 'world_rivals'
  | 'activity_queue'
  | 'advanced_tracks';

export interface DiscoveryState {
  unlockedIds: FeatureId[];
  seenIds: FeatureId[];
  dismissedHintIds: string[];
  guidanceSkipped: boolean;
  migratedFromLegacyV1?: boolean;
}

export interface GameState {
  schemaVersion: typeof SAVE_SCHEMA_VERSION;
  createdAtMs: number;
  lastProcessedAtMs: number;
  backgroundId: BackgroundId;
  careerStarted: boolean;
  heroName: string;
  careerLevel: number;
  careerXp: number;
  unspentAttributePoints: number;
  talentPoints: number;
  reputation: number;
  attributes: AttributesState;
  needs: NeedsState;
  skills: Record<SkillId, SkillProgress>;
  techniqueMastery: Record<string, TechniqueMastery>;
  build: BuildLoadout;
  economy: EconomyState;
  ownedItemIds: string[];
  installedEquipment: Record<RoomSlotId, string>;
  deliveries: DeliveryOrder[];
  activeActivity: ActiveActivity | null;
  activityQueue: QueuedActivityItem[];
  stoppedQueueNotice?: StoppedQueueNotice | null;
  pendingCompetition: PendingCompetitionSession | null;
  lastCompletedCompetition: PokerSessionResult | null;
  matchHistory: PokerSessionResult[];
  story: StoryState;
  settings: SettingsState;
  offlineSummary: OfflineSummary | null;
  discovery?: DiscoveryState;
}
