import { Compass, Home, Spade, User } from 'lucide-react';
import { useGameStore, type NavTab } from '../../application/store/gameStore';
import { t } from '../../content/locales/en';
import { isFeatureUnlocked } from '../../core/discovery/discovery';
import type { FeatureId } from '../../core/types';

/**
 * Fixed left-to-right column slots matching natural discovery order:
 * Col 1: Home -> Col 2: World (Shop) -> Col 3: Career (Poker) -> Col 4: Character
 * Keeping permanent column positions guarantees established tabs NEVER shift as new destinations unlock.
 */
const PROGRESSIVE_TABS: {
  id: NavTab;
  colClass: string;
  labelKey: string;
  Icon: typeof Home;
  requiredFeature?: FeatureId;
}[] = [
  { id: 'home', colClass: 'col-start-1', labelKey: 'nav.home', Icon: Home },
  {
    id: 'world',
    colClass: 'col-start-2',
    labelKey: 'nav.world',
    Icon: Compass,
    requiredFeature: 'room_shop',
  },
  {
    id: 'career',
    colClass: 'col-start-3',
    labelKey: 'nav.career',
    Icon: Spade,
    requiredFeature: 'poker_practice',
  },
  {
    id: 'character',
    colClass: 'col-start-4',
    labelKey: 'nav.character',
    Icon: User,
    requiredFeature: 'character_stats',
  },
];

export function BottomNav() {
  const state = useGameStore((s) => s.state);
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const visibleTabs = PROGRESSIVE_TABS.filter(
    (tab) => !tab.requiredFeature || isFeatureUnlocked(state, tab.requiredFeature),
  );

  // Minute 0 before any secondary destination unlocks: keep Home calm without an unnecessary single-tab bar
  if (visibleTabs.length <= 1) {
    return null;
  }

  const unspentPoints = state.unspentAttributePoints;
  const hasPendingComp = Boolean(state.pendingCompetition && !state.pendingCompetition.settled);
  const characterUnlocked = isFeatureUnlocked(state, 'character_stats');

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 safe-bottom bg-[#16141F]/98 border-t border-[#FFE8C8]/12"
    >
      <div className="mx-auto max-w-[460px] grid grid-cols-4 h-[56px]">
        {visibleTabs.map(({ id, colClass, labelKey, Icon }) => {
          const active = activeTab === id;
          const showPointHint = id === 'character' && characterUnlocked && unspentPoints > 0;
          const hint = showPointHint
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
              className={`${colClass} min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors relative ${
                active ? 'text-[#E8A449]' : 'text-[#9A9086] hover:text-[#F5EFE6]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-5 right-5 h-[2px] bg-[#E8A449] rounded-b-full"
                />
              )}
              <Icon className="w-[19px] h-[19px]" aria-hidden="true" />
              <span className="text-[11px] font-medium whitespace-nowrap">
                {t(labelKey)}
                {showPointHint ? ` +${unspentPoints}` : ''}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
