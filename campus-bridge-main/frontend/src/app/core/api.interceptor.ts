import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { ToastService } from './toast.service';

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const router = inject(Router);
  const apiReq = req.url.startsWith('/api') ? req.clone({ withCredentials: true }) : req;

  return next(apiReq).pipe(
    catchError((error: HttpErrorResponse) => {
      const message = error.error?.message || '请求失败，请稍后再试。';
      if (error.status === 401 && !router.url.startsWith('/login')) {
        toast.warning(message);
        router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
      } else if (error.status) {
        toast.error(message);
      }
      return throwError(() => error);
    }),
  );
};
