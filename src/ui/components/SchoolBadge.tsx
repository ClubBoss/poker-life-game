import { Flame, Shield, Eye, Layers } from 'lucide-react';
import type { SchoolId } from '../../core/types';

interface SchoolBadgeProps {
  school: SchoolId | 'hybrid';
  compact?: boolean;
}

const SCHOOL_META: Record<
  SchoolId | 'hybrid',
  { label: string; colorClass: string; Icon: typeof Flame }
> = {
  pressure: { label: 'Pressure', colorClass: 'text-[#E37A74]', Icon: Flame },
  control: { label: 'Control', colorClass: 'text-[#62BF94]', Icon: Shield },
  adaptive: { label: 'Adaptive', colorClass: 'text-[#7AB3E6]', Icon: Eye },
  hybrid: { label: 'Hybrid', colorClass: 'text-[#E8A449]', Icon: Layers },
};

export function SchoolBadge({ school, compact = false }: SchoolBadgeProps) {
  const { label, colorClass, Icon } = SCHOOL_META[school];
  return (
    <span
      className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${colorClass} ${
        compact ? 'text-xs' : 'text-[13px]'
      }`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
