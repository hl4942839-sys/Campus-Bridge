import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { ApiResponse } from '../models';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  readonly baseUrl = environment.apiBaseUrl;

  get<T>(path: string, params?: Record<string, string | number | boolean | null | undefined>) {
    return this.http
      .get<ApiResponse<T>>(`${this.baseUrl}${path}`, { params: this.toParams(params), withCredentials: true })
      .pipe(map((response) => response.data));
  }

  post<T>(path: string, body?: unknown) {
    return this.http
      .post<ApiResponse<T>>(`${this.baseUrl}${path}`, body ?? {}, { withCredentials: true })
      .pipe(map((response) => response));
  }

  patch<T>(path: string, body?: unknown) {
    return this.http
      .patch<ApiResponse<T>>(`${this.baseUrl}${path}`, body ?? {}, { withCredentials: true })
      .pipe(map((response) => response));
  }

  delete<T>(path: string) {
    return this.http
      .delete<ApiResponse<T>>(`${this.baseUrl}${path}`, { withCredentials: true })
      .pipe(map((response) => response));
  }

  download(path: string) {
    return this.http.get(`${this.baseUrl}${path}`, {
      responseType: 'blob',
      observe: 'response',
      withCredentials: true,
    });
  }

  private toParams(params?: Record<string, string | number | boolean | null | undefined>) {
    let httpParams = new HttpParams();
    Object.entries(params ?? {}).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return httpParams;
  }
}
