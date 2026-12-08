import React, { useState } from 'react';
import { Crown, Lock, ShieldCheck } from 'lucide-react';
import ModalDialog from './ModalDialog.jsx';

export default function PinPromptModal({ member, onVerified, onClose }) {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');

  if (!member) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    const cleaned = pinInput.trim();
    if (!/^\d{4}$/.test(cleaned)) {
      setError('Enter the 4-digit numeric PIN.');
      return;
    }
    if (cleaned !== String(member.pin)) {
      setError('Incorrect 4-digit PIN. Please try again.');
      return;
    }
    onVerified(member.id);
  };

  return (
    <ModalDialog
      title="Profile PIN Required"
      subtitle="Verify before switching into this profile"
      icon={
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
          <Lock className="h-4 w-4" />
        </div>
      }
      maxWidthClass="max-w-sm"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 sm:px-6">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">{member.name}</span>
              {member.role === 'admin' && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  <Crown className="h-2.5 w-2.5" /> Admin
                </span>
              )}
            </div>
            <ShieldCheck className="h-4 w-4 text-brand-600" />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              4-Digit PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-center font-mono text-lg font-bold tracking-[0.5em] text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Unlock Profile
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
