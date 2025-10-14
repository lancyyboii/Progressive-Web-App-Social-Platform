// User Types
export interface User {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatar?: string;
  bio?: string;
  isVerified: boolean;
  isOnline: boolean;
  lastSeen: Date;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserProfile extends User {
  coverImage?: string;
  location?: string;
  website?: string;
  birthDate?: Date;
  isPrivate: boolean;
  isFollowing?: boolean;
  isFollowedBy?: boolean;
  mutualFollowersCount?: number;
}

// Post Types
export interface Post {
  id: string;
  authorId: string;
  author: User;
  content: string;
  images?: string[];
  video?: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  createdAt: Date;
  updatedAt: Date;
  location?: string;
  tags?: string[];
  mentions?: string[];
}

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  author: User;
  content: string;
  likesCount: number;
  isLiked: boolean;
  createdAt: Date;
  updatedAt: Date;
  parentId?: string;
  replies?: Comment[];
}

// Message Types
export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  sender: User;
  content: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'file' | 'location';
  attachments?: MessageAttachment[];
  isRead: boolean;
  isDelivered: boolean;
  createdAt: Date;
  updatedAt: Date;
  replyTo?: string;
  reactions?: MessageReaction[];
}

export interface MessageAttachment {
  id: string;
  type: 'image' | 'video' | 'audio' | 'file';
  url: string;
  filename: string;
  size: number;
  mimeType: string;
  thumbnail?: string;
}

export interface MessageReaction {
  id: string;
  messageId: string;
  userId: string;
  emoji: string;
  createdAt: Date;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  participants: User[];
  lastMessage?: Message;
  unreadCount: number;
  isTyping: boolean;
  typingUsers: string[];
  createdAt: Date;
  updatedAt: Date;
  name?: string;
  avatar?: string;
  description?: string;
  adminIds?: string[];
}

// Story Types
export interface Story {
  id: string;
  authorId: string;
  author: User;
  content: string;
  media: StoryMedia[];
  viewsCount: number;
  isViewed: boolean;
  expiresAt: Date;
  createdAt: Date;
  location?: string;
  music?: StoryMusic;
  stickers?: StorySticker[];
  polls?: StoryPoll[];
}

export interface StoryMedia {
  id: string;
  type: 'image' | 'video';
  url: string;
  thumbnail?: string;
  duration?: number;
  filters?: string[];
}

export interface StoryMusic {
  id: string;
  title: string;
  artist: string;
  url: string;
  startTime: number;
  duration: number;
}

export interface StorySticker {
  id: string;
  type: 'emoji' | 'gif' | 'location' | 'mention' | 'hashtag';
  content: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export interface StoryPoll {
  id: string;
  question: string;
  options: string[];
  votes: { [optionIndex: number]: string[] };
  totalVotes: number;
  userVote?: number;
}

// Notification Types
export interface Notification {
  id: string;
  userId: string;
  type: 'like' | 'comment' | 'follow' | 'mention' | 'message' | 'story_view' | 'post_share';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
  actionUserId?: string;
  actionUser?: User;
  relatedPostId?: string;
  relatedPost?: Post;
  relatedCommentId?: string;
  relatedStoryId?: string;
}

// Video Call Types
export interface VideoCall {
  id: string;
  callerId: string;
  caller: User;
  receiverId: string;
  receiver: User;
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'declined';
  startedAt?: Date;
  endedAt?: Date;
  duration?: number;
  isVideoEnabled: boolean;
  isAudioEnabled: boolean;
  isScreenSharing: boolean;
}

export interface CallParticipant {
  userId: string;
  user: User;
  isVideoEnabled: boolean;
  isAudioEnabled: boolean;
  isScreenSharing: boolean;
  stream?: MediaStream;
}

// AR Filter Types
export interface ARFilter {
  id: string;
  name: string;
  description: string;
  thumbnail: string;
  category: 'face' | 'world' | 'background';
  isActive: boolean;
  usageCount: number;
  createdBy: string;
  createdAt: Date;
  config: ARFilterConfig;
}

export interface ARFilterConfig {
  type: 'face_detection' | 'face_mesh' | 'hand_tracking' | 'pose_detection';
  effects: AREffect[];
  settings: { [key: string]: string | number | boolean };
}

export interface AREffect {
  id: string;
  type: 'overlay' | 'mask' | 'distortion' | 'color_adjustment';
  asset: string;
  position: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  opacity: number;
  blendMode: string;
}

// API Response Types
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// Auth Types
export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterCredentials {
  username: string;
  email: string;
  password: string;
  displayName: string;
  acceptTerms: boolean;
}

// App State Types
export interface AppState {
  theme: 'light' | 'dark' | 'system';
  isOnline: boolean;
  isInstalled: boolean;
  notifications: {
    enabled: boolean;
    sound: boolean;
    vibration: boolean;
  };
  privacy: {
    isPrivate: boolean;
    showOnlineStatus: boolean;
    allowMessageRequests: boolean;
  };
}

// Socket Event Types
export interface SocketEvents {
  // Connection events
  connect: () => void;
  disconnect: () => void;
  
