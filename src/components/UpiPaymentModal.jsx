import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  Save,
  X,
} from 'lucide-react';
import { formatMinorCurrency, fromMinorUnits } from '../utils/settlement.js';
import { updateMemberDetails } from '../services/tripService.js';

export default function UpiPaymentModal({
  trip,
  transaction,
  fromMember,
  toMember,
  isSettled,
  canConfirmSettlement = true,
  confirmedByName = null,
  onToggleSettled,
  onClose,
}) {
  const [upiInput, setUpiInput] = useState(toMember?.upiId || '');
  const [savingUpi, setSavingUpi] = useState(false);
  const [upiSaved, setUpiSaved] = useState(false);
  const [upiError, setUpiError] = useState('');
  const [qrResult, setQrResult] = useState({ uri: '', dataUrl: '' });
  const [copiedUri, setCopiedUri] = useState(false);

  const amountMajor = useMemo(
    () => fromMinorUnits(transaction.amountMinor, 'INR').toFixed(2),
    [transaction.amountMinor]
  );

  const trimmedUpi = upiInput.trim();
  const isValidUpi = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(trimmedUpi);

  const upiUri = useMemo(() => {
    if (!isValidUpi) return '';
    const params = new URLSearchParams({
      pa: trimmedUpi,
      pn: toMember?.name || 'Recipient',
      am: amountMajor,
      cu: 'INR',
      tn: `TripSplit: ${trip.name}`.slice(0, 60),
    });
    return `upi://pay?${params.toString()}`;
  }, [isValidUpi, trimmedUpi, toMember?.name, amountMajor, trip.name]);

  useEffect(() => {
    let cancelled = false;
    if (!upiUri) {
      return undefined;
    }

    QRCode.toDataURL(upiUri, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrResult({ uri: upiUri, dataUrl: url });
      })
      .catch(() => {
        if (!cancelled) setQrResult({ uri: upiUri, dataUrl: '' });
      });

    return () => {
      cancelled = true;
    };
  }, [upiUri]);

  const qrDataUrl = upiUri && qrResult.uri === upiUri ? qrResult.dataUrl : '';

  const handleSaveUpi = async (e) => {
    e.preventDefault();
    setUpiError('');
    if (trimmedUpi && !isValidUpi) {
      setUpiError('Enter a valid UPI ID (e.g. name@okaxis or 9876543210@ybl).');
      return;
    }
    if (!toMember?.id) return;

    setSavingUpi(true);
    try {
      await updateMemberDetails(trip.id, toMember.id, { upiId: trimmedUpi });
      setUpiSaved(true);
      setTimeout(() => setUpiSaved(false), 2000);
    } catch (err) {
      setUpiError(err?.message || 'Could not save UPI ID.');
    } finally {
      setSavingUpi(false);
    }
  };

  const handleCopyUpiId = async () => {
    if (!trimmedUpi) return;
    try {
      await navigator.clipboard.writeText(trimmedUpi);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <QrCode className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Pay via UPI</h3>
              <p className="text-[11px] text-slate-500">
                Scan QR in GPay, PhonePe, Paytm, or BHIM
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Amount Summary */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-center">
          <div className="text-xs font-medium text-slate-600">
            <strong className="text-rose-700">{fromMember?.name || 'Member'}</strong> pays{' '}
            <strong className="text-emerald-700">{toMember?.name || 'Member'}</strong>
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900">
            {formatMinorCurrency(transaction.amountMinor, 'INR')}
          </div>
        </div>

        {/* Optional UPI ID Editor */}
        <form onSubmit={handleSaveUpi} className="mt-4 space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            {toMember?.name || 'Recipient'}&apos;s UPI ID (saved to trip)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={upiInput}
              onChange={(e) => setUpiInput(e.target.value)}
              placeholder="e.g. aman@okicici"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingUpi}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {savingUpi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : upiSaved ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {upiSaved ? 'Saved' : 'Save'}
            </button>
          </div>
          {upiError && (
            <p className="text-[11px] font-medium text-rose-600">{upiError}</p>
          )}
        </form>

        {/* QR Code Display */}
        <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-4">
          {qrDataUrl && isValidUpi ? (
            <>
              <img
                src={qrDataUrl}
                alt={`UPI QR code to pay ${toMember?.name}`}
                className="h-48 w-48 rounded-xl border border-slate-100"
              />
              <div className="mt-2 flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-slate-700">
                  {trimmedUpi}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUpiId}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                >
                  {copiedUri ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedUri ? 'Copied' : 'Copy'}
                </button>
              </div>
            </>
          ) : (
            <div className="py-6 text-center text-xs text-slate-500">
              Enter {toMember?.name || 'the recipient'}&apos;s UPI ID above (like{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5">name@okicici</code>) to generate a
              scannable UPI QR code.
            </div>
          )}
        </div>

        {/* Actions */}
        {confirmedByName && (
          <p className="mt-3 text-center text-[11px] font-medium text-emerald-700">
            Confirmed by {confirmedByName}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          {upiUri ? (
            <a
              href={upiUri}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open UPI App
            </a>
          ) : (
            <div className="flex-1" />
          )}

          <button
            type="button"
            disabled={!canConfirmSettlement}
            title={
              !canConfirmSettlement
                ? 'Only recipient or Trip Admin can confirm payment'
                : undefined
            }
            onClick={() => onToggleSettled(transaction, !isSettled)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
              isSettled
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {isSettled ? 'Settled ✓' : 'Mark as Settled'}
          </button>
        </div>
      </div>
    </div>
  );
}
