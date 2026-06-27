import { Injectable, inject } from '@angular/core';
import { ApiService } from '../core/api.service';
import { NotificationItem } from '../models';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly api = inject(ApiService);

  list() {
    return this.api.get<NotificationItem[]>('/notifications');
  }

  readAll() {
    return this.api.post<null>('/notifications/read-all');
  }

  open(id: number) {
    return this.api.post<{ targetUrl: string; notice: NotificationItem }>(`/notifications/${id}/open`);
  }

  toggleRead(id: number) {
    return this.api.post<NotificationItem>(`/notifications/${id}/toggle-read`);
  }

  preferences() {
    return this.api.get<{ mutedTypes: string[] }>('/notifications/preferences');
  }

  updatePreferences(mutedTypes: string[]) {
    return this.api.post<{ mutedTypes: string[] }>('/notifications/preferences', { mutedTypes });
  }

  delete(id: number) {
    return this.api.delete<null>(`/notifications/${id}`);
  }
}
