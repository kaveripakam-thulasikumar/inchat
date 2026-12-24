import { useState, type FormEvent } from 'react';
import { Heart, MessageCircle, Send, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { timeAgo } from '../lib/utils';
import { useChatStore } from '../store';
import type { Post } from '../types';
import { Avatar } from './Avatar';

export function PostCard({ post }: { post: Post }) {
  const session = useChatStore(s => s.session)!;
  const users = useChatStore(s => s.users);
  const setView = useChatStore(s => s.setView);
  const selectPeer = useChatStore(s => s.selectPeer);
  const upsertPost = useChatStore(s => s.upsertPost);
  const removePost = useChatStore(s => s.removePost);
  const openModal = useChatStore(s => s.openModal);
  const toast = useChatStore(s => s.toast);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);

  const author = users.find(u => u.username === post.author);
  const liked = post.likes.includes(session.username);
  const mine = post.author === session.username;

  async function like() {
    try {
      const { post: updated } = await api.likePost(post.id);
      upsertPost(updated);
    } catch (e: any) { toast(e.message, 'error'); }
  }

  async function addComment(e: FormEvent) {
    e.preventDefault();
    const text = comment.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const { post: updated } = await api.commentPost(post.id, text);
      upsertPost(updated);
      setComment('');
    } catch (err: any) { toast(err.message, 'error'); }
    finally { setSending(false); }
  }

  async function remove() {
    if (!confirm('Delete this post?')) return;
    try {
      await api.deletePost(post.id);
      removePost(post.id);
      toast('Post deleted', 'success');
    } catch (e: any) { toast(e.message, 'error'); }
  }

  async function share() {
    openModal({ type: 'new-chat', postId: post.id });
  }

  return (
    <article className="border-b ig-border">
      <div className="flex items-center gap-2.5 px-4 py-3">
        <Avatar user={author || { username: post.author, avatar: '👤', color: '#833ab4' }} size={38} ring onClick={() => setView('profile', post.author)} />
        <div className="flex-1 min-w-0">
          <button onClick={() => setView('profile', post.author)} className="font-bold text-sm hover:underline">{post.author}</button>
          <div className="text-[11px] ig-muted">{timeAgo(post.createdAt)}</div>
        </div>
        {mine && <button onClick={remove} className="ig-icon-btn text-[#ed4956]" title="Delete post"><Trash2 size={18} /></button>}
      </div>
      <img className="post-media" src={post.image} alt={`Post by ${post.author}`} loading="lazy" />
      <div className="flex items-center gap-1.5 px-3.5 pt-2.5">
        <button onClick={like} className={`ig-icon-btn ${liked ? 'text-[#ed4956]' : ''}`} title="Like">
          <Heart size={25} fill={liked ? 'currentColor' : 'none'} />
        </button>
        <button onClick={() => openModal({ type: 'post-detail', postId: post.id })} className="ig-icon-btn" title="Comments">
          <MessageCircle size={24} />
        </button>
        <button onClick={share} className="ig-icon-btn" title="Send in chat"><Send size={23} /></button>
      </div>
      <div className="px-4 text-[13px] font-bold">{post.likes.length} {post.likes.length === 1 ? 'like' : 'likes'}</div>
      <div className="px-4 text-[13px] mt-1">
        <button onClick={() => setView('profile', post.author)} className="font-bold mr-1.5">{post.author}</button>
        {post.caption}
      </div>
      {post.comments.length > 3 && (
        <button onClick={() => openModal({ type: 'post-detail', postId: post.id })} className="px-4 mt-1.5 text-xs ig-muted">
          View all {post.comments.length} comments
        </button>
      )}
      <div className="px-4 mt-1 flex flex-col gap-1">
        {post.comments.slice(-3).map(c => (
          <div key={c.id} className="text-[13px]">
            <button onClick={() => setView('profile', c.author)} className="font-bold mr-1.5">{c.author}</button>
            {c.text}<span className="ml-2 text-[11px] ig-muted">{timeAgo(c.createdAt)}</span>
          </div>
        ))}
      </div>
      <form onSubmit={addComment} className="flex items-center gap-2 px-4 py-3">
        <input value={comment} onChange={e => setComment(e.target.value)} placeholder="Add a comment..." maxLength={400} className="flex-1 bg-transparent text-[13px]" />
        <button type="submit" disabled={!comment.trim() || sending} className="text-[#0095f6] font-semibold text-[13px] disabled:opacity-40">Post</button>
      </form>
    </article>
  );
}
