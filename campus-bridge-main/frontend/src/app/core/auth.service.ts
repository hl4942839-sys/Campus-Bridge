import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, of, tap } from 'rxjs';
import { ApiResponse, Category, User } from '../models';
import { ApiService } from './api.service';
import { ToastService } from './toast.service';

interface BootstrapPayload {
  user: User;
  navCounts: { unreadNotifications: number; unreadChats: number };
  categories: Category[];
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly currentUser = signal<User | null>(null);
  readonly navCounts = signal({ unreadNotifications: 0, unreadChats: 0 });
  readonly categories = signal<Category[]>([]);
  readonly bootstrapped = signal(false);

  bootstrap() {
    return this.api.get<BootstrapPayload>('/auth/me').pipe(
      tap((payload) => this.applyBootstrap(payload)),
      map((payload) => !!payload.user),
      catchError(() => {
        this.currentUser.set(null);
        this.bootstrapped.set(true);
        return of(false);
      }),
    );
  }

  login(payload: { username: string; password: string; remember: boolean }) {
    return this.api.post<BootstrapPayload>('/auth/login', payload).pipe(
      tap((response) => {
        this.applyBootstrap(response.data);
        this.toast.success(response.message);
      }),
    );
  }

  register(payload: { username: string; nickname: string; password: string; confirmPassword: string }) {
    return this.api.post<{ user: User }>('/auth/register', payload).pipe(tap((response) => this.toast.success(response.message)));
  }

  logout() {
    return this.api.post<null>('/auth/logout').pipe(
      tap((response) => {
        this.currentUser.set(null);
        this.navCounts.set({ unreadNotifications: 0, unreadChats: 0 });
        this.toast.show(response.message, 'info');
        this.router.navigateByUrl('/login');
      }),
    );
  }

  refreshCounts() {
    return this.api.get<BootstrapPayload>('/auth/me').pipe(tap((payload) => this.applyBootstrap(payload)));
  }

  private applyBootstrap(payload: BootstrapPayload) {
    if (!payload.user) {
      this.currentUser.set(null);
      this.navCounts.set(payload.navCounts);
      this.categories.set(payload.categories);
      this.bootstrapped.set(true);
      return;
    }
    this.currentUser.set(payload.user);
    this.navCounts.set(payload.navCounts);
    this.categories.set(payload.categories);
    this.bootstrapped.set(true);
  }
}
