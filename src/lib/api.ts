import type { BootstrapData, CallLog, Comment, DM, Post, Story, User } from '../types';
import { loadSession } from './utils';

async function request<T>(path: string, method = 'GET', body?: Record<string, unknown>, useSession = true): Promise<T> {
  const session = useSession ? loadSession() : null;
  const payload = method === 'GET'
    ? undefined
    : JSON.stringify(session ? { ...body, id: session.id, username: session.username } : body);
  const url = method === 'GET' && session
    ? `/api${path}${path.includes('?') ? '&' : '?'}username=${encodeURIComponent(session.username)}&id=${encodeURIComponent(session.id)}`
    : `/api${path}`;
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: payload });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data as T;
}

export const api = {
  bootstrap: () => request<BootstrapData>('/bootstrap'),
  signup: (username: string, password: string, avatar: string, color: string, securityAnswers: string[]) =>
    request<{ user: User }>('/auth/signup', 'POST', { username, password, avatar, color, securityAnswers }, false),
  login: (username: string, password: string) =>
    request<{ user: User; id: string }>('/auth/login', 'POST', { username, password }, false),
  securityQuestions: (username: string) =>
    request<{ questions: string[] }>(`/auth/questions?username=${encodeURIComponent(username)}`, 'GET', undefined, false),
  recover: (username: string, answers: string[], password: string) =>
    request<{ user: User; id: string }>('/auth/recover', 'POST', { username, answers, password }, false),
  setPassword: (password: string) =>
    request<{ user: User; id: string }>('/auth/password', 'POST', { password }),
  updateProfile: (username: string, body: { bio?: string; avatar?: string; color?: string }) =>
    request<{ user: User }>(`/users/${encodeURIComponent(username)}`, 'PATCH', body),
  createPost: (image: string, caption: string) => request<{ post: Post }>('/posts', 'POST', { image, caption }),
  likePost: (postId: string) => request<{ post: Post }>(`/posts/${postId}/like`, 'POST'),
  commentPost: (postId: string, text: string) => request<{ post: Post }>(`/posts/${postId}/comments`, 'POST', { text }),
  deletePost: (postId: string) => request<{ ok: boolean }>(`/posts/${postId}`, 'DELETE'),
  createStory: (image: string, text: string) => request<{ story: Story }>('/stories', 'POST', { image, text }),
  follow: (to: string, active: boolean) =>
    request<{ follows: Record<string, string[]> }>('/follow' + (active ? '' : `?to=${encodeURIComponent(to)}`), active ? 'POST' : 'DELETE', active ? { to } : undefined),
  logCall: (body: { to: string; type: 'audio' | 'video'; status: CallLog['status']; duration: number }) =>
    request<{ call: CallLog }>('/calls', 'POST', body)
};

export type { Comment, DM };