  // Message events
  'message:new': (message: Message) => void;
  'message:read': (data: { messageId: string; userId: string }) => void;
  'message:typing': (data: { conversationId: string; userId: string; isTyping: boolean }) => void;
  
  // Post events
  'post:new': (post: Post) => void;
  'post:like': (data: { postId: string; userId: string; isLiked: boolean }) => void;
  'post:comment': (comment: Comment) => void;
  
  // User events
  'user:online': (data: { userId: string; isOnline: boolean }) => void;
  'user:follow': (data: { followerId: string; followingId: string }) => void;
  
  // Call events
  'call:incoming': (call: VideoCall) => void;
  'call:accepted': (data: { callId: string }) => void;
  'call:declined': (data: { callId: string }) => void;
  'call:ended': (data: { callId: string }) => void;
  'call:offer': (data: { callId: string; offer: RTCSessionDescriptionInit }) => void;
  'call:answer': (data: { callId: string; answer: RTCSessionDescriptionInit }) => void;
  'call:ice-candidate': (data: { callId: string; candidate: RTCIceCandidateInit }) => void;
  
  // Notification events
  'notification:new': (notification: Notification) => void;
}

// IndexedDB Types
export interface OfflinePost {
  id: string;
  content: string;
  images?: string[];
  video?: string;
  location?: string;
  tags?: string[];
  mentions?: string[];
  createdAt: Date;
  synced: boolean;
}

export interface OfflineMessage {
  id: string;
  conversationId: string;
  content: string;
  type: Message['type'];
  attachments?: MessageAttachment[];
  createdAt: Date;
  synced: boolean;
}

export interface CacheEntry {
  id: string;
  type: 'posts' | 'users' | 'conversations' | 'stories' | 'notifications';
  data: unknown;
  cachedAt: Date;
  expiresAt: Date;
}

// Utility Types
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

export type RequiredFields<T, K extends keyof T> = T & Required<Pick<T, K>>;

// Form Types
export interface FormField {
  name: string;
  label: string;
  type: 'text' | 'email' | 'password' | 'textarea' | 'select' | 'checkbox' | 'file';
  placeholder?: string;
  required?: boolean;
  validation?: {
    min?: number;
    max?: number;
    pattern?: RegExp;
    custom?: (value: unknown) => string | null;
  };
  options?: { value: string; label: string }[];
}

export interface FormState {
  values: { [key: string]: unknown };
  errors: { [key: string]: string };
  touched: { [key: string]: boolean };
  isSubmitting: boolean;
  isValid: boolean;
}

// Error Types
export interface AppError {
  code: string;
  message: string;
  details?: unknown;
  timestamp: Date;
}

export interface NetworkError extends AppError {
  status?: number;
  statusText?: string;
}

export interface ValidationError extends AppError {
  field: string;
  value: unknown;
}

// Performance Types
export interface PerformanceMetrics {
  loadTime: number;
  renderTime: number;
  interactionTime: number;
  memoryUsage: number;
  networkRequests: number;
  cacheHitRate: number;
}

// PWA Types
export interface PWAInstallPrompt {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface ServiceWorkerUpdate {
  available: boolean;
  waiting: ServiceWorker | null;
  update: () => Promise<void>;
}

export interface BackgroundSyncData {
  type: 'post' | 'message' | 'like' | 'follow';
  data: unknown;
  timestamp: Date;
  retryCount: number;
}