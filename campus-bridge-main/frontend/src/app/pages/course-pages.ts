import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, EMPTY, finalize, Subject, Subscription, switchMap, tap } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DialogService } from '../core/dialog.service';
import { Course, CourseReply, CourseReview, PaginationMeta } from '../models';
import { CourseService } from '../services/course.service';
import { ToastService } from '../core/toast.service';
import { RichTextPipe } from '../shared/rich-text.pipe';
import { ScoreTextPipe, TimeAgoPipe, TruncateTextPipe } from '../shared/pipes';
import { AvatarComponent, EmojiDrawerComponent, LoadingComponent, PageErrorComponent, PaginationComponent, StarsComponent } from '../shared/ui';
import { CourseListCardComponent } from '../shared/list-cards';
import { CourseInsightChartsComponent } from '../shared/course-insight-charts.component';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LoadingComponent, PageErrorComponent, PaginationComponent, CourseListCardComponent],
  template: `
    <div class="page-shell">
      <header class="tool-header image-header course-header">
        <div>
          <span class="header-kicker"><i class="bi bi-journal-bookmark" aria-hidden="true"></i> 课程口碑 · 评分</span>
          <h1>课程评价</h1>
          <p>按课程名或老师搜索，查看平均分、评价人数和最新反馈。</p>
        </div>
      </header>
      <form class="toolbar-surface course-search-rail" (submit)="$event.preventDefault(); applySearch()">
        <div class="search-row">
          <input class="form-control" type="search" [formControl]="q" placeholder="搜索课程名、老师或院系">
          <select class="form-select" [formControl]="semester" aria-label="学期筛选" (change)="applySearch()"><option value="">全部学期</option>@for (item of semesters; track item) { <option [value]="item">{{ item }}</option> }</select>
          <select class="form-select" [formControl]="sort" aria-label="排序方式" (change)="applySearch()"><option value="latest">最新加入</option><option value="score">评分最高</option><option value="reviews">评价最多</option></select>
          <button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button>
        </div>
      </form>
      @if (loading) {
        <cb-loading text="正在整理课程评价" label="课程评价加载中" />
      }
        @else if (errorMessage) {
          <cb-page-error [message]="errorMessage" (retry)="refresh()" />
        }
        @else if (courses.length) {
        <div class="course-list-stack">
          @for (course of courses; track course.id) {
            <cb-course-list-card [course]="course" />
          }
        </div>
        <cb-pagination [page]="pagination.page" [pageSize]="pagination.pageSize" [total]="pagination.total" (pageChange)="changePage($event)" />
      } @else { <div class="empty-state"><h3>没有找到课程</h3><p>换个课程名或老师名再试。</p></div> }
    </div>
  `,
})
export class CourseListPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly coursesApi = inject(CourseService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly searchTerms = new Subject<string>();
  private routeSub?: Subscription;
  private searchInputSub?: Subscription;
  private searchSub?: Subscription;
  courses: Course[] = [];
  semesters: string[] = [];
  loading = true;
  errorMessage = '';
  coursesPage = 1;
  readonly coursesPageSize = 6;
  readonly q = this.fb.nonNullable.control('');
  readonly sort = this.fb.nonNullable.control('latest');
  readonly semester = this.fb.nonNullable.control('');
  pagination: PaginationMeta = { page: 1, pageSize: this.coursesPageSize, total: 0, pageCount: 1 };

  ngOnInit() {
    this.searchInputSub = this.q.valueChanges.subscribe((value) => this.searchTerms.next(value.trim()));
    this.searchSub = this.searchTerms.pipe(debounceTime(300), distinctUntilChanged()).subscribe((q) => this.navigateList(q, this.sort.value, this.semester.value, 1));
    this.routeSub = this.route.queryParamMap.pipe(
      tap((params) => {
        const q = params.get('q') || '';
        const sort = params.get('sort') || 'latest';
        const semester = params.get('semester') || '';
        const page = Math.max(1, Number(params.get('page') || 1));
        this.coursesPage = page;
        this.loading = true;
        this.errorMessage = '';
        if (this.q.value !== q) this.q.setValue(q, { emitEvent: false });
        if (this.sort.value !== sort) this.sort.setValue(sort, { emitEvent: false });
        if (this.semester.value !== semester) this.semester.setValue(semester, { emitEvent: false });
      }),
      switchMap(() =>
        this.coursesApi.list({ q: this.q.value, sort: this.sort.value, semester: this.semester.value, page: this.coursesPage, pageSize: this.coursesPageSize }).pipe(
          catchError(() => {
            this.courses = [];
            this.pagination = { page: 1, pageSize: this.coursesPageSize, total: 0, pageCount: 1 };
            this.errorMessage = '课程列表加载失败，请稍后重试。';
            return EMPTY;
          }),
          finalize(() => (this.loading = false)),
        ),
      ),
    ).subscribe((data) => {
      this.courses = data.courses;
      this.semesters = data.semesters || [];
      this.pagination = data.pagination;
      this.coursesPage = data.pagination.page;
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.searchInputSub?.unsubscribe();
    this.searchSub?.unsubscribe();
  }

  applySearch() {
    this.navigateList(this.q.value.trim(), this.sort.value, this.semester.value, 1);
  }

  refresh() {
    this.navigateList(this.q.value.trim(), this.sort.value, this.semester.value, this.coursesPage);
  }

  changePage(page: number) {
    this.navigateList(this.q.value.trim(), this.sort.value, this.semester.value, page);
  }

  private navigateList(q: string, sort: string, semester: string, page: number) {
    this.router.navigate(['/courses'], {
      queryParams: {
        q: q || null,
        sort: sort === 'latest' ? null : sort,
        semester: semester || null,
        page: page > 1 ? page : null,
      },
    });
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, RichTextPipe, TimeAgoPipe, ScoreTextPipe, AvatarComponent, StarsComponent, EmojiDrawerComponent, LoadingComponent, PageErrorComponent, PaginationComponent, CourseInsightChartsComponent],
  template: `
    @if (course) {
      <div class="page-shell">
        <section class="course-detail-dashboard">
          <header class="course-detail-head">
            <div><a class="back-link" routerLink="/courses"><i class="bi bi-arrow-left"></i> 返回课程列表</a><h1>{{ course.name }}</h1><p>{{ course.teacher }} · {{ course.department || '未填写院系' }} · {{ course.semester || '学期未填写' }}</p></div>
            <div class="course-detail-media-score">
              <button class="course-detail-cover" type="button" (click)="imagePreviewOpen = true" [attr.aria-label]="'放大查看' + course.name + '课程图片'">
                <img [src]="course.imageUrl" [alt]="course.name + '课程图片'" loading="lazy">
              </button>
              <div class="score-block"><strong>{{ course.averageScore || '暂无' }}</strong><cb-stars [score]="course.averageScore" /><span>{{ course.reviewCount }} 人评价</span></div>
            </div>
          </header>
          <div class="course-detail-grid course-detail-score-grid">
            @defer (on idle) {
              <cb-course-insight-charts [dimensions]="course.dimensionAverages" [reviews]="reviews" />
            } @placeholder (minimum 160ms) {
              <div class="course-insight-panel course-insight-placeholder" aria-hidden="true">
                <article class="course-insight-card">
                  <div class="course-insight-skeleton-head"><span></span><em></em></div>
                  <div class="course-chart-skeleton radar"></div>
                </article>
                <article class="course-insight-card">
                  <div class="course-insight-skeleton-head"><span></span><em></em></div>
                  <div class="course-chart-skeleton word"></div>
                </article>
              </div>
            }
            <aside class="content-surface score-distribution-surface">
              <div class="score-distribution-head">
                <h2>评分分布</h2>
                @if (activeScoreFilter) {
                  <button type="button" class="link-button score-filter-clear" (click)="clearScoreFilter()">全部</button>
                }
              </div>
              <div class="score-bars" aria-label="按评分筛选课程评价">
                @for (score of scoreKeys; track score) {
                  <button type="button" class="score-bar score-bar-{{ score }}" [class.active]="activeScoreFilter === score" [class.is-muted]="activeScoreFilter !== null && activeScoreFilter !== score" (click)="toggleScoreFilter(score)" [attr.aria-pressed]="activeScoreFilter === score" [attr.aria-label]="'筛选 ' + score + ' 分评价，共 ' + distribution[score] + ' 条'">
                    <span>{{ score }} 分</span>
                    <div><i [style.width.%]="course.reviewCount ? distribution[score] / course.reviewCount * 100 : 0"></i></div>
                    <em>{{ distribution[score] }}</em>
                  </button>
                }
              </div>
            </aside>
          </div>
        </section>
        <section class="review-list-section">
          <div class="list-toolbar course-review-toolbar"><div class="review-sort-group"><button type="button" [class.active]="reviewSort === 'hot'" (click)="setReviewSort('hot')">高赞</button><button type="button" [class.active]="reviewSort === 'latest'" (click)="setReviewSort('latest')">最新</button><button type="button" [class.active]="reviewSort === 'mine'" (click)="setReviewSort('mine')">我的评价</button>@if (activeScoreFilter) { <button type="button" class="active-score-filter" (click)="clearScoreFilter()">{{ activeScoreFilter }} 分</button> }<span>{{ sortedReviews.length }} 条</span></div><button class="btn btn-primary course-review-open-button" type="button" (click)="openReviewModal()"><i class="bi bi-pencil-square"></i> {{ existingReview ? '编辑评价' : '发布评价' }}</button></div>
          @if (reviews.length) {
            <div class="review-list">
              @for (review of pagedReviews; track review.id) {
                <article class="review-item">
                  <div class="comment-head">
                    @if (review.isAnonymous) {
                      <span><cb-avatar [user]="review.author" size="sm" /></span>
                      <div><strong>{{ review.author.nickname }}</strong><span>{{ review.createdAt | timeAgo }} · 匿名评价</span></div>
                    } @else {
                      <a [routerLink]="['/profiles', review.author.id]"><cb-avatar [user]="review.author" size="sm" /></a><div><a [routerLink]="['/profiles', review.author.id]">{{ review.author.nickname }}</a><span>{{ review.createdAt | timeAgo }}</span></div>
                    }
                  </div>
                  <div class="review-score-line">
                    <div class="review-score"><cb-stars [score]="review.score" /> <span>{{ review.score | scoreText }}</span></div>
                    <div class="review-dimension-strip" aria-label="单条评价维度">
                      @for (item of dimensionFields; track item.key) {
                        <span>{{ item.label }} <b>{{ review.dimensions[item.key] || 0 }}</b></span>
                      }
                    </div>
                  </div>
                  <p [innerHTML]="review.content | richText"></p>
                  <div class="comment-actions"><button class="link-button" type="button" (click)="likeReview(review)"><i class="bi bi-hand-thumbs-up"></i> {{ review.likeCount }}</button><button class="link-button" type="button" (click)="replyTarget = review">回复</button>@if (canDeleteReview(review)) { <button class="link-button danger" type="button" (click)="deleteReview(review)"><i class="bi bi-trash3"></i> 删除</button> } @else { <button class="link-button danger" type="button" (click)="report('review', review.id)"><i class="bi bi-flag"></i> 举报</button> }</div>
                  @if (replyTarget?.id === review.id) { <form class="reply-form is-open" [formGroup]="replyForm" (ngSubmit)="submitReply(review)"><textarea class="form-control" rows="2" formControlName="content" placeholder="写下回复"></textarea><div class="composer-toolbar compact"><cb-emoji-drawer label="打开回复表情" (selected)="appendEmoji(replyForm.controls.content, $event)" /><button class="btn btn-sm btn-primary" type="submit">回复</button></div></form> }
                  @if (review.replies?.length) { <div class="reply-list">@for (reply of review.replies; track reply.id) { <div class="reply-item"><strong>{{ reply.author.nickname }}</strong>@if (reply.replyTo) { <em class="reply-target">回复 {{ reply.replyTo.nickname }}</em> }<span>{{ reply.createdAt | timeAgo }}</span><p [innerHTML]="reply.content | richText"></p><div class="comment-actions"><button class="link-button" type="button" (click)="likeReply(reply)"><i class="bi" [class.bi-hand-thumbs-up-fill]="reply.likedByCurrentUser" [class.bi-hand-thumbs-up]="!reply.likedByCurrentUser"></i> {{ reply.likeCount }}</button>@if (canDeleteReply(reply)) { <button class="link-button danger" type="button" (click)="deleteReply(reply)"><i class="bi bi-trash3"></i> 删除</button> } @else { <button class="link-button danger" type="button" (click)="report('reply', reply.id)"><i class="bi bi-flag"></i> 举报</button> }</div></div> }</div> }
                </article>
              }
            </div>
            <cb-pagination [page]="reviewsPage" [pageSize]="reviewsPageSize" [total]="sortedReviews.length" (pageChange)="reviewsPage = $event" />
          } @else { <div class="empty-state small">还没有课程评价，写下第一条。</div> }
        </section>
      </div>
      @if (reviewModalOpen) {
        <div class="course-review-modal-backdrop" (click)="closeReviewModal()" (keydown.escape)="closeReviewModal()" tabindex="-1">
          <section class="content-surface review-composer-surface course-review-modal" role="dialog" aria-modal="true" aria-labelledby="courseReviewModalTitle" (click)="$event.stopPropagation()">
            <button type="button" class="icon-button course-review-modal-close" aria-label="关闭评价弹窗" (click)="closeReviewModal()"><i class="bi bi-x-lg"></i></button>
            <h2 id="courseReviewModalTitle">{{ existingReview ? '编辑课程评价' : '发布课程评价' }}</h2>
            <form [formGroup]="reviewForm" (ngSubmit)="submitReview()" novalidate>
              <div class="rating-control">
                <input type="hidden" formControlName="score">
                <div class="rating-stars rating-star-control" aria-label="选择 1 到 10 分" (mouseleave)="clearRatingHover()">
                  @for (star of [1,2,3,4,5]; track star) {
                    <span class="rating-star-shell"><i class="bi" [class.bi-star-fill]="ratingPreviewScore >= star * 2" [class.bi-star-half]="ratingPreviewScore === star * 2 - 1" [class.bi-star]="ratingPreviewScore < star * 2 - 1"></i><button type="button" class="rating-half left" (mouseenter)="setRatingHover(star * 2 - 1)" (focus)="setRatingHover(star * 2 - 1)" (blur)="clearRatingHover()" (click)="setReviewScore(star * 2 - 1)" [attr.aria-label]="star * 2 - 1 + ' 分'"></button><button type="button" class="rating-half right" (mouseenter)="setRatingHover(star * 2)" (focus)="setRatingHover(star * 2)" (blur)="clearRatingHover()" (click)="setReviewScore(star * 2)" [attr.aria-label]="star * 2 + ' 分'"></button></span>
                  }
                </div>
                <div class="rating-text">{{ ratingHoverScore ? '预览评分' : '当前评分' }}：<span>{{ ratingPreviewScore | scoreText }}</span></div>
              </div>
              <div class="review-dimension-editor" formGroupName="dimensions" aria-label="课程评价维度">
                @for (item of dimensionFields; track item.key) {
                  <label>
                    <span>{{ item.label }}</span>
                    <input type="range" min="1" max="5" step="1" [formControlName]="item.key">
                    <b>{{ reviewForm.controls.dimensions.controls[item.key].value }} / 5</b>
                  </label>
                }
              </div>
              <label class="review-anonymous-toggle"><input type="checkbox" formControlName="isAnonymous"> <span>匿名展示评价，后台仍保留可追溯记录</span></label>
              <div class="mb-3"><label class="form-label" for="reviewContent">评价内容</label><textarea id="reviewContent" class="form-control" rows="5" formControlName="content"></textarea></div>
              <div class="composer-toolbar"><cb-emoji-drawer label="打开评价表情" (selected)="appendEmoji(reviewForm.controls.content, $event)" /><button class="btn btn-primary" type="submit"><i class="bi bi-check2-circle"></i> {{ existingReview ? '更新评价' : '提交评价' }}</button></div>
            </form>
          </section>
        </div>
      }
      @if (imagePreviewOpen) {
        <div class="course-image-lightbox" role="dialog" aria-modal="true" [attr.aria-label]="course.name + '课程图片预览'" (click)="imagePreviewOpen = false">
          <figure (click)="$event.stopPropagation()">
            <button type="button" class="icon-button" (click)="imagePreviewOpen = false" aria-label="关闭图片预览"><i class="bi bi-x-lg"></i></button>
            <img [src]="course.imageUrl" [alt]="course.name + '课程图片大图'">
            @if (course.imageSource) { <figcaption><a [href]="course.imageSource" target="_blank" rel="noreferrer">图片来源</a></figcaption> }
          </figure>
        </div>
      }
    } @else if (errorMessage) {
      <div class="page-shell">
        <cb-page-error [message]="errorMessage" (retry)="load()" />
      </div>
    } @else {
      <div class="page-shell">
        <cb-loading text="正在读取课程详情" label="课程详情加载中" />
      </div>
    }
  `,
})
export class CourseDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly coursesApi = inject(CourseService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  readonly auth = inject(AuthService);
  course: Course | null = null;
  existingReview: CourseReview | null = null;
  distribution: Record<number, number> = {};
  scoreKeys = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  reviews: CourseReview[] = [];
  replyTarget: CourseReview | null = null;
  reviewsPage = 1;
  reviewSort: 'hot' | 'latest' | 'mine' = 'hot';
  imagePreviewOpen = false;
  reviewModalOpen = false;
  ratingHoverScore: number | null = null;
  activeScoreFilter: number | null = null;
  errorMessage = '';
  readonly reviewsPageSize = 8;
  readonly dimensionFields = [
    { key: 'interaction' as const, label: '课堂互动' },
    { key: 'homework' as const, label: '作业压力' },
    { key: 'recommendation' as const, label: '推荐指数' },
    { key: 'clarity' as const, label: '内容清晰' },
    { key: 'practice' as const, label: '实践含量' },
    { key: 'grading' as const, label: '给分透明' },
  ];
  readonly reviewForm = this.fb.nonNullable.group({
    score: [8, [Validators.min(1), Validators.max(10)]],
    dimensions: this.fb.nonNullable.group({
      interaction: [3, [Validators.min(1), Validators.max(5)]],
      homework: [3, [Validators.min(1), Validators.max(5)]],
      recommendation: [3, [Validators.min(1), Validators.max(5)]],
      clarity: [3, [Validators.min(1), Validators.max(5)]],
      practice: [3, [Validators.min(1), Validators.max(5)]],
      grading: [3, [Validators.min(1), Validators.max(5)]],
    }),
    isAnonymous: [false],
    content: ['', [Validators.required, Validators.maxLength(1000)]],
  });
  readonly replyForm = this.fb.nonNullable.group({ content: ['', [Validators.required, Validators.maxLength(500)]] });

  get pagedReviews() {
    return pageSlice(this.sortedReviews, this.reviewsPage, this.reviewsPageSize);
  }

  get sortedReviews() {
    const currentUserId = this.auth.currentUser()?.id;
    const rows = this.activeScoreFilter ? this.reviews.filter((review) => review.score === this.activeScoreFilter) : [...this.reviews];
    if (this.reviewSort === 'mine') return rows.filter((review) => review.author.id === currentUserId);
    if (this.reviewSort === 'latest') return rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return rows.sort((a, b) => b.likeCount - a.likeCount || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  get ratingPreviewScore() {
    return this.ratingHoverScore ?? this.reviewForm.controls.score.value;
  }

  ngOnInit() {
    this.load();
  }

  load() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.errorMessage = '';
    if (!Number.isFinite(id) || id <= 0) {
      this.course = null;
      this.errorMessage = '课程不存在或链接无效，请返回课程列表重新选择。';
      return;
    }
    this.coursesApi.detail(id).pipe(
      catchError(() => {
        this.course = null;
        this.errorMessage = '课程详情加载失败，请稍后重试。';
        return EMPTY;
      }),
    ).subscribe((data) => {
      this.course = data.course;
      this.existingReview = data.existingReview;
      this.distribution = data.distribution;
      this.reviews = data.reviews;
      const maxPage = Math.max(1, Math.ceil(this.sortedReviews.length / this.reviewsPageSize));
      this.reviewsPage = Math.min(this.reviewsPage, maxPage);
      if (data.existingReview) this.reviewForm.patchValue({ score: data.existingReview.score, dimensions: data.existingReview.dimensions, isAnonymous: data.existingReview.isAnonymous, content: data.existingReview.content });
    });
  }

  setReviewSort(sort: 'hot' | 'latest' | 'mine') {
    this.reviewSort = sort;
    this.reviewsPage = 1;
  }

  appendEmoji(control: { value: string; setValue: (value: string) => void }, emoji: string) {
    control.setValue(`${control.value || ''}${emoji}`);
  }

  setReviewScore(score: number) {
    this.reviewForm.controls.score.setValue(score);
    this.ratingHoverScore = score;
  }

  setRatingHover(score: number) {
    this.ratingHoverScore = score;
  }

  clearRatingHover() {
    this.ratingHoverScore = null;
  }

  toggleScoreFilter(score: number) {
    this.activeScoreFilter = this.activeScoreFilter === score ? null : score;
    this.reviewsPage = 1;
  }

  clearScoreFilter() {
    this.activeScoreFilter = null;
    this.reviewsPage = 1;
  }

  openReviewModal() {
    this.reviewModalOpen = true;
  }

  closeReviewModal() {
    this.reviewModalOpen = false;
  }

  submitReview() {
    if (!this.course || this.reviewForm.invalid) return;
    const value = this.reviewForm.getRawValue();
    this.coursesApi.review(this.course.id, value).subscribe((response) => {
      this.toast.success(response.message);
      this.reviewModalOpen = false;
      this.load();
    });
  }

  submitReply(review: CourseReview) {
    if (this.replyForm.invalid) return;
    this.coursesApi.reply(review.id, { content: this.replyForm.value.content || '' }).subscribe((response) => {
      this.toast.success(response.message);
      this.replyForm.reset();
      this.replyTarget = null;
      this.load();
    });
  }

  likeReview(review: CourseReview) {
    this.coursesApi.likeReview(review.id).subscribe((response) => {
      review.likeCount = response.data.likeCount;
      review.likedByCurrentUser = response.data.liked;
      this.toast.show(response.message, 'info');
    });
  }

  async deleteReview(review: CourseReview) {
    if (!(await this.dialog.confirm({ title: '删除课程评价', message: '确定删除这条课程评价吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.coursesApi.deleteReview(review.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.load();
    });
  }

  likeReply(reply: CourseReply) {
    this.coursesApi.likeReply(reply.id).subscribe((response) => {
      reply.likeCount = response.data.likeCount;
      reply.likedByCurrentUser = response.data.liked;
      this.toast.show(response.message, 'info');
    });
  }

  async deleteReply(reply: CourseReply) {
    if (!(await this.dialog.confirm({ title: '删除回复', message: '确定删除这条回复吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.coursesApi.deleteReply(reply.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.load();
    });
  }

  async report(targetType: 'review' | 'reply', targetId: number) {
    const description = await this.dialog.prompt({ title: '提交举报', label: '举报说明（可选，最多 300 字）', maxLength: 300, textarea: true, confirmText: '提交' });
    if (description === null) return;
    this.coursesApi.report(targetType, targetId, { reason: 'other', description }).subscribe((response) => this.toast.success(response.message));
  }

  canDeleteReview(review: CourseReview) {
    const user = this.auth.currentUser();
    return !!user && (user.isAdmin || review.realAuthorId === user.id || review.author.id === user.id);
  }

  canDeleteReply(reply: CourseReply) {
    const user = this.auth.currentUser();
    return !!user && (user.isAdmin || reply.author.id === user.id);
  }
}

function pageSlice<T>(items: T[], page: number, pageSize: number) {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}
