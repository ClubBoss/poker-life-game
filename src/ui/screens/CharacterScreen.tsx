import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  PlusCircle,
  ShoppingBag,
} from 'lucide-react';
import { useState } from 'react';
import { useGameStore, type CharacterSubTab } from '../../application/store/gameStore';
import {
  ATTRIBUTE_ORDER,
  EQUIPMENT_CATALOG,
  SKILL_DEFS,
  TECHNIQUES_CATALOG,
} from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import {
  canEditBuild,
  getBuildCapacityUsed,
  getSchoolComposition,
  SOFT_COUNTER_EDGES,
} from '../../core/builds/builds';
import { isFeatureUnlocked } from '../../core/discovery/discovery';
import {
  careerXpForNextLevel,
  getInstalledEquipmentDefs,
  getSkillUnlockSummary,
  previewAttributeUpgrade,
  skillXpForNextLevel,
} from '../../core/progression/effects';
import type { RoomSlotId, SkillId } from '../../core/types';
import { resolveEquipmentVisual } from '../../game/assets/spriteCatalog';
import { HeroPortrait } from '../components/NpcPortrait';
import { SchoolBadge } from '../components/SchoolBadge';

const SLOT_LABELS: Record<RoomSlotId, string> = {
  chair: 'Chair',
  desk: 'Desk',
  computer: 'Rig',
  bed: 'Bed',
  decor: 'Decor',
};

