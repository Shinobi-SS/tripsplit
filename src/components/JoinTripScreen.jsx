import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  MapPin,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { joinTripAsNewMember } from '../services/tripService.js';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  saveCachedMemberPin,
} from '../utils/session.js';
import PinPromptModal from './PinPromptModal.jsx';

export default function JoinTripScreen({ trip, members, onSelectMember, onBackHome }) {
  const [newName, setNewName] = useState('');
  const [newPin, setNewPin] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  const [pendingPinMember, setPendingPinMember] = useState(null);

  const isDemo = Boolean(trip?.isDemo);

  const handleExistingClick = (member) => {
    if (!isDemo && member.pin) {
      setPendingPinMember(member);
      return;
    }
    onSelectMember(member.id);
  };

  const handleJoinNew = async (e) => {
    e.preventDefault();
    setError('');
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Please enter your name to join this trip.');
      return;
    }

    const cleanedPin = newPin.trim();
    if (cleanedPin && !/^\d{4}$/.test(cleanedPin)) {
      setError('Optional PIN must be exactly 4 digits.');
      return;
    }

    const duplicate = members.find(
      (m) => m.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      handleExistingClick(duplicate);
      return;
    }

    setJoining(true);
    try {
      const memberId = await joinTripAsNewMember(trip.id, {
        name: trimmed,
        role: 'member',
        joinedAt: new Date().toISOString(),
        pin: cleanedPin,
      });
      if (cleanedPin) {
        saveCachedMemberPin(trip.id, memberId, cleanedPin);
      }
      onSelectMember(memberId);
    } catch (err) {
      setError(err?.message || 'Could not join trip. Please try again.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="topo-canvas min-h-screen px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-xl">
        <button
          type="button"
          onClick={onBackHome}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Home
        </button>

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white/95 shadow-md">
          <div className="border-b border-slate-100 bg-gradient-to-r from-brand-600 to-brand-700 p-6 text-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-xs font-semibold tracking-wider">
                CODE: {trip.joinCode}
              </span>
              <div className="flex items-center gap-2">
                {isDemo && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/90 px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
                    <Sparkles className="h-3 w-3" /> Demo Mode: Instant role switching enabled
                  </span>
                )}
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium">
                  {trip.currency}
                </span>
              </div>
            </div>
            <h1 className="mt-3 text-2xl font-bold">{trip.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-50">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {trip.origin} → {trip.destination}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {formatDisplayDate(trip.startDate)} – {formatDisplayDate(trip.endDate)}
              </span>
            </div>
          </div>

          <div className="space-y-6 p-6">
            {/* Option A: Join as New Member */}
            <form onSubmit={handleJoinNew} className="space-y-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-brand-600" />
                <h2 className="text-sm font-bold text-slate-900">Join as a New Traveler</h2>
              </div>
              <p className="text-xs text-slate-500">
                Your exact join date &amp; time will be recorded so you only split expenses from
                when you join onward.
              </p>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter your name (e.g. Meera)"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                {!isDemo && (
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newPin}
                    onChange={(e) =>
                      setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="4-digit PIN (opt)"
                    title="Optional 4-digit profile PIN"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none sm:w-32"
                  />
                )}
                <button
                  type="submit"
                  disabled={joining}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
                >
                  {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Join Trip'}
                </button>
              </div>
              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}
            </form>

            {/* Option B: Existing Members */}
            {members.length > 0 && (
              <div className="border-t border-slate-100 pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-slate-600" />
                    <h2 className="text-sm font-bold text-slate-900">
                      Or Continue as an Existing Member
                    </h2>
                  </div>
                  {isDemo && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                      Demo Mode · Unlocked
                    </span>
                  )}
                </div>
                <p className="mb-3 text-xs text-slate-500">
                  Stored per browser tab — open two tabs as different members to test live sync!
                </p>

                <div className="grid gap-2 sm:grid-cols-2">
                  {members.map((m) => {
                    const isLeft = m.isActive === false || Boolean(m.leftAt);
                    const hasPin = !isDemo && Boolean(m.pin);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleExistingClick(m)}
                        className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-brand-400 hover:bg-brand-50/40"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {m.name}
                            </span>
                            {m.role === 'admin' && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                <Crown className="h-2.5 w-2.5" /> Admin
                              </span>
                            )}
                            {hasPin && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                <Lock className="h-2.5 w-2.5" /> PIN
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {isLeft
                              ? `Left ${formatDisplayDateTime(m.leftAt)}`
                              : `Joined ${formatDisplayDateTime(m.joinedAt)}`}
                          </div>
                        </div>
                        {hasPin ? (
                          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-slate-300" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {pendingPinMember && (
        <PinPromptModal
          member={pendingPinMember}
          onClose={() => setPendingPinMember(null)}
          onVerified={(memberId) => {
            saveCachedMemberPin(trip.id, memberId, pendingPinMember.pin);
            setPendingPinMember(null);
            onSelectMember(memberId);
          }}
        />
      )}
    </div>
  );
}
