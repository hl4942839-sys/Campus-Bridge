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

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly api = inject(ApiService);

  detail(id: number) {
    return this.api.get<ProfilePayload>(`/profiles/${id}`);
  }

  update(payload: { nickname: string; bio: string; defaultActivityVisibility: string }) {
    return this.api.patch<User>('/profiles/me', payload);
  }

  avatar(form: FormData) {
    return this.api.post<User>('/profiles/me/avatar', form);
  }

  cover(form: FormData) {
    return this.api.post<User>('/profiles/me/cover', form);
  }

  password(payload: { oldPassword: string; newPassword: string; confirmPassword: string }) {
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
