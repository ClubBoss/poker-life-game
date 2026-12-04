import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  STARTING_BACKGROUNDS,
  TECHNIQUES_CATALOG,
  VENUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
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

export interface SaveWriteResult {
  ok: boolean;
  revision: number;
  error?: string;
}

export interface SaveStorageAdapter {
  load(): Promise<GameState | null>;
  loadDetailed?(): Promise<SaveLoadResult>;
  save(state: GameState): Promise<void>;
  clear(): Promise<void>;
}

const PRIMARY_KEY = 'poker_life_save_v1';
const BACKUP_KEY = 'poker_life_backup_v1';
const IDB_NAME = 'poker_life_db';
const IDB_STORE = 'saves';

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
  return typeof n === 'number' && Number.isFinite(n) && Number.isInteger(n);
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

  return true;
}

export function migrateGameState(raw: unknown): GameState | null {
  if (!isValidGameState(raw)) {
    return null;
  }
  if (raw.schemaVersion === SAVE_SCHEMA_VERSION) {
    return raw;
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
      typeof parsed.saveRevision === 'number' && Number.isFinite(parsed.saveRevision)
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

export class InMemoryStorageAdapter implements SaveStorageAdapter {
  private primary: string | null = null;
  private backup: string | null = null;
  private revision = 0;

  async loadDetailed(): Promise<SaveLoadResult> {
    const p = parseSaveEnvelopeMeta(this.primary);
    const b = parseSaveEnvelopeMeta(this.backup);
    if (p.futureSchema || b.futureSchema) {
      return {
        state: null,
        revision: 0,
        source: 'none',
        recoveredFromBackup: false,
        futureSchemaDetected: true,
        error: 'Saved career was created by a newer version of the game.',
      };
    }
    if (p.meta) {
      this.revision = Math.max(this.revision, p.meta.saveRevision);
      return {
        state: p.meta.state,
        revision: p.meta.saveRevision,
        source: 'memory',
        recoveredFromBackup: false,
        futureSchemaDetected: false,
      };
    }
    if (b.meta) {
      this.revision = Math.max(this.revision, b.meta.saveRevision);
      return {
        state: b.meta.state,
        revision: b.meta.saveRevision,
        source: 'memory',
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

  async load(): Promise<GameState | null> {
    return (await this.loadDetailed()).state;
  }

  async save(state: GameState): Promise<void> {
    if (!isValidGameState(state)) {
      throw new Error('Refusing to overwrite save with invalid state.');
    }
    this.revision += 1;
    const serialized = serializeSaveEnvelope(state, this.revision);
    if (this.primary && parseSaveEnvelope(this.primary)) {
      this.backup = this.primary;
    }
    this.primary = serialized;
  }

  async clear(): Promise<void> {
    this.primary = null;
    this.backup = null;
    this.revision = 0;
  }

  corruptPrimaryForTest(): void {
    this.primary = '{"corrupt": true';
  }

  injectRawPrimaryForTest(raw: string): void {
    this.primary = raw;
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

  if (bestPrimary) {
    return {
      state: bestPrimary.meta.state,
      revision: bestPrimary.meta.saveRevision,
      source: bestPrimary.source,
      recoveredFromBackup: false,
      futureSchemaDetected,
    };
  }
  if (bestBackup) {
    return {
      state: bestBackup.meta.state,
      revision: bestBackup.meta.saveRevision,
      source: bestBackup.source,
      recoveredFromBackup: true,
      futureSchemaDetected,
    };
  }
  return {
    state: null,
    revision: 0,
    source: 'none',
    recoveredFromBackup: false,
    futureSchemaDetected,
    error: futureSchemaDetected
      ? 'Saved career was created by a newer version of Poker Life.'
      : undefined,
  };
}

export class BrowserSaveStorageAdapter implements SaveStorageAdapter {
  private lastRevision = 0;
  private writeQueue: Promise<void> = Promise.resolve();
  private lastPrimaryRaw: string | null = null;

  async loadDetailed(): Promise<SaveLoadResult> {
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

  async save(state: GameState): Promise<void> {
    if (!isValidGameState(state)) {
      throw new Error('Refusing to overwrite save with invalid state.');
    }

    // Serialize concurrent writes so backup/primary never interleave
    const task = this.writeQueue.then(async () => {
      this.lastRevision += 1;
      const serialized = serializeSaveEnvelope(state, this.lastRevision);

      let lsWritten = false;
      try {
        const existingLs = localStorage.getItem(PRIMARY_KEY);
        const backupCandidate =
          existingLs && parseSaveEnvelope(existingLs)
            ? existingLs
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
        this.lastPrimaryRaw = serialized;
      } else {
        throw new Error('Local browser storage is unavailable or full.');
      }
    });

    this.writeQueue = task.catch(() => {});
    return task;
  }

  async clear(): Promise<void> {
    const task = this.writeQueue.then(async () => {
      this.lastRevision = 0;
      this.lastPrimaryRaw = null;
      try {
        localStorage.removeItem(PRIMARY_KEY);
        localStorage.removeItem(BACKUP_KEY);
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
