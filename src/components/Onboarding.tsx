import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import { AVATARS, COLORS, rememberedUsername } from '../lib/utils';
import { SECURITY_QUESTIONS } from '../security';
import { useChatStore } from '../store';
import { BrandLogo } from './Brand';

const emptyAnswers = () => SECURITY_QUESTIONS.map(() => '');

export function Onboarding() {
  const [mode, setMode] = useState<'login' | 'signup' | 'recover'>('login');
  const [username, setUsername] = useState(rememberedUsername());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [color, setColor] = useState(COLORS[0]);
  const [signupAnswers, setSignupAnswers] = useState<string[]>(emptyAnswers);
  const [recoverQuestions, setRecoverQuestions] = useState<string[] | null>(null);
  const [recoverAnswers, setRecoverAnswers] = useState<string[]>(emptyAnswers);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const setSession = useChatStore(s => s.setSession);

  const finding = mode === 'recover' && recoverQuestions === null;
  const submitLabel = mode === 'signup' ? 'Create account' : mode === 'recover' ? (finding ? 'Find my account' : 'Reset password') : 'Log in';
  const busyLabel = mode === 'signup' ? 'Creating...' : mode === 'recover' ? (finding ? 'Searching...' : 'Resetting...') : 'Logging in...';

  function switchMode(next: 'login' | 'signup' | 'recover') {
    setMode(next);
    setError('');
    setNotice('');
    setPassword('');
    setRecoverQuestions(null);
    setRecoverAnswers(emptyAnswers());
  }

  function updateList(list: string[], setList: (v: string[]) => void, index: number, value: string) {
    setList(list.map((a, i) => (i === index ? value : a)));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    const clean = username.trim().toLowerCase();
    if (!/^[a-z0-9._]{3,20}$/.test(clean)) return setError('Use 3–20 letters, numbers, dots or underscores.');
    if (finding) {
      setBusy(true);
      try {
        const { questions } = await api.securityQuestions(clean);
        setRecoverQuestions(questions);
        setRecoverAnswers(questions.map(() => ''));
      } catch (err: any) {
        setError(err.message || 'Could not find account');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (mode === 'signup' && signupAnswers.some(a => !a.trim())) return setError('Please answer all 5 security questions.');
    if (mode === 'recover' && recoverAnswers.some(a => !a.trim())) return setError('Please answer all 5 security questions.');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { user } = await api.signup(clean, password, avatar, color, signupAnswers.map(a => a.trim()));
        setSession({ username: user.username, id: user.id, avatar: user.avatar, color: user.color, bio: user.bio });
      } else if (mode === 'recover') {
        await api.recover(clean, recoverAnswers.map(a => a.trim()), password);
        switchMode('login');
        setNotice(`Password reset for @${clean}. Log in with your username and the new password.`);
      } else {
        const { user, id: sessionId } = await api.login(clean, password);
        setSession({ username: user.username, id: sessionId, avatar: user.avatar, color: user.color, bio: user.bio });
      }
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    } catch (err: any) {
      setError(err.message || 'Could not continue');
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
        <div className="flex items-center gap-3.5 mb-6">
          <BrandLogo />
        </div>

        <div className="flex gap-1 ig-subtle rounded-[10px] p-1 mb-6">
          <button type="button" onClick={() => switchMode('login')} className={`flex-1 py-2 rounded-[8px] text-sm font-semibold transition-colors ${mode === 'login' ? 'ig-surface shadow-sm' : 'ig-muted'}`}>Log in</button>
          <button type="button" onClick={() => switchMode('signup')} className={`flex-1 py-2 rounded-[8px] text-sm font-semibold transition-colors ${mode === 'signup' ? 'ig-surface shadow-sm' : 'ig-muted'}`}>Sign up</button>
        </div>

        <form onSubmit={submit}>
          <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2">Username</label>
          <div className="flex items-center gap-1 border ig-border ig-subtle rounded-[10px] px-3.5 focus-within:border-[#0095f6] transition-colors">
            <span className="ig-muted font-semibold text-base">@</span>
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="yourname"
              maxLength={20}
              autoComplete="username"
              spellCheck={false}
              autoFocus
              disabled={mode === 'recover' && recoverQuestions !== null}
              className="flex-1 bg-transparent py-3 font-semibold text-[15px] disabled:opacity-60"
            />
          </div>

          {!finding && (
            <>
              <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2 mt-4">{mode === 'recover' ? 'New password' : 'Password'}</label>
              <div className="flex items-center gap-1 border ig-border ig-subtle rounded-[10px] px-3.5 focus-within:border-[#0095f6] transition-colors">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : mode === 'recover' ? 'New password (6+ chars)' : 'Your password'}
                  maxLength={72}
                  autoComplete={mode === 'signup' || mode === 'recover' ? 'new-password' : 'current-password'}
                  className="flex-1 bg-transparent py-3 text-[15px]"
                />
                <button type="button" onClick={() => setShowPassword(v => !v)} className="ig-icon-btn" title={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </>
          )}
          <p className="text-xs text-[#ed4956] min-h-[20px] mt-1.5">{error}</p>

          {mode === 'signup' && (
            <>
              <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-1 mt-2">Security questions</label>
              <p className="text-[11px] ig-muted mb-1">Answer all 5. You will need them to reset your password.</p>
              {SECURITY_QUESTIONS.map((question, i) => (
                <div key={question} className="mt-3">
                  <label className="block text-[12px] font-semibold mb-1.5">{i + 1}. {question}</label>
                  <input
                    value={signupAnswers[i]}
                    onChange={e => updateList(signupAnswers, setSignupAnswers, i, e.target.value)}
                    placeholder="Your answer"
                    maxLength={100}
                    autoComplete="off"
                    spellCheck={false}
                    className="ig-input"
                  />
                </div>
              ))}

              <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2 mt-5">Pick an avatar</label>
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
            </>
          )}

          {mode === 'recover' && recoverQuestions && (
            <>
              <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2 mt-2">Security questions</label>
              <p className="text-[11px] ig-muted mb-1">Answer all 5 questions to reset the password for @{username.trim().toLowerCase()}.</p>
              {recoverQuestions.map((question, i) => (
                <div key={question} className="mt-3">
                  <label className="block text-[12px] font-semibold mb-1.5">{i + 1}. {question}</label>
                  <input
                    value={recoverAnswers[i]}
                    onChange={e => updateList(recoverAnswers, setRecoverAnswers, i, e.target.value)}
                    placeholder="Your answer"
                    maxLength={100}
                    autoComplete="off"
                    spellCheck={false}
                    className="ig-input"
                  />
                </div>
              ))}
              <p className="text-[12px] ig-muted mt-3">
                Wrong account?{' '}
                <button type="button" onClick={() => { setRecoverQuestions(null); setRecoverAnswers(emptyAnswers()); setPassword(''); }} className="text-[#0095f6] font-semibold">Use a different username</button>
              </p>
            </>
          )}

          <button type="submit" disabled={busy} className="ig-btn ig-btn-primary w-full mt-7 py-3">
            {busy ? busyLabel : submitLabel}
          </button>
        </form>

        {mode === 'login' && (
          <p className="text-[12px] ig-muted text-center mt-4">
            Forgot your password?{' '}
            <button type="button" onClick={() => switchMode('recover')} className="text-[#0095f6] font-semibold">Recover with security questions</button>
          </p>
        )}

        <p className="text-[12px] ig-muted text-center mt-5 leading-relaxed">
          {mode === 'signup'
            ? 'No email or phone needed. Answer the 5 security questions so you can reset your password later.'
            : mode === 'recover'
              ? (finding ? 'Enter your username to load your security questions.' : 'Answer all 5 security questions and choose a new password.')
              : 'Log in with your username and password, or sign up to create a new account.'}
        </p>
        <p className="text-[12px] ig-muted text-center mt-2 leading-relaxed">
          Open a new tab with another username to chat &amp; call in real time.
        </p>
        {notice && <p className="text-[12px] text-[#00b894] text-center mt-4">{notice}</p>}
      </div>
    </div>
  );
}
