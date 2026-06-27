import { Injectable, inject } from '@angular/core';
import { ApiService } from '../core/api.service';
import { Course, CourseReply, CourseReview, CourseReviewDimensions, PaginationMeta } from '../models';

interface CourseListPayload {
  courses: Course[];
  q: string;
  sort: string;
  semester: string;
  semesters: string[];
  pagination: PaginationMeta;
}

interface AdminCourseListPayload {
  courses: Course[];
  q: string;
  courseStatus?: string;
  pagination: PaginationMeta;
}

interface CourseDetailPayload {
  course: Course;
  existingReview: CourseReview | null;
  distribution: Record<number, number>;
  reviews: CourseReview[];
}

@Injectable({ providedIn: 'root' })
export class CourseService {
  private readonly api = inject(ApiService);

  list(params: { q?: string; sort?: string; semester?: string; page?: number; pageSize?: number } = {}) {
    return this.api.get<CourseListPayload>('/courses', params);
  }

  adminList(params: { q?: string; includeDeleted?: boolean; courseStatus?: string; page?: number; pageSize?: number } = {}) {
    return this.api.get<AdminCourseListPayload>('/courses/admin', params);
  }

  detail(id: number) {
    return this.api.get<CourseDetailPayload>(`/courses/${id}`);
  }

  createCourse(form: FormData) {
    return this.api.post<Course>('/courses', form);
  }

  updateCourse(id: number, form: FormData) {
    return this.api.patch<Course>(`/courses/${id}`, form);
  }

  deleteCourse(id: number) {
    return this.api.delete<null>(`/courses/${id}`);
  }

  review(courseId: number, payload: { score: number; content: string; dimensions: CourseReviewDimensions; isAnonymous: boolean }) {
    return this.api.post<CourseReview>(`/courses/${courseId}/reviews`, payload);
  }

  reply(reviewId: number, payload: { content: string; parentId?: number | null; replyToId?: number | null }) {
    return this.api.post<CourseReply>(`/courses/reviews/${reviewId}/replies`, payload);
  }

  likeReview(reviewId: number) {
    return this.api.post<{ likeCount: number; liked: boolean }>(`/courses/reviews/${reviewId}/like`);
  }

  deleteReview(reviewId: number) {
    return this.api.delete<null>(`/courses/reviews/${reviewId}`);
  }

  likeReply(replyId: number) {
    return this.api.post<{ likeCount: number; liked: boolean }>(`/courses/replies/${replyId}/like`);
  }

  deleteReply(replyId: number) {
    return this.api.delete<null>(`/courses/replies/${replyId}`);
  }

  report(targetType: 'review' | 'reply', targetId: number, payload: { reason: string; description: string }) {
    return this.api.post<null>(`/courses/reports/${targetType}/${targetId}`, payload);
  }
}
