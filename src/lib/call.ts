import type { Socket } from 'socket.io-client';
import { useChatStore } from '../store';
import { api } from './api';
import { durationText, startRingtone, stopRingtone } from './utils';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
};
const uid = () => Math.random().toString(36).slice(2, 10);

let sock: Socket | null = null;
let pc: RTCPeerConnection | null = null;
let localStream: MediaStream | null = null;
let remoteStream: MediaStream | null = null;
let callId: string | null = null;
let peer: string | null = null;
let callType: 'audio' | 'video' = 'audio';
let role: 'caller' | 'callee' = 'caller';
let status: 'calling' | 'ringing' | 'connecting' | 'active' = 'calling';
let startedAt = 0;
let pendingIce: RTCIceCandidateInit[] = [];
let ticker: number | null = null;
let noAnswerTimer: number | null = null;
let remoteEl: HTMLVideoElement | null = null;
let localEl: HTMLVideoElement | null = null;

export function bindCallSocket(socket: Socket) { sock = socket; }

export function attachCallVideos(remote: HTMLVideoElement | null, local: HTMLVideoElement | null) {
  remoteEl = remote;
  localEl = local;
  if (remote && remoteStream) { remote.srcObject = remoteStream; remote.play().catch(() => {}); }
  if (local && localStream) { local.srcObject = localStream; local.play().catch(() => {}); }
}

function syncUI() {
  useChatStore.getState().setCallUI(peer ? {
    status, peer, type: callType,
    elapsed: status === 'active' ? Math.floor((Date.now() - startedAt) / 1000) : 0,
    incoming: status === 'ringing' ? { callId: callId!, offer: pendingOffer! } : undefined
  } : null);
}

let pendingOffer: RTCSessionDescriptionInit | null = null;

function log(to: string, type: 'audio' | 'video', state: 'missed' | 'declined' | 'completed' | 'busy', duration = 0) {
  api.logCall({ to, type, status: state, duration }).then(({ call }) => useChatStore.getState().addCallLog(call)).catch(() => {});
}

function clearAll() {
  stopRingtone();
  if (ticker) { clearInterval(ticker); ticker = null; }
  if (noAnswerTimer) { clearTimeout(noAnswerTimer); noAnswerTimer = null; }
  if (pc) { pc.close(); pc = null; }
  if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
  remoteStream = null;
  pendingIce = [];
  pendingOffer = null;
  callId = null;
  peer = null;
  useChatStore.getState().setCallUI(null);
}

function createPeer() {
  const connection = new RTCPeerConnection(RTC_CONFIG);
  connection.onicecandidate = (e) => {
    if (e.candidate && peer && callId) sock?.emit('call:ice', { to: peer, callId, candidate: e.candidate });
  };
  connection.ontrack = (e) => {
    remoteStream = e.streams[0] || new MediaStream([e.track]);
    if (remoteEl) { remoteEl.srcObject = remoteStream; remoteEl.play().catch(() => {}); }
  };
  connection.onconnectionstatechange = () => {
    if (connection === pc && (connection.connectionState === 'failed' || connection.connectionState === 'disconnected')) {
      useChatStore.getState().toast('Connection lost', 'error');
      finishCall();
    }
  };
  return connection;
}

async function drainIce() {
  if (!pc?.remoteDescription) return;
  for (const c of pendingIce) { try { await pc.addIceCandidate(c); } catch {} }
  pendingIce = [];
}

function startTicker() {
  if (noAnswerTimer) { clearTimeout(noAnswerTimer); noAnswerTimer = null; }
  if (ticker) clearInterval(ticker);
  startedAt = Date.now();
  status = 'active';
  syncUI();
  ticker = window.setInterval(() => {
    const ui = useChatStore.getState().callUI;
    if (ui?.status === 'active') useChatStore.getState().setCallUI({ ...ui, elapsed: Math.floor((Date.now() - startedAt) / 1000) });
  }, 1000);
}

export async function startCall(to: string, type: 'audio' | 'video') {
  const store = useChatStore.getState();
  if (store.callUI) return store.toast('You are already in a call', 'error');
  if (!store.online.includes(to)) return store.toast(`${to} is offline`, 'error');
  if (!navigator.mediaDevices?.getUserMedia) return store.toast('Calls require HTTPS or localhost', 'error');
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
  } catch {
    return store.toast('Allow microphone/camera access to make a call', 'error');
  }
  peer = to;
  callType = type;
  role = 'caller';
  status = 'calling';
  callId = uid();
  syncUI();
  pc = createPeer();
  localStream.getTracks().forEach(t => pc!.addTrack(t, localStream!));
  if (localEl) { localEl.srcObject = localStream; localEl.play().catch(() => {}); }
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const res = await new Promise<{ ok?: boolean; error?: string }>(resolve => {
      sock?.emit('call:invite', { to, type, callId, offer }, resolve);
    });
    if (res?.error) {
      store.toast(res.error, 'error');
      log(to, type, store.online.includes(to) ? 'busy' : 'missed');
      return clearAll();
    }
    noAnswerTimer = window.setTimeout(() => {
      if (status !== 'calling' || !peer || !callId) return;
      const target = peer;
      sock?.emit('call:reject', { to: target, callId, reason: 'timeout' });
      log(target, callType, 'missed');
      clearAll();
      useChatStore.getState().toast(`${target} did not answer`, 'error');
    }, 45000);
  } catch {
    store.toast('Could not start call', 'error');
    clearAll();
  }
}

