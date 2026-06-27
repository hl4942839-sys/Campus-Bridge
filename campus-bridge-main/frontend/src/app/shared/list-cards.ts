import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Course, Post } from '../models';
import { TimeAgoPipe, TruncateTextPipe } from './pipes';
import { AvatarComponent, StarsComponent } from './ui';

@Component({
  selector: 'cb-post-list-item',
  standalone: true,
  imports: [CommonModule, RouterLink, TimeAgoPipe, TruncateTextPipe, AvatarComponent],
  template: `
    <article class="post-row">
      <a class="post-row-avatar" [routerLink]="['/profiles', post.author.id]" [attr.aria-label]="'查看' + post.author.nickname + '的主页'">
        <cb-avatar [user]="post.author" size="sm" />
      </a>
      <div class="post-row-main">
        <div class="post-row-titleline">
          <a class="post-title" [routerLink]="['/forum/posts', post.id]">{{ post.title }}</a>
          @if (post.isPinned) { <span class="post-state-token strong">置顶</span> }
          @if (post.isFeatured) { <span class="post-state-token warm">精华</span> }
          @if (post.isHighLike || post.highLikeRank) { <span class="post-state-token warm high-like-token">高赞</span> }
          @if (post.status === 'solved') { <span class="post-state-token solved">已解决</span> }
          @else { <span class="post-state-token">讨论中</span> }
        </div>
        <p>{{ post.content | truncateText:120 }}</p>
        <div class="meta-line">
          <span class="tag"><i class="bi {{ post.category.icon }}"></i> {{ post.category.name }}</span>
          @for (tag of post.tags || []; track tag) { <span class="tag subtle-tag">#{{ tag }}</span> }
          <a [routerLink]="['/profiles', post.author.id]">{{ post.author.nickname }}</a>
          <span>{{ post.createdAt | timeAgo }}</span>
        </div>
      </div>
      <div class="post-row-stats">
        <span class="post-row-stat post-row-like" title="点赞数"><i class="bi bi-hand-thumbs-up-fill" aria-hidden="true"></i> {{ post.likeCount }}</span>
        <span class="post-row-stat post-row-comment" title="评论数"><i class="bi bi-chat-dots-fill" aria-hidden="true"></i> {{ post.commentCount }}</span>
      </div>
    </article>
  `,
})
export class PostListItemComponent {
  @Input({ required: true }) post!: Post;
}

@Component({
  selector: 'cb-course-list-card',
  standalone: true,
  imports: [CommonModule, RouterLink, TimeAgoPipe, TruncateTextPipe, AvatarComponent, StarsComponent],
  template: `
    <article class="course-list-card">
      <a class="course-list-cover" [routerLink]="['/courses', course.id]" [attr.aria-label]="'查看' + course.name">
        <img [src]="course.imageUrl" [alt]="course.name + '课程图片'" loading="lazy">
      </a>
      <div class="course-list-main">
        <h2><a [routerLink]="['/courses', course.id]">{{ course.name }}</a></h2>
        <p>{{ course.teacher }} · {{ course.department || '未填写院系' }} · {{ course.semester || '学期未填写' }}</p>
        @if (course.description) { <span>{{ course.description | truncateText:70 }}</span> }
      </div>
      <div class="course-list-dimensions" aria-label="课程评价维度">
        @for (item of dimensionBars; track item.label) {
          <div class="course-dimension-row">
            <span>{{ item.label }}</span>
            <i><b [style.width.%]="dimensionValue(item.key)"></b></i>
          </div>
        }
      </div>
      <div class="course-list-score">
        <strong>{{ course.averageScore || '暂无' }}</strong>
        <cb-stars [score]="course.averageScore" />
        <span>{{ course.reviewCount }} 条评价</span>
      </div>
      <aside class="course-hot-review">
        @if (course.hotReview) {
          <div class="hot-review-head">
            @if (course.hotReview.isAnonymous) {
              <span><cb-avatar [user]="course.hotReview.author" size="sm" /></span>
            } @else {
              <a [routerLink]="['/profiles', course.hotReview.author.id]"><cb-avatar [user]="course.hotReview.author" size="sm" /></a>
            }
            <div><strong>{{ course.hotReview.author.nickname }}</strong><span>{{ course.hotReview.createdAt | timeAgo }}</span></div>
            <em><i class="bi bi-hand-thumbs-up-fill"></i> {{ course.hotReview.likeCount }}</em>
          </div>
          <p>{{ course.hotReview.content | truncateText:96 }}</p>
        } @else {
          <div class="hot-review-empty"><i class="bi bi-chat-square-text"></i><span>还没有热评</span></div>
        }
      </aside>
    </article>
  `,
})
export class CourseListCardComponent {
  @Input({ required: true }) course!: Course;
  readonly dimensionBars = [
    { label: '课堂互动', key: 'interaction' as const },
    { label: '作业压力', key: 'homework' as const },
    { label: '推荐指数', key: 'recommendation' as const },
    { label: '内容清晰', key: 'clarity' as const },
    { label: '实践含量', key: 'practice' as const },
    { label: '给分透明', key: 'grading' as const },
  ];

  dimensionValue(key: keyof Course['dimensionAverages']) {
    const value = Number(this.course.dimensionAverages?.[key]) || 0;
    return Math.max(0, Math.min(100, Math.round(value * 20)));
  }
}
