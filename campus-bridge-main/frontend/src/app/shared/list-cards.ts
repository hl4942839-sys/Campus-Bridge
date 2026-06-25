import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Course, Post } from '../models';
import { TimeAgoPipe, TruncateTextPipe } from './pipes';
import { AvatarComponent, StarsComponent } from './ui';

@Component({
  selector: 'cb-post-list-item',
  standalone: true,
  imports: [CommonModule, RouterLink, TimeAgoPipe, TruncateTextPipe],
  template: `
    <article class="post-row">
      <div class="post-row-main">
        <a class="post-title" [routerLink]="['/forum/posts', post.id]">{{ post.title }}</a>
        <p>{{ post.content | truncateText:120 }}</p>
        <div class="meta-line">
          <span class="tag"><i class="bi {{ post.category.icon }}"></i> {{ post.category.name }}</span>
          <a [routerLink]="['/profiles', post.author.id]">{{ post.author.nickname }}</a>
          <span>{{ post.createdAt | timeAgo }}</span>
        </div>
      </div>
      <div class="post-row-stats">
        <span><i class="bi bi-hand-thumbs-up"></i> {{ post.likeCount }}</span>
        <span><i class="bi bi-chat"></i> {{ post.commentCount }}</span>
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
      <div class="course-list-score">
        <strong>{{ course.averageScore || '暂无' }}</strong>
        <cb-stars [score]="course.averageScore" />
        <span>{{ course.reviewCount }} 条评价</span>
      </div>
      <aside class="course-hot-review">
        @if (course.hotReview) {
          <div class="hot-review-head">
            <a [routerLink]="['/profiles', course.hotReview.author.id]"><cb-avatar [user]="course.hotReview.author" size="sm" /></a>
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
}
