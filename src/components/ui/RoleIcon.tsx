import {
  Crown,
  Flame,
  Shield,
  Skull,
  Sparkles,
  Star,
  Swords,
  Target,
  User,
  Zap,
} from 'lucide-react';
import type { RoleIconName } from '@shared/contracts.ts';

export interface RoleIconProps {
  icon: RoleIconName;
  color?: string | undefined;
  className?: string | undefined;
}

export function RoleIcon({ icon, color, className = 'h-4 w-4 shrink-0' }: RoleIconProps) {
  const style = color ? { color } : undefined;
  switch (icon) {
    case 'crown':
      return <Crown className={className} style={style} aria-hidden="true" />;
    case 'swords':
      return <Swords className={className} style={style} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} style={style} aria-hidden="true" />;
    case 'flame':
      return <Flame className={className} style={style} aria-hidden="true" />;
    case 'user':
      return <User className={className} style={style} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} style={style} aria-hidden="true" />;
    case 'star':
      return <Star className={className} style={style} aria-hidden="true" />;
    case 'skull':
      return <Skull className={className} style={style} aria-hidden="true" />;
    case 'target':
      return <Target className={className} style={style} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} style={style} aria-hidden="true" />;
  }
}
