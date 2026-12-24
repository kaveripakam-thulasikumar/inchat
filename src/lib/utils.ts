export const AVATARS = ['😊', '🦊', '🌸', '⚡️', '🐼', '🦁', '🐙', '🌈', '🚀', '🎧', '☕️', '🔥', '✨', '🐱', '🍕', '🎮'];
export const COLORS = ['#ff6b9d', '#f58529', '#833ab4', '#0095f6', '#00b894', '#e17055', '#6c5ce7', '#0984e3'];
export const GRADIENTS: Array<[string, string]> = [
  ['#f58529', '#dd2a7b'], ['#833ab4', '#0095f6'], ['#00b894', '#0984e3'],
  ['#ff6b9d', '#f58529'], ['#6c5ce7', '#e17055']
];

export function timeAgo(ts: number): string {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h';
  if (s < 604800) return Math.floor(s / 86400) + 'd';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function clockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function durationText(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

export function compressImage(file: File, maxDim = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Choose an image file.'));
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Could not load image.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.readAsDataURL(file);
  });
}

export function gradientStoryImage(gradient: number, text: string): string {
  const [a, b] = GRADIENTS[gradient] || GRADIENTS[0];
  const safe = text.replace(/[<>&"']/g, '').slice(0, 60);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${a}"/><stop offset="100%" stop-color="${b}"/></linearGradient></defs><rect width="720" height="1280" fill="url(#g)"/><text x="360" y="640" text-anchor="middle" font-family="Arial,sans-serif" font-size="64" font-weight="700" fill="#fff">${safe}</text></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

export function newSessionId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 24);
}

const SESSION_KEY = 'instachat.session';
const LAST_USER_KEY = 'instachat.lastUsername';
export interface Session {
  username: string;
  id: string;
  avatar: string;
  color: string;
  bio: string;
}

export function loadSession(): Session | null {
  try {
    let raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) {
      const legacy = localStorage.getItem(SESSION_KEY);
      if (legacy) {
        sessionStorage.setItem(SESSION_KEY, legacy);
        localStorage.removeItem(SESSION_KEY);
        raw = legacy;
      }
    }
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s?.username && s?.id ? s : null;
  } catch { return null; }
}

export function saveSession(s: Session | null) {
  if (s) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    localStorage.setItem(LAST_USER_KEY, s.username);
  } else {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  }
}

export function rememberedUsername(): string {
  try { return localStorage.getItem(LAST_USER_KEY) || ''; } catch { return ''; }
}

let ringCtx: AudioContext | null = null;
export function startRingtone() {
  stopRingtone();
  try {
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.gain.value = 0.07;
    gain.connect(ctx.destination);
    let next = ctx.currentTime;
    for (let i = 0; i < 40; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = i % 2 ? 660 : 520;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, next);
      g.gain.linearRampToValueAtTime(1, next + 0.05);
      g.gain.exponentialRampToValueAtTime(0.01, next + 0.4);
      osc.connect(g).connect(gain);
      osc.start(next);
      osc.stop(next + 0.42);
      next += 0.55;
    }
    ringCtx = ctx;
  } catch {}
}
export function stopRingtone() {
  if (ringCtx) { ringCtx.close().catch(() => {}); ringCtx = null; }
}
