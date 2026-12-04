export const EN_LOCALE: Record<string, string> = {
  'app.title': 'Poker Life: Zero to Legend',
  'app.subtitle': 'Smalltown Chapter · Virtual Career RPG',
  'app.disclaimer': 'All cash and chips are fictional game progress. No real-money wagering or prizes.',

  'nav.home': 'Home',
  'nav.career': 'Career',
  'nav.character': 'Character',
  'nav.world': 'World',

  'title.cta.new': 'Begin Career',
  'title.cta.continue': 'Continue Career',
  'title.choose_bg': 'Choose Your Starting Path',
  'title.hint': 'Real-time career · Deterministic matches · Press Enter to start',

  'bg.student.name': 'Night-Owl Student',
  'bg.student.desc': 'Starts with sharper study habits (+1 Intelligence) and modest savings ($140).',
  'bg.barista.name': 'Shift Barista',
  'bg.barista.desc': 'Starts with extra savings ($190) and steady social energy (+1 Charisma).',
  'bg.comeback.name': 'Comeback Analyst',
  'bg.comeback.desc': 'Starts calmer under pressure (+1 Composure) with balanced savings ($165).',

  'attr.intelligence.name': 'Intelligence',
  'attr.intelligence.role': 'Learning and study analysis efficiency. Never alters dealt cards.',
  'attr.perception.name': 'Perception',
  'attr.perception.role': 'Tracks repeated opponent tendencies faster during matches.',
  'attr.composure.name': 'Composure',
  'attr.composure.role': 'Reduces decision slippage when Tilt rises or pots grow large.',
  'attr.stamina.name': 'Stamina',
  'attr.stamina.role': 'Slows Energy and Focus drain across shifts and long sessions.',
  'attr.charisma.name': 'Charisma',
  'attr.charisma.role': 'Improves shift tips, club reputation gains, and live social comfort.',

  'need.energy': 'Energy',
  'need.hunger': 'Fullness',
  'need.mood': 'Mood',
  'need.focus': 'Focus',
  'need.tilt': 'Tilt',

  'school.pressure': 'Pressure',
  'school.control': 'Control',
  'school.adaptive': 'Adaptive',
  'school.pressure.counter': 'Challenges Adaptive before enough reads accumulate.',
  'school.control.counter': 'Absorbs Pressure through patient hand selection and traps.',
  'school.adaptive.counter': 'Exposes predictable Control lines once patterns repeat.',

  'economy.cash': 'Cash',
  'economy.protected_reason': 'I still need money for food and rent.',
  'economy.free_recovery_hint': 'Safe work, free meals, and practice sparring are always available at $0 Cash.',

  'mentor.name': 'Sal "Old Deck" Vance',
  'mentor.intro.1': 'Welcome to Smalltown. My old squad scattered after the Harbor Open five years ago — and somebody still owes me an explanation.',
  'mentor.intro.2': 'No magic tricks here. Pay the rent, sharpen your mind, upgrade this cramped room, and build a style that holds up when the cards run cold.',
  'mentor.intro.cta': 'Got It, Let\'s Start',

  'home.section.activity': 'Current Activity',
  'home.section.idle': 'Ready in Your Room',
  'home.section.delivery': 'Active Deliveries',
  'home.section.actions': 'Daily Actions',
  'home.cta.shop': 'Room Shop',
  'home.cta.cancel': 'Stop & Keep Progress',

  'career.online.title': 'Online Tables',
  'career.online.desc': 'Values desk setup, computer gear, and steady Focus.',
  'career.live.title': 'Live Smalltown Clubs',
  'career.live.desc': 'Values Perception, Composure, and local Reputation.',
  'career.practice.title': 'Free Practice Sparring',
  'career.practice.desc': 'Test builds against Sal and locals. Zero Cash risk, no repeatable XP farming.',

  'world.tab.shop': 'Room Shop',
  'world.tab.rivals': 'Locals',
  'world.tab.journal': 'Story',
  'world.tab.settings': 'Settings',
};

export function t(key: string, params?: Record<string, string | number>): string {
  let value = EN_LOCALE[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      value = value.replaceAll(`{${k}}`, String(v));
    }
  }
  return value;
}
