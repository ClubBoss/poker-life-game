import { EQUIPMENT_CATALOG } from '../../content/catalogs/gameCatalog';
import type { RoomSlotId } from '../../core/types';

export const ROOM_SPRITE_FILES: Record<string, string> = {
  room_shell: '/assets/sprites/room_shell.png',
  bed_t1: '/assets/sprites/bed_t1.png',
  bed_t2: '/assets/sprites/bed_t2.png',
  desk_t1: '/assets/sprites/desk_t1.png',
  desk_t2: '/assets/sprites/desk_t2.png',
  chair_t1: '/assets/sprites/chair_t1.png',
  chair_t2: '/assets/sprites/chair_t2.png',
  pc_t1: '/assets/sprites/pc_t1.png',
  pc_t2: '/assets/sprites/pc_t2.png',
  decor_t1: '/assets/sprites/decor_t1.png',
  decor_t2: '/assets/sprites/decor_t2.png',
  decor_t3: '/assets/sprites/decor_t3.png',
  parcel_box: '/assets/sprites/parcel_box.png',
  hero_idle: '/assets/sprites/hero_idle.png',
  hero_study: '/assets/sprites/hero_study.png',
  hero_rest: '/assets/sprites/hero_rest.png',
  hero_eat: '/assets/sprites/hero_eat.png',
  vignette_courier: '/assets/sprites/vignette_courier.png',
  vignette_barista: '/assets/sprites/vignette_barista.png',
  vignette_office: '/assets/sprites/vignette_office.png',
  vignette_live_club: '/assets/sprites/vignette_live_club.png',
};

export interface EquipmentVisualSpec {
  itemId: string;
  slot: RoomSlotId;
  tier: 1 | 2 | 3;
  textureKey: string;
  assetUrl: string;
  hasDedicatedTierArt: boolean;
  /** Optional subtle Phaser tint for Tier 3 items that currently share a Tier 2 silhouette */
  phaserTint?: number;
  /** Matching subtle CSS filter for shop thumbnail previews */
  previewFilter?: string;
  /** Honest disclosure shown when an item shares a Tier 2 silhouette */
  sharedVisualNote?: string;
}

const ITEM_VISUAL_OVERRIDES: Record<
  string,
  Pick<
    EquipmentVisualSpec,
    'textureKey' | 'hasDedicatedTierArt' | 'phaserTint' | 'previewFilter' | 'sharedVisualNote'
  >
> = {
  bed_futon: { textureKey: 'bed_t1', hasDedicatedTierArt: true },
  desk_folding: { textureKey: 'desk_t1', hasDedicatedTierArt: true },
  chair_stool: { textureKey: 'chair_t1', hasDedicatedTierArt: true },
  pc_old_laptop: { textureKey: 'pc_t1', hasDedicatedTierArt: true },
  decor_plant: { textureKey: 'decor_t1', hasDedicatedTierArt: true },

  chair_ergo: { textureKey: 'chair_t2', hasDedicatedTierArt: true },
  desk_walnut: { textureKey: 'desk_t2', hasDedicatedTierArt: true },
  bed_plush: { textureKey: 'bed_t2', hasDedicatedTierArt: true },
  pc_dual_rig: { textureKey: 'pc_t2', hasDedicatedTierArt: true },
  decor_aquarium: { textureKey: 'decor_t2', hasDedicatedTierArt: true },

  // Dedicated Tier 3 PNG exists for decor_trophy_stand (decor_t3.png)
  decor_trophy_stand: { textureKey: 'decor_t3', hasDedicatedTierArt: true },

  // Honest Tier 3 mapping: currently share Tier 2 silhouettes with finish differentiation
  chair_velvet_pro: {
    textureKey: 'chair_t2',
    hasDedicatedTierArt: false,
    phaserTint: 0xffe4d6,
    previewFilter: 'saturate(1.15) hue-rotate(-10deg) brightness(1.04)',
    sharedVisualNote: 'Club finish on Studio Chair frame',
  },
  desk_studio_oak: {
    textureKey: 'desk_t2',
    hasDedicatedTierArt: false,
    phaserTint: 0xfff0d4,
    previewFilter: 'sepia(0.18) saturate(1.18) brightness(1.04)',
    sharedVisualNote: 'Studio Oak finish on Grinder Desk frame',
  },
  bed_linen_loft: {
    textureKey: 'bed_t2',
    hasDedicatedTierArt: false,
    phaserTint: 0xf4ebff,
    previewFilter: 'brightness(1.08) contrast(1.04) saturate(0.9)',
    sharedVisualNote: 'Heirloom Linen finish on Cedar Daybed frame',
  },
  pc_solver_station: {
    textureKey: 'pc_t2',
    hasDedicatedTierArt: false,
    phaserTint: 0xe6fff5,
    previewFilter: 'hue-rotate(12deg) saturate(1.15) brightness(1.05)',
    sharedVisualNote: 'Pro Studio tuning on Dual-Rig frame',
  },
};

export function resolveEquipmentVisual(itemId: string): EquipmentVisualSpec {
  const def = EQUIPMENT_CATALOG[itemId];
  const slot: RoomSlotId = def?.slot ?? 'decor';
  const tier: 1 | 2 | 3 = def?.tier ?? 1;
  const override = ITEM_VISUAL_OVERRIDES[itemId];
  const textureKey =
    override?.textureKey ??
    `${slot === 'computer' ? 'pc' : slot}_t${tier >= 2 ? 2 : 1}`;
  const assetUrl = ROOM_SPRITE_FILES[textureKey] ?? '/assets/sprites/decor_t1.png';

  return {
    itemId,
    slot,
    tier,
    textureKey,
    assetUrl,
    hasDedicatedTierArt: override?.hasDedicatedTierArt ?? tier <= 2,
    phaserTint: override?.phaserTint,
    previewFilter: override?.previewFilter,
    sharedVisualNote: override?.sharedVisualNote,
  };
}

export type ShopZoneId = 'workstation' | 'rest' | 'atmosphere';

export const SHOP_ZONES: {
  id: ShopZoneId;
  label: string;
  subtitle: string;
  slots: RoomSlotId[];
}[] = [
  {
    id: 'workstation',
    label: 'Workstation',
    subtitle: 'Desk, chair & rig for study and online tables',
    slots: ['chair', 'desk', 'computer'],
  },
  {
    id: 'rest',
    label: 'Rest & Recovery',
    subtitle: 'Better sleep restores Energy and clears Tilt',
    slots: ['bed'],
  },
  {
    id: 'atmosphere',
    label: 'Atmosphere',
    subtitle: 'Calming room centerpieces that steady Focus',
    slots: ['decor'],
  },
];
