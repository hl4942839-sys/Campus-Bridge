import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, finalize, Subscription } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DialogService } from '../core/dialog.service';
import { ToastService } from '../core/toast.service';
import { ChatMessage, FriendRequestRow, FriendRow, User } from '../models';
import { ChatService } from '../services/chat.service';
import { RichTextPipe } from '../shared/rich-text.pipe';
import { DateTimePipe, TimeAgoPipe, TruncateTextPipe } from '../shared/pipes';
import { AvatarComponent, EmojiPickerComponent, LevelBadgeComponent, LoadingComponent } from '../shared/ui';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, RichTextPipe, DateTimePipe, TruncateTextPipe, AvatarComponent, LevelBadgeComponent, EmojiPickerComponent, LoadingComponent],
  template: `
    <div class="chat-shell" [class.friend-pane-collapsed]="friendPaneCollapsed">
      <aside class="friend-pane">
        <div class="pane-head"><h1>好友聊天</h1><a class="btn btn-sm btn-outline-primary" routerLink="/chat/requests"><i class="bi bi-person-check"></i> 好友申请</a></div>
        <form class="friend-search" role="search" (submit)="$event.preventDefault()">
          <label class="visually-hidden" for="friendSearch">搜索好友</label>
          <div class="friend-search-box">
            <i class="bi bi-search" aria-hidden="true"></i>
            <input id="friendSearch" class="form-control" type="text" [formControl]="friendSearch" placeholder="搜索好友昵称" autocomplete="off" enterkeyhint="search">
            @if (friendSearch.value) {
              <button class="friend-search-clear" type="button" aria-label="清空好友搜索" (click)="clearFriendSearch()"><i class="bi bi-x-lg"></i></button>
            }
          </div>
        </form>
        @if (loadingFriends) { <cb-loading text="正在加载好友列表" label="好友列表加载中" [compact]="true" /> }
        @else if (friends.length) {
          @if (filteredFriends.length) {
            <div class="friend-list">
              @for (item of filteredFriends; track item.user.id) {
                <a class="friend-row" [class.active]="activeFriend?.id === item.user.id" [routerLink]="['/chat', item.user.id]">
                  <cb-avatar [user]="item.user" size="md" />
                  <span><strong>{{ item.user.nickname }}</strong><em>{{ latestText(item.latest) | truncateText:22 }}</em></span>
                  @if (item.unread) { <b>{{ item.unread }}</b> }
                </a>
              }
            </div>
          } @else {
            <div class="empty-state small"><h3>没有匹配的好友</h3><p>换个好友昵称试试。</p><button class="btn btn-sm btn-outline-primary" type="button" (click)="clearFriendSearch()">清空搜索</button></div>
          }
        } @else { <div class="empty-state small">还没有好友。去用户主页发送好友申请。</div> }
      </aside>
      <button
        class="chat-split-toggle"
        type="button"
        [attr.aria-label]="friendPaneCollapsed ? '展开好友列表' : '收起好友列表'"
        [attr.title]="friendPaneCollapsed ? '展开好友列表' : '收起好友列表'"
        (click)="toggleFriendPane()"
      >
        <i class="bi" [class.bi-chevron-right]="friendPaneCollapsed" [class.bi-chevron-left]="!friendPaneCollapsed"></i>
      </button>
      <section class="conversation-pane">
        @if (loadingConversation) {
          <cb-loading text="正在读取聊天记录" label="聊天记录加载中" />
        } @else if (activeFriend) {
          <header class="conversation-head"><div><cb-avatar [user]="activeFriend" size="md" /><span><strong>{{ activeFriend.nickname }}</strong><cb-level [user]="activeFriend" /></span></div><div class="conversation-actions dropdown"><button class="icon-button" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="更多聊天操作" title="更多"><i class="bi bi-three-dots"></i></button><div class="dropdown-menu dropdown-menu-end chat-menu"><button class="dropdown-item" type="button" (click)="report()"><i class="bi bi-flag"></i> 举报用户</button><button class="dropdown-item" type="button" (click)="clearHistory()"><i class="bi bi-trash3"></i> 清空我这边的记录</button><button class="dropdown-item danger" type="button" (click)="deleteFriend()"><i class="bi bi-person-dash"></i> 删除好友</button></div></div></header>
          <div class="message-list" #messageList data-message-list>
            @if (messages.length) {
              @for (message of messages; track message.id) {
                <article class="message" [class.mine]="message.senderId === auth.currentUser()?.id" [class.theirs]="message.senderId !== auth.currentUser()?.id">
                  <div class="message-bubble">
                    @if (message.content) { <p [innerHTML]="message.content | richText"></p> }
                    @if (isImageMessage(message)) {
                      <img [src]="message.imageUrl || message.attachmentUrl" alt="聊天图片" loading="lazy">
                    } @else if (message.attachmentUrl) {
                      <a class="message-file" [href]="message.attachmentUrl" target="_blank" rel="noopener" [download]="message.attachmentName || null">
                        <i class="bi" [ngClass]="attachmentIcon(message.attachmentKind)"></i>
                        <span><strong>{{ message.attachmentName || '聊天附件' }}</strong><em>{{ attachmentLabel(message.attachmentKind) }}</em></span>
                        <i class="bi bi-box-arrow-up-right" aria-hidden="true"></i>
                      </a>
                    }
                    <time>{{ message.createdAt | dt }}</time>
                  </div>
                </article>
              }
            } @else { <div class="empty-state small">还没有聊天记录，发一句打个招呼。</div> }
          </div>
          <form class="chat-input" [formGroup]="form" (ngSubmit)="send()" enctype="multipart/form-data" novalidate>
            <div class="chat-input-main"><textarea class="form-control" rows="2" placeholder="输入消息，支持黄豆表情" formControlName="content"></textarea><div class="chat-input-actions"><label class="icon-button file-button" aria-label="选择文件" title="选择文件"><i class="bi bi-file-earmark-arrow-up"></i><input class="visually-hidden" type="file" [attr.accept]="attachmentAccept" (change)="onAttachmentFile($event)"></label><button class="btn btn-primary" type="submit"><i class="bi bi-send"></i> 发送</button></div></div><cb-emoji-picker (selected)="appendEmoji($event)" /><div id="chatAttachmentPreview" class="upload-preview compact chat-attachment-preview">@if (attachmentPreviewUrl) { <img [src]="attachmentPreviewUrl" alt="聊天图片预览"> } @else if (attachmentFile) { <div class="selected-file-chip"><i class="bi" [ngClass]="attachmentIcon(attachmentFileKind)"></i><span><strong>{{ attachmentFile.name }}</strong><em>{{ attachmentLabel(attachmentFileKind) }} · {{ formatFileSize(attachmentFile.size) }}</em></span><button type="button" class="icon-button mini" aria-label="移除附件" title="移除附件" (click)="clearAttachmentFile()"><i class="bi bi-x-lg"></i></button></div> }</div>
          </form>
        } @else { <div class="empty-state conversation-empty"><h2>选择一个好友开始聊天</h2><p>聊天消息只出现在这里，不会混入互动通知。</p></div> }
      </section>
    </div>
  `,
})
export class ChatPage implements OnInit, OnDestroy {
  private readonly chat = inject(ChatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  readonly auth = inject(AuthService);
  @ViewChild('messageList') messageList?: ElementRef<HTMLElement>;
  friends: FriendRow[] = [];
  filteredFriends: FriendRow[] = [];
  activeFriend: User | null = null;
  messages: ChatMessage[] = [];
  loadingFriends = true;
  loadingConversation = false;
  friendPaneCollapsed = false;
  attachmentFile: File | null = null;
  attachmentPreviewUrl: string | null = null;
  attachmentFileKind: ChatMessage['attachmentKind'] = null;
  readonly attachmentAccept = 'image/*,.jpg,.jpeg,.png,.gif,.webp,.doc,.docx,.xls,.xlsx,.csv,.pdf,.md,.markdown,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/markdown,text/plain';
  private friendSearchTerm = '';
  private friendSearchSub?: Subscription;
  private routeSub?: Subscription;
  readonly friendSearch = this.fb.nonNullable.control('');
  readonly form = this.fb.nonNullable.group({ content: ['', Validators.maxLength(1000)] });

  ngOnInit() {
    document.body.classList.add('chat-page');
    this.friendSearchSub = this.friendSearch.valueChanges.pipe(debounceTime(180), distinctUntilChanged()).subscribe((value) => {
      this.friendSearchTerm = normalizeFriendSearch(value);
      this.applyFriendFilter();
    });
    this.routeSub = this.route.paramMap.subscribe(() => this.load());
  }

  ngOnDestroy() {
    document.body.classList.remove('chat-page');
    this.friendSearchSub?.unsubscribe();
    this.routeSub?.unsubscribe();
    this.clearAttachmentPreview();
  }

  load() {
    const friendId = Number(this.route.snapshot.paramMap.get('friendId'));
    this.loadingFriends = true;
    if (friendId) {
      this.loadingConversation = true;
      this.activeFriend = null;
      this.messages = [];
      this.chat.conversation(friendId).pipe(finalize(() => {
        this.loadingFriends = false;
        this.loadingConversation = false;
      })).subscribe((data) => {
        this.friends = data.friends;
        this.applyFriendFilter();
        this.activeFriend = data.friend;
        this.messages = data.messages;
        window.setTimeout(() => this.scrollBottom(), 40);
        this.auth.refreshCounts().subscribe();
      });
    } else {
      this.loadingConversation = false;
      this.chat.friends().pipe(finalize(() => (this.loadingFriends = false))).subscribe((data) => {
        this.friends = data.friends;
        this.applyFriendFilter();
        if (this.friends[0]) this.router.navigate(['/chat', this.friends[0].user.id]);
      });
    }
  }

  onAttachmentFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    input.value = '';
    if (file && file.size > 20 * 1024 * 1024) {
      this.toast.warning('文件不能超过 20MB。');
      this.clearAttachmentFile();
      return;
    }
    this.attachmentFile = file;
    this.refreshAttachmentPreview();
  }

