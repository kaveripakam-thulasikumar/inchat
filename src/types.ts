export interface User {
  username: string;
  id: string;
  avatar: string;
  color: string;
  bio: string;
  createdAt: number;
  lastSeen: number;
  hasPassword?: boolean;
  hasSecurity?: boolean;
}

export interface Comment {
  id: string;
  author: string;
  text: string;
  createdAt: number;
}

export interface Post {
  id: string;
  author: string;
  image: string;
  caption: string;
  likes: string[];
  comments: Comment[];
  createdAt: number;
}

export interface Story {
  id: string;
  author: string;
  image: string;
  text: string;
  createdAt: number;
  expiresAt: number;
}

export interface Message {
  id: string;
  from: string;
  to: string;
  text: string;
  image: string | null;
  createdAt: number;
  read: boolean;
}

export interface DM {
  id: string;
  participants: [string, string];
  messages: Message[];
  createdAt: number;
}

export interface CallLog {
  id: string;
  from: string;
  to: string;
  type: 'audio' | 'video';
  status: 'missed' | 'declined' | 'completed' | 'busy';
  duration: number;
  createdAt: number;
}

export interface BootstrapData {
  users: User[];
  posts: Post[];
  stories: Story[];
  follows: Record<string, string[]>;
  dms: DM[];
  calls: CallLog[];
  online: string[];
}

export type View = 'home' | 'explore' | 'messages' | 'calls' | 'notifications' | 'profile';
