import { PlusCircle, SquarePlus } from 'lucide-react';
import { useChatStore } from '../store';
import { Avatar } from './Avatar';
import { PostCard } from './PostCard';

export function Home() {
  const session = useChatStore(s => s.session)!;
  const users = useChatStore(s => s.users);
  const posts = useChatStore(s => s.posts);
  const stories = useChatStore(s => s.stories);
  const follows = useChatStore(s => s.follows);
  const openModal = useChatStore(s => s.openModal);

  const following = follows[session.username] || [];
  const feed = posts.filter(p => p.author === session.username || following.includes(p.author));
  const shown = feed.length ? feed : posts;
  const activeStories = stories.filter(s => s.expiresAt > Date.now());

  return (
    <div>
      <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 border-b ig-border ig-surface">
        <span className="ig-brand">InstaChat</span>
        <div className="flex gap-1">
          <button onClick={() => openModal({ type: 'create-story' })} className="ig-icon-btn" title="Add story"><PlusCircle size={24} /></button>
          <button onClick={() => openModal({ type: 'create-post' })} className="ig-icon-btn" title="New post"><SquarePlus size={24} /></button>
        </div>
      </div>

      <div className="flex gap-4 px-5 py-4 overflow-x-auto border-b ig-border scroll-hide">
        <button onClick={() => openModal({ type: 'create-story' })} className="flex flex-col items-center gap-1.5 w-[68px] shrink-0">
          <div className="relative">
            <Avatar user={session} size={62} />
            <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#0095f6] text-white border-2 border-[var(--surface)] flex items-center justify-center text-[11px] font-bold">+</span>
          </div>
          <span className="text-[11px] ig-muted truncate w-full">Your story</span>
        </button>
        {activeStories.map(s => {
          const u = users.find(x => x.username === s.author);
          return (
            <button key={s.id} onClick={() => openModal({ type: 'story-viewer', author: s.author })} className="flex flex-col items-center gap-1.5 w-[68px] shrink-0">
              <Avatar user={u || { username: s.author, avatar: '👤', color: '#833ab4' }} size={62} ring />
              <span className="text-[11px] truncate w-full font-medium">{(u?.username === session.username || !u) ? 'Your story' : s.author}</span>
            </button>
          );
        })}
        {!activeStories.length && <span className="text-xs ig-muted self-center">Be the first to post a story ✨</span>}
      </div>

      {shown.length
        ? shown.map(post => <PostCard key={post.id} post={post} />)
        : (
          <div className="py-20 px-6 text-center flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-full ig-subtle flex items-center justify-center"><SquarePlus size={30} className="ig-muted" /></div>
            <h3 className="text-lg font-semibold">Share your first post</h3>
            <p className="text-sm ig-muted max-w-[280px]">Upload a photo and let people see what you're up to.</p>
            <button onClick={() => openModal({ type: 'create-post' })} className="ig-btn ig-btn-primary mt-2">Create a post</button>
          </div>
        )}
    </div>
  );
}
