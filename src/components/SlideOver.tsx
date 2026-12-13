import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

interface SlideOverProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}

export function SlideOver({ title, subtitle, onClose, wide = false, children }: SlideOverProps) {
  const titleId = useId();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="flex-1 bg-black/65 backdrop-blur-[2px] transition-opacity"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${wide ? 'max-w-[560px]' : 'max-w-[490px]'} h-full bg-[#111619] border-l border-[#222B31] shadow-2xl flex flex-col text-[#EEF3F4]`}
      >
        <div className="shrink-0 px-6 py-4 border-b border-[#20292F] flex items-start justify-between gap-4 bg-[#0E1316]">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-[19px] font-bold tracking-[-0.02em] text-[#F2F6F7] truncate"
            >
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-0.5 text-[12.5px] text-[#8E9CA5] truncate">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#8E9CA5] hover:text-[#F2F6F7] hover:bg-[#1B2328] shrink-0 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
