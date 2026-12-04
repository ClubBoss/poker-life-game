import { ArrowRight, Check, Lock, PlusCircle } from 'lucide-react';
import { useGameStore } from '../../application/store/gameStore';
import {
  ATTRIBUTE_ORDER,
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
import {
  careerXpForNextLevel,
  getInstalledEquipmentDefs,
  getSkillUnlockSummary,
  previewAttributeUpgrade,
  skillXpForNextLevel,
} from '../../core/progression/effects';
import type { SkillId } from '../../core/types';
import { HeroPortrait } from '../components/NpcPortrait';
import { SchoolBadge } from '../components/SchoolBadge';

export function CharacterScreen() {
  const state = useGameStore((s) => s.state);
  const cmdAllocateAttribute = useGameStore((s) => s.cmdAllocateAttribute);
  const cmdToggleTechnique = useGameStore((s) => s.cmdToggleTechnique);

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

  return (
    <div className="flex flex-col gap-4 pb-20">
      {/* Career Header */}
      <header className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/12 px-4 py-3 flex flex-col gap-2.5">
        <div className="flex items-center gap-3">
          <HeroPortrait name={state.heroName} size="lg" />
          <div className="min-w-0 flex-1 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-lg font-bold text-[#F5EFE6] truncate">{state.heroName}</h1>
              {state.unspentAttributePoints > 0 && (
                <span className="font-mono-nums text-xs font-semibold text-[#E8A449] whitespace-nowrap shrink-0">
                  +{state.unspentAttributePoints} Stat Pt{state.unspentAttributePoints > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#B5ABA0]">
              <span className="whitespace-nowrap">Career Lv {state.careerLevel}</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Rep {state.reputation}</span>
              <span aria-hidden="true">·</span>
              <SchoolBadge school={composition.dominant} compact />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono-nums text-[#9A9086]">
          <span>Career Progress</span>
          <span>
            {state.careerXp} / {nextCareerXp} XP
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#272434] overflow-hidden">
          <div
            className="h-full bg-[#E8A449]"
            style={{ width: `${Math.min(100, (state.careerXp / nextCareerXp) * 100)}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#9A9086] pt-0.5 border-t border-[#FFE8C8]/8">
          <span className="text-[#B5ABA0] font-medium">Active Room Gear:</span>
          <span className="font-mono-nums text-[#62BF94]">+{activeGearStudyPct}% Study</span>
          <span className="font-mono-nums text-[#7AB3E6]">-{activeGearFatiguePct}% PC Strain</span>
          <span className="font-mono-nums text-[#E8A449]">+{activeGearRestPct}% Bed Rest</span>
        </div>
      </header>

      {/* Permanent Base Attributes with Mandatory Stat Clarity Previews */}
      <section aria-label="Permanent base attributes" className="flex flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base font-semibold text-[#F5EFE6]">Permanent Attributes</h2>
          <p className="text-xs text-[#9A9086]">
            Exact engine preview before allocating a point.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {ATTRIBUTE_ORDER.map((attrId) => {
            const level = state.attributes[attrId];
            const previews = previewAttributeUpgrade(state, attrId);
            const canSpend = state.unspentAttributePoints > 0;

            return (
              <div
                key={attrId}
                className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-3 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold text-[#F5EFE6]">
                        {t(`attr.${attrId}.name`)}
                      </span>
                      <span className="font-mono-nums text-xs text-[#E8A449]">
                        Lv {level} → {level + 1}
                      </span>
                    </div>
                    <p className="text-xs text-[#B5ABA0] mt-0.5 leading-snug">
                      {t(`attr.${attrId}.role`)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canSpend}
                    onClick={() => cmdAllocateAttribute(attrId)}
                    aria-label={`Increase ${t(`attr.${attrId}.name`)} to level ${level + 1}`}
                    className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                      canSpend
                        ? 'bg-[#E8A449] text-[#14131A] hover:bg-[#F0B35E]'
                        : 'bg-[#252230] text-[#78706A] cursor-not-allowed'
                    }`}
                  >
                    <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>+1</span>
                  </button>
                </div>

                {/* Live Current -> Next Preview Lines */}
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
                          <span className="text-[#62BF94] font-semibold">{line.nextDisplay}</span>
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
              </div>
            );
          })}
        </div>
      </section>

      {/* Editable Tactical Build & Soft-Counter Triangle */}
      <section aria-label="Tactical build loadout" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#F5EFE6]">Tactical Build</h2>
          <span className="font-mono-nums text-xs text-[#E8A449]">
            Capacity {usedCapacity}/{state.build.maxCapacity} · Slots{' '}
            {state.build.equippedTechniqueIds.length}/{state.build.maxSlots}
          </span>
        </div>

        {!editCheck.allowed && (
          <div className="rounded-lg bg-[#27212A] border border-[#E8A449]/35 px-3 py-2 text-xs text-[#E8A449] inline-flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{editCheck.reason}</span>
          </div>
        )}

        {/* Transparent Soft-Counter Diagram */}
        <div className="rounded-xl bg-[#1A1824] border border-[#FFE8C8]/10 px-3.5 py-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F5EFE6]">School Tendencies</span>
            <span className="text-[11px] text-[#9A9086]">Contextual behavior, not flat win %</span>
          </div>
          <div className="space-y-1.5 text-xs">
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
        </div>

        {/* Technique Cards */}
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
                className={`rounded-xl px-3.5 py-3 border flex flex-col gap-1.5 ${
                  equipped
                    ? 'bg-[#242131] border-[#E8A449]/60'
                    : 'bg-[#1A1824] border-[#FFE8C8]/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#F5EFE6]">{tech.name}</span>
                      <SchoolBadge school={tech.school} compact />
                      <span className="font-mono-nums text-[11px] text-[#9A9086]">
                        Cap {tech.capacityCost} · Mastery Lv {mastery.level} ({mastery.uses} triggers)
                      </span>
                    </div>
                    <p className="text-xs text-[#F5EFE6]/90 mt-1 leading-snug">
                      {tech.effectSummary}
                    </p>
                    <p className="text-xs text-[#9A9086] mt-0.5 leading-snug">
                      Context: {tech.context} Tradeoff: {tech.tradeoffSummary}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!editCheck.allowed || (!equipped && !canEquipMore)}
                    onClick={() => cmdToggleTechnique(tech.id)}
                    aria-pressed={equipped}
                    className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                      equipped
                        ? 'bg-[#253730] text-[#62BF94] hover:bg-[#30473E]'
                        : canEquipMore && editCheck.allowed
                          ? 'bg-[#272434] text-[#F5EFE6] hover:bg-[#353147]'
                          : 'bg-[#201E29] text-[#6E6762] cursor-not-allowed'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Equipped</span>
                      </>
                    ) : (
                      <span>Equip</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Permanent Learned Skills */}
      <section aria-label="Permanent learned skills" className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-[#F5EFE6]">Learned Skills</h2>
          <span className="text-xs text-[#9A9086]">Never decay while away</span>
        </div>
        <div className="grid grid-cols-1 gap-2">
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
        </div>
      </section>
    </div>
  );
}
