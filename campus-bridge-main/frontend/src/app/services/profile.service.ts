import { Injectable, inject } from '@angular/core';
import { ApiService } from '../core/api.service';
import { Activity, ActivityComment, CourseReview, Post, User } from '../models';

interface ProfilePayload {
  user: User;
  posts: Post[];
  reviews: CourseReview[];
  receivedLikes: number;
  friendState: string;
  level: User['level'];
  activities: Activity[];
  visibilityLabels: Record<string, string>;
}

export interface FavoriteItem {
  id: number;
  createdAt: string | null;
  targetType: 'post';
  targetId: number;
  title: string;
  summary: string;
  url: string;
  category: string;
  author: User;
  likeCount: number;
  commentCount: number;
}

export interface FavoritesPayload {
  owner: User;
  canView: boolean;
  items: FavoriteItem[];
}

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly api = inject(ApiService);

  detail(id: number) {
    return this.api.get<ProfilePayload>(`/profiles/${id}`);
  }

  update(payload: { nickname: string; bio: string; campusDepartment: string; grade: string; defaultActivityVisibility: string; favoritesVisibility: string }) {
    return this.api.patch<User>('/profiles/me', payload);
  }

  favorites(id: number) {
    return this.api.get<FavoritesPayload>(`/profiles/${id}/favorites`);
  }

  avatar(form: FormData) {
    return this.api.post<User>('/profiles/me/avatar', form);
  }

  cover(form: FormData) {
    return this.api.post<User>('/profiles/me/cover', form);
  }

  sendPasswordCode() {
    return this.api.post<{ expiresInMinutes: number; devCode?: string }>('/profiles/me/password-code');
  }

  password(payload: { oldPassword: string; newPassword: string; confirmPassword: string; emailCode: string }) {
    return this.api.post<null>('/profiles/me/password', payload);
  }

  deactivation(reason: string) {
    return this.api.post<User>('/profiles/me/deactivation-request', { reason });
  }

  createActivity(form: FormData) {
    return this.api.post<Activity>('/profiles/activities', form);
  }

  updateActivity(id: number, payload: { content: string; visibility: string }) {
    return this.api.patch<Activity>(`/profiles/activities/${id}`, payload);
  }

  likeActivity(id: number) {
    return this.api.post<{ likeCount: number; liked: boolean }>(`/profiles/activities/${id}/like`);
  }

  commentActivity(id: number, content: string, parentId?: number | null, replyToId?: number | null) {
    return this.api.post<ActivityComment>(`/profiles/activities/${id}/comments`, { content, parentId, replyToId });
  }

  deleteActivity(id: number) {
    return this.api.delete<null>(`/profiles/activities/${id}`);
  }

  deleteActivityComment(id: number) {
    return this.api.delete<null>(`/profiles/activities/comments/${id}`);
  }

  report(targetType: string, targetId: number, payload: { reason: string; description: string }) {
    return this.api.post<null>(`/profiles/reports/${targetType}/${targetId}`, payload);
  }
}
