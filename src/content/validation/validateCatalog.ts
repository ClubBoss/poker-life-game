import {
  ACTIVITIES_CATALOG,
  EQUIPMENT_CATALOG,
  NPC_CATALOG,
  STARTING_BACKGROUNDS,
  TECHNIQUES_CATALOG,
  VENUES_CATALOG,
} from '../catalogs/gameCatalog';

export function validateCatalogIntegrity(): string[] {
  const errors: string[] = [];

  for (const [id, bg] of Object.entries(STARTING_BACKGROUNDS)) {
    if (bg.id !== id) errors.push(`Background ID mismatch: ${id}`);
    if (!Number.isInteger(bg.startingCashCents) || bg.startingCashCents < 0) {
      errors.push(`Invalid startingCashCents on background ${id}`);
    }
  }

  for (const [id, act] of Object.entries(ACTIVITIES_CATALOG)) {
    if (act.id !== id) errors.push(`Activity ID mismatch: ${id}`);
    if (act.durationSec <= 0 || act.discreteUnits <= 0) {
      errors.push(`Activity ${id} must have positive duration and discrete units`);
    }
  }

  for (const [id, item] of Object.entries(EQUIPMENT_CATALOG)) {
    if (item.id !== id) errors.push(`Equipment ID mismatch: ${id}`);
    if (!Number.isInteger(item.priceCents) || item.priceCents < 0) {
      errors.push(`Equipment ${id} has invalid priceCents`);
    }
    if (item.dispatchDelaySec > item.deliveryDurationSec) {
      errors.push(`Equipment ${id} dispatchDelaySec exceeds deliveryDurationSec`);
    }
  }

  for (const [id, tech] of Object.entries(TECHNIQUES_CATALOG)) {
    if (tech.id !== id) errors.push(`Technique ID mismatch: ${id}`);
    if (tech.capacityCost <= 0) errors.push(`Technique ${id} has invalid capacityCost`);
  }

  for (const [id, npc] of Object.entries(NPC_CATALOG)) {
    if (npc.id !== id) errors.push(`NPC ID mismatch: ${id}`);
    for (const techId of npc.equippedTechniqueIds) {
      if (!TECHNIQUES_CATALOG[techId]) {
        errors.push(`NPC ${id} references unknown technique ${techId}`);
      }
    }
  }

  for (const [id, venue] of Object.entries(VENUES_CATALOG)) {
    if (venue.id !== id) errors.push(`Venue ID mismatch: ${id}`);
    const expectedNpcs = venue.format === 'hu' ? 1 : 5;
    if (venue.npcIds.length !== expectedNpcs) {
      errors.push(`Venue ${id} expected ${expectedNpcs} NPCs, found ${venue.npcIds.length}`);
    }
    for (const npcId of venue.npcIds) {
      if (!NPC_CATALOG[npcId]) {
        errors.push(`Venue ${id} references unknown NPC ${npcId}`);
      }
    }
  }

  return errors;
}
