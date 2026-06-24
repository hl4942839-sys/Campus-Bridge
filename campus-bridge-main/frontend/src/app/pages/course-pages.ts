import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DialogService } from '../core/dialog.service';
import { Course, CourseReply, CourseReview } from '../models';
import { CourseService } from '../services/course.service';
import { ToastService } from '../core/toast.service';
import { RichTextPipe } from '../shared/rich-text.pipe';
import { ScoreTextPipe, TimeAgoPipe, TruncateTextPipe } from '../shared/pipes';
import { AvatarComponent, EmojiDrawerComponent, LoadingComponent, PaginationComponent, StarsComponent } from '../shared/ui';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, AvatarComponent, StarsComponent, TimeAgoPipe, TruncateTextPipe, LoadingComponent, PaginationComponent],
  template: `
    <div class="page-shell">
      <header class="tool-header image-header course-header"><div><h1>课程评价</h1><p>按课程名或老师搜索，查看平均分、评价人数和最新反馈。</p></div></header>
      <form class="toolbar-surface" (submit)="$event.preventDefault(); applySearch()">
        <div class="search-row">
          <input class="form-control" type="search" [formControl]="q" placeholder="搜索课程名、老师或院系">
          <select class="form-select" [formControl]="sort" aria-label="排序方式"><option value="latest">最新加入</option><option value="score">评分最高</option><option value="reviews">评价最多</option></select>
          <button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button>
        </div>
      </form>
      @if (loading) {
        <cb-loading text="正在整理课程评价" label="课程评价加载中" />
      }
      @else if (courses.length) {
        <div class="course-list-stack">
          @for (course of pagedCourses; track course.id) {
            <article class="course-list-card">
              <a class="course-list-cover" [routerLink]="['/courses', course.id]" [attr.aria-label]="'查看' + course.name">
                <img [src]="course.imageUrl" [alt]="course.name + '课程图片'" loading="lazy">
              </a>
              <div class="course-list-main">
                <h2><a [routerLink]="['/courses', course.id]">{{ course.name }}</a></h2>
                <p>{{ course.teacher }} · {{ course.department || '未填写院系' }} · {{ course.semester || '学期未填写' }}</p>
                @if (course.description) { <span>{{ course.description | truncateText:70 }}</span> }
              </div>
              <div class="course-list-score">
                <strong>{{ course.averageScore || '暂无' }}</strong>
                <cb-stars [score]="course.averageScore" />
                <span>{{ course.reviewCount }} 条评价</span>
              </div>
              <aside class="course-hot-review">
                @if (course.hotReview) {
                  <div class="hot-review-head">
                    <a [routerLink]="['/profiles', course.hotReview.author.id]"><cb-avatar [user]="course.hotReview.author" size="sm" /></a>
                    <div><strong>{{ course.hotReview.author.nickname }}</strong><span>{{ course.hotReview.createdAt | timeAgo }}</span></div>
                    <em><i class="bi bi-hand-thumbs-up-fill"></i> {{ course.hotReview.likeCount }}</em>
                  </div>
                  <p>{{ course.hotReview.content | truncateText:96 }}</p>
                } @else {
                  <div class="hot-review-empty"><i class="bi bi-chat-square-text"></i><span>还没有热评</span></div>
                }
              </aside>
            </article>
          }
        </div>
        <cb-pagination [page]="coursesPage" [pageSize]="coursesPageSize" [total]="courses.length" (pageChange)="coursesPage = $event" />
      } @else { <div class="empty-state"><h3>没有找到课程</h3><p>换个课程名或老师名再试。</p></div> }
    </div>
  `,
})
export class CourseListPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly coursesApi = inject(CourseService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  courses: Course[] = [];
  loading = true;
  coursesPage = 1;
  readonly coursesPageSize = 6;
  readonly q = this.fb.nonNullable.control('');
  readonly sort = this.fb.nonNullable.control('latest');

  get pagedCourses() {
    return pageSlice(this.courses, this.coursesPage, this.coursesPageSize);
  }

  ngOnInit() {
    this.route.queryParamMap.subscribe((params) => {
      const q = params.get('q') || '';
      const sort = params.get('sort') || 'latest';
      if (this.q.value !== q) this.q.setValue(q, { emitEvent: false });
      if (this.sort.value !== sort) this.sort.setValue(sort, { emitEvent: false });
      this.load();
    });
  }

  applySearch() {
    this.router.navigate(['/courses'], { queryParams: { q: this.q.value.trim() || null, sort: this.sort.value === 'latest' ? null : this.sort.value } });
  }

  load() {
    this.loading = true;
    this.coursesApi.list({ q: this.q.value, sort: this.sort.value }).pipe(finalize(() => (this.loading = false))).subscribe((data) => {
      this.courses = data.courses;
      this.coursesPage = 1;
    });
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, RichTextPipe, TimeAgoPipe, ScoreTextPipe, AvatarComponent, StarsComponent, EmojiDrawerComponent, LoadingComponent, PaginationComponent],
  template: `
    @if (course) {
      <div class="page-shell">
        <header class="course-detail-head">
          <div><a class="back-link" routerLink="/courses"><i class="bi bi-arrow-left"></i> 返回课程列表</a><h1>{{ course.name }}</h1><p>{{ course.teacher }} · {{ course.department || '未填写院系' }} · {{ course.semester || '学期未填写' }}</p></div>
          <div class="course-detail-media-score">
            <button class="course-detail-cover" type="button" (click)="imagePreviewOpen = true" [attr.aria-label]="'放大查看' + course.name + '课程图片'">
              <img [src]="course.imageUrl" [alt]="course.name + '课程图片'" loading="lazy">
            </button>
            <div class="score-block"><strong>{{ course.averageScore || '暂无' }}</strong><cb-stars [score]="course.averageScore" /><span>{{ course.reviewCount }} 人评价</span></div>
          </div>
        </header>
        <div class="course-detail-grid">
          <section class="content-surface review-composer-surface">
            <h2>提交评价</h2>
            <form [formGroup]="reviewForm" (ngSubmit)="submitReview()" novalidate>
              <div class="rating-control">
                <input type="hidden" formControlName="score">
                <div class="rating-stars rating-star-control" aria-label="选择 1 到 10 分">
                  @for (star of [1,2,3,4,5]; track star) {
                    <span class="rating-star-shell"><i class="bi" [class.bi-star-fill]="reviewForm.value.score! >= star * 2" [class.bi-star-half]="reviewForm.value.score === star * 2 - 1" [class.bi-star]="reviewForm.value.score! < star * 2 - 1"></i><button type="button" class="rating-half left" (click)="reviewForm.controls.score.setValue(star * 2 - 1)" [attr.aria-label]="star * 2 - 1 + ' 分'"></button><button type="button" class="rating-half right" (click)="reviewForm.controls.score.setValue(star * 2)" [attr.aria-label]="star * 2 + ' 分'"></button></span>
                  }
                </div>
                <div class="rating-text">当前评分：<span>{{ reviewForm.value.score | scoreText }}</span></div>
              </div>
              <div class="mb-3"><label class="form-label" for="reviewContent">评价内容</label><textarea id="reviewContent" class="form-control" rows="5" formControlName="content"></textarea></div>
              <div class="composer-toolbar"><cb-emoji-drawer label="打开评价表情" (selected)="appendEmoji(reviewForm.controls.content, $event)" /><button class="btn btn-primary" type="submit"><i class="bi bi-check2-circle"></i> {{ existingReview ? '更新评价' : '提交评价' }}</button></div>
            </form>
          </section>
          <aside class="content-surface score-distribution-surface"><h2>评分分布</h2><div class="score-bars">@for (score of scoreKeys; track score) { <div class="score-bar score-bar-{{ score }}"><span>{{ score }} 分</span><div><i [style.width.%]="course.reviewCount ? distribution[score] / course.reviewCount * 100 : 0"></i></div><em>{{ distribution[score] }}</em></div> }</div></aside>
        </div>
        <section class="review-list-section">
          <div class="list-toolbar"><h2>课程评价</h2><span>{{ reviews.length }} 条</span></div>
          @if (reviews.length) {
            <div class="review-list">
              @for (review of pagedReviews; track review.id) {
                <article class="review-item">
                  <div class="comment-head"><a [routerLink]="['/profiles', review.author.id]"><cb-avatar [user]="review.author" size="sm" /></a><div><a [routerLink]="['/profiles', review.author.id]">{{ review.author.nickname }}</a><span>{{ review.createdAt | timeAgo }}</span></div></div>
                  <div class="review-score"><cb-stars [score]="review.score" /> <span>{{ review.score | scoreText }}</span></div>
                  <p [innerHTML]="review.content | richText"></p>
                  <div class="comment-actions"><button class="link-button" type="button" (click)="likeReview(review)"><i class="bi bi-hand-thumbs-up"></i> {{ review.likeCount }}</button><button class="link-button" type="button" (click)="replyTarget = review">回复</button>@if (canDeleteReview(review)) { <button class="link-button danger" type="button" (click)="deleteReview(review)"><i class="bi bi-trash3"></i> 删除</button> } @else { <button class="link-button danger" type="button" (click)="report('review', review.id)"><i class="bi bi-flag"></i> 举报</button> }</div>
                  @if (replyTarget?.id === review.id) { <form class="reply-form is-open" [formGroup]="replyForm" (ngSubmit)="submitReply(review)"><textarea class="form-control" rows="2" formControlName="content" placeholder="写下回复"></textarea><div class="composer-toolbar compact"><cb-emoji-drawer label="打开回复表情" (selected)="appendEmoji(replyForm.controls.content, $event)" /><button class="btn btn-sm btn-primary" type="submit">回复</button></div></form> }
                  @if (review.replies?.length) { <div class="reply-list">@for (reply of review.replies; track reply.id) { <div class="reply-item"><strong>{{ reply.author.nickname }}</strong>@if (reply.replyTo) { <em class="reply-target">回复 @{{ reply.replyTo.nickname }}</em> }<span>{{ reply.createdAt | timeAgo }}</span><p [innerHTML]="reply.content | richText"></p><div class="comment-actions"><button class="link-button" type="button" (click)="likeReply(reply)"><i class="bi" [class.bi-hand-thumbs-up-fill]="reply.likedByCurrentUser" [class.bi-hand-thumbs-up]="!reply.likedByCurrentUser"></i> {{ reply.likeCount }}</button>@if (canDeleteReply(reply)) { <button class="link-button danger" type="button" (click)="deleteReply(reply)"><i class="bi bi-trash3"></i> 删除</button> } @else { <button class="link-button danger" type="button" (click)="report('reply', reply.id)"><i class="bi bi-flag"></i> 举报</button> }</div></div> }</div> }
                </article>
              }
            </div>
            <cb-pagination [page]="reviewsPage" [pageSize]="reviewsPageSize" [total]="reviews.length" (pageChange)="reviewsPage = $event" />
          } @else { <div class="empty-state small">还没有课程评价，写下第一条。</div> }
        </section>
      </div>
      @if (imagePreviewOpen) {
        <div class="course-image-lightbox" role="dialog" aria-modal="true" [attr.aria-label]="course.name + '课程图片预览'" (click)="imagePreviewOpen = false">
          <figure (click)="$event.stopPropagation()">
            <button type="button" class="icon-button" (click)="imagePreviewOpen = false" aria-label="关闭图片预览"><i class="bi bi-x-lg"></i></button>
            <img [src]="course.imageUrl" [alt]="course.name + '课程图片大图'">
            @if (course.imageSource) { <figcaption><a [href]="course.imageSource" target="_blank" rel="noreferrer">图片来源</a></figcaption> }
          </figure>
        </div>
      }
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
  imagePreviewOpen = false;
  readonly reviewsPageSize = 8;
  readonly reviewForm = this.fb.nonNullable.group({ score: [8, [Validators.min(1), Validators.max(10)]], content: ['', [Validators.required, Validators.maxLength(1000)]] });
  readonly replyForm = this.fb.nonNullable.group({ content: ['', [Validators.required, Validators.maxLength(500)]] });

  get pagedReviews() {
    return pageSlice(this.reviews, this.reviewsPage, this.reviewsPageSize);
  }

  ngOnInit() {
    this.load();
  }

  load() {
    this.coursesApi.detail(Number(this.route.snapshot.paramMap.get('id'))).subscribe((data) => {
      this.course = data.course;
      this.existingReview = data.existingReview;
      this.distribution = data.distribution;
      this.reviews = data.reviews;
      const maxPage = Math.max(1, Math.ceil(this.reviews.length / this.reviewsPageSize));
      this.reviewsPage = Math.min(this.reviewsPage, maxPage);
      if (data.existingReview) this.reviewForm.patchValue({ score: data.existingReview.score, content: data.existingReview.content });
    });
  }

  appendEmoji(control: { value: string; setValue: (value: string) => void }, emoji: string) {
    control.setValue(`${control.value || ''}${emoji}`);
  }

  submitReview() {
    if (!this.course || this.reviewForm.invalid) return;
    this.coursesApi.review(this.course.id, this.reviewForm.getRawValue()).subscribe((response) => {
      this.toast.success(response.message);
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
    return !!user && (user.isAdmin || review.author.id === user.id);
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
