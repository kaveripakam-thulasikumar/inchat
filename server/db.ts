import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { User, Post, Story, Comment, Message, DM, CallLog } from '../src/types.js';

const DATA_DIR = path.resolve(process.env.INSTACHAT_DATA_DIR || path.join(process.cwd(), 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = new DatabaseSync(path.join(DATA_DIR, 'instachat.sqlite'));

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY, id TEXT NOT NULL, avatar TEXT NOT NULL,
    color TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', created_at INTEGER, last_seen INTEGER
  );
  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY, author TEXT NOT NULL, image TEXT NOT NULL,
    caption TEXT NOT NULL, created_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS likes (post_id TEXT NOT NULL, username TEXT NOT NULL, PRIMARY KEY (post_id, username));
  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY, post_id TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS stories (
    id TEXT PRIMARY KEY, author TEXT NOT NULL, image TEXT NOT NULL,
    text TEXT NOT NULL, created_at INTEGER, expires_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS follows (follower TEXT NOT NULL, following TEXT NOT NULL, PRIMARY KEY (follower, following));
  CREATE TABLE IF NOT EXISTS dms (id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, created_at INTEGER);
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY, dm_id TEXT NOT NULL, sender TEXT NOT NULL,
    text TEXT NOT NULL, image TEXT, created_at INTEGER, read INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS calls (
    id TEXT PRIMARY KEY, from_user TEXT NOT NULL, to_user TEXT NOT NULL,
    type TEXT NOT NULL, status TEXT NOT NULL, duration INTEGER NOT NULL, created_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_messages_dm ON messages(dm_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at);
`);

export const uid = () => crypto.randomBytes(8).toString('hex');
export const now = () => Date.now();

function sampleImage(a: string, b: string, label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="0 0 900 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${a}"/><stop offset="100%" stop-color="${b}"/></linearGradient></defs><rect width="900" height="900" fill="url(#g)"/><circle cx="700" cy="220" r="180" fill="#fff" opacity="0.16"/><circle cx="180" cy="740" r="240" fill="#fff" opacity="0.12"/><text x="450" y="480" text-anchor="middle" font-family="Arial,sans-serif" font-size="92" font-weight="700" fill="#fff">${label}</text></svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
if (userCount === 0) {
  const seeds: Array<[string, string, string, string]> = [
    ['alex', '🦊', '#f58529', 'Photos, coffee & late night code ☕️'],
    ['mia', '🌸', '#ff6b9d', 'Chasing sunsets and good music'],
    ['kai', '⚡️', '#6c5ce7', 'Designer. Always online.']
  ];
  const insUser = db.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const [username, avatar, color, bio] of seeds) {
    insUser.run(username, 'seed_' + username, avatar, color, bio, now() - 604800000, now());
  }
  const insFollow = db.prepare('INSERT INTO follows VALUES (?, ?)');
  for (const a of ['alex', 'mia', 'kai']) for (const b of ['alex', 'mia', 'kai']) if (a !== b) insFollow.run(a, b);

  const samples: Array<[string, string, string, number]> = [
    ['alex', sampleImage('#f58529', '#dd2a7b', 'GOOD VIBES'), 'Golden hour never misses ✨', 3600000],
    ['mia', sampleImage('#833ab4', '#0095f6', 'STAY CURIOUS'), 'Weekend mood. Drop a song recommendation 🎧', 7200000],
    ['kai', sampleImage('#00b894', '#0984e3', 'BUILD SOMETHING'), 'Just shipped something new 🚀 Say hi in DMs!', 10800000]
  ];
  const insPost = db.prepare('INSERT INTO posts VALUES (?, ?, ?, ?, ?)');
  const insLike = db.prepare('INSERT INTO likes VALUES (?, ?)');
  const insComment = db.prepare('INSERT INTO comments VALUES (?, ?, ?, ?, ?)');
  for (const [author, image, caption, ago] of samples) {
    const id = uid();
    const ts = now() - ago;
    insPost.run(id, author, image, caption, ts);
    insLike.run(id, author);
    insLike.run(id, author === 'alex' ? 'mia' : 'alex');
    insComment.run(uid(), id, author === 'alex' ? 'kai' : 'alex', 'Love this!! 🔥', ts + 60000);
  }
  db.prepare('INSERT INTO stories VALUES (?, ?, ?, ?, ?, ?)').run(
    uid(), 'mia', sampleImage('#ff6b9d', '#f58529', 'HELLO!'), 'My story ✨', now() - 1800000, now() + 86400000
  );
}

export function getUser(username: string): User | null {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  return row ? {
    username: row.username, id: row.id, avatar: row.avatar, color: row.color,
    bio: row.bio, createdAt: row.created_at, lastSeen: row.last_seen
  } : null;
}

export function listUsers(): User[] {
  return (db.prepare('SELECT * FROM users ORDER BY created_at').all() as any[]).map(r => ({
    username: r.username, id: r.id, avatar: r.avatar, color: r.color,
    bio: r.bio, createdAt: r.created_at, lastSeen: r.last_seen
  }));
}

export function createOrGetUser(username: string, id: string, avatar: string, color: string): User | null {
  const existing = getUser(username);
  if (existing) return existing.id === id ? existing : null;
  db.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?)').run(username, id, avatar, color, '', now(), now());
  return getUser(username);
}

export function updateUser(username: string, fields: { bio?: string; avatar?: string; color?: string }): User | null {
  const u = getUser(username);
  if (!u) return null;
  db.prepare('UPDATE users SET bio = ?, avatar = ?, color = ? WHERE username = ?').run(
    fields.bio ?? u.bio, fields.avatar ?? u.avatar, fields.color ?? u.color, username
  );
  return getUser(username);
}

export function touchUser(username: string) {
  db.prepare('UPDATE users SET last_seen = ? WHERE username = ?').run(now(), username);
}

export function getComments(postId: string): Comment[] {
  return (db.prepare('SELECT * FROM comments WHERE post_id = ? ORDER BY created_at').all(postId) as any[]).map(r => ({
    id: r.id, author: r.author, text: r.text, createdAt: r.created_at
  }));
}

export function getLikes(postId: string): string[] {
  return (db.prepare('SELECT username FROM likes WHERE post_id = ?').all(postId) as any[]).map(r => r.username);
}

export function getPost(id: string): Post | null {
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as any;
  if (!row) return null;
  return {
    id: row.id, author: row.author, image: row.image, caption: row.caption,
    likes: getLikes(row.id), comments: getComments(row.id), createdAt: row.created_at
  };
}

export function listPosts(): Post[] {
  const rows = db.prepare('SELECT * FROM posts ORDER BY created_at DESC LIMIT 120').all() as any[];
  const likes = db.prepare('SELECT post_id, username FROM likes').all() as any[];
  const comments = db.prepare('SELECT * FROM comments ORDER BY created_at').all() as any[];
  const likeMap = new Map<string, string[]>();
  for (const l of likes) likeMap.set(l.post_id, [...(likeMap.get(l.post_id) || []), l.username]);
  const commentMap = new Map<string, Comment[]>();
  for (const c of comments) commentMap.set(c.post_id, [...(commentMap.get(c.post_id) || []), {
    id: c.id, author: c.author, text: c.text, createdAt: c.created_at
  }]);
  return rows.map(r => ({
    id: r.id, author: r.author, image: r.image, caption: r.caption,
    likes: likeMap.get(r.id) || [], comments: commentMap.get(r.id) || [], createdAt: r.created_at
  }));
}

export function createPost(author: string, image: string, caption: string): Post {
  const id = uid();
  db.prepare('INSERT INTO posts VALUES (?, ?, ?, ?, ?)').run(id, author, image, caption, now());
  return getPost(id)!;
}

export function hasLiked(postId: string, username: string): boolean {
  return !!db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND username = ?').get(postId, username);
}

export function toggleLike(postId: string, username: string): Post | null {
  const exists = db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND username = ?').get(postId, username);
  if (exists) db.prepare('DELETE FROM likes WHERE post_id = ? AND username = ?').run(postId, username);
  else db.prepare('INSERT INTO likes VALUES (?, ?)').run(postId, username);
  return getPost(postId);
}

export function addComment(postId: string, author: string, text: string): Post | null {
  db.prepare('INSERT INTO comments VALUES (?, ?, ?, ?, ?)').run(uid(), postId, author, text, now());
  return getPost(postId);
}

export function deletePost(postId: string, author: string): boolean {
  const row = db.prepare('SELECT author FROM posts WHERE id = ?').get(postId) as any;
  if (!row || row.author !== author) return false;
  db.prepare('DELETE FROM likes WHERE post_id = ?').run(postId);
  db.prepare('DELETE FROM comments WHERE post_id = ?').run(postId);
  db.prepare('DELETE FROM posts WHERE id = ?').run(postId);
  return true;
}

export function listStories(): Story[] {
  return (db.prepare('SELECT * FROM stories WHERE expires_at > ? ORDER BY created_at').all(now()) as any[]).map(r => ({
    id: r.id, author: r.author, image: r.image, text: r.text, createdAt: r.created_at, expiresAt: r.expires_at
  }));
}

export function createStory(author: string, image: string, text: string): Story {
  const story = { id: uid(), author, image, text, createdAt: now(), expiresAt: now() + 86400000 };
  db.prepare('INSERT INTO stories VALUES (?, ?, ?, ?, ?, ?)').run(
    story.id, story.author, story.image, story.text, story.createdAt, story.expiresAt
  );
  return story;
}

export function getFollows(): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const r of db.prepare('SELECT follower, following FROM follows').all() as any[]) {
    map[r.follower] = [...(map[r.follower] || []), r.following];
  }
  return map;
}

export function setFollow(follower: string, following: string, active: boolean) {
  if (active) db.prepare('INSERT OR IGNORE INTO follows VALUES (?, ?)').run(follower, following);
  else db.prepare('DELETE FROM follows WHERE follower = ? AND following = ?').run(follower, following);
}

export function dmId(a: string, b: string): string {
  return [a, b].sort().join('::');
}

export function ensureDM(a: string, b: string): DM {
  const id = dmId(a, b);
  db.prepare('INSERT OR IGNORE INTO dms VALUES (?, ?, ?, ?)').run(id, a, b, now());
  const row = db.prepare('SELECT * FROM dms WHERE id = ?').get(id) as any;
  return { id, participants: [row.a, row.b], messages: [], createdAt: row.created_at };
}

export function listDMs(username: string): DM[] {
  const rows = db.prepare('SELECT * FROM dms WHERE a = ? OR b = ?').all(username, username) as any[];
  const stmt = db.prepare('SELECT * FROM messages WHERE dm_id = ? ORDER BY created_at');
  return rows.map(r => ({
    id: r.id,
    participants: [r.a, r.b] as [string, string],
    createdAt: r.created_at,
    messages: (stmt.all(r.id) as any[]).slice(-100).map(m => ({
      id: m.id, from: m.sender, to: r.a === m.sender ? r.b : r.a,
      text: m.text, image: m.image, createdAt: m.created_at, read: !!m.read
    }))
  }));
}

export function addMessage(from: string, to: string, text: string, image: string | null): Message {
  const dm = ensureDM(from, to);
  const msg: Message = { id: uid(), from, to, text, image, createdAt: now(), read: false };
  db.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    msg.id, dm.id, msg.from, msg.text, msg.image, msg.createdAt, 0
  );
  return msg;
}

export function markRead(from: string, to: string): boolean {
  const dm = ensureDM(from, to);
  const res = db.prepare('UPDATE messages SET read = 1 WHERE dm_id = ? AND sender = ? AND read = 0').run(dm.id, from);
  return Number(res.changes) > 0;
}

export function addCallLog(from: string, to: string, type: 'audio' | 'video', status: CallLog['status'], duration: number): CallLog {
  const call: CallLog = { id: uid(), from, to, type, status, duration, createdAt: now() };
  db.prepare('INSERT INTO calls VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    call.id, call.from, call.to, call.type, call.status, call.duration, call.createdAt
  );
  return call;
}

export function listCalls(username: string): CallLog[] {
  return (db.prepare('SELECT * FROM calls WHERE from_user = ? OR to_user = ? ORDER BY created_at DESC LIMIT 60').all(username, username) as any[]).map(r => ({
    id: r.id, from: r.from_user, to: r.to_user, type: r.type,
    status: r.status, duration: r.duration, createdAt: r.created_at
  }));
}
