import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, of, tap } from 'rxjs';
import { ApiResponse, Category, User } from '../models';
import { ApiService } from './api.service';
import { ToastService } from './toast.service';

interface BootstrapPayload {
  user: User;
  accessToken: string | null;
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
  private readonly tokenKey = 'campusBridgeAccessToken';

  accessToken() {
    return localStorage.getItem(this.tokenKey);
  }

  bootstrap() {
    return this.api.get<BootstrapPayload>('/auth/me').pipe(
      tap((payload) => this.applyBootstrap(payload)),
      map((payload) => !!payload.user),
      catchError(() => {
        this.currentUser.set(null);
        this.clearToken();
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

  sendRegisterCode(payload: { email: string }) {
    return this.api.post<{ expiresInMinutes: number; devCode?: string }>('/auth/register/code', payload).pipe(tap((response) => this.toast.success(response.message)));
  }

  register(payload: { username: string; email: string; code: string; password: string; confirmPassword: string }) {
    return this.api.post<{ user: User }>('/auth/register', payload).pipe(tap((response) => this.toast.success(response.message)));
  }

  sendPasswordResetCode(payload: { email: string }) {
    return this.api.post<{ expiresInMinutes: number; devCode?: string }>('/auth/password-reset/code', payload).pipe(tap((response) => this.toast.success(response.message)));
  }

  resetPassword(payload: { email: string; code: string; newPassword: string; confirmPassword: string }) {
    return this.api.post<null>('/auth/password-reset', payload).pipe(tap((response) => this.toast.success(response.message)));
  }

  logout() {
    return this.api.post<null>('/auth/logout').pipe(
      tap((response) => {
        this.currentUser.set(null);
        this.navCounts.set({ unreadNotifications: 0, unreadChats: 0 });
        this.clearToken();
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
      this.clearToken();
      this.navCounts.set(payload.navCounts);
      this.categories.set(payload.categories);
      this.bootstrapped.set(true);
      return;
    }
    this.currentUser.set(payload.user);
    if (payload.accessToken) localStorage.setItem(this.tokenKey, payload.accessToken);
    this.navCounts.set(payload.navCounts);
    this.categories.set(payload.categories);
    this.bootstrapped.set(true);
  }

  private clearToken() {
    localStorage.removeItem(this.tokenKey);
  }
}
