import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  Crown,
  Edit3,
  KeyRound,
  Loader2,
  Lock,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  joinTripAsNewMember,
  markMemberLeft,
  reactivateMember,
  updateMemberDetails,
} from '../services/tripService.js';
import { formatMinorCurrency } from '../utils/settlement.js';
import {
  formatDisplayDateTime,
  saveCachedMemberPin,
  toDateTimeLocalValue,
} from '../utils/session.js';

function EditMemberModal({ member, onClose, onSave, saving }) {
  const [joinedAt, setJoinedAt] = useState(toDateTimeLocalValue(member.joinedAt));
  const [leftAt, setLeftAt] = useState(toDateTimeLocalValue(member.leftAt));
  const [role, setRole] = useState(member.role || 'member');
  const [upiId, setUpiId] = useState(member.upiId || '');
  const [pin, setPin] = useState(member.pin || '');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!joinedAt) {
      setError('Joined date & time is required.');
      return;
    }
    if (leftAt && leftAt < joinedAt) {
      setError('Left date/time cannot be earlier than joined date/time.');
      return;
    }
    const trimmedUpi = upiId.trim();
    if (trimmedUpi && !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(trimmedUpi)) {
      setError('Enter a valid UPI ID (e.g. name@okicici) or leave it blank.');
      return;
    }
    const trimmedPin = pin.trim();
    if (trimmedPin && !/^\d{4}$/.test(trimmedPin)) {
      setError('Profile PIN must be exactly 4 digits (or leave blank).');
      return;
    }
    try {
      await onSave({
        joinedAt,
        leftAt: leftAt || null,
        isActive: !leftAt,
        role,
        upiId: trimmedUpi,
        pin: trimmedPin,
      });
    } catch (err) {
      setError(err?.message || 'Failed to update member.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            Manage Member: {member.name}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
            >
              <option value="member">Member</option>
              <option value="admin">Trip Admin</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Joined Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={joinedAt}
              onChange={(e) => setJoinedAt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Left Date &amp; Time (leave blank if still active)
            </label>
            <div className="flex gap-2">
              <input
                type="datetime-local"
                value={leftAt}
                onChange={(e) => setLeftAt(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900"
              />
              {leftAt && (
                <button
                  type="button"
                  onClick={() => setLeftAt('')}
                  className="rounded-xl border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              UPI ID (optional, for quick settlement QR)
            </label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. aman@okicici"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              4-Digit Profile PIN (optional)
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4 digits (leave blank to unlock)"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900"
              />
              {pin && (
                <button
                  type="button"
                  onClick={() => setPin('')}
                  className="rounded-xl border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Clear PIN
                </button>
              )}
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function MembersTab({
  trip,
  members,
  currentMember,
  financials,
  onRecordAction,
}) {
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberJoinedAt, setNewMemberJoinedAt] = useState(() =>
    toDateTimeLocalValue(new Date())
  );
  const [adding, setAdding] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [leavingTarget, setLeavingTarget] = useState(null);
  const [leaveDateTime, setLeaveDateTime] = useState(() =>
    toDateTimeLocalValue(new Date())
  );
  const [pinEditorMemberId, setPinEditorMemberId] = useState(null);
  const [selfPinInput, setSelfPinInput] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [error, setError] = useState('');

  const isAdmin = currentMember?.role === 'admin';
  const statLookup = Object.fromEntries(
    financials.memberStats.map((s) => [s.memberId, s])
  );

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError('');
    if (!newMemberName.trim()) {
      setError('Enter the traveler name.');
      return;
    }
    setAdding(true);
    try {
      await joinTripAsNewMember(trip.id, {
        name: newMemberName.trim(),
        role: 'member',
        joinedAt: newMemberJoinedAt || new Date().toISOString(),
      });
      setNewMemberName('');
    } catch (err) {
      setError(err?.message || 'Could not add member.');
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmMarkLeft = async (memberId) => {
    setError('');
    try {
      const target = members.find((m) => m.id === memberId);
      const prevState = target
        ? { isActive: target.isActive !== false, leftAt: target.leftAt || null }
        : null;
      await markMemberLeft(
        trip.id,
        memberId,
        leaveDateTime || new Date().toISOString()
      );
      setLeavingTarget(null);
      if (target && prevState) {
        onRecordAction?.({
          label: `Mark ${target.name} as Left`,
          toastMessage: `${target.name} marked as left`,
          undo: () => updateMemberDetails(trip.id, memberId, prevState),
        });
      }
    } catch (err) {
      setError(err?.message || 'Failed to mark member as left.');
    }
  };

  const handleReactivate = async (memberId) => {
    setError('');
    try {
      const target = members.find((m) => m.id === memberId);
      const prevState = target
        ? { isActive: target.isActive !== false, leftAt: target.leftAt || null }
        : null;
      await reactivateMember(trip.id, memberId);
      if (target && prevState) {
        onRecordAction?.({
          label: `Reactivate ${target.name}`,
          toastMessage: `${target.name} reactivated`,
          undo: () => updateMemberDetails(trip.id, memberId, prevState),
        });
      }
    } catch (err) {
      setError(err?.message || 'Failed to reactivate member.');
    }
  };

  const handleSaveEdit = async (updates) => {
    setSavingEdit(true);
    setError('');
    try {
      const target = editingMember;
      const prevState = {
        joinedAt: target.joinedAt || '',
        leftAt: target.leftAt || null,
        isActive: target.isActive !== false,
        role: target.role || 'member',
        upiId: target.upiId || '',
        pin: target.pin || '',
      };
      await updateMemberDetails(trip.id, target.id, updates);
      saveCachedMemberPin(trip.id, target.id, updates.pin || '');
      setEditingMember(null);
      onRecordAction?.({
        label: `Update member ${target.name}`,
        toastMessage: `Updated ${target.name}`,
        undo: () => updateMemberDetails(trip.id, target.id, prevState),
      });
    } catch (err) {
      console.error('Failed to update member details:', err);
      setError(err?.message || 'Failed to update member.');
      throw err;
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveSelfPin = async (member) => {
    setError('');
    const cleaned = selfPinInput.trim();
    if (cleaned && !/^\d{4}$/.test(cleaned)) {
      setError('Profile PIN must be exactly 4 digits (or clear to remove).');
      return;
    }
    setSavingPin(true);
    try {
      const prevPin = member.pin || '';
      await updateMemberDetails(trip.id, member.id, { pin: cleaned });
      saveCachedMemberPin(trip.id, member.id, cleaned);
      setPinEditorMemberId(null);
      setSelfPinInput('');
      onRecordAction?.({
        label: `${cleaned ? 'Set' : 'Remove'} PIN for ${member.name}`,
        toastMessage: cleaned ? 'Profile PIN saved' : 'Profile PIN removed',
        undo: () => updateMemberDetails(trip.id, member.id, { pin: prevPin }),
      });
    } catch (err) {
      setError(err?.message || 'Could not save PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-500 bg-white/95 p-4 shadow-sm shadow-amber-900/5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Travelers &amp; Attendance Windows
            </h2>
            <p className="text-xs text-slate-500">
              Exact join and leave timestamps determine automatic eligibility for expenses on each
              date.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            {members.filter((m) => m.isActive !== false && !m.leftAt).length} Active ·{' '}
            {members.length} Total
          </span>
        </div>

        {/* Quick Add Member Form */}
        <form
          onSubmit={handleAddMember}
          className="mt-4 flex flex-col gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Add Traveler Name
            </label>
            <input
              type="text"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              placeholder="e.g. Kabir"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div className="sm:w-52">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Joined At
            </label>
            <input
              type="datetime-local"
              value={newMemberJoinedAt}
              onChange={(e) => setNewMemberJoinedAt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={adding}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
            Add Member
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Member Cards */}
      <div className="grid gap-3 md:grid-cols-2">
        {members.map((m) => {
          const isLeft = m.isActive === false || Boolean(m.leftAt);
          const stat = statLookup[m.id] || { paidMinor: 0, consumedMinor: 0, netMinor: 0 };
          const isSelf = m.id === currentMember?.id;

          return (
            <div
              key={m.id}
              className={`rounded-2xl border p-4 shadow-sm shadow-amber-900/5 ${
                isLeft
                  ? 'border-slate-200 bg-slate-50/85'
                  : 'border-slate-200 border-t-2 border-t-teal-400 bg-white/95'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {m.name} {isSelf && <span className="text-brand-600">(You)</span>}
                    </h3>
                    {m.role === 'admin' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        <Crown className="h-3 w-3" /> Trip Admin
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        Member
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isLeft
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {isLeft ? 'Left / Inactive' : 'Active'}
                    </span>
                    {!trip.isDemo && m.pin && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        <Lock className="h-2.5 w-2.5 text-amber-600" /> PIN Protected
                      </span>
                    )}
                  </div>

                  <div className="mt-2 space-y-1 text-xs text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Joined: {formatDisplayDateTime(m.joinedAt)}</span>
                    </div>
                    {isLeft && (
                      <div className="flex items-center gap-1.5 text-rose-700">
                        <Clock className="h-3.5 w-3.5" />
                        <span>Left: {formatDisplayDateTime(m.leftAt)}</span>
                      </div>
                    )}
                    {m.upiId && (
                      <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                        UPI: {m.upiId}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {isSelf && !trip.isDemo && (
                    <button
                      type="button"
                      onClick={() => {
                        setPinEditorMemberId(pinEditorMemberId === m.id ? null : m.id);
                        setSelfPinInput(m.pin || '');
                      }}
                      title={m.pin ? 'Update your 4-digit PIN' : 'Set a 4-digit PIN'}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <KeyRound className="h-3 w-3 text-amber-600" />
                      {m.pin ? 'Change PIN' : 'Set PIN'}
                    </button>
                  )}

                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditingMember(m)}
                        title="Edit dates & role"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>

                      {isLeft ? (
                        <button
                          type="button"
                          onClick={() => handleReactivate(m.id)}
                          title="Reactivate member"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <UserCheck className="h-3.5 w-3.5" /> Rejoin
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setLeavingTarget(m.id);
                            setLeaveDateTime(toDateTimeLocalValue(new Date()));
                          }}
                          title="Mark as Left / Inactive"
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <UserMinus className="h-3.5 w-3.5" /> Mark Left
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Self PIN Editor */}
              {isSelf && !trip.isDemo && pinEditorMemberId === m.id && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <div className="mb-1.5 text-[11px] font-semibold text-amber-950">
                    Set or clear your 4-digit profile PIN:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={selfPinInput}
                      onChange={(e) =>
                        setSelfPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="4 digits (or blank to remove)"
                      className="flex-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={savingPin}
                      onClick={() => handleSaveSelfPin(m)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {savingPin ? 'Saving...' : 'Save PIN'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPinEditorMemberId(null)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Mark Left Inline Confirmation */}
              {isAdmin && leavingTarget === m.id && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                  <div className="mb-1.5 text-[11px] font-semibold text-rose-900">
                    Set exact departure date &amp; time for {m.name}:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="datetime-local"
                      value={leaveDateTime}
                      onChange={(e) => setLeaveDateTime(e.target.value)}
                      className="flex-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleConfirmMarkLeft(m.id)}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Confirm Left
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeavingTarget(null)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Financial Mini-Row */}
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                <div>
                  <div className="text-[10px] font-medium uppercase text-slate-400">Paid</div>
                  <div className="font-mono font-bold text-slate-800">
                    {formatMinorCurrency(stat.paidMinor, trip.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium uppercase text-slate-400">Share</div>
                  <div className="font-mono font-bold text-slate-800">
                    {formatMinorCurrency(stat.consumedMinor, trip.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium uppercase text-slate-400">Net</div>
                  <div
                    className={`font-mono font-bold ${
                      stat.netMinor > 0
                        ? 'text-emerald-700'
                        : stat.netMinor < 0
                        ? 'text-rose-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {stat.netMinor === 0
                      ? 'Settled'
                      : formatMinorCurrency(stat.netMinor, trip.currency, { showSign: true })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {editingMember && (
        <EditMemberModal
          member={editingMember}
          saving={savingEdit}
          onClose={() => setEditingMember(null)}
          onSave={handleSaveEdit}
        />
      )}
    </div>
  );
}
