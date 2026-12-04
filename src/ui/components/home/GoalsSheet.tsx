import { BookOpen, CheckCircle2, Compass, Target } from 'lucide-react';
import { useGameStore } from '../../../application/store/gameStore';
import { CHAPTER_1_GOALS } from '../../../content/catalogs/gameCatalog';
import { getActiveChapterGoal, getChapterGoalProgress } from '../../../core/engine';
import { BottomSheet } from '../BottomSheet';

const PATH_LABELS: Record<'core' | 'work_study' | 'learning' | 'table', string> = {
  core: 'Core',
  work_study: 'Steady Path',
  learning: 'Learning',
  table: 'Table',
};

export function GoalsSheet({
  open,
  onClose,
  onOpenFieldNotes,
}: {
  open: boolean;
  onClose: () => void;
  onOpenFieldNotes: () => void;
}) {
  const state = useGameStore((s) => s.state);
  const trackedGoal = getActiveChapterGoal(state);

  const completedGoals = CHAPTER_1_GOALS.filter((g) =>
    state.story.claimedGoalIds.includes(g.id),
  );
  const remainingGoals = CHAPTER_1_GOALS.filter(
    (g) => !state.story.claimedGoalIds.includes(g.id),
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Chapter 1 · Smalltown Goals"
      subtitle={`${completedGoals.length}/${CHAPTER_1_GOALS.length} milestones completed · Retroactive & automatic`}
    >
      {/* Active Tracked Milestone */}
      {trackedGoal ? (
        (() => {
          const prog = getChapterGoalProgress(state, trackedGoal.id);
          const pct = Math.min(100, Math.round((prog.current / Math.max(1, prog.target)) * 100));
          return (
            <div
              data-testid="tracked-goal-card"
              className="rounded-xl bg-[#1D192B] border border-[#E8A449]/35 p-3.5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E8A449]">
                  <Target className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tracked Milestone</span>
                </span>
                <span className="text-[11px] font-mono-nums text-[#B5ABA0]">
                  {PATH_LABELS[trackedGoal.pathTag]}
                </span>
              </div>

              <div>
                <div className="text-sm font-bold text-[#F5EFE6]">{trackedGoal.title}</div>
                <p className="text-xs text-[#C6BCB0] leading-snug mt-0.5">
                  {trackedGoal.description}
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] font-mono-nums">
                  <span className="text-[#D4C9BC]">{prog.label}</span>
                  <span className="text-[#62BF94]">
                    +{trackedGoal.rewardCareerXp} XP · +{trackedGoal.rewardReputation} Rep
                    {trackedGoal.rewardAttributePoints > 0
                      ? ` · +${trackedGoal.rewardAttributePoints} Stat Pt`
                      : ''}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#2A2638] overflow-hidden">
                  <div className="h-full bg-[#E8A449]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="rounded-xl bg-[#182520] border border-[#4EA87E]/35 p-3.5 flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-[#62BF94] shrink-0" aria-hidden="true" />
          <div>
            <div className="text-sm font-bold text-[#F5EFE6]">Chapter 1 Complete</div>
            <p className="text-xs text-[#C6BCB0] mt-0.5">
              All Smalltown milestones claimed. Keep growing your room, skills, and bankroll.
            </p>
          </div>
        </div>
      )}

      {/* Next Up Milestones (remaining beyond tracked) */}
      {remainingGoals.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9086]">
            Upcoming & Alternative Paths
          </div>
          <div className="rounded-xl bg-[#13111B] divide-y divide-[#FFE8C8]/8 overflow-hidden">
            {remainingGoals.slice(1).map((goal) => {
              const prog = getChapterGoalProgress(state, goal.id);
              return (
                <div key={goal.id} className="px-3 py-2.5 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F5EFE6]">{goal.title}</span>
                    <span className="text-[11px] font-mono-nums text-[#B5ABA0] shrink-0">
                      {prog.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9A9086] leading-snug">{goal.description}</p>
                  <div className="flex items-center justify-between text-[11px] font-mono-nums pt-0.5">
                    <span className="text-[#8E8696]">{PATH_LABELS[goal.pathTag]}</span>
                    <span className="text-[#62BF94]">
                      +{goal.rewardCareerXp} XP · +{goal.rewardReputation} Rep
                      {goal.rewardAttributePoints > 0 ? ` · +${goal.rewardAttributePoints} Pt` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Completed Milestones */}
      {completedGoals.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9086]">
            Completed ({completedGoals.length})
          </div>
          <div className="rounded-xl bg-[#13111B] divide-y divide-[#FFE8C8]/8 overflow-hidden">
            {completedGoals.map((goal) => (
              <div key={goal.id} className="px-3 py-2.5 flex items-start gap-2">
                <CheckCircle2
                  className="w-4 h-4 text-[#62BF94] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F5EFE6]">{goal.title}</span>
                    <span className="text-[11px] font-mono-nums text-[#62BF94] shrink-0">
                      Claimed
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9A9086] italic mt-0.5">
                    &ldquo;{goal.mentorQuote}&rdquo; — Sal
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Optional Free Field Notes Guide */}
      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenFieldNotes();
        }}
        className="min-h-[44px] px-3.5 rounded-xl bg-[#232032] hover:bg-[#2E2942] border border-[#FFE8C8]/12 text-xs font-semibold text-[#F5EFE6] flex items-center justify-between gap-2"
      >
        <span className="inline-flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#E8A449]" aria-hidden="true" />
          <span>Read Smalltown Field Notes</span>
        </span>
        <span className="text-[11px] text-[#9A9086] inline-flex items-center gap-1">
          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          <span>$0 · Guide</span>
        </span>
      </button>
    </BottomSheet>
  );
}
