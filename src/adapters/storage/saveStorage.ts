import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  STARTING_BACKGROUNDS,
  TECHNIQUES_CATALOG,
  VENUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { FEATURE_REGISTRY, syncDiscoveryState } from '../../core/discovery/discovery';
import {
  SAVE_SCHEMA_VERSION,
  type AttributeId,
  type GameState,
  type RoomSlotId,
  type SkillId,
} from '../../core/types';

export interface SaveEnvelope {
  schemaVersion: number;
  saveRevision: number;
  savedAtMs: number;
  checksum: string;
  state: GameState;
}

export interface SaveLoadResult {
  state: GameState | null;
  revision: number;
  source: 'idb_primary' | 'ls_primary' | 'idb_backup' | 'ls_backup' | 'memory' | 'none';
  recoveredFromBackup: boolean;
  futureSchemaDetected: boolean;
  error?: string;
}

export interface SaveWriteOptions {
  tabId?: string;
  expectedRevision?: number;
  forceTakeover?: boolean;
}

export interface ClearSaveOptions {
  forceClearFutureSchema?: boolean;
}

export class SaveConflictError extends Error {
  readonly remoteRevision: number;
  readonly expectedRevision: number;
  readonly holderTabId?: string;

  constructor(message: string, remoteRevision: number, expectedRevision: number, holderTabId?: string) {
    super(message);
    this.name = 'SaveConflictError';
    this.remoteRevision = remoteRevision;
    this.expectedRevision = expectedRevision;
    this.holderTabId = holderTabId;
  }
}

export class FutureSchemaError extends Error {
  constructor(message = 'Saved career was created by a newer version of Poker Life.') {
    super(message);
    this.name = 'FutureSchemaError';
  }
}

export interface SaveWriteResult {
  ok: boolean;
  revision: number;
  error?: string;
}

export interface SaveStorageAdapter {
  load(): Promise<GameState | null>;
  loadDetailed?(): Promise<SaveLoadResult>;
  save(state: GameState, options?: SaveWriteOptions): Promise<void>;
  clear(options?: ClearSaveOptions): Promise<void>;
  getKnownRevision?(): number;
  acquireLease?(tabId: string, force?: boolean): boolean;
  releaseLease?(tabId: string): void;
}

const PRIMARY_KEY = 'poker_life_save_v1';
const BACKUP_KEY = 'poker_life_backup_v1';
export const WRITER_LEASE_KEY = 'poker_life_writer_lease_v1';
const WRITER_LEASE_TTL_MS = 12_000;
const IDB_NAME = 'poker_life_db';
const IDB_STORE = 'saves';

export interface WriterLeaseRecord {
  tabId: string;
  expiresAtMs: number;
  updatedAtMs: number;
}

