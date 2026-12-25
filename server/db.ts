import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { User, Post, Story, Comment, Message, DM, CallLog } from '../src/types.js';
import { SECURITY_QUESTIONS, normalizeSecurityAnswer } from '../src/security.js';

const DATA_DIR = path.resolve(process.env.INSTACHAT_DATA_DIR || path.join(process.cwd(), 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = new DatabaseSync(path.join(DATA_DIR, 'instachat.sqlite'));

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY, id TEXT NOT NULL, avatar TEXT NOT NULL,
    color TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', created_at INTEGER, last_seen INTEGER,
    password_hash TEXT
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
export const newSessionToken = () => crypto.randomBytes(18).toString('hex');

const hasPasswordColumn = (db.prepare('PRAGMA table_info(users)').all() as any[]).some(c => c.name === 'password_hash');
if (!hasPasswordColumn) db.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
const hasSecurityColumn = (db.prepare('PRAGMA table_info(users)').all() as any[]).some(c => c.name === 'security_answers');
if (!hasSecurityColumn) db.exec('ALTER TABLE users ADD COLUMN security_answers TEXT');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

export function hashSecurityAnswers(answers: string[]): string {
  return JSON.stringify(answers.map(a => hashPassword(normalizeSecurityAnswer(a))));
}

function mapUser(row: any): User {
  return {
    username: row.username, id: row.id, avatar: row.avatar, color: row.color,
    bio: row.bio, createdAt: row.created_at, lastSeen: row.last_seen,
    hasPassword: !!row.password_hash, hasSecurity: !!row.security_answers
  };
}

export function getUser(username: string): User | null {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  return row ? mapUser(row) : null;
}

export function listUsers(): User[] {
  return (db.prepare('SELECT * FROM users ORDER BY created_at').all() as any[]).map(mapUser);
}

function rotateSession(username: string): string {
  const id = newSessionToken();
  db.prepare('UPDATE users SET id = ?, last_seen = ? WHERE username = ?').run(id, now(), username);
  return id;
}

export function signup(username: string, password: string, avatar: string, color: string, securityAnswers: string[]): User | null {
  if (getUser(username)) return null;
  const id = newSessionToken();
  db.prepare('INSERT INTO users (username, id, avatar, color, bio, created_at, last_seen, password_hash, security_answers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    username, id, avatar, color, '', now(), now(), hashPassword(password), hashSecurityAnswers(securityAnswers)
  );
  return getUser(username);
}

export function authenticate(username: string, password: string): { user: User; id: string } | null {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  if (!row || !row.password_hash || !verifyPassword(password, row.password_hash)) return null;
  const id = rotateSession(username);
  return { user: getUser(username)!, id };
}

export function setPassword(username: string, sessionId: string, password: string): { user: User; id: string } | null {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  if (!row || row.id !== sessionId || row.password_hash) return null;
  db.prepare('UPDATE users SET password_hash = ? WHERE username = ?').run(hashPassword(password), username);
  const id = rotateSession(username);
  return { user: getUser(username)!, id };
}

export function resetPassword(username: string, password: string): { user: User; id: string } | null {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  if (!row) return null;
  db.prepare('UPDATE users SET password_hash = ? WHERE username = ?').run(hashPassword(password), username);
  const id = rotateSession(username);
  return { user: getUser(username)!, id };
}

export function verifySecurityAnswers(username: string, answers: string[]): boolean {
  const row = db.prepare('SELECT security_answers FROM users WHERE username = ?').get(username) as any;
  if (!row || !row.security_answers) return false;
  let stored: unknown;
  try { stored = JSON.parse(row.security_answers); } catch { return false; }
  if (!Array.isArray(stored) || stored.length !== SECURITY_QUESTIONS.length || answers.length !== stored.length) return false;
  let ok = true;
  for (let i = 0; i < stored.length; i++) {
    const answer = typeof answers[i] === 'string' ? answers[i] : '';
    if (typeof stored[i] !== 'string' || !verifyPassword(normalizeSecurityAnswer(answer), stored[i])) ok = false;
  }
  return ok;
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
