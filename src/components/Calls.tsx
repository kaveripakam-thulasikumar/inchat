import { Phone, PhoneIncoming, PhoneMissed, Video } from 'lucide-react';
import { startCall } from '../lib/call';
import { timeAgo, durationText } from '../lib/utils';
import { useChatStore } from '../store';
import { Avatar } from './Avatar';

export function Calls() {
  const session = useChatStore(s => s.session)!;
  const users = useChatStore(s => s.users);
  const online = useChatStore(s => s.online);
  const calls = useChatStore(s => s.calls);
  const setView = useChatStore(s => s.setView);

  const onlineOthers = users.filter(u => u.username !== session.username && online.includes(u.username));

  return (
    <div>
      <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b ig-border ig-surface">
        <h2 className="text-xl font-bold">Calls</h2>
        <span className="text-xs ig-muted">HD audio &amp; video</span>
      </div>

      <div className="px-5 pt-5">
        <div className="text-[11px] font-bold uppercase tracking-wider ig-muted mb-2">Call someone online</div>
        {onlineOthers.length ? onlineOthers.map(u => (
          <div key={u.username} className="flex items-center gap-3 py-2.5 border-b ig-border">
            <Avatar user={u} size={42} online onClick={() => setView('profile', u.username)} />
            <div className="flex-1 min-w-0">
              <button onClick={() => setView('profile', u.username)} className="font-semibold text-sm block truncate">{u.username}</button>
              <div className="text-xs ig-muted">Online now</div>
            </div>
            <button onClick={() => startCall(u.username, 'audio')} title="Audio call" className="w-10 h-10 rounded-full bg-[#e8f7e8] text-[#16a34a] dark:bg-[#1e2f22] flex items-center justify-center hover:brightness-95">
              <Phone size={18} />
            </button>
            <button onClick={() => startCall(u.username, 'video')} title="Video call" className="w-10 h-10 rounded-full bg-[#e8f1ff] text-[#0095f6] dark:bg-[#1b2a3a] flex items-center justify-center hover:brightness-95">
              <Video size={19} />
            </button>
          </div>
        )) : (
          <p className="text-sm ig-muted py-4">Nobody else is online yet. Open another window with a different username to try a call.</p>
        )}
      </div>

      <div className="px-5 pt-4">
        <div className="text-[11px] font-bold uppercase tracking-wider ig-muted mb-2">Recent calls</div>
        {calls.length ? calls.map(c => {
          const peer = c.from === session.username ? c.to : c.from;
          const u = users.find(x => x.username === peer);
          const missed = c.status === 'missed' || c.status === 'declined' || c.status === 'busy';
          const incoming = c.to === session.username;
          return (
            <div key={c.id} className="flex items-center gap-3 py-3 border-b ig-border">
              <Avatar user={u || { username: peer, avatar: '👤', color: '#833ab4' }} size={42} onClick={() => setView('profile', peer)} />
              <div className="flex-1 min-w-0">
                <button onClick={() => setView('profile', peer)} className={`font-semibold text-sm block truncate ${missed ? 'text-[#ed4956]' : ''}`}>{peer}</button>
                <div className="text-xs ig-muted flex items-center gap-1.5">
                  {c.status === 'missed' ? <PhoneMissed size={13} className="text-[#ed4956]" /> : incoming ? <PhoneIncoming size={13} /> : <Phone size={13} />}
                  {incoming ? 'Incoming' : 'Outgoing'} · {c.type === 'video' ? 'video' : 'audio'} · {c.duration ? durationText(c.duration) : c.status}
                  <span className="ml-1">· {timeAgo(c.createdAt)}</span>
                </div>
              </div>
              <button onClick={() => startCall(peer, 'audio')} title="Audio call" className="w-9 h-9 rounded-full ig-subtle flex items-center justify-center hover:ig-border"><Phone size={17} /></button>
              <button onClick={() => startCall(peer, 'video')} title="Video call" className="w-9 h-9 rounded-full ig-subtle flex items-center justify-center hover:ig-border"><Video size={18} /></button>
            </div>
          );
        }) : <p className="text-sm ig-muted py-3">No calls yet.</p>}
      </div>
    </div>
  );
}
