import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

const EMOJIS: Record<string, { label: string; file: string }> = {
  smile: { label: '微笑', file: 'smile.svg' },
  laugh: { label: '大笑', file: 'laugh.svg' },
  cry: { label: '流泪', file: 'cry.svg' },
  thinking: { label: '思考', file: 'thinking.svg' },
  thumb: { label: '点赞', file: 'thumb.svg' },
  awkward: { label: '尴尬', file: 'awkward.svg' },
  angry: { label: '生气', file: 'angry.svg' },
  sleepy: { label: '困了', file: 'sleepy.svg' },
};

@Pipe({ name: 'richText', standalone: true })
export class RichTextPipe implements PipeTransform {
  constructor(private readonly sanitizer: DomSanitizer) {}

  transform(value?: string | null): SafeHtml {
    const escaped = escapeHtml(value ?? '');
    const html = escaped
      .replace(/\[yd:([a-z0-9_-]+)\]/g, (_match, key) => {
        const emoji = EMOJIS[key as string];
        if (!emoji) return _match;
        return `<img class="yellowbean-emoji" src="/static/assets/emojis/yellowbean/${emoji.file}" alt="${emoji.label}" title="${emoji.label}" loading="lazy">`;
      })
      .replace(/\n/g, '<br>');
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
