import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { ToastService } from './toast.service';
import { environment } from '../../environments/environment';

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const router = inject(Router);
  const apiBase = environment.apiBaseUrl;
  const isApiRequest = req.url.startsWith(apiBase) || req.url.startsWith('/api');
  const token = isApiRequest ? localStorage.getItem('campusBridgeAccessToken') : null;
  const apiReq = isApiRequest
    ? req.clone({
        withCredentials: true,
        setHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      })
    : req;

  return next(apiReq).pipe(
    catchError((error: HttpErrorResponse) => {
      const message = error.error?.message || '请求失败，请稍后再试。';
      const code = error.error?.error?.code;
      if (error.status === 401 && !router.url.startsWith('/login')) {
        toast.warning(message);
        router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
      } else if (code === 'CONTENT_MODERATION_BLOCKED') {
        toast.warning(message);
      } else if (error.status) {
        toast.error(message);
      }
      return throwError(() => error);
    }),
  );
};
