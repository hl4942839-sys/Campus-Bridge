import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: number;
  category: 'success' | 'danger' | 'warning' | 'info';
  text: string;
}

const TOAST_DISMISS_MS = 2000;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  readonly messages = signal<ToastMessage[]>([]);

  show(text: string, category: ToastMessage['category'] = 'info') {
    const id = this.nextId++;
    this.messages.update((messages) => [...messages, { id, category, text }]);
    window.setTimeout(() => this.dismiss(id), TOAST_DISMISS_MS);
  }

  success(text: string) {
    this.show(text, 'success');
  }

  error(text: string) {
    this.show(text, 'danger');
  }

  warning(text: string) {
    this.show(text, 'warning');
  }

  dismiss(id: number) {
    this.messages.update((messages) => messages.filter((message) => message.id !== id));
  }
}
