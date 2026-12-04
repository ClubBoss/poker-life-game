import type { SchoolId } from '../../core/types';

interface NpcPortraitProps {
  npc: {
    id: string;
    name: string;
    avatarColor: string;
    accentColor: string;
    school: SchoolId;
  };
  size?: 'sm' | 'md';
}

export function NpcPortrait({ npc, size = 'md' }: NpcPortraitProps) {
  const px = size === 'sm' ? 24 : 40;
  const ringColor =
    npc.school === 'pressure'
      ? '#D95F59'
      : npc.school === 'control'
        ? '#4EA87E'
        : '#5B9BD5';

  // Unique subtle silhouette cue per Smalltown regular (original procedural pixel SVG)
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

      {/* Shoulders / jacket */}
      <path
        d="M5 20 C6 16.5, 9 15.5, 12 15.5 C15 15.5, 18 16.5, 19 20 Z"
        fill={npc.avatarColor}
      />
      <rect x="10.5" y="15.5" width="3" height="4.5" fill={npc.accentColor} fillOpacity="0.8" />

      {/* Head */}
      <rect x="8.5" y="7" width="7" height="7" rx="2" fill="#F0C8A0" />
      <rect x="8.5" y="12.5" width="7" height="1.5" fill="#D9A87E" />

      {/* Character-specific hair / headgear details */}
      {npc.id === 'npc_maya' && (
        <>
          <rect x="8" y="5.5" width="8" height="2.8" rx="1" fill="#2A1D35" />
          <rect x="7.5" y="7" width="1.5" height="5" fill="#2A1D35" />
          <rect x="15" y="7" width="1.5" height="4" fill="#D95F59" />
        </>
      )}
      {npc.id === 'npc_arthur' && (
        <>
          <rect x="8" y="5.5" width="8" height="2.2" rx="1" fill="#C4C0BA" />
          <rect x="9" y="9.2" width="2.4" height="1.8" fill="none" stroke="#2D2A38" strokeWidth="0.7" />
          <rect x="12.6" y="9.2" width="2.4" height="1.8" fill="none" stroke="#2D2A38" strokeWidth="0.7" />
        </>
      )}
      {npc.id === 'npc_diego' && (
        <>
          <rect x="8" y="5.5" width="8" height="2.6" rx="1" fill="#25212E" />
          <rect x="9.2" y="9.2" width="2.2" height="1.6" fill="#5B9BD5" fillOpacity="0.65" />
          <rect x="12.6" y="9.2" width="2.2" height="1.6" fill="#5B9BD5" fillOpacity="0.65" />
        </>
      )}
      {npc.id === 'npc_nina' && (
        <>
          <rect x="7.5" y="5.5" width="9" height="2.6" rx="1" fill="#B55936" />
          <rect x="7.5" y="7.5" width="1.5" height="6" fill="#B55936" />
          <rect x="15" y="7.5" width="1.5" height="6" fill="#B55936" />
        </>
      )}
      {npc.id === 'npc_frank' && (
        <>
          <rect x="7.5" y="5" width="9" height="2.6" rx="1" fill="#3D5A45" />
          <rect x="13" y="6.8" width="4.5" height="1.1" fill="#3D5A45" />
        </>
      )}
      {npc.id === 'npc_sal' && (
        <>
          <rect x="7.5" y="5.2" width="9" height="2.2" rx="1" fill="#E6DFD5" />
          <rect x="9.5" y="12.3" width="5" height="1.6" rx="0.5" fill="#D5CCC0" />
        </>
      )}

      {/* Eyes */}
      <rect x="9.8" y="9.6" width="1.2" height="1.2" fill="#1C1824" />
      <rect x="13" y="9.6" width="1.2" height="1.2" fill="#1C1824" />
    </svg>
  );
}
