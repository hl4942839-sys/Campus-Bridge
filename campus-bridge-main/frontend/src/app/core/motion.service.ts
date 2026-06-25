import { Injectable } from '@angular/core';

type GsapApi = typeof import('gsap').gsap;
type ScrollTriggerApi = typeof import('gsap/ScrollTrigger').ScrollTrigger;
type MotionContext = { revert: () => void };
type MotionTrigger = { kill: () => void; vars?: { id?: string } };

@Injectable({ providedIn: 'root' })
export class MotionService {
  private gsap: GsapApi | null = null;
  private ScrollTrigger: ScrollTriggerApi | null = null;
  private loader: Promise<void> | null = null;
  private ctx: MotionContext | null = null;
  private root: HTMLElement | null = null;
  private hoverCleanups: Array<() => void> = [];
  private batchTriggers: MotionTrigger[] = [];

  run(root: HTMLElement) {
    this.destroy();
    this.root = root;
    if (this.prefersReducedMotion()) {
      root.querySelectorAll<HTMLElement>('[data-motion-ready]').forEach((el) => el.removeAttribute('data-motion-ready'));
      return;
    }

    void this.ensureGsap().then(() => {
      if (!this.gsap || !this.ScrollTrigger || this.root !== root) return;
      this.ctx = this.gsap.context(() => {
        this.gsap?.defaults({ ease: 'power3.out', duration: 0.72 });
        this.animateRouteIntro(root);
        this.revealNewContent(root);
        this.bindHoverPhysics(root);
        this.bindImageScroll(root);
      }, root) as MotionContext;
    });
  }

  refresh() {
    if (!this.root || !this.gsap || !this.ScrollTrigger || this.prefersReducedMotion()) return;
    this.revealNewContent(this.root);
    this.bindHoverPhysics(this.root);
    this.bindImageScroll(this.root);
    this.ScrollTrigger.refresh();
  }

  destroy() {
    this.hoverCleanups.forEach((cleanup) => cleanup());
    this.hoverCleanups = [];
    this.batchTriggers.forEach((trigger) => trigger.kill());
    this.batchTriggers = [];
    this.ctx?.revert();
    this.ctx = null;
    this.ScrollTrigger?.getAll().forEach((trigger: MotionTrigger) => {
      if (trigger.vars?.id?.startsWith('campus-bridge-')) trigger.kill();
    });
  }

  private async ensureGsap() {
    if (this.gsap && this.ScrollTrigger) return;
    this.loader ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([gsapModule, scrollModule]) => {
      this.gsap = gsapModule.gsap;
      this.ScrollTrigger = scrollModule.ScrollTrigger;
      this.gsap.registerPlugin(this.ScrollTrigger);
    });
    await this.loader;
  }

  private animateRouteIntro(root: HTMLElement) {
    if (!this.gsap) return;
    const shell = root.querySelector<HTMLElement>('.page-shell, .chat-shell, .admin-shell, .bridge-auth-stage');
    if (!shell) return;
    this.gsap.fromTo(
      shell,
      { autoAlpha: 0, y: 22, scale: 0.992 },
      { autoAlpha: 1, y: 0, scale: 1, duration: 0.58, clearProps: 'transform,opacity,visibility' },
    );
    const headings = root.querySelectorAll<HTMLElement>('.tool-header h1, .forum-hero h1, .profile-title-row h1, .post-detail h1, .pane-head h1, .admin-dashboard-banner h1');
    this.gsap.fromTo(
      headings,
      { autoAlpha: 0, y: 20, filter: 'blur(8px)' },
      { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.64, stagger: 0.045, clearProps: 'transform,opacity,visibility,filter' },
    );
  }

  private revealNewContent(root: HTMLElement) {
    if (!this.gsap || !this.ScrollTrigger) return;
    const selectors = [
      '.content-surface',
      '.toolbar-surface',
      '.post-row',
      '.course-list-card',
      '.course-card',
      '.review-item',
      '.comment-item',
      '.activity-item',
      '.friend-row',
      '.request-row',
      '.notice-row',
      '.table-surface',
      '.admin-kpi-bubble',
      '.admin-export-row',
    ].join(',');
    const items = Array.from(root.querySelectorAll<HTMLElement>(selectors)).filter((el) => !el.dataset['motionReady']);
    if (!items.length) return;
    items.forEach((el) => {
      el.dataset['motionReady'] = 'true';
    });
    const triggers = this.ScrollTrigger.batch(items, {
      start: 'top 92%',
      once: true,
      batchMax: 6,
      onEnter: (batch: Element[]) => {
        this.gsap?.fromTo(
          batch,
          { autoAlpha: 0, y: 34, scale: 0.985 },
          {
            autoAlpha: 1,
            y: 0,
            scale: 1,
            duration: 0.68,
            stagger: { each: 0.045, from: 'start' },
            clearProps: 'transform,opacity,visibility',
          },
        );
      },
    }) as MotionTrigger[];
    this.batchTriggers.push(...triggers);
  }

  private bindImageScroll(root: HTMLElement) {
    if (!this.gsap) return;
    const images = Array.from(
      root.querySelectorAll<HTMLElement>('.course-list-cover img, .post-images img, .activity-images img, .message-bubble img, .profile-cover, .admin-export-thumb, .admin-export-visual'),
    ).filter((el) => !el.dataset['motionImage']);
    images.forEach((el, index) => {
      el.dataset['motionImage'] = 'true';
      this.gsap?.fromTo(
        el,
        { scale: 0.92, autoAlpha: 0.78 },
        {
          scale: 1,
          autoAlpha: 1,
          ease: 'none',
          scrollTrigger: {
            id: `campus-bridge-image-${Date.now()}-${index}`,
            trigger: el,
            start: 'top 96%',
            end: 'bottom 35%',
            scrub: 0.8,
          },
        },
      );
    });
  }

  private bindHoverPhysics(root: HTMLElement) {
    if (!this.gsap) return;
    const selectors = '.post-row, .course-list-card, .course-card, .friend-row, .request-row, .notice-row, .admin-export-row, .content-surface';
    const hoverables = Array.from(root.querySelectorAll<HTMLElement>(selectors)).filter((el) => !el.dataset['motionHover']);
    hoverables.forEach((el) => {
      el.dataset['motionHover'] = 'true';
      const enter = () => this.gsap?.to(el, { y: -4, scale: 1.006, duration: 0.22, overwrite: 'auto' });
      const leave = () => this.gsap?.to(el, { y: 0, scale: 1, duration: 0.32, overwrite: 'auto', clearProps: 'transform' });
      el.addEventListener('pointerenter', enter);
      el.addEventListener('pointerleave', leave);
      this.hoverCleanups.push(() => {
        el.removeEventListener('pointerenter', enter);
        el.removeEventListener('pointerleave', leave);
      });
    });
  }

  private prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
