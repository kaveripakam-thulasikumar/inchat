import { useChatStore } from '../store';

export function Toasts() {
  const toasts = useChatStore(s => s.toasts);
  const dismiss = useChatStore(s => s.dismissToast);
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] flex flex-col items-center gap-2">
      {toasts.map(t => (
        <button
          key={t.id}
          onClick={() => dismiss(t.id)}
          className={`toast ${t.kind === 'error' ? '!bg-[#ed4956]' : t.kind === 'success' ? '!bg-[#16a34a]' : ''}`}
        >
          {t.text}
        </button>
      ))}
    </div>
  );
}
