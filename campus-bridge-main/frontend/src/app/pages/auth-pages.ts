import { AfterViewInit, ChangeDetectorRef, Component, Directive, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { gsap } from 'gsap';
import { finalize } from 'rxjs';
import { AuthService } from '../core/auth.service';

type AuthMode = 'login' | 'register';

interface AuthSlide {
  slogan: string;
  background: string;
}

const CAMPUS_IMAGE = '/static/assets/photos/auth/campus-bridge-welcome.jpg';
const LIBRARY_IMAGE = '/static/assets/photos/auth/campus-library-register.jpg';
const STUDENTS_IMAGE = '/static/assets/photos/login/login-campus-students.jpg';
const TREE_WALK_IMAGE = '/static/assets/photos/campus/campus-tree-walk.jpg';

const AUTH_SLIDES: AuthSlide[] = [
  {
    slogan: 'Welcome to Campus Bridge',
    background: CAMPUS_IMAGE,
  },
  {
    slogan: 'Discover Your Campus Circle',
    background: LIBRARY_IMAGE,
  },
  {
    slogan: 'Connect Every Campus Moment',
    background: STUDENTS_IMAGE,
  },
  {
    slogan: 'Shape Your Campus Story',
    background: TREE_WALK_IMAGE,
  },
];

const AUTH_VISUALS = {
  login: {
    panelTitle: '登录',
    eyebrow: 'Campus Bridge ID',
    submitText: '登录',
    savingText: '登录中...',
  },
  register: {
    panelTitle: '注册',
    eyebrow: 'Create Campus ID',
    submitText: '注册',
    savingText: '注册中...',
  },
};

@Directive()
abstract class AuthMotionBase implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('authRoot') protected readonly authRoot?: ElementRef<HTMLElement>;
  protected readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private ctx: ReturnType<typeof gsap.context> | null = null;
  private mm: ReturnType<typeof gsap.matchMedia> | null = null;
  private slideTimer = 0;
  private slideFlipping = false;
  private pointerMove?: (event: PointerEvent) => void;
  private pointerLeave?: () => void;
  readonly slides = AUTH_SLIDES;
  slideIndex = 0;
  nextSlideIndex = 1;
  abstract readonly mode: AuthMode;

  get currentSlide() {
    return this.slides[this.slideIndex];
  }

  get sloganWords() {
    return this.currentSlide.slogan.split(' ');
  }

  get nextSlide() {
    return this.slides[this.nextSlideIndex] || this.slides[0];
  }

  ngOnInit() {
    document.body.classList.add('auth-page', 'bridge-auth-page');
  }

  ngAfterViewInit() {
    const root = this.authRoot?.nativeElement;
    if (!root) return;

    this.mm = gsap.matchMedia();
    this.ctx = gsap.context(() => {
      this.mm?.add(
        {
          motion: '(prefers-reduced-motion: no-preference)',
          reduce: '(prefers-reduced-motion: reduce)',
        },
        (context) => {
          if (context.conditions?.['reduce']) {
            gsap.set('.bridge-auth-reveal, .bridge-auth-panel, .bridge-auth-nav, .bridge-auth-pagewipe span, .bridge-auth-gate', { clearProps: 'all' });
            this.startSlideShow();
            return;
          }

          const compactViewport = this.isCompactAuthViewport();
          const transition = sessionStorage.getItem('campusBridgeAuthTransition');
          const hasRouteTransition = Boolean(transition) && !compactViewport;
          const fromRegister = transition === 'register:login';
          const fromLogin = transition === 'login:register';
          sessionStorage.removeItem('campusBridgeAuthTransition');

          gsap.set('.bridge-auth-panel', { transformPerspective: 1500, transformOrigin: '50% 50%' });
          gsap.set('.bridge-auth-pagewipe span', { autoAlpha: 0 });
          gsap.set('.bridge-auth-bg-next', { autoAlpha: 0 });
          gsap.set('.bridge-auth-gate', { autoAlpha: hasRouteTransition ? 1 : 0 });
          gsap.set('.bridge-auth-gate span', { autoAlpha: hasRouteTransition ? 1 : 0, xPercent: 0, rotationY: 0 });
          gsap.set('.bridge-auth-gate b', { autoAlpha: hasRouteTransition ? 1 : 0, y: 0 });

          const entry = gsap.timeline({ defaults: { ease: 'power3.out' } });

          entry
            .from('.bridge-auth-bg', { scale: compactViewport ? 1.02 : 1.08, autoAlpha: 0, duration: compactViewport ? 0.42 : 1.05, ease: 'power2.out' }, 0)
            .from('.bridge-auth-nav', { autoAlpha: 0, y: compactViewport ? -6 : -18, duration: compactViewport ? 0.28 : 0.52 }, 0.08)
            .from('.bridge-auth-reveal span', { autoAlpha: 0, yPercent: compactViewport ? 14 : 112, rotationX: compactViewport ? 0 : 58, stagger: { each: compactViewport ? 0.008 : 0.025, from: 'start' }, duration: compactViewport ? 0.32 : 0.8 }, 0.12)
            .from(
              '.bridge-auth-panel',
              {
                autoAlpha: 0,
                x: compactViewport ? 0 : fromRegister ? -44 : fromLogin ? 44 : 58,
                y: compactViewport ? 10 : 22,
                scale: compactViewport ? 0.985 : 0.94,
                rotationY: compactViewport ? 0 : fromRegister ? -10 : 10,
                duration: compactViewport ? 0.36 : 0.84,
                ease: compactViewport ? 'power2.out' : 'back.out(1.04)',
              },
              0.2,
            )
            .from('.bridge-auth-mode-switch a', { autoAlpha: 0, y: 10, stagger: 0.045, duration: 0.34 }, 0.42)
            .from('.bridge-auth-field, .bridge-auth-row, .bridge-auth-submit, .bridge-auth-panel-note', { autoAlpha: 0, y: 16, stagger: 0.04, duration: 0.46 }, 0.48);

          if (hasRouteTransition) {
            const direction = this.mode === 'register' ? 1 : -1;
            entry
              .to('.bridge-auth-gate b', { autoAlpha: 0, y: -22, duration: 0.34, ease: 'power2.in' }, 0.34)
              .to(
                '.bridge-auth-gate span',
                {
                  xPercent: (index: number) => (direction > 0 ? -116 - index * 18 : 116 + index * 18),
                  rotationY: direction > 0 ? 68 : -68,
                  stagger: 0.06,
                  duration: 0.78,
                  ease: 'power4.inOut',
                },
                0.36,
              )
              .set('.bridge-auth-gate', { autoAlpha: 0 }, 1.18);
          }

          if (!compactViewport) this.bindPointerPhysics(root);
          this.startSlideShow();
        },
      );
    }, root);
  }

  ngOnDestroy() {
    document.body.classList.remove('auth-page', 'bridge-auth-page');
    this.pointerMove && this.authRoot?.nativeElement.removeEventListener('pointermove', this.pointerMove);
    this.pointerLeave && this.authRoot?.nativeElement.removeEventListener('pointerleave', this.pointerLeave);
    window.clearInterval(this.slideTimer);
    this.ctx?.revert();
    this.mm?.revert();
  }

  protected focusAuthField(event: FocusEvent) {
    const field = (event.currentTarget as HTMLElement).closest('.bridge-auth-field');
    field?.classList.add('is-focused');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.to(field, { y: -2, duration: 0.24, ease: 'power2.out', overwrite: 'auto' });
  }

  protected blurAuthField(event: FocusEvent) {
    const field = (event.currentTarget as HTMLElement).closest('.bridge-auth-field');
    field?.classList.remove('is-focused');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.to(field, { y: 0, duration: 0.28, ease: 'power2.out', overwrite: 'auto' });
  }

  protected goToMode(event: Event, mode: AuthMode) {
    event.preventDefault();
    if (mode === this.mode) return;

    const url = mode === 'register' ? '/register' : '/login';
    const direction = mode === 'register' ? 1 : -1;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || this.isCompactAuthViewport()) {
      void this.router.navigateByUrl(url);
      return;
    }
    sessionStorage.setItem('campusBridgeAuthTransition', `${this.mode}:${mode}`);

    gsap.killTweensOf(['.bridge-auth-panel', '.bridge-auth-reveal span', '.bridge-auth-bg img', '.bridge-auth-pagewipe span', '.bridge-auth-gate span', '.bridge-auth-gate b']);
    gsap
      .timeline({ onComplete: () => void this.router.navigateByUrl(url), defaults: { ease: 'power4.inOut' } })
      .set('.bridge-auth-gate', { autoAlpha: 1 })
      .set('.bridge-auth-gate span', {
        autoAlpha: 1,
        xPercent: direction > 0 ? 118 : -118,
        rotationY: direction > 0 ? -78 : 78,
        transformOrigin: direction > 0 ? 'left center' : 'right center',
      })
      .set('.bridge-auth-gate b', { textContent: mode === 'register' ? 'REGISTER' : 'LOGIN', autoAlpha: 0, y: 28, scale: 0.96 })
      .to('.bridge-auth-bg img', { scale: 1.1, autoAlpha: 0.58, duration: 0.58 }, 0)
      .to('.bridge-auth-panel', { autoAlpha: 0, x: direction * -60, y: 16, scale: 0.94, rotationY: direction * 64, duration: 0.58 }, 0)
      .to('.bridge-auth-reveal span', { autoAlpha: 0, yPercent: -112, rotationX: -64, stagger: { each: 0.012, from: 'end' }, duration: 0.42 }, 0.08)
      .to('.bridge-auth-gate span', { xPercent: 0, rotationY: 0, stagger: 0.07, duration: 0.74 }, 0.12)
      .to('.bridge-auth-gate b', { autoAlpha: 1, y: 0, scale: 1, duration: 0.38, ease: 'power3.out' }, 0.5);
  }

  private bindPointerPhysics(root: HTMLElement) {
    const mx = gsap.quickTo(root, '--auth-mx', { duration: 0.55, ease: 'power3.out' });
    const my = gsap.quickTo(root, '--auth-my', { duration: 0.55, ease: 'power3.out' });
    const panelX = gsap.quickTo('.bridge-auth-panel', 'x', { duration: 0.75, ease: 'power3.out' });
    const panelY = gsap.quickTo('.bridge-auth-panel', 'y', { duration: 0.75, ease: 'power3.out' });
    const imageX = gsap.quickTo('.bridge-auth-bg img', 'x', { duration: 0.9, ease: 'power3.out' });
    const imageY = gsap.quickTo('.bridge-auth-bg img', 'y', { duration: 0.9, ease: 'power3.out' });

    this.pointerMove = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      const x = (event.clientX - rect.left) / Math.max(1, rect.width);
      const y = (event.clientY - rect.top) / Math.max(1, rect.height);
      const dx = x - 0.5;
      const dy = y - 0.5;
      mx(x * 100);
      my(y * 100);
      panelX(dx * -10);
      panelY(dy * -7);
      imageX(dx * 18);
      imageY(dy * 14);
    };

    this.pointerLeave = () => {
      mx(50);
      my(50);
      panelX(0);
      panelY(0);
      imageX(0);
      imageY(0);
    };

    root.addEventListener('pointermove', this.pointerMove, { passive: true });
    root.addEventListener('pointerleave', this.pointerLeave, { passive: true });
  }

  private startSlideShow() {
    if (this.slideTimer || this.slides.length < 2) return;
    this.slideTimer = window.setInterval(() => this.flipSlide(), 5000);
  }

  private flipSlide() {
    if (this.slideFlipping) return;
    this.slideFlipping = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || this.isCompactAuthViewport()) {
      this.slideIndex = (this.slideIndex + 1) % this.slides.length;
      this.nextSlideIndex = (this.slideIndex + 1) % this.slides.length;
      this.cdr.detectChanges();
      this.slideFlipping = false;
      return;
    }

    this.nextSlideIndex = (this.slideIndex + 1) % this.slides.length;
    this.cdr.detectChanges();
    gsap.killTweensOf(['.bridge-auth-bg img', '.bridge-auth-reveal span', '.bridge-auth-pagewipe span']);
    gsap
      .timeline({
        defaults: { ease: 'power4.inOut' },
        onComplete: () => {
          gsap.set('.bridge-auth-reveal span', { yPercent: 0, rotationX: 0, autoAlpha: 1 });
          gsap.set('.bridge-auth-pagewipe span', { autoAlpha: 0, clearProps: 'transform' });
          gsap.set('.bridge-auth-bg-current', { clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', rotationY: 0, scale: 1.02, autoAlpha: 1 });
          gsap.set('.bridge-auth-bg-next', { autoAlpha: 0, clipPath: 'polygon(0 0, 0 0, 0 100%, 0 100%)', clearProps: 'transform' });
          this.slideFlipping = false;
        },
      })
      .set('.bridge-auth-bg-next', {
        autoAlpha: 1,
        clipPath: 'polygon(0 0, 2% 0, 0 100%, 0 100%)',
        rotationY: -18,
        scale: 1.1,
        transformOrigin: 'left center',
      })
      .set('.bridge-auth-pagewipe span', {
        autoAlpha: 1,
        xPercent: 118,
        rotationY: -86,
        scaleX: 0.92,
        transformOrigin: 'left center',
      })
      .to('.bridge-auth-bg-current', {
        clipPath: 'polygon(0 0, 68% 0, 88% 100%, 0 100%)',
        rotationY: -16,
        scale: 1.09,
        autoAlpha: 0.58,
        transformOrigin: 'left center',
        duration: 0.62,
      })
      .to(
        '.bridge-auth-bg-next',
        {
          clipPath: 'polygon(0 0, 76% 0, 96% 100%, 0 100%)',
          rotationY: 0,
          scale: 1.045,
          duration: 0.62,
        },
        '<',
      )
      .to('.bridge-auth-reveal span', { yPercent: -118, rotationX: -72, autoAlpha: 0, stagger: { each: 0.018, from: 'end' }, duration: 0.42 }, '<0.04')
      .to('.bridge-auth-pagewipe span', { xPercent: 0, rotationY: 0, scaleX: 1, stagger: 0.075, duration: 0.64, ease: 'power4.out' }, '<0.02')
      .call(() => {
        this.slideIndex = this.nextSlideIndex;
        this.nextSlideIndex = (this.slideIndex + 1) % this.slides.length;
        this.cdr.detectChanges();
        gsap.set('.bridge-auth-bg-current', { autoAlpha: 1, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', rotationY: 0, scale: 1.04 });
        gsap.set('.bridge-auth-bg-next', { autoAlpha: 0 });
      })
      .set('.bridge-auth-reveal span', { yPercent: 108, rotationX: 64, autoAlpha: 0 })
      .to('.bridge-auth-bg-current', { scale: 1.02, duration: 0.74, ease: 'power3.out' })
      .to('.bridge-auth-pagewipe span', { xPercent: -118, rotationY: 82, scaleX: 0.92, stagger: 0.055, duration: 0.52, ease: 'power4.in' }, '<0.03')
      .to('.bridge-auth-reveal span', { yPercent: 0, rotationX: 0, autoAlpha: 1, stagger: 0.024, duration: 0.62, ease: 'power3.out' }, '<0.16');
  }

  private isCompactAuthViewport() {
    return window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
  }
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <main #authRoot class="bridge-auth" data-mode="login">
      <div class="bridge-auth-bg" aria-hidden="true">
        <img class="bridge-auth-bg-current" [src]="currentSlide.background" alt="">
        <img class="bridge-auth-bg-next" [src]="nextSlide.background" alt="">
      </div>
      <div class="bridge-auth-shade" aria-hidden="true"></div>
      <div class="bridge-auth-pagewipe" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="bridge-auth-gate" aria-hidden="true"><span></span><span></span><span></span><b>LOGIN</b></div>

      <nav class="bridge-auth-nav" aria-label="认证导航">
        <a href="/forum" aria-label="Campus Bridge">
          <span class="bridge-auth-mark"><i class="bi bi-mortarboard" aria-hidden="true"></i></span>
          <span>Campus Bridge</span>
        </a>
      </nav>

      <section class="bridge-auth-stage" aria-label="welcome to campus bridge">
        <h1 class="bridge-auth-slogan bridge-auth-reveal" [attr.aria-label]="currentSlide.slogan">
          @for (word of sloganWords; track word; let last = $last) {
            <span>{{ word }}</span>@if (!last) { <span class="bridge-auth-space">&nbsp;</span> }
          }
        </h1>
      </section>

      <section class="bridge-auth-panel bridge-auth-panel-login" aria-label="登录账号">
        <div class="bridge-auth-panel-veil" aria-hidden="true"></div>
        <header class="bridge-auth-panel-head">
          <div class="bridge-auth-panel-title">
            <span>{{ visual.eyebrow }}</span>
            <h2>{{ visual.panelTitle }}</h2>
          </div>
          <button class="bridge-auth-create-link" type="button" (click)="openRegisterModal()">创建新账号</button>
        </header>

        <form class="bridge-auth-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <label class="bridge-auth-field" for="loginUsername">
            <span class="bridge-auth-field-icon"><i class="bi bi-person" aria-hidden="true"></i></span>
            <span class="bridge-auth-label">用户名</span>
            <input id="loginUsername" autocomplete="username" formControlName="username" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
          </label>
          @if (submitted && form.controls.username.invalid) { <div class="form-error bridge-auth-error">请输入用户名。</div> }

          <label class="bridge-auth-field" for="loginPassword">
            <span class="bridge-auth-field-icon"><i class="bi bi-lock" aria-hidden="true"></i></span>
            <span class="bridge-auth-label">密码</span>
            <input id="loginPassword" autocomplete="current-password" type="password" formControlName="password" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
          </label>
          @if (submitted && form.controls.password.invalid) { <div class="form-error bridge-auth-error">请输入密码。</div> }

          <div class="bridge-auth-row">
            <label class="bridge-auth-check" for="remember">
              <input id="remember" type="checkbox" formControlName="remember">
              <span>保持登录</span>
            </label>
            <button class="bridge-auth-text-button" type="button" (click)="openResetModal()">忘记密码</button>
          </div>

          <button class="bridge-auth-submit" type="submit" [disabled]="saving">
            <span>{{ saving ? visual.savingText : visual.submitText }}</span>
            <i class="bi bi-arrow-up-right" aria-hidden="true"></i>
          </button>
        </form>
      </section>

      @if (registerModalOpen) {
        <div class="bridge-auth-modal" role="presentation" (click)="closeRegisterModal()">
          <section class="bridge-auth-dialog" role="dialog" aria-modal="true" aria-labelledby="registerDialogTitle" (click)="$event.stopPropagation()">
            <header class="bridge-auth-dialog-head">
              <div><span>Create Campus ID</span><h2 id="registerDialogTitle">创建新账号</h2></div>
              <button class="icon-button" type="button" aria-label="关闭注册弹窗" (click)="closeRegisterModal()"><i class="bi bi-x-lg"></i></button>
            </header>
            <form class="bridge-auth-form bridge-auth-dialog-form" [formGroup]="registerForm" (ngSubmit)="submitRegister()" novalidate>
              <label class="bridge-auth-field" for="modalRegisterUsername">
                <span class="bridge-auth-field-icon"><i class="bi bi-person-badge" aria-hidden="true"></i></span>
                <span class="bridge-auth-label">用户名</span>
                <input id="modalRegisterUsername" autocomplete="username" formControlName="username" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
              </label>
              @if (registerSubmitted && registerForm.controls.username.invalid) { <div class="form-error bridge-auth-error">用户名长度需为 3-40 个字符，只能包含字母、数字和下划线。</div> }

              <label class="bridge-auth-field" for="modalRegisterEmail">
                <span class="bridge-auth-field-icon"><i class="bi bi-envelope" aria-hidden="true"></i></span>
                <span class="bridge-auth-label">邮箱</span>
                <input id="modalRegisterEmail" autocomplete="email" type="email" formControlName="email" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
              </label>
              @if (registerSubmitted && registerForm.controls.email.invalid) { <div class="form-error bridge-auth-error">请输入有效邮箱。</div> }

              <div class="bridge-auth-code-row">
                <label class="bridge-auth-field" for="modalRegisterCode">
                  <span class="bridge-auth-field-icon"><i class="bi bi-shield-check" aria-hidden="true"></i></span>
                  <span class="bridge-auth-label">邮箱验证码</span>
                  <input id="modalRegisterCode" inputmode="numeric" autocomplete="one-time-code" formControlName="code" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
                </label>
                <button class="bridge-auth-code-button" type="button" [disabled]="registerCodeSending" (click)="sendRegisterCode()">{{ registerCodeSending ? '发送中' : '发送验证码' }}</button>
              </div>
              @if (registerSubmitted && registerForm.controls.code.invalid) { <div class="form-error bridge-auth-error">请输入 6 位验证码。</div> }

              <div class="bridge-auth-register-grid">
                <label class="bridge-auth-field" for="modalRegisterPassword">
                  <span class="bridge-auth-field-icon"><i class="bi bi-lock" aria-hidden="true"></i></span>
                  <span class="bridge-auth-label">密码</span>
                  <input id="modalRegisterPassword" autocomplete="new-password" type="password" formControlName="password" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
                </label>
                <label class="bridge-auth-field" for="modalRegisterConfirmPassword">
                  <span class="bridge-auth-field-icon"><i class="bi bi-shield-lock" aria-hidden="true"></i></span>
                  <span class="bridge-auth-label">确认密码</span>
                  <input id="modalRegisterConfirmPassword" autocomplete="new-password" type="password" formControlName="confirmPassword" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
                </label>
              </div>
              @if (registerSubmitted && registerForm.controls.password.invalid) { <div class="form-error bridge-auth-error">密码至少 6 位。</div> }
              @if (registerSubmitted && registerForm.value.password !== registerForm.value.confirmPassword) { <div class="form-error bridge-auth-error">两次输入的密码不一致。</div> }

              <div class="bridge-auth-panel-note"><i class="bi bi-stars"></i><span>昵称由系统自动分配，登录后可在个人设置中修改。</span></div>
              <button class="bridge-auth-submit" type="submit" [disabled]="registerSaving"><span>{{ registerSaving ? '创建中...' : '创建账号' }}</span><i class="bi bi-arrow-up-right" aria-hidden="true"></i></button>
            </form>
          </section>
        </div>
      }

      @if (resetModalOpen) {
        <div class="bridge-auth-modal" role="presentation" (click)="closeResetModal()">
          <section class="bridge-auth-dialog" role="dialog" aria-modal="true" aria-labelledby="resetDialogTitle" (click)="$event.stopPropagation()">
            <header class="bridge-auth-dialog-head">
              <div><span>Reset Password</span><h2 id="resetDialogTitle">找回密码</h2></div>
              <button class="icon-button" type="button" aria-label="关闭找回密码弹窗" (click)="closeResetModal()"><i class="bi bi-x-lg"></i></button>
            </header>
            <form class="bridge-auth-form bridge-auth-dialog-form" [formGroup]="resetForm" (ngSubmit)="submitResetPassword()" novalidate>
              <label class="bridge-auth-field" for="resetEmail">
                <span class="bridge-auth-field-icon"><i class="bi bi-envelope" aria-hidden="true"></i></span>
                <span class="bridge-auth-label">注册邮箱</span>
                <input id="resetEmail" autocomplete="email" type="email" formControlName="email" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
              </label>
              @if (resetSubmitted && resetForm.controls.email.invalid) { <div class="form-error bridge-auth-error">请输入注册时使用的邮箱。</div> }

              <div class="bridge-auth-code-row">
                <label class="bridge-auth-field" for="resetCode">
                  <span class="bridge-auth-field-icon"><i class="bi bi-shield-check" aria-hidden="true"></i></span>
                  <span class="bridge-auth-label">邮箱验证码</span>
                  <input id="resetCode" inputmode="numeric" autocomplete="one-time-code" formControlName="code" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
                </label>
                <button class="bridge-auth-code-button" type="button" [disabled]="resetCodeSending" (click)="sendResetCode()">{{ resetCodeSending ? '发送中' : '发送验证码' }}</button>
              </div>
              @if (resetSubmitted && resetForm.controls.code.invalid) { <div class="form-error bridge-auth-error">请输入 6 位验证码。</div> }

              <div class="bridge-auth-register-grid">
                <label class="bridge-auth-field" for="resetNewPassword">
                  <span class="bridge-auth-field-icon"><i class="bi bi-lock" aria-hidden="true"></i></span>
                  <span class="bridge-auth-label">新密码</span>
                  <input id="resetNewPassword" autocomplete="new-password" type="password" formControlName="newPassword" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
                </label>
                <label class="bridge-auth-field" for="resetConfirmPassword">
                  <span class="bridge-auth-field-icon"><i class="bi bi-shield-lock" aria-hidden="true"></i></span>
                  <span class="bridge-auth-label">确认新密码</span>
                  <input id="resetConfirmPassword" autocomplete="new-password" type="password" formControlName="confirmPassword" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
                </label>
              </div>
              @if (resetSubmitted && resetForm.controls.newPassword.invalid) { <div class="form-error bridge-auth-error">密码至少 6 位。</div> }
              @if (resetSubmitted && resetForm.value.newPassword !== resetForm.value.confirmPassword) { <div class="form-error bridge-auth-error">两次输入的密码不一致。</div> }

              <button class="bridge-auth-submit" type="submit" [disabled]="resetSaving"><span>{{ resetSaving ? '重设中...' : '重设密码' }}</span><i class="bi bi-arrow-up-right" aria-hidden="true"></i></button>
            </form>
          </section>
        </div>
      }
    </main>
  `,
})
export class LoginPage extends AuthMotionBase implements OnInit, AfterViewInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  readonly mode: AuthMode = 'login';
  readonly visual = AUTH_VISUALS.login;
  submitted = false;
  saving = false;
  registerModalOpen = false;
  registerSubmitted = false;
  registerSaving = false;
  registerCodeSending = false;
  resetModalOpen = false;
  resetSubmitted = false;
  resetSaving = false;
  resetCodeSending = false;
  readonly form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
    remember: [false],
  });
  readonly registerForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(40), Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(128)]],
    confirmPassword: ['', Validators.required],
  });
  readonly resetForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    newPassword: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(128)]],
    confirmPassword: ['', Validators.required],
  });

  openRegisterModal() {
    this.registerModalOpen = true;
  }

  closeRegisterModal() {
    if (this.registerSaving || this.registerCodeSending) return;
    this.registerModalOpen = false;
    this.registerSubmitted = false;
  }

  openResetModal() {
    this.resetModalOpen = true;
  }

  closeResetModal() {
    if (this.resetSaving || this.resetCodeSending) return;
    this.resetModalOpen = false;
    this.resetSubmitted = false;
  }

  sendRegisterCode() {
    this.registerForm.controls.email.markAsTouched();
    if (this.registerForm.controls.email.invalid || this.registerCodeSending) return;
    this.registerCodeSending = true;
    this.auth
      .sendRegisterCode({ email: this.registerForm.controls.email.value })
      .pipe(finalize(() => (this.registerCodeSending = false)))
      .subscribe();
  }

  submitRegister() {
    this.registerSubmitted = true;
    if (this.registerForm.invalid || this.registerForm.value.password !== this.registerForm.value.confirmPassword || this.registerSaving) return;
    this.registerSaving = true;
    this.auth
      .register(this.registerForm.getRawValue())
      .pipe(finalize(() => (this.registerSaving = false)))
      .subscribe(() => {
        this.registerModalOpen = false;
        this.registerSubmitted = false;
        this.registerForm.reset();
      });
  }

  sendResetCode() {
    this.resetForm.controls.email.markAsTouched();
    if (this.resetForm.controls.email.invalid || this.resetCodeSending) return;
    this.resetCodeSending = true;
    this.auth
      .sendPasswordResetCode({ email: this.resetForm.controls.email.value })
      .pipe(finalize(() => (this.resetCodeSending = false)))
      .subscribe();
  }

  submitResetPassword() {
    this.resetSubmitted = true;
    if (this.resetForm.invalid || this.resetForm.value.newPassword !== this.resetForm.value.confirmPassword || this.resetSaving) return;
    this.resetSaving = true;
    this.auth
      .resetPassword(this.resetForm.getRawValue())
      .pipe(finalize(() => (this.resetSaving = false)))
      .subscribe(() => {
        this.resetModalOpen = false;
        this.resetSubmitted = false;
        this.resetForm.reset();
      });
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
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <main #authRoot class="bridge-auth" data-mode="register">
      <div class="bridge-auth-bg" aria-hidden="true">
        <img class="bridge-auth-bg-current" [src]="currentSlide.background" alt="">
        <img class="bridge-auth-bg-next" [src]="nextSlide.background" alt="">
      </div>
      <div class="bridge-auth-shade" aria-hidden="true"></div>
      <div class="bridge-auth-pagewipe" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="bridge-auth-gate" aria-hidden="true"><span></span><span></span><span></span><b>REGISTER</b></div>

      <nav class="bridge-auth-nav" aria-label="认证导航">
        <a href="/forum" aria-label="Campus Bridge">
          <span class="bridge-auth-mark"><i class="bi bi-mortarboard" aria-hidden="true"></i></span>
          <span>Campus Bridge</span>
        </a>
      </nav>

      <section class="bridge-auth-stage" aria-label="welcome to campus bridge">
        <h1 class="bridge-auth-slogan bridge-auth-reveal" [attr.aria-label]="currentSlide.slogan">
          @for (word of sloganWords; track word; let last = $last) {
            <span>{{ word }}</span>@if (!last) { <span class="bridge-auth-space">&nbsp;</span> }
          }
        </h1>
      </section>

      <section class="bridge-auth-panel bridge-auth-panel-register" aria-label="注册 Campus Bridge">
        <div class="bridge-auth-panel-veil" aria-hidden="true"></div>
        <header class="bridge-auth-panel-head">
          <div class="bridge-auth-panel-title">
            <span>{{ visual.eyebrow }}</span>
            <h2>{{ visual.panelTitle }}</h2>
          </div>
          <div class="bridge-auth-mode-switch" role="tablist" aria-label="登录和注册切换">
            <a href="/login" (click)="goToMode($event, 'login')">登录</a>
            <a class="is-active" href="/register" aria-current="page" (click)="$event.preventDefault()">注册</a>
          </div>
        </header>

        <form class="bridge-auth-form bridge-auth-register-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="bridge-auth-register-grid">
            <label class="bridge-auth-field" for="registerUsername">
              <span class="bridge-auth-field-icon"><i class="bi bi-person-badge" aria-hidden="true"></i></span>
              <span class="bridge-auth-label">用户名</span>
              <input id="registerUsername" autocomplete="username" formControlName="username" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
            </label>

            <label class="bridge-auth-field" for="nickname">
              <span class="bridge-auth-field-icon"><i class="bi bi-envelope" aria-hidden="true"></i></span>
              <span class="bridge-auth-label">邮箱</span>
              <input id="nickname" autocomplete="email" type="email" formControlName="email" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
            </label>
          </div>
          @if (submitted && form.controls.username.invalid) { <div class="form-error bridge-auth-error">用户名长度需为 3-40 个字符。</div> }
          @if (submitted && form.controls.email.invalid) { <div class="form-error bridge-auth-error">请输入有效邮箱。</div> }

          <div class="bridge-auth-code-row">
            <label class="bridge-auth-field" for="registerCode">
              <span class="bridge-auth-field-icon"><i class="bi bi-shield-check" aria-hidden="true"></i></span>
              <span class="bridge-auth-label">邮箱验证码</span>
              <input id="registerCode" inputmode="numeric" autocomplete="one-time-code" formControlName="code" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
            </label>
            <button class="bridge-auth-code-button" type="button" [disabled]="codeSending" (click)="sendCode()">{{ codeSending ? '发送中' : '发送验证码' }}</button>
          </div>
          @if (submitted && form.controls.code.invalid) { <div class="form-error bridge-auth-error">请输入 6 位验证码。</div> }

          <div class="bridge-auth-register-grid">
            <label class="bridge-auth-field" for="registerPassword">
              <span class="bridge-auth-field-icon"><i class="bi bi-lock" aria-hidden="true"></i></span>
              <span class="bridge-auth-label">密码</span>
              <input id="registerPassword" autocomplete="new-password" type="password" formControlName="password" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
            </label>

            <label class="bridge-auth-field" for="confirmPassword">
              <span class="bridge-auth-field-icon"><i class="bi bi-shield-lock" aria-hidden="true"></i></span>
              <span class="bridge-auth-label">确认密码</span>
              <input id="confirmPassword" autocomplete="new-password" type="password" formControlName="confirmPassword" placeholder=" " (focus)="focusAuthField($event)" (blur)="blurAuthField($event)">
            </label>
          </div>
          @if (submitted && form.controls.password.invalid) { <div class="form-error bridge-auth-error">密码至少 6 位。</div> }
          @if (submitted && form.value.password !== form.value.confirmPassword) { <div class="form-error bridge-auth-error">两次输入的密码不一致。</div> }
          <div class="bridge-auth-panel-note"><i class="bi bi-stars"></i><span>昵称由系统自动分配，登录后可在个人设置中修改。</span></div>

          <button class="bridge-auth-submit" type="submit" [disabled]="saving">
            <span>{{ saving ? visual.savingText : visual.submitText }}</span>
            <i class="bi bi-arrow-up-right" aria-hidden="true"></i>
          </button>
        </form>
      </section>
    </main>
  `,
})
export class RegisterPage extends AuthMotionBase implements OnInit, AfterViewInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  readonly mode: AuthMode = 'register';
  readonly visual = AUTH_VISUALS.register;
  submitted = false;
  saving = false;
  codeSending = false;
  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(40), Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(128)]],
    confirmPassword: ['', Validators.required],
  });

  sendCode() {
    this.form.controls.email.markAsTouched();
    if (this.form.controls.email.invalid || this.codeSending) return;
    this.codeSending = true;
    this.auth
      .sendRegisterCode({ email: this.form.controls.email.value })
      .pipe(finalize(() => (this.codeSending = false)))
      .subscribe();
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
}
