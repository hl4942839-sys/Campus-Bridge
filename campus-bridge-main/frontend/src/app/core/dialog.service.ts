import { Injectable, signal } from '@angular/core';

export interface DialogChoice {
  value: string;
  label: string;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'primary' | 'danger';
}

export interface PromptOptions extends ConfirmOptions {
  label?: string;
  initialValue?: string;
  placeholder?: string;
  maxLength?: number;
  textarea?: boolean;
}

export interface PunishmentOptions extends ConfirmOptions {
  reason?: string;
  choices: DialogChoice[];
  selectedValue?: string;
}

export interface PunishmentResult {
  punishmentType: string;
  reason: string;
}

export type DialogResult = boolean | string | PunishmentResult | null;

export interface DialogState {
  id: number;
  kind: 'confirm' | 'prompt' | 'punishment';
  title: string;
  message: string;
  label: string;
  value: string;
  placeholder: string;
  maxLength: number | null;
  textarea: boolean;
  confirmText: string;
  cancelText: string;
  tone: 'primary' | 'danger';
  choices: DialogChoice[];
  selectedValue: string;
  error: string;
}

@Injectable({ providedIn: 'root' })
export class DialogService {
  readonly state = signal<DialogState | null>(null);
  private resolver: ((value: DialogResult) => void) | null = null;
  private nextId = 1;

  confirm(options: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => {
      this.open(
        {
          kind: 'confirm',
          title: options.title,
          message: options.message || '',
          label: '',
          value: '',
          placeholder: '',
          maxLength: null,
          textarea: false,
          confirmText: options.confirmText || '确定',
          cancelText: options.cancelText || '取消',
          tone: options.tone || 'primary',
          choices: [],
          selectedValue: '',
          error: '',
        },
        (value) => resolve(value === true),
      );
    });
  }

  prompt(options: PromptOptions): Promise<string | null> {
    return new Promise((resolve) => {
      this.open(
        {
          kind: 'prompt',
          title: options.title,
          message: options.message || '',
          label: options.label || '',
          value: options.initialValue || '',
          placeholder: options.placeholder || '',
          maxLength: options.maxLength ?? null,
          textarea: options.textarea ?? true,
          confirmText: options.confirmText || '确定',
          cancelText: options.cancelText || '取消',
          tone: options.tone || 'primary',
          choices: [],
          selectedValue: '',
          error: '',
        },
        (value) => resolve(typeof value === 'string' ? value : null),
      );
    });
  }

  punishment(options: PunishmentOptions): Promise<PunishmentResult | null> {
    return new Promise((resolve) => {
      const firstChoice = options.choices[0]?.value || 'warning';
      this.open(
        {
          kind: 'punishment',
          title: options.title,
          message: options.message || '',
          label: '处罚原因',
          value: options.reason || '',
          placeholder: '请填写 2-300 字处罚原因',
          maxLength: 300,
          textarea: true,
          confirmText: options.confirmText || '确认处罚',
          cancelText: options.cancelText || '取消',
          tone: options.tone || 'danger',
          choices: options.choices,
          selectedValue: options.selectedValue || firstChoice,
          error: '',
        },
        (value) => resolve(isPunishmentResult(value) ? value : null),
      );
    });
  }

  updateValue(value: string) {
    this.state.update((state) => (state ? { ...state, value, error: '' } : state));
  }

  updateSelection(value: string) {
    this.state.update((state) => (state ? { ...state, selectedValue: value, error: '' } : state));
  }

  accept() {
    const state = this.state();
    if (!state || !this.resolver) return;

    if (state.kind === 'confirm') {
      this.resolve(true);
      return;
    }

    if (state.kind === 'prompt') {
      const value = state.maxLength ? state.value.slice(0, state.maxLength) : state.value;
      this.resolve(value.trim());
      return;
    }

    const reason = state.value.trim();
    if (!state.selectedValue) {
      this.setError('请选择处罚类型。');
      return;
    }
    if (reason.length < 2 || reason.length > 300) {
      this.setError('处罚原因需为 2-300 字。');
      return;
    }
    this.resolve({ punishmentType: state.selectedValue, reason });
  }

  cancel() {
    const state = this.state();
    if (!state) return;
    this.resolve(state.kind === 'confirm' ? false : null);
  }

  private open(state: Omit<DialogState, 'id'>, resolver: (value: DialogResult) => void) {
    if (this.resolver) this.resolver(null);
    this.resolver = resolver;
    this.state.set({ ...state, id: this.nextId++ });
  }

  private setError(error: string) {
    this.state.update((state) => (state ? { ...state, error } : state));
  }

  private resolve(value: DialogResult) {
    const resolver = this.resolver;
    this.resolver = null;
    this.state.set(null);
    if (resolver) resolver(value);
  }
}

function isPunishmentResult(value: DialogResult): value is PunishmentResult {
  return !!value && typeof value === 'object' && 'punishmentType' in value && 'reason' in value;
}
