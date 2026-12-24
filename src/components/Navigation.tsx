import { Bell, Home, MessageCircle, Moon, Phone, Search, Sun, UserRound, LogOut, PlusSquare } from 'lucide-react';
import { useChatStore } from '../store';
import type { View } from '../types';
import { Avatar } from './Avatar';
import { BrandLogo } from './Brand';

const NAV: Array<{ view: View; label: string; Icon: typeof Home }> = [
  { view: 'home', label: 'Home', Icon: Home },
  { view: 'explore', label: 'Search', Icon: Search },
  { view: 'messages', label: 'Messages', Icon: MessageCircle },
  { view: 'calls', label: 'Calls', Icon: Phone },
  { view: 'notifications', label: 'Notifications', Icon: Bell },
  { view: 'profile', label: 'Profile', Icon: UserRound }
];

export function Sidebar() {
  const view = useChatStore(s => s.view);
  const setView = useChatStore(s => s.setView);
  const session = useChatStore(s => s.session);
  const online = useChatStore(s => s.online);
  const unread = useChatStore(s => s.unread);
  const connected = useChatStore(s => s.connected);
  const dark = useChatStore(s => s.dark);
  const toggleDark = useChatStore(s => s.toggleDark);
  const openModal = useChatStore(s => s.openModal);
  const logout = useChatStore(s => s.logout);

  const count = Object.values(unread).reduce((a, b) => a + b, 0);
  const me = useChatStore(s => s.users.find(u => u.username === s.session?.username));

  return (
    <aside className="hidden md:flex sticky top-0 h-screen w-[76px] xl:w-[244px] shrink-0 flex-col border-r ig-border ig-surface px-2.5 xl:px-3 py-6">
      <div className="xl:px-3 mb-6 flex justify-center xl:justify-start"><BrandLogo compact={false} /></div>
      <nav className="flex flex-col gap-1">
        {NAV.map(({ view: v, label, Icon }) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`flex items-center justify-center xl:justify-start gap-4 rounded-[10px] p-3 xl:px-3 transition-colors hover:ig-subtle ${view === v ? 'font-bold' : 'font-medium'}`}
          >
            <div className="relative">
              <Icon size={25} strokeWidth={view === v ? 2.4 : 1.8} fill={view === v && v === 'home' ? 'currentColor' : 'none'} />
              {v === 'messages' && count > 0 && <span className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#ed4956] text-white text-[10px] font-bold flex items-center justify-center">{count}</span>}
            </div>
            <span className="hidden xl:inline">{label}</span>
          </button>
        ))}
        <button
          onClick={() => openModal({ type: 'create-post' })}
          className="flex items-center justify-center xl:justify-start gap-4 rounded-[10px] p-3 xl:px-3 transition-colors hover:ig-subtle font-medium"
        >
          <PlusSquare size={25} strokeWidth={1.8} />
          <span className="hidden xl:inline">Create</span>
        </button>
      </nav>
      <div className="mt-auto flex flex-col gap-1">
        <div className="hidden xl:flex items-center gap-2 px-3 py-2 text-[11px] ig-muted">
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-[#16a34a]' : 'bg-[#f59e0b] animate-pulse'}`} />
          {connected ? 'Live · Real-time connected' : 'Reconnecting...'}
        </div>
        <button onClick={toggleDark} className="flex items-center justify-center xl:justify-start gap-4 rounded-[10px] p-3 xl:px-3 hover:ig-subtle">
          {dark ? <Sun size={23} /> : <Moon size={23} />}
          <span className="hidden xl:inline">{dark ? 'Light mode' : 'Dark mode'}</span>
        </button>
        <button onClick={logout} className="flex items-center justify-center xl:justify-start gap-4 rounded-[10px] p-3 xl:px-3 hover:ig-subtle">
          <LogOut size={23} />
          <span className="hidden xl:inline">Switch username</span>
        </button>
        {session && (
          <button
            onClick={() => setView('profile')}
            className="flex items-center justify-center xl:justify-start gap-3 rounded-[10px] p-2 xl:px-3 hover:ig-subtle text-left"
          >
            <Avatar user={me || session} size={34} online={online.includes(session.username)} />
            <div className="hidden xl:block min-w-0">
              <div className="font-semibold text-[13px] truncate">{session.username}</div>
              <div className="text-[11px] ig-muted">@{session.username}</div>
            </div>
          </button>
        )}
      </div>
    </aside>
  );
}

export function MobileHeader() {
  const setView = useChatStore(s => s.setView);
  const connected = useChatStore(s => s.connected);
  return (
    <div className="md:hidden sticky top-0 z-20 flex items-center justify-between px-4 py-3 border-b ig-border ig-surface">
      <button onClick={() => setView('home')}><BrandLogo /></button>
      <div className="flex items-center gap-2">
        <span title={connected ? 'Live' : 'Reconnecting...'} className={`w-2 h-2 rounded-full ${connected ? 'bg-[#16a34a]' : 'bg-[#f59e0b] animate-pulse'}`} />
        <button onClick={() => useChatStore.getState().openModal({ type: 'create-story' })} className="ig-icon-btn"><PlusSquare size={23} /></button>
        <button onClick={() => useChatStore.getState().toggleDark()} className="ig-icon-btn">
          {useChatStore(s => s.dark) ? <Sun size={22} /> : <Moon size={22} />}
        </button>
      </div>
    </div>
  );
}

export function MobileNav() {
  const view = useChatStore(s => s.view);
  const setView = useChatStore(s => s.setView);
  const count = useChatStore(s => Object.values(s.unread).reduce((a, b) => a + b, 0));
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 h-14 z-30 flex border-t ig-border ig-surface">
      {NAV.map(({ view: v, Icon }) => (
        <button key={v} onClick={() => setView(v)} className="flex-1 flex items-center justify-center relative">
          <Icon size={24} strokeWidth={view === v ? 2.4 : 1.8} fill={view === v && v === 'home' ? 'currentColor' : 'none'} />
          {v === 'messages' && count > 0 && (
            <span className="absolute top-1 right-[calc(50%-18px)] min-w-[16px] h-4 px-1 rounded-full bg-[#ed4956] text-white text-[10px] font-bold flex items-center justify-center">{count}</span>
          )}
        </button>
      ))}
    </nav>
  );
}
