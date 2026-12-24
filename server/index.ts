import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { Server } from 'socket.io';
import path from 'node:path';
import fs from 'node:fs';
import * as store from './db.js';
import { registerRealtime, onlineUsers } from './realtime.js';

const app = Fastify({ logger: false, bodyLimit: 6 * 1024 * 1024 });
const io = new Server(app.server, { maxHttpBufferSize: 5e6 });

const USERNAME_RE = /^[a-zA-Z0-9._]{3,20}$/;
const COLORS = ['#ff6b9d', '#f58529', '#833ab4', '#0095f6', '#00b894', '#e17055', '#6c5ce7', '#0984e3'];
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const validImage = (v: unknown) => typeof v === 'string' && (
  (v.startsWith('data:image/') && v.length < 4.5e6) || (/^https?:\/\//.test(v) && v.length < 2000)
);

type Body = Record<string, any>;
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

app.post('/api/users', async (req, reply) => {
  const b = (req.body || {}) as Body;
  const username = str(b.username, 20);
  const id = str(b.id, 40);
  if (!USERNAME_RE.test(username)) return reply.code(400).send({ error: 'Use 3–20 letters, numbers, dots or underscores.' });
  if (!/^[a-zA-Z0-9_-]{8,40}$/.test(id)) return reply.code(400).send({ error: 'Invalid session id.' });
  const user = store.createOrGetUser(username, id, str(b.avatar, 8) || '😊', COLORS.includes(b.color) ? b.color : COLORS[username.charCodeAt(0) % COLORS.length]);
  if (!user) return reply.code(409).send({ error: 'That username is already taken. Try another one.' });
  io.emit('users:changed', store.listUsers());
  return { user };
});

app.patch('/api/users/:username', async (req, reply) => {
  const b = (req.body || {}) as Body;
  if (!auth(b)) return reply.code(401).send({ error: 'Session expired' });
  const user = store.updateUser(b.username, {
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
  if (!auth(b)) return reply.code(401).send({ error: 'Session expired' });
  const liked = !store.hasLiked((req.params as any).postId, b.username);
  const post = store.toggleLike((req.params as any).postId, b.username);
  if (!post) return reply.code(404).send({ error: 'Post not found' });
  io.emit('post:updated', post);
  if (liked && post.author !== b.username) io.to(`user:${post.author}`).emit('activity', { kind: 'like', by: b.username });
  return { post };
});

app.post('/api/posts/:postId/comments', async (req, reply) => {
  const b = (req.body || {}) as Body;
  if (!auth(b)) return reply.code(401).send({ error: 'Session expired' });
  const text = str(b.text, 400);
  if (!text) return reply.code(400).send({ error: 'Empty comment' });
  const post = store.addComment((req.params as any).postId, b.username, text);
  if (!post) return reply.code(404).send({ error: 'Post not found' });
  io.emit('post:updated', post);
  if (post.author !== b.username) io.to(`user:${post.author}`).emit('activity', { kind: 'comment', by: b.username, text });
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
