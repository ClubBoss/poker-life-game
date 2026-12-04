/**
 * Local-only anonymous UX & onboarding diagnostic event log.
 * - Zero network requests, zero user accounts, zero external telemetry.
 * - Uses injected Clock timestamps (never conflates wall time with accelerated sim runs).
 * - Capped ring buffer (MAX_EVENTS = 100) stored locally under `poker_life_diag_v1`.
 */

export type DiagnosticEventType =
  | 'actionable_home_rendered'
  | 'first_action_started'
  | 'first_action_completed'
  | 'first_reward_received'
  | 'hint_dismissed'
  | 'feature_introduced'
  | 'feature_opened'
  | 'first_practice_started'
  | 'first_cash_started'
  | 'idle_gap_recorded';

export interface DiagnosticEvent {
  type: DiagnosticEventType;
  timestampMs: number;
  sessionId: string;
  detail?: string;
  valueMs?: number;
}

export const DIAGNOSTICS_STORAGE_KEY = 'poker_life_diag_v1';
export const DIAGNOSTICS_MAX_EVENTS = 100;

export interface LocalDiagnosticsSink {
  record(type: DiagnosticEventType, timestampMs: number, detail?: string, valueMs?: number): void;
  getEvents(): DiagnosticEvent[];
  clear(): void;
}

export class LocalDiagnosticsAdapter implements LocalDiagnosticsSink {
  private readonly sessionId: string;
  private readonly persistToLocalStorage: boolean;
  private events: DiagnosticEvent[] = [];
  private onceFlags = new Set<string>();

  constructor(options?: { sessionId?: string; persistToLocalStorage?: boolean }) {
    this.sessionId =
      options?.sessionId ?? `sess_${Math.random().toString(36).slice(2, 8)}`;
    this.persistToLocalStorage = options?.persistToLocalStorage ?? true;
    if (this.persistToLocalStorage) {
      this.events = this.readStored();
    }
  }

  private readStored(): DiagnosticEvent[] {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(DIAGNOSTICS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-DIAGNOSTICS_MAX_EVENTS) : [];
    } catch {
      return [];
    }
  }

  private flush(): void {
    if (!this.persistToLocalStorage || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(
        DIAGNOSTICS_STORAGE_KEY,
        JSON.stringify(this.events.slice(-DIAGNOSTICS_MAX_EVENTS)),
      );
    } catch {
      // Never throw or disrupt gameplay if localStorage quota is constrained
    }
  }

  record(
    type: DiagnosticEventType,
    timestampMs: number,
    detail?: string,
    valueMs?: number,
  ): void {
    if (!Number.isFinite(timestampMs)) return;
    const isOnceType =
      type === 'actionable_home_rendered' ||
      type === 'first_action_started' ||
      type === 'first_action_completed' ||
      type === 'first_reward_received' ||
      type === 'first_practice_started' ||
      type === 'first_cash_started';

    const dedupeKey = isOnceType ? `${this.sessionId}:${type}` : detail ? `${this.sessionId}:${type}:${detail}` : null;
    if (isOnceType && dedupeKey && this.onceFlags.has(dedupeKey)) {
      return;
    }
    if (dedupeKey && isOnceType) {
      this.onceFlags.add(dedupeKey);
    }

    const entry: DiagnosticEvent = {
      type,
      timestampMs: Math.floor(timestampMs),
      sessionId: this.sessionId,
      ...(detail ? { detail } : {}),
      ...(typeof valueMs === 'number' && Number.isFinite(valueMs)
        ? { valueMs: Math.max(0, Math.round(valueMs)) }
        : {}),
    };

    this.events.push(entry);
    if (this.events.length > DIAGNOSTICS_MAX_EVENTS) {
      this.events = this.events.slice(-DIAGNOSTICS_MAX_EVENTS);
    }
    this.flush();
  }

  getEvents(): DiagnosticEvent[] {
    return [...this.events];
  }

  clear(): void {
    this.events = [];
    this.onceFlags.clear();
    if (this.persistToLocalStorage && typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(DIAGNOSTICS_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }
}

export const localDiagnostics = new LocalDiagnosticsAdapter();
