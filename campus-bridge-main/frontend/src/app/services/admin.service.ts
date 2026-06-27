import { Injectable, inject } from '@angular/core';
import { ApiService } from '../core/api.service';
import { PaginationMeta } from '../models';

interface PunishmentListPayload {
  punishments: any[];
  pagination: PaginationMeta;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly api = inject(ApiService);

  dashboard() {
    return this.api.get<any>('/admin/dashboard');
  }

  analytics() {
    return this.api.get<any>('/admin/analytics');
  }

  reports(params: { status?: string; targetType?: string; reporter?: string; page?: number; pageSize?: number } = {}) {
    return this.api.get<any>('/admin/reports', params);
  }

  handleReport(id: number, action: string, adminNote = '') {
    return this.api.post<any>(`/admin/reports/${id}/${action}`, { adminNote });
  }

  punishReport(id: number, punishmentType: string, reason: string) {
    return this.api.post<any>(`/admin/reports/${id}/punish`, { punishmentType, reason });
  }

  users(params: { q?: string; role?: string; status?: string; page?: number; pageSize?: number } = {}) {
    return this.api.get<any>('/admin/users', params);
  }

  punishUser(id: number, punishmentType: string, reason: string) {
    return this.api.post<null>(`/admin/users/${id}/punish`, { punishmentType, reason });
  }

  handleDeactivation(id: number, action: string) {
    return this.api.post<any>(`/admin/users/${id}/deactivation/${action}`);
  }

  posts(params: { q?: string; categoryId?: number | null; status?: string; page?: number; pageSize?: number } = {}) {
    return this.api.get<any>('/admin/posts', params);
  }

  deletePost(id: number) {
    return this.api.delete<null>(`/admin/posts/${id}`);
  }

  moderatePost(id: number, payload: { isPinned?: boolean; isFeatured?: boolean; status?: string }) {
    return this.api.post<{ id: number; isPinned: boolean; isFeatured: boolean; status: string }>(`/admin/posts/${id}/moderation`, payload);
  }

  comments(params: { q?: string; status?: string; page?: number; pageSize?: number } = {}) {
    return this.api.get<any>('/admin/comments', params);
  }

  deleteComment(id: number) {
    return this.api.delete<null>(`/admin/comments/${id}`);
  }

  punishments(params: { q?: string; type?: string; status?: string; page?: number; pageSize?: number } = {}) {
    return this.api.get<PunishmentListPayload>('/admin/punishments', params);
  }

  releasePunishment(id: number) {
    return this.api.post<null>(`/admin/punishments/${id}/release`);
  }

  exportDataset(dataset: string, format: 'xlsx' | 'pdf') {
    return this.api.download(`/admin/exports/${dataset}.${format}`);
  }
}
