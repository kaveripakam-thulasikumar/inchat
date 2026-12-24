import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { AVATARS, COLORS, rememberedUsername, newSessionId } from '../lib/utils';
import { useChatStore } from '../store';
import { BrandLogo } from './Brand';

export function Onboarding() {
  const [username, setUsername] = useState(rememberedUsername());
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [color, setColor] = useState(COLORS[0]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setSession = useChatStore(s => s.setSession);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const clean = username.trim().toLowerCase();
    if (!/^[a-z0-9._]{3,20}$/.test(clean)) return setError('Use 3–20 letters, numbers, dots or underscores.');
    setBusy(true);
    try {
      const id = newSessionId();
      const { user } = await api.register(clean, id, avatar, color);
      const session = { username: user.username, id: user.id, avatar: user.avatar, color: user.color, bio: user.bio };
      setSession(session);
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    } catch (err: any) {
      setError(err.message || 'Could not join');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'radial-gradient(circle at 20% 20%, rgba(245,133,41,.16), transparent 45%), radial-gradient(circle at 80% 80%, rgba(131,58,180,.18), transparent 45%), var(--bg)' }}
    >
      <div className="w-full max-w-[440px] rounded-[20px] border ig-border ig-surface p-8 sm:p-9" style={{ boxShadow: 'var(--shadow)' }}>
        <div className="flex items-center gap-3.5 mb-7">
          <BrandLogo />
        </div>
        <p className="text-[13px] ig-muted -mt-4 mb-6">No email. No phone. No password. Just a username.</p>

        <form onSubmit={submit}>
          <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2">Choose your username</label>
          <div className="flex items-center gap-1 border ig-border ig-subtle rounded-[10px] px-3.5 focus-within:border-[#0095f6] transition-colors">
            <span className="ig-muted font-semibold text-base">@</span>
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="yourname"
              maxLength={20}
              autoComplete="off"
              spellCheck={false}
              autoFocus
              className="flex-1 bg-transparent py-3 font-semibold text-[15px]"
            />
          </div>
          <p className="text-xs text-[#ed4956] min-h-[20px] mt-1.5">{error}</p>

          <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2 mt-2">Pick an avatar</label>
          <div className="flex flex-wrap gap-2">
            {AVATARS.map(a => (
              <button
                type="button"
                key={a}
                onClick={() => setAvatar(a)}
                className={`w-10 h-10 rounded-full text-xl flex items-center justify-center border-2 transition-colors ig-subtle ${avatar === a ? 'border-[#0095f6]' : 'border-transparent'}`}
              >{a}</button>
            ))}
          </div>

          <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2 mt-5">Pick your color</label>
          <div className="flex flex-wrap gap-2">
            {COLORS.map(c => (
              <button
                type="button"
                key={c}
                onClick={() => setColor(c)}
                className={`w-7 h-7 rounded-full border-2 transition-transform ${color === c ? 'border-[var(--text)] scale-110' : 'border-transparent'}`}
                style={{ background: c }}
              />
            ))}
          </div>

          <button type="submit" disabled={busy} className="ig-btn ig-btn-primary w-full mt-7 py-3">
            {busy ? 'Joining...' : 'Start chatting'}
          </button>
        </form>

        <p className="text-[12px] ig-muted text-center mt-5 leading-relaxed">
          Usernames are claimed live. Open a new tab with a different username to try chatting &amp; calling in real time.
        </p>
      </div>
    </div>
  );
}
