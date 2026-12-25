import { useState, type FormEvent } from 'react';
import { Heart, LockKeyhole, MessageCircle, MessageSquare } from 'lucide-react';
import { api } from '../lib/api';
import { startCall } from '../lib/call';
import { timeAgo } from '../lib/utils';
import { useChatStore } from '../store';
import { Avatar } from './Avatar';
import { PostCard } from './PostCard';

export function Explore() {
  const session = useChatStore(s => s.session)!;
  const users = useChatStore(s => s.users);
  const posts = useChatStore(s => s.posts);
  const follows = useChatStore(s => s.follows);
  const online = useChatStore(s => s.online);
  const search = useChatStore(s => s.search);
  const setSearch = useChatStore(s => s.setSearch);
  const setView = useChatStore(s => s.setView);
  const selectPeer = useChatStore(s => s.selectPeer);
  const openModal = useChatStore(s => s.openModal);
  const toast = useChatStore(s => s.toast);
  const following = follows[session.username] || [];

  const q = search.trim().toLowerCase();
  const matchedUsers = users.filter(u => !q || u.username.toLowerCase().includes(q));
  const matchedPosts = posts.filter(p => !q || p.caption.toLowerCase().includes(q) || p.author.toLowerCase().includes(q));

  async function toggleFollow(name: string) {
    try {
      const { follows } = await api.follow(name, !following.includes(name));
      useChatStore.getState().setFollows(follows);
    } catch (e: any) { toast(e.message, 'error'); }
  }

  return (
    <div>
      <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b ig-border ig-surface">
        <h2 className="text-xl font-bold">Explore</h2>
        <span className="text-xs ig-muted">Discover people &amp; posts</span>
      </div>
      <div className="px-5 pt-4">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search usernames or captions..." className="ig-input" />
      </div>
      {q && (
        <div className="px-5 mt-4">
          <div className="text-[11px] font-bold uppercase tracking-wider ig-muted mb-2">People</div>
          {matchedUsers.map(u => (
            <div key={u.username} className="flex items-center gap-3 py-2">
              <Avatar user={u} size={44} online={online.includes(u.username)} onClick={() => setView('profile', u.username)} />
              <div className="flex-1 min-w-0">
                <button onClick={() => setView('profile', u.username)} className="font-semibold text-sm block truncate">{u.username}</button>
                <div className="text-xs ig-muted truncate">{online.includes(u.username) ? '🟢 Online now' : (u.bio || 'InstaChat member')}</div>
              </div>
              {u.username !== session.username && (
                <>
                  <button onClick={() => toggleFollow(u.username)} className="text-xs font-bold text-[#0095f6]">{following.includes(u.username) ? 'Following' : 'Follow'}</button>
                  <button onClick={() => selectPeer(u.username)} className="ig-icon-btn" title="Message"><MessageSquare size={19} /></button>
                </>
              )}
            </div>
          ))}
          {!matchedUsers.length && <p className="text-sm ig-muted py-3">No users found</p>}
        </div>
      )}
      {!q && <div className="text-[11px] font-bold uppercase tracking-wider ig-muted px-5 mt-5 mb-2">Popular posts</div>}
      <div className="grid grid-cols-3 gap-[3px] mt-2">
        {matchedPosts.map(p => (
          <button key={p.id} onClick={() => openModal({ type: 'post-detail', postId: p.id })} className="tile">
            <img src={p.image} alt={`Post by ${p.author}`} loading="lazy" />
            <div className="tile-overlay">
              <span className="flex items-center gap-1.5"><Heart size={17} fill="currentColor" />{p.likes.length}</span>
              <span className="flex items-center gap-1.5"><MessageCircle size={17} />{p.comments.length}</span>
            </div>
          </button>
        ))}
      </div>
      {!matchedPosts.length && <div className="py-16 text-center ig-muted">Nothing here yet</div>}
    </div>
  );
}

