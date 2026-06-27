import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Course, PaginationMeta } from '../models';
import { PaginationComponent } from './ui';

type ExportFormat = 'xlsx' | 'pdf';

@Component({
  selector: 'cb-admin-side-nav',
  standalone: true,
  imports: [RouterLink],
  template: `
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
  `,
})
export class AdminSideNavComponent {
  @Input({ required: true }) navItems!: Array<{ section: string; link: string | unknown[]; icon: string; label: string }>;
  @Input({ required: true }) section!: string;
}

@Component({
  selector: 'cb-admin-export-panel',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="admin-export-layout" aria-label="后台数据导出中心">
      <section class="admin-export-detail">
        <div class="admin-export-hero">
          <span class="admin-export-visual" [style.background-image]="'url(' + exportVisual(selectedDataset).image + ')'"></span>
          <div>
            <span class="admin-kicker">Data Export</span>
            <h2>{{ selectedExport?.name || '选择数据集' }}</h2>
            <p>{{ selectedExport?.description || '请选择左侧需要导出的后台数据。' }}</p>
          </div>
        </div>
        <div class="admin-export-count">
          <span>当前可导出记录</span>
          <strong>{{ selectedExport?.records || 0 }}</strong>
          <em>{{ selectedExport?.name || '数据集' }}</em>
        </div>
        <div class="admin-export-actions">
          <button class="admin-export-cta admin-export-cta-xlsx" type="button" (click)="requestDownload('xlsx')" [disabled]="!!exporting">
            <i class="bi bi-file-earmark-spreadsheet"></i>
            <span>{{ exporting === selectedDataset + ':xlsx' ? '正在生成' : '导出EXCEL' }}</span>
          </button>
          <button class="admin-export-cta admin-export-cta-pdf" type="button" (click)="requestDownload('pdf')" [disabled]="!!exporting">
            <i class="bi bi-file-earmark-pdf"></i>
            <span>{{ exporting === selectedDataset + ':pdf' ? '正在生成' : '导出PDF' }}</span>
          </button>
        </div>
      </section>

      <div class="admin-export-list">
        <div class="admin-export-list-head">
          <span>选择数据集</span>
          <b>{{ datasets.length }}</b>
        </div>
        @for (item of datasets; track item.key) {
          <button class="admin-export-row" type="button" [class.active]="selectedDataset === item.key" (click)="datasetChange.emit(item.key)">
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
  `,
})
export class AdminExportPanelComponent {
  @Input({ required: true }) selectedDataset!: string;
  @Input({ required: true }) datasets!: Array<{ key: string; name: string; description: string; records: number }>;
  @Input() selectedExport: { key: string; name: string; description: string; records: number } | null = null;
  @Input() exporting: string | null = null;
  @Output() datasetChange = new EventEmitter<string>();
  @Output() downloadRequest = new EventEmitter<{ dataset: string; format: ExportFormat }>();

  requestDownload(format: ExportFormat) {
    this.downloadRequest.emit({ dataset: this.selectedDataset, format });
  }

  exportVisual(dataset: string) {
    const visuals: Record<string, { image: string; icon: string }> = {
      overview: { image: '/static/assets/photos/detail/campus-student-center.jpg', icon: 'bi-graph-up-arrow' },
      users: { image: '/static/assets/photos/profile/profile-student-book.jpg', icon: 'bi-people-fill' },
      posts: { image: '/static/assets/photos/forum/forum-bulletin-board.jpg', icon: 'bi-chat-square-text-fill' },
      comments: { image: '/static/assets/photos/seed/bulletin-board.jpg', icon: 'bi-chat-left-dots-fill' },
      courses: { image: '/static/assets/photos/courses/courses-library-wide.jpg', icon: 'bi-journal-bookmark-fill' },
      reviews: { image: '/static/assets/photos/courses/textbooks/database-system-data-model.jpg', icon: 'bi-star-fill' },
      activities: { image: '/static/uploads/activities/15fd1a1f6214484a8ec02bc79fc04c20.png', icon: 'bi-lightning-charge-fill' },
      reports: { image: '/static/assets/photos/campus/campus-tree-walk.jpg', icon: 'bi-shield-exclamation' },
      punishments: { image: '/static/assets/photos/seed/night-campus.jpg', icon: 'bi-ban' },
      messages: { image: '/static/assets/photos/chat/chat-campus-building.jpg', icon: 'bi-chat-dots-fill' },
    };
    return visuals[dataset] || visuals['overview'];
  }
}

@Component({
  selector: 'cb-admin-courses-table',
  standalone: true,
  imports: [CommonModule, RouterLink, PaginationComponent],
  template: `
    <section class="table-surface admin-table-panel">
      <div class="table-responsive">
        <table class="table align-middle">
          <thead>
            <tr><th>图片</th><th>课程</th><th>老师/院系</th><th>评分</th><th>状态</th><th>操作</th></tr>
          </thead>
          <tbody>
            @for (course of courses; track course.id) {
              <tr>
                <td><img class="admin-course-thumb" [src]="course.imageUrl" [alt]="course.name + '图片'"></td>
                <td><a [routerLink]="['/courses', course.id]">{{ course.name }}</a><br><small>{{ course.semester || '学期未填写' }}</small></td>
                <td>{{ course.teacher }}<br><small>{{ course.department || '未填写院系' }}</small></td>
                <td>{{ course.averageScore || '暂无' }} · {{ course.reviewCount }} 条评价</td>
                <td><span class="status-badge" [class.status-rejected]="course.isDeleted" [class.status-resolved]="!course.isDeleted">{{ course.isDeleted ? '已删除' : '正常' }}</span></td>
                <td>
                  <div class="table-actions">
                    <button class="btn btn-sm btn-outline-primary" type="button" (click)="edit.emit(course)">编辑</button>
                    @if (!course.isDeleted) {
                      <button class="btn btn-sm btn-outline-danger" type="button" (click)="remove.emit(course)">删除</button>
                    }
                  </div>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="text-muted">没有找到课程。</td></tr>
            }
          </tbody>
        </table>
      </div>
      <cb-pagination
        [page]="pagination?.page || page"
        [pageSize]="pagination?.pageSize || pageSize"
        [total]="pagination?.total || 0"
        (pageChange)="pageChange.emit($event)"
      />
    </section>
  `,
})
export class AdminCoursesTableComponent {
  @Input({ required: true }) courses!: Course[];
  @Input() pagination: PaginationMeta | null = null;
  @Input({ required: true }) page!: number;
  @Input({ required: true }) pageSize!: number;
  @Output() pageChange = new EventEmitter<number>();
  @Output() edit = new EventEmitter<Course>();
  @Output() remove = new EventEmitter<Course>();
}

@Component({
  selector: 'cb-admin-course-dialog',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="admin-course-modal" role="presentation" (click)="closed.emit()">
      <form
        class="admin-course-dialog"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="editingCourse ? '编辑课程' : '新增课程'"
        [formGroup]="form"
        (ngSubmit)="save.emit()"
        enctype="multipart/form-data"
        novalidate
        (click)="$event.stopPropagation()"
      >
        <header class="admin-course-modal-head">
          <div>
            <h2>{{ editingCourse ? '编辑课程' : '新增课程' }}</h2>
            <p>{{ editingCourse ? '修改课程图片、老师、院系与展示状态。' : '添加新的课程评价条目。' }}</p>
          </div>
          <button class="icon-button" type="button" aria-label="关闭" (click)="closed.emit()" [disabled]="saving"><i class="bi bi-x-lg"></i></button>
        </header>

        <div class="admin-course-modal-body">
          <div class="admin-course-form-grid">
            <label>
              <span>课程名称</span>
              <input class="form-control" formControlName="name" maxlength="80" autocomplete="off">
              @if (form.controls['name'].touched && form.controls['name'].invalid) { <small class="text-danger">请输入 2-80 个字符。</small> }
            </label>
            <label>
              <span>任课老师</span>
              <input class="form-control" formControlName="teacher" maxlength="40" autocomplete="off">
              @if (form.controls['teacher'].touched && form.controls['teacher'].invalid) { <small class="text-danger">请输入 2-40 个字符。</small> }
            </label>
            <label><span>院系</span><input class="form-control" formControlName="department" maxlength="80" autocomplete="off"></label>
            <label><span>学期</span><input class="form-control" formControlName="semester" maxlength="40" autocomplete="off"></label>
            <label class="wide"><span>课程说明</span><textarea class="form-control" rows="3" formControlName="description" maxlength="1000"></textarea></label>
            <label><span>图片来源</span><input class="form-control" formControlName="imageSource" maxlength="500" autocomplete="off"></label>
            <label>
              <span>课程图片</span>
              <input class="form-control" type="file" accept="image/*" (change)="imageChange.emit($event)">
              <small>可上传 jpg、png、gif、webp，最大 5MB。</small>
            </label>
            <label><span>状态</span><select class="form-select" formControlName="isDeleted"><option [ngValue]="false">正常显示</option><option [ngValue]="true">已删除隐藏</option></select></label>
          </div>
          <div class="admin-course-preview-row">
            <img [src]="imagePreview || editingCourse?.imageUrl || '/static/assets/photos/courses/courses-library-wide.jpg'" alt="课程图片预览">
            <div><strong>{{ form.value['name'] || '课程名称' }}</strong><span>{{ form.value['teacher'] || '任课老师' }} · {{ form.value['department'] || '院系' }}</span></div>
          </div>
        </div>

        <footer class="admin-course-modal-actions">
          <button class="btn btn-outline-secondary" type="button" (click)="closed.emit()" [disabled]="saving">取消</button>
          <button class="btn btn-primary" type="submit" [disabled]="form.invalid || saving">
            <i class="bi bi-check2-circle"></i> {{ saving ? '保存中' : editingCourse ? '保存课程' : '新增课程' }}
          </button>
        </footer>
      </form>
    </div>
  `,
})
export class AdminCourseDialogComponent {
  @Input({ required: true }) form!: FormGroup;
  @Input() editingCourse: Course | null = null;
  @Input() imagePreview: string | null = '';
  @Input() saving = false;
  @Output() imageChange = new EventEmitter<Event>();
  @Output() closed = new EventEmitter<void>();
  @Output() save = new EventEmitter<void>();
}
