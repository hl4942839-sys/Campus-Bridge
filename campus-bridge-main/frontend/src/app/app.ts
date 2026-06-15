import { Component, OnInit, inject } from '@angular/core';
import { NavigationEnd, RouteConfigLoadEnd, RouteConfigLoadStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './core/auth.service';
import { DialogService } from './core/dialog.service';
import { ToastService } from './core/toast.service';
import { LoadingComponent } from './shared/ui';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LoadingComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  readonly auth = inject(AuthService);
  readonly dialog = inject(DialogService);
  readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly root = document.documentElement;
  private authRoute = false;
  routeLoading = false;

  ngOnInit() {
    this.syncRouteTheme(window.location.pathname);
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe((event) => this.syncRouteTheme(event.urlAfterRedirects));
    this.router.events.subscribe((event) => {
      if (event instanceof RouteConfigLoadStart) this.routeLoading = true;
      if (event instanceof RouteConfigLoadEnd || event instanceof NavigationEnd) this.routeLoading = false;
    });
    this.auth.bootstrap().subscribe();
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
}
