import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, Heart, Image as ImageIcon, MessageCircle, Send, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { sendMessage } from '../lib/socket';
import { AVATARS, COLORS, GRADIENTS, compressImage, gradientStoryImage, timeAgo } from '../lib/utils';
import { useChatStore } from '../store';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { Modal } from './Modal';

export function ModalHost() {
  const modal = useChatStore(s => s.modal);
  const close = useChatStore(s => s.closeModal);
  if (!modal) return null;
  switch (modal.type) {
    case 'create-post': return <CreatePostModal onClose={close} />;
    case 'create-story': return <CreateStoryModal onClose={close} />;
    case 'edit-profile': return <EditProfileModal onClose={close} />;
    case 'story-viewer': return <StoryViewer author={modal.author} onClose={close} />;
    case 'post-detail': return <PostDetailModal postId={modal.postId} onClose={close} />;
    case 'new-chat': return <NewChatModal postId={'postId' in modal ? modal.postId : undefined} onClose={close} />;
    case 'user-list': return <UserListModal title={modal.title} names={modal.names} onClose={close} />;
  }
}

function CreatePostModal({ onClose }: { onClose: () => void }) {
  const [image, setImage] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function pick(file?: File) {
    if (!file) return;
    try { setImage(await compressImage(file)); setError(''); }
    catch (e: any) { setError(e.message); }
  }

  async function share() {
    if (!image || busy) return;
    setBusy(true);
    try {
      const { post } = await api.createPost(image, caption);
      useChatStore.getState().upsertPost(post);
      useChatStore.getState().toast('Post shared', 'success');
      onClose();
    } catch (e: any) { setError(e.message); setBusy(false); }
  }

  return (
    <Modal title="Create new post" onClose={onClose} footer={
      <button onClick={share} disabled={!image || busy} className="ig-btn ig-btn-primary w-full py-2.5">{busy ? 'Sharing...' : 'Share'}</button>
    }>
      <div className="p-4">
        {image ? (
          <img src={image} alt="Preview" className="w-full max-h-[380px] object-contain rounded-[10px] ig-subtle mx-auto block" />
        ) : (
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
            className="border-2 border-dashed ig-border rounded-xl py-12 px-5 text-center flex flex-col items-center gap-2 cursor-pointer hover:border-[#0095f6] ig-muted"
          >
            <Upload size={38} />
            <strong className="text-sm">Drag a photo here or click to choose</strong>
            <span className="text-xs">JPG, PNG, GIF · max 4 MB</span>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} />
          </div>
        )}
        {image && <button onClick={() => fileRef.current?.click()} className="mt-2 text-xs font-semibold text-[#0095f6]">Change photo</button>}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} />
        <textarea value={caption} onChange={e => setCaption(e.target.value)} placeholder="Write a caption..." maxLength={1000} className="ig-input mt-3 min-h-[80px] resize-y" />
        {error && <p className="text-xs text-[#ed4956] mt-1">{error}</p>}
      </div>
    </Modal>
  );
}

function CreateStoryModal({ onClose }: { onClose: () => void }) {
  const session = useChatStore(s => s.session)!;
  const [image, setImage] = useState<string | null>(null);
  const [gradient, setGradient] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function pick(file?: File) {
    if (!file) return;
    try { setImage(await compressImage(file, 1000)); setError(''); }
    catch (e: any) { setError(e.message); }
  }

  async function share() {
    const finalImage = image || gradientStoryImage(gradient, text || session.username);
    try {
      const { story } = await api.createStory(finalImage, text);
      useChatStore.getState().addStory(story);
      useChatStore.getState().toast('Story added', 'success');
      onClose();
    } catch (e: any) { setError(e.message); }
  }

  return (
    <Modal title="Add to story" onClose={onClose} footer={
      <button onClick={share} className="ig-btn ig-btn-primary w-full py-2.5">Share story</button>
    }>
      <div className="p-4">
        {image ? (
          <img src={image} alt="Preview" className="w-full max-h-[320px] object-contain rounded-[10px] ig-subtle mx-auto block" />
        ) : (
          <div onClick={() => fileRef.current?.click()} className="border-2 border-dashed ig-border rounded-xl py-9 px-5 text-center flex flex-col items-center gap-2 cursor-pointer hover:border-[#0095f6] ig-muted">
            <ImageIcon size={34} />
            <strong className="text-sm">Choose a photo</strong>
            <span className="text-xs">Or pick a colorful background below</span>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} />
          </div>
        )}
        <div className="flex gap-2 mt-3">
          {GRADIENTS.map(([a, b], i) => (
            <button key={i} onClick={() => { setGradient(i); setImage(null); }}
              className={`w-9 h-9 rounded-full border-2 ${gradient === i && !image ? 'border-[var(--text)] scale-110' : 'border-transparent'}`}
              style={{ background: `linear-gradient(135deg,${a},${b})` }} />
          ))}
        </div>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Say something in your story..." maxLength={120} className="ig-input mt-3" />
        {error && <p className="text-xs text-[#ed4956] mt-1">{error}</p>}
      </div>
    </Modal>
  );
}