export function handleSocketDisconnect() {
  if (peer) clearAll();
}

export async function acceptCall(type: 'audio' | 'video') {
  const incoming = useChatStore.getState().callUI?.incoming;
  if (!incoming || !peer || !callId) return;
  const offer = incoming.offer;
  stopRingtone();
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
  } catch {
    return useChatStore.getState().toast('Allow microphone/camera access to answer', 'error');
  }
  callType = type;
  role = 'callee';
  status = 'connecting';
  syncUI();
  pc = createPeer();
  localStream.getTracks().forEach(t => pc!.addTrack(t, localStream!));
  if (localEl) { localEl.srcObject = localStream; localEl.play().catch(() => {}); }
  try {
    await pc.setRemoteDescription(offer);
    await drainIce();
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    sock?.emit('call:accept', { to: peer, callId, answer });
    startTicker();
  } catch {
    useChatStore.getState().toast('Could not answer call', 'error');
    clearAll();
  }
}

export function declineCall() {
  const store = useChatStore.getState();
  if (!peer || !callId || status !== 'ringing') return;
  sock?.emit('call:reject', { to: peer, callId, reason: 'declined' });
  log(peer, callType, 'declined');
  clearAll();
}

export function finishCall() {
  const store = useChatStore.getState();
  if (!peer || !callId) return clearAll();
  const elapsed = status === 'active' ? Math.floor((Date.now() - startedAt) / 1000) : 0;
  if (status === 'calling' && role === 'caller') sock?.emit('call:reject', { to: peer, callId, reason: 'cancel' });
  else sock?.emit('call:end', { to: peer, callId, duration: elapsed });
  log(peer, callType, status === 'calling' ? 'missed' : 'completed', elapsed);
  clearAll();
}

export function toggleMic(): boolean {
  const track = localStream?.getAudioTracks()[0];
  if (!track) return true;
  track.enabled = !track.enabled;
  return track.enabled;
}

export function toggleCam(): boolean {
  const track = localStream?.getVideoTracks()[0];
  if (!track) return true;
  track.enabled = !track.enabled;
  return track.enabled;
}

export function handleCallEvent(event: string, payload: any) {
  const store = useChatStore.getState();
  if (event === 'call:incoming') {
    if (peer) {
      sock?.emit('call:reject', { to: payload.from, callId: payload.callId, reason: 'busy' });
      return;
    }
    peer = payload.from;
    callId = payload.callId;
    callType = payload.type;
    role = 'callee';
    status = 'ringing';
    pendingOffer = payload.offer;
    syncUI();
    startRingtone();
  }
  if (event === 'call:accepted') {
    if (noAnswerTimer) { clearTimeout(noAnswerTimer); noAnswerTimer = null; }
    if (!pc || callId !== payload.callId) return;
    pc.setRemoteDescription(payload.answer)
      .then(() => drainIce())
      .then(() => startTicker())
      .catch(() => store.toast('Could not connect call', 'error'));
  }
  if (event === 'call:ice') {
    if (!pc || callId !== payload.callId) return;
    if (pc.remoteDescription) pc.addIceCandidate(payload.candidate).catch(() => {});
    else pendingIce.push(payload.candidate);
  }
  if (event === 'call:rejected') {
    const type = callType;
    const wasIncoming = status === 'ringing';
    clearAll();
    if (payload.reason === 'busy') store.toast(`${payload.from} is on another call`, 'error');
    else if (payload.reason === 'declined') store.toast(`${payload.from} declined the call`, 'error');
    else if (payload.reason === 'timeout') store.toast(`${payload.from} did not answer`, 'error');
    if (wasIncoming || payload.reason === 'busy' || payload.reason === 'timeout') log(payload.from, type, payload.reason === 'busy' ? 'busy' : 'missed');
  }
  if (event === 'call:ended') {
    const who = peer || payload.from;
    const dur = status === 'active' ? Math.floor((Date.now() - startedAt) / 1000) : (payload.duration || 0);
    clearAll();
    if (payload.reason !== 'timeout') store.toast(`Call with ${who} ended · ${durationText(dur)}`, 'info');
  }
}
