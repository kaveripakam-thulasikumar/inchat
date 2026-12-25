import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { Server } from 'socket.io';
import path from 'node:path';
import fs from 'node:fs';
import * as store from './db.js';
import { SECURITY_QUESTIONS } from '../src/security.js';
import { registerRealtime, onlineUsers } from './realtime.js';

const app = Fastify({ logger: false, bodyLimit: 6 * 1024 * 1024 });
const io = new Server(app.server, { maxHttpBufferSize: 5e6 });

const USERNAME_RE = /^[a-zA-Z0-9._]{3,20}$/;
const COLORS = ['#ff6b9d', '#f58529', '#833ab4', '#0095f6', '#00b894', '#e17055', '#6c5ce7', '#0984e3'];
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const answerList = (v: unknown) => (Array.isArray(v) ? v.map(a => (typeof a === 'string' ? a.trim().slice(0, 100) : '')) : []);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const validImage = (v: unknown) => typeof v === 'string' && (
  (v.startsWith('data:image/') && v.length < 4.5e6) || (/^https?:\/\//.test(v) && v.length < 2000)
);

type Body = Record<string, any>;
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function throttle(key: string) {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    authAttempts.set(key, { count: 1, resetAt: now + 600000 });
    if (authAttempts.size > 2000) for (const [k, v] of authAttempts) if (v.resetAt < now) authAttempts.delete(k);
    return false;
  }
  entry.count++;
  return entry.count > 25;
}

function auth(body: Body, query: Body = {}) {
  const username = str(body.username || query.username, 20);
  const id = str(body.id || query.id, 40);
  const u = store.getUser(username);
  return u && u.id === id ? u : null;
}

app.get('/api/health', async () => ({ ok: true, online: onlineUsers().length, time: Date.now() }));

app.get('/api/bootstrap', async (req, reply) => {
  const q = req.query as Body;
  const u = auth({}, q);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  store.touchUser(u.username);
  return {
    users: store.listUsers(),
    posts: store.listPosts(),
    stories: store.listStories(),
    follows: store.getFollows(),
    dms: store.listDMs(u.username),
    calls: store.listCalls(u.username),
    online: onlineUsers()
  };
});

app.post('/api/auth/signup', async (req, reply) => {
  if (throttle('signup:' + req.ip)) return reply.code(429).send({ error: 'Too many attempts. Try again later.' });
  const b = (req.body || {}) as Body;
  const username = str(b.username, 20);
  const password = typeof b.password === 'string' ? b.password : '';
  if (!USERNAME_RE.test(username)) return reply.code(400).send({ error: 'Use 3–20 letters, numbers, dots or underscores.' });
  if (password.length < 6 || password.length > 72) return reply.code(400).send({ error: 'Password must be 6–72 characters.' });
  const answers = answerList(b.securityAnswers);
  if (answers.length !== SECURITY_QUESTIONS.length || answers.some(a => !a)) return reply.code(400).send({ error: 'Please answer all 5 security questions.' });
  const user = store.signup(username, password, str(b.avatar, 8) || '😊', COLORS.includes(b.color) ? b.color : COLORS[username.charCodeAt(0) % COLORS.length], answers);
  if (!user) return reply.code(409).send({ error: 'That username is already taken. Try another one.' });
  io.emit('users:changed', store.listUsers());
  return reply.code(201).send({ user });
});

app.post('/api/auth/login', async (req, reply) => {
  if (throttle('login:' + req.ip)) return reply.code(429).send({ error: 'Too many attempts. Try again later.' });
  const b = (req.body || {}) as Body;
  const username = str(b.username, 20);
  const password = typeof b.password === 'string' ? b.password : '';
  const result = store.authenticate(username, password);
  if (!result) return reply.code(401).send({ error: 'Wrong username or password.' });
  io.emit('users:changed', store.listUsers());
  return { user: result.user, id: result.id };
});

app.get('/api/auth/questions', async (req, reply) => {
  const q = req.query as Body;
  const username = str(q.username, 20);
  if (!USERNAME_RE.test(username)) return reply.code(400).send({ error: 'Invalid username.' });
  const user = store.getUser(username);
  if (!user) return reply.code(404).send({ error: 'No account found with that username.' });
  if (!user.hasSecurity) return reply.code(400).send({ error: 'This account has no security questions set.' });
  return { questions: SECURITY_QUESTIONS };
});

app.post('/api/auth/recover', async (req, reply) => {
  if (throttle('recover:' + req.ip)) return reply.code(429).send({ error: 'Too many attempts. Try again later.' });
  const b = (req.body || {}) as Body;
  const username = str(b.username, 20);
  const answers = answerList(b.answers);
  const password = typeof b.password === 'string' ? b.password : '';
  if (!USERNAME_RE.test(username)) return reply.code(400).send({ error: 'Use 3–20 letters, numbers, dots or underscores.' });
  if (answers.length !== SECURITY_QUESTIONS.length || answers.some(a => !a)) return reply.code(400).send({ error: 'Please answer all 5 security questions.' });
  if (password.length < 6 || password.length > 72) return reply.code(400).send({ error: 'Password must be 6–72 characters.' });
  if (!store.verifySecurityAnswers(username, answers)) return reply.code(401).send({ error: 'One or more security answers are incorrect.' });
  const result = store.resetPassword(username, password);
  if (!result) return reply.code(404).send({ error: 'User not found.' });
  io.emit('users:changed', store.listUsers());
  return { user: result.user, id: result.id };
});

