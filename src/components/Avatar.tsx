import type { User } from '../types';

interface Props {
  user?: User | { username: string; avatar: string; color: string } | null;
  size?: number;
  ring?: boolean;
  online?: boolean;
  className?: string;
  onClick?: () => void;
}

export function Avatar({ user, size = 40, ring = false, online = false, className = '', onClick }: Props) {
  const inner = (
    <div
      className={`avatar relative ${ring ? 'avatar-ring' : ''} ${className}`}
      style={{ width: size, height: size, ['--size' as string]: `${size}px`, ['--accent' as string]: user?.color || '#833ab4' }}
      title={user?.username}
    >
      <span>{user?.avatar || '👤'}</span>
      {online && <i className="online-dot" />}
    </div>
  );
  return onClick ? <button type="button" onClick={onClick} className="shrink-0">{inner}</button> : inner;
}