export function CharacterScreen() {
  const state = useGameStore((s) => s.state);
  const characterSubTab = useGameStore((s) => s.characterSubTab);
  const setCharacterSubTab = useGameStore((s) => s.setCharacterSubTab);
  const openShopFocused = useGameStore((s) => s.openShopFocused);
  const cmdAllocateAttribute = useGameStore((s) => s.cmdAllocateAttribute);
  const cmdToggleTechnique = useGameStore((s) => s.cmdToggleTechnique);

  const [showDetails, setShowDetails] = useState(false);
  const [matchupGuideOpen, setMatchupGuideOpen] = useState(false);

  const tacticsUnlocked = isFeatureUnlocked(state, 'tactical_build');
  const usedCapacity = getBuildCapacityUsed(state.build);
  const composition = getSchoolComposition(state.build.equippedTechniqueIds);
  const editCheck = canEditBuild(state);
  const nextCareerXp = careerXpForNextLevel(state.careerLevel);

  const installedDefs = getInstalledEquipmentDefs(state.installedEquipment);
  const activeGearStudyPct = installedDefs.reduce(
    (sum, item) => sum + (item.effect.studyXpBonusPct ?? 0),
    0,
  );
  const activeGearFatiguePct = installedDefs.reduce(
    (sum, item) => sum + (item.effect.pcFatigueReductionPct ?? 0),
    0,
  );
  const activeGearRestPct = installedDefs.reduce(
    (sum, item) => sum + (item.effect.sleepRecoveryBonusPct ?? 0),
    0,
  );

  const subTabs: { id: CharacterSubTab; label: string }[] = [
    { id: 'attributes', label: 'Stats' },
    { id: 'skills', label: 'Skills' },
    ...(tacticsUnlocked ? [{ id: 'tactics' as const, label: 'Tactics' }] : []),
    { id: 'gear', label: 'Room Gear' },
  ];

  const activeTab: CharacterSubTab =
    characterSubTab === 'tactics' && !tacticsUnlocked ? 'attributes' : characterSubTab;

  const nextGainLine =
    state.unspentAttributePoints > 0
      ? `Spend +${state.unspentAttributePoints} stat point${state.unspentAttributePoints === 1 ? '' : 's'} for a permanent career boost.`
      : state.skills.study_craft.level < 2
        ? 'Reach Study Craft Lv 2 at your desk to unlock higher-pay work & drills.'
        : `Earn ${Math.max(1, nextCareerXp - state.careerXp)} Career XP for Level ${state.careerLevel + 1}.`;

  return (
    <div className="flex flex-col gap-3 pb-20">
      {/* Compact Identity & Next Gain Header */}
      <header className="rounded-2xl bg-[#1A1824] border border-[#FFE8C8]/12 p-3.5 flex flex-col gap-2.5">
        <div className="flex items-center gap-3">
          <HeroPortrait name={state.heroName} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-base font-bold text-[#F5EFE6] truncate">{state.heroName}</h1>
              {state.unspentAttributePoints > 0 && (
                <span className="font-mono-nums text-xs font-bold text-[#E8A449] shrink-0">
                  +{state.unspentAttributePoints} pt
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-[#B5ABA0] mt-0.5">
              <span className="font-mono-nums">Lv {state.careerLevel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">Rep {state.reputation}</span>
              {tacticsUnlocked && (
                <>
                  <span aria-hidden="true">·</span>
                  <SchoolBadge school={composition.dominant} compact />
                </>
              )}
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#272434] overflow-hidden">
          <div
            className="h-full bg-[#E8A449]"
            style={{ width: `${Math.min(100, (state.careerXp / nextCareerXp) * 100)}%` }}
          />
        </div>

        <p className="text-xs text-[#C7BDB2] leading-snug">{nextGainLine}</p>
      </header>

      {/* Clean Segmented Subviews */}
      <div
        role="tablist"
        aria-label="Character sections"
        className={`grid gap-1 bg-[#1A1824] p-1 rounded-xl border border-[#FFE8C8]/10 ${
          subTabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {subTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCharacterSubTab(tab.id)}
              className={`min-h-[44px] px-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#2B2838] text-[#E8A449]'
                  : 'text-[#9A9086] hover:text-[#F5EFE6]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ATTRIBUTES SUBVIEW */}
      {activeTab === 'attributes' && (
        <section aria-label="Permanent base attributes" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#F5EFE6]">Permanent Attributes</h2>
            <button
              type="button"
              onClick={() => setShowDetails((d) => !d)}
              aria-pressed={showDetails}
              className="min-h-[38px] px-2.5 rounded-lg border border-[#FFE8C8]/12 text-xs font-medium text-[#B5ABA0] hover:text-[#F5EFE6]"
            >
              {showDetails ? 'Hide Details' : 'Show Details'}
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {ATTRIBUTE_ORDER.map((attrId) => {
              const level = state.attributes[attrId];
              const previews = previewAttributeUpgrade(state, attrId);
              const primaryLine = previews[0];
              const canSpend = state.unspentAttributePoints > 0;

              return (
                <div
                  key={attrId}
                  className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold text-[#F5EFE6]">
                          {t(`attr.${attrId}.name`)}
                        </span>
                        <span className="font-mono-nums text-xs text-[#E8A449]">
                          Lv {level} → {level + 1}
                        </span>
                      </div>
                      <p className="text-xs text-[#A89E94] mt-0.5 leading-snug">
                        {t(`attr.${attrId}.role`)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!canSpend}
                      onClick={() => cmdAllocateAttribute(attrId)}
                      aria-label={`Increase ${t(`attr.${attrId}.name`)} to level ${level + 1}`}
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                        canSpend
                          ? 'bg-[#E8A449] text-[#14131A] hover:bg-[#F2B560]'
                          : 'bg-[#252230] text-[#78706A] cursor-not-allowed'
                      }`}
                    >
                      <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>+1</span>
                    </button>
                  </div>

                  {/* Primary concise Current -> Next preview always visible */}
                  {primaryLine && !showDetails && (
                    <div className="flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-[#FFE8C8]/8">
                      <span className="text-[#9A9086] truncate">
                        {primaryLine.label}
                        {primaryLine.isEstimate ? ' (est.)' : ''}
                      </span>
                      <span className="font-mono-nums text-[#F5EFE6] whitespace-nowrap inline-flex items-center gap-1">
                        <span>{primaryLine.currentDisplay}</span>
                        <ArrowRight className="w-3 h-3 text-[#E8A449]" aria-hidden="true" />
                        <span className="text-[#62BF94] font-semibold">
                          {primaryLine.nextDisplay}
                        </span>
                      </span>
                    </div>
                  )}

                  {/* Full exact/estimated scope & source details when toggled on */}
                  {showDetails && (
                    <div className="border-t border-[#FFE8C8]/10 pt-2 space-y-1.5">
                      {previews.map((line) => (
                        <div key={line.label} className="flex flex-col gap-0.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-[#C7BEB4] truncate">
                              {line.label}
                              {line.isEstimate ? ' (est.)' : ''}
                            </span>
                            <span className="font-mono-nums text-[#F5EFE6] whitespace-nowrap inline-flex items-center gap-1">
                              <span>{line.currentDisplay}</span>
                              <ArrowRight className="w-3 h-3 text-[#E8A449]" aria-hidden="true" />
                              <span className="text-[#62BF94] font-semibold">
                                {line.nextDisplay}
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#8E847A]">
                            <span className="truncate">{line.context}</span>
                            <span className="whitespace-nowrap shrink-0">
                              {line.sourceLabel ?? 'Permanent Attribute'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SKILLS SUBVIEW */}
      {activeTab === 'skills' && (
        <section aria-label="Permanent learned skills" className="flex flex-col gap-2">
          <p className="text-xs text-[#9A9086]">
            Learned through study, shifts, and matches — permanent and never decay while away.
          </p>
          {(Object.keys(SKILL_DEFS) as SkillId[]).map((sid) => {
            const def = SKILL_DEFS[sid];
            const prog = state.skills[sid];
            const needed = skillXpForNextLevel(prog.level);
            return (
              <div
                key={sid}
                className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-2.5 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-sm font-semibold text-[#F5EFE6]">{def.name}</span>
                  <span className="font-mono-nums text-[#7AB3E6]">
                    Lv {prog.level} ({prog.xp}/{needed} XP)
                  </span>
                </div>
                <p className="text-xs text-[#B5ABA0]">{def.context}</p>
                <p className="text-[11px] text-[#8E847A]">{getSkillUnlockSummary(sid)}</p>
                <div className="h-1.5 w-full rounded-full bg-[#272434] overflow-hidden">
                  <div
                    className="h-full bg-[#5B9BD5]"
                    style={{ width: `${Math.min(100, (prog.xp / needed) * 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* TACTICAL LOADOUT SUBVIEW (Progressive reveal) */}
      {activeTab === 'tactics' && tacticsUnlocked && (
        <section aria-label="Tactical build loadout" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#B5ABA0]">
              Equip up to {state.build.maxSlots} habits within {state.build.maxCapacity} capacity.
            </span>
            <span className="font-mono-nums font-semibold text-[#E8A449] shrink-0">
              Cap {usedCapacity}/{state.build.maxCapacity}
            </span>
          </div>

          {!editCheck.allowed && (
            <div className="rounded-xl bg-[#27212A] border border-[#E8A449]/35 px-3 py-2 text-xs text-[#E8A449] inline-flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{editCheck.reason}</span>
            </div>
          )}

          {/* Collapsible Style Matchup Guide */}
          <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setMatchupGuideOpen((o) => !o)}
              aria-expanded={matchupGuideOpen}
              className="w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-[#F5EFE6]"
            >
              <span>Style Matchup Guide (Contextual, not flat win %)</span>
              {matchupGuideOpen ? (
                <ChevronUp className="w-4 h-4 text-[#9A9086]" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#9A9086]" aria-hidden="true" />
              )}
            </button>
            {matchupGuideOpen && (
              <div className="px-3.5 pb-3 pt-1 border-t border-[#FFE8C8]/8 space-y-2 text-xs">
                {SOFT_COUNTER_EDGES.map((edge) => (
                  <div key={edge.from} className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <SchoolBadge school={edge.from} compact />
                      <ArrowRight className="w-3 h-3 text-[#78706A]" aria-hidden="true" />
                      <SchoolBadge school={edge.to} compact />
                    </div>
                    <p className="text-[#9A9086] leading-snug">{edge.why}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {Object.values(TECHNIQUES_CATALOG).map((tech) => {
              const equipped = state.build.equippedTechniqueIds.includes(tech.id);
              const mastery = state.techniqueMastery[tech.id] ?? { level: 1, uses: 0, xp: 0 };
              const canEquipMore =
                equipped ||
                (state.build.equippedTechniqueIds.length < state.build.maxSlots &&
                  usedCapacity + tech.capacityCost <= state.build.maxCapacity);

              return (
                <div
                  key={tech.id}
                  className={`rounded-xl px-3.5 py-3 border flex items-start justify-between gap-2.5 ${
                    equipped
                      ? 'bg-[#232030] border-[#E8A449]/55'
                      : 'bg-[#1A1824] border-[#FFE8C8]/10'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-[#F5EFE6]">{tech.name}</span>
                      <SchoolBadge school={tech.school} compact />
                      <span className="font-mono-nums text-[11px] text-[#9A9086]">
                        Cap {tech.capacityCost} · Lv {mastery.level}
                      </span>
                    </div>
                    <p className="text-xs text-[#D4C9BC] mt-1 leading-snug">{tech.effectSummary}</p>
                    <p className="text-[11px] text-[#8E847A] mt-0.5 leading-snug">
                      Tradeoff: {tech.tradeoffSummary}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!editCheck.allowed || (!equipped && !canEquipMore)}
                    onClick={() => cmdToggleTechnique(tech.id)}
                    aria-pressed={equipped}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                      equipped
                        ? 'bg-[#253730] text-[#62BF94]'
                        : canEquipMore && editCheck.allowed
                          ? 'bg-[#272434] text-[#F5EFE6] hover:bg-[#353147]'
                          : 'bg-[#201E29] text-[#6E6762] cursor-not-allowed'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Active</span>
                      </>
                    ) : (
                      <span>Equip</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ROOM GEAR SUMMARY SUBVIEW */}
      {activeTab === 'gear' && (
        <section aria-label="Installed room gear bonuses" className="flex flex-col gap-2.5">
          <div className="grid grid-cols-3 gap-2 text-center font-mono-nums">
            <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 p-2.5">
              <div className="text-[11px] text-[#9A9086]">Study XP</div>
              <div className="text-sm font-bold text-[#62BF94] mt-0.5">+{activeGearStudyPct}%</div>
            </div>
            <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 p-2.5">
              <div className="text-[11px] text-[#9A9086]">PC Strain</div>
              <div className="text-sm font-bold text-[#7AB3E6] mt-0.5">
                -{activeGearFatiguePct}%
              </div>
            </div>
            <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 p-2.5">
              <div className="text-[11px] text-[#9A9086]">Bed Rest</div>
              <div className="text-sm font-bold text-[#E8A449] mt-0.5">+{activeGearRestPct}%</div>
            </div>
          </div>

          <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 divide-y divide-[#FFE8C8]/8">
            {(['chair', 'desk', 'computer', 'bed', 'decor'] as RoomSlotId[]).map((slot) => {
              const itemId = state.installedEquipment[slot];
              const item = EQUIPMENT_CATALOG[itemId];
              const vis = resolveEquipmentVisual(itemId);
              return (
                <div key={slot} className="px-3.5 py-2.5 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#13111B] border border-[#FFE8C8]/10 flex items-center justify-center p-1 shrink-0">
                    <img
                      src={vis.assetUrl}
                      alt={item?.name ?? itemId}
                      className="w-full h-full object-contain pixelated"
                      style={vis.previewFilter ? { filter: vis.previewFilter } : undefined}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#F5EFE6] truncate">
                      {item?.name ?? itemId}
                    </div>
                    <div className="text-[11px] text-[#9A9086]">
                      {SLOT_LABELS[slot]} · Tier {item?.tier ?? 1}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => openShopFocused()}
            className="min-h-[46px] px-4 rounded-xl bg-[#252134] hover:bg-[#2F2A42] text-xs font-semibold text-[#E8A449] inline-flex items-center justify-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Open Room Shop</span>
          </button>
        </section>
      )}
    </div>
  );
}
