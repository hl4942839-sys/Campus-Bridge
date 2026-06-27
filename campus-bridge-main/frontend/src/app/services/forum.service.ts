import { Injectable, inject } from '@angular/core';
import { Category, Comment, PaginationMeta, Post } from '../models';
import { ApiService } from '../core/api.service';

interface PostListPayload {
  posts: Post[];
  categories: Category[];
  activeCategoryId: number | null;
  q: string;
  tag: string;
  sort: string;
  highLikeIds?: number[];
  highLikeRanks?: Record<number, number>;
  pagination: PaginationMeta;
  hotPosts: { post: Post; likes: number }[];
}

@Injectable({ providedIn: 'root' })
export class ForumService {
  private readonly api = inject(ApiService);

  list(params: { q?: string; category?: number | null; tag?: string; sort?: string; page?: number; pageSize?: number } = {}) {
    return this.api.get<PostListPayload>('/forum/posts', params);
  }

  detail(id: number) {
    return this.api.get<Post>(`/forum/posts/${id}`);
  }

  create(form: FormData) {
    return this.api.post<Post>('/forum/posts', form);
  }

  update(postId: number, payload: { categoryId: number; title: string; content: string; tags?: string; status?: string } | FormData) {
    return this.api.patch<Post>(`/forum/posts/${postId}`, payload);
  }

  comment(postId: number, payload: { content: string; parentId?: number | null; replyToId?: number | null }) {
    return this.api.post<Comment>(`/forum/posts/${postId}/comments`, payload);
  }

  likePost(postId: number) {
    return this.api.post<{ likeCount: number; liked: boolean }>(`/forum/posts/${postId}/like`);
  }

  favoritePost(postId: number) {
    return this.api.post<{ favoriteCount: number; favorited: boolean }>(`/forum/posts/${postId}/favorite`);
  }

  likeComment(commentId: number) {
    return this.api.post<{ likeCount: number; liked: boolean }>(`/forum/comments/${commentId}/like`);
  }

  deletePost(postId: number) {
    return this.api.delete<null>(`/forum/posts/${postId}`);
  }

  deleteComment(commentId: number) {
    return this.api.delete<null>(`/forum/comments/${commentId}`);
  }

  report(targetType: string, targetId: number, payload: { reason: string; description: string }) {
    return this.api.post<null>(`/forum/reports/${targetType}/${targetId}`, payload);
  }
}