  appendEmoji(emoji: string) {
    this.form.controls.content.setValue(`${this.form.controls.content.value || ''}${emoji}`);
  }

  clearFriendSearch() {
    this.friendSearch.setValue('', { emitEvent: false });
    this.friendSearchTerm = '';
    this.applyFriendFilter();
  }

  toggleFriendPane() {
    this.friendPaneCollapsed = !this.friendPaneCollapsed;
  }

  send() {
    if (!this.activeFriend) return;
    const content = this.form.value.content || '';
    if (!content.trim() && !this.attachmentFile) return;
    const form = new FormData();
    form.set('content', content);
    if (this.attachmentFile) form.set('attachment', this.attachmentFile);
    this.chat.send(this.activeFriend.id, form).subscribe(() => {
      this.form.reset();
      this.clearAttachmentFile();
      this.load();
    });
  }

  async clearHistory() {
    if (!this.activeFriend || !(await this.dialog.confirm({ title: '清空聊天记录', message: '确定清空你这边的聊天记录吗？', confirmText: '清空', tone: 'danger' }))) return;
    this.chat.clearHistory(this.activeFriend.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.load();
    });
  }

  async deleteFriend() {
    if (!this.activeFriend || !(await this.dialog.confirm({ title: '删除好友', message: '确定删除好友吗？删除后双方不能继续聊天。', confirmText: '删除好友', tone: 'danger' }))) return;
    this.chat.deleteFriend(this.activeFriend.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.router.navigateByUrl('/chat');
    });
  }

  async report() {
    if (!this.activeFriend) return;
    const description = await this.dialog.prompt({ title: '提交举报', label: '举报说明（可选，最多 300 字）', maxLength: 300, textarea: true, confirmText: '提交' });
    if (description === null) return;
    this.chat.report(this.activeFriend.id, { reason: 'other', description }).subscribe((response) => this.toast.success(response.message));
  }

  private scrollBottom() {
    const el = this.messageList?.nativeElement;
    if (el) el.scrollTop = el.scrollHeight;
  }

  isImageMessage(message: ChatMessage) {
    return !!message.imageUrl || message.attachmentKind === 'image';
  }

  latestText(message: ChatMessage | null) {
    if (!message) return '还没有聊天记录';
    if (message.content?.trim()) return message.content;
    if (message.attachmentKind === 'image' || message.imageUrl) return '图片消息';
    if (message.attachmentKind) return '文件消息';
    return '消息';
  }

  attachmentIcon(kind: ChatMessage['attachmentKind']) {
    switch (kind) {
      case 'image':
        return 'bi-file-earmark-image';
      case 'word':
        return 'bi-file-earmark-word';
      case 'excel':
        return 'bi-file-earmark-spreadsheet';
      case 'pdf':
        return 'bi-file-earmark-pdf';
      case 'markdown':
        return 'bi-filetype-md';
      default:
        return 'bi-file-earmark';
    }
  }

  attachmentLabel(kind: ChatMessage['attachmentKind']) {
    switch (kind) {
      case 'image':
        return '图片';
      case 'word':
        return 'Word 文档';
      case 'excel':
        return '表格文件';
      case 'pdf':
        return 'PDF 文档';
      case 'markdown':
        return 'Markdown 文档';
      default:
        return '文件附件';
    }
  }

  formatFileSize(size: number) {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / 1024 / 1024).toFixed(1)} MB`;
  }

  clearAttachmentFile() {
    this.attachmentFile = null;
    this.attachmentFileKind = null;
    this.clearAttachmentPreview();
  }

  private refreshAttachmentPreview() {
    this.clearAttachmentPreview();
    this.attachmentFileKind = this.detectAttachmentKind(this.attachmentFile);
    if (this.attachmentFileKind === 'image' && this.attachmentFile) {
      this.attachmentPreviewUrl = URL.createObjectURL(this.attachmentFile);
    }
  }

  private clearAttachmentPreview() {
    if (this.attachmentPreviewUrl) URL.revokeObjectURL(this.attachmentPreviewUrl);
    this.attachmentPreviewUrl = null;
  }

  private detectAttachmentKind(file: File | null): ChatMessage['attachmentKind'] {
    if (!file) return null;
    const suffix = file.name.split('.').pop()?.toLowerCase() || '';
    if (file.type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(suffix)) return 'image';
    if (['doc', 'docx'].includes(suffix)) return 'word';
    if (['xls', 'xlsx', 'csv'].includes(suffix)) return 'excel';
    if (suffix === 'pdf') return 'pdf';
    if (['md', 'markdown'].includes(suffix)) return 'markdown';
    return 'file';
  }

  private applyFriendFilter() {
    if (!this.friendSearchTerm) {
      this.filteredFriends = [...this.friends];
      return;
    }
    this.filteredFriends = this.friends.filter((item) => {
      const user = item.user;
      const haystack = normalizeFriendSearch(user.nickname);
      return haystack.includes(this.friendSearchTerm);
    });
  }
}

function normalizeFriendSearch(value: string | null | undefined) {
  return String(value || '').trim().toLowerCase();
}

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, TimeAgoPipe, AvatarComponent, LoadingComponent],
  template: `
    <div class="page-shell">
      <header class="tool-header"><div><h1>好友申请</h1><p>同意后双方才能进入聊天窗口。</p></div><a class="btn btn-outline-secondary" routerLink="/chat"><i class="bi bi-arrow-left"></i> 返回聊天</a></header>
      @if (loading) { <cb-loading text="正在加载好友申请" label="好友申请加载中" /> }
      @else { <div class="profile-columns">
        <section class="content-surface"><div class="list-toolbar"><h2>收到的申请</h2></div>@if (incoming.length) { <div class="request-list">@for (row of incoming; track row.id) { <article class="request-row"><cb-avatar [user]="row.sender" size="md" /><div><strong>{{ row.sender.nickname }}</strong><p>{{ row.message || '想加你为好友。' }}</p><span>{{ row.createdAt | timeAgo }}</span></div><button class="btn btn-sm btn-primary" type="button" (click)="handle(row, 'accept')">同意</button><button class="btn btn-sm btn-outline-secondary" type="button" (click)="handle(row, 'reject')">拒绝</button></article> }</div> } @else { <div class="empty-state small">暂无待处理申请。</div> }</section>
        <section class="content-surface"><div class="list-toolbar"><h2>我发出的申请</h2></div>@if (outgoing.length) { <div class="compact-list">@for (row of outgoing; track row.id) { <div class="compact-row"><span>{{ row.receiver.nickname }}</span><em>{{ row.status }}</em></div> }</div> } @else { <div class="empty-state small">还没有发出过申请。</div> }</section>
      </div> }
    </div>
  `,
})
export class FriendRequestsPage implements OnInit {
  private readonly chat = inject(ChatService);
  private readonly toast = inject(ToastService);
  incoming: FriendRequestRow[] = [];
  outgoing: FriendRequestRow[] = [];
  loading = true;

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading = true;
    this.chat.requests().pipe(finalize(() => (this.loading = false))).subscribe((data) => {
      this.incoming = data.incoming;
      this.outgoing = data.outgoing;
    });
  }

  handle(row: FriendRequestRow, action: 'accept' | 'reject') {
    this.chat.handleRequest(row.id, action).subscribe((response) => {
      this.toast.success(response.message);
      this.load();
    });
  }
}
