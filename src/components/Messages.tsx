import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, CheckCheck, Image as ImageIcon, Phone, Send, Smile, Video } from 'lucide-react';
import { startCall } from '../lib/call';
import { emitTyping, sendMessage, sendRead } from '../lib/socket';
import { clockTime, compressImage } from '../lib/utils';
import { useChatStore } from '../store';
import { Avatar } from './Avatar';

const EMOJIS = ['😊', '😂', '❤️', '🔥', '✨', '👍', '😍', '🎉', '🙌', '😎', '💯', '🥰'];

export function Messages() {
  const session = useChatStore(s => s.session)!;
  const users = useChatStore(s => s.users);
  const online = useChatStore(s => s.online);
  const dms = useChatStore(s => s.dms);
  const unread = useChatStore(s => s.unread);
  const typing = useChatStore(s => s.typing);
  const activePeer = useChatStore(s => s.activePeer);
  const threadOpen = useChatStore(s => s.threadOpen);
  const selectPeer = useChatStore(s => s.selectPeer);
  const setThreadOpen = useChatStore(s => s.setThreadOpen);
  const openModal = useChatStore(s => s.openModal);
  const toast = useChatStore(s => s.toast);

  const [draft, setDraft] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<number | null>(null);

  const conversations = [...dms].sort((a, b) => {
    const last = (d: typeof dms[number]) => d.messages.at(-1)?.createdAt || d.createdAt;
    return last(b) - last(a);
  });
  const peerUsers = users.filter(u => u.username !== session.username);
  const suggestedPeers = peerUsers.filter(u => !dms.some(d => d.participants.includes(u.username)));

  const currentDM = activePeer ? dms.find(d => d.participants.includes(activePeer)) : null;
  const messages = currentDM?.messages || [];
  const peerUser = users.find(u => u.username === activePeer);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activePeer, messages.length]);

  useEffect(() => {
    if (activePeer && threadOpen) sendRead(activePeer);
  }, [activePeer, threadOpen, messages.length]);

  function handleChange(value: string) {
    setDraft(value);
    if (!activePeer) return;
    emitTyping(activePeer, true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => emitTyping(activePeer!, false), 1400);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activePeer || sending) return;
    setDraft('');
    setSending(true);
    emitTyping(activePeer, false);
    const res = await sendMessage(activePeer, text);
    if (res.error) { toast(res.error, 'error'); setDraft(text); }
    setSending(false);
  }

  async function pickImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePeer) return;
    try {
      const image = await compressImage(file, 1000, 0.75);
      const res = await sendMessage(activePeer, '', image);
      if (res.error) toast(res.error, 'error');
    } catch (err: any) { toast(err.message, 'error'); }
  }

  return (
    <div className="grid md:grid-cols-[235px_minmax(0,1fr)] h-[calc(100dvh-58px)] md:h-[calc(100vh-69px)]">
      <div className={`border-r ig-border overflow-y-auto thin-scroll ${threadOpen ? 'hidden md:block' : 'block'}`}>
        <div className="flex items-center justify-between px-4 py-3.5 font-bold text-[15px]">
          <span>{session.username}</span>
          <button onClick={() => openModal({ type: 'new-chat' })} className="text-xs font-semibold text-[#0095f6]">New message</button>
        </div>
        <div className="text-[11px] font-bold uppercase tracking-wider ig-muted px-4 pt-2 pb-1">Messages</div>
        {conversations.map(dm => {
          const peerName = dm.participants.find(p => p !== session.username)!;
          const u = users.find(x => x.username === peerName);
          const last = dm.messages.at(-1);
          return (
            <button
              key={dm.id}
              onClick={() => selectPeer(peerName)}
              className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-left hover:ig-subtle ${activePeer === peerName ? 'ig-subtle' : ''}`}
            >
              <Avatar user={u || { username: peerName, avatar: '👤', color: '#833ab4' }} size={48} online={online.includes(peerName)} />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-[13px] truncate">{peerName}</div>
                <div className="text-xs ig-muted truncate">{last ? (last.image ? '📷 Photo' : last.text) : 'Start chatting'}</div>
              </div>
              {unread[peerName] > 0 && <span className="w-2 h-2 rounded-full bg-[#0095f6] shrink-0" />}
            </button>
          );
        })}
        {suggestedPeers.length > 0 && (
          <>
            <div className="text-[11px] font-bold uppercase tracking-wider ig-muted px-4 pt-4 pb-1">People to message</div>
            {suggestedPeers.map(u => (
              <button key={u.username} onClick={() => selectPeer(u.username)} className="w-full flex items-center gap-2.5 px-4 py-2 text-left hover:ig-subtle">
                <Avatar user={u} size={40} online={online.includes(u.username)} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-[13px] truncate">{u.username}</div>
                  <div className="text-xs ig-muted">{online.includes(u.username) ? '🟢 Online' : 'Offline'}</div>
                </div>
              </button>
            ))}
          </>
        )}
      </div>

      <div className={`flex flex-col min-w-0 ${threadOpen ? 'flex' : 'hidden md:flex'}`}>
        {activePeer ? (
          <>
            <div className="flex items-center gap-2.5 px-4 py-2.5 border-b ig-border">
              <button onClick={() => setThreadOpen(false)} className="ig-icon-btn md:hidden"><ArrowLeft size={22} /></button>
              <Avatar user={peerUser || { username: activePeer, avatar: '👤', color: '#833ab4' }} size={38} online={online.includes(activePeer)} onClick={() => useChatStore.getState().setView('profile', activePeer)} />
              <div className="flex-1 min-w-0">
                <button onClick={() => useChatStore.getState().setView('profile', activePeer)} className="font-bold text-sm block truncate">{activePeer}</button>
                <div className="text-[11px] ig-muted">
                  {typing[activePeer] ? 'typing...' : online.includes(activePeer) ? '🟢 Active now' : 'Offline'}
                </div>
              </div>
              <button onClick={() => startCall(activePeer, 'audio')} className="ig-icon-btn" title="Audio call"><Phone size={20} /></button>
              <button onClick={() => startCall(activePeer, 'video')} className="ig-icon-btn" title="Video call"><Video size={21} /></button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-1.5">
              {messages.map(m => {
                const mine = m.from === session.username;
                return (
                  <div key={m.id} className={`flex items-end gap-2 max-w-[82%] ${mine ? 'self-end flex-row-reverse msg-mine' : 'self-start msg-theirs'}`}>
                    {!mine && <Avatar user={peerUser || { username: activePeer, avatar: '👤', color: '#833ab4' }} size={26} />}
                    <div>
                      <div className="msg-bubble">
                        {m.image && <img src={m.image} alt="Shared" className="max-w-[220px] max-h-[240px] rounded-[10px] block mb-1" />}
                        {m.text}
                      </div>
                      <div className="text-[10px] ig-muted mt-1 flex items-center gap-1" style={mine ? { justifyContent: 'flex-end' } : {}}>
                        {clockTime(m.createdAt)}
                        {mine && <CheckCheck size={13} className={m.read ? 'text-[#0095f6]' : ''} />}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {showEmoji && (
              <div className="flex flex-wrap gap-1 px-4 pb-2">
                {EMOJIS.map(e => <button key={e} onClick={() => handleChange(draft + e)} className="text-xl p-1 rounded hover:ig-subtle">{e}</button>)}
              </div>
            )}

            <form onSubmit={submit} className="flex items-center gap-2 border-t ig-border px-3 py-2.5">
              <button type="button" onClick={() => setShowEmoji(v => !v)} className="ig-icon-btn" title="Emoji"><Smile size={21} /></button>
              <label className="ig-icon-btn cursor-pointer" title="Send photo">
                <ImageIcon size={21} />
                <input type="file" accept="image/*" className="hidden" onChange={pickImage} />
              </label>
              <input
                value={draft}
                onChange={e => handleChange(e.target.value)}
                placeholder="Message..."
                maxLength={2000}
                className="flex-1 border ig-border ig-subtle rounded-full px-4 py-2 text-[13px] focus:border-[#0095f6]"
              />
              <button type="submit" disabled={!draft.trim()} className="ig-icon-btn text-[#0095f6] disabled:opacity-40" title="Send"><Send size={21} /></button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
            <div className="w-16 h-16 rounded-full ig-subtle flex items-center justify-center"><Send size={28} className="ig-muted" /></div>
            <div>
              <h3 className="text-lg font-bold">Your messages</h3>
              <p className="text-sm ig-muted mt-1">Pick someone online and say hi. No friend request needed.</p>
            </div>
            <button onClick={() => openModal({ type: 'new-chat' })} className="ig-btn ig-btn-primary">New message</button>
          </div>
        )}
      </div>
    </div>
  );
}
