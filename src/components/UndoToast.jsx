import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, Undo2, X } from 'lucide-react';

export default function UndoToast({ toast, isUndoing, onUndo, onDismiss }) {
  if (!toast) return null;

  if (toast.kind === 'reverted') {
    return (
      <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-950 px-4 py-2.5 text-xs font-semibold text-white shadow-lg sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0">
        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        <span>{toast.message}</span>
      </div>
    );
  }

  if (toast.kind === 'error') {
    return (
      <div className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-950 px-4 py-3 text-xs font-medium text-white shadow-lg sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
          <span>{toast.message}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1 text-rose-200 hover:bg-rose-900 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs text-white shadow-xl sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0"
    >
      <span className="truncate font-medium text-slate-100">{toast.message}</span>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          disabled={isUndoing}
          onClick={() => onUndo(toast.actionId)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-brand-400 disabled:opacity-60"
        >
          {isUndoing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Undo2 className="h-3.5 w-3.5" />
          )}
          Undo
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
