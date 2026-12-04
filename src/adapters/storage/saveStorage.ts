import { SAVE_SCHEMA_VERSION, type GameState } from '../../core/types';

export interface SaveEnvelope {
  schemaVersion: number;
  savedAtMs: number;
  checksum: string;
  state: GameState;
}

export interface SaveStorageAdapter {
  load(): Promise<GameState | null>;
  save(state: GameState): Promise<void>;
  clear(): Promise<void>;
}

const PRIMARY_KEY = 'poker_life_save_v1';
const BACKUP_KEY = 'poker_life_backup_v1';
const IDB_NAME = 'poker_life_db';
const IDB_STORE = 'saves';

function computeChecksum(payload: string): string {
  let hash = 5381;
  for (let i = 0; i < payload.length; i++) {
    hash = ((hash << 5) + hash + payload.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16);
}

export function isValidGameState(candidate: unknown): candidate is GameState {
  if (!candidate || typeof candidate !== 'object') return false;
  const s = candidate as Partial<GameState>;
  if (typeof s.schemaVersion !== 'number') return false;
  if (!s.economy || typeof s.economy.cashCents !== 'number' || s.economy.cashCents < 0) {
    return false;
  }
  if (!s.attributes || !s.needs || !s.installedEquipment || !s.build || !s.skills) {
    return false;
  }
  if (!Array.isArray(s.ownedItemIds) || !Array.isArray(s.deliveries)) {
    return false;
  }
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

export function serializeSaveEnvelope(state: GameState): string {
  const stateJson = JSON.stringify(state);
  const envelope: SaveEnvelope = {
    schemaVersion: state.schemaVersion,
    savedAtMs: Date.now(),
    checksum: computeChecksum(stateJson),
    state,
  };
  return JSON.stringify(envelope);
}

export function parseSaveEnvelope(rawText: string | null): GameState | null {
  if (!rawText) return null;
  try {
    const parsed = JSON.parse(rawText) as Partial<SaveEnvelope>;
    if (!parsed || typeof parsed !== 'object' || !parsed.state || !parsed.checksum) {
      return null;
    }
    const stateJson = JSON.stringify(parsed.state);
    if (computeChecksum(stateJson) !== parsed.checksum) {
      return null;
    }
    return migrateGameState(parsed.state);
  } catch {
    return null;
  }
}

export class InMemoryStorageAdapter implements SaveStorageAdapter {
  private primary: string | null = null;
  private backup: string | null = null;

  async load(): Promise<GameState | null> {
    const primaryState = parseSaveEnvelope(this.primary);
    if (primaryState) return primaryState;
    return parseSaveEnvelope(this.backup);
  }

  async save(state: GameState): Promise<void> {
    if (!isValidGameState(state)) {
      throw new Error('Refusing to overwrite save with invalid state.');
    }
    const serialized = serializeSaveEnvelope(state);
    if (this.primary && parseSaveEnvelope(this.primary)) {
      this.backup = this.primary;
    }
    this.primary = serialized;
  }

  async clear(): Promise<void> {
    this.primary = null;
    this.backup = null;
  }

  corruptPrimaryForTest(): void {
    this.primary = '{"corrupt": true';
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

async function idbPut(key: string, value: string): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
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

export class BrowserSaveStorageAdapter implements SaveStorageAdapter {
  async load(): Promise<GameState | null> {
    const idbPrimary = await idbGet(PRIMARY_KEY);
    const parsedIdbPrimary = parseSaveEnvelope(idbPrimary);
    if (parsedIdbPrimary) return parsedIdbPrimary;

    try {
      const lsPrimary = localStorage.getItem(PRIMARY_KEY);
      const parsedLsPrimary = parseSaveEnvelope(lsPrimary);
      if (parsedLsPrimary) return parsedLsPrimary;
    } catch {
      // Ignore storage access restrictions
    }

    const idbBackup = await idbGet(BACKUP_KEY);
    const parsedIdbBackup = parseSaveEnvelope(idbBackup);
    if (parsedIdbBackup) return parsedIdbBackup;

    try {
      const lsBackup = localStorage.getItem(BACKUP_KEY);
      return parseSaveEnvelope(lsBackup);
    } catch {
      return null;
    }
  }

  async save(state: GameState): Promise<void> {
    if (!isValidGameState(state)) {
      return;
    }
    const serialized = serializeSaveEnvelope(state);
    try {
      const existing = localStorage.getItem(PRIMARY_KEY);
      if (existing && parseSaveEnvelope(existing)) {
        localStorage.setItem(BACKUP_KEY, existing);
        await idbPut(BACKUP_KEY, existing);
      }
      localStorage.setItem(PRIMARY_KEY, serialized);
    } catch {
      // Fall through to IDB
    }
    await idbPut(PRIMARY_KEY, serialized);
  }

  async clear(): Promise<void> {
    try {
      localStorage.removeItem(PRIMARY_KEY);
      localStorage.removeItem(BACKUP_KEY);
    } catch {
      // Ignore
    }
    await idbDelete(PRIMARY_KEY);
    await idbDelete(BACKUP_KEY);
  }
}
