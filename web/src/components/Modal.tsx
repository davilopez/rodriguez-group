import React, { useEffect } from 'react';
import { X } from 'lucide-react';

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
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  const maxW =
    width === 'md' ? 'max-w-lg' : width === 'xl' ? 'max-w-4xl' : 'max-w-2xl';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
      <div
        className={`w-full ${maxW} max-h-[90vh] flex flex-col rounded-[24px] border border-[#E8E2D4] bg-[#FCFBF7] shadow-2xl`}
      >
        <div className="flex items-start justify-between border-b border-[#ECE6D9] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#18191A]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#5A5D62]">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-[#5A5D62] hover:bg-[#F6F5F0] hover:text-[#18191A]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
};
