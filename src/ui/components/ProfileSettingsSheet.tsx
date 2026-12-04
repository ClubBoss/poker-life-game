import { FlaskConical, RotateCcw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useGameStore } from '../../application/store/gameStore';
import { STARTING_BACKGROUNDS } from '../../content/catalogs/gameCatalog';
import { t } from '../../content/locales/en';
import { formatCashCents, getDiscretionaryCashCents } from '../../core/economy/ledger';
import { BottomSheet } from './BottomSheet';
import { CompetitionPrototypeSheet } from './CompetitionPrototypeSheet';
import { HeroPortrait } from './NpcPortrait';

export function ProfileSettingsSheet() {
  const open = useGameStore((s) => s.profileSheetOpen);
  const setOpen = useGameStore((s) => s.setProfileSheetOpen);
  const state = useGameStore((s) => s.state);
  const futureSchemaLocked = useGameStore((s) => s.futureSchemaLocked);
  const toggleSoundMuted = useGameStore((s) => s.toggleSoundMuted);
  const toggleReducedMotion = useGameStore((s) => s.toggleReducedMotion);
  const toggleAdvancedDefault = useGameStore((s) => s.toggleAdvancedDefault);
  const cmdSetGuidanceSkipped = useGameStore((s) => s.cmdSetGuidanceSkipped);
  const resetSave = useGameStore((s) => s.resetSave);

  const [confirmReset, setConfirmReset] = useState(false);
  const [labOpen, setLabOpen] = useState(false);

  const bgDef = STARTING_BACKGROUNDS[state.backgroundId];
  const spendableCents = getDiscretionaryCashCents(state.economy);
  const guidanceMuted = Boolean(state.discovery?.guidanceSkipped);

  const handleClose = () => {
    setConfirmReset(false);
    setOpen(false);
  };

  return (
    <>
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="Profile & Settings"
      subtitle={`${state.heroName} · Smalltown Career`}
    >
      {/* Identity Summary */}
      <div className="flex items-center gap-3 pb-3 border-b border-[#FFE8C8]/10">
        <HeroPortrait name={state.heroName} size="md" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-[#F5EFE6] truncate">{state.heroName}</div>
          <div className="text-xs text-[#B5ABA0] mt-0.5">
            {t(bgDef.nameKey)} · Lv {state.careerLevel} · Rep {state.reputation}
          </div>
        </div>
      </div>

      {/* Transparent Cash Reserve Breakdown */}
      <div className="flex flex-col gap-2 pb-3 border-b border-[#FFE8C8]/10">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5EFE6]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#62BF94]" aria-hidden="true" />
          <span>Cash & Living Protection</span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs font-mono-nums">
          <div className="rounded-xl bg-[#13111B] px-3 py-2">
            <div className="text-[11px] text-[#9A9086]">Cash on Hand</div>
            <div className="text-sm font-bold text-[#E8A449] mt-0.5">
              {formatCashCents(state.economy.cashCents)}
            </div>
          </div>
          <div className="rounded-xl bg-[#13111B] px-3 py-2">
            <div className="text-[11px] text-[#9A9086]">Spendable Now</div>
            <div className="text-sm font-bold text-[#62BF94] mt-0.5">
              {formatCashCents(spendableCents)}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-[#9A9086] leading-snug">
          {formatCashCents(state.economy.protectedLivingCents)} is always protected for rent and
          food so you can never strand your career.
          {state.economy.committedCents > 0
            ? ` ${formatCashCents(state.economy.committedCents)} is currently on the table.`
            : ''}
        </p>
      </div>

      {/* Preferences */}
      <div className="flex flex-col divide-y divide-[#FFE8C8]/8">
        <SettingRow
          label="Sound Effects"
          desc="Soft synthesized UI and card tones."
          active={!state.settings.soundMuted}
          onLabel="On"
          offLabel="Muted"
          onToggle={toggleSoundMuted}
        />
        <SettingRow
          label="Reduced Motion"
          desc="Disables ambient room motion and card transitions."
          active={state.settings.reducedMotion}
          onLabel="On"
          offLabel="Off"
          onToggle={toggleReducedMotion}
        />
        <SettingRow
          label="Advanced Poker Feed"
          desc="Default replay log to detailed hand notes."
          active={state.settings.advancedModeDefault}
          onLabel="On"
          offLabel="Simple"
          onToggle={toggleAdvancedDefault}
        />
        <SettingRow
          label="Discovery Tips"
          desc="Show Sal's short contextual unlock hints."
          active={!guidanceMuted}
          onLabel="On"
          offLabel="Hidden"
          onToggle={() => cmdSetGuidanceSkipped(!guidanceMuted)}
        />
      </div>

      {/* Isolated SIM-05 Competition R&D Lab Preview (zero Cash / zero XP / zero save mutation) */}
      <div className="pt-2 border-t border-[#FFE8C8]/10">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setLabOpen(true);
          }}
          data-testid="open-sim05-lab"
          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#232032] hover:bg-[#2D2940] border border-[#E8A449]/25 text-xs font-semibold text-[#F5EFE6] flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <FlaskConical className="w-3.5 h-3.5 text-[#E8A449]" aria-hidden="true" />
            <span>Competition Lab (R&D Preview)</span>
          </span>
          <span className="text-[11px] font-mono-nums text-[#9A9086]">$0 · 0 XP</span>
        </button>
      </div>

      {/* Save Safety & Reset */}
      <div className="pt-2 border-t border-[#FFE8C8]/10 flex flex-col gap-2">
        <p className="text-[11px] text-[#9A9086] leading-snug">
          Saves automatically on this device with backup recovery. {t('app.disclaimer')}
        </p>

        {!confirmReset ? (
          <button
            type="button"
            disabled={futureSchemaLocked}
            onClick={() => setConfirmReset(true)}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D95F59]/35 text-xs font-semibold text-[#E37A74] hover:bg-[#2C1E22] disabled:opacity-45 inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Local Career</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                void resetSave();
              }}
              className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#D95F59] text-[#14131A] text-xs font-bold"
            >
              Confirm Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#FFE8C8]/15 text-xs text-[#F5EFE6]"
            >
              Keep Career
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
      <CompetitionPrototypeSheet open={labOpen} onClose={() => setLabOpen(false)} />
    </>
  );
}

function SettingRow({
  label,
  desc,
  active,
  onLabel,
  offLabel,
  onToggle,
}: {
  label: string;
  desc: string;
  active: boolean;
  onLabel: string;
  offLabel: string;
  onToggle: () => void;
}) {
  return (
    <div className="py-2.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#F5EFE6]">{label}</div>
        <div className="text-[11px] text-[#9A9086] leading-snug">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={active}
        onClick={onToggle}
        className={`min-h-[44px] min-w-[72px] px-3 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
          active
            ? 'bg-[#E8A449] text-[#14131A]'
            : 'bg-[#242032] text-[#B5ABA0] hover:text-[#F5EFE6]'
        }`}
      >
        {active ? onLabel : offLabel}
      </button>
    </div>
  );
}
