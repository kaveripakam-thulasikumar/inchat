import type { Server, Socket } from 'socket.io';
import * as store from './db.js';
import { uid, now } from './db.js';

const sockets = new Map<string, Set<string>>();
const activeCalls = new Map<string, { id: string; peer: string; type: string; startedAt: number }>();
const callTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearCallTimer(username: string) {
  const timer = callTimers.get(username);
  if (timer) { clearTimeout(timer); callTimers.delete(username); }
}

function clearActiveCall(username: string, peer: string) {
  clearCallTimer(username);
  clearCallTimer(peer);
  activeCalls.delete(username);
  activeCalls.delete(peer);
}

export function onlineUsers(): string[] {
  return [...sockets.keys()];
}

function emitToUser(username: string, event: string, payload: unknown) {
  const set = sockets.get(username);
  if (set) for (const id of set) ioInstance.to(id).emit(event, payload);
}

let ioInstance: Server;

export function registerRealtime(io: Server) {
  ioInstance = io;

  io.on('connection', (socket: Socket) => {
    socket.on('join', ({ username, id }: { username: string; id: string }) => {
      const u = store.getUser(username);
      if (!u || u.id !== id) {
        socket.emit('auth:error', 'Session expired. Please enter your username again.');
        return;
      }
      socket.data.username = username;
      socket.join(`user:${username}`);
      if (!sockets.has(username)) sockets.set(username, new Set());
      sockets.get(username)!.add(socket.id);
      store.touchUser(username);
      io.emit('presence', onlineUsers());
      socket.emit('joined', { username });
    });

    socket.on('message:send', ({ to, text, image }: any, ack?: (r: any) => void) => {
      const from = socket.data.username as string;
      if (!from || !store.getUser(to)) return ack?.({ error: 'User not found' });
      const clean = typeof text === 'string' ? text.trim().slice(0, 2000) : '';
      const img = typeof image === 'string' && image.startsWith('data:image/') && image.length < 4.5e6 ? image : null;
      if (!clean && !img) return ack?.({ error: 'Empty message' });
      const message = store.addMessage(from, to, clean, img);
      io.to(`user:${from}`).emit('message:new', { peer: to, message });
      io.to(`user:${to}`).emit('message:new', { peer: from, message });
      ack?.({ ok: true, message });
    });

    socket.on('message:read', ({ from }: { from: string }) => {
      const me = socket.data.username as string;
      if (!me || !from) return;
      if (store.markRead(from, me)) emitToUser(from, 'message:read', { peer: me });
    });

    socket.on('typing', ({ to, active }: { to: string; active: boolean }) => {
      const from = socket.data.username as string;
      if (!from || !to || from === to) return;
      socket.data.typingTo = active ? to : undefined;
      emitToUser(to, 'typing', { from, active: !!active });
    });

    socket.on('call:invite', ({ to, type, callId, offer }: any, ack?: (r: any) => void) => {
      const from = socket.data.username as string;
      if (!from || !store.getUser(to)) return ack?.({ error: 'User not found' });
      if (!onlineUsers().includes(to)) return ack?.({ error: 'User is offline' });
      if (from === to) return ack?.({ error: 'Cannot call yourself' });
      if (activeCalls.has(to) || activeCalls.has(from)) return ack?.({ error: 'Already in a call' });
      const id = callId || uid();
      const info = { id, peer: to, type, startedAt: now() };
      activeCalls.set(from, { ...info, peer: to });
      activeCalls.set(to, { ...info, peer: from });
      clearCallTimer(from);
      callTimers.set(from, setTimeout(() => {
        if (activeCalls.get(from)?.id !== id) return;
        clearActiveCall(from, to);
        emitToUser(from, 'call:rejected', { from: to, callId: id, reason: 'timeout' });
        emitToUser(to, 'call:ended', { from, callId: id, reason: 'timeout' });
      }, 45000));
      emitToUser(to, 'call:incoming', { from, type, callId: id, offer });
      ack?.({ ok: true, callId: id });
    });

    socket.on('call:accept', ({ to, callId, answer }: any) => {
      const from = socket.data.username as string;
      if (from) {
        clearCallTimer(to);
        emitToUser(to, 'call:accepted', { from, callId, answer });
      }
    });

    socket.on('call:reject', ({ to, callId, reason }: any) => {
      const from = socket.data.username as string;
      if (!from) return;
      clearActiveCall(from, to);
      emitToUser(to, 'call:rejected', { from, callId, reason: reason || 'declined' });
    });

    socket.on('call:ice', ({ to, callId, candidate }: any) => {
      const from = socket.data.username as string;
      if (from) emitToUser(to, 'call:ice', { from, callId, candidate });
    });

    socket.on('call:end', ({ to, callId, duration }: any) => {
      const from = socket.data.username as string;
      if (!from) return;
      clearActiveCall(from, to);
      emitToUser(to, 'call:ended', { from, callId, duration: duration || 0 });
    });

    socket.on('disconnect', () => {
      const username = socket.data.username as string | undefined;
      if (!username) return;
      const typingTo = socket.data.typingTo as string | undefined;
      if (typingTo) emitToUser(typingTo, 'typing', { from: username, active: false });
      const set = sockets.get(username);
      if (set) {
        set.delete(socket.id);
        if (!set.size) {
          sockets.delete(username);
          store.touchUser(username);
          io.emit('users:changed', store.listUsers());
        }
      }
      io.emit('presence', onlineUsers());
      for (const [u, info] of activeCalls) {
        if (info.peer === username && !sockets.has(u)) {
          clearActiveCall(u, username);
          emitToUser(u, 'call:ended', { from: username, reason: 'offline' });
        }
      }
    });
  });
}
