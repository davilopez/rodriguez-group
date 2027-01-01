import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  width?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  width = 'lg',
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const subtitleId = useId();
  const { t } = useI18n();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) return null;

  const maxW = width === 'md' ? 'max-w-lg' : width === 'xl' ? 'max-w-4xl' : 'max-w-2xl';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={subtitle ? subtitleId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`rg-dialog fixed inset-0 m-auto w-[calc(100%-2rem)] ${maxW} overflow-hidden rounded-[16px] border border-[#DCEEE5] bg-white text-[#1C2E26] shadow-xl backdrop:bg-[#14281E]/40`}
    >
      <div className="rg-dialog-content flex min-h-0 flex-col">
        <div className="flex items-start justify-between gap-2 border-b border-[#E6F3EC] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="break-words text-lg font-semibold">{title}</h2>
            {subtitle && <p id={subtitleId} className="mt-1 text-sm text-[#526761]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-[#526761] hover:bg-[#EAF7F1]"
            aria-label={t('action.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">{children}</div>
      </div>
    </dialog>
  );
};
