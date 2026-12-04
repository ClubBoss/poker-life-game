import { Compass, Home, Spade, User } from 'lucide-react';
import { useGameStore, type NavTab } from '../../application/store/gameStore';
import { t } from '../../content/locales/en';

const TABS: { id: NavTab; labelKey: string; Icon: typeof Home }[] = [
  { id: 'home', labelKey: 'nav.home', Icon: Home },
  { id: 'career', labelKey: 'nav.career', Icon: Spade },
  { id: 'character', labelKey: 'nav.character', Icon: User },
  { id: 'world', labelKey: 'nav.world', Icon: Compass },
];

export function BottomNav() {
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const unspentPoints = useGameStore((s) => s.state.unspentAttributePoints);
  const hasPendingComp = useGameStore((s) => Boolean(s.state.pendingCompetition));

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 safe-bottom bg-[#181620] border-t border-[#FFE8C8]/10"
    >
      <div className="mx-auto max-w-[460px] grid grid-cols-4 h-[58px]">
        {TABS.map(({ id, labelKey, Icon }) => {
          const active = activeTab === id;
          const hint =
            id === 'character' && unspentPoints > 0
              ? ` (${unspentPoints} point${unspentPoints > 1 ? 's' : ''})`
              : id === 'career' && hasPendingComp
                ? ' (live)'
                : '';

          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              aria-label={`${t(labelKey)}${hint}`}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors relative ${
                active
                  ? 'text-[#E8A449]'
                  : 'text-[#9A9086] hover:text-[#F5EFE6]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-4 right-4 h-[2px] bg-[#E8A449]"
                />
              )}
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium whitespace-nowrap">
                {t(labelKey)}
                {id === 'character' && unspentPoints > 0 ? ` +${unspentPoints}` : ''}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
