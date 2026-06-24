import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, finalize, forkJoin, Subscription } from 'rxjs';
import type { EChartsCoreOption } from 'echarts/core';
import { gsap } from 'gsap';
import { DialogChoice, DialogService } from '../core/dialog.service';
import { AdminService } from '../services/admin.service';
import { CourseService } from '../services/course.service';
import { ToastService } from '../core/toast.service';
import { DateOnlyPipe, DateTimePipe } from '../shared/pipes';
import { AdminChartComponent } from '../shared/admin-chart.component';
import { AvatarComponent, LevelBadgeComponent, LoadingComponent, PaginationComponent } from '../shared/ui';
import { Course, PaginationMeta } from '../models';
import { AuthService } from '../core/auth.service';

type ExportFormat = 'xlsx' | 'pdf';
interface AdminChartOptions {
  contentTrend: EChartsCoreOption | null;
  reportStatus: EChartsCoreOption | null;
  categoryPosts: EChartsCoreOption | null;
  interactionMix: EChartsCoreOption | null;
  departments: EChartsCoreOption | null;
  topCourses: EChartsCoreOption | null;
}

interface DashboardChartItem {
  key: keyof AdminChartOptions;
  title: string;
  description: string;
  metric: string;
  option: EChartsCoreOption | null;
  empty: boolean;
}

