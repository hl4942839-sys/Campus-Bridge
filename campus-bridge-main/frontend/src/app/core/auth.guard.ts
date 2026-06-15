import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  if (auth.currentUser()) {
    return true;
  }
  return auth.bootstrap().pipe(
    map((ok) => {
      if (ok) return true;
      toast.warning('请先登录后再访问。');
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }),
  );
};

export const adminGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const user = auth.currentUser();
  if (user?.isAdmin) return true;
  return auth.bootstrap().pipe(
    map((ok) => {
      if (ok && auth.currentUser()?.isAdmin) return true;
      toast.warning('你没有访问管理后台的权限。');
      return router.createUrlTree(['/forum'], { queryParams: { returnUrl: state.url } });
    }),
  );
};
