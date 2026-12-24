import { create } from 'zustand';
import type { BootstrapData, CallLog, DM, Message, Post, Story, User, View } from './types';
import { loadSession, saveSession, type Session } from './lib/utils';

export type ModalState =
  | { type: 'create-post' }
  | { type: 'create-story' }
  | { type: 'edit-profile' }
  | { type: 'story-viewer'; author: string }
  | { type: 'post-detail'; postId: string }
  | { type: 'new-chat'; postId?: string }
  | { type: 'user-list'; title: string; names: string[] }
  | null;

export interface CallUI {
  status: 'calling' | 'ringing' | 'connecting' | 'active';
  peer: string;
  type: 'audio' | 'video';
  elapsed: number;
  incoming?: { callId: string; offer: RTCSessionDescriptionInit };
}

interface Toast { id: number; text: string; kind: 'info' | 'error' | 'success' }

interface ChatState {
  session: Session | null;
  ready: boolean;
  connected: boolean;
  users: User[];
  posts: Post[];
  stories: Story[];
  follows: Record<string, string[]>;
  dms: DM[];
  calls: CallLog[];
  online: string[];
  view: View;
  profileUser: string | null;
  activePeer: string | null;
  threadOpen: boolean;
  unread: Record<string, number>;
  typing: Record<string, boolean>;
  search: string;
  dark: boolean;
  toasts: Toast[];
  modal: ModalState;
  callUI: CallUI | null;

  setSession: (s: Session | null) => void;
  logout: () => void;
  setConnected: (connected: boolean) => void;
  setBootstrap: (data: BootstrapData) => void;
  setView: (view: View, payload?: string) => void;
  selectPeer: (peer: string) => void;
  setThreadOpen: (open: boolean) => void;
  setUsers: (users: User[]) => void;
  setOnline: (online: string[]) => void;
  setFollows: (follows: Record<string, string[]>) => void;
  upsertPost: (post: Post) => void;
  removePost: (id: string) => void;
  addStory: (story: Story) => void;
  addMessage: (peer: string, message: Message) => void;
  markRead: (peer: string) => void;
  setTyping: (peer: string, active: boolean) => void;
  addCallLog: (call: CallLog) => void;
  setSearch: (q: string) => void;
  toggleDark: () => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  openModal: (modal: ModalState) => void;
  closeModal: () => void;
  setCallUI: (ui: CallUI | null) => void;
}

const savedDark = localStorage.getItem('instachat.dark') === '1';
document.documentElement.classList.toggle('dark', savedDark);

let toastId = 0;

function upsertDM(dms: DM[], peer: string, message: Message, me: string): DM[] {
  const idx = dms.findIndex(d => d.participants.includes(peer));
  if (idx < 0) {
    return [{ id: [me, peer].sort().join('::'), participants: [me, peer], messages: [message], createdAt: Date.now() }, ...dms];
  }
  const next = [...dms];
  const dm = next[idx];
  if (dm.messages.some(m => m.id === message.id)) return dms;
  next.splice(idx, 1);
  return [{ ...dm, messages: [...dm.messages, message].slice(-100) }, ...next];
}

export const useChatStore = create<ChatState>((set, get) => ({
  session: loadSession(),
  ready: false,
  connected: false,
  users: [],
  posts: [],
  stories: [],
  follows: {},
  dms: [],
  calls: [],
  online: [],
  view: 'home',
  profileUser: null,
  activePeer: null,
  threadOpen: false,
  unread: {},
  typing: {},
  search: '',
  dark: savedDark,
  toasts: [],
  modal: null,
  callUI: null,

  setSession: (s) => { saveSession(s); set({ session: s }); },
  logout: () => { saveSession(null); set({ session: null, ready: false, connected: false, view: 'home', activePeer: null, callUI: null, modal: null, dms: [], calls: [], unread: {} }); },
  setConnected: (connected) => set({ connected }),

  setBootstrap: (data) => set({
    ready: true,
    users: data.users,
    posts: data.posts,
    stories: data.stories,
    follows: data.follows,
    dms: data.dms,
    calls: data.calls,
    online: data.online
  }),

  setView: (view, payload) => set({
    view,
    profileUser: view === 'profile' ? (payload || get().session?.username || null) : null
  }),

  selectPeer: (peer) => set((s) => {
    const unread = { ...s.unread };
    delete unread[peer];
    return { activePeer: peer, view: 'messages', threadOpen: true, unread };
  }),
  setThreadOpen: (open) => set({ threadOpen: open }),
  setUsers: (users) => set({ users }),
  setOnline: (online) => set({ online }),
  setFollows: (follows) => set({ follows }),

  upsertPost: (post) => set((s) => {
    const i = s.posts.findIndex(p => p.id === post.id);
    if (i < 0) return { posts: [post, ...s.posts] };
    const posts = [...s.posts];
    posts[i] = post;
    return { posts };
  }),
  removePost: (id) => set((s) => ({ posts: s.posts.filter(p => p.id !== id) })),
  addStory: (story) => set((s) => ({ stories: [...s.stories, story] })),

  addMessage: (peer, message) => set((s) => {
    const me = s.session?.username || '';
    const dms = upsertDM(s.dms, peer, message, me);
    const isViewing = s.view === 'messages' && s.activePeer === peer && s.threadOpen;
    if (message.from === peer && !isViewing) {
      return { dms, unread: { ...s.unread, [peer]: (s.unread[peer] || 0) + 1 } };
    }
    return { dms };
  }),
  markRead: (peer) => set((s) => {
    let changed = false;
    const dms = s.dms.map(dm => {
      if (!dm.participants.includes(peer)) return dm;
      const messages = dm.messages.map(m => {
        if (m.from === peer && !m.read) { changed = true; return { ...m, read: true }; }
        return m;
      });
      return changed ? { ...dm, messages } : dm;
    });
    const unread = { ...s.unread };
    delete unread[peer];
    return changed ? { dms, unread } : { unread };
  }),
  setTyping: (peer, active) => set((s) => ({ typing: { ...s.typing, [peer]: active } })),
  addCallLog: (call) => set((s) => ({ calls: s.calls.some(c => c.id === call.id) ? s.calls : [call, ...s.calls] })),
  setSearch: (search) => set({ search }),
  toggleDark: () => set((s) => {
    const dark = !s.dark;
    localStorage.setItem('instachat.dark', dark ? '1' : '0');
    document.documentElement.classList.toggle('dark', dark);
    return { dark };
  }),
  toast: (text, kind = 'info') => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
    setTimeout(() => get().dismissToast(id), 3400);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter(t => t.id !== id) })),
  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),
  setCallUI: (callUI) => set({ callUI })
}));