@Component({
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    DateTimePipe,
    DateOnlyPipe,
    AvatarComponent,
    LevelBadgeComponent,
    LoadingComponent,
    PaginationComponent,
    AdminChartComponent,
  ],
  template: `
    <div class="admin-shell admin-redesign">
      <aside class="admin-nav admin-side">
        <a class="brand-mark admin-brand" routerLink="/admin">
          <span class="brand-icon"><i class="bi bi-shield-check"></i></span>
          <span>管理后台</span>
        </a>
        <nav>
          @for (item of navItems; track item.section) {
            <a [routerLink]="item.link" [class.active]="section === item.section">
              <i class="bi {{ item.icon }}"></i>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>
      </aside>

      <section class="admin-content admin-workspace">
        @if (loading) {
          <cb-loading text="正在加载后台数据" label="后台数据加载中" />
        } @else if (section === 'dashboard') {
          <section class="admin-orbit-dashboard" aria-label="数据总览">
            <div class="admin-fluid-field" aria-hidden="true">
              <span class="admin-fluid-blob admin-fluid-blob-one"></span>
              <span class="admin-fluid-blob admin-fluid-blob-two"></span>
              <span class="admin-fluid-blob admin-fluid-blob-three"></span>
            </div>

            <section class="admin-dashboard-banner" aria-label="数据总览标题">
              <div class="admin-dashboard-banner-copy">
                <h1>数据总览</h1>
                <p>把用户、内容、课程与治理记录收拢成一条清晰的运营视线。</p>
              </div>
            </section>

            <section class="admin-bubble-field" aria-label="核心指标">
              @for (card of kpiCards(); track card.key) {
                <button
                  class="admin-kpi-bubble admin-kpi-bubble-{{ card.key }}"
                  type="button"
                  [class.admin-kpi-bubble-alert]="card.tone === 'alert'"
                  [class.active]="activeDashboardChart === dashboardChartIndex(card.key)"
                  (click)="selectDashboardChart(dashboardChartIndex(card.key))"
                  (mouseenter)="animateBubble($event, true)"
                  (mouseleave)="animateBubble($event, false)"
                >
                  <span class="admin-bubble-glow"></span>
                  <span class="admin-bubble-liquid"></span>
                  <span class="admin-bubble-icon"><i class="bi {{ card.icon }}"></i></span>
                  <span class="admin-bubble-copy">
                    <span>{{ card.label }}</span>
                    <strong>{{ displayKpiValue(card) }}</strong>
                    <small>{{ card.note }}</small>
                  </span>
                </button>
              }
            </section>

            <section class="admin-chart-carousel" aria-label="交互式图表">
              <button class="admin-chart-arrow admin-chart-arrow-left" type="button" aria-label="上一张图表" (click)="prevDashboardChart()">
                <i class="bi bi-chevron-left"></i>
              </button>

              <div class="admin-chart-stage">
                @if (activeDashboardChartItem(); as chart) {
                  <cb-admin-chart
                    [title]="chart.title"
                    [description]="chart.description"
                    [metric]="chart.metric"
                    [option]="chart.option"
                    [empty]="chart.empty"
                    [height]="230"
                    [wide]="true"
                  />
                }
              </div>

              <button class="admin-chart-arrow admin-chart-arrow-right" type="button" aria-label="下一张图表" (click)="nextDashboardChart()">
                <i class="bi bi-chevron-right"></i>
              </button>

              <div class="admin-chart-dots" aria-label="图表分页">
                @for (item of dashboardCharts(); track item.key; let i = $index) {
                  <button type="button" [class.active]="activeDashboardChart === i" (click)="selectDashboardChart(i)" [attr.aria-label]="'切换到' + item.title">
                    <span></span>
                  </button>
                }
              </div>
            </section>
          </section>
        }

        @if (!loading && section === 'exports') {
          <section class="admin-export-layout" aria-label="后台数据导出中心">
            <section class="admin-export-detail">
              <div class="admin-export-hero">
                <span class="admin-export-visual" [style.background-image]="'url(' + exportVisual(selectedDataset).image + ')'"></span>
                <div>
                  <span class="admin-kicker">Data Export</span>
                  <h2>{{ selectedExport()?.name || '选择数据集' }}</h2>
                  <p>{{ selectedExport()?.description || '请选择左侧需要导出的后台数据。' }}</p>
                </div>
              </div>
              <div class="admin-export-count">
                <span>当前可导出记录</span>
                <strong>{{ selectedExport()?.records || 0 }}</strong>
                <em>{{ selectedExport()?.name || '数据集' }}</em>
              </div>
              <div class="admin-export-actions">
                <button class="admin-export-cta admin-export-cta-xlsx" type="button" (click)="downloadExport(selectedDataset, 'xlsx')" [disabled]="!!exporting">
                  <i class="bi bi-file-earmark-spreadsheet"></i>
                  <span>{{ exporting === selectedDataset + ':xlsx' ? '正在生成' : '导出EXCEL' }}</span>
                </button>
                <button class="admin-export-cta admin-export-cta-pdf" type="button" (click)="downloadExport(selectedDataset, 'pdf')" [disabled]="!!exporting">
                  <i class="bi bi-file-earmark-pdf"></i>
                  <span>{{ exporting === selectedDataset + ':pdf' ? '正在生成' : '导出PDF' }}</span>
                </button>
              </div>
            </section>
            <div class="admin-export-list">
              <div class="admin-export-list-head">
                <span>选择数据集</span>
                <b>{{ exportDatasets().length }}</b>
              </div>
              @for (item of exportDatasets(); track item.key) {
                <button class="admin-export-row" type="button" [class.active]="selectedDataset === item.key" (click)="selectDataset(item.key)">
                  <span class="admin-export-thumb" [style.background-image]="'url(' + exportVisual(item.key).image + ')'">
                    <i class="bi {{ exportVisual(item.key).icon }}"></i>
                  </span>
                  <span class="admin-export-row-copy">
                    <strong>{{ item.name }}</strong>
                    <small>{{ item.description }}</small>
                  </span>
                  <span class="admin-export-row-count">{{ item.records }} 条</span>
                </button>
              }
            </div>
          </section>
        }

        @if (!loading && section === 'reports') {
          <header class="tool-header admin-section-head"><div><h1>举报管理</h1><p>审核举报、删除违规内容或处罚用户。</p></div><form class="admin-filter-bar" (submit)="$event.preventDefault(); applyAdminSearch('reports', 'reporter', reportReporter.value)"><input #reportReporter class="form-control" [value]="filterValue('reporter')" placeholder="举报人昵称或账号"><button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button><select #reportTarget class="form-select" (change)="applyAdminFilter('reports', { targetType: reportTarget.value })"><option value="all" [selected]="filterValue('targetType','all') === 'all'">全部对象</option><option value="post" [selected]="filterValue('targetType') === 'post'">帖子</option><option value="post_comment" [selected]="filterValue('targetType') === 'post_comment'">帖子评论</option><option value="course_review" [selected]="filterValue('targetType') === 'course_review'">课程评价</option><option value="course_review_reply" [selected]="filterValue('targetType') === 'course_review_reply'">评价回复</option><option value="activity" [selected]="filterValue('targetType') === 'activity'">个人动态</option><option value="activity_comment" [selected]="filterValue('targetType') === 'activity_comment'">动态评论</option><option value="user" [selected]="filterValue('targetType') === 'user'">用户</option><option value="chat_user" [selected]="filterValue('targetType') === 'chat_user'">聊天用户</option></select><select #reportStatus class="form-select" (change)="applyAdminFilter('reports', { status: reportStatus.value })">@for (item of reportStatuses; track item.key) { <option [value]="item.key" [selected]="status === item.key">{{ item.label }}</option> }</select></form></header>
          <section class="table-surface admin-table-panel"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>时间</th><th>举报人</th><th>被举报人</th><th>对象</th><th>原因</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (report of data?.reports || []; track report.id) { <tr><td>{{ report.createdAt | dt }}</td><td>{{ report.reporter.nickname }}</td><td>{{ report.reportedUser?.nickname || '无' }}</td><td>{{ report.targetSummary }}</td><td><strong>{{ report.reason }}</strong><br><small>{{ report.description }}</small></td><td><span class="status-badge status-{{ report.status }}">{{ statusLabel(report.status) }}</span></td><td><div class="table-actions"><button class="btn btn-sm btn-outline-success" (click)="handleReport(report.id,'resolve')">标记处理</button><button class="btn btn-sm btn-outline-secondary" (click)="handleReport(report.id,'reject')">驳回</button><button class="btn btn-sm btn-outline-danger" (click)="handleReport(report.id,'delete')">删除内容</button>@if (report.reportedUser) { <button class="btn btn-sm btn-danger" (click)="punishReport(report)">处罚</button> }</div></td></tr> } @empty { <tr><td colspan="7" class="text-muted">暂无举报。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section>
        }

        @if (!loading && section === 'users') {
          <header class="tool-header admin-section-head"><div><h1>用户管理</h1><p>搜索用户，查看角色、等级和处罚状态。</p></div><form class="admin-filter-bar" (submit)="$event.preventDefault(); applyAdminSearch('users', 'q', userQuery.value)"><input #userQuery class="form-control" [value]="data?.q || ''" placeholder="用户名或昵称"><button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button><select #userRole class="form-select" (change)="applyAdminFilter('users', { role: userRole.value })"><option value="all" [selected]="filterValue('role','all') === 'all'">全部角色</option><option value="user" [selected]="filterValue('role') === 'user'">普通用户</option><option value="admin" [selected]="filterValue('role') === 'admin'">管理员</option></select><select #userStatus class="form-select" (change)="applyAdminFilter('users', { status: userStatus.value })"><option value="all" [selected]="filterValue('status','all') === 'all'">全部状态</option><option value="active" [selected]="filterValue('status') === 'active'">正常启用</option><option value="punished" [selected]="filterValue('status') === 'punished'">处罚中</option><option value="deactivation" [selected]="filterValue('status') === 'deactivation'">注销待审</option><option value="inactive" [selected]="filterValue('status') === 'inactive'">已停用</option></select></form></header>
          @if ((data?.deactivationRequests || []).length) { <section class="table-surface admin-table-panel mb-3"><div class="list-toolbar"><h2>注销审核</h2><span>{{ data.deactivationRequests.length }} 个待处理</span></div><div class="table-responsive"><table class="table align-middle"><thead><tr><th>用户</th><th>申请时间</th><th>原因</th><th>操作</th></tr></thead><tbody>@for (row of data.deactivationRequests; track row.id) { <tr><td><div class="table-user"><cb-avatar [user]="row" size="sm" /><span><strong>{{ row.nickname }}</strong><small>@{{ row.username }}</small></span></div></td><td>{{ row.deactivationRequestedAt | dt }}</td><td>{{ row.deactivationReason }}</td><td><div class="table-actions"><button class="btn btn-sm btn-outline-danger" (click)="deactivate(row.id,'approve')">通过注销</button><button class="btn btn-sm btn-outline-secondary" (click)="deactivate(row.id,'reject')">驳回</button></div></td></tr> }</tbody></table></div></section> }
          <section class="table-surface admin-table-panel"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>用户</th><th>角色</th><th>经验</th><th>注册时间</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (user of data?.users || []; track user.id) { <tr><td><div class="table-user"><cb-avatar [user]="user" size="sm" /><span><strong>{{ user.nickname }}</strong><small>@{{ user.username }}</small></span></div></td><td>{{ user.role }}</td><td>{{ user.experience }} · <cb-level [user]="user" /></td><td>{{ user.createdAt | dateOnly }}</td><td><span class="status-badge" [class.status-rejected]="!user.accountActive" [class.status-pending]="user.deactivationRequested || user.hasActivePunishment" [class.status-resolved]="user.accountActive && !user.deactivationRequested && !user.hasActivePunishment">{{ !user.accountActive ? '已停用' : user.deactivationRequested ? '注销待审' : user.hasActivePunishment ? '处罚中' : '正常' }}</span></td><td><div class="table-actions"><a class="btn btn-sm btn-outline-primary" [routerLink]="['/profiles', user.id]">主页</a><button class="btn btn-sm btn-danger" (click)="punishUser(user)">处罚</button></div></td></tr> } @empty { <tr><td colspan="6" class="text-muted">没有找到用户。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section>
        }

        @if (!loading && section === 'posts') { <header class="tool-header admin-section-head"><div><h1>帖子管理</h1><p>搜索帖子并删除违规内容。</p></div><form class="admin-filter-bar" (submit)="$event.preventDefault(); applyAdminSearch('posts', 'q', postQuery.value)"><input #postQuery class="form-control" [value]="data?.q || ''" placeholder="标题或正文"><button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button><select #postCategory class="form-select" (change)="applyAdminFilter('posts', { categoryId: postCategory.value })"><option value="" [selected]="!filterValue('categoryId')">全部分类</option>@for (category of auth.categories(); track category.id) { <option [value]="category.id" [selected]="numberFilterValue('categoryId') === category.id">{{ category.name }}</option> }</select><select #postStatus class="form-select" (change)="applyAdminFilter('posts', { status: postStatus.value })"><option value="all" [selected]="filterValue('status','all') === 'all'">全部状态</option><option value="active" [selected]="filterValue('status') === 'active'">正常</option><option value="deleted" [selected]="filterValue('status') === 'deleted'">已删除</option></select></form></header><section class="table-surface admin-table-panel"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>标题</th><th>作者</th><th>分类</th><th>时间</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (post of data?.posts || []; track post.id) { <tr><td><a [routerLink]="['/forum/posts', post.id]">{{ post.title }}</a></td><td>{{ post.author.nickname }}</td><td>{{ post.category.name }}</td><td>{{ post.createdAt | dt }}</td><td>{{ post.isDeleted ? '已删除' : '正常' }}</td><td>@if (!post.isDeleted) { <button class="btn btn-sm btn-outline-danger" (click)="deletePost(post.id)">删除</button> }</td></tr> } @empty { <tr><td colspan="6" class="text-muted">没有找到帖子。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section> }

        @if (!loading && section === 'courses') {
          <header class="tool-header admin-section-head"><div><h1>课程管理</h1><p>维护课程图片、名称、院系、老师和学期信息。</p></div><div class="admin-course-toolbar"><form class="admin-filter-bar" (submit)="$event.preventDefault(); applyAdminSearch('courses', 'q', courseQuery.value)"><input #courseQuery class="form-control" [value]="courseData?.q || ''" placeholder="课程名、老师或院系"><button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button><select #courseStatus class="form-select" (change)="applyAdminFilter('courses', { courseStatus: courseStatus.value })"><option value="all" [selected]="filterValue('courseStatus','all') === 'all'">全部状态</option><option value="active" [selected]="filterValue('courseStatus') === 'active'">正常显示</option><option value="deleted" [selected]="filterValue('courseStatus') === 'deleted'">已删除隐藏</option></select></form><button class="btn btn-primary" type="button" (click)="newCourse()"><i class="bi bi-plus-lg"></i> 新增课程</button></div></header>
          <section class="table-surface admin-table-panel"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>图片</th><th>课程</th><th>老师/院系</th><th>评分</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (course of courseData?.courses || []; track course.id) { <tr><td><img class="admin-course-thumb" [src]="course.imageUrl" [alt]="course.name + '图片'"></td><td><a [routerLink]="['/courses', course.id]">{{ course.name }}</a><br><small>{{ course.semester || '学期未填写' }}</small></td><td>{{ course.teacher }}<br><small>{{ course.department || '未填写院系' }}</small></td><td>{{ course.averageScore || '暂无' }} · {{ course.reviewCount }} 条评价</td><td><span class="status-badge" [class.status-rejected]="course.isDeleted" [class.status-resolved]="!course.isDeleted">{{ course.isDeleted ? '已删除' : '正常' }}</span></td><td><div class="table-actions"><button class="btn btn-sm btn-outline-primary" type="button" (click)="editCourse(course)">编辑</button>@if (!course.isDeleted) { <button class="btn btn-sm btn-outline-danger" type="button" (click)="deleteCourse(course)">删除</button> }</div></td></tr> } @empty { <tr><td colspan="6" class="text-muted">没有找到课程。</td></tr> }</tbody></table></div><cb-pagination [page]="courseData?.pagination?.page || currentPage()" [pageSize]="courseData?.pagination?.pageSize || pageSize" [total]="courseData?.pagination?.total || 0" (pageChange)="changePage($event)" /></section>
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

        @if (!loading && section === 'comments') { <header class="tool-header admin-section-head"><div><h1>评论管理</h1><p>搜索帖子评论，查看关联帖子并删除违规内容。</p></div><form class="admin-filter-bar" (submit)="$event.preventDefault(); applyAdminSearch('comments', 'q', commentQuery.value)"><input #commentQuery class="form-control" [value]="data?.q || ''" placeholder="评论内容"><button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button><select #commentStatus class="form-select" (change)="applyAdminFilter('comments', { status: commentStatus.value })"><option value="all" [selected]="filterValue('status','all') === 'all'">全部状态</option><option value="active" [selected]="filterValue('status') === 'active'">正常</option><option value="deleted" [selected]="filterValue('status') === 'deleted'">已删除</option></select></form></header><section class="table-surface admin-table-panel"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>评论</th><th>作者</th><th>关联帖子</th><th>时间</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (comment of data?.comments || []; track comment.id) { <tr><td>{{ comment.content }}</td><td>{{ comment.author.nickname }}</td><td><a [routerLink]="['/forum/posts', comment.postId]">{{ comment.postTitle }}</a></td><td>{{ comment.createdAt | dt }}</td><td>{{ comment.isDeleted ? '已删除' : '正常' }}</td><td>@if (!comment.isDeleted) { <button class="btn btn-sm btn-outline-danger" (click)="deleteComment(comment.id)">删除</button> }</td></tr> } @empty { <tr><td colspan="6" class="text-muted">没有找到评论。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section> }

        @if (!loading && section === 'punishments') { <header class="tool-header admin-section-head"><div><h1>处罚记录</h1><p>查看处罚类型、时间、原因和管理员。</p></div><form class="admin-filter-bar" (submit)="$event.preventDefault(); applyAdminSearch('punishments', 'q', punishmentQuery.value)"><input #punishmentQuery class="form-control" [value]="data?.q || ''" placeholder="用户、账号或原因"><button class="btn btn-dark" type="submit"><i class="bi bi-search"></i> 搜索</button><select #punishmentType class="form-select" (change)="applyAdminFilter('punishments', { type: punishmentType.value })"><option value="all" [selected]="filterValue('type','all') === 'all'">全部类型</option>@for (choice of punishmentChoices(); track choice.value) { <option [value]="choice.value" [selected]="filterValue('type') === choice.value">{{ choice.label }}</option> }</select><select #punishmentStatus class="form-select" (change)="applyAdminFilter('punishments', { status: punishmentStatus.value })"><option value="all" [selected]="filterValue('status','all') === 'all'">全部状态</option><option value="active" [selected]="filterValue('status') === 'active'">生效中</option><option value="ended" [selected]="filterValue('status') === 'ended'">已结束</option></select></form></header><section class="table-surface admin-table-panel"><div class="table-responsive"><table class="table align-middle"><thead><tr><th>用户</th><th>类型</th><th>原因</th><th>开始</th><th>结束</th><th>状态</th><th>操作</th></tr></thead><tbody>@for (row of data?.punishments || []; track row.id) { <tr><td>{{ row.user.nickname }}</td><td>{{ row.type }}</td><td>{{ row.reason }}</td><td>{{ row.startsAt | dt }}</td><td>{{ row.endsAt | dt }}</td><td>{{ row.isCurrent ? '生效中' : '已结束' }}</td><td>@if (row.isActive) { <button class="btn btn-sm btn-outline-success" (click)="release(row.id)">解除处罚</button> }</td></tr> } @empty { <tr><td colspan="7" class="text-muted">暂无处罚记录。</td></tr> }</tbody></table></div><cb-pagination [page]="data?.pagination?.page || currentPage()" [pageSize]="data?.pagination?.pageSize || pageSize" [total]="data?.pagination?.total || 0" (pageChange)="changePage($event)" /></section> }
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
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly auth = inject(AuthService);

  section = 'dashboard';
  status = 'pending';
  data: any;
  analyticsData: any;
  courseData: { courses: Course[]; q: string; pagination: PaginationMeta } | null = null;
  editingCourse: Course | null = null;
  courseModalOpen = false;
  courseImageFile: File | null = null;
  courseImagePreview: string | null = null;
  courseSaving = false;
  loading = true;
  selectedDataset = 'overview';
  exporting = '';
  activeDashboardChart = 0;
  displayKpiValues: Record<string, number> = {};
  chartOptions: AdminChartOptions = {
    contentTrend: null,
    reportStatus: null,
    categoryPosts: null,
    interactionMix: null,
    departments: null,
    topCourses: null,
  };
  private routeSub: Subscription | null = null;
  private kpiFrameIds: number[] = [];
  readonly pageSize = 20;

  readonly navItems = [
    { section: 'dashboard', label: '数据总览', icon: 'bi-speedometer2', link: '/admin' },
    { section: 'exports', label: '导出中心', icon: 'bi-box-arrow-down', link: '/admin/exports' },
    { section: 'reports', label: '举报管理', icon: 'bi-flag', link: '/admin/reports' },
    { section: 'users', label: '用户管理', icon: 'bi-people', link: '/admin/users' },
    { section: 'courses', label: '课程管理', icon: 'bi-journal-bookmark', link: '/admin/courses' },
    { section: 'posts', label: '帖子管理', icon: 'bi-chat-square-text', link: '/admin/posts' },
    { section: 'comments', label: '评论管理', icon: 'bi-chat-left', link: '/admin/comments' },
    { section: 'punishments', label: '处罚记录', icon: 'bi-person-slash', link: '/admin/punishments' },
  ];

  readonly fallbackExports = [
    { key: 'overview', name: '运营总览', description: '核心指标与数据总数', records: 0 },
    { key: 'users', name: '用户记录', description: '用户账号、昵称、角色、经验和账号状态', records: 0 },
    { key: 'courses', name: '课程记录', description: '课程名称、老师、院系、评分和展示状态', records: 0 },
    { key: 'posts', name: '帖子记录', description: '帖子标题、作者、分类、点赞和评论数据', records: 0 },
    { key: 'comments', name: '评论记录', description: '论坛评论内容、作者、关联帖子和删除状态', records: 0 },
    { key: 'reviews', name: '课程评价', description: '课程评分、评价内容、点赞和回复数量', records: 0 },
    { key: 'activities', name: '个人动态', description: '动态文字、图片数、互动数和可见性', records: 0 },
    { key: 'reports', name: '举报记录', description: '举报对象、原因、状态和处理信息', records: 0 },
    { key: 'punishments', name: '处罚记录', description: '处罚用户、管理员、类型、原因和生效状态', records: 0 },
    { key: 'messages', name: '聊天记录', description: '好友聊天的发送方、接收方、消息类型和阅读状态', records: 0 },
  ];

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
    this.kpiFrameIds.forEach((id) => cancelAnimationFrame(id));
    this.kpiFrameIds = [];
    this.clearCourseImagePreview();
  }

  load() {
    this.section = this.normalizedSection();
    this.status = this.route.snapshot.queryParamMap.get('status') || 'pending';
    const page = this.currentPage();
    const q = this.searchQuery();
    this.loading = true;
    this.data = null;
    if (this.section !== 'courses') this.courseData = null;
    if (!['dashboard', 'exports'].includes(this.section)) this.analyticsData = null;

    if (this.section === 'dashboard') {
      forkJoin({ dashboard: this.admin.dashboard(), analytics: this.admin.analytics() })
        .pipe(finalize(() => (this.loading = false)))
        .subscribe(({ dashboard, analytics }) => {
          this.data = dashboard;
          this.analyticsData = analytics;
          this.buildChartOptions();
          this.activeDashboardChart = Math.min(this.activeDashboardChart, this.dashboardCharts().length - 1);
          this.animateKpiValues();
          queueMicrotask(() => this.animateChartStage(1));
        });
      return;
    }
    if (this.section === 'exports') {
      this.admin.analytics().pipe(finalize(() => (this.loading = false))).subscribe((data) => {
        this.analyticsData = data;
        this.buildChartOptions();
        if (!this.selectedExport()) this.selectedDataset = this.exportDatasets()[0]?.key || 'overview';
      });
      return;
    }
    if (this.section === 'reports') this.admin.reports({ status: this.status, targetType: this.filterValue('targetType', 'all'), reporter: this.filterValue('reporter'), page, pageSize: this.pageSize }).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'users') this.admin.users({ q, role: this.filterValue('role', 'all'), status: this.filterValue('status', 'all'), page, pageSize: this.pageSize }).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'courses') this.loadCourses();
    if (this.section === 'posts') this.admin.posts({ q, categoryId: this.numberFilterValue('categoryId'), status: this.filterValue('status', 'all'), page, pageSize: this.pageSize }).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'comments') this.admin.comments({ q, status: this.filterValue('status', 'all'), page, pageSize: this.pageSize }).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
    if (this.section === 'punishments') this.admin.punishments({ q, type: this.filterValue('type', 'all'), status: this.filterValue('status', 'all'), page, pageSize: this.pageSize }).pipe(finalize(() => (this.loading = false))).subscribe((data) => (this.data = data));
  }

  loadCourses() {
    this.loading = true;
    const courseStatus = this.filterValue('courseStatus', 'all');
    this.coursesApi
      .adminList({ q: this.searchQuery(), courseStatus, page: this.currentPage(), pageSize: this.pageSize })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe((data) => (this.courseData = data));
  }

  kpiCards() {
    const kpis = this.analyticsData?.kpis || {};
    return [
      { key: 'users', label: '用户总数', value: kpis.totalUsers ?? 0, note: `近 30 日活跃 ${kpis.activeUsers ?? 0}`, icon: 'bi-people', tone: 'normal' },
      { key: 'posts', label: '正常帖子', value: kpis.posts ?? 0, note: `今日新增 ${kpis.todayPosts ?? 0}`, icon: 'bi-chat-square-text', tone: 'normal' },
      { key: 'reviews', label: '课程评价', value: kpis.reviews ?? 0, note: `${kpis.courses ?? 0} 门课程`, icon: 'bi-star', tone: 'normal' },
      { key: 'activities', label: '个人动态', value: kpis.activities ?? 0, note: `${kpis.messages ?? 0} 条聊天消息`, icon: 'bi-images', tone: 'normal' },
      { key: 'reports', label: '待处理举报', value: kpis.pendingReports ?? 0, note: `${kpis.activePunishments ?? 0} 个处罚生效中`, icon: 'bi-flag', tone: (kpis.pendingReports ?? 0) > 0 ? 'alert' : 'normal' },
    ];
  }

  dashboardCharts(): DashboardChartItem[] {
    return [
      {
        key: 'contentTrend',
        title: '14 日内容活跃趋势',
        description: '帖子、评论、课程评价、动态与聊天消息',
        metric: '内容流动',
        option: this.chartOptions.contentTrend,
        empty: !this.analyticsData?.contentTrend?.length,
      },
      {
        key: 'interactionMix',
        title: '互动能量构成',
        description: '点赞、好友关系等核心互动记录',
        metric: '关系热度',
        option: this.chartOptions.interactionMix,
        empty: !this.analyticsData?.interactionMix?.length,
      },
      {
        key: 'topCourses',
        title: '热门课程排行',
        description: '按评价数量与平均分排序',
        metric: '课程声量',
        option: this.chartOptions.topCourses,
        empty: !this.analyticsData?.topCourses?.length,
      },
      {
        key: 'departments',
        title: '课程院系统计',
        description: '课程数量、评价量与平均分',
        metric: '教学地图',
        option: this.chartOptions.departments,
        empty: !this.analyticsData?.courseDepartments?.length,
      },
      {
        key: 'reportStatus',
        title: '举报治理态势',
        description: '外圈看状态构成，内圈看闭环进度',
        metric: this.reportGovernanceMetric(),
        option: this.chartOptions.reportStatus,
        empty: !this.analyticsData?.reportStatus?.length,
      },
      {
        key: 'categoryPosts',
        title: '帖子分类热度',
        description: '按论坛分类统计正常帖子数量',
        metric: '话题分布',
        option: this.chartOptions.categoryPosts,
        empty: !this.analyticsData?.categoryPosts?.length,
      },
    ];
  }

  activeDashboardChartItem(): DashboardChartItem | null {
    return this.dashboardCharts()[this.activeDashboardChart] || this.dashboardCharts()[0] || null;
  }

  dashboardChartIndex(key: string) {
    const map: Record<string, number> = {
      users: 3,
      posts: 5,
      reviews: 2,
      activities: 0,
      reports: 4,
    };
    return map[key] ?? 0;
  }

  selectDashboardChart(index: number) {
    const charts = this.dashboardCharts();
    if (!charts.length) return;
    const next = Math.max(0, Math.min(index, charts.length - 1));
    if (next === this.activeDashboardChart) {
      this.pulseChartStage();
      return;
    }
    const direction = next > this.activeDashboardChart ? 1 : -1;
    this.activeDashboardChart = next;
    queueMicrotask(() => this.animateChartStage(direction));
  }

  nextDashboardChart() {
    const total = this.dashboardCharts().length;
    if (!total) return;
    this.activeDashboardChart = (this.activeDashboardChart + 1) % total;
    queueMicrotask(() => this.animateChartStage(1));
  }

  prevDashboardChart() {
    const total = this.dashboardCharts().length;
    if (!total) return;
    this.activeDashboardChart = (this.activeDashboardChart - 1 + total) % total;
    queueMicrotask(() => this.animateChartStage(-1));
  }

  displayKpiValue(card: { key: string; value: number }) {
    return this.displayKpiValues[card.key] ?? card.value;
  }

  animateBubble(event: MouseEvent, entering: boolean) {
    const bubble = event.currentTarget as HTMLElement | null;
    if (!bubble || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.killTweensOf(bubble);
    gsap.to(bubble, {
      scale: entering ? 1.075 : 1,
      rotate: entering ? 1.4 : 0,
      y: entering ? -8 : 0,
      duration: entering ? 0.42 : 0.58,
      ease: entering ? 'elastic.out(1, 0.55)' : 'power3.out',
    });
    const liquid = bubble.querySelector('.admin-bubble-liquid');
    if (liquid) {
      gsap.to(liquid, {
        xPercent: entering ? 16 : 0,
        yPercent: entering ? -12 : 0,
        rotate: entering ? 18 : 0,
        duration: 0.7,
        ease: 'power3.out',
      });
    }
  }

  private animateChartStage(direction: number) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const stage = this.host.nativeElement.querySelector('.admin-chart-stage');
    if (!stage) return;
    gsap.fromTo(
      stage,
      { x: direction * 42, opacity: 0.38, filter: 'blur(12px)', scale: 0.985 },
      { x: 0, opacity: 1, filter: 'blur(0px)', scale: 1, duration: 0.64, ease: 'power3.out' },
    );
  }

  private pulseChartStage() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const stage = this.host.nativeElement.querySelector('.admin-chart-stage');
    if (!stage) return;
    gsap.fromTo(stage, { scale: 0.992 }, { scale: 1, duration: 0.36, ease: 'power2.out' });
  }

  private animateKpiValues() {
    this.kpiFrameIds.forEach((id) => cancelAnimationFrame(id));
    this.kpiFrameIds = [];
    this.displayKpiValues = {};
    const cards = this.kpiCards();
    const start = performance.now();
    const duration = 880;
    const tick = (time: number) => {
      const progress = Math.min(1, (time - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      cards.forEach((card) => {
        this.displayKpiValues[card.key] = Math.round(Number(card.value || 0) * eased);
      });
      this.cdr.detectChanges();
      if (progress < 1) {
        this.kpiFrameIds = [requestAnimationFrame(tick)];
      }
    };
    this.kpiFrameIds = [requestAnimationFrame(tick)];
  }

  private buildChartOptions() {
    this.chartOptions = {
      contentTrend: this.contentTrendOption(),
      reportStatus: this.reportGovernanceOption(),
      categoryPosts: this.categoryPostsOption(),
      interactionMix: this.interactionMixOption(),
      departments: this.departmentOption(),
      topCourses: this.topCoursesOption(),
    };
  }

  private reportGovernanceMetric() {
    const summary = this.reportSummary();
    return summary.total ? `闭环率 ${summary.closedRate}%` : '闭环率 0%';
  }

  private reportSummary() {
    const rows = (this.analyticsData?.reportStatus || []).filter((row: any) => row.value > 0);
    const total = rows.reduce((sum: number, row: any) => sum + Number(row.value || 0), 0);
    const pendingRow = rows.find((row: any) => row.key === 'pending' || /待/.test(String(row.label || '')));
    const pending = Number(pendingRow?.value || 0);
    const handled = Math.max(total - pending, 0);
    const closedRate = total ? Math.round((handled / total) * 100) : 0;
    return { rows, total, pending, handled, closedRate };
  }

  private glassTooltip(trigger: 'axis' | 'item' = 'axis') {
    return {
      trigger,
      backgroundColor: 'rgba(255, 255, 255, 0.78)',
      borderColor: 'rgba(143, 161, 154, 0.26)',
      borderWidth: 1,
      textStyle: { color: '#263c3f', fontSize: 12, fontWeight: 600 },
      extraCssText: 'border-radius:14px;box-shadow:0 18px 48px rgba(40,63,67,.15);backdrop-filter:blur(18px);',
    };
  }

  private contentTrendOption(): EChartsCoreOption {
    const rows = this.analyticsData?.contentTrend || [];
    const dates = rows.map((row: any) => this.shortDate(row.date));
    return {
      color: ['#6f9e93', '#d4b169', '#a99bcf', '#bd7f84', '#6f92bb'],
      tooltip: this.glassTooltip('axis'),
      legend: { top: 0, right: 8, icon: 'roundRect', itemWidth: 12, itemHeight: 7, textStyle: { color: '#53666a', fontWeight: 650 } },
      grid: { left: 38, right: 24, top: 58, bottom: 34 },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: dates,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#d7e2df' } },
        axisLabel: { color: '#718487', fontWeight: 650 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#718487', fontWeight: 650 },
        splitLine: { lineStyle: { color: 'rgba(141, 160, 154, 0.18)' } },
      },
      dataZoom: [{ type: 'inside' }],
      series: [
        { name: '帖子', type: 'line', smooth: true, symbolSize: 7, lineStyle: { width: 3 }, areaStyle: { opacity: 0.16 }, data: rows.map((row: any) => row.posts) },
        { name: '评论', type: 'line', smooth: true, symbolSize: 7, lineStyle: { width: 3 }, areaStyle: { opacity: 0.1 }, data: rows.map((row: any) => row.comments) },
        { name: '课程评价', type: 'line', smooth: true, symbolSize: 7, lineStyle: { width: 3 }, areaStyle: { opacity: 0.1 }, data: rows.map((row: any) => row.reviews) },
        { name: '动态', type: 'line', smooth: true, symbolSize: 7, lineStyle: { width: 2.5 }, data: rows.map((row: any) => row.activities) },
        { name: '聊天', type: 'line', smooth: true, symbolSize: 7, lineStyle: { width: 2.5 }, data: rows.map((row: any) => row.messages) },
      ],
    };
  }

  private reportGovernanceOption(): EChartsCoreOption {
    const { rows, total, pending, handled } = this.reportSummary();
    const pendingVisualValue = pending > 0 ? pending : total > 0 ? Math.max(total * 0.045, 0.22) : 0;
    const outerPalette = ['#79a99f', '#c9878f', '#a99bcf', '#8fa4ad', '#c7a86d', '#8cae75'];
    const innerClosedColor = {
      type: 'linear',
      x: 0,
      y: 0,
      x2: 1,
      y2: 1,
      colorStops: [
        { offset: 0, color: '#456f85' },
        { offset: 1, color: '#7aa9ad' },
      ],
    };
    const innerPendingColor = {
      type: 'linear',
      x: 0,
      y: 0,
      x2: 1,
      y2: 1,
      colorStops: [
        { offset: 0, color: '#b9824f' },
        { offset: 1, color: '#e6c27a' },
      ],
    };
    return {
      tooltip: {
        ...this.glassTooltip('item'),
        formatter: (params: any) => {
          const value = params.data?.actualValue ?? params.value;
          return `<strong>${params.seriesName}</strong><br>${params.marker}${params.name}<span style="display:inline-block;margin-left:18px;font-weight:800;">${value}</span>`;
        },
      },
      legend: {
        bottom: 2,
        left: 'center',
        data: [...rows.map((row: any) => row.label), '已闭环', '待处理'],
        itemWidth: 11,
        itemHeight: 11,
        itemGap: 18,
        textStyle: { color: '#53666a', fontWeight: 650 },
      },
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: '34%',
          style: {
            text: String(total),
            fill: '#22393d',
            fontSize: 38,
            fontWeight: 900,
            align: 'center',
          },
        },
        {
          type: 'text',
          left: 'center',
          top: '51%',
          style: {
            text: '举报总量',
            fill: '#74888a',
            fontSize: 12,
            fontWeight: 700,
            align: 'center',
          },
        },
      ],
      series: [
        {
          name: '治理进度',
          type: 'pie',
          radius: ['32%', '43%'],
          center: ['50%', '46%'],
          padAngle: 2,
          startAngle: 90,
          avoidLabelOverlap: true,
          label: {
            show: true,
            position: 'outside',
            distanceToLabelLine: 6,
            color: '#2d4548',
            fontSize: 12,
            fontWeight: 780,
            width: 82,
            overflow: 'truncate',
            formatter: (params: any) => `${params.name} ${params.data?.actualValue ?? params.value}`,
          },
          labelLine: {
            show: true,
            length: 60,
            length2: 8,
            smooth: 0.12,
            lineStyle: { color: 'rgba(83, 102, 106, .36)' },
          },
          itemStyle: { borderRadius: 12, borderColor: 'rgba(255,255,255,.88)', borderWidth: 2 },
          emphasis: { scale: true, scaleSize: 6, focus: 'self' },
          data: [
            { name: '已闭环', value: handled, actualValue: handled, label: { color: '#2d4548', opacity: 1, fontWeight: 780 }, itemStyle: { color: innerClosedColor, opacity: 1 } },
            { name: '待处理', value: pendingVisualValue, actualValue: pending, label: { color: '#2d4548', opacity: 1, fontWeight: 780 }, itemStyle: { color: innerPendingColor, opacity: 1 } },
          ],
        },
        {
          name: '状态构成',
          type: 'pie',
          radius: ['54%', '74%'],
          center: ['50%', '46%'],
          padAngle: 3,
          startAngle: 90,
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 12, borderColor: 'rgba(255,255,255,.8)', borderWidth: 2 },
          label: {
            color: '#2d4548',
            fontSize: 12,
            fontWeight: 740,
            width: 92,
            overflow: 'truncate',
            formatter: (params: any) => `${params.name} ${params.value}`,
          },
          labelLine: { length: 12, length2: 8, lineStyle: { color: 'rgba(83, 102, 106, .36)' } },
          data: rows.map((row: any, index: number) => ({
            name: row.label,
            value: row.value,
            itemStyle: { color: outerPalette[index % outerPalette.length] },
          })),
        },
      ],
    };
  }

  private categoryPostsOption(): EChartsCoreOption {
    const rows = this.analyticsData?.categoryPosts || [];
    const palette = ['#6f9e93', '#d4b169', '#a99bcf', '#bd7f84', '#6f92bb', '#8eb17b', '#d68b67', '#7fa8c1'];
    const data = rows.map((row: any, index: number) => ({
      name: row.name,
      value: row.value,
      itemStyle: {
        color: palette[index % palette.length],
        borderRadius: [0, 14, 14, 0],
      },
    }));
    return {
      tooltip: this.glassTooltip('axis'),
      grid: { left: 96, right: 28, top: 22, bottom: 30, containLabel: true },
      xAxis: {
        type: 'value',
        axisLabel: { color: '#718487', fontWeight: 650 },
        splitLine: { lineStyle: { color: 'rgba(141, 160, 154, 0.18)' } },
      },
      yAxis: {
        type: 'category',
        data: rows.map((row: any) => row.name),
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: '#43595c', fontWeight: 780, width: 84, overflow: 'truncate' },
      },
      series: [{
        name: '帖子数',
        type: 'bar',
        data,
        barMaxWidth: 20,
        showBackground: true,
        backgroundStyle: { color: 'rgba(143, 161, 154, 0.1)', borderRadius: [0, 14, 14, 0] },
        label: { show: true, position: 'right', color: '#53666a', fontWeight: 780 },
        emphasis: { focus: 'series' },
      }],
    };
  }

  private interactionMixOption(): EChartsCoreOption {
    const rows = this.analyticsData?.interactionMix || [];
    return {
      color: ['#6f9e93', '#d4b169', '#bd7f84', '#a99bcf', '#6f92bb', '#9ba6aa'],
      tooltip: this.glassTooltip('item'),
      legend: { bottom: 0, icon: 'circle', textStyle: { color: '#53666a', fontWeight: 650 } },
      series: [{
        type: 'pie',
        roseType: 'radius',
        radius: ['18%', '72%'],
        center: ['50%', '42%'],
        itemStyle: { borderRadius: 10, borderColor: 'rgba(255,255,255,.78)', borderWidth: 2 },
        label: { color: '#2d4548', fontWeight: 720 },
        data: rows.map((row: any) => ({ name: row.name, value: row.value })),
      }],
    };
  }

  private departmentOption(): EChartsCoreOption {
    const rows = this.analyticsData?.courseDepartments || [];
    return {
      color: ['#8fb1a7', '#d4b169'],
      tooltip: this.glassTooltip('axis'),
      legend: { top: 0, right: 8, icon: 'roundRect', textStyle: { color: '#53666a', fontWeight: 650 } },
      grid: { left: 38, right: 38, top: 58, bottom: 56 },
      xAxis: {
        type: 'category',
        data: rows.map((row: any) => row.department),
        axisTick: { show: false },
        axisLabel: { interval: 0, rotate: 18, color: '#53666a', fontWeight: 650 },
      },
      yAxis: [
        { type: 'value', name: '数量', axisLabel: { color: '#718487', fontWeight: 650 }, splitLine: { lineStyle: { color: 'rgba(141, 160, 154, 0.18)' } } },
        { type: 'value', name: '评分', min: 0, max: 10, axisLabel: { color: '#718487', fontWeight: 650 }, splitLine: { show: false } },
      ],
      series: [
        { name: '评价数', type: 'bar', data: rows.map((row: any) => row.reviews), barMaxWidth: 24, itemStyle: { borderRadius: [12, 12, 0, 0] } },
        { name: '平均分', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 8, lineStyle: { width: 3 }, data: rows.map((row: any) => row.averageScore) },
      ],
    };
  }

  private topCoursesOption(): EChartsCoreOption {
    const rows = [...(this.analyticsData?.topCourses || [])].reverse();
    const palette = ['#6f9e93', '#d4b169', '#a99bcf', '#bd7f84', '#6f92bb', '#8eb17b', '#d68b67', '#7fa8c1'];
    const data = rows.map((row: any, index: number) => ({
      name: row.name,
      value: row.reviewCount,
      itemStyle: {
        color: palette[index % palette.length],
        borderRadius: [0, 14, 14, 0],
      },
    }));
    return {
      tooltip: this.glassTooltip('axis'),
      grid: { left: 116, right: 32, top: 24, bottom: 28, containLabel: true },
      xAxis: {
        type: 'value',
        axisLabel: { color: '#718487', fontWeight: 650 },
        splitLine: { lineStyle: { color: 'rgba(141, 160, 154, 0.18)' } },
      },
      yAxis: {
        type: 'category',
        data: rows.map((row: any) => row.name),
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: '#43595c', fontWeight: 780, width: 104, overflow: 'truncate' },
      },
      series: [{
        name: '评价数',
        type: 'bar',
        data,
        barMaxWidth: 18,
        showBackground: true,
        backgroundStyle: { color: 'rgba(141, 160, 154, 0.1)', borderRadius: [0, 14, 14, 0] },
        label: { show: true, position: 'right', color: '#23393d', fontWeight: 820 },
        emphasis: { focus: 'series' },
      }],
    };
  }

  private barOption(names: string[], values: number[], color: string): EChartsCoreOption {
    return {
      color: [color],
      tooltip: { trigger: 'axis' },
      grid: { left: 38, right: 18, top: 20, bottom: 52 },
      xAxis: { type: 'category', data: names, axisLabel: { interval: 0, rotate: 24 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#edf3f1' } } },
      series: [{ type: 'bar', data: values, barMaxWidth: 30, itemStyle: { borderRadius: [8, 8, 0, 0] } }],
    };
  }

  exportDatasets() {
    return this.analyticsData?.exports?.length ? this.analyticsData.exports : this.fallbackExports;
  }

  exportVisual(dataset: string) {
    const visuals: Record<string, { image: string; icon: string }> = {
      overview: { image: '/static/assets/photos/detail/campus-student-center.jpg', icon: 'bi-graph-up-arrow' },
      users: { image: '/static/assets/photos/profile/profile-student-book.jpg', icon: 'bi-people' },
      courses: { image: '/static/assets/photos/courses/textbooks/web-backend-programming.jpg', icon: 'bi-journal-bookmark' },
      posts: { image: '/static/assets/photos/forum/forum-bulletin-board.jpg', icon: 'bi-chat-square-text' },
      comments: { image: '/static/assets/photos/seed/bulletin-board.jpg', icon: 'bi-chat-left' },
      reviews: { image: '/static/assets/photos/courses/textbooks/database-system-data-model.jpg', icon: 'bi-star-half' },
      activities: { image: '/static/uploads/activities/15fd1a1f6214484a8ec02bc79fc04c20.png', icon: 'bi-lightning-charge' },
      reports: { image: '/static/assets/photos/campus/campus-tree-walk.jpg', icon: 'bi-flag' },
      punishments: { image: '/static/assets/photos/seed/night-campus.jpg', icon: 'bi-shield-lock' },
      messages: { image: '/static/assets/photos/chat/chat-campus-building.jpg', icon: 'bi-chat-dots' },
    };
    return visuals[dataset] || visuals['overview'];
  }

  selectedExport() {
    return this.exportDatasets().find((item: any) => item.key === this.selectedDataset) || null;
  }

  selectDataset(key: string) {
    this.selectedDataset = key;
  }

  downloadExport(dataset: string, format: ExportFormat) {
    if (!dataset || this.exporting) return;
    this.exporting = `${dataset}:${format}`;
    this.admin.exportDataset(dataset, format).pipe(finalize(() => (this.exporting = ''))).subscribe((response) => {
      const blob = response.body;
      if (!blob) return;
      const filename = this.downloadFilename(response.headers.get('content-disposition'), dataset, format);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      this.toast.success(`${format === 'xlsx' ? 'Excel' : 'PDF'} 导出已生成。`);
    });
  }

  statusLabel(status: string) {
    const item = this.reportStatuses.find((row) => row.key === status);
    return item?.label || status;
  }

  newCourse() {
    this.editingCourse = null;
    this.courseImageFile = null;
    this.clearCourseImagePreview();
    this.courseForm.reset({ name: '', teacher: '', department: '', semester: '', description: '', imageSource: '', isDeleted: false });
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
    this.courseForm.reset({ name: '', teacher: '', department: '', semester: '', description: '', imageSource: '', isDeleted: false });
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
    const result = await this.dialog.punishment({ title: `处罚 ${user.nickname}`, message: `@${user.username}`, choices: this.punishmentChoices() });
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

  currentPage() {
    const page = Number(this.route.snapshot.queryParamMap.get('page') || 1);
    return Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  }

  changePage(page: number) {
    this.router.navigate(['/admin', this.section], { queryParams: { ...this.activeQueryParams(), page } });
  }

  searchUsers(q: string) { this.searchSection('users', q); }
  searchCourses(q: string) { this.searchSection('courses', q); }
  searchPosts(q: string) { this.searchSection('posts', q); }
  searchComments(q: string) { this.searchSection('comments', q); }

  applyAdminSearch(section: string, key: string, value: string) {
    const cleaned = value.trim();
    this.router.navigate(['/admin', section], {
      queryParams: {
        ...this.activeQueryParams(),
        page: 1,
        [key]: cleaned || null,
      },
    });
  }

  applyAdminFilter(section: string, filters: Record<string, string | number | null | undefined>) {
    const queryParams: Record<string, string | number | null> = { ...this.activeQueryParams(), page: 1 };
    for (const [key, value] of Object.entries(filters)) {
      const cleaned = typeof value === 'string' ? value.trim() : value;
      const keepAll = section === 'reports' && key === 'status';
      queryParams[key] = cleaned && (cleaned !== 'all' || keepAll) ? cleaned : null;
    }
    this.router.navigate(['/admin', section], { queryParams });
  }

  applyAdminFilters(section: string, filters: Record<string, string | number | null | undefined>) {
    const queryParams: Record<string, string | number | null> = { page: 1 };
    for (const [key, value] of Object.entries(filters)) {
      const cleaned = typeof value === 'string' ? value.trim() : value;
      const keepAll = section === 'reports' && key === 'status';
      queryParams[key] = cleaned && (cleaned !== 'all' || keepAll) ? cleaned : null;
    }
    this.router.navigate(['/admin', section], { queryParams });
  }

  filterValue(key: string, fallback = '') {
    return this.route.snapshot.queryParamMap.get(key) || fallback;
  }

  numberFilterValue(key: string) {
    const raw = Number(this.filterValue(key));
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }

  punishmentChoices(): DialogChoice[] {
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

  private normalizedSection() {
    const raw = this.route.snapshot.paramMap.get('section') || 'dashboard';
    if (raw === 'export') return 'exports';
    return this.navItems.some((item) => item.section === raw) ? raw : 'dashboard';
  }

  private searchSection(section: string, q: string) {
    this.router.navigate(['/admin', section], { queryParams: { q: q.trim() || null, page: 1 } });
  }

  private searchQuery() {
    return this.route.snapshot.queryParamMap.get('q') || '';
  }

  private activeQueryParams() {
    const params: Record<string, string | number | null> = {};
    for (const key of ['q', 'status', 'role', 'categoryId', 'courseStatus', 'type', 'targetType', 'reporter']) {
      const value = this.filterValue(key);
      if (value && (value !== 'all' || (this.section === 'reports' && key === 'status'))) params[key] = value;
    }
    if (this.section === 'reports' && this.status) params['status'] = this.status;
    return params;
  }

  private clearCourseImagePreview() {
    if (this.courseImagePreview) URL.revokeObjectURL(this.courseImagePreview);
    this.courseImagePreview = null;
  }

  private shortDate(value: string) {
    return value ? value.slice(5) : '';
  }

  private downloadFilename(header: string | null, dataset: string, format: ExportFormat) {
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header || '');
    if (encoded?.[1]) return decodeURIComponent(encoded[1]);
    const plain = /filename="?([^"]+)"?/i.exec(header || '');
    if (plain?.[1]) return plain[1];
    const name = this.exportDatasets().find((item: any) => item.key === dataset)?.name || dataset;
    return `CampusBridge_${name}.${format}`;
  }
}
