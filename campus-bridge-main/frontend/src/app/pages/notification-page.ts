import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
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
  imports: [CommonModule, TimeAgoPipe, LoadingComponent, PageErrorComponent, PaginationComponent],
  template: `
    <div class="page-shell narrow">
      <header class="tool-header">
        <div><h1>互动通知</h1><p>点赞、评论、好友申请和举报处理都在这里，聊天消息不会混入。</p></div>
        <button class="btn btn-outline-primary" type="button" (click)="readAll()"><i class="bi bi-check2-all"></i> 全部已读</button>
      </header>
      @if (loading) { <cb-loading text="正在加载互动通知" label="互动通知加载中" /> }
      @else if (errorMessage) { <cb-page-error [message]="errorMessage" (retry)="load()" /> }
      @else if (notices.length) {
        <div class="notice-list">
          @for (notice of pagedNotices; track notice.id) {
            <div class="notice-row notice-type-{{ notice.type }}" [class.unread]="!notice.isRead" role="link" tabindex="0" (click)="open($event, notice)" (keydown.enter)="open($event, notice)">
              <i class="bi" [class.bi-person-plus]="notice.type.includes('friend')" [class.bi-chat-left-text]="notice.type.includes('comment') || notice.type.includes('reply')" [class.bi-hand-thumbs-up]="notice.type.includes('like')" [class.bi-shield-exclamation]="notice.type.includes('punishment') || notice.type.includes('report') || notice.type.includes('admin')" [class.bi-bell]="!notice.type.includes('friend') && !notice.type.includes('comment') && !notice.type.includes('reply') && !notice.type.includes('like') && !notice.type.includes('punishment') && !notice.type.includes('report') && !notice.type.includes('admin')"></i>
              <span><strong>{{ notice.title }}</strong><em>{{ notice.content }}</em></span>
              <time>{{ notice.createdAt | timeAgo }}</time>
              <button class="link-button danger notice-delete" type="button" aria-label="删除通知" title="删除通知" (click)="deleteNotice($event, notice)"><i class="bi bi-trash3"></i></button>
            </div>
          }
        </div>
        @if (notices.length > noticesPageSize) {
          <cb-pagination [page]="noticesPage" [pageSize]="noticesPageSize" [total]="notices.length" (pageChange)="changeNoticesPage($event)" />
        }
      } @else { <div class="empty-state"><h2>暂无通知</h2><p>有人点赞、评论、回复或处理举报时会出现在这里。</p></div> }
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
  loading = true;
  errorMessage = '';
  noticesPage = 1;
  readonly noticesPageSize = 10;

  get pagedNotices() {
    return pageSlice(this.notices, this.noticesPage, this.noticesPageSize);
  }

  ngOnInit() {
    document.body.classList.add('notification-page');
    this.load();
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
    const maxPage = Math.max(1, Math.ceil(this.notices.length / this.noticesPageSize));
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
      const maxPage = Math.max(1, Math.ceil(this.notices.length / this.noticesPageSize));
      this.noticesPage = Math.min(this.noticesPage, maxPage);
    });
  }
}

function pageSlice<T>(items: T[], page: number, pageSize: number) {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}
