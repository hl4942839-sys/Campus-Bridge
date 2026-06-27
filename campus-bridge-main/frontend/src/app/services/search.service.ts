import { Injectable, inject } from '@angular/core';
import { Activity, Course, Post, User } from '../models';
import { ApiService } from '../core/api.service';

export interface GlobalSearchPayload {
  q: string;
  posts: Post[];
  courses: Course[];
  users: User[];
  activities: Activity[];
  total: number;
}

@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly api = inject(ApiService);

  search(q: string, limit = 8) {
    return this.api.get<GlobalSearchPayload>('/search', { q, limit });
  }
}
