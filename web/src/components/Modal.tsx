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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14281E]/35 p-4 backdrop-blur-[2px]">
      <div
        className={`w-full ${maxW} max-h-[90vh] flex flex-col rounded-[24px] border border-[#DCEEE5] bg-white shadow-[0_20px_50px_rgba(20,40,30,0.18)]`}
      >
        <div className="flex items-start justify-between border-b border-[#E6F3EC] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#1C2E26]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#667D73]">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#667D73] hover:bg-[#EAF7F1] hover:text-[#1C2E26]"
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
