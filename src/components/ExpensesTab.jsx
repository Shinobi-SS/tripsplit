import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  Calendar,
  Check,
  Edit3,
  Lock,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  ShieldCheck,
  Ticket,
  Trash2,
  Utensils,
  Car,
  X,
} from 'lucide-react';
import { CATEGORY_MAP, EXPENSE_CATEGORIES } from '../utils/constants.js';
import {
  formatMinorCurrency,
  fromMinorUnits,
  getCurrencyMeta,
  getDefaultEligibleMemberIds,
  isMemberActiveOnDate,
  splitEqualMinorUnits,
  toDateKey,
  toMinorUnits,
  validateExactSplitMinor,
} from '../utils/settlement.js';
import {
  addExpense,
  deleteExpense,
  restoreExpense,
  updateExpense,
} from '../services/tripService.js';
import { formatDisplayDate, getOffsetDateKey } from '../utils/session.js';

const CATEGORY_ICON = {
  stay: BedDouble,
  food: Utensils,
  transport: Car,
  activities: Ticket,
  shopping: ShoppingBag,
  other: Receipt,
};

function ExpenseFormModal({
  trip,
  members,
  currentMember,
  initialExpense,
  rawExpenses,
  onRecordAction,
  onClose,
  onSaved,
}) {
  const isEditing = Boolean(initialExpense);
  const isAdmin = currentMember?.role === 'admin';
  const currencyMeta = getCurrencyMeta(trip.currency);

  const defaultDate =
    initialExpense?.date ||
    (trip.startDate && trip.endDate && getOffsetDateKey(0) >= trip.startDate && getOffsetDateKey(0) <= trip.endDate
      ? getOffsetDateKey(0)
      : trip.startDate || getOffsetDateKey(0));

  const [title, setTitle] = useState(initialExpense?.title || '');
  const [amountInput, setAmountInput] = useState(
    initialExpense ? String(fromMinorUnits(initialExpense.totalMinor ?? initialExpense.amountMinor, trip.currency)) : ''
  );
  const [category, setCategory] = useState(initialExpense?.category || 'food');
  const [date, setDate] = useState(defaultDate);
  const [paidBy, setPaidBy] = useState(
    initialExpense?.paidBy || currentMember?.id || members[0]?.id || ''
  );
  const [isFixedUpfront, setIsFixedUpfront] = useState(
    Boolean(initialExpense?.isFixedUpfront)
  );
  const [splitType, setSplitType] = useState(initialExpense?.splitType || 'equal');
  const [hasCustomSelection, setHasCustomSelection] = useState(() => {
    if (!initialExpense?.splitAmong?.length) return false;
    const defaultIds = getDefaultEligibleMemberIds(members, defaultDate);
    if (defaultIds.length !== initialExpense.splitAmong.length) return true;
    const defaultSet = new Set(defaultIds);
    return initialExpense.splitAmong.some((id) => !defaultSet.has(id));
  });
  const [notes, setNotes] = useState(initialExpense?.notes || '');

  const [customSelectedIds, setCustomSelectedIds] = useState(
    () => initialExpense?.splitAmong || []
  );

  // Map of memberId -> string input for exact mode
  const [exactInputs, setExactInputs] = useState(() => {
    const map = {};
    if (initialExpense?.exactSharesMinor) {
      for (const [id, minor] of Object.entries(initialExpense.exactSharesMinor)) {
        map[id] = String(fromMinorUnits(minor, trip.currency));
      }
    }
    return map;
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Derive eligible members from expense date unless the user customized the split
  const selectedMemberIds = useMemo(
    () =>
      hasCustomSelection
        ? customSelectedIds
        : getDefaultEligibleMemberIds(members, date),
    [hasCustomSelection, customSelectedIds, members, date]
  );

  const memberLookup = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m])),
    [members]
  );

  // True when an Admin explicitly includes a member who was inactive on the expense date
  const hasIneligibleOverride = useMemo(
    () =>
      selectedMemberIds.some((id) => {
        const m = memberLookup[id];
        return m ? !isMemberActiveOnDate(m, date) : false;
      }),
    [selectedMemberIds, memberLookup, date]
  );

  const totalMinor = useMemo(
    () => toMinorUnits(amountInput, trip.currency),
    [amountInput, trip.currency]
  );

  // Preview shares deterministically
  const previewEqualShares = useMemo(
    () => splitEqualMinorUnits(totalMinor, selectedMemberIds),
    [totalMinor, selectedMemberIds]
  );

  const exactSharesMinorMap = useMemo(() => {
    const map = {};
    selectedMemberIds.forEach((id) => {
      const minor = toMinorUnits(exactInputs[id] || 0, trip.currency);
      if (minor > 0) map[id] = minor;
    });
    return map;
  }, [exactInputs, selectedMemberIds, trip.currency]);

  const exactValidation = useMemo(
    () => validateExactSplitMinor(totalMinor, exactSharesMinorMap),
    [totalMinor, exactSharesMinorMap]
  );

  const toggleMember = (member) => {
    const eligibleByDate = isMemberActiveOnDate(member, date);
    // Regular members cannot toggle ineligible (late-joiner / early-leaver) members;
    // active members on the expense date are always toggleable by everyone.
    if (!eligibleByDate && !isAdmin) return;

    const currentIds = hasCustomSelection
      ? customSelectedIds
      : getDefaultEligibleMemberIds(members, date);
    setHasCustomSelection(true);
    setCustomSelectedIds(
      currentIds.includes(member.id)
        ? currentIds.filter((id) => id !== member.id)
        : [...currentIds, member.id]
    );
  };

  const resetToDateRule = () => {
    setHasCustomSelection(false);
    setCustomSelectedIds([]);
  };

  const handleFillEqualIntoExact = () => {
    const equalMap = splitEqualMinorUnits(totalMinor, selectedMemberIds);
    const nextInputs = {};
    selectedMemberIds.forEach((id) => {
      nextInputs[id] = String(fromMinorUnits(equalMap[id] || 0, trip.currency));
    });
    setExactInputs(nextInputs);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Please enter an expense title.');
      return;
    }
    if (totalMinor <= 0) {
      setError('Amount must be greater than 0.');
      return;
    }
    if (!paidBy) {
      setError('Please select who paid for this expense.');
      return;
    }
    if (selectedMemberIds.length === 0) {
      setError('At least one member must be included in the split.');
      return;
    }

    if (splitType === 'exact' && !exactValidation.isValid) {
      setError(
        exactValidation.remainingMinor > 0
          ? `Exact shares are short by ${formatMinorCurrency(
              exactValidation.remainingMinor,
              trip.currency
            )}.`
          : `Exact shares exceed the total by ${formatMinorCurrency(
              Math.abs(exactValidation.remainingMinor),
              trip.currency
            )}.`
      );
      return;
    }

    const finalShares =
      splitType === 'exact' ? exactSharesMinorMap : previewEqualShares;

    const payload = {
      title: title.trim(),
      amount: fromMinorUnits(totalMinor, trip.currency),
      amountMinor: totalMinor,
      category,
      date,
      paidBy,
      isFixedUpfront,
      splitType,
      splitAmong: selectedMemberIds,
      exactSharesMinor: finalShares,
      isManualOverride: hasIneligibleOverride,
      notes: notes.trim(),
      createdBy: initialExpense?.createdBy || currentMember?.id || paidBy,
    };

    setSaving(true);
    try {
      if (isEditing) {
        const prevRaw = rawExpenses.find((item) => item.id === initialExpense.id);
        const { id: _id, ...prevFields } = prevRaw || {};
        await updateExpense(trip.id, initialExpense.id, payload);
        if (prevRaw) {
          onRecordAction?.({
            label: `Edit expense "${prevFields.title}"`,
            toastMessage: 'Expense updated',
            undo: () => restoreExpense(trip.id, initialExpense.id, prevFields),
          });
        }
      } else {
        const createdId = await addExpense(trip.id, payload);
        onRecordAction?.({
          label: `Add expense "${payload.title}"`,
          toastMessage: 'Expense added',
          undo: () => deleteExpense(trip.id, createdId),
        });
      }
      onSaved();
    } catch (err) {
      setError(err?.message || 'Could not save expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {isEditing ? 'Edit Expense' : 'Add Trip Expense'}
            </h3>
            <p className="text-xs text-slate-500">
              Calculated in integer minor units for zero rounding drift.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Jaipur Heritage Hotel"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Amount ({trip.currency})
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                  {currencyMeta.symbol.trim()}
                </span>
                <input
                  type="number"
                  step={currencyMeta.decimals === 0 ? '1' : '0.01'}
                  min="0"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3.5 font-mono text-sm font-semibold text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              </div>
            </div>
          </div>

          {/* Category Chips */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Category</label>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICON[cat.id] || Receipt;
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date + PaidBy + Fixed Toggle */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Expense Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Paid By (1 Member)
              </label>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.role === 'admin' ? '(Admin)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Fixed Upfront Toggle */}
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-brand-300">
            <input
              type="checkbox"
              checked={isFixedUpfront}
              onChange={(e) => setIsFixedUpfront(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Fixed / Upfront Booking Expense
              </div>
              <div className="text-[11px] text-slate-500">
                Enable for hotels, train/flight tickets, or advance cab deposits booked ahead of
                time.
              </div>
            </div>
          </label>

          {/* Split Type & Member Selection */}
          <div className="rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSplitType('equal')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    splitType === 'equal'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Equal Split
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSplitType('exact');
                    if (Object.keys(exactInputs).length === 0 && totalMinor > 0) {
                      handleFillEqualIntoExact();
                    }
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    splitType === 'exact'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Exact Amounts
                </button>
              </div>

              <div className="flex items-center gap-2">
                {splitType === 'exact' && (
                  <button
                    type="button"
                    onClick={handleFillEqualIntoExact}
                    className="text-[11px] font-semibold text-brand-700 hover:underline"
                  >
                    Auto-fill equal
                  </button>
                )}
                {hasCustomSelection && (
                  <button
                    type="button"
                    onClick={resetToDateRule}
                    className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    Reset to active on {date}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                {hasIneligibleOverride
                  ? 'Admin override active (includes member outside active dates)'
                  : hasCustomSelection
                  ? `Custom split among ${selectedMemberIds.length} member${
                      selectedMemberIds.length === 1 ? '' : 's'
                    }`
                  : `Auto-selected members active on ${formatDisplayDate(date)}`}
              </span>
              {!isAdmin && (
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <ShieldCheck className="h-3 w-3" /> Ineligible dates locked to Admin
                </span>
              )}
            </div>

            {selectedMemberIds.length === 0 && (
              <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
                Select at least 1 participant to split this expense.
              </div>
            )}

            <div className="mt-3 space-y-2">
              {members.map((m) => {
                const eligibleByDate = isMemberActiveOnDate(m, date);
                const canToggle = eligibleByDate || isAdmin;
                const checked = selectedMemberIds.includes(m.id);
                const joinDateKey = toDateKey(m.joinedAt);
                const leaveDateKey = toDateKey(m.leftAt);
                const shareMinor =
                  splitType === 'equal'
                    ? previewEqualShares[m.id] || 0
                    : exactSharesMinorMap[m.id] || 0;

                let eligibilityReason = 'Active on date';
                if (!eligibleByDate) {
                  if (joinDateKey && date < joinDateKey) {
                    eligibilityReason = `Joins later (${formatDisplayDate(joinDateKey)})`;
                  } else if (leaveDateKey && date > leaveDateKey) {
                    eligibilityReason = `Left earlier (${formatDisplayDate(leaveDateKey)})`;
                  }
                }

                const lockedTooltip = !canToggle
                  ? 'Admin override required to include a member who was inactive on this expense date'
                  : undefined;

                return (
                  <div
                    key={m.id}
                    title={lockedTooltip}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      checked
                        ? 'border-brand-200 bg-brand-50/40'
                        : 'border-slate-100 bg-slate-50/70 opacity-75'
                    }`}
                  >
                    <label
                      title={lockedTooltip}
                      className={`flex items-center gap-2.5 ${
                        canToggle ? 'cursor-pointer' : 'cursor-not-allowed'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canToggle}
                        title={lockedTooltip}
                        onChange={() => toggleMember(m)}
                        className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                      <div>
                        <span className="font-semibold text-slate-900">
                          {m.name}
                          {m.id === paidBy ? ' (Payer)' : ''}
                        </span>
                        <span
                          className={`ml-2 text-[11px] ${
                            eligibleByDate ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          · {eligibilityReason}
                        </span>
                        {!canToggle && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            <Lock className="h-2.5 w-2.5" /> Admin only
                          </span>
                        )}
                      </div>
                    </label>

                    {splitType === 'exact' ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400">
                          {currencyMeta.symbol.trim()}
                        </span>
                        <input
                          type="number"
                          step={currencyMeta.decimals === 0 ? '1' : '0.01'}
                          min="0"
                          disabled={!checked}
                          value={checked ? exactInputs[m.id] ?? '' : ''}
                          onChange={(e) =>
                            setExactInputs((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs font-semibold text-slate-900 disabled:bg-slate-100"
                        />
                      </div>
                    ) : (
                      <span className="font-mono font-semibold text-slate-700">
                        {checked && totalMinor > 0
                          ? formatMinorCurrency(shareMinor, trip.currency)
                          : '—'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {splitType === 'exact' && totalMinor > 0 && (
              <div
                className={`mt-3 flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold ${
                  exactValidation.isValid
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                <span>
                  Assigned: {formatMinorCurrency(exactValidation.assignedMinor, trip.currency)} /{' '}
                  {formatMinorCurrency(totalMinor, trip.currency)}
                </span>
                <span>
                  {exactValidation.isValid ? (
                    <span className="inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5" /> Exact match
                    </span>
                  ) : exactValidation.remainingMinor > 0 ? (
                    `Remaining: ${formatMinorCurrency(
                      exactValidation.remainingMinor,
                      trip.currency
                    )}`
                  ) : (
                    `Over by: ${formatMinorCurrency(
                      Math.abs(exactValidation.remainingMinor),
                      trip.currency
                    )}`
                  )}
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt ref, booking ID, or context..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEditing ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ExpensesTab({
  trip,
  members,
  currentMember,
  financials,
  rawExpenses = [],
  onRecordAction,
}) {
  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState('');

  const isClosed = trip.status === 'closed';
  const memberLookup = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m])),
    [members]
  );

  const filteredExpenses = useMemo(() => {
    return financials.resolvedExpenses.filter((exp) => {
      if (categoryFilter === 'fixed' && !exp.isFixedUpfront) return false;
      if (
        categoryFilter !== 'all' &&
        categoryFilter !== 'fixed' &&
        exp.category !== categoryFilter
      ) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const payerName = memberLookup[exp.paidBy]?.name?.toLowerCase() || '';
        return (
          exp.title?.toLowerCase().includes(q) ||
          exp.notes?.toLowerCase().includes(q) ||
          payerName.includes(q)
        );
      }
      return true;
    });
  }, [financials.resolvedExpenses, categoryFilter, searchTerm, memberLookup]);

  const handleDelete = async (expenseId) => {
    setDeletingId(expenseId);
    setActionError('');
    try {
      const prevRaw = rawExpenses.find((item) => item.id === expenseId);
      const { id: _id, ...prevFields } = prevRaw || {};
      await deleteExpense(trip.id, expenseId);
      if (prevRaw) {
        onRecordAction?.({
          label: `Delete expense "${prevFields.title}"`,
          toastMessage: 'Expense deleted',
          undo: () => restoreExpense(trip.id, expenseId, prevFields),
        });
      }
    } catch (err) {
      setActionError(err?.message || 'Could not delete expense.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Quick Add */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 bg-white/95 p-4 shadow-sm shadow-amber-900/5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Trip Expenses</h2>
          <p className="text-xs text-slate-500">
            {financials.resolvedExpenses.length} expense
            {financials.resolvedExpenses.length === 1 ? '' : 's'} · Total{' '}
            <strong className="text-slate-800">
              {formatMinorCurrency(financials.totalCostMinor, trip.currency)}
            </strong>{' '}
            (Upfront:{' '}
            {formatMinorCurrency(financials.fixedUpfrontMinor, trip.currency)})
          </p>
        </div>

        <button
          type="button"
          disabled={isClosed}
          onClick={() => {
            setEditingExpense(null);
            setShowModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {isClosed ? <Lock className="h-3.5 w-3.5" /> : <Plus className="h-4 w-4" />}
          {isClosed ? 'Trip Closed' : 'Add Expense'}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
              categoryFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter('fixed')}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
              categoryFilter === 'fixed'
                ? 'bg-indigo-700 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            Fixed Upfront
          </button>
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                categoryFilter === c.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search expenses..."
            className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
          />
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      )}

      {/* Expense List */}
      {filteredExpenses.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Receipt className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No matching expenses</p>
          <p className="mt-1 text-xs text-slate-500">
            Add your first hotel booking, meal, cab, or ticket to see live balances update.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredExpenses.map((exp) => {
            const catMeta = CATEGORY_MAP[exp.category] || CATEGORY_MAP.other;
            const Icon = CATEGORY_ICON[exp.category] || Receipt;
            const payer = memberLookup[exp.paidBy];
            const payerOwnShareMinor = exp.sharesByMember[exp.paidBy] || 0;
            const othersOweMinor = Math.max(0, exp.totalMinor - payerOwnShareMinor);
            const shareEntries = Object.entries(exp.sharesByMember);

            return (
              <div
                key={exp.id}
                className="rounded-2xl border border-slate-200 border-t-2 border-t-amber-400 bg-white/95 p-4 shadow-sm shadow-amber-900/5 transition hover:border-amber-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${catMeta.badgeClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                          {exp.title}
                        </h3>
                        {exp.isFixedUpfront && (
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700 ring-1 ring-indigo-200">
                            Fixed Upfront
                          </span>
                        )}
                        {exp.isManualOverride && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                            Admin Override
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDisplayDate(exp.date)}
                        </span>
                        <span>
                          Paid by{' '}
                          <strong className="font-semibold text-slate-800">
                            {payer?.name || 'Member'}
                          </strong>
                        </span>
                        <span className="capitalize">
                          Split: {exp.splitType === 'exact' ? 'Exact amounts' : 'Equal'} (
                          {shareEntries.length})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="font-mono text-base font-extrabold text-slate-900">
                        {formatMinorCurrency(exp.totalMinor, trip.currency)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {payerOwnShareMinor > 0 ? (
                          <>
                            Others owe{' '}
                            <span className="font-semibold text-emerald-700">
                              {formatMinorCurrency(othersOweMinor, trip.currency)}
                            </span>
                          </>
                        ) : (
                          <span>Full amount owed to payer</span>
                        )}
                      </div>
                    </div>

                    {!isClosed && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense(exp);
                            setShowModal(true);
                          }}
                          title="Edit expense"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === exp.id}
                          onClick={() => handleDelete(exp.id)}
                          title="Delete expense"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Participant Shares */}
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                  {shareEntries.map(([memberId, shareMinor]) => {
                    const m = memberLookup[memberId];
                    const isPayer = memberId === exp.paidBy;
                    return (
                      <span
                        key={memberId}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${
                          isPayer
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-brand-50/70 text-brand-900'
                        }`}
                      >
                        <span>{m?.name || 'Member'}:</span>
                        <span className="font-mono font-semibold">
                          {formatMinorCurrency(shareMinor, trip.currency)}
                        </span>
                        {isPayer && (
                          <span className="text-[10px] text-slate-500">(own share)</span>
                        )}
                      </span>
                    );
                  })}
                </div>

                {exp.notes && (
                  <p className="mt-2 text-xs text-slate-500">{exp.notes}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <ExpenseFormModal
          trip={trip}
          members={members}
          currentMember={currentMember}
          initialExpense={editingExpense}
          rawExpenses={rawExpenses}
          onRecordAction={onRecordAction}
          onClose={() => {
            setShowModal(false);
            setEditingExpense(null);
          }}
          onSaved={() => {
            setShowModal(false);
            setEditingExpense(null);
          }}
        />
      )}
    </div>
  );
}
