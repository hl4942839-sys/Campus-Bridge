import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, finalize, forkJoin, of, tap } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DialogService } from '../core/dialog.service';
import { ToastService } from '../core/toast.service';
import { Category, Comment, Post, PostImage } from '../models';
import { ForumService } from '../services/forum.service';
import { RichTextPipe } from '../shared/rich-text.pipe';
import { DateTimePipe, TimeAgoPipe, TruncateTextPipe } from '../shared/pipes';
import { AvatarComponent, EmojiDrawerComponent, LevelBadgeComponent, LoadingComponent, PageErrorComponent, PaginationComponent } from '../shared/ui';

declare const gsap: any;

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule, TimeAgoPipe, TruncateTextPipe, LoadingComponent, PageErrorComponent, PaginationComponent],
  template: `
    <div class="page-shell">
      <header class="tool-header image-header forum-image-header">
        <div><h1>校园论坛</h1><p>最新求助、二手闲置、课程学习和校园趣事都在这里。</p></div>
        <a class="btn btn-primary hero-action" routerLink="/forum/new"><i class="bi bi-pencil-square"></i> 发布帖子</a>
      </header>

      <section class="hot-panel forum-hot-panel" aria-label="24 小时热榜">
        <div class="panel-title hot-panel-title"><h2>24 小时热榜</h2><span>按近 24 小时点赞排序</span></div>
        @if (hotPosts.length) {
          <div class="hot-collage" role="list">
            @for (item of hotPosts.slice(0, 3); track item.post.id; let i = $index) {
              <a class="hot-card hot-card-rank-{{ i + 1 }}" role="listitem" [routerLink]="['/forum/posts', item.post.id]" [attr.aria-label]="'热榜第' + (i + 1) + '名：' + item.post.title" (mouseenter)="tiltHotCard($event)" (mouseleave)="resetHotCard($event)" (focus)="tiltHotCard($event)" (blur)="resetHotCard($event)">
                <span class="hot-card-glow" aria-hidden="true"></span>
                @if (i === 0) {
                  <svg class="hot-crown" viewBox="0 0 64 46" aria-hidden="true" focusable="false">
                    <defs>
                      <linearGradient id="hotCrownGold" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#fff4c7" />
                        <stop offset="42%" stop-color="#f2c65b" />
                        <stop offset="100%" stop-color="#c9831e" />
                      </linearGradient>
                      <linearGradient id="hotCrownBase" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#c57f17" />
                        <stop offset="100%" stop-color="#8d530d" />
                      </linearGradient>
                    </defs>
                    <path class="hot-crown-shadow" d="M13 35.5h39l-3.4 5.3H16.4L13 35.5Z" />
                    <path class="hot-crown-body" d="M11.8 33.2 8.5 13.8l13.6 10.1L31.8 7l10.4 16.9 13.3-10.1-3.2 19.4H11.8Z" />
                    <path class="hot-crown-fold" d="M22.1 23.9 31.8 7l10.4 16.9-10.1 4.8-10-4.8Z" />
                    <path class="hot-crown-base" d="M12.5 31.5h39.2v7.1H12.5z" />
                    <circle class="hot-crown-jewel" cx="31.9" cy="30.2" r="2.7" />
                  </svg>
                }
                <span class="hot-rank hot-rank-{{ i + 1 }}">
                  @if (i === 0) { <i class="bi bi-fire" aria-hidden="true"></i> }
                  {{ i === 0 ? '1st' : i === 1 ? '2nd' : '3rd' }}
                </span>
                <strong>{{ item.post.title }}</strong>
                <span class="hot-meta"><i class="bi bi-heart" aria-hidden="true"></i>{{ item.likes }}</span>
              </a>
            }
            @if (hotPosts.length > 3) {
              <div class="hot-card hot-card-minor" role="listitem">
                @for (item of hotPosts.slice(3, 5); track item.post.id; let i = $index) {
                  <a class="hot-minor-row" [routerLink]="['/forum/posts', item.post.id]" [attr.aria-label]="'热榜第' + (i + 4) + '名：' + item.post.title" (mouseenter)="tiltHotCard($event)" (mouseleave)="resetHotCard($event)" (focus)="tiltHotCard($event)" (blur)="resetHotCard($event)">
                    <span class="hot-dot hot-dot-{{ i + 4 }}" aria-hidden="true"></span>
                    <b>{{ i + 4 }}</b>
                    <span class="hot-minor-title">{{ item.post.title }}</span>
                    <em><i class="bi bi-heart" aria-hidden="true"></i>{{ item.likes }}</em>
                  </a>
                }
              </div>
            }
          </div>
        } @else { <div class="empty-state small">还没有热帖，发一条帖子试试。</div> }
      </section>

      <form class="toolbar-surface forum-search-rail" (submit)="$event.preventDefault(); applySearch()">
        <div class="search-row">
          <input class="form-control" type="search" [formControl]="searchControl" placeholder="搜索标题、正文、分类或昵称">
          <button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button>
        </div>
      </form>

      <section class="category-strip" aria-label="帖子分类筛选">
        <a class="category-chip" [class.active]="!activeCategoryId" [routerLink]="['/forum']" [queryParams]="{ q: q || null }"><i class="bi bi-grid"></i><span>全部</span></a>
        @for (category of categories; track category.id) {
          <a class="category-chip" [class.active]="activeCategoryId === category.id" [routerLink]="['/forum']" [queryParams]="{ category: category.id, q: q || null }">
            <i class="bi {{ category.icon }}"></i><span>{{ category.name }}</span>
          </a>
        }
      </section>

      <section class="feed-main">
        <div class="list-toolbar"><h2>最新帖子</h2><span>{{ posts.length }} 条结果</span></div>
        @if (loading) { <cb-loading text="正在加载论坛帖子" label="论坛帖子加载中" [compact]="true" /> }
        @else if (errorMessage) { <cb-page-error [message]="errorMessage" (retry)="refresh()" /> }
        @else if (posts.length) {
          <div class="post-list">
            @for (post of pagedPosts; track post.id) {
              <article class="post-row">
                <div class="post-row-main">
                  <a class="post-title" [routerLink]="['/forum/posts', post.id]">{{ post.title }}</a>
                  <p>{{ post.content | truncateText:120 }}</p>
                  <div class="meta-line">
                    <span class="tag"><i class="bi {{ post.category.icon }}"></i> {{ post.category.name }}</span>
                    <a [routerLink]="['/profiles', post.author.id]">{{ post.author.nickname }}</a>
                    <span>{{ post.createdAt | timeAgo }}</span>
                  </div>
                </div>
                <div class="post-row-stats">
                  <span><i class="bi bi-hand-thumbs-up"></i> {{ post.likeCount }}</span>
                  <span><i class="bi bi-chat"></i> {{ post.commentCount }}</span>
                </div>
              </article>
            }
          </div>
          <cb-pagination [page]="postsPage" [pageSize]="postsPageSize" [total]="posts.length" (pageChange)="postsPage = $event" />
        } @else {
          <div class="empty-state"><h3>没有找到相关帖子</h3><p>换个关键词，或者清空分类筛选后再试。</p><a class="btn btn-outline-primary" routerLink="/forum">查看全部帖子</a></div>
        }
      </section>
    </div>
  `,
})
export class ForumListPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly forum = inject(ForumService);
  readonly searchControl = this.fb.nonNullable.control('');
  posts: Post[] = [];
  categories: Category[] = [];
  hotPosts: { post: Post; likes: number }[] = [];
  activeCategoryId: number | null = null;
  q = '';
  loading = true;
  errorMessage = '';
  postsPage = 1;
  readonly postsPageSize = 10;

  get pagedPosts() {
    return pageSlice(this.posts, this.postsPage, this.postsPageSize);
  }

  ngOnInit() {
    this.route.queryParamMap.pipe(tap(() => this.loadPosts())).subscribe();
  }

  refresh() {
    this.loadPosts();
  }

  applySearch() {
    this.router.navigate(['/forum'], { queryParams: { q: this.searchControl.value || null, category: this.activeCategoryId || null } });
  }

  private loadPosts() {
    const params = this.route.snapshot.queryParamMap;
    const q = (params.get('q') || '').trim();
    const category = params.get('category') ? Number(params.get('category')) : null;
    this.q = q;
    this.activeCategoryId = category;
    this.loading = true;
    this.errorMessage = '';
    this.forum.list({ q, category }).pipe(
      catchError(() => {
        this.posts = [];
        this.hotPosts = [];
        this.errorMessage = '论坛帖子加载失败，请检查网络或稍后重试。';
        return EMPTY;
      }),
      finalize(() => (this.loading = false)),
    ).subscribe((data) => {
      this.posts = data.posts;
      this.postsPage = 1;
      this.categories = data.categories;
      this.hotPosts = data.hotPosts;
      window.requestAnimationFrame(() => this.animateHotRanking());
      if (this.searchControl.value !== data.q) this.searchControl.setValue(data.q, { emitEvent: false });
    });
  }

  tiltHotCard(event: Event) {
    if (typeof gsap === 'undefined') return;
    const target = event.currentTarget as HTMLElement;
    gsap.killTweensOf(target);
    gsap.to(target, { y: -6, rotationX: 1.2, rotationY: -1.6, scale: 1.012, duration: 0.28, ease: 'power2.out' });
  }

  resetHotCard(event: Event) {
    if (typeof gsap === 'undefined') return;
    const target = event.currentTarget as HTMLElement;
    gsap.killTweensOf(target);
    gsap.to(target, { y: 0, rotationX: 0, rotationY: 0, scale: 1, duration: 0.32, ease: 'power2.out', clearProps: 'transform' });
  }

  private animateHotRanking() {
    if (typeof gsap === 'undefined') return;
    const panel = document.querySelector<HTMLElement>('.forum-hot-panel');
    if (!panel) return;

    const cards = Array.from(panel.querySelectorAll<HTMLElement>('.hot-card, .hot-minor-row'));
    const crown = panel.querySelector<HTMLElement>('.hot-crown');
    const fire = panel.querySelector<HTMLElement>('.hot-rank-1 i');
    const glow = panel.querySelector<HTMLElement>('.hot-card-rank-1 .hot-card-glow');
    const animatedTargets = [panel, ...cards, crown, fire, glow].filter(Boolean);

    gsap.killTweensOf(animatedTargets);
    gsap.set(cards, { clearProps: 'transform' });
    gsap.fromTo(panel, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.64, ease: 'power3.out', clearProps: 'transform,opacity' });
    gsap.fromTo(
      cards,
      { y: 12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.42, ease: 'power2.out', stagger: 0.07, delay: 0.04, clearProps: 'transform,opacity' },
    );

    if (crown) {
      gsap.fromTo(crown, { opacity: 0, scale: 0.72, rotate: 5 }, { opacity: 1, scale: 1, rotate: 18, duration: 0.5, ease: 'back.out(1.7)' });
      gsap.to(crown, { y: -2, rotate: 21, duration: 2.7, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }

    if (fire) {
      gsap.to(fire, { y: -1, scale: 1.08, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }

    if (glow) {
      gsap.to(glow, { opacity: 0.82, scale: 1.04, duration: 2.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, LoadingComponent, PageErrorComponent],
  template: `
    <div class="page-shell narrow">
      <header class="tool-header">
        <div><h1>{{ editing ? '编辑帖子' : '发布帖子' }}</h1><p>{{ editing ? '修改分类、标题、正文和图片；未选择新图片时会保留原图。' : '选择分类，写清楚标题和正文，可上传 1-3 张图片。' }}</p></div>
        <a class="btn btn-outline-secondary" [routerLink]="editing && postId ? ['/forum/posts', postId] : ['/forum']"><i class="bi bi-arrow-left"></i> {{ editing ? '返回帖子' : '返回论坛' }}</a>
      </header>
      @if (loading) {
        <cb-loading [text]="editing ? '正在加载帖子信息' : '正在加载发帖信息'" [label]="editing ? '帖子编辑信息加载中' : '发帖信息加载中'" />
      } @else if (errorMessage) {
        <cb-page-error [message]="errorMessage" (retry)="load()" />
      } @else {
        <form class="form-surface" [formGroup]="form" (ngSubmit)="submit()" enctype="multipart/form-data" novalidate>
          <div class="mb-3"><label class="form-label" for="categoryId">分类</label><select id="categoryId" class="form-select" formControlName="categoryId">@for (category of categories; track category.id) { <option [value]="category.id">{{ category.name }}</option> }</select>@if (submitted && form.controls.categoryId.invalid) { <div class="form-error">请选择帖子分类。</div> }</div>
          <div class="mb-3"><label class="form-label" for="title">标题</label><div class="input-shell"><i class="bi bi-type"></i><input id="title" class="form-control" formControlName="title"></div>@if (submitted && form.controls.title.invalid) { <div class="form-error">标题长度为 2-50 字。</div> }</div>
          <div class="mb-3"><label class="form-label" for="content">正文</label><textarea id="content" class="form-control" rows="8" formControlName="content"></textarea>@if (submitted && form.controls.content.invalid) { <div class="form-error">正文需为 1-2000 字。</div> }</div>
          <div class="mb-4">
            <label class="form-label" for="images">{{ editing ? '更换图片' : '图片' }}</label>
            @if (editing && existingImages.length && !files.length) {
              <div class="form-help">当前图片如下。选择新图片并保存后，会替换这些原图。</div>
              <div class="upload-preview existing-preview">@for (image of existingImages; track image.id) { <img [src]="image.url" alt="当前帖子图片"> }</div>
            }
            <input id="images" class="form-control" type="file" multiple accept="image/*" (change)="onFiles($event)">
            <div class="form-help">{{ editing ? '可选：重新选择 1-3 张图片来替换原图；不选择则保留原图。' : '最多 3 张，支持 jpg、png、gif、webp，单张最大 5MB。' }}</div>
            @if (previews.length) {
              <div id="postImagePreview" class="upload-preview">@for (preview of previews; track preview) { <img [src]="preview" alt="图片预览"> }</div>
            }
          </div>
          <div class="form-actions"><button class="btn btn-primary" type="submit" [disabled]="saving">{{ saving ? (editing ? '保存中...' : '发布中...') : (editing ? '保存修改' : '发布帖子') }}</button><a class="btn btn-outline-secondary" [routerLink]="editing && postId ? ['/forum/posts', postId] : ['/forum']">取消</a></div>
        </form>
      }
    </div>
  `,
})
export class ForumCreatePage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly forum = inject(ForumService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  categories: Category[] = [];
  files: File[] = [];
  previews: string[] = [];
  existingImages: PostImage[] = [];
  loading = true;
  saving = false;
  submitted = false;
  errorMessage = '';
  editing = false;
  postId: number | null = null;
  readonly form = this.fb.nonNullable.group({
    categoryId: [0, Validators.min(1)],
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
    content: ['', [Validators.required, Validators.maxLength(2000)]],
  });

  ngOnInit() {
    this.postId = Number(this.route.snapshot.paramMap.get('id')) || null;
    this.editing = !!this.postId;
    this.load();
  }

  load() {
    this.loading = true;
    this.errorMessage = '';
    const postRequest = this.editing && this.postId ? this.forum.detail(this.postId) : of<Post | null>(null);
    forkJoin({ list: this.forum.list({}), post: postRequest })
      .pipe(
        catchError(() => {
          this.errorMessage = this.editing ? '帖子编辑信息加载失败，请稍后重试。' : '发帖信息加载失败，请稍后重试。';
          return EMPTY;
        }),
        finalize(() => (this.loading = false)),
      )
      .subscribe((data) => {
        this.categories = data.list.categories;
        if (this.editing && data.post) {
          this.form.patchValue({ categoryId: data.post.category.id, title: data.post.title, content: data.post.content });
          this.existingImages = data.post.images || [];
        } else if (data.list.categories[0]) {
          this.form.controls.categoryId.setValue(data.list.categories[0].id);
        }
      });
  }

  ngOnDestroy() {
    this.clearPreviews();
  }

  onFiles(event: Event) {
    const input = event.target as HTMLInputElement;
    const selected = Array.from(input.files ?? []).filter((file) => file.type.startsWith('image/'));
    input.value = '';
    const nextFiles = [...this.files, ...selected];
    if (nextFiles.length > 3) this.toast.warning('最多只能选择 3 张图片。');
    this.files = nextFiles.slice(0, 3);
    this.refreshPreviews(this.files);
  }

  submit() {
    this.submitted = true;
    if (this.form.invalid || this.saving) return;
    const value = this.form.getRawValue();
    this.saving = true;
    if (this.editing && this.postId) {
      const payload = this.files.length ? this.buildPostFormData(value) : { categoryId: Number(value.categoryId), title: value.title, content: value.content };
      this.forum
        .update(this.postId, payload)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe((response) => {
          this.toast.success(response.message);
          this.router.navigate(['/forum/posts', response.data.id]);
        });
      return;
    }
    const formData = this.buildPostFormData(value);
    this.forum.create(formData).pipe(finalize(() => (this.saving = false))).subscribe((response) => this.router.navigate(['/forum/posts', response.data.id]));
  }

  private buildPostFormData(value: { categoryId: number; title: string; content: string }) {
    const formData = new FormData();
    formData.set('categoryId', String(Number(value.categoryId)));
    formData.set('title', value.title);
    formData.set('content', value.content);
    this.files.forEach((file) => formData.append('images', file));
    return formData;
  }

  private refreshPreviews(files: File[]) {
    this.clearPreviews();
    this.previews = files.filter((file) => file.type.startsWith('image/')).map((file) => URL.createObjectURL(file));
  }

  private clearPreviews() {
    this.previews.forEach((preview) => URL.revokeObjectURL(preview));
    this.previews = [];
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, RichTextPipe, DateTimePipe, TimeAgoPipe, AvatarComponent, LevelBadgeComponent, EmojiDrawerComponent, LoadingComponent, PageErrorComponent, PaginationComponent],
  template: `
    @if (post) {
      <div class="page-shell reading-shell">
        <div class="detail-grid">
          <article class="content-surface post-detail">
            <div class="detail-meta"><span class="tag"><i class="bi {{ post.category.icon }}"></i> {{ post.category.name }}</span><span>{{ post.createdAt | dt }}</span><button class="btn btn-outline-secondary detail-back-link detail-back-inline" type="button" (click)="location.back()"><i class="bi bi-arrow-left"></i> 返回列表</button></div>
            <h1>{{ post.title }}</h1>
            <div class="author-line"><a [routerLink]="['/profiles', post.author.id]"><cb-avatar [user]="post.author" size="sm" /></a><div><a [routerLink]="['/profiles', post.author.id]">{{ post.author.nickname }}</a><cb-level [user]="post.author" /></div></div>
            <div class="post-body" [innerHTML]="post.content | richText"></div>
            @if (post.images.length) {
              <div class="post-images image-count-{{ post.images.length }}">@for (image of post.images; track image.id) { <a [href]="image.url" target="_blank" rel="noreferrer"><img [src]="image.url" alt="帖子图片" loading="lazy"></a> }</div>
            }
            <div class="action-row"><button class="btn ghost-action" [class.is-liked]="post.likedByCurrentUser" type="button" (click)="likePost()"><i class="bi bi-hand-thumbs-up"></i> {{ post.likeCount }}</button>@if (post.author.id === auth.currentUser()?.id || auth.currentUser()?.isAdmin) { <a class="btn ghost-action" [routerLink]="['/forum/posts', post.id, 'edit']"><i class="bi bi-pencil-square"></i> 编辑</a><button class="btn ghost-action danger" type="button" (click)="deletePost()"><i class="bi bi-trash3"></i> 删除</button> } @else { <button class="btn ghost-action danger" type="button" (click)="report('post', post.id)"><i class="bi bi-flag"></i> 举报</button> }</div>
          </article>
        </div>
        <section class="comment-section">
          <div class="list-toolbar"><h2>评论</h2><span>{{ post.commentCount }} 条</span></div>
          <form class="comment-form main-comment-form" [formGroup]="commentForm" (ngSubmit)="submitComment()" novalidate>
            <div class="comment-capsule"><div class="mb-3"><label class="form-label" for="comment">评论</label><textarea id="comment" class="form-control" rows="1" data-autoresize="true" formControlName="content"></textarea></div><div class="comment-capsule-tools"><cb-emoji-drawer label="展开评论表情" (selected)="appendEmoji(commentForm.controls.content, $event)" /><button class="btn btn-primary comment-submit-button" type="submit"><i class="bi bi-send"></i> 发表评论</button></div></div>
          </form>
          @if (post.comments?.length) {
            <div class="comment-list">
              @for (comment of pagedComments; track comment.id) {
                <article class="comment-item" id="comment-{{ comment.id }}">
                  <div class="comment-head"><a [routerLink]="['/profiles', comment.author.id]"><cb-avatar [user]="comment.author" size="sm" /></a><div><a [routerLink]="['/profiles', comment.author.id]">{{ comment.author.nickname }}</a><span>{{ comment.createdAt | timeAgo }}</span></div></div>
                  <p [innerHTML]="comment.content | richText"></p>
                  <div class="comment-actions"><button class="link-button" type="button" (click)="likeComment(comment)"><i class="bi bi-hand-thumbs-up"></i> {{ comment.likeCount }}</button><button class="link-button" type="button" (click)="replyTarget = comment">回复</button>@if (comment.author.id === auth.currentUser()?.id || auth.currentUser()?.isAdmin) { <button class="link-button danger" type="button" (click)="deleteComment(comment)">删除</button> } @else { <button class="link-button danger" type="button" (click)="report('post_comment', comment.id)">举报</button> }</div>
                  @if (replyTarget?.id === comment.id) { <form class="inline-reply-form is-open" [formGroup]="replyForm" (ngSubmit)="submitReply(comment, comment)"><textarea class="form-control" rows="2" formControlName="content" placeholder="回复 @{{ comment.author.nickname }}："></textarea><div class="inline-reply-actions"><cb-emoji-drawer label="打开回复表情" (selected)="appendEmoji(replyForm.controls.content, $event)" /><button class="btn btn-sm btn-primary" type="submit"><i class="bi bi-send"></i> 发送</button><button class="btn btn-sm btn-link" type="button" (click)="replyTarget = null">取消</button></div></form> }
                  @if (comment.replies?.length) {
                    <div class="reply-list">
                      @for (reply of comment.replies; track reply.id) {
                        <div class="reply-item"><strong>{{ reply.author.nickname }}</strong>@if (reply.replyTo) { <em class="reply-target">回复 @{{ reply.replyTo.nickname }}</em> }<span>{{ reply.createdAt | timeAgo }}</span><p [innerHTML]="reply.content | richText"></p><div class="comment-actions"><button class="link-button" type="button" (click)="likeComment(reply)"><i class="bi" [class.bi-hand-thumbs-up-fill]="reply.likedByCurrentUser" [class.bi-hand-thumbs-up]="!reply.likedByCurrentUser"></i> {{ reply.likeCount }}</button><button class="link-button" type="button" (click)="replyTarget = reply">回复</button>@if (reply.author.id === auth.currentUser()?.id || auth.currentUser()?.isAdmin) { <button class="link-button danger" type="button" (click)="deleteComment(reply)">删除</button> } @else { <button class="link-button danger" type="button" (click)="report('post_comment', reply.id)">举报</button> }</div>@if (replyTarget?.id === reply.id) { <form class="inline-reply-form is-open" [formGroup]="replyForm" (ngSubmit)="submitReply(comment, reply)"><textarea class="form-control" rows="2" formControlName="content" placeholder="回复 @{{ reply.author.nickname }}："></textarea><div class="inline-reply-actions"><cb-emoji-drawer label="打开回复表情" (selected)="appendEmoji(replyForm.controls.content, $event)" /><button class="btn btn-sm btn-primary" type="submit"><i class="bi bi-send"></i> 发送</button><button class="btn btn-sm btn-link" type="button" (click)="replyTarget = null">取消</button></div></form> }</div>
                      }
                    </div>
                  }
                </article>
              }
            </div>
            <cb-pagination [page]="commentsPage" [pageSize]="commentsPageSize" [total]="commentTotal" (pageChange)="commentsPage = $event" />
          } @else { <div class="empty-state small">还没有评论，来抢第一条。</div> }
        </section>
      </div>
    } @else if (errorMessage) { <div class="page-shell"><cb-page-error [message]="errorMessage" (retry)="load()" /></div> } @else { <div class="page-shell"><cb-loading text="正在读取帖子详情" label="帖子详情加载中" /></div> }
  `,
})
export class ForumDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly forum = inject(ForumService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly dialog = inject(DialogService);
  readonly auth = inject(AuthService);
  readonly location = inject(Location);
  post: Post | null = null;
  errorMessage = '';
  replyTarget: Comment | null = null;
  commentsPage = 1;
  readonly commentsPageSize = 10;
  readonly commentForm = this.fb.nonNullable.group({ content: ['', [Validators.required, Validators.maxLength(800)]] });
  readonly replyForm = this.fb.nonNullable.group({ content: ['', [Validators.required, Validators.maxLength(800)]] });

  get pagedComments() {
    return pageSlice(this.post?.comments || [], this.commentsPage, this.commentsPageSize);
  }

  get commentTotal() {
    return this.post?.comments?.length || 0;
  }

  ngOnInit() {
    this.load();
  }

  load() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.errorMessage = '';
    this.forum.detail(id).pipe(
      catchError(() => {
        this.post = null;
        this.errorMessage = '帖子详情加载失败，请稍后重试。';
        return EMPTY;
      }),
    ).subscribe((post) => {
      this.post = post;
      const maxPage = Math.max(1, Math.ceil((post.comments?.length || 0) / this.commentsPageSize));
      this.commentsPage = Math.min(this.commentsPage, maxPage);
    });
  }

  appendEmoji(control: { value: string; setValue: (value: string) => void }, emoji: string) {
    control.setValue(`${control.value || ''}${emoji}`);
  }

  submitComment() {
    if (!this.post || this.commentForm.invalid) return;
    this.forum.comment(this.post.id, { content: this.commentForm.value.content || '' }).subscribe((response) => {
      this.toast.success(response.message);
      this.commentForm.reset();
      this.load();
    });
  }

  submitReply(root: Comment, replyTo: Comment) {
    if (!this.post || this.replyForm.invalid) return;
    this.forum.comment(this.post.id, { content: this.replyForm.value.content || '', parentId: root.id, replyToId: replyTo.id }).subscribe((response) => {
      this.toast.success(response.message);
      this.replyForm.reset();
      this.replyTarget = null;
      this.load();
    });
  }

  likePost() {
    if (!this.post) return;
    this.forum.likePost(this.post.id).subscribe((response) => {
      if (!this.post) return;
      this.post.likeCount = response.data.likeCount;
      this.post.likedByCurrentUser = response.data.liked;
      this.toast.show(response.message, 'info');
    });
  }

  likeComment(comment: Comment) {
    this.forum.likeComment(comment.id).subscribe((response) => {
      comment.likeCount = response.data.likeCount;
      comment.likedByCurrentUser = response.data.liked;
      this.toast.show(response.message, 'info');
    });
  }

  async deletePost() {
    if (!this.post || !(await this.dialog.confirm({ title: '删除帖子', message: '确定删除这条帖子吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.forum.deletePost(this.post.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.router.navigateByUrl('/forum');
    });
  }

  async deleteComment(comment: Comment) {
    if (!(await this.dialog.confirm({ title: '删除评论', message: '确定删除这条评论吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.forum.deleteComment(comment.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.replyTarget = null;
      this.load();
    });
  }

  async report(targetType: string, targetId: number) {
    const description = await this.dialog.prompt({ title: '提交举报', label: '举报说明（可选，最多 300 字）', maxLength: 300, textarea: true, confirmText: '提交' });
    if (description === null) return;
    this.forum.report(targetType, targetId, { reason: 'other', description }).subscribe((response) => this.toast.success(response.message));
  }
}

function pageSlice<T>(items: T[], page: number, pageSize: number) {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}
