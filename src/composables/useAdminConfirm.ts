import { useDialog } from 'naive-ui';

export interface AdminConfirmOptions {
  title: string;
  content: string;
  positiveText?: string;
  negativeText?: string;
  type?: 'warning' | 'error' | 'info' | 'success';
}

export function useAdminConfirm() {
  const dialog = useDialog();

  function confirmAction(options: AdminConfirmOptions): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (accepted: boolean) => {
        if (settled) return;
        settled = true;
        resolve(accepted);
      };

      const kind = options.type || 'warning';
      dialog[kind]({
        title: options.title,
        content: options.content,
        positiveText: options.positiveText || '确认',
        negativeText: options.negativeText || '取消',
        maskClosable: false,
        autoFocus: false,
        onPositiveClick: () => done(true),
        onNegativeClick: () => done(false),
        onClose: () => done(false),
        onEsc: () => done(false)
      });
    });
  }

  return { confirmAction };
}
