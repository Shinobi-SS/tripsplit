import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  Lock,
  MessageCircle,
  QrCode,
  Sparkles,
  TrendingUp,
  Unlock,
  Wallet,
} from 'lucide-react';
import {
  formatMinorCurrency,
  fromMinorUnits,
  getCurrencyMeta,
} from '../utils/settlement.js';
import { formatDisplayDate } from '../utils/session.js';
import { downloadExpensesCsv } from '../utils/exportCsv.js';
import { setSettlementStatus } from '../services/tripService.js';

const UpiPaymentModal = lazy(() => import('./UpiPaymentModal.jsx'));

export default function AnalyticsTab({
  trip,
  members,
  currentMember,
  financials,
  settlementRecords = [],
  onToggleTripStatus,
  togglingStatus,
  onRecordAction,
}) {
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [upiModalTx, setUpiModalTx] = useState(null);
  const [togglingTxKey, setTogglingTxKey] = useState(null);
  const [settlementError, setSettlementError] = useState('');

  const isClosed = trip.status === 'closed';
  const isAdmin = currentMember?.role === 'admin';
  const isINR = (trip.currency || 'INR') === 'INR';
  const currencyMeta = getCurrencyMeta(trip.currency);

  const memberLookup = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m])),
    [members]
  );

  const settlementRecordMap = useMemo(
    () => Object.fromEntries(settlementRecords.map((r) => [r.id, r])),
    [settlementRecords]
  );

  const isTransactionSettled = (tx) => {
    const record = settlementRecordMap[`${tx.from}__${tx.to}`];
    return Boolean(record?.settled && record?.amountMinor === tx.amountMinor);
  };

  const settledCount = financials.settlements.filter(isTransactionSettled).length;

  // Data formatted for Recharts
  const paidVsConsumedData = useMemo(
    () =>
      financials.memberStats.map((s) => ({
        name: s.name,
        Paid: fromMinorUnits(s.paidMinor, trip.currency),
        Consumed: fromMinorUnits(s.consumedMinor, trip.currency),
        netMinor: s.netMinor,
      })),
    [financials.memberStats, trip.currency]
  );

  const dailyChartData = useMemo(() => {
    const parseIsoDay = (str) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(str || '').trim());
      if (!m) return null;
      return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    };

    const formatIsoDay = (utcDate) => {
      const pad = (n) => String(n).padStart(2, '0');
      return `${utcDate.getUTCFullYear()}-${pad(utcDate.getUTCMonth() + 1)}-${pad(
        utcDate.getUTCDate()
      )}`;
    };

    const formatShortDay = (dateKey) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
      if (!m) return formatDisplayDate(dateKey);
      const localDate = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      return localDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    };

    const byDateMinor = {};
    const allDates = [];

    for (const d of financials.dailyTrend || []) {
      if (!d?.date) continue;
      byDateMinor[d.date] = (byDateMinor[d.date] || 0) + (d.amountMinor || 0);
      allDates.push(d.date);
    }

    if (trip.startDate) allDates.push(String(trip.startDate).slice(0, 10));
    if (trip.endDate) allDates.push(String(trip.endDate).slice(0, 10));

    const validDateKeys = allDates.filter((k) => parseIsoDay(k)).sort();
    if (validDateKeys.length === 0) return [];

    const startUtc = parseIsoDay(validDateKeys[0]);
    const endUtc = parseIsoDay(validDateKeys[validDateKeys.length - 1]);
    const totalDays =
      Math.round((endUtc.getTime() - startUtc.getTime()) / 86400000) + 1;

    // Generate full calendar days when range is reasonable (<= 120 days)
    const calendarKeys = [];
    if (totalDays > 0 && totalDays <= 120) {
      const cursor = new Date(startUtc.getTime());
      while (cursor.getTime() <= endUtc.getTime()) {
        calendarKeys.push(formatIsoDay(cursor));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    } else {
      calendarKeys.push(...Array.from(new Set(validDateKeys)));
    }

    let runningMinor = 0;
    return calendarKeys.map((dateKey) => {
      const dayMinor = byDateMinor[dateKey] || 0;
      runningMinor += dayMinor;
      return {
        date: dateKey,
        shortLabel: formatShortDay(dateKey),
        label: formatDisplayDate(dateKey),
        amount: fromMinorUnits(dayMinor, trip.currency),
        cumulative: fromMinorUnits(runningMinor, trip.currency),
      };
    });
  }, [financials.dailyTrend, trip.startDate, trip.endDate, trip.currency]);

  const handleCopyWhatsApp = async () => {
    const lines = [
      `*${trip.name}* — Settlement Summary`,
      `Route: ${trip.origin} → ${trip.destination}`,
      `Dates: ${formatDisplayDate(trip.startDate)} – ${formatDisplayDate(trip.endDate)}`,
      `Total Trip Cost: *${formatMinorCurrency(financials.totalCostMinor, trip.currency)}*`,
      `Avg per Person: ${formatMinorCurrency(financials.perPersonAverageMinor, trip.currency)}`,
      '',
      '*Who Pays Whom (Minimized):*',
      ...(financials.settlements.length === 0
        ? ['Everyone is settled up!']
        : financials.settlements.map((tx, idx) => {
            const fromName = memberLookup[tx.from]?.name || 'Member';
            const toName = memberLookup[tx.to]?.name || 'Member';
            const statusTag = isTransactionSettled(tx) ? ' [Settled]' : '';
            return `${idx + 1}. *${fromName}* → *${toName}*: ${formatMinorCurrency(
              tx.amountMinor,
              trip.currency
            )}${statusTag}`;
          })),
      '',
      `Join Code: ${trip.joinCode}`,
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedWhatsApp(true);
      setTimeout(() => setCopiedWhatsApp(false), 2500);
    } catch {
      // Ignore
    }
  };

  const handleToggleSettled = async (tx, nextSettled) => {
    const canConfirmSettlement =
      currentMember?.role === 'admin' || currentMember?.id === tx.to;
    if (!canConfirmSettlement) return;

    const key = `${tx.from}__${tx.to}`;
    const prevRecord = settlementRecordMap[key];
    const wasSettled = Boolean(prevRecord?.settled && prevRecord?.amountMinor === tx.amountMinor);
    const prevActor = prevRecord?.settledBy
      ? { id: prevRecord.settledById || null, name: prevRecord.settledBy }
      : null;

    setTogglingTxKey(key);
    setSettlementError('');
    try {
      await setSettlementStatus(trip.id, tx, nextSettled, currentMember);
      const fromName = memberLookup[tx.from]?.name || 'Member';
      const toName = memberLookup[tx.to]?.name || 'Member';
      onRecordAction?.({
        label: `${nextSettled ? 'Mark settled' : 'Reopen settlement'} (${fromName} → ${toName})`,
        toastMessage: nextSettled ? 'Marked as settled' : 'Marked as pending',
        undo: () => setSettlementStatus(trip.id, tx, wasSettled, prevActor),
      });
    } catch (err) {
      setSettlementError(err?.message || 'Could not update settlement status.');
    } finally {
      setTogglingTxKey(null);
    }
  };

  const handleExportCsv = () => {
    downloadExpensesCsv(trip, members, financials.resolvedExpenses);
  };

  const formatChartMoney = (val) => `${currencyMeta.symbol}${Number(val || 0).toLocaleString()}`;

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-t-4 p-5 shadow-sm shadow-amber-900/5 ${
          isClosed
            ? 'border-emerald-200 border-t-emerald-500 bg-gradient-to-r from-emerald-50 via-white to-teal-50'
            : 'border-slate-200 border-t-indigo-500 bg-white/95'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
              isClosed ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'
            }`}
          >
            {isClosed ? <CheckCircle2 className="h-5 w-5" /> : <TrendingUp className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              {isClosed
                ? 'End-of-Trip Final Analytics & Settlement Plan'
                : 'Live Analytics & Settlement Preview'}
            </h2>
            <p className="text-xs text-slate-600">
              {isClosed
                ? 'This trip is closed. Review final spending breakdowns and execute the minimized transfers below.'
                : 'Updates live with every expense. Trip Admin can close the trip anytime for final wrap-up.'}
            </p>
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={togglingStatus}
            onClick={onToggleTripStatus}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition disabled:opacity-60 ${
              isClosed
                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {isClosed ? (
              <>
                <Unlock className="h-3.5 w-3.5" /> Reopen Trip
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" /> Close Trip &amp; Finalize
              </>
            )}
          </button>
        )}
      </div>

      {/* 1) KPI Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-indigo-500 bg-white/95 p-4 shadow-sm shadow-amber-900/5">
          <div className="text-xs font-semibold text-slate-500">Total Trip Cost</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900">
            {formatMinorCurrency(financials.totalCostMinor, trip.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Across {financials.resolvedExpenses.length} expense
            {financials.resolvedExpenses.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-500 bg-white/95 p-4 shadow-sm shadow-amber-900/5">
          <div className="text-xs font-semibold text-slate-500">Avg. Spend / Person</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-brand-700">
            {formatMinorCurrency(financials.perPersonAverageMinor, trip.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Across {members.length} traveler{members.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 bg-white/95 p-4 shadow-sm shadow-amber-900/5">
          <div className="text-xs font-semibold text-slate-500">Fixed Upfront</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-indigo-700">
            {formatMinorCurrency(financials.fixedUpfrontMinor, trip.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            On-trip spend: {formatMinorCurrency(financials.onTripMinor, trip.currency)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-emerald-500 bg-white/95 p-4 shadow-sm shadow-amber-900/5">
          <div className="text-xs font-semibold text-slate-500">Settlement Transfers</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">
            {financials.settlements.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Minimized via greedy min-cash-flow
          </div>
        </div>
      </div>

      {/* 5) Minimized Settlement Plan */}
      <section className="rounded-3xl border border-slate-200 border-t-4 border-t-emerald-500 bg-white/95 p-5 shadow-sm shadow-amber-900/5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Minimized Settlement Plan</h3>
              <p className="text-xs text-slate-500">
                Circular debts (e.g. A→B→C→A) simplified into fewest transfers
                {financials.settlements.length > 0 &&
                  ` · ${settledCount} of ${financials.settlements.length} settled`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
            >
              {copiedWhatsApp ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
              )}
              {copiedWhatsApp ? 'Copied!' : 'Copy for WhatsApp'}
            </button>

            <button
              type="button"
              disabled={financials.resolvedExpenses.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              Export Expenses (CSV)
            </button>
          </div>
        </div>

        {settlementError && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {settlementError}
          </div>
        )}

        {financials.settlements.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/50 p-6 text-center text-sm font-medium text-emerald-800">
            Everyone is completely settled up! Zero transfers needed.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {financials.settlements.map((tx, idx) => {
              const txKey = `${tx.from}__${tx.to}`;
              const fromMember = memberLookup[tx.from];
              const toMember = memberLookup[tx.to];
              const fromName = fromMember?.name || 'Member';
              const toName = toMember?.name || 'Member';
              const involvesMe =
                tx.from === currentMember?.id || tx.to === currentMember?.id;
              const settled = isTransactionSettled(tx);
              const record = settlementRecordMap[txKey];
              const confirmedByName =
                settled && record?.settledBy
                  ? memberLookup[record.settledBy]?.name || record.settledBy
                  : null;
              const canConfirmSettlement =
                currentMember?.role === 'admin' || currentMember?.id === tx.to;

              return (
                <div
                  key={`${txKey}-${idx}`}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition ${
                    settled
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : involvesMe
                      ? 'border-brand-300 bg-brand-50/50'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Transfer #{idx + 1}
                        </span>
                        {settled && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Settled ✓
                          </span>
                        )}
                      </div>
                      <div
                        className={`mt-1 flex flex-wrap items-center gap-1.5 text-sm font-bold ${
                          settled ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        <span className={settled ? 'text-slate-500' : 'text-rose-700'}>
                          {fromName}
                        </span>
                        <ArrowRight className="h-4 w-4 text-slate-400" />
                        <span className={settled ? 'text-slate-500' : 'text-emerald-700'}>
                          {toName}
                        </span>
                      </div>
                      {confirmedByName && (
                        <div className="mt-1 text-[11px] font-medium text-emerald-700">
                          Confirmed by {confirmedByName}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 rounded-xl bg-white px-3 py-1.5 font-mono text-sm font-extrabold text-slate-900 shadow-sm ring-1 ring-slate-200">
                      {formatMinorCurrency(tx.amountMinor, trip.currency)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 pt-2.5">
                    {isINR && (
                      <button
                        type="button"
                        onClick={() => setUpiModalTx(tx)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Pay via UPI
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!canConfirmSettlement || togglingTxKey === txKey}
                      title={
                        !canConfirmSettlement
                          ? 'Only recipient or Trip Admin can confirm payment'
                          : undefined
                      }
                      onClick={() => handleToggleSettled(tx, !settled)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                        settled
                          ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {settled ? 'Settled ✓' : 'Mark as Settled'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {upiModalTx && (
        <Suspense fallback={null}>
          <UpiPaymentModal
            key={`${upiModalTx.from}__${upiModalTx.to}`}
            trip={trip}
            transaction={upiModalTx}
            fromMember={memberLookup[upiModalTx.from]}
            toMember={memberLookup[upiModalTx.to]}
            isSettled={isTransactionSettled(upiModalTx)}
            canConfirmSettlement={
              currentMember?.role === 'admin' || currentMember?.id === upiModalTx.to
            }
            confirmedByName={(() => {
              const rec = settlementRecordMap[`${upiModalTx.from}__${upiModalTx.to}`];
              if (!rec?.settled || rec?.amountMinor !== upiModalTx.amountMinor || !rec?.settledBy) {
                return null;
              }
              return memberLookup[rec.settledBy]?.name || rec.settledBy;
            })()}
            onToggleSettled={handleToggleSettled}
            onClose={() => setUpiModalTx(null)}
          />
        </Suspense>
      )}

      {/* Charts Grid */}
      {financials.resolvedExpenses.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Wallet className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No expense data to chart yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Add expenses in the Expenses tab to see category, daily trend, and paid-vs-consumed
            charts.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            {/* 2) Category-wise Breakdown */}
            <section className="rounded-3xl border border-slate-200 border-t-4 border-t-indigo-500 bg-white/95 p-5 shadow-sm shadow-amber-900/5 sm:p-6">
              <h3 className="text-base font-bold text-slate-900">Category-Wise Spend</h3>
              <p className="mb-4 text-xs text-slate-500">
                Proportion of total trip budget by expense category.
              </p>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={financials.categoryBreakdown}
                      dataKey="amount"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={88}
                      paddingAngle={3}
                    >
                      {financials.categoryBreakdown.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatChartMoney(val)}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                {financials.categoryBreakdown.map((c) => (
                  <div
                    key={c.category}
                    className="flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="font-medium text-slate-700">{c.label}</span>
                      <span className="text-slate-400">({c.count})</span>
                    </div>
                    <div className="font-mono font-semibold text-slate-900">
                      {formatMinorCurrency(c.amountMinor, trip.currency)}{' '}
                      <span className="text-slate-400">({c.percentage}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 3) Day-wise Spending Trend */}
            <section className="rounded-3xl border border-slate-200 border-t-4 border-t-indigo-500 bg-white/95 p-5 shadow-sm shadow-amber-900/5 sm:p-6">
              <h3 className="text-base font-bold text-slate-900">Day-Wise Spending Trend</h3>
              <p className="mb-4 text-xs text-slate-500">
                Daily expense totals across trip dates.
              </p>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={dailyChartData}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.label || ''}
                      formatter={(val, name) => [formatChartMoney(val), name]}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="amount"
                      name="Daily Spend"
                      fill="#1f9d84"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                    />
                    <Line
                      type="linear"
                      dataKey="cumulative"
                      name="Cumulative Spend"
                      stroke="#0f172a"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={{ r: 3.5, fill: '#0f172a', strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* 4) Paid vs. Consumed Comparison per Person */}
          <section className="rounded-3xl border border-slate-200 border-t-4 border-t-indigo-500 bg-white/95 p-5 shadow-sm shadow-amber-900/5 sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Paid vs. Consumed Comparison
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Compares total out-of-pocket payments against each traveler&apos;s exact split
              consumption.
            </p>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={paidVsConsumedData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val) => formatChartMoney(val)}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Paid" fill="#1f9d84" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Consumed" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Responsive Summary Table */}
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-400">
                    <th className="py-2.5 pr-4 font-semibold">Member</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 pr-4 text-right font-semibold">Paid</th>
                    <th className="py-2.5 pr-4 text-right font-semibold">Consumed Share</th>
                    <th className="py-2.5 text-right font-semibold">Net Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {financials.memberStats.map((stat) => (
                    <tr key={stat.memberId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">
                        {stat.name}
                        {stat.role === 'admin' && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                            Admin
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            stat.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {stat.isActive ? 'Active' : 'Left'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono font-semibold text-slate-800">
                        {formatMinorCurrency(stat.paidMinor, trip.currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono font-semibold text-slate-800">
                        {formatMinorCurrency(stat.consumedMinor, trip.currency)}
                      </td>
                      <td
                        className={`py-2.5 text-right font-mono font-bold ${
                          stat.netMinor > 0
                            ? 'text-emerald-700'
                            : stat.netMinor < 0
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {stat.netMinor === 0
                          ? 'Settled'
                          : formatMinorCurrency(stat.netMinor, trip.currency, {
                              showSign: true,
                            })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
