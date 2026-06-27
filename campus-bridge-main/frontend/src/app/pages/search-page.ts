import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, EMPTY, finalize, Subject, Subscription, switchMap, tap } from 'rxjs';
import { Activity, Course, Post, User } from '../models';
import { SearchService } from '../services/search.service';
import { TimeAgoPipe, TruncateTextPipe } from '../shared/pipes';
import { AvatarComponent, LoadingComponent, PageErrorComponent } from '../shared/ui';

type SearchTab = 'all' | 'posts' | 'courses' | 'users' | 'activities';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TimeAgoPipe, TruncateTextPipe, AvatarComponent, LoadingComponent, PageErrorComponent],
  template: `
    <div class="page-shell search-page-shell">
      <header class="tool-header image-header search-image-header">
        <div>
          <span class="header-kicker"><i class="bi bi-search" aria-hidden="true"></i> 全站搜索</span>
          <h1>一次搜索校园内容</h1>
          <p>同时查找帖子、课程、同学和个人动态，快速回到对应业务页面。</p>
        </div>
      </header>

      <form class="toolbar-surface search-command-rail" (submit)="$event.preventDefault(); applySearch()">
        <div class="search-row">
          <input class="form-control" type="search" [formControl]="q" placeholder="搜索帖子、课程、同学或动态">
          <button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button>
        </div>
      </form>

      <section class="search-tabs" aria-label="搜索结果类型">
        @for (tab of tabs; track tab.key) {
          <button type="button" [class.active]="activeTab === tab.key" (click)="activeTab = tab.key">
            <span>{{ tab.label }}</span><b>{{ tab.count }}</b>
          </button>
        }
      </section>

      @if (loading) {
        <cb-loading text="正在聚合搜索结果" label="全站搜索加载中" />
      } @else if (errorMessage) {
        <cb-page-error [message]="errorMessage" (retry)="applySearch()" />
      } @else if (!query) {
        <div class="empty-state"><h2>输入关键词开始搜索</h2><p>可以搜索课程名、老师、帖子标题、同学昵称或动态内容。</p></div>
      } @else if (!total) {
        <div class="empty-state"><h2>没有找到相关内容</h2><p>换一个更短的关键词，或回到论坛、课程页使用细分筛选。</p></div>
      } @else {
        <div class="global-result-grid">
          @if (showSection('posts')) {
            <section class="global-result-section">
              <div class="list-toolbar"><h2>帖子</h2><a routerLink="/forum" [queryParams]="{ q: query }">查看论坛结果</a></div>
              @for (post of posts; track post.id) {
                <a class="global-result-row" [routerLink]="['/forum/posts', post.id]">
                  <i class="bi {{ post.category.icon }}" aria-hidden="true"></i>
                  <span><strong>{{ post.title }}</strong><em>{{ post.content | truncateText:88 }}</em></span>
                  <small>{{ post.createdAt | timeAgo }}</small>
                </a>
              } @empty { <p class="global-result-empty">没有相关帖子。</p> }
            </section>
          }

          @if (showSection('courses')) {
            <section class="global-result-section">
              <div class="list-toolbar"><h2>课程</h2><a routerLink="/courses" [queryParams]="{ q: query }">查看课程结果</a></div>
              @for (course of courses; track course.id) {
                <a class="global-result-row course-result" [routerLink]="['/courses', course.id]">
                  <img [src]="course.imageUrl" [alt]="course.name + '课程图'" loading="lazy">
                  <span><strong>{{ course.name }}</strong><em>{{ course.teacher }} · {{ course.department || '院系未填写' }} · {{ course.semester || '学期未填写' }}</em></span>
                  <small><b>{{ course.averageScore || '暂无' }}</b> 分</small>
                </a>
              } @empty { <p class="global-result-empty">没有相关课程。</p> }
            </section>
          }

          @if (showSection('users')) {
            <section class="global-result-section">
              <div class="list-toolbar"><h2>同学</h2><span>{{ users.length }} 位</span></div>
              @for (user of users; track user.id) {
                <a class="global-result-row user-result" [routerLink]="['/profiles', user.id]">
                  <cb-avatar [user]="user" size="sm" />
                  <span><strong>{{ user.nickname }}</strong><em>@{{ user.username }} · {{ user.bio || '还没有签名' }}</em></span>
                  <small>{{ user.level.name }}</small>
                </a>
              } @empty { <p class="global-result-empty">没有相关同学。</p> }
            </section>
          }

          @if (showSection('activities')) {
            <section class="global-result-section">
              <div class="list-toolbar"><h2>动态</h2><span>{{ activities.length }} 条</span></div>
              @for (activity of activities; track activity.id) {
                <a class="global-result-row" [routerLink]="['/profiles', activity.author.id]">
                  <cb-avatar [user]="activity.author" size="sm" />
                  <span><strong>{{ activity.author.nickname }}</strong><em>{{ activity.content | truncateText:96 }}</em></span>
                  <small>{{ activity.createdAt | timeAgo }}</small>
                </a>
              } @empty { <p class="global-result-empty">没有可见动态。</p> }
            </section>
          }
        </div>
      }
    </div>
  `,
})
export class SearchPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly searchApi = inject(SearchService);
  private readonly searchTerms = new Subject<string>();
  private routeSub?: Subscription;
  private inputSub?: Subscription;
  private searchSub?: Subscription;
  readonly q = this.fb.nonNullable.control('');
  activeTab: SearchTab = 'all';
  query = '';
  loading = false;
  errorMessage = '';
  total = 0;
  posts: Post[] = [];
  courses: Course[] = [];
  users: User[] = [];
  activities: Activity[] = [];

  get tabs() {
    return [
      { key: 'all' as const, label: '全部', count: this.total },
      { key: 'posts' as const, label: '帖子', count: this.posts.length },
      { key: 'courses' as const, label: '课程', count: this.courses.length },
      { key: 'users' as const, label: '同学', count: this.users.length },
      { key: 'activities' as const, label: '动态', count: this.activities.length },
    ];
  }

  ngOnInit() {
    this.inputSub = this.q.valueChanges.subscribe((value) => this.searchTerms.next(value.trim()));
    this.searchSub = this.searchTerms.pipe(debounceTime(320), distinctUntilChanged()).subscribe((value) => this.navigate(value));
    this.routeSub = this.route.queryParamMap.pipe(
      tap((params) => {
        const q = (params.get('q') || '').trim();
        const tab = (params.get('type') || 'all') as SearchTab;
        this.query = q;
        this.activeTab = ['all', 'posts', 'courses', 'users', 'activities'].includes(tab) ? tab : 'all';
        this.errorMessage = '';
        this.total = 0;
        if (this.q.value !== q) this.q.setValue(q, { emitEvent: false });
        this.loading = !!q;
      }),
      switchMap(() => {
        if (!this.query) {
          this.posts = [];
          this.courses = [];
          this.users = [];
          this.activities = [];
          this.loading = false;
          return EMPTY;
        }
        return this.searchApi.search(this.query).pipe(
          catchError(() => {
            this.posts = [];
            this.courses = [];
            this.users = [];
            this.activities = [];
            this.errorMessage = '全站搜索暂时不可用，请稍后重试。';
            return EMPTY;
          }),
          finalize(() => (this.loading = false)),
        );
      }),
    ).subscribe((result) => {
      this.posts = result.posts;
      this.courses = result.courses;
      this.users = result.users;
      this.activities = result.activities;
      this.total = result.total;
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.inputSub?.unsubscribe();
    this.searchSub?.unsubscribe();
  }

  applySearch() {
    this.navigate(this.q.value.trim());
  }

  showSection(section: Exclude<SearchTab, 'all'>) {
    return this.activeTab === 'all' || this.activeTab === section;
  }

  private navigate(q: string) {
    this.router.navigate(['/search'], { queryParams: { q: q || null, type: this.activeTab === 'all' ? null : this.activeTab } });
  }
}
