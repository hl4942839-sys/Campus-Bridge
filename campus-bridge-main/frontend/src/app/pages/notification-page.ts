import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, EMPTY, finalize } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DialogService } from '../core/dialog.service';
import { ToastService } from '../core/toast.service';
import { NotificationItem } from '../models';
import { NotificationService } from '../services/notification.service';
import { TimeAgoPipe } from '../shared/pipes';
import { LoadingComponent, PageErrorComponent, PaginationComponent } from '../shared/ui';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, TimeAgoPipe, LoadingComponent, PageErrorComponent, PaginationComponent],
  template: `
    <div class="page-shell narrow">
      <header class="tool-header">
        <div><h1>互动通知</h1><p>点赞、评论、好友申请和举报处理都在这里，聊天消息不会混入。</p></div>
        <button class="btn btn-outline-primary" type="button" (click)="readAll()"><i class="bi bi-check2-all"></i> 全部已读</button>
      </header>
      <section class="notice-filter-bar" aria-label="通知筛选">
        <button type="button" [class.active]="readFilter === 'all'" (click)="readFilter = 'all'; noticesPage = 1">全部</button>
        <button type="button" [class.active]="readFilter === 'unread'" (click)="readFilter = 'unread'; noticesPage = 1">未读</button>
        <select class="form-select" [(ngModel)]="typeFilter" (ngModelChange)="noticesPage = 1" aria-label="通知类型">
          <option value="all">全部类型</option>
          <option value="friend">好友</option>
          <option value="comment">评论/回复</option>
          <option value="like">点赞</option>
          <option value="admin">审核/处罚</option>
        </select>
        <button type="button" class="notice-preference-button" [class.active]="preferencesOpen" (click)="preferencesOpen = !preferencesOpen"><i class="bi bi-sliders"></i> 偏好</button>
      </section>
      @if (preferencesOpen) {
        <section class="notice-preferences-panel" aria-label="通知偏好">
          <div><h2>通知偏好</h2><p>关闭后续同类通知，不影响已经收到的通知和后台记录。</p></div>
          <div class="notice-preference-grid">
            @for (item of preferenceOptions; track item.key) {
              <label><input type="checkbox" [checked]="!mutedTypes.includes(item.key)" (change)="togglePreference(item.key, $event)"> <span>{{ item.label }}</span></label>
            }
          </div>
          <button class="btn btn-primary btn-sm" type="button" (click)="savePreferences()" [disabled]="preferenceSaving">保存偏好</button>
        </section>
      }
      @if (loading) { <cb-loading text="正在加载互动通知" label="互动通知加载中" /> }
      @else if (errorMessage) { <cb-page-error [message]="errorMessage" (retry)="load()" /> }
      @else if (filteredNotices.length) {
        <div class="notice-list">
          @for (group of groupedPagedNotices; track group.label) {
            <section class="notice-group" [attr.aria-label]="group.label">
              <h2>{{ group.label }} <span>{{ group.items.length }}</span></h2>
              @for (notice of group.items; track notice.id) {
                <div class="notice-row notice-type-{{ notice.type }}" [class.unread]="!notice.isRead" role="link" tabindex="0" (click)="open($event, notice)" (keydown.enter)="open($event, notice)">
                  <i class="bi" [class.bi-person-plus]="notice.type.includes('friend')" [class.bi-chat-left-text]="notice.type.includes('comment') || notice.type.includes('reply')" [class.bi-hand-thumbs-up]="notice.type.includes('like')" [class.bi-shield-exclamation]="notice.type.includes('punishment') || notice.type.includes('report') || notice.type.includes('admin')" [class.bi-bell]="!notice.type.includes('friend') && !notice.type.includes('comment') && !notice.type.includes('reply') && !notice.type.includes('like') && !notice.type.includes('punishment') && !notice.type.includes('report') && !notice.type.includes('admin')"></i>
                  <span><strong>{{ notice.title }}</strong><em>{{ notice.content }}</em></span>
                  <time>{{ notice.createdAt | timeAgo }}</time>
                  <button class="link-button notice-read-toggle" type="button" [attr.aria-label]="notice.isRead ? '标为未读' : '标为已读'" [title]="notice.isRead ? '标为未读' : '标为已读'" (click)="toggleRead($event, notice)"><i class="bi" [class.bi-envelope]="!notice.isRead" [class.bi-envelope-open]="notice.isRead"></i></button>
                  <button class="link-button danger notice-delete" type="button" aria-label="删除通知" title="删除通知" (click)="deleteNotice($event, notice)"><i class="bi bi-trash3"></i></button>
                </div>
              }
            </section>
          }
        </div>
        @if (filteredNotices.length > noticesPageSize) {
          <cb-pagination [page]="noticesPage" [pageSize]="noticesPageSize" [total]="filteredNotices.length" (pageChange)="changeNoticesPage($event)" />
        }
      } @else { <div class="empty-state"><h2>暂无通知</h2><p>调整筛选条件，或等有人点赞、评论、回复和处理举报。</p></div> }
    </div>
  `,
})
export class NotificationPage implements OnInit, OnDestroy {
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(DialogService);
  notices: NotificationItem[] = [];
  readFilter: 'all' | 'unread' = 'all';
  typeFilter = 'all';
  loading = true;
  errorMessage = '';
  noticesPage = 1;
  preferencesOpen = false;
  preferenceSaving = false;
  mutedTypes: string[] = [];
  readonly noticesPageSize = 10;
  readonly preferenceOptions = [
    { key: 'friend', label: '好友申请' },
    { key: 'comment', label: '帖子评论' },
    { key: 'reply', label: '回复提醒' },
    { key: 'like', label: '点赞提醒' },
    { key: 'course_reply', label: '课程回复' },
    { key: 'course_like', label: '课程点赞' },
    { key: 'report_result', label: '举报处理' },
    { key: 'punishment', label: '处罚通知' },
    { key: 'admin_notice', label: '后台通知' },
  ];

