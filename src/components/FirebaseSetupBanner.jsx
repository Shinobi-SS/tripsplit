import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, Terminal } from 'lucide-react';
import { missingFirebaseEnvKeys, firebaseInitError } from '../lib/firebase.js';

export default function FirebaseSetupBanner() {
  const [copied, setCopied] = useState(false);

  if (missingFirebaseEnvKeys.length === 0 && !firebaseInitError) {
    return null;
  }

  const envTemplate = `VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(envTemplate);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="mx-auto mb-6 max-w-4xl rounded-2xl border border-amber-300 bg-amber-50/90 p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-amber-950 sm:text-base">
              Firebase Firestore Setup Required
            </h2>
            <span className="rounded-full bg-amber-200/70 px-2.5 py-0.5 text-xs font-medium text-amber-900">
              Missing {missingFirebaseEnvKeys.length} env variable
              {missingFirebaseEnvKeys.length === 1 ? '' : 's'}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-amber-900 sm:text-sm">
            {firebaseInitError
              ? firebaseInitError
              : 'TripSplit reads your Firebase config from Vite environment variables so secrets stay out of source control. Add your Firebase Web App credentials to '}
            {!firebaseInitError && (
              <>
                <code className="rounded bg-amber-200/60 px-1.5 py-0.5 font-mono text-xs">
                  .env.local
                </code>{' '}
                and restart the dev server.
              </>
            )}
          </p>

          {missingFirebaseEnvKeys.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {missingFirebaseEnvKeys.map((key) => (
                <code
                  key={key}
                  className="rounded-md border border-amber-300 bg-white/80 px-2 py-0.5 font-mono text-[11px] text-amber-900"
                >
                  {key}
                </code>
              ))}
            </div>
          )}

          <div className="mt-2 rounded-xl border border-amber-200 bg-slate-900 p-3 text-xs text-slate-100">
            <div className="mb-1.5 flex items-center justify-between text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                <Terminal className="h-3.5 w-3.5" /> .env.local
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy template'}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-emerald-300">
              {envTemplate}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