app.post('/api/auth/password', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const u = auth(b);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  const password = typeof b.password === 'string' ? b.password : '';
  if (password.length < 6 || password.length > 72) return reply.code(400).send({ error: 'Password must be 6–72 characters.' });
  const result = store.setPassword(u.username, u.id, password);
  if (!result) return reply.code(400).send({ error: 'This account already has a password.' });
  io.emit('users:changed', store.listUsers());
  return { user: result.user, id: result.id };
});

app.patch('/api/users/:username', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const u = auth(b);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  const user = store.updateUser(u.username, {
    bio: b.bio !== undefined ? str(b.bio, 150) : undefined,
    avatar: b.avatar !== undefined ? str(b.avatar, 8) : undefined,
    color: COLORS.includes(b.color) ? b.color : undefined
  });
  io.emit('users:changed', store.listUsers());
  return { user };
});

app.post('/api/posts', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const u = auth(b);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  if (!validImage(b.image)) return reply.code(400).send({ error: 'Please add a photo.' });
  const post = store.createPost(u.username, b.image as string, str(b.caption, 1000));
  io.emit('post:new', post);
  return reply.code(201).send({ post });
});

app.post('/api/posts/:postId/like', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const u = auth(b);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  const liked = !store.hasLiked((req.params as any).postId, u.username);
  const post = store.toggleLike((req.params as any).postId, u.username);
  if (!post) return reply.code(404).send({ error: 'Post not found' });
  io.emit('post:updated', post);
  if (liked && post.author !== u.username) io.to(`user:${post.author}`).emit('activity', { kind: 'like', by: u.username });
  return { post };
});

app.post('/api/posts/:postId/comments', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const u = auth(b);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  const text = str(b.text, 400);
  if (!text) return reply.code(400).send({ error: 'Empty comment' });
  const post = store.addComment((req.params as any).postId, u.username, text);
  if (!post) return reply.code(404).send({ error: 'Post not found' });
  io.emit('post:updated', post);
  if (post.author !== u.username) io.to(`user:${post.author}`).emit('activity', { kind: 'comment', by: u.username, text });
  return reply.code(201).send({ post });
});

app.delete('/api/posts/:postId', async (req, reply) => {
  const q = req.query as Body;
  if (!auth({}, q)) return reply.code(401).send({ error: 'Session expired' });
  if (!store.deletePost((req.params as any).postId, q.username)) return reply.code(403).send({ error: 'Not your post' });
  io.emit('post:deleted', (req.params as any).postId);
  return { ok: true };
});

app.post('/api/stories', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const u = auth(b);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  if (!validImage(b.image)) return reply.code(400).send({ error: 'Please add a photo.' });
  const story = store.createStory(u.username, b.image as string, str(b.text, 120));
  io.emit('story:new', story);
  return reply.code(201).send({ story });
});

app.post('/api/follow', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const u = auth(b);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  const to = str(b.to, 20);
  if (!store.getUser(to) || to === u.username) return reply.code(400).send({ error: 'Invalid user' });
  store.setFollow(u.username, to, true);
  const follows = store.getFollows();
  io.emit('follows:changed', follows);
  io.to(`user:${to}`).emit('activity', { kind: 'follow', by: u.username });
  return { follows };
});

app.delete('/api/follow', async (req, reply) => {
  const q = req.query as Body;
  if (!auth({}, q)) return reply.code(401).send({ error: 'Session expired' });
  store.setFollow(q.username, str(q.to, 20), false);
  const follows = store.getFollows();
  io.emit('follows:changed', follows);
  return { follows };
});

app.post('/api/calls', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const u = auth(b);
  if (!u) return reply.code(401).send({ error: 'Session expired' });
  const call = store.addCallLog(
    u.username, str(b.to, 20), b.type === 'video' ? 'video' : 'audio',
    ['missed', 'declined', 'completed', 'busy'].includes(b.status) ? b.status : 'completed',
    clamp(Number(b.duration) || 0, 0, 86400)
  );
  io.to(`user:${call.to}`).emit('call:log', call);
  io.to(`user:${call.from}`).emit('call:log', call);
  return reply.code(201).send({ call });
});

registerRealtime(io);

const DIST = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(DIST)) {
  await app.register(fastifyStatic, { root: DIST, prefix: '/' });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api')) return reply.code(404).send({ error: 'Not found' });
    return reply.sendFile('index.html');
  });
}

const PORT = Number(process.env.PORT) || 3000;
await app.listen({ port: PORT, host: '0.0.0.0' });
console.log(`InstaChat API ready at http://localhost:${PORT}`);