export function readWriterLease(): WriterLeaseRecord | null {
  try {
    const raw = localStorage.getItem(WRITER_LEASE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WriterLeaseRecord>;
    if (
      typeof parsed.tabId === 'string' &&
      typeof parsed.expiresAtMs === 'number' &&
      Number.isFinite(parsed.expiresAtMs)
    ) {
      return {
        tabId: parsed.tabId,
        expiresAtMs: parsed.expiresAtMs,
        updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : parsed.expiresAtMs,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function acquireWriterLease(tabId: string, force = false, nowMs = Date.now()): boolean {
  try {
    const current = readWriterLease();
    if (!force && current && current.tabId !== tabId && current.expiresAtMs > nowMs) {
      return false;
    }
    const next: WriterLeaseRecord = {
      tabId,
      updatedAtMs: nowMs,
      expiresAtMs: nowMs + WRITER_LEASE_TTL_MS,
    };
    localStorage.setItem(WRITER_LEASE_KEY, JSON.stringify(next));
    return true;
  } catch {
    // If localStorage is blocked (e.g. strict private mode), do not hard-fail single tab
    return true;
  }
}

export function releaseWriterLease(tabId: string): void {
  try {
    const current = readWriterLease();
    if (current && current.tabId === tabId) {
      localStorage.removeItem(WRITER_LEASE_KEY);
    }
  } catch {
    // Ignore storage errors on unload
  }
}

const REQUIRED_ATTRIBUTES: AttributeId[] = [
  'intelligence',
  'perception',
  'composure',
  'stamina',
  'charisma',
];
const REQUIRED_SKILLS: SkillId[] = [
  'study_craft',
  'table_reads',
  'bankroll_discipline',
  'pressure_play',
  'live_presence',
  'endurance',
];
const REQUIRED_SLOTS: RoomSlotId[] = ['bed', 'desk', 'chair', 'computer', 'decor'];
const VALID_DELIVERY_STATUSES = new Set([
  'ordered',
  'in_transit',
  'delivered',
  'installed',
  'canceled',
]);

function isFiniteInt(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n);
}

function isFiniteNonNegInt(n: unknown): n is number {
  return isFiniteInt(n) && n >= 0;
}

function isBoundedNeed(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;
}

function computeChecksum(payload: string): string {
  let hash = 5381;
  for (let i = 0; i < payload.length; i++) {
    hash = ((hash << 5) + hash + payload.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16);
}

/**
 * Deep structural & semantic validation of GameState before load or save.
 */
export function isValidGameState(candidate: unknown): candidate is GameState {
  if (!candidate || typeof candidate !== 'object') return false;
  const s = candidate as Partial<GameState>;

  if (!isFiniteInt(s.schemaVersion) || s.schemaVersion < 1) return false;
  if (typeof s.createdAtMs !== 'number' || !Number.isFinite(s.createdAtMs)) return false;
  if (typeof s.lastProcessedAtMs !== 'number' || !Number.isFinite(s.lastProcessedAtMs)) return false;
  if (!s.backgroundId || !(s.backgroundId in STARTING_BACKGROUNDS)) return false;
  if (typeof s.careerStarted !== 'boolean') return false;
  if (typeof s.heroName !== 'string') return false;
  if (!isFiniteInt(s.careerLevel) || s.careerLevel < 1) return false;
  if (!isFiniteNonNegInt(s.careerXp)) return false;
  if (!isFiniteNonNegInt(s.unspentAttributePoints)) return false;
  if (!isFiniteNonNegInt(s.reputation)) return false;

  // Economy validation
  if (!s.economy || typeof s.economy !== 'object') return false;
  if (!isFiniteNonNegInt(s.economy.cashCents)) return false;
  if (!isFiniteNonNegInt(s.economy.committedCents)) return false;
  if (!isFiniteNonNegInt(s.economy.protectedLivingCents)) return false;
  if (!Array.isArray(s.economy.ledger) || !Array.isArray(s.economy.processedTxIds)) return false;

  // Attributes validation
  if (!s.attributes || typeof s.attributes !== 'object') return false;
  for (const attr of REQUIRED_ATTRIBUTES) {
    const val = s.attributes[attr];
    if (!isFiniteInt(val) || val < 1) return false;
  }

  // Needs validation
  if (!s.needs || typeof s.needs !== 'object') return false;
  if (
    !isBoundedNeed(s.needs.energy) ||
    !isBoundedNeed(s.needs.hunger) ||
    !isBoundedNeed(s.needs.mood) ||
    !isBoundedNeed(s.needs.focus) ||
    !isBoundedNeed(s.needs.tilt)
  ) {
    return false;
  }

  // Skills validation
  if (!s.skills || typeof s.skills !== 'object') return false;
  for (const skill of REQUIRED_SKILLS) {
    const entry = s.skills[skill];
    if (!entry || !isFiniteInt(entry.level) || entry.level < 1 || !isFiniteNonNegInt(entry.xp)) {
      return false;
    }
  }

  // Equipment & Owned items
  if (!s.installedEquipment || typeof s.installedEquipment !== 'object') return false;
  for (const slot of REQUIRED_SLOTS) {
    const itemId = s.installedEquipment[slot];
    const def = typeof itemId === 'string' ? EQUIPMENT_CATALOG[itemId] : undefined;
    if (!def || def.slot !== slot) return false;
  }
  if (!Array.isArray(s.ownedItemIds)) return false;
  for (const itemId of s.ownedItemIds) {
    if (typeof itemId !== 'string' || !EQUIPMENT_CATALOG[itemId]) return false;
  }

  // Build loadout
  if (!s.build || typeof s.build !== 'object') return false;
  if (!Array.isArray(s.build.equippedTechniqueIds)) return false;
  for (const techId of s.build.equippedTechniqueIds) {
    if (typeof techId !== 'string' || !TECHNIQUES_CATALOG[techId]) return false;
  }
  if (!isFiniteInt(s.build.maxSlots) || s.build.maxSlots < 1) return false;
  if (!isFiniteInt(s.build.maxCapacity) || s.build.maxCapacity < 1) return false;

  // Deliveries
  if (!Array.isArray(s.deliveries)) return false;
  for (const d of s.deliveries) {
    if (!d || typeof d !== 'object') return false;
    if (typeof d.orderId !== 'string' || !EQUIPMENT_CATALOG[d.itemId]) return false;
    if (!VALID_DELIVERY_STATUSES.has(d.status)) return false;
    if (!isFiniteNonNegInt(d.priceCents)) return false;
    if (
      !Number.isFinite(d.orderedAtMs) ||
      !Number.isFinite(d.dispatchAtMs) ||
      !Number.isFinite(d.arrivalAtMs)
    ) {
      return false;
    }
  }

  // Active activity & queue
  if (s.activeActivity !== null && s.activeActivity !== undefined) {
    const a = s.activeActivity;
    if (
      typeof a !== 'object' ||
      !ACTIVITIES_CATALOG[a.activityId] ||
      !Number.isFinite(a.startedAtMs) ||
      !Number.isFinite(a.expectedEndAtMs) ||
      a.expectedEndAtMs < a.startedAtMs ||
      !isFiniteInt(a.totalUnits) ||
      a.totalUnits <= 0 ||
      !isFiniteNonNegInt(a.awardedUnits) ||
      a.awardedUnits > a.totalUnits ||
      !a.snapshot
    ) {
      return false;
    }
  }
  if (!Array.isArray(s.activityQueue)) return false;
  for (const q of s.activityQueue) {
    if (!q || typeof q !== 'object' || !ACTIVITIES_CATALOG[q.activityId] || !Number.isFinite(q.addedAtMs)) {
      return false;
    }
  }

  // Pending competition
  if (s.pendingCompetition !== null && s.pendingCompetition !== undefined) {
    const p = s.pendingCompetition;
    if (
      typeof p !== 'object' ||
      !VENUES_CATALOG[p.venueId] ||
      !Number.isFinite(p.startedAtMs) ||
      !Number.isFinite(p.expectedEndAtMs) ||
      !isFiniteNonNegInt(p.committedBudgetCents) ||
      !p.result
    ) {
      return false;
    }
  }

  // Story & Settings
  if (!s.story || typeof s.story !== 'object' || !Array.isArray(s.story.claimedGoalIds)) return false;
  if (!s.settings || typeof s.settings !== 'object') return false;
  if (!Array.isArray(s.matchHistory)) return false;

  // Optional progressive discovery state (absent on legacy G01/G02 v1 saves)
  if (s.discovery !== undefined) {
    const d = s.discovery;
    if (
      !d ||
      typeof d !== 'object' ||
      !Array.isArray(d.unlockedIds) ||
      !Array.isArray(d.seenIds) ||
      !Array.isArray(d.dismissedHintIds) ||
      typeof d.guidanceSkipped !== 'boolean'
    ) {
      return false;
    }
    for (const id of d.unlockedIds) {
      if (typeof id !== 'string' || !(id in FEATURE_REGISTRY)) return false;
    }
    for (const id of d.seenIds) {
      if (typeof id !== 'string' || !(id in FEATURE_REGISTRY)) return false;
    }
    for (const hintId of d.dismissedHintIds) {
      if (typeof hintId !== 'string') return false;
    }
  }

  return true;
}

export function migrateGameState(raw: unknown): GameState | null {
  if (!isValidGameState(raw)) {
    return null;
  }
  if (raw.schemaVersion === SAVE_SCHEMA_VERSION) {
    return {
      ...raw,
      discovery: syncDiscoveryState(raw),
    };
  }
  // Future migrations go here cleanly by schemaVersion step.
  return null;
}

export function serializeSaveEnvelope(state: GameState, saveRevision = 1): string {
  const stateJson = JSON.stringify(state);
  const envelope: SaveEnvelope = {
    schemaVersion: state.schemaVersion,
    saveRevision,
    savedAtMs: Date.now(),
    checksum: computeChecksum(stateJson),
    state,
  };
  return JSON.stringify(envelope);
}

export interface ParsedEnvelopeMeta {
  state: GameState;
  saveRevision: number;
  savedAtMs: number;
}

export function parseSaveEnvelopeMeta(
  rawText: string | null,
): { meta: ParsedEnvelopeMeta | null; futureSchema: boolean } {
  if (!rawText) return { meta: null, futureSchema: false };
  try {
    const parsed = JSON.parse(rawText) as Partial<SaveEnvelope>;
    if (!parsed || typeof parsed !== 'object' || !parsed.state || !parsed.checksum) {
      return { meta: null, futureSchema: false };
    }
    const rawVersion =
      typeof parsed.schemaVersion === 'number'
        ? parsed.schemaVersion
        : typeof (parsed.state as Partial<GameState>).schemaVersion === 'number'
          ? (parsed.state as Partial<GameState>).schemaVersion!
          : 0;
    if (rawVersion > SAVE_SCHEMA_VERSION) {
      return { meta: null, futureSchema: true };
    }
    const stateJson = JSON.stringify(parsed.state);
    if (computeChecksum(stateJson) !== parsed.checksum) {
      return { meta: null, futureSchema: false };
    }
    const migrated = migrateGameState(parsed.state);
    if (!migrated) {
      return { meta: null, futureSchema: false };
    }
    const saveRevision =
      typeof parsed.saveRevision === 'number' && Number.isSafeInteger(parsed.saveRevision)
        ? parsed.saveRevision
        : 0;
    const savedAtMs =
      typeof parsed.savedAtMs === 'number' && Number.isFinite(parsed.savedAtMs)
        ? parsed.savedAtMs
        : migrated.lastProcessedAtMs;
    return {
      meta: { state: migrated, saveRevision, savedAtMs },
      futureSchema: false,
    };
  } catch {
    return { meta: null, futureSchema: false };
  }
}

export function parseSaveEnvelope(rawText: string | null): GameState | null {
  return parseSaveEnvelopeMeta(rawText).meta?.state ?? null;
}

function isCandidateNewer(a: ParsedEnvelopeMeta, b: ParsedEnvelopeMeta): boolean {
  if (a.saveRevision !== b.saveRevision) return a.saveRevision > b.saveRevision;
  if (a.savedAtMs !== b.savedAtMs) return a.savedAtMs > b.savedAtMs;
  return a.state.lastProcessedAtMs > b.state.lastProcessedAtMs;
}

/**
 * Shared in-memory backing store so tests can simulate two concurrent browser tabs
 * contending over the same primary/backup save & single-writer lease.
 */
export interface SharedInMemoryBacking {
  primary: string | null;
  backup: string | null;
  lease: WriterLeaseRecord | null;
}

export function createSharedInMemoryBacking(): SharedInMemoryBacking {
  return { primary: null, backup: null, lease: null };
}

export class InMemoryStorageAdapter implements SaveStorageAdapter {
  private readonly backing: SharedInMemoryBacking;
  private knownRevision = 0;

  constructor(backing?: SharedInMemoryBacking) {
    this.backing = backing ?? createSharedInMemoryBacking();
  }

  getKnownRevision(): number {
    return this.knownRevision;
  }

  acquireLease(tabId: string, force = false): boolean {
    const nowMs = Date.now();
    const cur = this.backing.lease;
    if (!force && cur && cur.tabId !== tabId && cur.expiresAtMs > nowMs) {
      return false;
    }
    this.backing.lease = {
      tabId,
      updatedAtMs: nowMs,
      expiresAtMs: nowMs + WRITER_LEASE_TTL_MS,
    };
    return true;
  }

  releaseLease(tabId: string): void {
    if (this.backing.lease?.tabId === tabId) {
      this.backing.lease = null;
    }
  }

  async loadDetailed(): Promise<SaveLoadResult> {
    const result = selectBestSaveCandidate([
      { source: 'memory', isBackup: false, raw: this.backing.primary },
      { source: 'memory', isBackup: true, raw: this.backing.backup },
    ]);
    if (result.state) {
      this.knownRevision = Math.max(this.knownRevision, result.revision);
    }
    return result;
  }

  async load(): Promise<GameState | null> {
    return (await this.loadDetailed()).state;
  }

  async save(state: GameState, options?: SaveWriteOptions): Promise<void> {
    if (!isValidGameState(state)) {
      throw new Error('Refusing to overwrite save with invalid state.');
    }

    const current = selectBestSaveCandidate([
      { source: 'memory', isBackup: false, raw: this.backing.primary },
      { source: 'memory', isBackup: true, raw: this.backing.backup },
    ]);
    if (current.futureSchemaDetected) {
      throw new FutureSchemaError();
    }

    const expectedRevision = options?.expectedRevision ?? this.knownRevision;
    const remoteRevision = current.revision;
    const nowMs = Date.now();

    if (options?.tabId && !options.forceTakeover) {
      const lease = this.backing.lease;
      if (lease && lease.tabId !== options.tabId && lease.expiresAtMs > nowMs) {
        throw new SaveConflictError(
          'Another tab holds the active save writer lease.',
          remoteRevision,
          expectedRevision,
          lease.tabId,
        );
      }
    }

    if (!options?.forceTakeover && remoteRevision > expectedRevision) {
      throw new SaveConflictError(
        `Remote save revision (${remoteRevision}) is newer than local (${expectedRevision}).`,
        remoteRevision,
        expectedRevision,
      );
    }

    if (options?.tabId) {
      this.acquireLease(options.tabId, Boolean(options.forceTakeover));
    }

    const nextRevision = Math.max(this.knownRevision, remoteRevision) + 1;
    const serialized = serializeSaveEnvelope(state, nextRevision);
    if (this.backing.primary && parseSaveEnvelope(this.backing.primary)) {
      this.backing.backup = this.backing.primary;
    }
    this.backing.primary = serialized;
    this.knownRevision = nextRevision;
  }

  async clear(options?: ClearSaveOptions): Promise<void> {
    const current = selectBestSaveCandidate([
      { source: 'memory', isBackup: false, raw: this.backing.primary },
      { source: 'memory', isBackup: true, raw: this.backing.backup },
    ]);
    if (current.futureSchemaDetected && !options?.forceClearFutureSchema) {
      throw new FutureSchemaError(
        'Refusing to clear save created by a newer version without explicit confirmation.',
      );
    }
    this.backing.primary = null;
    this.backing.backup = null;
    this.backing.lease = null;
    this.knownRevision = 0;
  }

  corruptPrimaryForTest(): void {
    this.backing.primary = '{"corrupt": true';
  }

  injectRawPrimaryForTest(raw: string): void {
    this.backing.primary = raw;
  }

  injectRawBackupForTest(raw: string): void {
    this.backing.backup = raw;
  }
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: string, value: string): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Resolves the newest valid save across IndexedDB and localStorage primaries & backups
 * using monotonic (saveRevision, savedAtMs, lastProcessedAtMs) ordering.
 *
 * CRITICAL SAFETY INVARIANT:
 * If ANY candidate (IDB or localStorage, primary or backup) contains a future schemaVersion
 * (> SAVE_SCHEMA_VERSION), this function MUST refuse loading older v1 candidates and return
 * { state: null, futureSchemaDetected: true } so an older app build can NEVER silently overwrite
 * or downgrade newer career progress.
 */
export function selectBestSaveCandidate(candidates: {
  source: SaveLoadResult['source'];
  isBackup: boolean;
  raw: string | null;
}[]): SaveLoadResult {
  let futureSchemaDetected = false;
  let bestPrimary: { meta: ParsedEnvelopeMeta; source: SaveLoadResult['source'] } | null = null;
  let bestBackup: { meta: ParsedEnvelopeMeta; source: SaveLoadResult['source'] } | null = null;

  for (const c of candidates) {
    const parsed = parseSaveEnvelopeMeta(c.raw);
    if (parsed.futureSchema) {
      futureSchemaDetected = true;
      continue;
    }
    if (!parsed.meta) continue;
    if (!c.isBackup) {
      if (!bestPrimary || isCandidateNewer(parsed.meta, bestPrimary.meta)) {
        bestPrimary = { meta: parsed.meta, source: c.source };
      }
    } else if (!bestBackup || isCandidateNewer(parsed.meta, bestBackup.meta)) {
      bestBackup = { meta: parsed.meta, source: c.source };
    }
  }

  if (futureSchemaDetected) {
    return {
      state: null,
      revision: 0,
      source: 'none',
      recoveredFromBackup: false,
      futureSchemaDetected: true,
      error: 'Saved career was created by a newer version of Poker Life.',
    };
  }

  if (bestPrimary) {
    return {
      state: bestPrimary.meta.state,
      revision: bestPrimary.meta.saveRevision,
      source: bestPrimary.source,
      recoveredFromBackup: false,
      futureSchemaDetected: false,
    };
  }
  if (bestBackup) {
    return {
      state: bestBackup.meta.state,
      revision: bestBackup.meta.saveRevision,
      source: bestBackup.source,
      recoveredFromBackup: true,
      futureSchemaDetected: false,
    };
  }
  return {
    state: null,
    revision: 0,
    source: 'none',
    recoveredFromBackup: false,
    futureSchemaDetected: false,
  };
}

export class BrowserSaveStorageAdapter implements SaveStorageAdapter {
  private lastRevision = 0;
  private writeQueue: Promise<void> = Promise.resolve();
  private lastPrimaryRaw: string | null = null;

  getKnownRevision(): number {
    return this.lastRevision;
  }

  acquireLease(tabId: string, force = false): boolean {
    return acquireWriterLease(tabId, force);
  }

  releaseLease(tabId: string): void {
    releaseWriterLease(tabId);
  }

  private async readAllRaw(): Promise<{
    idbPrimary: string | null;
    idbBackup: string | null;
    lsPrimary: string | null;
    lsBackup: string | null;
  }> {
    const [idbPrimary, idbBackup] = await Promise.all([
      idbGet(PRIMARY_KEY),
      idbGet(BACKUP_KEY),
    ]);

    let lsPrimary: string | null = null;
    let lsBackup: string | null = null;
    try {
      lsPrimary = localStorage.getItem(PRIMARY_KEY);
      lsBackup = localStorage.getItem(BACKUP_KEY);
    } catch {
      // Storage blocked in private mode; rely on IDB
    }
    return { idbPrimary, idbBackup, lsPrimary, lsBackup };
  }

  async loadDetailed(): Promise<SaveLoadResult> {
    const { idbPrimary, idbBackup, lsPrimary, lsBackup } = await this.readAllRaw();

    const result = selectBestSaveCandidate([
      { source: 'idb_primary', isBackup: false, raw: idbPrimary },
      { source: 'ls_primary', isBackup: false, raw: lsPrimary },
      { source: 'idb_backup', isBackup: true, raw: idbBackup },
      { source: 'ls_backup', isBackup: true, raw: lsBackup },
    ]);

    if (result.state) {
      this.lastRevision = Math.max(this.lastRevision, result.revision);
      this.lastPrimaryRaw =
        result.source === 'idb_primary'
          ? idbPrimary
          : result.source === 'ls_primary'
            ? lsPrimary
            : result.source === 'idb_backup'
              ? idbBackup
              : lsBackup;
    }

    return result;
  }

  async load(): Promise<GameState | null> {
    return (await this.loadDetailed()).state;
  }

  async save(state: GameState, options?: SaveWriteOptions): Promise<void> {
    if (!isValidGameState(state)) {
      throw new Error('Refusing to overwrite save with invalid state.');
    }

    // Serialize concurrent writes so backup/primary never interleave
    const task = this.writeQueue.then(async () => {
      // Write-time transactional check across IDB + localStorage + writer lease
      const { idbPrimary, idbBackup, lsPrimary, lsBackup } = await this.readAllRaw();
      const latest = selectBestSaveCandidate([
        { source: 'idb_primary', isBackup: false, raw: idbPrimary },
        { source: 'ls_primary', isBackup: false, raw: lsPrimary },
        { source: 'idb_backup', isBackup: true, raw: idbBackup },
        { source: 'ls_backup', isBackup: true, raw: lsBackup },
      ]);

      if (latest.futureSchemaDetected) {
        throw new FutureSchemaError();
      }

      const expectedRevision = options?.expectedRevision ?? this.lastRevision;
      const remoteRevision = latest.revision;

      if (options?.tabId && !options.forceTakeover) {
        const lease = readWriterLease();
        if (lease && lease.tabId !== options.tabId && lease.expiresAtMs > Date.now()) {
          throw new SaveConflictError(
            'Another browser tab holds the active save writer lease.',
            remoteRevision,
            expectedRevision,
            lease.tabId,
          );
        }
      }

      if (!options?.forceTakeover && remoteRevision > expectedRevision) {
        throw new SaveConflictError(
          `Another browser tab saved a newer revision (${remoteRevision} > ${expectedRevision}).`,
          remoteRevision,
          expectedRevision,
        );
      }

      if (options?.tabId) {
        acquireWriterLease(options.tabId, Boolean(options.forceTakeover));
      }

      const nextRevision = Math.max(this.lastRevision, remoteRevision) + 1;
      const serialized = serializeSaveEnvelope(state, nextRevision);

      let lsWritten = false;
      try {
        const backupCandidate =
          lsPrimary && parseSaveEnvelope(lsPrimary)
            ? lsPrimary
            : this.lastPrimaryRaw && parseSaveEnvelope(this.lastPrimaryRaw)
              ? this.lastPrimaryRaw
              : null;

        if (backupCandidate) {
          localStorage.setItem(BACKUP_KEY, backupCandidate);
          await idbPut(BACKUP_KEY, backupCandidate);
        }
        localStorage.setItem(PRIMARY_KEY, serialized);
        lsWritten = true;
      } catch {
        lsWritten = false;
      }

      const idbWritten = await idbPut(PRIMARY_KEY, serialized);
      if (lsWritten || idbWritten) {
        this.lastRevision = nextRevision;
        this.lastPrimaryRaw = serialized;
      } else {
        throw new Error('Local browser storage is unavailable or full.');
      }
    });

    this.writeQueue = task.catch(() => {});
    return task;
  }

  async clear(options?: ClearSaveOptions): Promise<void> {
    const task = this.writeQueue.then(async () => {
      const { idbPrimary, idbBackup, lsPrimary, lsBackup } = await this.readAllRaw();
      const latest = selectBestSaveCandidate([
        { source: 'idb_primary', isBackup: false, raw: idbPrimary },
        { source: 'ls_primary', isBackup: false, raw: lsPrimary },
        { source: 'idb_backup', isBackup: true, raw: idbBackup },
        { source: 'ls_backup', isBackup: true, raw: lsBackup },
      ]);
      if (latest.futureSchemaDetected && !options?.forceClearFutureSchema) {
        throw new FutureSchemaError(
          'Refusing to clear save created by a newer version without explicit confirmation.',
        );
      }

      this.lastRevision = 0;
      this.lastPrimaryRaw = null;
      try {
        localStorage.removeItem(PRIMARY_KEY);
        localStorage.removeItem(BACKUP_KEY);
        localStorage.removeItem(WRITER_LEASE_KEY);
      } catch {
        // Ignore
      }
      await idbDelete(PRIMARY_KEY);
      await idbDelete(BACKUP_KEY);
    });
    this.writeQueue = task.catch(() => {});
    return task;
  }
}
