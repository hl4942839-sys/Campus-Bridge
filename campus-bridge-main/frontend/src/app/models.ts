export interface ApiResponse<T> {
  data: T;
  message: string;
  error: { code: string; details?: unknown } | null;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
}

export interface Level {
  code: string;
  name: string;
  start: number;
  end: number;
  next_exp: number;
  progress: number;
}

export interface User {
  id: number;
  username: string;
  email?: string;
  nickname: string;
  avatar: string;
  coverImage: string;
  bio: string;
  campusDepartment: string;
  grade: string;
  identityVerified: boolean;
  role: string;
  experience: number;
  level: Level;
  themePreference: string;
  notificationMutedTypes: string[];
  defaultActivityVisibility: string;
  favoritesVisibility: string;
  footballBadgeKey: string;
  footballBadgeUrl: string;
  accountActive: boolean;
  createdAt: string;
  isAdmin: boolean;
  deactivationRequested?: boolean;
  deactivationReason?: string;
  deactivationRequestedAt?: string | null;
  hasActivePunishment?: boolean;
}

export interface Category {
  id: number;
  name: string;
  description?: string;
  icon: string;
  color?: string;
  sortOrder?: number;
}

export interface PostImage {
  id: number;
  url: string;
  createdAt: string;
}

export interface Comment {
  id: number;
  postId: number;
  author: User;
  parentId: number | null;
  replyToId: number | null;
  replyTo?: User | null;
  content: string;
  createdAt: string;
  isDeleted: boolean;
  likeCount: number;
  likedByCurrentUser: boolean;
  replies?: Comment[];
}

export interface Post {
  id: number;
  author: User;
  category: Category;
  title: string;
  content: string;
  tags: string[];
  status: string;
  isPinned: boolean;
  isFeatured: boolean;
  isHighLike?: boolean;
  highLikeRank?: number | null;
  createdAt: string;
  updatedAt?: string;
  isDeleted: boolean;
  likeCount: number;
  commentCount: number;
  likedByCurrentUser: boolean;
  favoritedByCurrentUser: boolean;
  favoriteCount: number;
  images: PostImage[];
  comments?: Comment[];
}

export interface Course {
  id: number;
  name: string;
  teacher: string;
  department: string;
  semester: string;
  description: string;
  imageUrl: string;
  imagePath?: string;
  imageSource?: string;
  isDeleted?: boolean;
  createdAt: string;
  averageScore: number;
  reviewCount: number;
  dimensionAverages: CourseReviewDimensions;
  latestReview?: CourseReview | null;
  hotReview?: CourseReview | null;
}

export interface CourseReviewDimensions {
  homework: number;
  interaction: number;
  recommendation: number;
  clarity: number;
  practice: number;
  grading: number;
}

export interface CourseReview {
  id: number;
  courseId: number;
  courseName?: string;
  author: User;
  realAuthorId?: number | null;
  score: number;
  dimensions: CourseReviewDimensions;
  isAnonymous: boolean;
  content: string;
  createdAt: string;
  updatedAt?: string;
  isDeleted: boolean;
  likeCount: number;
  likedByCurrentUser: boolean;
  replies?: CourseReply[];
}

export interface CourseReply {
  id: number;
  reviewId: number;
  courseId: number;
  author: User;
  parentId: number | null;
  replyToId: number | null;
  replyTo?: User | null;
  content: string;
  createdAt: string;
  isDeleted: boolean;
  likeCount: number;
  likedByCurrentUser: boolean;
}

export interface Activity {
  id: number;
  author: User;
  content: string;
  visibility: string;
  createdAt: string;
  updatedAt?: string;
  isDeleted: boolean;
  likeCount: number;
  commentCount: number;
  likedByCurrentUser: boolean;
  images: PostImage[];
  comments?: ActivityComment[];
}

export interface ActivityComment {
  id: number;
  activityId: number;
  author: User;
  parentId?: number | null;
  replyToId?: number | null;
  replyTo?: User | null;
  content: string;
  createdAt: string;
  isDeleted?: boolean;
  depth?: number;
  replies?: ActivityComment[];
}

export interface ChatMessage {
  id: number;
  senderId: number;
  receiverId: number;
  sender: User;
  receiver: User;
  content: string;
  imageUrl: string | null;
  attachmentUrl?: string | null;
  attachmentName?: string;
  attachmentMime?: string;
  attachmentKind?: 'image' | 'word' | 'excel' | 'pdf' | 'markdown' | 'file' | null;
  messageType: string;
  isRead: boolean;
  createdAt: string;
}

export interface FriendRow {
  user: User;
  latest: ChatMessage | null;
  unread: number;
}

export interface FriendRequestRow {
  id: number;
  sender: User;
  receiver: User;
  message: string;
  status: string;
  createdAt: string;
  handledAt?: string | null;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  content: string;
  targetType: string | null;
  targetId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface ReportRow {
  id: number;
  reporter: User;
  reportedUser: User | null;
  targetType: string;
  targetId: number;
  targetSummary?: string;
  reason: string;
  description: string;
  status: string;
  riskLevel?: string;
  slaHours?: number;
  slaState?: string;
  adminNote: string;
  createdAt: string;
  handledAt?: string | null;
}
