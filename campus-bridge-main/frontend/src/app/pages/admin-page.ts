import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, finalize, Subscription } from 'rxjs';
import { DialogChoice, DialogService } from '../core/dialog.service';
import { AdminService } from '../services/admin.service';
import { CourseService } from '../services/course.service';
import { ToastService } from '../core/toast.service';
import { DateOnlyPipe, DateTimePipe } from '../shared/pipes';
import { AvatarComponent, LevelBadgeComponent, LoadingComponent, PaginationComponent } from '../shared/ui';
import { Course, PaginationMeta } from '../models';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, DateTimePipe, DateOnlyPipe, AvatarComponent, LevelBadgeComponent, LoadingComponent, PaginationComponent],
  template: `
    <div class="admin-shell">
      <aside class="admin-nav">
        <a class="brand-mark" routerLink="/admin"><span class="brand-icon"><i class="bi bi-shield-check"></i></span><span>管理后台</span></a>
        <nav><a routerLink="/admin"><i class="bi bi-speedometer2"></i> 后台首页</a><a routerLink="/admin/reports"><i class="bi bi-flag"></i> 举报管理</a><a routerLink="/admin/users"><i class="bi bi-people"></i> 用户管理</a><a routerLink="/admin/courses"><i class="bi bi-journal-bookmark"></i> 课程管理</a><a routerLink="/admin/posts"><i class="bi bi-chat-square-text"></i> 帖子管理</a><a routerLink="/admin/comments"><i class="bi bi-chat-left"></i> 评论管理</a><a routerLink="/admin/punishments"><i class="bi bi-person-slash"></i> 处罚记录</a></nav>
      </aside>
      <section class="admin-content">
        @if (loading) {
          <cb-loading text="正在加载后台数据" label="后台数据加载中" />
        } @else if (section === 'dashboard') {
          <header class="tool-header"><div><h1>后台首页</h1><p>查看待处理举报、今日内容和当前处罚状态。</p></div></header>
          @if (data?.stats) { <section class="admin-stat-grid"><div><strong>{{ data.stats.pendingReports }}</strong><span>待处理举报</span></div><div><strong>{{ data.stats.deactivationRequests }}</strong><span>注销申请</span></div><div><strong>{{ data.stats.todayPosts }}</strong><span>今日帖子</span></div><div><strong>{{ data.stats.todayComments }}</strong><span>今日评论</span></div><div><strong>{{ data.stats.todayUsers }}</strong><span>今日用户</span></div><div><strong>{{ data.stats.activePunishments }}</strong><span>处罚中用户</span></div></section> }
          <section class="table-surface"><div class="list-toolbar"><h2>最近举报</h2><a class="btn btn-sm btn-outline-primary" routerLink="/admin/reports">查看全部</a></div><div class="table-responsive"><table class="table align-middle"><thead><tr><th>时间</th><th>举报人</th><th>对象</th><th>原因</th><th>状态</th></tr></thead><tbody>@for (report of data?.recentReports || []; track report.id) { <tr><td>{{ report.createdAt | dt }}</td><td>{{ report.reporter.nickname }}</td><td>{{ report.targetSummary }}</td><td>{{ report.reason }}</td><td><span class="status-badge status-{{ report.status }}">{{ report.status }}</span></td></tr> } @empty { <tr><td colspan="5" class="text-muted">暂无举报。</td></tr> }</tbody></table></div></section>
        }

        @if (!loading && section === 'reports') {
          <header class="tool-header"><div><h1>举报管理</h1><p>审核举报、删除违规内容或处罚用户。</p></div><div class="filter-pills">@for (item of reportStatuses; track item.key) { <a [class.active]="status === item.key" [routerLink]="['/admin/reports']" [queryParams]="{status:item.key,page:1}">{{ item.label }}</a> }</div></header>
          <section class="table-surface"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>时间</th><th>举报人</th><th>被举报人</th><th>对象</th><th>原因</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (report of data?.reports || []; track report.id) { <tr><td>{{ report.createdAt | dt }}</td><td>{{ report.reporter.nickname }}</td><td>{{ report.reportedUser?.nickname || '无' }}</td><td>{{ report.targetSummary }}</td><td><strong>{{ report.reason }}</strong><br><small>{{ report.description }}</small></td><td><span class="status-badge status-{{ report.status }}">{{ report.status }}</span></td><td><div class="table-actions"><button class="btn btn-sm btn-outline-success" (click)="handleReport(report.id,'resolve')">标记处理</button><button class="btn btn-sm btn-outline-secondary" (click)="handleReport(report.id,'reject')">驳回</button><button class="btn btn-sm btn-outline-danger" (click)="handleReport(report.id,'delete')">删除内容</button>@if (report.reportedUser) { <button class="btn btn-sm btn-danger" (click)="punishReport(report)">处罚</button> }</div></td></tr> } @empty { <tr><td colspan="7" class="text-muted">暂无举报。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section>
        }

        @if (!loading && section === 'users') {
          <header class="tool-header"><div><h1>用户管理</h1><p>搜索用户，查看角色、等级和处罚状态。</p></div><form class="admin-search" (ngSubmit)="searchUsers(q.value)"><input #q class="form-control" [value]="data?.q || ''" placeholder="用户名或昵称"><button class="btn btn-dark" type="submit">搜索</button></form></header>
          @if ((data?.deactivationRequests || []).length) { <section class="table-surface mb-3"><div class="list-toolbar"><h2>注销审核</h2><span>{{ data.deactivationRequests.length }} 个待处理</span></div><div class="table-responsive"><table class="table align-middle"><thead><tr><th>用户</th><th>申请时间</th><th>原因</th><th>操作</th></tr></thead><tbody>@for (row of data.deactivationRequests; track row.id) { <tr><td><div class="table-user"><cb-avatar [user]="row" size="sm" /><span><strong>{{ row.nickname }}</strong><small>@{{ row.username }}</small></span></div></td><td>{{ row.deactivationRequestedAt | dt }}</td><td>{{ row.deactivationReason }}</td><td><div class="table-actions"><button class="btn btn-sm btn-outline-danger" (click)="deactivate(row.id,'approve')">通过注销</button><button class="btn btn-sm btn-outline-secondary" (click)="deactivate(row.id,'reject')">驳回</button></div></td></tr> }</tbody></table></div></section> }
          <section class="table-surface"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>用户</th><th>角色</th><th>经验</th><th>注册时间</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (user of data?.users || []; track user.id) { <tr><td><div class="table-user"><cb-avatar [user]="user" size="sm" /><span><strong>{{ user.nickname }}</strong><small>@{{ user.username }}</small></span></div></td><td>{{ user.role }}</td><td>{{ user.experience }} · <cb-level [user]="user" /></td><td>{{ user.createdAt | dateOnly }}</td><td><span class="status-badge" [class.status-rejected]="!user.accountActive" [class.status-pending]="user.deactivationRequested || user.hasActivePunishment" [class.status-resolved]="user.accountActive && !user.deactivationRequested && !user.hasActivePunishment">{{ !user.accountActive ? '已停用' : user.deactivationRequested ? '注销待审' : user.hasActivePunishment ? '处罚中' : '正常' }}</span></td><td><div class="table-actions"><a class="btn btn-sm btn-outline-primary" [routerLink]="['/profiles', user.id]">主页</a><button class="btn btn-sm btn-danger" (click)="punishUser(user)">处罚</button></div></td></tr> } @empty { <tr><td colspan="6" class="text-muted">没有找到用户。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section>
        }

        @if (!loading && section === 'posts') { <header class="tool-header"><div><h1>帖子管理</h1><p>搜索帖子并删除违规内容。</p></div><form class="admin-search" (ngSubmit)="searchPosts(pq.value)"><input #pq class="form-control" [value]="data?.q || ''" placeholder="标题或正文"><button class="btn btn-dark" type="submit">搜索</button></form></header><section class="table-surface"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>标题</th><th>作者</th><th>分类</th><th>时间</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (post of data?.posts || []; track post.id) { <tr><td><a [routerLink]="['/forum/posts', post.id]">{{ post.title }}</a></td><td>{{ post.author.nickname }}</td><td>{{ post.category.name }}</td><td>{{ post.createdAt | dt }}</td><td>{{ post.isDeleted ? '已删除' : '正常' }}</td><td>@if (!post.isDeleted) { <button class="btn btn-sm btn-outline-danger" (click)="deletePost(post.id)">删除</button> }</td></tr> } @empty { <tr><td colspan="6" class="text-muted">没有找到帖子。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section> }
        @if (!loading && section === 'courses') {
          <header class="tool-header"><div><h1>课程管理</h1><p>维护课程图片、名称、院系、老师和学期信息。</p></div><div class="admin-course-toolbar"><form class="admin-search" (ngSubmit)="searchCourses(courseQuery.value)"><input #courseQuery class="form-control" [value]="courseData?.q || ''" placeholder="课程名、老师或院系"><button class="btn btn-dark" type="submit">搜索</button></form><button class="btn btn-primary" type="button" (click)="newCourse()"><i class="bi bi-plus-lg"></i> 新增课程</button></div></header>
          <section class="table-surface"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>图片</th><th>课程</th><th>老师/院系</th><th>评分</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (course of courseData?.courses || []; track course.id) { <tr><td><img class="admin-course-thumb" [src]="course.imageUrl" [alt]="course.name + '图片'"></td><td><a [routerLink]="['/courses', course.id]">{{ course.name }}</a><br><small>{{ course.semester || '学期未填写' }}</small></td><td>{{ course.teacher }}<br><small>{{ course.department || '未填写院系' }}</small></td><td>{{ course.averageScore || '暂无' }} · {{ course.reviewCount }} 条评价</td><td><span class="status-badge" [class.status-rejected]="course.isDeleted" [class.status-resolved]="!course.isDeleted">{{ course.isDeleted ? '已删除' : '正常' }}</span></td><td><div class="table-actions"><button class="btn btn-sm btn-outline-primary" type="button" (click)="editCourse(course)">编辑</button>@if (!course.isDeleted) { <button class="btn btn-sm btn-outline-danger" type="button" (click)="deleteCourse(course)">删除</button> }</div></td></tr> } @empty { <tr><td colspan="6" class="text-muted">没有找到课程。</td></tr> }</tbody></table></div><cb-pagination [page]="courseData?.pagination?.page || currentPage()" [pageSize]="courseData?.pagination?.pageSize || pageSize" [total]="courseData?.pagination?.total || 0" (pageChange)="changePage($event)" /></section>
          @if (courseModalOpen) {
            <div class="admin-course-modal" role="presentation" (click)="closeCourseModal()">
              <form class="admin-course-dialog" role="dialog" aria-modal="true" [attr.aria-label]="editingCourse ? '编辑课程' : '新增课程'" [formGroup]="courseForm" (ngSubmit)="saveCourse()" enctype="multipart/form-data" novalidate (click)="$event.stopPropagation()">
                <header class="admin-course-modal-head">
                  <div><h2>{{ editingCourse ? '编辑课程' : '新增课程' }}</h2><p>{{ editingCourse ? '修改课程图片、老师、院系与展示状态。' : '添加新的课程评价条目。' }}</p></div>
                  <button class="icon-button" type="button" aria-label="关闭" (click)="closeCourseModal()" [disabled]="courseSaving"><i class="bi bi-x-lg"></i></button>
                </header>
                <div class="admin-course-modal-body">
                  <div class="admin-course-form-grid">
                    <label><span>课程名称</span><input class="form-control" formControlName="name" maxlength="80" autocomplete="off">@if (courseForm.controls.name.touched && courseForm.controls.name.invalid) { <small class="text-danger">请输入 2-80 个字符。</small> }</label>
                    <label><span>任课老师</span><input class="form-control" formControlName="teacher" maxlength="40" autocomplete="off">@if (courseForm.controls.teacher.touched && courseForm.controls.teacher.invalid) { <small class="text-danger">请输入 2-40 个字符。</small> }</label>
                    <label><span>院系</span><input class="form-control" formControlName="department" maxlength="80" autocomplete="off"></label>
                    <label><span>学期</span><input class="form-control" formControlName="semester" maxlength="40" autocomplete="off"></label>
                    <label class="wide"><span>课程说明</span><textarea class="form-control" rows="3" formControlName="description" maxlength="1000"></textarea></label>
                    <label><span>图片来源</span><input class="form-control" formControlName="imageSource" maxlength="500" autocomplete="off"></label>
                    <label><span>课程图片</span><input class="form-control" type="file" accept="image/*" (change)="onCourseImage($event)"><small>可上传 jpg、png、gif、webp，最大 5MB。</small></label>
                    <label><span>状态</span><select class="form-select" formControlName="isDeleted"><option [ngValue]="false">正常显示</option><option [ngValue]="true">已删除隐藏</option></select></label>
                  </div>
                  <div class="admin-course-preview-row">
                    <img [src]="courseImagePreview || editingCourse?.imageUrl || '/static/assets/photos/courses/courses-library-wide.jpg'" alt="课程图片预览">
                    <div><strong>{{ courseForm.value.name || '课程名称' }}</strong><span>{{ courseForm.value.teacher || '任课老师' }} · {{ courseForm.value.department || '院系' }}</span></div>
                  </div>
                </div>
                <footer class="admin-course-modal-actions">
                  <button class="btn btn-outline-secondary" type="button" (click)="closeCourseModal()" [disabled]="courseSaving">取消</button>
                  <button class="btn btn-primary" type="submit" [disabled]="courseForm.invalid || courseSaving"><i class="bi bi-check2-circle"></i> {{ courseSaving ? '保存中' : editingCourse ? '保存课程' : '新增课程' }}</button>
                </footer>
              </form>
            </div>
          }
        }
        @if (!loading && section === 'comments') { <header class="tool-header"><div><h1>评论管理</h1><p>搜索帖子评论，查看关联帖子并删除违规内容。</p></div><form class="admin-search" (ngSubmit)="searchComments(cq.value)"><input #cq class="form-control" [value]="data?.q || ''" placeholder="评论内容"><button class="btn btn-dark" type="submit">搜索</button></form></header><section class="table-surface"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>评论</th><th>作者</th><th>关联帖子</th><th>时间</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (comment of data?.comments || []; track comment.id) { <tr><td>{{ comment.content }}</td><td>{{ comment.author.nickname }}</td><td><a [routerLink]="['/forum/posts', comment.postId]">{{ comment.postTitle }}</a></td><td>{{ comment.createdAt | dt }}</td><td>{{ comment.isDeleted ? '已删除' : '正常' }}</td><td>@if (!comment.isDeleted) { <button class="btn btn-sm btn-outline-danger" (click)="deleteComment(comment.id)">删除</button> }</td></tr> } @empty { <tr><td colspan="6" class="text-muted">没有找到评论。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section> }
        @if (!loading && section === 'punishments') { <header class="tool-header"><div><h1>处罚记录</h1><p>查看处罚类型、时间、原因和管理员。</p></div></header><section class="table-surface"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>用户</th><th>类型</th><th>原因</th><th>开始</th><th>结束</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (row of data?.punishments || []; track row.id) { <tr><td>{{ row.user.nickname }}</td><td>{{ row.type }}</td><td>{{ row.reason }}</td><td>{{ row.startsAt | dt }}</td><td>{{ row.endsAt | dt }}</td><td>{{ row.isCurrent ? '生效中' : '已结束' }}</td><td>@if (row.isActive) { <button class="btn btn-sm btn-outline-success" (click)="release(row.id)">解除处罚</button> }</td></tr> } @empty { <tr><td colspan="7" class="text-muted">暂无处罚记录。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section> }
      </section>
    </div>
  `,
})
export class AdminPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly admin = inject(AdminService);
  private readonly coursesApi = inject(CourseService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  section = 'dashboard';
  status = 'pending';
  data: any;
  courseData: { courses: Course[]; q: string; pagination: PaginationMeta } | null = null;
  editingCourse: Course | null = null;
  courseModalOpen = false;
  courseImageFile: File | null = null;
  courseImagePreview: string | null = null;
  courseSaving = false;
  loading = true;
  private routeSub: Subscription | null = null;
  readonly pageSize = 20;
  readonly courseForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    teacher: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
    department: ['', [Validators.maxLength(80)]],
    semester: ['', [Validators.maxLength(40)]],
    description: ['', [Validators.maxLength(1000)]],
    imageSource: ['', [Validators.maxLength(500)]],
    isDeleted: [false],
  });
  reportStatuses = [
    { key: 'pending', label: '待处理' },
    { key: 'resolved', label: '已处理' },
    { key: 'rejected', label: '已驳回' },
    { key: 'content_deleted', label: '已删内容' },
    { key: 'punished', label: '已处罚' },
    { key: 'all', label: '全部' },
  ];

  ngOnInit() {
    this.routeSub = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(() => this.load());
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.clearCourseImagePreview();
  }

  load() {
    this.section = this.route.snapshot.paramMap.get('section') || 'dashboard';
    this.status = this.route.snapshot.queryParamMap.get('status') || 'pending';
    const page = this.currentPage();
    const q = this.searchQuery();
    this.loading = true;
    this.data = null;
    if (this.section !== 'courses') this.courseData = null;
    if (this.section === 'dashboard') this.admin.dashboard().pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'reports') this.admin.reports(this.status, page, this.pageSize).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'users') this.admin.users(q, page, this.pageSize).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'courses') this.loadCourses();
    if (this.section === 'posts') this.admin.posts(q, page, this.pageSize).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'comments') this.admin.comments(q, page, this.pageSize).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'punishments') this.admin.punishments(page, this.pageSize).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
  }

  loadCourses() {
    this.loading = true;
    this.coursesApi.adminList({ q: this.searchQuery(), includeDeleted: true, page: this.currentPage(), pageSize: this.pageSize }).pipe(finalize(() => (this.loading = false))).subscribe((data) => {
      this.courseData = data;
    });
  }

  newCourse() {
    this.editingCourse = null;
    this.courseImageFile = null;
    this.clearCourseImagePreview();
    this.courseForm.reset({
      name: '',
      teacher: '',
      department: '',
      semester: '',
      description: '',
      imageSource: '',
      isDeleted: false,
    });
    this.courseForm.markAsPristine();
    this.courseForm.markAsUntouched();
    this.courseModalOpen = true;
  }

  editCourse(course: Course) {
    this.editingCourse = course;
    this.courseImageFile = null;
    this.clearCourseImagePreview();
    this.courseForm.reset({
      name: course.name,
      teacher: course.teacher,
      department: course.department || '',
      semester: course.semester || '',
      description: course.description || '',
      imageSource: course.imageSource || '',
      isDeleted: !!course.isDeleted,
    });
    this.courseForm.markAsPristine();
    this.courseForm.markAsUntouched();
    this.courseModalOpen = true;
  }

  closeCourseModal() {
    if (this.courseSaving) return;
    this.courseModalOpen = false;
    this.editingCourse = null;
    this.courseImageFile = null;
    this.clearCourseImagePreview();
    this.courseForm.reset({
      name: '',
      teacher: '',
      department: '',
      semester: '',
      description: '',
      imageSource: '',
      isDeleted: false,
    });
  }

  onCourseImage(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    this.courseImageFile = null;
    this.clearCourseImagePreview();
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.toast.warning('请选择有效的图片文件。');
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.toast.warning('课程图片不能超过 5MB。');
      input.value = '';
      return;
    }
    this.courseImageFile = file;
    this.courseImagePreview = URL.createObjectURL(file);
  }

  saveCourse() {
    if (this.courseForm.invalid || this.courseSaving) {
      this.courseForm.markAllAsTouched();
      return;
    }
    this.courseSaving = true;
    const form = new FormData();
    const value = this.courseForm.getRawValue();
    form.set('name', value.name);
    form.set('teacher', value.teacher);
    form.set('department', value.department || '');
    form.set('semester', value.semester || '');
    form.set('description', value.description || '');
    form.set('imageSource', value.imageSource || '');
    form.set('isDeleted', String(value.isDeleted));
    if (this.courseImageFile) form.set('image', this.courseImageFile);
    const request = this.editingCourse ? this.coursesApi.updateCourse(this.editingCourse.id, form) : this.coursesApi.createCourse(form);
    request.subscribe({
      next: (response) => {
        this.toast.success(response.message);
        this.courseSaving = false;
        this.closeCourseModal();
        this.loadCourses();
      },
      error: () => {
        this.courseSaving = false;
      },
    });
  }

  async deleteCourse(course: Course) {
    if (!(await this.dialog.confirm({ title: '删除课程', message: `确定删除“${course.name}”吗？课程评价记录会保留归档。`, confirmText: '删除课程', tone: 'danger' }))) return;
    this.coursesApi.deleteCourse(course.id).subscribe((res) => {
      this.toast.success(res.message);
      if (this.editingCourse?.id === course.id) this.closeCourseModal();
      this.loadCourses();
    });
  }

  async handleReport(id: number, action: string) {
    if (action === 'delete' && !(await this.dialog.confirm({ title: '删除关联内容', message: '确定删除关联内容吗？', confirmText: '删除内容', tone: 'danger' }))) return;
    this.admin.handleReport(id, action, action === 'reject' ? '证据不足，举报已驳回。' : action === 'delete' ? '违规内容已删除。' : '管理员已核实并处理。').subscribe((res) => { this.toast.success(res.message); this.load(); });
  }

  async punishReport(report: any) {
    const result = await this.dialog.punishment({
      title: '处罚被举报用户',
      message: report.reportedUser ? `被举报用户：${report.reportedUser.nickname}` : '',
      reason: `${report.reason}：${report.description || '举报属实，按社区规则处理。'}`,
      choices: this.punishmentChoices(),
    });
    if (!result) return;
    this.admin.punishReport(report.id, result.punishmentType, result.reason).subscribe((res) => { this.toast.success(res.message); this.load(); });
  }

  async punishUser(user: any) {
    const result = await this.dialog.punishment({
      title: `处罚 ${user.nickname}`,
      message: `@${user.username}`,
      choices: this.punishmentChoices(),
    });
    if (!result) return;
    this.admin.punishUser(user.id, result.punishmentType, result.reason).subscribe((res) => { this.toast.success(res.message); this.load(); });
  }

  async deactivate(id: number, action: string) {
    if (action === 'approve' && !(await this.dialog.confirm({ title: '通过注销申请', message: '确定通过注销申请并停用账号吗？', confirmText: '停用账号', tone: 'danger' }))) return;
    this.admin.handleDeactivation(id, action).subscribe((res) => { this.toast.success(res.message); this.load(); });
  }

  async deletePost(id: number) {
    if (!(await this.dialog.confirm({ title: '删除帖子', message: '确定删除这条帖子吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.admin.deletePost(id).subscribe((res) => { this.toast.success(res.message); this.load(); });
  }

  async deleteComment(id: number) {
    if (!(await this.dialog.confirm({ title: '删除评论', message: '确定删除这条评论吗？', confirmText: '删除', tone: 'danger' }))) return;
    this.admin.deleteComment(id).subscribe((res) => { this.toast.success(res.message); this.load(); });
  }

  async release(id: number) {
    if (!(await this.dialog.confirm({ title: '解除处罚', message: '确定解除处罚吗？', confirmText: '解除处罚' }))) return;
    this.admin.releasePunishment(id).subscribe((res) => { this.toast.success(res.message); this.load(); });
  }

  private punishmentChoices(): DialogChoice[] {
    const raw = this.data?.punishmentChoices;
    if (Array.isArray(raw) && raw.length) return raw.map((item: [string, string]) => ({ value: item[0], label: item[1] }));
    return [
      { value: 'warning', label: '警告' },
      { value: 'no_comment', label: '禁止发表评论 3 天' },
      { value: 'no_post', label: '禁止发帖 3 天' },
      { value: 'no_course_review', label: '禁止课程评价 3 天' },
      { value: 'ban_1', label: '封号 1 天' },
      { value: 'ban_3', label: '封号 3 天' },
      { value: 'ban_7', label: '封号 7 天' },
    ];
  }

  currentPage() {
    const page = Number(this.route.snapshot.queryParamMap.get('page') || 1);
    return Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  }

  changePage(page: number) {
    this.router.navigate(['/admin', this.section], {
      queryParams: { ...this.activeQueryParams(), page },
    });
  }

  searchUsers(q: string) { this.searchSection('users', q); }
  searchCourses(q: string) { this.searchSection('courses', q); }
  searchPosts(q: string) { this.searchSection('posts', q); }
  searchComments(q: string) { this.searchSection('comments', q); }

  private searchSection(section: string, q: string) {
    this.router.navigate(['/admin', section], {
      queryParams: { q: q.trim() || null, page: 1 },
    });
  }

  private searchQuery() {
    return this.route.snapshot.queryParamMap.get('q') || '';
  }

  private activeQueryParams() {
    const params: Record<string, string | number | null> = {};
    const q = this.searchQuery();
    if (q) params['q'] = q;
    if (this.section === 'reports') params['status'] = this.status;
    return params;
  }

  private clearCourseImagePreview() {
    if (this.courseImagePreview) URL.revokeObjectURL(this.courseImagePreview);
    this.courseImagePreview = null;
  }
}
