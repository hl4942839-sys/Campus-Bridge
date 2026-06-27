import { Component, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { NavigationEnd, RouteConfigLoadEnd, RouteConfigLoadStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AuthService } from './core/auth.service';
import { DialogService } from './core/dialog.service';
import { MotionService } from './core/motion.service';
import { ToastService } from './core/toast.service';
import { LoadingComponent } from './shared/ui';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LoadingComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly dialog = inject(DialogService);
  readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly motion = inject(MotionService);
  private readonly root = document.documentElement;
  private readonly subscriptions = new Subscription();
  private authRoute = false;
  routeLoading = false;

  ngOnInit() {
    this.syncRouteTheme(window.location.pathname);
    this.subscriptions.add(
      this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe((event) => {
        this.syncRouteTheme(event.urlAfterRedirects);
        this.scheduleMotion();
      }),
    );
    this.subscriptions.add(this.router.events.subscribe((event) => {
      if (event instanceof RouteConfigLoadStart) this.routeLoading = true;
      if (event instanceof RouteConfigLoadEnd || event instanceof NavigationEnd) this.routeLoading = false;
    }));
    this.auth.bootstrap().subscribe();
    this.scheduleMotion();
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
    this.motion.destroy();
  }

  toggleTheme() {
    if (this.authRoute) return;
    const next = this.root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    this.root.setAttribute('data-theme', next);
    localStorage.setItem('campusBridgeTheme', next);
  }

  isDark() {
    return this.root.getAttribute('data-theme') === 'dark';
  }

  logout() {
    this.auth.logout().subscribe();
  }

  globalSearch(value: string) {
    const q = value.trim();
    if (!q) return;
    this.router.navigate(['/search'], { queryParams: { q } });
  }

  private syncRouteTheme(url: string) {
    this.authRoute = url.startsWith('/login') || url.startsWith('/register');
    if (this.authRoute) {
      this.root.removeAttribute('data-theme');
      return;
    }
    const storedTheme = localStorage.getItem('campusBridgeTheme');
    if (storedTheme) {
      this.root.setAttribute('data-theme', storedTheme);
    } else {
      this.root.removeAttribute('data-theme');
    }
  }

  private scheduleMotion() {
    window.setTimeout(() => this.motion.run(this.host.nativeElement), 80);
    window.setTimeout(() => this.motion.refresh(), 420);
    window.setTimeout(() => this.motion.refresh(), 1100);
  }
}