export function Profile() {
  const session = useChatStore(s => s.session)!;
  const target = useChatStore(s => s.profileUser || s.session?.username || '');
  const users = useChatStore(s => s.users);
  const posts = useChatStore(s => s.posts);
  const follows = useChatStore(s => s.follows);
  const online = useChatStore(s => s.online);
  const setView = useChatStore(s => s.setView);
  const selectPeer = useChatStore(s => s.selectPeer);
  const openModal = useChatStore(s => s.openModal);
  const setSession = useChatStore(s => s.setSession);
  const toast = useChatStore(s => s.toast);
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const u = users.find(x => x.username === target);
  if (!u) return <div className="py-20 text-center ig-muted">User not found</div>;
  const own = u.username === session.username;

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (savingPassword) return;
    setSavingPassword(true);
    try {
      const { user, id } = await api.setPassword(newPassword);
      setSession({ ...session, id });
      useChatStore.setState(s => ({ users: s.users.map(x => x.username === user.username ? user : x) }));
      setNewPassword('');
      toast('Password saved', 'success');
    } catch (err: any) { toast(err.message, 'error'); }
    finally { setSavingPassword(false); }
  }
  const myPosts = posts.filter(p => p.author === u.username);
  const followers = Object.keys(follows).filter(f => (follows[f] || []).includes(u.username));
  const following = follows[u.username] || [];
  const isFollowing = (follows[session.username] || []).includes(u.username);

  async function toggleFollow() {
    try {
      const { follows } = await api.follow(u!.username, !isFollowing);
      useChatStore.getState().setFollows(follows);
    } catch (e: any) { toast(e.message, 'error'); }
  }

  return (
    <div>
      <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b ig-border ig-surface">
        <h2 className="text-xl font-bold">{u.username}</h2>
        <span className="text-xs ig-muted">{online.includes(u.username) ? '🟢 Online now' : 'Offline'}</span>
      </div>
      {own && u.hasPassword === false && (
        <form onSubmit={savePassword} className="mx-5 mt-4 p-4 rounded-xl border ig-border ig-subtle flex flex-wrap items-center gap-2">
          <LockKeyhole size={18} className="text-[#0095f6] shrink-0" />
          <span className="text-xs font-semibold flex-1 min-w-[140px]">Secure your account with a password</span>
          <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New password (6+ chars)" minLength={6} maxLength={72} className="ig-input !py-1.5 text-xs flex-1 min-w-[140px]" />
          <button type="submit" disabled={newPassword.length < 6 || savingPassword} className="ig-btn ig-btn-primary !py-1.5 text-xs">Save</button>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-6 px-6 py-7">
        <Avatar user={u} size={92} online={online.includes(u.username)} />
        <div className="flex-1 min-w-[180px]">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold">{u.username}</h3>
            {own && <button onClick={() => openModal({ type: 'edit-profile' })} className="text-xs ig-muted hover:text-[var(--text)]">Edit profile</button>}
          </div>
          <p className="mt-1.5 text-sm">{u.bio || 'Hey! I am on InstaChat 👋'}</p>
          <p className="mt-1.5 text-xs ig-muted">Joined {new Date(u.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
        </div>
        <div className="flex gap-7 text-center">
          <div><strong className="block text-base">{myPosts.length}</strong><span className="text-xs ig-muted">posts</span></div>
          <button onClick={() => openModal({ type: 'user-list', title: 'Followers', names: followers })}>
            <strong className="block text-base">{followers.length}</strong><span className="text-xs ig-muted">followers</span>
          </button>
          <button onClick={() => openModal({ type: 'user-list', title: 'Following', names: following })}>
            <strong className="block text-base">{following.length}</strong><span className="text-xs ig-muted">following</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-2 w-full">
          {own ? (
            <>
              <button onClick={() => openModal({ type: 'edit-profile' })} className="ig-btn ig-btn-ghost flex-1">Edit profile</button>
              <button onClick={() => openModal({ type: 'create-story' })} className="ig-btn ig-btn-ghost flex-1">Add story</button>
            </>
          ) : (
            <>
              <button onClick={toggleFollow} className="ig-btn ig-btn-primary flex-1">{isFollowing ? 'Following' : 'Follow'}</button>
              <button onClick={() => selectPeer(u.username)} className="ig-btn ig-btn-ghost flex-1"><MessageSquare size={17} /> Message</button>
              <button onClick={() => startCall(u.username, 'audio')} className="ig-btn ig-btn-ghost">Call</button>
            </>
          )}
        </div>
      </div>
      <div className="flex justify-center gap-10 border-t ig-border">
        <span className="py-3.5 text-xs font-semibold tracking-widest border-t border-[var(--text)] -mt-px">POSTS</span>
      </div>
      {myPosts.length ? (
        <div className="grid grid-cols-3 gap-[3px]">
          {myPosts.map(p => (
            <button key={p.id} onClick={() => openModal({ type: 'post-detail', postId: p.id })} className="tile">
              <img src={p.image} alt="Post" loading="lazy" />
              <div className="tile-overlay">
                <span className="flex items-center gap-1.5"><Heart size={17} fill="currentColor" />{p.likes.length}</span>
                <span className="flex items-center gap-1.5"><MessageCircle size={17} />{p.comments.length}</span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="py-20 text-center flex flex-col items-center gap-3">
          <h3 className="font-semibold">No posts yet</h3>
          <p className="text-sm ig-muted">{own ? 'Share your first photo with everyone.' : 'Nothing shared here yet.'}</p>
        </div>
      )}
    </div>
  );
}

export function Notifications() {
  const session = useChatStore(s => s.session)!;
  const posts = useChatStore(s => s.posts);
  const follows = useChatStore(s => s.follows);
  const calls = useChatStore(s => s.calls);
  const setView = useChatStore(s => s.setView);
  const openModal = useChatStore(s => s.openModal);
  const toast = useChatStore(s => s.toast);

  type Item = { key: string; type: string; by: string; at: number; text?: string; postId?: string };
  const items: Item[] = [];
  for (const p of posts) {
    if (p.author !== session.username) continue;
    for (const l of p.likes) if (l !== session.username) items.push({ key: 'l' + p.id + l, type: 'like', by: l, at: p.createdAt, postId: p.id });
    for (const c of p.comments) if (c.author !== session.username) items.push({ key: 'c' + c.id, type: 'comment', by: c.author, at: c.createdAt, text: c.text, postId: p.id });
  }
  for (const [follower, list] of Object.entries(follows)) {
    if (list.includes(session.username)) items.push({ key: 'f' + follower, type: 'follow', by: follower, at: Date.now() });
  }
  for (const c of calls) {
    if (c.to === session.username && c.status === 'missed') items.push({ key: 'm' + c.id, type: 'missed', by: c.from, at: c.createdAt });
  }
  items.sort((a, b) => b.at - a.at);

  async function followBack(name: string) {
    try {
      const { follows } = await api.follow(name, true);
      useChatStore.getState().setFollows(follows);
    } catch (e: any) { toast(e.message, 'error'); }
  }

  return (
    <div>
      <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b ig-border ig-surface">
        <h2 className="text-xl font-bold">Notifications</h2>
        <span className="text-xs ig-muted">{items.length} updates</span>
      </div>
      {items.length ? (
        <div className="px-5">
          {items.map(it => {
            const u = useChatStore.getState().users.find(x => x.username === it.by);
            const what = it.type === 'like' ? 'liked your post.' : it.type === 'comment' ? `commented: "${it.text}"` : it.type === 'follow' ? 'started following you.' : 'called you (missed).';
            const isFollowingBack = (follows[session.username] || []).includes(it.by);
            return (
              <div key={it.key} className="flex items-center gap-3 py-3 border-b ig-border">
                <Avatar user={u || { username: it.by, avatar: '👤', color: '#833ab4' }} size={44} onClick={() => setView('profile', it.by)} />
                <div className="flex-1 min-w-0 text-sm">
                  <button onClick={() => setView('profile', it.by)} className="font-bold mr-1">{it.by}</button>{what}
                  <div className="text-xs ig-muted mt-0.5">{timeAgo(it.at)}</div>
                </div>
                {it.type === 'follow' && !isFollowingBack && <button onClick={() => followBack(it.by)} className="text-xs font-bold text-[#0095f6]">Follow back</button>}
                {it.postId && <button onClick={() => openModal({ type: 'post-detail', postId: it.postId! })} className="ig-btn ig-btn-outline text-xs py-1.5">View</button>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-20 text-center flex flex-col items-center gap-3">
          <h3 className="font-semibold">No notifications yet</h3>
          <p className="text-sm ig-muted">Likes, comments and new followers show up here.</p>
        </div>
      )}
    </div>
  );
}
