import { useState } from 'react';
import type { SchoolId } from '../../core/types';

const PORTRAIT_MAP: Record<string, string> = {
  hero: '/assets/sprites/portrait_hero.png',
  npc_maya: '/assets/sprites/portrait_npc_maya.png',
  npc_arthur: '/assets/sprites/portrait_npc_arthur.png',
  npc_diego: '/assets/sprites/portrait_npc_diego.png',
  npc_nina: '/assets/sprites/portrait_npc_nina.png',
  npc_frank: '/assets/sprites/portrait_npc_frank.png',
  npc_sal: '/assets/sprites/portrait_npc_sal.png',
  npc_clara: '/assets/sprites/portrait_npc_clara.png',
};

interface NpcPortraitProps {
  npc: {
    id: string;
    name: string;
    avatarColor: string;
    accentColor: string;
    school: SchoolId;
  };
  size?: 'sm' | 'md' | 'lg';
}

export function HeroPortrait({
  name,
  size = 'sm',
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const px = size === 'sm' ? 28 : size === 'md' ? 42 : 56;

  if (!imgFailed) {
    return (
      <img
        src={PORTRAIT_MAP.hero}
        alt={`${name} portrait`}
        width={px}
        height={px}
        onError={() => setImgFailed(true)}
        className="shrink-0 rounded-full object-cover border border-[#E8A449]/65 bg-[#1D192B] pixelated"
        style={{ width: px, height: px }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="shrink-0 rounded-full border border-[#E8A449]/65 bg-[#252036] text-[#E8A449] font-bold flex items-center justify-center text-xs"
      style={{ width: px, height: px }}
    >
      {(name[0] ?? 'A').toUpperCase()}
    </div>
  );
}

export function NpcPortrait({ npc, size = 'md' }: NpcPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const px = size === 'sm' ? 26 : size === 'md' ? 42 : 52;
  const ringColor =
    npc.school === 'pressure'
      ? '#D95F59'
      : npc.school === 'control'
        ? '#4EA87E'
        : '#5B9BD5';

  const portraitSrc = PORTRAIT_MAP[npc.id];

  if (portraitSrc && !imgFailed) {
    return (
      <img
        src={portraitSrc}
        alt={`${npc.name} portrait`}
        width={px}
        height={px}
        onError={() => setImgFailed(true)}
        className="shrink-0 rounded-full object-cover bg-[#1D192B] pixelated"
        style={{
          width: px,
          height: px,
          border: `1.5px solid ${ringColor}`,
        }}
      />
    );
  }

  // Automatic procedural SVG fallback if local PNG fails to load
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0 rounded-full"
      style={{ imageRendering: 'pixelated' }}
    >
      <circle cx="12" cy="12" r="11" fill="#181523" stroke={ringColor} strokeWidth="1.5" />
      <circle cx="12" cy="12" r="9.2" fill={npc.avatarColor} fillOpacity="0.22" />
      <path
        d="M5 20 C6 16.5, 9 15.5, 12 15.5 C15 15.5, 18 16.5, 19 20 Z"
        fill={npc.avatarColor}
      />
      <rect x="8.5" y="7" width="7" height="7" rx="2" fill="#F0C8A0" />
      <rect x="9.8" y="9.6" width="1.2" height="1.2" fill="#1C1824" />
      <rect x="13" y="9.6" width="1.2" height="1.2" fill="#1C1824" />
    </svg>
  );
}
