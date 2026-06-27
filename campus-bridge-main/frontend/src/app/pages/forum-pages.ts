import { Component, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, EMPTY, finalize, forkJoin, of, Subject, Subscription, switchMap, tap } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DialogService } from '../core/dialog.service';
import { ToastService } from '../core/toast.service';
import { Category, Comment, PaginationMeta, Post, PostImage } from '../models';
import { ForumService } from '../services/forum.service';
import { RichTextPipe } from '../shared/rich-text.pipe';
import { DateTimePipe, TimeAgoPipe, TruncateTextPipe } from '../shared/pipes';
import { AvatarComponent, EmojiDrawerComponent, LevelBadgeComponent, LoadingComponent, PageErrorComponent, PaginationComponent } from '../shared/ui';
import { PostListItemComponent } from '../shared/list-cards';
import { gsap } from 'gsap';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule, LoadingComponent, PageErrorComponent, PaginationComponent, PostListItemComponent],
  template: `
    <div class="page-shell">
      <header class="tool-header image-header forum-image-header">
        <div>
          <span class="header-kicker"><i class="bi bi-mortarboard" aria-hidden="true"></i> 校园社区 · BBS</span>
          <h1>校园论坛</h1>
          <p>最新求助、二手闲置、课程学习和校园趣事都在这里。</p>
        </div>
        <a class="btn btn-primary hero-action" routerLink="/forum/new"><i class="bi bi-pencil-square"></i> 发布帖子</a>
      </header>

      <section class="hot-panel forum-hot-panel" aria-label="24 小时热榜">
        <div class="panel-title hot-panel-title">
          <h2><i class="bi bi-fire" aria-hidden="true"></i> 24 小时热榜</h2>
        </div>
        @if (hotPosts.length) {
          <div class="hot-rank-stage" [class.is-flipping]="hotRotateAnimating">
          <ol class="hot-rank-list hot-rank-face is-active" role="list" data-hot-face="0">
            @for (item of firstHotRankPage; track item.post.id; let i = $index) {
              <li class="hot-rank-row" [class.hot-rank-row-top]="i === 0">
                <a class="hot-rank-link" [routerLink]="['/forum/posts', item.post.id]" [attr.aria-label]="'热榜第' + (i + 1) + '名：' + item.post.title">
                  <span class="hot-rank-num" aria-hidden="true">{{ hotRankNumber(0, i) }}</span>
                  <span class="hot-rank-title">{{ item.post.title }}</span>
                  <span class="hot-rank-likes" [attr.aria-label]="item.likes + ' 个赞'"><i class="bi bi-fire" aria-hidden="true"></i>{{ item.likes }}</span>
                </a>
              </li>
            }
          </ol>
          <ol class="hot-rank-list hot-rank-face" role="list" data-hot-face="1" aria-hidden="true">
            @for (item of secondHotRankPage; track item.post.id; let i = $index) {
              <li class="hot-rank-row">
                <a class="hot-rank-link" [routerLink]="['/forum/posts', item.post.id]">
                  <span class="hot-rank-num" aria-hidden="true">{{ hotRankNumber(1, i) }}</span>
                  <span class="hot-rank-title">{{ item.post.title }}</span>
                  <span class="hot-rank-likes" [attr.aria-label]="item.likes + ' likes'"><i class="bi bi-fire" aria-hidden="true"></i>{{ item.likes }}</span>
                </a>
              </li>
            }
          </ol>
          </div>
        } @else { <div class="empty-state small">还没有热帖，来发第一条。</div> }
      </section>

      <div class="forum-content-zone">
      <form class="toolbar-surface forum-search-rail" (submit)="$event.preventDefault(); applySearch()">
        <div class="search-row forum-filter-row">
          <input class="form-control" type="search" [formControl]="searchControl" placeholder="搜索标题、正文、分类、标签或昵称">
          <select class="form-select" [formControl]="sortControl" aria-label="帖子排序" (change)="applySearch()">
            <option value="latest">最新</option>
            <option value="hot">最热</option>
            <option value="replies">最多回复</option>
          </select>
          <button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button>
        </div>
      </form>

      <div class="forum-lower-zone">
      <section class="category-strip" aria-label="帖子分类筛选">
        <a class="category-chip" [class.active]="!activeCategoryId" [routerLink]="['/forum']" [queryParams]="{ q: q || null, sort: sort === 'latest' ? null : sort, page: null }"><i class="bi bi-grid"></i><span>全部</span></a>
        @for (category of categories; track category.id) {
          <a class="category-chip" [class.active]="activeCategoryId === category.id" [routerLink]="['/forum']" [queryParams]="{ category: category.id, q: q || null, sort: sort === 'latest' ? null : sort, page: null }">
            <i class="bi {{ category.icon }}"></i><span>{{ category.name }}</span>
          </a>
        }
      </section>

      <section class="feed-main">
        <div class="list-toolbar"><h2>{{ sortLabel }}帖子</h2><span>{{ pagination.total }} 条结果</span></div>
        @if (loading) { <cb-loading text="正在加载论坛帖子" label="论坛帖子加载中" [compact]="true" /> }
        @else if (errorMessage) { <cb-page-error [message]="errorMessage" (retry)="refresh()" /> }
        @else if (posts.length) {
          <div class="post-list">
            @for (post of posts; track post.id) {
              <cb-post-list-item [post]="post" />
            }
          </div>
          <cb-pagination [page]="pagination.page" [pageSize]="pagination.pageSize" [total]="pagination.total" (pageChange)="changePage($event)" />
        } @else {
          <div class="empty-state"><h3>没有找到相关帖子</h3><p>换个关键词，或者清空分类筛选后再试。</p><a class="btn btn-outline-primary" routerLink="/forum">查看全部帖子</a></div>
        }
      </section>
      </div>
      </div>
    </div>
  `,
})
export class ForumListPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly forum = inject(ForumService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly searchTerms = new Subject<string>();
  private routeSub?: Subscription;
  private searchInputSub?: Subscription;
  private searchSub?: Subscription;
  private hotRotateTimer?: number;
  hotRotateAnimating = false;
  readonly searchControl = this.fb.nonNullable.control('');
  readonly sortControl = this.fb.nonNullable.control('latest');
  posts: Post[] = [];
  categories: Category[] = [];
  hotPosts: { post: Post; likes: number }[] = [];
  hotRankPage = 0;
  activeCategoryId: number | null = null;
  q = '';
  tag = '';
  sort = 'latest';
  loading = true;
  errorMessage = '';
  postsPage = 1;
  readonly postsPageSize = 10;
  pagination: PaginationMeta = { page: 1, pageSize: this.postsPageSize, total: 0, pageCount: 1 };

  get firstHotRankPage() {
    return this.hotPosts.slice(0, 8);
  }

  get secondHotRankPage() {
    return this.hotPosts.slice(8, 16);
  }

  get sortLabel() {
    return this.sort === 'hot' ? '热门' : this.sort === 'replies' ? '高讨论' : '最新';
  }

  ngOnInit() {
    document.body.classList.add('forum-page');
    this.searchInputSub = this.searchControl.valueChanges.subscribe((value) => this.searchTerms.next(value.trim()));
    this.searchSub = this.searchTerms.pipe(debounceTime(300), distinctUntilChanged()).subscribe((q) => this.navigateList(q, 1));
    this.routeSub = this.route.queryParamMap.pipe(
      tap((params) => {
        const q = (params.get('q') || '').trim();
        const tag = (params.get('tag') || '').trim();
        const combinedQ = [q, tag].filter(Boolean).join(' ').trim();
        const sort = params.get('sort') || 'latest';
        const category = params.get('category') ? Number(params.get('category')) : null;
        const page = Math.max(1, Number(params.get('page') || 1));
        this.q = combinedQ;
        this.tag = '';
        this.sort = ['latest', 'hot', 'replies'].includes(sort) ? sort : 'latest';
        this.activeCategoryId = category;
        this.postsPage = page;
        this.loading = true;
        this.errorMessage = '';
        if (this.searchControl.value !== combinedQ) this.searchControl.setValue(combinedQ, { emitEvent: false });
        if (this.sortControl.value !== this.sort) this.sortControl.setValue(this.sort, { emitEvent: false });
      }),
      switchMap(() =>
        this.forum.list({ q: this.q, category: this.activeCategoryId, tag: this.tag, sort: this.sort, page: this.postsPage, pageSize: this.postsPageSize }).pipe(
          catchError(() => {
            this.posts = [];
            this.hotPosts = [];
            this.pagination = { page: 1, pageSize: this.postsPageSize, total: 0, pageCount: 1 };
            this.errorMessage = '论坛帖子加载失败，请检查网络或稍后重试。';
            return EMPTY;
          }),
          finalize(() => (this.loading = false)),
        ),
      ),
    ).subscribe((data) => {
      const highLikeRanks = data.highLikeRanks || {};
      const highLikeIds = new Set((data.highLikeIds || []).map((id) => Number(id)));
      const markHighLike = (post: Post) => {
        const rank = highLikeRanks[post.id] ?? highLikeRanks[String(post.id) as unknown as number] ?? null;
        return { ...post, isHighLike: Boolean(post.isHighLike || rank || highLikeIds.has(post.id)), highLikeRank: rank || post.highLikeRank || null };
      };
      this.posts = data.posts.map(markHighLike);
      this.categories = data.categories;
      this.hotPosts = data.hotPosts.slice(0, 16).map((item) => ({ ...item, post: markHighLike(item.post) }));
      this.hotRankPage = 0;
      this.pagination = data.pagination;
      this.postsPage = data.pagination.page;
      window.requestAnimationFrame(() => {
        this.syncHotRankFaces();
        this.animateHotRanking();
      });
      this.startHotRankRotation();
    });
  }

  ngOnDestroy() {
    document.body.classList.remove('forum-page');
    this.stopHotRankRotation();
    this.routeSub?.unsubscribe();
    this.searchInputSub?.unsubscribe();
    this.searchSub?.unsubscribe();
  }

  refresh() {
    this.navigateList(this.q, this.postsPage);
  }

  applySearch() {
    this.sort = this.sortControl.value;
    this.tag = '';
    this.navigateList(this.searchControl.value.trim(), 1);
  }

  changePage(page: number) {
    this.navigateList(this.q, page);
  }

  hotRankNumber(pageIndex: number, index: number) {
    return pageIndex * 8 + index + 1;
  }

  private navigateList(q: string, page: number) {
    this.router.navigate(['/forum'], {
      queryParams: {
        q: q || null,
        tag: null,
        sort: this.sort === 'latest' ? null : this.sort,
        category: this.activeCategoryId || null,
        page: page > 1 ? page : null,
      },
    });
  }

  private animateHotRanking() {
    const rows = this.hotRankRows(this.hotRankPage);
    if (!rows.length) return;
    gsap.killTweensOf(rows);
    gsap.fromTo(
      rows,
      { rotationX: 72, y: 12, autoAlpha: 0, transformPerspective: 900 },
      {
        rotationX: 0,
        y: 0,
        autoAlpha: 1,
        duration: 0.56,
        ease: 'power3.out',
        stagger: { each: 0.045, from: 'start' },
        transformOrigin: '50% 50%',
        clearProps: 'transform,opacity,visibility',
      },
    );
  }

  private startHotRankRotation() {
    this.stopHotRankRotation();
    this.syncHotRankFaces();
    if (this.secondHotRankPage.length === 0) return;
    this.hotRotateTimer = window.setInterval(() => this.flipHotRankPage(), 3000);
  }

  private stopHotRankRotation() {
    if (this.hotRotateTimer) window.clearInterval(this.hotRotateTimer);
    this.hotRotateTimer = undefined;
  }

  private flipHotRankPage() {
    if (this.hotRotateAnimating) return;
    if (this.secondHotRankPage.length === 0) return;
    const currentPage = this.hotRankPage;
    const nextPage = currentPage === 0 ? 1 : 0;
    const currentFace = this.hotRankFace(currentPage);
    const nextFace = this.hotRankFace(nextPage);
    if (!currentFace || !nextFace) return;
    const currentRows = this.hotRankRows(currentPage);
    const nextRows = this.hotRankRows(nextPage);
    this.hotRotateAnimating = true;
    gsap.killTweensOf([currentFace, nextFace, ...currentRows, ...nextRows]);
    gsap.set(nextFace, { autoAlpha: 1, rotationX: 112, y: 26, z: -180, transformOrigin: '50% 0%', transformPerspective: 1200, pointerEvents: 'none' });
    gsap.set(nextRows, { autoAlpha: 0, rotationX: 74, y: 16, transformOrigin: '50% 0%', transformPerspective: 1000 });
    gsap.timeline({
      defaults: { overwrite: true },
      onComplete: () => {
        this.hotRankPage = nextPage;
        this.syncHotRankFaces();
        this.hotRotateAnimating = false;
      },
    })
      .to(currentFace, {
        rotationX: -112,
        y: -26,
        z: -180,
        autoAlpha: 0,
        duration: 0.72,
        ease: 'power4.inOut',
        transformOrigin: '50% 100%',
        transformPerspective: 1200,
      }, 0)
      .to(currentRows, {
        autoAlpha: 0,
        rotationX: -72,
        y: -16,
        duration: 0.42,
        ease: 'power3.in',
        stagger: { each: 0.035, from: 'start' },
      }, 0)
      .to(nextFace, {
        rotationX: 0,
        y: 0,
        z: 0,
        autoAlpha: 1,
        duration: 0.86,
        ease: 'back.out(1.35)',
      }, 0.28)
      .to(nextRows, {
        autoAlpha: 1,
        rotationX: 0,
        y: 0,
        duration: 0.5,
        ease: 'power3.out',
        stagger: { each: 0.045, from: 'start' },
      }, 0.42);
  }

  private syncHotRankFaces() {
    [0, 1].forEach((pageIndex) => {
      const face = this.hotRankFace(pageIndex);
      if (!face) return;
      const isActive = pageIndex === this.hotRankPage;
      face.classList.toggle('is-active', isActive);
      face.setAttribute('aria-hidden', String(!isActive));
      gsap.set(face, {
        autoAlpha: isActive ? 1 : 0,
        rotationX: 0,
        y: 0,
        z: 0,
        pointerEvents: isActive ? 'auto' : 'none',
      });
      gsap.set(this.hotRankRows(pageIndex), { autoAlpha: 1, y: 0, clearProps: 'transform,opacity,visibility' });
    });
  }

  private hotRankFace(pageIndex: number) {
    return this.host.nativeElement.querySelector(`.forum-hot-panel .hot-rank-face[data-hot-face="${pageIndex}"]`) as HTMLElement | null;
  }

  private hotRankRows(pageIndex = this.hotRankPage) {
    return Array.from(this.host.nativeElement.querySelectorAll(`.forum-hot-panel .hot-rank-face[data-hot-face="${pageIndex}"] .hot-rank-row`)) as HTMLElement[];
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, LoadingComponent, PageErrorComponent],
  template: `
    <div class="page-shell narrow">
      <header class="tool-header post-editor-header">
        <div><h1>{{ editing ? '编辑帖子' : '发布帖子' }}</h1><p>{{ editing ? '修改分类、标题、正文和图片；未选择新图片时会保留原图。' : '选择分类，写清楚标题和正文，可上传 1-3 张图片。' }}</p></div>
        <a class="btn btn-outline-secondary" [routerLink]="editing && postId ? ['/forum/posts', postId] : ['/forum']"><i class="bi bi-arrow-left"></i> {{ editing ? '返回帖子' : '返回论坛' }}</a>
      </header>
      @if (loading) {
        <cb-loading [text]="editing ? '正在加载帖子信息' : '正在加载发帖信息'" [label]="editing ? '帖子编辑信息加载中' : '发帖信息加载中'" />
      } @else if (errorMessage) {
        <cb-page-error [message]="errorMessage" (retry)="load()" />
      } @else {
        <form class="form-surface post-editor-surface" [formGroup]="form" (ngSubmit)="submit()" enctype="multipart/form-data" novalidate>
          <div class="mb-3"><label class="form-label" for="categoryId">分类</label><select id="categoryId" class="form-select" formControlName="categoryId">@for (category of categories; track category.id) { <option [value]="category.id">{{ category.name }}</option> }</select>@if (submitted && form.controls.categoryId.invalid) { <div class="form-error">请选择帖子分类。</div> }</div>
          <div class="mb-3"><label class="form-label" for="title">标题</label><div class="input-shell"><i class="bi bi-type"></i><input id="title" class="form-control" formControlName="title"></div>@if (submitted && form.controls.title.invalid) { <div class="form-error">标题长度为 2-50 字。</div> }</div>
          <div class="editor-meta-grid">
            <div class="mb-3"><label class="form-label" for="tags">标签</label><div class="input-shell"><i class="bi bi-tags"></i><input id="tags" class="form-control" formControlName="tags" placeholder="如：期末, 教材, 求助"></div><div class="form-help">最多 6 个标签，用逗号分隔。</div></div>
            <div class="mb-3"><label class="form-label" for="status">状态</label><select id="status" class="form-select" formControlName="status"><option value="open">讨论中</option><option value="solved">已解决</option></select></div>
          </div>
          <div class="mb-3"><label class="form-label" for="content">正文</label><textarea id="content" class="form-control" rows="8" formControlName="content"></textarea>@if (submitted && form.controls.content.invalid) { <div class="form-error">正文需为 1-2000 字。</div> }</div>
          @if (previewOpen) {
            <section class="post-preview-panel" aria-label="帖子预览">
              <h2>{{ form.value.title || '帖子标题预览' }}</h2>
              <div class="post-preview-tags">@for (tag of previewTags; track tag) { <span>#{{ tag }}</span> }</div>
              <p>{{ form.value.content || '正文预览会显示在这里。' }}</p>
            </section>
          }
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
          <div class="form-actions editor-actions"><button class="btn btn-primary" type="submit" [disabled]="saving">{{ saving ? (editing ? '保存中...' : '发布中...') : (editing ? '保存修改' : '发布帖子') }}</button><button class="btn btn-outline-primary" type="button" (click)="saveDraft()"><i class="bi bi-journal-check"></i> 保存草稿</button><button class="btn btn-outline-secondary" type="button" (click)="previewOpen = !previewOpen"><i class="bi bi-eye"></i> {{ previewOpen ? '收起预览' : '预览' }}</button><button class="btn btn-outline-secondary" type="button" (click)="restoreDraft()" [disabled]="!hasDraft"><i class="bi bi-arrow-counterclockwise"></i> 恢复草稿</button><a class="btn btn-outline-secondary" [routerLink]="editing && postId ? ['/forum/posts', postId] : ['/forum']">取消</a></div>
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
  previewOpen = false;
  hasDraft = false;
  readonly form = this.fb.nonNullable.group({
    categoryId: [0, Validators.min(1)],
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
    tags: ['', Validators.maxLength(160)],
    status: ['open'],
    content: ['', [Validators.required, Validators.maxLength(2000)]],
  });

  get draftKey() {
    return this.editing && this.postId ? `campusBridgePostDraft:${this.postId}` : 'campusBridgePostDraft:new';
  }

  get previewTags() {
    return this.normalizeTags(this.form.value.tags || '').split(',').filter(Boolean);
  }

  ngOnInit() {
    this.postId = Number(this.route.snapshot.paramMap.get('id')) || null;
    this.editing = !!this.postId;
    this.hasDraft = !!localStorage.getItem(this.draftKey);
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
          this.form.patchValue({ categoryId: data.post.category.id, title: data.post.title, tags: (data.post.tags || []).join(', '), status: data.post.status || 'open', content: data.post.content });
          this.existingImages = data.post.images || [];
        } else if (data.list.categories[0]) {
          this.form.controls.categoryId.setValue(data.list.categories[0].id);
        }
        if (!this.editing && this.hasDraft) this.restoreDraft(false);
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
      const payload = this.files.length ? this.buildPostFormData(value) : { categoryId: Number(value.categoryId), title: value.title, tags: this.normalizeTags(value.tags), status: value.status, content: value.content };
      this.forum
        .update(this.postId, payload)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe((response) => {
          this.toast.success(response.message);
          localStorage.removeItem(this.draftKey);
          this.router.navigate(['/forum/posts', response.data.id]);
        });
      return;
    }
    const formData = this.buildPostFormData(value);
    this.forum.create(formData).pipe(finalize(() => (this.saving = false))).subscribe((response) => {
      localStorage.removeItem(this.draftKey);
      this.router.navigate(['/forum/posts', response.data.id]);
    });
  }

  saveDraft(showToast = true) {
    localStorage.setItem(this.draftKey, JSON.stringify(this.form.getRawValue()));
    this.hasDraft = true;
    if (showToast) this.toast.success('草稿已保存到本机。');
  }

  restoreDraft(showToast = true) {
    const raw = localStorage.getItem(this.draftKey);
    if (!raw) return;
    try {
      this.form.patchValue(JSON.parse(raw));
      if (showToast) this.toast.show('已恢复本机草稿。', 'info');
    } catch {
      localStorage.removeItem(this.draftKey);
      this.hasDraft = false;
    }
  }

  private buildPostFormData(value: { categoryId: number; title: string; tags: string; status: string; content: string }) {
    const formData = new FormData();
    formData.set('categoryId', String(Number(value.categoryId)));
    formData.set('title', value.title);
    formData.set('tags', this.normalizeTags(value.tags));
    formData.set('status', value.status);
    formData.set('content', value.content);
    this.files.forEach((file) => formData.append('images', file));
    return formData;
  }

  private normalizeTags(value: string) {
    return value
      .replace(/，|、/g, ',')
      .split(',')
      .map((item) => item.trim().replace(/^#/, '').slice(0, 16))
      .filter(Boolean)
      .slice(0, 6)
      .join(',');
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
            <div class="detail-meta"><span class="tag"><i class="bi {{ post.category.icon }}"></i> {{ post.category.name }}</span>@if (post.status === 'solved') { <span class="tag status-solved"><i class="bi bi-check2-circle"></i> 已解决</span> }@for (tag of post.tags || []; track tag) { <span class="tag subtle-tag">#{{ tag }}</span> }<span>{{ post.createdAt | dt }}</span><button class="btn btn-outline-secondary detail-back-link detail-back-inline" type="button" (click)="location.back()"><i class="bi bi-arrow-left"></i> 返回列表</button></div>
            <h1>{{ post.title }}</h1>
            <div class="author-line"><a [routerLink]="['/profiles', post.author.id]"><cb-avatar [user]="post.author" size="sm" /></a><div><a [routerLink]="['/profiles', post.author.id]">{{ post.author.nickname }}</a><cb-level [user]="post.author" /></div></div>
            <div class="post-body" [innerHTML]="post.content | richText"></div>
            @if (post.images.length) {
              <div class="post-images image-count-{{ post.images.length }}">@for (image of post.images; track image.id) { <a [href]="image.url" target="_blank" rel="noreferrer"><img [src]="image.url" alt="帖子图片" loading="lazy"></a> }</div>
            }
            <div class="action-row"><button class="btn ghost-action" [class.is-liked]="post.likedByCurrentUser" type="button" (click)="likePost()"><i class="bi bi-hand-thumbs-up"></i> {{ post.likeCount }}</button><button class="btn ghost-action" [class.is-bookmarked]="post.favoritedByCurrentUser" type="button" (click)="favoritePost()"><i class="bi bi-bookmark"></i> {{ post.favoriteCount }}</button>@if (post.author.id === auth.currentUser()?.id || auth.currentUser()?.isAdmin) { <a class="btn ghost-action" [routerLink]="['/forum/posts', post.id, 'edit']"><i class="bi bi-pencil-square"></i> 编辑</a><button class="btn ghost-action danger" type="button" (click)="deletePost()"><i class="bi bi-trash3"></i> 删除</button> } @else { <button class="btn ghost-action danger" type="button" (click)="report('post', post.id)"><i class="bi bi-flag"></i> 举报</button> }</div>
          </article>
        </div>
        <section class="comment-section">
          <div class="list-toolbar"><h2>评论</h2><span>{{ post.commentCount }} 条</span></div>
          <form class="comment-form main-comment-form" [formGroup]="commentForm" (ngSubmit)="submitComment()" novalidate>
            <div class="comment-capsule"><div class="mb-3"><label class="form-label" for="comment">评论</label><textarea id="comment" class="form-control" rows="3" data-autoresize="true" formControlName="content"></textarea></div><div class="comment-capsule-tools"><cb-emoji-drawer label="展开评论表情" (selected)="appendEmoji(commentForm.controls.content, $event)" /><button class="btn btn-primary comment-submit-button" type="submit"><i class="bi bi-send"></i> 发表评论</button></div></div>
          </form>
          @if (post.comments?.length) {
            <div class="comment-list">
              @for (comment of pagedComments; track comment.id) {
                <article class="comment-item" id="comment-{{ comment.id }}">
                  <div class="comment-head"><a [routerLink]="['/profiles', comment.author.id]"><cb-avatar [user]="comment.author" size="sm" /></a><div><a [routerLink]="['/profiles', comment.author.id]">{{ comment.author.nickname }}</a><span>{{ comment.createdAt | timeAgo }}</span></div></div>
                  <p [innerHTML]="comment.content | richText"></p>
                  <div class="comment-actions"><button class="link-button" type="button" (click)="likeComment(comment)"><i class="bi bi-hand-thumbs-up"></i> {{ comment.likeCount }}</button><button class="link-button" type="button" (click)="replyTarget = comment">回复</button>@if (comment.author.id === auth.currentUser()?.id || auth.currentUser()?.isAdmin) { <button class="link-button danger" type="button" (click)="deleteComment(comment)">删除</button> } @else { <button class="link-button danger" type="button" (click)="report('post_comment', comment.id)">举报</button> }</div>
                  @if (replyTarget?.id === comment.id) { <form class="inline-reply-form is-open" [formGroup]="replyForm" (ngSubmit)="submitReply(comment, comment)"><textarea class="form-control" rows="2" formControlName="content" placeholder="回复 {{ comment.author.nickname }}："></textarea><div class="inline-reply-actions"><cb-emoji-drawer label="打开回复表情" (selected)="appendEmoji(replyForm.controls.content, $event)" /><button class="btn btn-sm btn-primary" type="submit"><i class="bi bi-send"></i> 发送</button><button class="btn btn-sm btn-link" type="button" (click)="replyTarget = null">取消</button></div></form> }
                  @if (comment.replies?.length) {
                    <div class="reply-list">
                      @for (reply of comment.replies; track reply.id) {
                        <div class="reply-item"><strong>{{ reply.author.nickname }}</strong>@if (reply.replyTo) { <em class="reply-target">回复 {{ reply.replyTo.nickname }}</em> }<span>{{ reply.createdAt | timeAgo }}</span><p [innerHTML]="reply.content | richText"></p><div class="comment-actions"><button class="link-button" type="button" (click)="likeComment(reply)"><i class="bi" [class.bi-hand-thumbs-up-fill]="reply.likedByCurrentUser" [class.bi-hand-thumbs-up]="!reply.likedByCurrentUser"></i> {{ reply.likeCount }}</button><button class="link-button" type="button" (click)="replyTarget = reply">回复</button>@if (reply.author.id === auth.currentUser()?.id || auth.currentUser()?.isAdmin) { <button class="link-button danger" type="button" (click)="deleteComment(reply)">删除</button> } @else { <button class="link-button danger" type="button" (click)="report('post_comment', reply.id)">举报</button> }</div>@if (replyTarget?.id === reply.id) { <form class="inline-reply-form is-open" [formGroup]="replyForm" (ngSubmit)="submitReply(comment, reply)"><textarea class="form-control" rows="2" formControlName="content" placeholder="回复 {{ reply.author.nickname }}："></textarea><div class="inline-reply-actions"><cb-emoji-drawer label="打开回复表情" (selected)="appendEmoji(replyForm.controls.content, $event)" /><button class="btn btn-sm btn-primary" type="submit"><i class="bi bi-send"></i> 发送</button><button class="btn btn-sm btn-link" type="button" (click)="replyTarget = null">取消</button></div></form> }</div>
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

  favoritePost() {
    if (!this.post) return;
    this.forum.favoritePost(this.post.id).subscribe((response) => {
      if (!this.post) return;
      this.post.favoriteCount = response.data.favoriteCount;
      this.post.favoritedByCurrentUser = response.data.favorited;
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
