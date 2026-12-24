import { MessageCircle } from 'lucide-react';
import { useChatStore } from '../store';
import { Avatar } from './Avatar';
import { api } from '../lib/api';

export function Rightbar() {
  const session = useChatStore(s => s.session)!;
  const users = useChatStore(s => s.users);
  const online = useChatStore(s => s.online);
  const follows = useChatStore(s => s.follows);
  const setView = useChatStore(s => s.setView);
  const selectPeer = useChatStore(s => s.selectPeer);
  const logout = useChatStore(s => s.logout);
  const me = users.find(u => u.username === session.username);

  const following = follows[session.username] || [];
  const suggestions = users.filter(u => u.username !== session.username && !following.includes(u.username)).slice(0, 6);
  const onlineOthers = users.filter(u => u.username !== session.username && online.includes(u.username));

  async function toggleFollow(name: string) {
    const active = !following.includes(name);
    try {
      const { follows } = await api.follow(name, active);
      useChatStore.getState().setFollows(follows);
    } catch (e: any) { useChatStore.getState().toast(e.message, 'error'); }
  }

  return (
    <aside className="hidden lg:block sticky top-0 h-screen w-[300px] shrink-0 py-7 px-2 overflow-y-auto thin-scroll">
      <div className="flex items-center gap-2.5 px-2 pb-5">
        <Avatar user={me || session} size={44} online />
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-[13px] truncate">{session.username}</div>
          <div className="text-xs ig-muted truncate">{session.bio || 'Online'}</div>
        </div>
        <button onClick={logout} title="Switch username" className="text-xs font-semibold ig-muted hover:text-[var(--text)]">Switch</button>
      </div>

      <div className="flex items-center justify-between px-2 mb-2">
        <h3 className="text-[13px] font-semibold ig-muted">Suggestions for you</h3>
        <button onClick={() => setView('explore')} className="text-xs font-semibold text-[#0095f6]">See all</button>
      </div>
      {suggestions.map(u => (
        <div key={u.username} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:ig-subtle">
          <Avatar user={u} size={36} onClick={() => setView('profile', u.username)} />
          <div className="flex-1 min-w-0">
            <button onClick={() => setView('profile', u.username)} className="font-semibold text-[13px] block truncate">{u.username}</button>
            <div className="text-[11px] ig-muted">{online.includes(u.username) ? '🟢 Online' : 'Suggested'}</div>
          </div>
          <button onClick={() => toggleFollow(u.username)} className="text-xs font-bold text-[#0095f6]">Follow</button>
        </div>
      ))}
      {!suggestions.length && <p className="px-2 text-xs ig-muted">You follow everyone 🎉</p>}

      <div className="px-2 mt-6 mb-2">
        <h3 className="text-[13px] font-semibold ig-muted">Online now · {onlineOthers.length + 1}</h3>
      </div>
      <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg">
        <Avatar user={me || session} size={36} online />
        <div className="flex-1"><strong className="text-[13px]">{session.username}</strong><div className="text-[11px] ig-muted">You</div></div>
      </div>
      {onlineOthers.map(u => (
        <div key={u.username} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:ig-subtle">
          <Avatar user={u} size={36} online onClick={() => selectPeer(u.username)} />
          <div className="flex-1 min-w-0">
            <button onClick={() => setView('profile', u.username)} className="font-semibold text-[13px] block truncate">{u.username}</button>
            <div className="text-[11px] ig-muted">Available to chat &amp; call</div>
          </div>
          <button onClick={() => selectPeer(u.username)} className="ig-icon-btn"><MessageCircle size={18} /></button>
        </div>
      ))}

      <p className="px-2 mt-6 text-[11px] ig-muted leading-relaxed">
        InstaChat · No email, no phone, no password.<br />Open a new tab with another username to chat &amp; call in real time.
      </p>
    </aside>
  );
}
