import type { ActivityCategory, Card, RoomSlotId, SchoolId } from '../../core/types';

export type RoomHotspotId = 'desk' | 'bed' | 'computer' | 'door' | 'decor' | 'hero';
export type RoomCameraMode = 'room' | 'follow';

export interface RoomViewModel {
  installedEquipment: Record<RoomSlotId, string>;
  activeCategory: ActivityCategory | 'idle';
  activeActivityId: string | null;
  cameraMode: RoomCameraMode;
  hasPendingDelivery: boolean;
  hasOnlineCompetition: boolean;
  hasLiveCompetition: boolean;
  reducedMotion: boolean;
  energy: number;
  tilt: number;
  clockHour: number;
  justInstalledSlot: string | null;
}

export interface TableSeatViewModel {
  seatIndex: number;
  participantId: string;
  name: string;
  isHero: boolean;
  school: SchoolId;
  stackChips: number;
  holeCards: [Card, Card] | null;
  isDealer: boolean;
  isActiveActor: boolean;
  folded: boolean;
  allIn?: boolean;
  avatarColor?: string;
  accentColor?: string;
  lastActionLabel: string;
}

export interface TableViewModel {
  format: 'hu' | '6max';
  environment: 'online' | 'live';
  handIndex: number;
  totalHands: number;
  potChips: number;
  board: Card[];
  seats: TableSeatViewModel[];
  bannerText: string;
  reducedMotion: boolean;
}

type Listener<T> = (payload: T) => void;

export class GameBridge {
  private roomListeners = new Set<Listener<RoomViewModel>>();
  private tableListeners = new Set<Listener<TableViewModel>>();
  private hotspotListeners = new Set<Listener<RoomHotspotId>>();
  private latestRoom: RoomViewModel | null = null;
  private latestTable: TableViewModel | null = null;

  publishRoom(vm: RoomViewModel): void {
    this.latestRoom = vm;
    for (const fn of [...this.roomListeners]) {
      fn(vm);
    }
  }

  subscribeRoom(fn: Listener<RoomViewModel>): () => void {
    this.roomListeners.add(fn);
    if (this.latestRoom) fn(this.latestRoom);
    return () => {
      this.roomListeners.delete(fn);
    };
  }

  publishTable(vm: TableViewModel): void {
    this.latestTable = vm;
    for (const fn of [...this.tableListeners]) {
      fn(vm);
    }
  }

  subscribeTable(fn: Listener<TableViewModel>): () => void {
    this.tableListeners.add(fn);
    if (this.latestTable) fn(this.latestTable);
    return () => {
      this.tableListeners.delete(fn);
    };
  }

  publishHotspotSelect(hotspot: RoomHotspotId): void {
    for (const fn of [...this.hotspotListeners]) {
      fn(hotspot);
    }
  }

  subscribeHotspotSelect(fn: Listener<RoomHotspotId>): () => void {
    this.hotspotListeners.add(fn);
    return () => {
      this.hotspotListeners.delete(fn);
    };
  }
}

export const gameBridge = new GameBridge();
