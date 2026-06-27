import { Component, EventEmitter, Input, Output } from '@angular/core';
import { NgClass } from '@angular/common';
import { User } from '../models';

export const YELLOW_BEAN_EMOJIS = [
  { key: 'smile', label: '微笑', file: 'smile.svg' },
  { key: 'laugh', label: '大笑', file: 'laugh.svg' },
  { key: 'cry', label: '流泪', file: 'cry.svg' },
  { key: 'thinking', label: '思考', file: 'thinking.svg' },
  { key: 'thumb', label: '点赞', file: 'thumb.svg' },
  { key: 'awkward', label: '尴尬', file: 'awkward.svg' },
  { key: 'angry', label: '生气', file: 'angry.svg' },
  { key: 'sleepy', label: '困了', file: 'sleepy.svg' },
];

@Component({
  selector: 'cb-avatar',
  standalone: true,
  template: `<img class="avatar avatar-{{ size }}" [src]="user.avatar" [alt]="user.nickname + '的头像'" loading="lazy">`,
})
export class AvatarComponent {
  @Input({ required: true }) user!: User;
  @Input() size: 'sm' | 'md' | 'xl' = 'md';
}

@Component({
  selector: 'cb-level',
  standalone: true,
  template: `<span class="level-badge">{{ user.level.code }} {{ user.level.name }}</span>`,
})
export class LevelBadgeComponent {
  @Input({ required: true }) user!: User;
}

@Component({
  selector: 'cb-stars',
  standalone: true,
  imports: [NgClass],
  template: `
    <span class="stars" [attr.aria-label]="score ? score + ' 分' : '暂无评分'">
      @for (star of [1, 2, 3, 4, 5]; track star) {
        <i class="bi" [ngClass]="starClass(star)"></i>
      }
    </span>
  `,
})
export class StarsComponent {
  @Input() score = 0;

  starClass(star: number) {
    const value = Math.max(0, Math.min(10, Math.floor(Number(this.score) || 0)));
    if (value >= star * 2) return 'bi-star-fill';
    if (value === star * 2 - 1) return 'bi-star-half';
    return 'bi-star';
  }
}

@Component({
  selector: 'cb-loading',
  standalone: true,
  template: `
    <div class="loading-state" [class.loading-state-compact]="compact" role="status" aria-live="polite" [attr.aria-label]="label || text">
      <span class="loading-spinner" aria-hidden="true"></span>
      <span>{{ text }}</span>
    </div>
  `,
})
export class LoadingComponent {
  @Input() text = '正在加载';
  @Input() label = '';
  @Input() compact = false;
}

@Component({
  selector: 'cb-page-error',
  standalone: true,
  template: `
    <div class="empty-state page-error-state" role="alert">
      <h3>{{ title }}</h3>
      <p>{{ message }}</p>
      @if (retryable) {
        <button class="btn btn-outline-primary" type="button" (click)="retry.emit()">
          <i class="bi bi-arrow-clockwise"></i> {{ retryText }}
        </button>
      }
    </div>
  `,
})
export class PageErrorComponent {
  @Input() title = '加载失败';
  @Input() message = '请求没有成功，请稍后再试。';
  @Input() retryText = '重新加载';
  @Input() retryable = true;
  @Output() retry = new EventEmitter<void>();
}

@Component({
  selector: 'cb-emoji-picker',
  standalone: true,
  template: `
    <div class="emoji-bar" aria-label="黄豆表情包">
      @for (item of emojis; track item.key) {
        <button type="button" (click)="selected.emit(emojiValue(item.key))" [attr.aria-label]="'插入' + item.label" [title]="item.label">
          <img [src]="'/static/assets/emojis/yellowbean/' + item.file" alt="">
        </button>
      }
    </div>
  `,
})
export class EmojiPickerComponent {
  @Output() selected = new EventEmitter<string>();
  readonly emojis = YELLOW_BEAN_EMOJIS;
  readonly emojiChars: Record<string, string> = {
    smile: '🙂',
    laugh: '😄',
    cry: '😢',
    thinking: '🤔',
    thumb: '👍',
    awkward: '😑',
    angry: '😠',
    sleepy: '😴',
  };

  emojiValue(key: string) {
    return this.emojiChars[key] || '';
  }
}

@Component({
  selector: 'cb-emoji-drawer',
  standalone: true,
  imports: [EmojiPickerComponent],
  template: `
    <div class="emoji-drawer-root">
      <button class="emoji-toggle-button" type="button" (click)="open = !open" [attr.aria-expanded]="open" [attr.aria-label]="label" [title]="label">
        <i class="bi bi-emoji-smile" aria-hidden="true"></i>
      </button>
      <div class="emoji-drawer-panel" [hidden]="!open">
        <cb-emoji-picker (selected)="choose($event)" />
      </div>
    </div>
  `,
})
export class EmojiDrawerComponent {
  @Input() label = '打开表情';
  @Output() selected = new EventEmitter<string>();
  open = false;

  choose(value: string) {
    this.selected.emit(value);
  }
}

@Component({
  selector: 'cb-pagination',
  standalone: true,
  template: `
    @if (pageCount > 1) {
      <nav class="pagination-bar" aria-label="分页">
        <span>{{ start }}-{{ end }} / {{ total }}</span>
        <div>
          <button class="btn btn-sm btn-outline-secondary" type="button" [disabled]="page <= 1" (click)="go(page - 1)">上一页</button>
          @for (item of visiblePages; track item) {
            <button class="btn btn-sm" [class.btn-primary]="item === page" [class.btn-outline-secondary]="item !== page" type="button" (click)="go(item)" [attr.aria-current]="item === page ? 'page' : null">{{ item }}</button>
          }
          <button class="btn btn-sm btn-outline-secondary" type="button" [disabled]="page >= pageCount" (click)="go(page + 1)">下一页</button>
        </div>
      </nav>
    }
  `,
})
export class PaginationComponent {
  @Input() page = 1;
  @Input() pageSize = 10;
  @Input() total = 0;
  @Output() pageChange = new EventEmitter<number>();

  get pageCount() {
    return Math.max(1, Math.ceil(this.total / Math.max(1, this.pageSize)));
  }

  get start() {
    if (!this.total) return 0;
    return (this.safePage - 1) * this.pageSize + 1;
  }

  get end() {
    return Math.min(this.total, this.safePage * this.pageSize);
  }

  get visiblePages() {
    const count = this.pageCount;
    const windowSize = 5;
    const start = Math.max(1, Math.min(this.safePage - 2, count - windowSize + 1));
    const end = Math.min(count, start + windowSize - 1);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }

  go(page: number) {
    const next = Math.min(this.pageCount, Math.max(1, page));
    if (next !== this.page) this.pageChange.emit(next);
  }

  private get safePage() {
    return Math.min(this.pageCount, Math.max(1, this.page));
  }
}
