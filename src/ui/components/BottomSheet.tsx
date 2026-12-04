import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useGameStore } from '../../application/store/gameStore';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  ariaLabel?: string;
  children: ReactNode;
}

/**
 * Accessible mobile bottom sheet with Escape handling, backdrop dismiss,
 * explicit 44px Close button, body scroll lock, and focus restoration.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  ariaLabel,
  children,
}: BottomSheetProps) {
  const reducedMotion = useGameStore((s) => s.state.settings.reducedMotion);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rafId = requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#09080F]/78"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        className={`w-full max-w-[460px] max-h-[82dvh] flex flex-col rounded-t-2xl bg-[#191724] border-t border-x border-[#FFE8C8]/16 shadow-[0_-16px_48px_rgba(0,0,0,0.65)] safe-bottom ${
          reducedMotion ? '' : 'transition-transform duration-150'
        }`}
      >
        <div className="px-4 pt-3 pb-2.5 border-b border-[#FFE8C8]/10 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#F5EFE6] truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-[#B5ABA0] truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl flex items-center justify-center text-[#B5ABA0] hover:text-[#F5EFE6] hover:bg-[#262235] transition-colors shrink-0"
          >
            <X className="w-4.5 h-4.5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-3.5 flex flex-col gap-3">{children}</div>
      </div>
    </div>
  );
}
