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

  reports(status = 'pending', page = 1, pageSize = 20) {
    return this.api.get<any>('/admin/reports', { status, page, pageSize });
  }

  handleReport(id: number, action: string, adminNote = '') {
    return this.api.post<any>(`/admin/reports/${id}/${action}`, { adminNote });
  }

  punishReport(id: number, punishmentType: string, reason: string) {
    return this.api.post<any>(`/admin/reports/${id}/punish`, { punishmentType, reason });
  }

  users(q = '', page = 1, pageSize = 20) {
    return this.api.get<any>('/admin/users', { q, page, pageSize });
  }

  punishUser(id: number, punishmentType: string, reason: string) {
    return this.api.post<null>(`/admin/users/${id}/punish`, { punishmentType, reason });
  }

  handleDeactivation(id: number, action: string) {
    return this.api.post<any>(`/admin/users/${id}/deactivation/${action}`);
  }

  posts(q = '', page = 1, pageSize = 20) {
    return this.api.get<any>('/admin/posts', { q, page, pageSize });
  }

  deletePost(id: number) {
    return this.api.delete<null>(`/admin/posts/${id}`);
  }

  comments(q = '', page = 1, pageSize = 20) {
    return this.api.get<any>('/admin/comments', { q, page, pageSize });
  }

  deleteComment(id: number) {
    return this.api.delete<null>(`/admin/comments/${id}`);
  }

  punishments(page = 1, pageSize = 20) {
    return this.api.get<PunishmentListPayload>('/admin/punishments', { page, pageSize });
  }

  releasePunishment(id: number) {
    return this.api.post<null>(`/admin/punishments/${id}/release`);
  }
}
