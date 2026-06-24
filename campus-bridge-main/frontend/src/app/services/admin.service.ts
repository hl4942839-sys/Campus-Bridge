import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiService } from '../core/api.service';
import { PaginationMeta } from '../models';

interface PunishmentListPayload {
  punishments: any[];
  pagination: PaginationMeta;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly api = inject(ApiService);
  private readonly http = inject(HttpClient);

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
    return this.http.get(`/api/admin/exports/${dataset}.${format}`, {
      responseType: 'blob',
      observe: 'response',
      withCredentials: true,
    });
  }
}
