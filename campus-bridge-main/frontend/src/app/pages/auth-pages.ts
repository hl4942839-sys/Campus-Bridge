import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../core/auth.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-layout">
      <div class="auth-poster" data-auth-carousel role="img" aria-label="校园学生在路上交流">
        <div class="auth-poster-slides" aria-hidden="true">
          <span class="auth-poster-slide slide-campus" [class.active]="isSlide(0)"></span>
          <span class="auth-poster-slide slide-library" [class.active]="isSlide(1)"></span>
          <span class="auth-poster-slide slide-course" [class.active]="isSlide(2)"></span>
          <span class="auth-poster-slide slide-profile" [class.active]="isSlide(3)"></span>
        </div>
        <div class="auth-brand-copy">
          <div class="brand-mark brand-mark-large">
            <span class="brand-icon"><i class="bi bi-mortarboard" aria-hidden="true"></i></span>
            <span>Campus Bridge</span>
          </div>
          <h1>把校园里的问题、课程和朋友接起来</h1>
          <p>从求助帖到课程评价，从好友申请到后台治理，登录后直接进入真实可用的校园社区。</p>
        </div>
      </div>
      <div class="auth-panel">
        <div class="auth-card">
          <div class="section-heading compact">
            <span>欢迎回来</span>
            <h2>登录账号</h2>
          </div>
          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="mb-3">
              <label class="form-label" for="username">用户名</label>
              <div class="input-shell"><i class="bi bi-person" aria-hidden="true"></i><input id="username" class="form-control" formControlName="username"></div>
              @if (submitted && form.controls.username.invalid) { <div class="form-error">请输入用户名。</div> }
            </div>
            <div class="mb-3">
              <label class="form-label" for="password">密码</label>
              <div class="input-shell"><i class="bi bi-lock" aria-hidden="true"></i><input id="password" class="form-control" type="password" formControlName="password"></div>
              @if (submitted && form.controls.password.invalid) { <div class="form-error">请输入密码。</div> }
            </div>
            <div class="d-flex align-items-center justify-content-between mb-4">
              <div class="form-check">
                <input id="remember" class="form-check-input" type="checkbox" formControlName="remember">
                <label class="form-check-label" for="remember">保持登录</label>
              </div>
              <a class="text-link" routerLink="/register">没有账号？立即注册</a>
            </div>
            <button class="btn btn-primary w-100" type="submit" [disabled]="saving">{{ saving ? '登录中...' : '登录' }}</button>
          </form>
        </div>
      </div>
    </section>
  `,
})
export class LoginPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  submitted = false;
  saving = false;
  activeSlide = 0;
  private carouselTimer: ReturnType<typeof setInterval> | null = null;
  readonly form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
    remember: [false],
  });

  ngOnInit() {
    document.body.classList.add('auth-page');
    this.startCarousel();
  }

  ngOnDestroy() {
    document.body.classList.remove('auth-page');
    this.stopCarousel();
  }

  submit() {
    this.submitted = true;
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    this.auth
      .login(this.form.getRawValue())
      .pipe(finalize(() => (this.saving = false)))
      .subscribe(() => this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('returnUrl') || '/forum'));
  }

  isSlide(index: number) {
    return this.activeSlide === index;
  }

  private startCarousel() {
    this.stopCarousel();
    this.carouselTimer = setInterval(() => (this.activeSlide = (this.activeSlide + 1) % 4), 5000);
  }

  private stopCarousel() {
    if (this.carouselTimer) clearInterval(this.carouselTimer);
    this.carouselTimer = null;
  }
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-layout">
      <div class="auth-poster auth-poster-alt" data-auth-carousel role="img" aria-label="校园图书馆学习场景">
        <div class="auth-poster-slides" aria-hidden="true">
          <span class="auth-poster-slide slide-library" [class.active]="isSlide(0)"></span>
          <span class="auth-poster-slide slide-campus" [class.active]="isSlide(1)"></span>
          <span class="auth-poster-slide slide-course" [class.active]="isSlide(2)"></span>
          <span class="auth-poster-slide slide-profile" [class.active]="isSlide(3)"></span>
        </div>
        <div class="auth-brand-copy">
          <div class="brand-mark brand-mark-large"><span class="brand-icon"><i class="bi bi-mortarboard"></i></span><span>Campus Bridge</span></div>
          <h1>用一个校园身份开始交流</h1>
          <p>昵称和经验等级会出现在发帖、课程评价和聊天里，头像可在个人设置中上传。</p>
        </div>
      </div>
      <div class="auth-panel">
        <div class="auth-card">
          <div class="section-heading compact"><span>创建账号</span><h2>注册 Campus Bridge</h2></div>
          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="mb-3"><label class="form-label" for="username">用户名</label><div class="input-shell"><i class="bi bi-person-badge"></i><input id="username" class="form-control" formControlName="username"></div>@if (submitted && form.controls.username.invalid) { <div class="form-error">用户名长度需为 3-40 个字符。</div> }</div>
            <div class="mb-3"><label class="form-label" for="nickname">昵称</label><div class="input-shell"><i class="bi bi-chat-heart"></i><input id="nickname" class="form-control" formControlName="nickname"></div>@if (submitted && form.controls.nickname.invalid) { <div class="form-error">昵称长度需为 2-40 个字符。</div> }</div>
            <div class="mb-3"><label class="form-label" for="password">密码</label><div class="input-shell"><i class="bi bi-lock"></i><input id="password" class="form-control" type="password" formControlName="password"></div>@if (submitted && form.controls.password.invalid) { <div class="form-error">密码至少 6 位。</div> }</div>
            <div class="mb-3"><label class="form-label" for="confirmPassword">确认密码</label><div class="input-shell"><i class="bi bi-shield-lock"></i><input id="confirmPassword" class="form-control" type="password" formControlName="confirmPassword"></div>@if (submitted && form.value.password !== form.value.confirmPassword) { <div class="form-error">两次输入的密码不一致。</div> }</div>
            <div class="form-help mb-3">系统会先生成默认头像，你可以登录后到个人设置里更换。</div>
            <button class="btn btn-primary w-100" type="submit" [disabled]="saving">{{ saving ? '注册中...' : '注册' }}</button>
            <a class="btn btn-outline-secondary w-100 mt-2" routerLink="/login">返回登录</a>
          </form>
        </div>
      </div>
    </section>
  `,
})
export class RegisterPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  submitted = false;
  saving = false;
  activeSlide = 0;
  private carouselTimer: ReturnType<typeof setInterval> | null = null;
  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(40), Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    nickname: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
    password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(128)]],
    confirmPassword: ['', Validators.required],
  });

  ngOnInit() {
    document.body.classList.add('auth-page');
    this.startCarousel();
  }

  ngOnDestroy() {
    document.body.classList.remove('auth-page');
    this.stopCarousel();
  }

  submit() {
    this.submitted = true;
    if (this.form.invalid || this.form.value.password !== this.form.value.confirmPassword || this.saving) return;
    this.saving = true;
    this.auth
      .register(this.form.getRawValue())
      .pipe(finalize(() => (this.saving = false)))
      .subscribe(() => this.router.navigateByUrl('/login'));
  }

  isSlide(index: number) {
    return this.activeSlide === index;
  }

  private startCarousel() {
    this.stopCarousel();
    this.carouselTimer = setInterval(() => (this.activeSlide = (this.activeSlide + 1) % 4), 5000);
  }

  private stopCarousel() {
    if (this.carouselTimer) clearInterval(this.carouselTimer);
    this.carouselTimer = null;
  }
}
