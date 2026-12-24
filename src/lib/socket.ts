import { io, type Socket } from 'socket.io-client';
import { api } from './api';
import { useChatStore } from '../store';
import { bindCallSocket, handleCallEvent, handleSocketDisconnect } from './call';

let socket: Socket | null = null;
let syncSeq = 0;

function notify(title: string, body: string, toastText = body) {
  const store = useChatStore.getState();
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body }); } catch { store.toast(toastText, 'info'); }
  } else {
    store.toast(toastText, 'info');
  }
}

function resync() {
  const seq = ++syncSeq;
  api.bootstrap()
    .then(data => {
      if (seq === syncSeq) useChatStore.getState().setBootstrap(data);
    })
    .catch(e => {
      if (seq !== syncSeq) return;
      if (e?.message === 'Session expired') useChatStore.getState().logout();
    });
}

export function getSocket() {
  return socket;
}

export function connectSocket() {
  socket?.disconnect();
  const s = io({
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5000
  });
  socket = s;
  bindCallSocket(s);
  useChatStore.getState().setConnected(false);

  s.on('connect', () => {
    const session = useChatStore.getState().session;
    if (!session) { s.disconnect(); return; }
    s.emit('join', { username: session.username, id: session.id });
    useChatStore.getState().setConnected(true);
    resync();
  });

  s.on('disconnect', () => {
    useChatStore.getState().setConnected(false);
    useChatStore.setState({ typing: {} });
    handleSocketDisconnect();
  });

  s.on('auth:error', (msg: string) => {
    useChatStore.getState().toast(msg, 'error');
    useChatStore.getState().logout();
  });

  s.on('users:changed', (users) => useChatStore.getState().setUsers(users));
  s.on('presence', (online) => {
    const store = useChatStore.getState();
    store.setOnline(online);
    const live = new Set(online);
    const stale = Object.keys(store.typing).filter(u => !live.has(u));
    if (stale.length) useChatStore.setState(s => {
      const typing = { ...s.typing };
      for (const u of stale) delete typing[u];
      return { typing };
    });
  });
  s.on('follows:changed', (follows) => useChatStore.getState().setFollows(follows));
  s.on('post:new', (post) => useChatStore.getState().upsertPost(post));
  s.on('post:updated', (post) => useChatStore.getState().upsertPost(post));
  s.on('post:deleted', (id) => useChatStore.getState().removePost(id));
  s.on('story:new', (story) => useChatStore.getState().addStory(story));
  s.on('call:log', (call) => useChatStore.getState().addCallLog(call));
  s.on('activity', ({ kind, by, text }: { kind: string; by: string; text?: string }) => {
    if (by === useChatStore.getState().session?.username) return;
    if (kind === 'like') notify(by, `${by} liked your post`);
    else if (kind === 'comment') notify(by, `${by} commented: "${text || ''}"`, `${by} commented on your post`);
    else if (kind === 'follow') notify(by, `${by} started following you`);
  });

  s.on('message:new', ({ peer, message }) => {
    const store = useChatStore.getState();
    store.addMessage(peer, message);
    if (message.from === peer) {
      if (store.view === 'messages' && store.activePeer === peer && store.threadOpen) {
        s.emit('message:read', { from: peer });
      } else {
        notify(peer, message.text || 'Sent a photo', `${peer}: ${message.text || 'Sent a photo'}`);
      }
    }
  });

  s.on('message:read', ({ peer }) => useChatStore.getState().markRead(peer));
  s.on('typing', ({ from, active }) => useChatStore.getState().setTyping(from, active));

  for (const ev of ['call:incoming', 'call:accepted', 'call:rejected', 'call:ice', 'call:ended']) {
    s.on(ev, (payload) => handleCallEvent(ev, payload));
  }
}

export function disconnectSocket() {
  syncSeq++;
  socket?.disconnect();
  socket = null;
  useChatStore.getState().setConnected(false);
}

export function sendMessage(to: string, text: string, image?: string | null): Promise<{ ok?: boolean; error?: string }> {
  return new Promise(resolve => {
    if (!socket) return resolve({ error: 'Not connected' });
    socket.emit('message:send', { to, text, image }, resolve);
  });
}

export function emitTyping(to: string, active: boolean) {
  socket?.emit('typing', { to, active });
}

export function sendRead(from: string) {
  socket?.emit('message:read', { from });
}