  get filteredNotices() {
    return this.notices.filter((notice) => {
      if (this.readFilter === 'unread' && notice.isRead) return false;
      if (this.typeFilter === 'all') return true;
      if (this.typeFilter === 'comment') return notice.type.includes('comment') || notice.type.includes('reply');
      if (this.typeFilter === 'admin') return notice.type.includes('punishment') || notice.type.includes('report') || notice.type.includes('admin');
      return notice.type.includes(this.typeFilter);
    });
  }

  get pagedNotices() {
    return pageSlice(this.filteredNotices, this.noticesPage, this.noticesPageSize);
  }

  get groupedPagedNotices() {
    const groups = new Map<string, NotificationItem[]>();
    this.pagedNotices.forEach((notice) => {
      const label = noticeBucket(notice.createdAt);
      groups.set(label, [...(groups.get(label) || []), notice]);
    });
    return Array.from(groups, ([label, items]) => ({ label, items }));
  }

  ngOnInit() {
    document.body.classList.add('notification-page');
    this.load();
    this.notifications.preferences().subscribe((payload) => (this.mutedTypes = payload.mutedTypes || []));
  }

  ngOnDestroy() {
    document.body.classList.remove('notification-page');
  }

  load() {
    this.loading = true;
    this.errorMessage = '';
    this.notifications.list().pipe(
      catchError(() => {
        this.notices = [];
        this.errorMessage = '互动通知加载失败，请检查网络或稍后重试。';
        return EMPTY;
      }),
      finalize(() => (this.loading = false)),
    ).subscribe((items) => {
      this.notices = items;
      this.noticesPage = 1;
    });
  }

  readAll() {
    this.notifications.readAll().subscribe((response) => {
      this.toast.success(response.message);
      this.auth.refreshCounts().subscribe();
      this.load();
    });
  }

  changeNoticesPage(page: number) {
    const maxPage = Math.max(1, Math.ceil(this.filteredNotices.length / this.noticesPageSize));
    this.noticesPage = Math.min(Math.max(1, page), maxPage);
  }

  open(event: Event, notice: NotificationItem) {
    event.preventDefault();
    this.notifications.open(notice.id).subscribe((response) => {
      this.auth.refreshCounts().subscribe();
      this.router.navigateByUrl(response.data.targetUrl);
    });
  }

  async deleteNotice(event: Event, notice: NotificationItem) {
    event.preventDefault();
    event.stopPropagation();
    if (!(await this.dialog.confirm({ title: '删除通知', message: '确定删除这条互动通知吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.notifications.delete(notice.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.auth.refreshCounts().subscribe();
      this.notices = this.notices.filter((item) => item.id !== notice.id);
      const maxPage = Math.max(1, Math.ceil(this.filteredNotices.length / this.noticesPageSize));
      this.noticesPage = Math.min(this.noticesPage, maxPage);
    });
  }

  toggleRead(event: Event, notice: NotificationItem) {
    event.preventDefault();
    event.stopPropagation();
    this.notifications.toggleRead(notice.id).subscribe((response) => {
      const index = this.notices.findIndex((item) => item.id === notice.id);
      if (index >= 0) this.notices[index] = response.data;
      this.auth.refreshCounts().subscribe();
    });
  }

  togglePreference(key: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) {
      this.mutedTypes = this.mutedTypes.filter((item) => item !== key);
    } else if (!this.mutedTypes.includes(key)) {
      this.mutedTypes = [...this.mutedTypes, key];
    }
  }

  savePreferences() {
    this.preferenceSaving = true;
    this.notifications.updatePreferences(this.mutedTypes).pipe(finalize(() => (this.preferenceSaving = false))).subscribe((response) => {
      this.mutedTypes = response.data.mutedTypes || [];
      this.toast.success(response.message);
    });
  }
}

function pageSlice<T>(items: T[], page: number, pageSize: number) {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

function noticeBucket(value: string) {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '更早';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (time >= startOfToday) return '今天';
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  if (now.getTime() - time <= sevenDays) return '本周';
  return '更早';
}
