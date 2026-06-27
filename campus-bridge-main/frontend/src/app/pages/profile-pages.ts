import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, finalize, Subscription } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DialogService } from '../core/dialog.service';
import { ToastService } from '../core/toast.service';
import { Activity, ActivityComment, CourseReview, Post, User } from '../models';
import { FavoriteItem, ProfileService } from '../services/profile.service';
import { ApiService } from '../core/api.service';
import { RichTextPipe } from '../shared/rich-text.pipe';
import { DateOnlyPipe, ScoreTextPipe, TimeAgoPipe } from '../shared/pipes';
import { AvatarComponent, EmojiDrawerComponent, LevelBadgeComponent, LoadingComponent, PageErrorComponent, PaginationComponent } from '../shared/ui';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, RichTextPipe, TimeAgoPipe, DateOnlyPipe, ScoreTextPipe, AvatarComponent, LevelBadgeComponent, EmojiDrawerComponent, LoadingComponent, PageErrorComponent, PaginationComponent],
  template: `
    @if (user) {
      <div class="page-shell">
        <section class="profile-head">
          <div class="profile-cover" [style.background-image]="'linear-gradient(90deg, rgba(16, 32, 31, 0.72), rgba(16, 32, 31, 0.08)), url(' + user.coverImage + ')'"></div>
          <div class="profile-main">
            <cb-avatar [user]="user" size="xl" />
            <div class="profile-copy">
              <div class="profile-title-row"><h1>{{ user.nickname }}</h1><cb-level [user]="user" /></div>
              <p>@{{ user.username }} · {{ user.bio || '这个同学还没有写签名。' }}</p>
              <div class="campus-identity-line">
                <span><i class="bi bi-building"></i> {{ user.campusDepartment || '学院未填写' }}</span>
                <span class="campus-identity-grade"><i class="bi bi-calendar3"></i> {{ user.grade || '年级未填写' }}</span>
                @if (friendState === 'self') {
                  <span [class.verified]="user.identityVerified"><i class="bi" [class.bi-patch-check-fill]="user.identityVerified" [class.bi-patch-question]="!user.identityVerified"></i> {{ user.identityVerified ? '资料已完善' : '待完善资料' }}</span>
                }
              </div>
            </div>
            <div class="profile-summary-row">
              <div class="exp-line"><div class="progress" aria-label="经验进度"><div class="progress-bar" [style.width.%]="level?.progress || user.level.progress"></div></div><span>{{ user.experience }} 经验</span></div>
              <section class="profile-stats profile-stats-inline" aria-label="个人统计">
                <details class="profile-stat-detail" (toggle)="closeSiblingStats($event)">
                  <summary><strong>{{ posts.length }}</strong><span>近期帖子</span></summary>
                  <div class="profile-stat-popover">
                    @if (posts.length) {
                      @for (post of posts; track post.id) {
                        <a [routerLink]="['/forum/posts', post.id]"><span>{{ post.title }}</span><em>{{ post.createdAt | timeAgo }}</em></a>
                      }
                    } @else {
                      <p>还没有公开帖子。</p>
                    }
                  </div>
                </details>
                <details class="profile-stat-detail" (toggle)="closeSiblingStats($event)">
                  <summary><strong>{{ reviews.length }}</strong><span>课程评价</span></summary>
                  <div class="profile-stat-popover">
                    @if (reviews.length) {
                      @for (review of reviews; track review.id) {
                        <a [routerLink]="['/courses', review.courseId]"><span>{{ review.courseName }}</span><em>{{ review.score | scoreText }}</em></a>
                      }
                    } @else {
                      <p>还没有课程评价。</p>
                    }
                  </div>
                </details>
                <div><strong>{{ receivedLikes }}</strong><span>近期获赞</span></div>
                <button class="profile-badge-button" type="button" (click)="openFavorites()" [attr.aria-label]="'查看' + user.nickname + '的个人收藏'">
                  <img [src]="user.footballBadgeUrl" [alt]="user.nickname + '的队标收藏入口'" loading="lazy">
                </button>
                <div><strong>{{ user.createdAt | dateOnly }}</strong><span>加入时间</span></div>
              </section>
            </div>
            @if (friendState !== 'self') {
              <div class="profile-actions">
                @if (friendState === 'friends') { <a class="btn btn-primary" [routerLink]="['/chat', user.id]"><i class="bi bi-chat-dots"></i> 发消息</a> }
                @else if (friendState === 'pending_sent') { <button class="btn btn-outline-secondary" type="button" disabled>申请已发送</button> }
                @else if (friendState === 'pending_received') { <a class="btn btn-primary" routerLink="/chat/requests"><i class="bi bi-person-check"></i> 处理申请</a> }
                @else { <button class="btn btn-primary" type="button" (click)="addFriend()"><i class="bi bi-person-plus"></i> 添加好友</button> }
                <button class="btn btn-outline-danger" type="button" (click)="report('user', user.id)"><i class="bi bi-flag"></i> 举报用户</button>
              </div>
            }
          </div>
        </section>
        <section class="activity-section">
          <div class="list-toolbar"><h2>个人动态</h2><span>{{ activities.length }} 条可见</span></div>
          @if (friendState === 'self') {
            <form class="activity-composer" [formGroup]="activityForm" (ngSubmit)="createActivity()" enctype="multipart/form-data" novalidate>
              <textarea class="form-control" rows="3" placeholder="写点近况，黄豆表情也可以" formControlName="content"></textarea>
              <div class="activity-composer-tools"><div><label class="form-label" for="visibility">可见范围</label><select id="visibility" class="form-select" formControlName="visibility"><option value="public">所有人可见</option><option value="friends">仅好友可见</option><option value="private">仅自己可见</option></select></div><cb-emoji-drawer label="打开动态表情" (selected)="appendEmoji(activityForm.controls.content, $event)" /><div class="activity-file-field"><label class="activity-file-trigger" for="activityImages"><i class="bi bi-paperclip"></i><span>选择图片</span></label><input id="activityImages" class="visually-hidden" type="file" multiple accept="image/*" (change)="onActivityFiles($event)"></div><button class="btn btn-primary" type="submit"><i class="bi bi-send"></i> 发布动态</button></div>
              <div class="form-help">最多 3 张图片，默认权限可在个人设置里修改。</div><div id="activityImagePreview" class="upload-preview compact">@for (preview of activityPreviews; track preview) { <img [src]="preview" alt="图片预览"> }</div>
            </form>
          }
          @if (activities.length) {
            <div class="activity-list">
              @for (activity of pagedActivities; track activity.id) {
                <article class="activity-item" id="activity-{{ activity.id }}">
                  <div class="comment-head"><a [routerLink]="['/profiles', activity.author.id]"><cb-avatar [user]="activity.author" size="sm" /></a><div><a [routerLink]="['/profiles', activity.author.id]">{{ activity.author.nickname }}</a><span>{{ activity.createdAt | timeAgo }} · {{ visibilityLabels[activity.visibility] }}</span></div></div>
                  @if (editingActivityId === activity.id) {
                    <form class="activity-edit-form" [formGroup]="activityEditForm" (ngSubmit)="saveActivityEdit(activity)" novalidate>
                      <textarea class="form-control" rows="3" formControlName="content"></textarea>
                      <div class="activity-edit-tools"><select class="form-select" formControlName="visibility"><option value="public">所有人可见</option><option value="friends">仅好友可见</option><option value="private">仅自己可见</option></select><button class="btn btn-sm btn-primary" type="submit" [disabled]="activitySaving">保存</button><button class="btn btn-sm btn-link" type="button" (click)="cancelActivityEdit()">取消</button></div>
                    </form>
                  } @else {
                    <p [innerHTML]="activity.content | richText"></p>
                  }
                  @if (activity.images.length) { <div class="activity-images image-count-{{ activity.images.length }}">@for (image of activity.images; track image.id) { <a [href]="image.url" target="_blank" rel="noreferrer"><img [src]="image.url" alt="动态图片" loading="lazy"></a> }</div> }
                  <div class="comment-actions"><button class="link-button" type="button" (click)="likeActivity(activity)"><i class="bi" [class.bi-hand-thumbs-up-fill]="activity.likedByCurrentUser" [class.bi-hand-thumbs-up]="!activity.likedByCurrentUser"></i> {{ activity.likeCount }}</button>@if (activity.author.id === auth.currentUser()?.id) { <button class="link-button" type="button" (click)="startActivityEdit(activity)">编辑</button><button class="link-button danger" type="button" (click)="deleteActivity(activity)">删除</button> } @else if (auth.currentUser()?.isAdmin) { <button class="link-button danger" type="button" (click)="deleteActivity(activity)">删除</button> } @else { <button class="link-button danger" type="button" (click)="report('activity', activity.id)">举报</button> }</div>
                  <form class="activity-comment-form" (submit)="$event.preventDefault(); commentActivity(activity, commentInput.value); commentInput.value = ''"><textarea #commentInput class="form-control" rows="2" maxlength="500" placeholder="写下评论"></textarea><div class="composer-toolbar compact"><button class="btn btn-sm btn-outline-primary" type="submit">评论</button></div></form>
                  @if (activity.comments?.length) {
                    <div class="reply-list">
                      @for (comment of activity.comments; track comment.id) {
                        <div class="reply-item">
                          <strong>{{ comment.author.nickname }}</strong><span>{{ comment.createdAt | timeAgo }}</span>
                          <p [innerHTML]="comment.content | richText"></p>
                          <div class="comment-actions"><button class="link-button" type="button" (click)="activityReplyTarget = comment">回复</button>@if (comment.author.id === auth.currentUser()?.id || auth.currentUser()?.isAdmin) { <button class="link-button danger" type="button" (click)="deleteActivityComment(comment)">删除</button> } @else { <button class="link-button danger" type="button" (click)="report('activity_comment', comment.id)">举报</button> }</div>
                          @if (activityReplyTarget?.id === comment.id) { <form class="inline-reply-form is-open" (submit)="$event.preventDefault(); commentActivity(activity, activityReplyInput.value, comment, comment); activityReplyInput.value = ''"><textarea #activityReplyInput class="form-control" rows="2" maxlength="500" placeholder="回复 {{ comment.author.nickname }}："></textarea><div class="inline-reply-actions"><button class="btn btn-sm btn-primary" type="submit"><i class="bi bi-send"></i> 发送</button><button class="btn btn-sm btn-link" type="button" (click)="activityReplyTarget = null">取消</button></div></form> }
                          @if (comment.replies?.length) {
                            <div class="reply-list">
                              @for (reply of comment.replies; track reply.id) {
                                <div class="reply-item"><strong>{{ reply.author.nickname }}</strong>@if (reply.replyTo) { <em class="reply-target">回复 {{ reply.replyTo.nickname }}</em> }<span>{{ reply.createdAt | timeAgo }}</span><p [innerHTML]="reply.content | richText"></p><div class="comment-actions"><button class="link-button" type="button" (click)="activityReplyTarget = reply">回复</button>@if (reply.author.id === auth.currentUser()?.id || auth.currentUser()?.isAdmin) { <button class="link-button danger" type="button" (click)="deleteActivityComment(reply)">删除</button> } @else { <button class="link-button danger" type="button" (click)="report('activity_comment', reply.id)">举报</button> }</div>@if (activityReplyTarget?.id === reply.id) { <form class="inline-reply-form is-open" (submit)="$event.preventDefault(); commentActivity(activity, activityNestedReplyInput.value, comment, reply); activityNestedReplyInput.value = ''"><textarea #activityNestedReplyInput class="form-control" rows="2" maxlength="500" placeholder="回复 {{ reply.author.nickname }}："></textarea><div class="inline-reply-actions"><button class="btn btn-sm btn-primary" type="submit"><i class="bi bi-send"></i> 发送</button><button class="btn btn-sm btn-link" type="button" (click)="activityReplyTarget = null">取消</button></div></form> }</div>
                              }
                            </div>
                          }
                        </div>
                      }
                    </div>
                  }
                </article>
              }
            </div>
            <cb-pagination [page]="activitiesPage" [pageSize]="activitiesPageSize" [total]="activities.length" (pageChange)="activitiesPage = $event" />
          } @else { <div class="empty-state small">还没有可见动态。</div> }
        </section>
        @if (favoritesOpen) {
          <div class="profile-favorites-backdrop" role="presentation" (click)="closeFavorites()">
            <section class="profile-favorites-modal" role="dialog" aria-modal="true" aria-label="个人收藏" (click)="$event.stopPropagation()">
              <header>
                <div class="profile-favorites-title">
                  @if (user) { <img [src]="user.footballBadgeUrl" [alt]="user.nickname + '的队标'"> }
                  <div><h2>个人收藏</h2><p>{{ user.nickname }}</p></div>
                </div>
                <button class="icon-button" type="button" aria-label="关闭个人收藏" (click)="closeFavorites()"><i class="bi bi-x-lg"></i></button>
              </header>
              @if (favoritesLoading) {
                <div class="profile-favorites-state">正在加载收藏内容...</div>
              } @else if (favoritesError) {
                <div class="profile-favorites-state">{{ favoritesError }}</div>
              } @else if (favoriteItems.length) {
                <div class="profile-favorites-list">
                  @for (item of favoriteItems; track item.id) {
                    <a class="profile-favorite-row" [routerLink]="item.url" (click)="closeFavorites()">
                      <span class="profile-favorite-meta">{{ item.category }} · {{ item.createdAt | timeAgo }}</span>
                      <strong>{{ item.title }}</strong>
                      <small>{{ item.summary }}</small>
                      <em><i class="bi bi-hand-thumbs-up"></i> {{ item.likeCount }} <i class="bi bi-chat-dots"></i> {{ item.commentCount }}</em>
                    </a>
                  }
                </div>
              } @else {
                <div class="profile-favorites-state">还没有收藏内容。</div>
              }
            </section>
          </div>
        }
      </div>
    } @else if (errorMessage) { <div class="page-shell"><cb-page-error [message]="errorMessage" (retry)="load()" /></div> } @else { <div class="page-shell"><cb-loading text="正在加载个人主页" label="个人主页加载中" /></div> }
  `,
})
export class ProfileDetailPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly profiles = inject(ProfileService);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  readonly auth = inject(AuthService);
  user: User | null = null;
  posts: Post[] = [];
  reviews: CourseReview[] = [];
  receivedLikes = 0;
  friendState = '';
  level: User['level'] | null = null;
  activities: Activity[] = [];
  visibilityLabels: Record<string, string> = {};
  activityFiles: File[] = [];
  activityPreviews: string[] = [];
  activityReplyTarget: ActivityComment | null = null;
  favoritesOpen = false;
  favoritesLoading = false;
  favoritesError = '';
  favoriteItems: FavoriteItem[] = [];
  activitiesPage = 1;
  readonly activitiesPageSize = 8;
  readonly activityForm = this.fb.nonNullable.group({ content: ['', [Validators.required, Validators.maxLength(1000)]], visibility: ['public'] });
  readonly activityEditForm = this.fb.nonNullable.group({ content: ['', [Validators.required, Validators.maxLength(1000)]], visibility: ['public'] });
  errorMessage = '';
  editingActivityId: number | null = null;
  activitySaving = false;
  private routeSub?: Subscription;

  get pagedActivities() {
    return pageSlice(this.activities, this.activitiesPage, this.activitiesPageSize);
  }

  closeSiblingStats(event: Event) {
    const current = event.currentTarget as HTMLDetailsElement;
    if (!current.open) return;
    const group = current.closest('.profile-stats');
    group?.querySelectorAll<HTMLDetailsElement>('.profile-stat-detail[open]').forEach((item) => {
      if (item !== current) item.open = false;
    });
  }

  openFavorites() {
    if (!this.user || this.favoritesLoading) return;
    this.favoritesOpen = true;
    this.favoritesLoading = true;
    this.favoritesError = '';
    this.favoriteItems = [];
    this.profiles.favorites(this.user.id).pipe(
      catchError((error) => {
        this.favoritesError = error?.error?.message || '收藏内容加载失败，请稍后重试。';
        return EMPTY;
      }),
      finalize(() => (this.favoritesLoading = false)),
    ).subscribe((data) => {
      this.favoriteItems = data.items || [];
    });
  }

  closeFavorites() {
    this.favoritesOpen = false;
    this.favoritesError = '';
  }

  ngOnInit() {
    this.routeSub = this.route.paramMap.subscribe(() => this.load());
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.clearActivityPreviews();
  }

  load() {
    const param = this.route.snapshot.paramMap.get('id');
    const id = param === 'me' ? this.auth.currentUser()?.id : Number(param);
    if (!id) return;
    this.errorMessage = '';
    this.profiles.detail(id).pipe(
      catchError(() => {
        this.user = null;
        this.errorMessage = '个人主页加载失败，请稍后重试。';
        return EMPTY;
      }),
    ).subscribe((data) => {
      this.user = data.user;
      this.posts = data.posts;
      this.reviews = data.reviews;
      this.receivedLikes = data.receivedLikes;
      this.friendState = data.friendState;
      this.level = data.level;
      this.activities = data.activities;
      const maxPage = Math.max(1, Math.ceil(this.activities.length / this.activitiesPageSize));
      this.activitiesPage = Math.min(this.activitiesPage, maxPage);
      this.visibilityLabels = data.visibilityLabels;
      this.activityForm.controls.visibility.setValue(data.user.defaultActivityVisibility || 'public');
    });
  }

  appendEmoji(control: { value: string; setValue: (value: string) => void }, emoji: string) {
    control.setValue(`${control.value || ''}${emoji}`);
  }

  onActivityFiles(event: Event) {
    const input = event.target as HTMLInputElement;
    const selected = Array.from(input.files ?? []).filter((file) => file.type.startsWith('image/'));
    input.value = '';
    const nextFiles = [...this.activityFiles, ...selected];
    if (nextFiles.length > 3) this.toast.warning('最多只能选择 3 张图片。');
    this.activityFiles = nextFiles.slice(0, 3);
    this.refreshActivityPreviews(this.activityFiles);
  }

  createActivity() {
    if (this.activityForm.invalid) return;
    const form = new FormData();
    form.set('content', this.activityForm.value.content || '');
    form.set('visibility', this.activityForm.value.visibility || 'public');
    this.activityFiles.forEach((file) => form.append('images', file));
    this.profiles.createActivity(form).subscribe((response) => {
      this.toast.success(response.message);
      this.activityForm.controls.content.reset();
      this.activityFiles = [];
      this.clearActivityPreviews();
      this.load();
    });
  }

  private refreshActivityPreviews(files: File[]) {
    this.clearActivityPreviews();
    this.activityPreviews = files.filter((file) => file.type.startsWith('image/')).map((file) => URL.createObjectURL(file));
  }

  private clearActivityPreviews() {
    this.activityPreviews.forEach((preview) => URL.revokeObjectURL(preview));
    this.activityPreviews = [];
  }

  likeActivity(activity: Activity) {
    this.profiles.likeActivity(activity.id).subscribe((response) => {
      activity.likeCount = response.data.likeCount;
      activity.likedByCurrentUser = response.data.liked;
      this.toast.show(response.message, 'info');
    });
  }

  commentActivity(activity: Activity, content: string, parent?: ActivityComment, replyTo?: ActivityComment) {
    if (!content.trim()) return;
    const root = parent?.parentId ? activity.comments?.find((item) => item.id === parent.parentId) || parent : parent;
    this.profiles.commentActivity(activity.id, content.trim(), root?.id ?? null, replyTo?.id ?? parent?.id ?? null).subscribe((response) => {
      this.toast.success(response.message);
      this.activityReplyTarget = null;
      this.load();
    });
  }

  startActivityEdit(activity: Activity) {
    this.editingActivityId = activity.id;
    this.activityEditForm.setValue({ content: activity.content, visibility: activity.visibility });
  }

  cancelActivityEdit() {
    this.editingActivityId = null;
    this.activityEditForm.reset({ content: '', visibility: 'public' });
  }

  saveActivityEdit(activity: Activity) {
    if (this.activityEditForm.invalid || this.activitySaving) return;
    this.activitySaving = true;
    this.profiles.updateActivity(activity.id, this.activityEditForm.getRawValue()).pipe(finalize(() => (this.activitySaving = false))).subscribe((response) => {
      this.toast.success(response.message);
      const index = this.activities.findIndex((item) => item.id === activity.id);
      if (index >= 0) this.activities[index] = response.data;
      this.cancelActivityEdit();
    });
  }

  async deleteActivity(activity: Activity) {
    if (!(await this.dialog.confirm({ title: '删除动态', message: '确定删除这条动态吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.profiles.deleteActivity(activity.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.load();
    });
  }

  async deleteActivityComment(comment: ActivityComment) {
    if (!(await this.dialog.confirm({ title: '删除评论', message: '确定删除这条评论吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.profiles.deleteActivityComment(comment.id).subscribe((response) => {
      this.toast.show(response.message, 'info');
      this.activityReplyTarget = null;
      this.load();
    });
  }

  addFriend() {
    if (!this.user) return;
    this.api.post('/chat/friends/' + this.user.id + '/requests', { message: '你好，想加你为好友。' }).subscribe((response) => {
      this.toast.success(response.message);
      this.load();
    });
  }

  async report(targetType: string, targetId: number) {
    const description = await this.dialog.prompt({ title: '提交举报', label: '举报说明（可选，最多 300 字）', maxLength: 300, textarea: true, confirmText: '提交' });
    if (description === null) return;
    this.profiles.report(targetType, targetId, { reason: 'other', description }).subscribe((response) => this.toast.success(response.message));
  }
}

function pageSlice<T>(items: T[], page: number, pageSize: number) {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, AvatarComponent, LoadingComponent, PageErrorComponent],
  template: `
    @if (user) {
      <div class="page-shell narrow">
        <header class="tool-header profile-settings-header"><div><h1>个人设置</h1><p>资料、头像、主页封面、动态权限和账号安全都在这里处理。</p></div><a class="btn btn-outline-secondary" [routerLink]="['/profiles', user.id]"><i class="bi bi-arrow-left"></i> 返回主页</a></header>
        <div class="settings-stack">
          <form class="form-surface" [formGroup]="profileForm" (ngSubmit)="saveProfile()" novalidate><div class="settings-section-head"><h2>基本资料</h2><span>帖子、评价和聊天里都会显示</span></div><div class="mb-3"><label class="form-label" for="nickname">昵称</label><div class="input-shell"><i class="bi bi-person"></i><input id="nickname" class="form-control" formControlName="nickname"></div></div><div class="settings-grid inner profile-campus-grid"><div class="mb-3"><label class="form-label" for="campusDepartment">学院</label><div class="input-shell"><i class="bi bi-building"></i><select id="campusDepartment" class="form-select" formControlName="campusDepartment"><option value="">请选择学院</option>@for (department of departmentOptions; track department) { <option [value]="department">{{ department }}</option> }</select></div></div><div class="mb-3 profile-grade-field"><label class="form-label" for="grade">年级</label><div class="input-shell"><i class="bi bi-calendar3"></i><select id="grade" class="form-select" formControlName="grade"><option value="">请选择年级</option>@for (grade of gradeOptions; track grade) { <option [value]="grade">{{ grade }}</option> }</select></div></div></div><div class="mb-3"><label class="form-label" for="bio">个性签名</label><textarea id="bio" class="form-control" rows="4" formControlName="bio"></textarea></div><div class="settings-grid inner profile-privacy-grid"><div class="mb-3"><label class="form-label" for="defaultVisibility">默认动态权限</label><select id="defaultVisibility" class="form-select" formControlName="defaultActivityVisibility"><option value="public">所有人可见</option><option value="friends">仅好友可见</option><option value="private">仅自己可见</option></select><div class="form-help">发布动态时默认使用，也可以单条修改。</div></div><div class="mb-3"><label class="form-label" for="favoritesVisibility">收藏内容权限</label><select id="favoritesVisibility" class="form-select" formControlName="favoritesVisibility"><option value="public">其他用户可见</option><option value="private">仅自己可见</option></select><div class="form-help">关闭后别人点击队标会看到访问权限提示。</div></div></div><button class="btn btn-primary" type="submit">保存资料</button></form>
          <div class="settings-grid">
            <form class="form-surface" (submit)="$event.preventDefault(); uploadAvatar()" enctype="multipart/form-data" novalidate><div class="settings-section-head"><h2>头像</h2><span>注册时使用默认头像</span></div><div class="current-avatar"><cb-avatar [user]="user" size="xl" /></div><label class="form-label" for="avatar">头像</label><input id="avatar" class="form-control" type="file" accept="image/*" (change)="onAvatarFile($event)"><div class="form-help">支持 jpg、png、gif、webp，最大 2MB。</div><div id="avatarPreview" class="upload-preview compact">@if (avatarPreview) { <img [src]="avatarPreview" alt="头像预览"> }</div><button class="btn btn-outline-primary mt-3" type="submit">上传头像</button></form>
            <form class="form-surface" (submit)="$event.preventDefault(); uploadCover()" enctype="multipart/form-data" novalidate><div class="settings-section-head"><h2>主页封面</h2><span>显示在个人主页顶部</span></div><div class="cover-preview" [style.background-image]="'url(' + user.coverImage + ')'"></div><label class="form-label" for="cover">主页封面</label><input id="cover" class="form-control" type="file" accept="image/*" (change)="onCoverFile($event)"><div class="form-help">建议使用横向图片，最大 5MB。</div><div id="coverPreview" class="upload-preview compact">@if (coverPreview) { <img [src]="coverPreview" alt="封面预览"> }</div><button class="btn btn-outline-primary mt-3" type="submit">上传封面</button></form>
          </div>
          <form class="form-surface" [formGroup]="passwordForm" (ngSubmit)="changePassword()" novalidate><div class="settings-section-head"><h2>修改密码</h2><span>需要先通过邮箱验证码验证</span></div><div class="form-help mb-3">当前验证邮箱：{{ user.email || '未绑定邮箱' }}</div><div class="settings-grid inner"><div class="mb-3"><label class="form-label" for="oldPassword">旧密码</label><div class="input-shell"><i class="bi bi-lock"></i><input id="oldPassword" class="form-control" type="password" formControlName="oldPassword"></div></div><div class="mb-3"><label class="form-label" for="newPassword">新密码</label><div class="input-shell"><i class="bi bi-shield-lock"></i><input id="newPassword" class="form-control" type="password" formControlName="newPassword"></div></div><div class="mb-3"><label class="form-label" for="confirmPassword">确认新密码</label><div class="input-shell"><i class="bi bi-check2-square"></i><input id="confirmPassword" class="form-control" type="password" formControlName="confirmPassword"></div></div></div><div class="settings-code-row"><div class="mb-0"><label class="form-label" for="passwordEmailCode">邮箱验证码</label><div class="input-shell"><i class="bi bi-shield-check"></i><input id="passwordEmailCode" class="form-control" inputmode="numeric" autocomplete="one-time-code" formControlName="emailCode"></div></div><button class="btn btn-outline-secondary" type="button" [disabled]="passwordCodeSending" (click)="sendPasswordCode()"><i class="bi bi-envelope"></i> {{ passwordCodeSending ? '发送中' : '发送验证码' }}</button></div><button class="btn btn-outline-primary mt-3" type="submit">修改密码</button></form>
          <section class="form-surface danger-zone"><div class="settings-section-head"><h2>注销账号</h2><span>普通用户需管理员审核，管理员不能注销</span></div>@if (user.isAdmin) { <div class="empty-state small">管理员账号不能提交注销申请。</div> } @else if (user.deactivationRequested) { <div class="empty-state small">注销申请已提交，管理员审核后会通知你。</div> } @else { <form [formGroup]="deactivationForm" (ngSubmit)="requestDeactivation()" novalidate><label class="form-label" for="deactivationReason">注销原因</label><textarea id="deactivationReason" class="form-control" rows="4" placeholder="请说明注销原因" formControlName="reason"></textarea><div class="form-help">审核通过后账号会停用，公开内容会保留归档。</div><button class="btn btn-outline-danger mt-3" type="submit">提交注销申请</button></form> }</section>
        </div>
      </div>
    } @else if (errorMessage) {
      <div class="page-shell narrow">
        <cb-page-error [message]="errorMessage" (retry)="load()" />
      </div>
    } @else {
      <div class="page-shell narrow">
        <cb-loading text="正在加载个人设置" label="个人设置加载中" />
      </div>
    }
  `,
})
export class ProfileEditPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly profiles = inject(ProfileService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  user: User | null = null;
  avatarFile: File | null = null;
  coverFile: File | null = null;
  avatarPreview: string | null = null;
  coverPreview: string | null = null;
  errorMessage = '';
  passwordCodeSending = false;
  readonly departmentOptions = ['计算机学院', '软件学院', '人工智能学院', '电子信息学院', '数学与统计学院', '经济管理学院', '外国语学院', '机械工程学院', '材料科学与工程学院', '艺术设计学院', '马克思主义学院', '体育学院', '心理健康教育中心', '创新创业学院'];
  readonly gradeOptions = ['2022级', '2023级', '2024级', '2025级', '2026级'];
  readonly profileForm = this.fb.nonNullable.group({ nickname: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]], campusDepartment: ['', Validators.maxLength(80)], grade: ['', Validators.maxLength(30)], bio: ['', Validators.maxLength(180)], defaultActivityVisibility: ['public'], favoritesVisibility: ['public'] });
  readonly passwordForm = this.fb.nonNullable.group({ oldPassword: ['', Validators.required], newPassword: ['', [Validators.required, Validators.minLength(6)]], confirmPassword: ['', Validators.required], emailCode: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]] });
  readonly deactivationForm = this.fb.nonNullable.group({ reason: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(300)]] });

  ngOnInit() {
    this.load();
  }

  ngOnDestroy() {
    this.clearPreview('avatar');
    this.clearPreview('cover');
  }

  load() {
    const id = this.auth.currentUser()?.id;
    if (!id) return;
    this.errorMessage = '';
    this.profiles.detail(id).pipe(
      catchError(() => {
        this.user = null;
        this.errorMessage = '个人设置加载失败，请稍后重试。';
        return EMPTY;
      }),
    ).subscribe((data) => {
      this.user = data.user;
      this.profileForm.patchValue({ nickname: data.user.nickname, campusDepartment: data.user.campusDepartment || '', grade: data.user.grade || '', bio: data.user.bio || '', defaultActivityVisibility: data.user.defaultActivityVisibility || 'public', favoritesVisibility: data.user.favoritesVisibility || 'public' });
    });
  }

  onAvatarFile(event: Event) {
    this.avatarFile = this.fileFrom(event, 2 * 1024 * 1024, '头像');
    this.refreshPreview('avatar', this.avatarFile);
  }

  onCoverFile(event: Event) {
    this.coverFile = this.fileFrom(event, 5 * 1024 * 1024, '主页封面');
    this.refreshPreview('cover', this.coverFile);
  }

  private fileFrom(event: Event, maxSize: number, label: string) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    if (!file) return null;
    if (!file.type.startsWith('image/')) {
      input.value = '';
      this.toast.warning('请选择图片文件。');
      return null;
    }
    if (file.size > maxSize) {
      input.value = '';
      this.toast.warning(`${label}图片超过大小限制。`);
      return null;
    }
    return file;
  }

  saveProfile() {
    if (this.profileForm.invalid) return;
    this.profiles.update(this.profileForm.getRawValue()).subscribe((response) => {
      this.toast.success(response.message);
      this.auth.refreshCounts().subscribe();
      this.load();
    });
  }

  uploadAvatar() {
    if (!this.avatarFile) {
      this.toast.warning('请先选择头像图片。');
      return;
    }
    const form = new FormData();
    form.set('avatar', this.avatarFile);
    this.profiles.avatar(form).subscribe((response) => {
      this.toast.success(response.message);
      this.user = response.data;
      this.avatarFile = null;
      this.clearPreview('avatar');
      this.resetFileInput('avatar');
      this.auth.refreshCounts().subscribe();
    });
  }

  uploadCover() {
    if (!this.coverFile) {
      this.toast.warning('请先选择主页封面图片。');
      return;
    }
    const form = new FormData();
    form.set('cover', this.coverFile);
    this.profiles.cover(form).subscribe((response) => {
      this.toast.success(response.message);
      this.user = response.data;
      this.coverFile = null;
      this.clearPreview('cover');
      this.resetFileInput('cover');
      this.auth.refreshCounts().subscribe();
    });
  }

  private refreshPreview(kind: 'avatar' | 'cover', file: File | null) {
    this.clearPreview(kind);
    if (!file || !file.type.startsWith('image/')) return;
    const preview = URL.createObjectURL(file);
    if (kind === 'avatar') {
      this.avatarPreview = preview;
    } else {
      this.coverPreview = preview;
    }
  }

  private clearPreview(kind: 'avatar' | 'cover') {
    const preview = kind === 'avatar' ? this.avatarPreview : this.coverPreview;
    if (preview) URL.revokeObjectURL(preview);
    if (kind === 'avatar') {
      this.avatarPreview = null;
    } else {
      this.coverPreview = null;
    }
  }

  private resetFileInput(id: 'avatar' | 'cover') {
    const input = document.getElementById(id) as HTMLInputElement | null;
    if (input) input.value = '';
  }

  changePassword() {
    if (this.passwordForm.invalid || this.passwordForm.value.newPassword !== this.passwordForm.value.confirmPassword) return;
    this.profiles.password(this.passwordForm.getRawValue()).subscribe((response) => {
      this.toast.success(response.message);
      this.passwordForm.reset();
    });
  }

  sendPasswordCode() {
    if (this.passwordCodeSending) return;
    this.passwordCodeSending = true;
    this.profiles
      .sendPasswordCode()
      .pipe(finalize(() => (this.passwordCodeSending = false)))
      .subscribe((response) => this.toast.success(response.message));
  }

  requestDeactivation() {
    if (this.deactivationForm.invalid) return;
    this.profiles.deactivation(this.deactivationForm.value.reason || '').subscribe((response) => {
      this.toast.success(response.message);
      this.load();
    });
  }
}
