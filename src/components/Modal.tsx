import { X } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  transparent?: boolean;
  className?: string;
}

export function Modal({ title, children, footer, onClose, transparent, className = '' }: Props) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${transparent ? '!bg-transparent !shadow-none' : ''} ${className}`}>
        {title && (
          <div className="flex items-center justify-between px-4 py-3 border-b ig-border font-bold">
            <span>{title}</span>
            <button onClick={onClose} className="ig-icon-btn" aria-label="Close"><X size={20} /></button>
          </div>
        )}
        <div className="overflow-y-auto flex-1">{children}</div>
        {footer && <div className="px-4 py-3 border-t ig-border">{footer}</div>}
      </div>
    </div>
  );
}