function EditProfileModal({ onClose }: { onClose: () => void }) {
  const session = useChatStore(s => s.session)!;
  const setSession = useChatStore(s => s.setSession);
  const [avatar, setAvatar] = useState(session.avatar);
  const [color, setColor] = useState(session.color);
  const [bio, setBio] = useState(session.bio || '');
  const [error, setError] = useState('');

  async function save() {
    try {
      const { user } = await api.updateProfile(session.username, { bio, avatar, color });
      setSession({ ...session, bio: user.bio, avatar: user.avatar, color: user.color });
      useChatStore.setState(s => ({ users: s.users.map(u => u.username === user.username ? user : u) }));
      useChatStore.getState().toast('Profile updated', 'success');
      onClose();
    } catch (e: any) { setError(e.message); }
  }

  return (
    <Modal title="Edit profile" onClose={onClose} footer={
      <button onClick={save} className="ig-btn ig-btn-primary w-full py-2.5">Save changes</button>
    }>
      <div className="p-4">
        <div className="flex items-center gap-4 mb-5">
          <Avatar user={{ username: session.username, avatar, color }} size={70} />
          <div><strong>@{session.username}</strong><div className="text-xs ig-muted">Your username stays the same</div></div>
        </div>
        <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2">Avatar</label>
        <div className="flex flex-wrap gap-2">
          {AVATARS.map(a => <button key={a} onClick={() => setAvatar(a)} className={`w-10 h-10 rounded-full text-xl flex items-center justify-center border-2 ig-subtle ${avatar === a ? 'border-[#0095f6]' : 'border-transparent'}`}>{a}</button>)}
        </div>
        <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2 mt-5">Color</label>
        <div className="flex flex-wrap gap-2">
          {COLORS.map(c => <button key={c} onClick={() => setColor(c)} className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-white ${color === c ? 'border-[var(--text)] scale-110' : 'border-transparent'}`} style={{ background: c }}>{color === c && <Check size={15} />}</button>)}
        </div>
        <label className="block text-[11px] font-bold uppercase tracking-wider ig-muted mb-2 mt-5">Bio</label>
        <textarea value={bio} onChange={e => setBio(e.target.value)} maxLength={150} placeholder="Write a bio..." className="ig-input min-h-[76px] resize-y" />
        {error && <p className="text-xs text-[#ed4956] mt-1">{error}</p>}
      </div>
    </Modal>
  );
}

function StoryViewer({ author, onClose }: { author: string; onClose: () => void }) {
  const stories = useChatStore(s => s.stories);
  const users = useChatStore(s => s.users);
  const follows = useChatStore(s => s.follows);
  const session = useChatStore(s => s.session)!;
  const following = follows[session.username] || [];
  const authors = Array.from(new Set([
    session.username, ...following, ...stories.map(s => s.author)
  ])).filter(name => stories.some(s => s.author === name));
  const [idx, setIdx] = useState(Math.max(0, authors.indexOf(author)));

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (idx < authors.length - 1) setIdx(idx + 1); else onClose();
    }, 5000);
    return () => clearTimeout(timer);
  }, [idx, authors.length, onClose]);

  const who = authors[idx];
  const story = stories.filter(s => s.author === who).sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!story) return null;
  const u = users.find(x => x.username === who);

  return (
    <Modal onClose={onClose} transparent className="!max-w-[420px]">
      <div className="relative h-[min(80vh,720px)] bg-black rounded-[16px] overflow-hidden text-white">
        <img src={story.image} alt="Story" className="w-full h-full object-cover" />
        <div className="absolute top-2.5 left-2.5 right-2.5 flex gap-1">
          {authors.map((_, i) => <div key={i} className={`story-bar ${i < idx ? 'done' : i === idx ? 'active' : ''}`}><i /></div>)}
        </div>
        <div className="absolute top-5 left-3 right-3 flex items-center gap-2.5">
          <Avatar user={u || { username: who, avatar: '👤', color: '#833ab4' }} size={34} />
          <div className="flex-1"><strong className="text-[13px] block">{who}</strong><span className="text-[11px] opacity-75">{timeAgo(story.createdAt)}</span></div>
          <button onClick={onClose} className="ig-icon-btn !text-white">✕</button>
        </div>
        {story.text && <div className="absolute bottom-8 left-4 right-4 text-center text-lg font-semibold drop-shadow-lg">{story.text}</div>}
        <button onClick={() => idx > 0 && setIdx(idx - 1)} className="absolute inset-y-0 left-0 w-[35%]" aria-label="Previous story" />
        <button onClick={() => idx < authors.length - 1 ? setIdx(idx + 1) : onClose()} className="absolute inset-y-0 right-0 w-[35%]" aria-label="Next story" />
      </div>
    </Modal>
  );
}

function PostDetailModal({ postId, onClose }: { postId: string; onClose: () => void }) {
  const posts = useChatStore(s => s.posts);
  const session = useChatStore(s => s.session)!;
  const upsertPost = useChatStore(s => s.upsertPost);
  const setView = useChatStore(s => s.setView);
  const [comment, setComment] = useState('');
  const post = posts.find(p => p.id === postId);
  if (!post) return null;
  const liked = post.likes.includes(session.username);

  async function like() {
    const { post: updated } = await api.likePost(postId);
    upsertPost(updated);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = comment.trim();
    if (!text) return;
    const { post: updated } = await api.commentPost(postId, text);
    upsertPost(updated);
    setComment('');
  }

  return (
    <Modal title={`${post.author}'s post`} onClose={onClose} footer={
      <form onSubmit={submit} className="flex items-center gap-2">
        <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Add a comment..." maxLength={400} className="flex-1 bg-transparent text-sm" />
        <button type="submit" disabled={!comment.trim()} className="text-[#0095f6] font-semibold text-sm disabled:opacity-40">Post</button>
      </form>
    }>
      <img src={post.image} alt="Post" className="post-media" />
      <div className="p-4">
        <div className="flex items-center gap-2">
          <button onClick={like} className={liked ? 'text-[#ed4956]' : ''}><Heart size={24} fill={liked ? 'currentColor' : 'none'} /></button>
          <strong className="text-sm">{post.likes.length} likes</strong>
        </div>
        <p className="text-sm mt-2.5"><button onClick={() => { onClose(); setView('profile', post.author); }} className="font-bold mr-1.5">{post.author}</button>{post.caption}</p>
        <div className="mt-3 flex flex-col gap-1.5">
          {post.comments.map(c => (
            <div key={c.id} className="text-[13px]">
              <button onClick={() => { onClose(); setView('profile', c.author); }} className="font-bold mr-1.5">{c.author}</button>{c.text}
              <span className="ml-2 text-[11px] ig-muted">{timeAgo(c.createdAt)}</span>
            </div>
          ))}
        </div>
        <div className="text-[11px] ig-muted mt-3">{timeAgo(post.createdAt)}</div>
      </div>
    </Modal>
  );
}

function NewChatModal({ postId, onClose }: { postId?: string; onClose: () => void }) {
  const users = useChatStore(s => s.users);
  const session = useChatStore(s => s.session)!;
  const online = useChatStore(s => s.online);
  const posts = useChatStore(s => s.posts);
  const selectPeer = useChatStore(s => s.selectPeer);
  const toast = useChatStore(s => s.toast);
  const [q, setQ] = useState('');
  const peers = users.filter(u => u.username !== session.username && u.username.toLowerCase().includes(q.toLowerCase()));
  const post: Post | undefined = postId ? posts.find(p => p.id === postId) : undefined;

  async function sendTo(name: string) {
    const res = await sendMessage(name, post ? `Shared a post: ${post.caption || 'Check this out'}` : 'Hey! 👋', post?.image);
    if (res.error) return toast(res.error, 'error');
    onClose();
    selectPeer(name);
  }

  return (
    <Modal title={post ? 'Send post to' : 'New message'} onClose={onClose}>
      <div className="p-4">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search username..." className="ig-input" />
        <div className="mt-3">
          {peers.map(u => (
            <div key={u.username} className="flex items-center gap-3 py-2">
              <Avatar user={u} size={42} online={online.includes(u.username)} />
              <div className="flex-1 min-w-0"><strong className="text-sm block truncate">{u.username}</strong><span className="text-xs ig-muted">{online.includes(u.username) ? '🟢 Online' : 'Offline'}</span></div>
              <button onClick={() => sendTo(u.username)} className="ig-btn ig-btn-primary !py-1.5 !px-4 text-xs">Send</button>
            </div>
          ))}
          {!peers.length && <p className="text-sm ig-muted py-4 text-center">No users found</p>}
        </div>
      </div>
    </Modal>
  );
}

function UserListModal({ title, names, onClose }: { title: string; names: string[]; onClose: () => void }) {
  const users = useChatStore(s => s.users);
  const online = useChatStore(s => s.online);
  const setView = useChatStore(s => s.setView);
  const selectPeer = useChatStore(s => s.selectPeer);
  return (
    <Modal title={title} onClose={onClose}>
      <div className="p-4">
        {names.length ? names.map(name => {
          const u = users.find(x => x.username === name);
          return (
            <div key={name} className="flex items-center gap-3 py-2">
              <Avatar user={u || { username: name, avatar: '👤', color: '#833ab4' }} size={42} online={online.includes(name)} />
              <button onClick={() => { onClose(); setView('profile', name); }} className="flex-1 text-left font-semibold text-sm">{name}</button>
              <button onClick={() => { onClose(); selectPeer(name); }} className="ig-icon-btn" title="Message"><Send size={18} /></button>
            </div>
          );
        }) : <p className="text-sm ig-muted text-center py-6">Nobody here yet</p>}
      </div>
    </Modal>
  );
}
