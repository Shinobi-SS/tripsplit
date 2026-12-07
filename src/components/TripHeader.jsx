import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Crown,
  Loader2,
  Lock,
  Share2,
  Sparkles,
  Undo2,
  Unlock,
  UserCheck,
} from 'lucide-react';
import { formatMinorCurrency } from '../utils/settlement.js';
import { formatDisplayDate } from '../utils/session.js';

export default function TripHeader({
  trip,
  members,
  currentMember,
  financials,
  onBackHome,
  onSwitchMember,
  onToggleTripStatus,
  togglingStatus,
  canUndo,
  undoCount = 0,
  lastUndoLabel,
  isUndoing,
  onUndo,
}) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showUserSwitcher, setShowUserSwitcher] = useState(false);

  const isAdmin = currentMember?.role === 'admin';
  const isClosed = trip.status === 'closed';
  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?trip=${trip.id}`
      : `?trip=${trip.id}`;

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore
    }
  };

  const copyJoinCode = async () => {
    try {
      await navigator.clipboard.writeText(trip.joinCode || '');
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore
    }
  };

  const myNetMinor = currentMember
    ? financials.netByMemberMinor[currentMember.id] || 0
    : 0;

  return (
    <header className="sticky top-0 z-[1100] border-b border-teal-500/40 bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-700 text-white shadow-md shadow-teal-900/15 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Back + Compass Badge + Title */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onBackHome}
              title="Back to Home"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white shadow-sm backdrop-blur-sm sm:flex">
              <Compass className="h-4 w-4" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-base font-bold text-white drop-shadow-sm sm:text-lg">
                  {trip.name}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm ${
                    isClosed
                      ? 'border-white/30 bg-slate-900/75 text-white'
                      : 'border-white/30 bg-white/20 text-white'
                  }`}
                >
                  {isClosed ? 'Closed · Analytics Ready' : 'Active Trip'}
                </span>
                {trip.isDemo && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/60 bg-amber-300/90 px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow-sm">
                    <Sparkles className="h-3 w-3 text-amber-800" />
                    Demo Mode: Instant role switching enabled
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-teal-50/95">
                <span className="inline-flex items-center gap-1 font-medium text-white">
                  <Compass className="h-3 w-3 text-teal-100 sm:hidden" />
                  {trip.origin} → {trip.destination}
                </span>
                <span>
                  {formatDisplayDate(trip.startDate)} – {formatDisplayDate(trip.endDate)}
                </span>
                <span className="font-semibold text-white">
                  Total: {formatMinorCurrency(financials.totalCostMinor, trip.currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Action Row: Share / Switcher / Close grouped on left, Undo pinned to far right */}
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* Join Code Button */}
              <button
                type="button"
                onClick={copyJoinCode}
                title="Copy 6-character join code"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-2.5 py-1.5 font-mono text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5 text-emerald-200" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-teal-100" />
                )}
                {trip.joinCode}
              </button>

              {/* Invite Link Button */}
              <button
                type="button"
                onClick={copyInviteLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-200" />
                ) : (
                  <Share2 className="h-3.5 w-3.5 text-teal-100" />
                )}
                <span className="hidden sm:inline">{copiedLink ? 'Link Copied' : 'Invite Link'}</span>
              </button>

              {/* User Switcher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowUserSwitcher((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/20 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/30"
                >
                  {isAdmin ? (
                    <Crown className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5 text-teal-100" />
                  )}
                  <span>{currentMember?.name || 'Select User'}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                </button>

                {showUserSwitcher && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setShowUserSwitcher(false)}
                    />
                    <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-xl">
                      <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <span>Switch Tab Identity</span>
                        {trip.isDemo && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold normal-case text-amber-800">
                            Demo Unlocked
                          </span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {members.map((m) => {
                          const isPinLocked =
                            !trip.isDemo && Boolean(m.pin) && m.id !== currentMember?.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                onSwitchMember(m.id);
                                setShowUserSwitcher(false);
                              }}
                              className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                                m.id === currentMember?.id
                                  ? 'bg-brand-50 font-semibold text-brand-800'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                {m.name}
                                {m.role === 'admin' && (
                                  <Crown className="h-3 w-3 text-amber-500" />
                                )}
                                {isPinLocked && (
                                  <Lock className="h-3 w-3 text-amber-600" />
                                )}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {m.isActive === false || m.leftAt ? 'Left' : 'Active'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="mt-1 border-t border-slate-100 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowUserSwitcher(false);
                            onSwitchMember(null);
                          }}
                          className="w-full rounded-xl px-2.5 py-2 text-left text-xs font-medium text-brand-700 hover:bg-brand-50"
                        >
                          + Join as another person...
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Close / Reopen Trip (Admin only) */}
              {isAdmin && (
                <button
                  type="button"
                  disabled={togglingStatus}
                  onClick={onToggleTripStatus}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                    isClosed
                      ? 'border border-white/30 bg-white/95 text-slate-900 hover:bg-white'
                      : 'border border-white/25 bg-slate-900/75 text-white backdrop-blur-sm hover:bg-slate-900'
                  }`}
                >
                  {isClosed ? (
                    <>
                      <Unlock className="h-3.5 w-3.5" /> Reopen Trip
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" /> Close Trip
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Far-Right Persistent Undo Button (aligned above right-edge balance pill) */}
            <button
              type="button"
              disabled={!canUndo || isUndoing}
              onClick={onUndo}
              title={
                canUndo
                  ? `Undo: ${lastUndoLabel} (Ctrl+Z)`
                  : 'Nothing to undo'
              }
              aria-label={canUndo ? `Undo: ${lastUndoLabel}` : 'Nothing to undo'}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                canUndo
                  ? 'border-white bg-white text-teal-800 shadow-sm hover:bg-teal-50'
                  : 'border-white/20 bg-white/10 text-white/60 backdrop-blur-sm disabled:cursor-not-allowed'
              }`}
            >
              {isUndoing ? (
                <Loader2
                  className={`h-3.5 w-3.5 animate-spin ${
                    canUndo ? 'text-teal-700' : 'text-white/70'
                  }`}
                />
              ) : (
                <Undo2
                  className={`h-3.5 w-3.5 ${
                    canUndo ? 'text-teal-700' : 'text-white/60'
                  }`}
                />
              )}
              <span>{canUndo ? `Undo (${undoCount})` : 'Undo'}</span>
            </button>
          </div>
        </div>

        {/* Always-visible Live Running Net Balance Strip (Translucent Glass Pills) */}
        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <div className="shrink-0 rounded-lg border border-white/20 bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
            Live Balances:
          </div>
          {financials.memberStats.map((stat) => {
            const isPositive = stat.netMinor > 0;
            const isNegative = stat.netMinor < 0;
            const isMe = stat.memberId === currentMember?.id;
            return (
              <div
                key={stat.memberId}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs backdrop-blur-sm ${
                  isMe ? 'ring-2 ring-amber-300/70' : ''
                } ${
                  isPositive
                    ? 'border-emerald-200/50 bg-white/20 text-white'
                    : isNegative
                    ? 'border-rose-200/55 bg-rose-950/25 text-white'
                    : 'border-white/25 bg-white/15 text-teal-50'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isPositive
                      ? 'bg-emerald-300'
                      : isNegative
                      ? 'bg-rose-300'
                      : 'bg-white/60'
                  }`}
                />
                <span className="font-semibold">
                  {stat.name}
                  {isMe ? ' (You)' : ''}
                </span>
                <span className="font-mono font-bold">
                  {stat.netMinor === 0
                    ? 'Settled'
                    : formatMinorCurrency(stat.netMinor, trip.currency, { showSign: true })}
                </span>
              </div>
            );
          })}

          {currentMember && (
            <div className="ml-auto hidden shrink-0 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm md:block">
              {myNetMinor > 0 ? (
                <span>
                  Owed to you: {formatMinorCurrency(myNetMinor, trip.currency)}
                </span>
              ) : myNetMinor < 0 ? (
                <span>
                  You owe: {formatMinorCurrency(Math.abs(myNetMinor), trip.currency)}
                </span>
              ) : (
                <span>You are settled up</span>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
