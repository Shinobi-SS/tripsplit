import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Portal-backed accessible modal dialog shell.
 * Renders directly into `document.body` at `z-[1200]` so modals escape all
 * parent stacking contexts and never clip behind sticky headers or maps.
 *
 * @param {object} props - Dialog configuration and content slots.
 * @returns {import('react').ReactPortal|null} Portal element or null in non-DOM envs.
 */
export default function ModalDialog({
  title,
  subtitle = null,
  icon = null,
  maxWidthClass = 'max-w-lg',
  onClose,
  children,
}) {
  const titleId = useId();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative my-auto flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl bg-white shadow-xl ${maxWidthClass}`}
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon}
            <div className="min-w-0">
              <h3 id={titleId} className="truncate text-base font-bold text-slate-900 sm:text-lg">
                {title}
              </h3>
              {subtitle && (
                <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {children}
      </div>
    </div>,
    document.body
  );
}
