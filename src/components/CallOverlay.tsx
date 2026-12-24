import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import { acceptCall, attachCallVideos, declineCall, finishCall, toggleCam, toggleMic } from '../lib/call';
import { durationText } from '../lib/utils';
import { useChatStore } from '../store';
import { Avatar } from './Avatar';

export function CallOverlay() {
  const ui = useChatStore(s => s.callUI);
  const users = useChatStore(s => s.users);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);

  useEffect(() => {
    attachCallVideos(remoteRef.current, localRef.current);
  }, [ui?.status, ui?.type]);

  if (!ui) return null;
  const user = users.find(u => u.username === ui.peer);
  const incoming = ui.status === 'ringing';
  const active = ui.status === 'active' || ui.status === 'connecting';
  const hasRemoteVideo = ui.type === 'video' && active;

  return (
    <div className="fixed inset-0 z-[150] text-white flex flex-col items-center justify-center"
      style={{ background: 'linear-gradient(160deg, #1b1b2f, #0b0b14)' }}>
      <video ref={remoteRef} autoPlay playsInline className={`absolute inset-0 w-full h-full object-cover ${hasRemoteVideo ? '' : 'hidden'}`} />

      <div className={`absolute inset-0 flex flex-col items-center justify-center gap-5 ${hasRemoteVideo ? 'hidden' : ''}`}
        style={{ background: 'radial-gradient(circle at 50% 40%, #2c2c4a, #10101c)' }}>
        <div className={incoming || ui.status === 'calling' ? 'pulse-avatar' : ''}>
          <Avatar user={user || { username: ui.peer, avatar: '👤', color: '#833ab4' }} size={120} ring />
        </div>
        <div className="text-center">
          <div className="text-2xl font-bold">{ui.peer}</div>
          <div className="text-sm text-white/65 mt-1">
            {incoming ? `Incoming ${ui.type === 'video' ? 'video' : 'audio'} call...`
              : ui.status === 'calling' ? 'Ringing...'
              : ui.status === 'connecting' ? 'Connecting...'
              : durationText(ui.elapsed)}
          </div>
        </div>
      </div>

      <div className="absolute top-7 left-7 flex items-center gap-3 z-10">
        <Avatar user={user || { username: ui.peer, avatar: '👤', color: '#833ab4' }} size={42} />
        <div><strong className="block text-base">{ui.peer}</strong><span className="text-xs text-white/65">
          {incoming ? 'Calling you...' : ui.status === 'calling' ? `Calling · ${ui.type}` : ui.status === 'active' ? durationText(ui.elapsed) : 'Connecting...'}
        </span></div>
      </div>

      {ui.type === 'video' && !incoming && (
        <video ref={localRef} autoPlay muted playsInline
          className={`absolute right-6 bottom-32 w-[150px] h-[200px] object-cover rounded-2xl border-2 border-white/35 bg-[#222] z-10 ${micOn && camOn ? '' : 'opacity-90'}`}
          style={{ transform: 'scaleX(-1)' }} />
      )}

      {incoming && (
        <div className="absolute bottom-10 inset-x-0 flex justify-center gap-6 z-20">
          <button onClick={declineCall} className="call-ctrl hangup !w-[68px] !h-[68px]" title="Decline"><PhoneOff size={28} /></button>
          <button onClick={() => acceptCall('audio')} className="call-ctrl accept !w-[68px] !h-[68px]" title="Answer with audio"><Phone size={28} /></button>
          <button onClick={() => acceptCall('video')} className="call-ctrl accept !w-[68px] !h-[68px]" title="Answer with video"><Video size={28} /></button>
        </div>
      )}

      {ui.status === 'calling' && (
        <div className="absolute bottom-10 inset-x-0 flex justify-center z-20">
          <button onClick={finishCall} className="call-ctrl hangup !w-[68px] !h-[68px]" title="Cancel call"><PhoneOff size={28} /></button>
        </div>
      )}

      {active && (
        <div className="absolute bottom-9 inset-x-0 flex justify-center gap-4 z-20">
          <button
            onClick={() => setMicOn(toggleMic())}
            className={`call-ctrl ${micOn ? '' : 'off'}`}
            title={micOn ? 'Mute' : 'Unmute'}
          >{micOn ? <Mic size={22} /> : <MicOff size={22} />}</button>
          {ui.type === 'video' && (
            <button
              onClick={() => setCamOn(toggleCam())}
              className={`call-ctrl ${camOn ? '' : 'off'}`}
              title={camOn ? 'Turn camera off' : 'Turn camera on'}
            >{camOn ? <Video size={22} /> : <VideoOff size={22} />}</button>
          )}
          <button onClick={finishCall} className="call-ctrl hangup !w-[66px]" title="End call"><PhoneOff size={26} /></button>
        </div>
      )}
    </div>
  );
}
