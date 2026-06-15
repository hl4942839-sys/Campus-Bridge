import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'dt', standalone: true })
export class DateTimePipe implements PipeTransform {
  transform(value?: string | null): string {
    if (!value) return '';
    const date = parseApiDate(value);
    return Number.isNaN(date.getTime())
      ? ''
      : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}

@Pipe({ name: 'dateOnly', standalone: true })
export class DateOnlyPipe implements PipeTransform {
  transform(value?: string | null): string {
    if (!value) return '';
    const date = parseApiDate(value);
    return Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
}

@Pipe({ name: 'timeAgo', standalone: true })
export class TimeAgoPipe implements PipeTransform {
  transform(value?: string | null): string {
    if (!value) return '';
    const seconds = Math.max(0, Math.floor((Date.now() - parseApiDate(value).getTime()) / 1000));
    if (seconds < 60) return '刚刚';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小时前`;
    return `${Math.floor(seconds / 86400)} 天前`;
  }
}

@Pipe({ name: 'scoreText', standalone: true })
export class ScoreTextPipe implements PipeTransform {
  transform(score?: number | null): string {
    if (!score) return '暂无评分';
    return `${score} 分 / ${score / 2} 星`;
  }
}

@Pipe({ name: 'truncateText', standalone: true })
export class TruncateTextPipe implements PipeTransform {
  transform(value?: string | null, limit = 80): string {
    const text = (value ?? '').replace(/\[yd:([a-z0-9_-]+)\]/g, '').trim();
    return text.length > limit ? `${text.slice(0, limit)}...` : text;
  }
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function parseApiDate(value: string) {
  const hasTimezone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(value);
  return new Date(hasTimezone ? value : `${value}Z`);
}
