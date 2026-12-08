/**
 * TripSplit Deterministic Financial & Settlement Engine
 * -----------------------------------------------------
 * ALL currency conversions, split rounding, late-joiner/early-leaver filtering,
 * payer share exclusion, and greedy min-cash-flow settlement math live here in
 * pure deterministic JavaScript. Never use floating-point division directly for
 * share sums or delegate money math to an LLM.
 *
 * Representation:
 * - Every monetary value is converted to integer minor units (e.g., paise for INR,
 *   cents for USD/EUR, yen for JPY) before splitting or summing.
 * - This guarantees zero floating-point drift and exact sum preservation.
 */

import { CURRENCIES, EXPENSE_CATEGORIES } from './constants.js';

const CURRENCY_LOOKUP = Object.fromEntries(CURRENCIES.map((c) => [c.code, c]));

/**
 * Return metadata for a currency code, defaulting safely to INR if unknown.
 *
 * @param {string} [currencyCode='INR'] - ISO 4217 currency code.
 * @returns {{ code: string, name: string, symbol: string, decimals: number, locale: string }} Currency display & precision metadata.
 */
export function getCurrencyMeta(currencyCode = 'INR') {
  return CURRENCY_LOOKUP[currencyCode] || {
    code: currencyCode,
    name: currencyCode,
    symbol: `${currencyCode} `,
    decimals: 2,
    locale: 'en-US',
  };
}

/**
 * Multiplier to convert major units (e.g., 9000.00 INR) to integer minor units (900000 paise).
 *
 * @param {string} [currencyCode='INR'] - ISO 4217 currency code.
 * @returns {number} Power-of-10 minor-unit multiplier.
 */
export function getCurrencyMultiplier(currencyCode = 'INR') {
  const { decimals } = getCurrencyMeta(currencyCode);
  return 10 ** decimals;
}

/**
 * Convert a major currency amount (number or numeric string) to integer minor units.
 * Uses Math.round to absorb IEEE-754 representation artifacts (e.g. 19.99 * 100).
 *
 * @param {number|string} amount - Amount in major currency units.
 * @param {string} [currencyCode='INR'] - ISO 4217 currency code.
 * @returns {number} Integer minor units (or 0 if invalid).
 */
export function toMinorUnits(amount, currencyCode = 'INR') {
  const numeric = typeof amount === 'string' ? Number(amount.trim()) : Number(amount);
  if (!Number.isFinite(numeric)) return 0;
  const multiplier = getCurrencyMultiplier(currencyCode);
  return Math.round(numeric * multiplier);
}

/**
 * Convert integer minor units back to a decimal number in major units.
 *
 * @param {number} minorUnits - Integer amount in minor currency units.
 * @param {string} [currencyCode='INR'] - ISO 4217 currency code.
 * @returns {number} Amount in major currency units.
 */
export function fromMinorUnits(minorUnits, currencyCode = 'INR') {
  const multiplier = getCurrencyMultiplier(currencyCode);
  return (Number(minorUnits) || 0) / multiplier;
}

/**
 * Format integer minor units into a localized human-readable currency string.
 *
 * @param {number} minorUnits - Integer amount in minor currency units.
 * @param {string} [currencyCode='INR'] - ISO 4217 currency code.
 * @param {{ showSign?: boolean, compact?: boolean }} [options] - Formatting flags.
 * @returns {string} Localized formatted currency string.
 */
export function formatMinorCurrency(
  minorUnits,
  currencyCode = 'INR',
  { showSign = false, compact = false } = {}
) {
  const meta = getCurrencyMeta(currencyCode);
  const absMajor = Math.abs(fromMinorUnits(minorUnits, currencyCode));
  const hasFraction = meta.decimals > 0 && Math.abs(minorUnits) % getCurrencyMultiplier(currencyCode) !== 0;

  const formattedNumber = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: hasFraction ? meta.decimals : 0,
    maximumFractionDigits: meta.decimals,
    notation: compact && absMajor >= 100000 ? 'compact' : 'standard',
  }).format(absMajor);

  const prefix =
    minorUnits < 0 ? '-' : showSign && minorUnits > 0 ? '+' : '';

  return `${prefix}${meta.symbol}${formattedNumber}`;
}

/**
 * Normalize a Date, Firestore Timestamp, ISO timestamp, or YYYY-MM-DD string
 * into a comparable YYYY-MM-DD calendar date key.
 *
 * Important:
 * - Plain 'YYYY-MM-DD' strings are returned verbatim to avoid UTC-to-local shifts.
 * - Full Date / Timestamp / ISO strings with time are converted to local YYYY-MM-DD
 *   so same-day joins match <input type="date"> values in the user's browser.
 *
 * @param {Date|string|number|{ toDate?: () => Date }|null|undefined} value - Date input value.
 * @returns {string|null} Normalized YYYY-MM-DD key or null.
 */
export function toDateKey(value) {
  if (!value) return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      return dateOnlyMatch[1];
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return formatLocalDateKey(parsed);
  }

  if (typeof value?.toDate === 'function') {
    return formatLocalDateKey(value.toDate());
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatLocalDateKey(value);
  }

  if (typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : formatLocalDateKey(parsed);
  }

  return null;
}

function formatLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Late Joiner & Early Leaver Eligibility Rule:
 * A member is active on `expenseDate` iff:
 *   joinedAt_date <= expenseDate <= leftAt_date (if leftAt is set)
 *
 * Returns true when eligible by date, false otherwise.
 *
 * @param {{ joinedAt?: *, leftAt?: *, isActive?: boolean }} member - Member record.
 * @param {string|Date} expenseDate - Expense calendar date.
 * @returns {boolean} Whether the member was active on the expense date.
 */
export function isMemberActiveOnDate(member, expenseDate) {
  if (!member) return false;
  const expKey = toDateKey(expenseDate);
  const joinKey = toDateKey(member.joinedAt);
  const leaveKey = member.leftAt ? toDateKey(member.leftAt) : null;

  if (!expKey) {
    return member.isActive !== false && !leaveKey;
  }

  if (joinKey && expKey < joinKey) {
    return false;
  }

  if (leaveKey && expKey > leaveKey) {
    return false;
  }

  return true;
}

/**
 * Return IDs of all members who are automatically eligible for an expense on `expenseDate`.
 *
 * @param {Array<object>} members - Trip member list.
 * @param {string|Date} expenseDate - Expense calendar date.
 * @returns {string[]} Eligible member IDs.
 */
export function getDefaultEligibleMemberIds(members, expenseDate) {
  return (members || [])
    .filter((m) => isMemberActiveOnDate(m, expenseDate))
    .map((m) => m.id);
}

/**
 * Deterministically split an integer minor-unit total equally across `participantIds`.
 *
 * Rounding guarantee:
 * - Base share = Math.floor(totalMinorUnits / N)
 * - Remainder = totalMinorUnits % N (between 0 and N - 1)
 * - Participants are sorted lexicographically by ID; the first `remainder`
 *   participants receive `base + 1` minor units, the rest receive `base`.
 * - Sum of all returned shares ALWAYS equals `totalMinorUnits` exactly.
 *
 * @param {number} totalMinorUnits - Total expense amount in minor units.
 * @param {string[]} participantIds - Participating member IDs.
 * @returns {Record<string, number>} Map of memberId to exact minor-unit share.
 */
export function splitEqualMinorUnits(totalMinorUnits, participantIds) {
  const total = Math.round(Number(totalMinorUnits) || 0);
  const uniqueSorted = [...new Set((participantIds || []).filter(Boolean))].sort((a, b) =>
    String(a).localeCompare(String(b))
  );

  if (uniqueSorted.length === 0 || total <= 0) {
    return {};
  }

  const count = uniqueSorted.length;
  const base = Math.floor(total / count);
  const remainder = total % count;

  const shares = {};
  uniqueSorted.forEach((memberId, index) => {
    shares[memberId] = base + (index < remainder ? 1 : 0);
  });

  return shares;
}

/**
 * Resolve an expense's total in integer minor units and exact share map `{ [memberId]: minorUnits }`.
 * Handles both `equal` splits and `exact` manual splits.
 *
 * @param {object} expense - Raw expense record.
 * @param {Array<object>} [members=[]] - Trip member list.
 * @param {string} [currencyCode='INR'] - ISO 4217 currency code.
 * @returns {{ totalMinor: number, sharesByMember: Record<string, number> }} Resolved total and per-member shares.
 */
export function resolveExpenseShares(expense, members = [], currencyCode = 'INR') {
  const totalMinor =
    Number.isInteger(expense.amountMinor) && expense.amountMinor >= 0
      ? expense.amountMinor
      : toMinorUnits(expense.amount, currencyCode);

  if (expense.splitType === 'exact' && expense.exactSharesMinor) {
    const shares = {};
    for (const [memberId, shareVal] of Object.entries(expense.exactSharesMinor)) {
      const minor = Math.round(Number(shareVal) || 0);
      if (minor > 0) {
        shares[memberId] = minor;
      }
    }
    return { totalMinor, sharesByMember: shares };
  }

  const participantIds =
    Array.isArray(expense.splitAmong) && expense.splitAmong.length > 0
      ? expense.splitAmong
      : getDefaultEligibleMemberIds(members, expense.date);

  return {
    totalMinor,
    sharesByMember: splitEqualMinorUnits(totalMinor, participantIds),
  };
}

/**
 * Validate an exact-amount split against the expense total in minor units.
 * Returns { isValid, assignedMinor, remainingMinor }.
 *
 * @param {number} totalMinor - Expense total in minor units.
 * @param {Record<string, number>} exactSharesMinorMap - Per-member assigned minor units.
 * @returns {{ isValid: boolean, assignedMinor: number, remainingMinor: number }} Validation summary.
 */
export function validateExactSplitMinor(totalMinor, exactSharesMinorMap) {
  const target = Math.round(Number(totalMinor) || 0);
  const assignedMinor = Object.values(exactSharesMinorMap || {}).reduce(
    (sum, val) => sum + Math.max(0, Math.round(Number(val) || 0)),
    0
  );
  const remainingMinor = target - assignedMinor;
  return {
    isValid: target > 0 && remainingMinor === 0,
    assignedMinor,
    remainingMinor,
  };
}

/**
 * Greedy Minimum-Cash-Flow Settlement Algorithm:
 * Given a map of `{ [memberId]: netBalanceMinor }` where:
 *   - netBalanceMinor > 0 means the member is OWED money (creditor)
 *   - netBalanceMinor < 0 means the member OWES money (debtor)
 *   - sum(netBalanceMinor) === 0
 *
 * Simplifies arbitrary graphs and circular debts (e.g. A->B->C->A) into at most
 * n - 1 direct transactions by repeatedly matching the largest remaining creditor
 * with the largest remaining debtor.
 *
 * @param {Record<string, number>} netByMemberMinor - Map of memberId to net minor-unit balance.
 * @returns {Array<{ from: string, to: string, amountMinor: number }>} Direct settlement transfers.
 */
export function computeMinimalSettlements(netByMemberMinor) {
  const creditors = [];
  const debtors = [];

  for (const [memberId, net] of Object.entries(netByMemberMinor || {})) {
    const roundedNet = Math.round(Number(net) || 0);
    if (roundedNet > 0) {
      creditors.push({ memberId, amountMinor: roundedNet });
    } else if (roundedNet < 0) {
      debtors.push({ memberId, amountMinor: -roundedNet });
    }
  }

  const transactions = [];

  // Re-sort deterministically each iteration to pick the true maximum creditor and debtor
  const sortDesc = (a, b) =>
    b.amountMinor - a.amountMinor || String(a.memberId).localeCompare(String(b.memberId));

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(sortDesc);
    debtors.sort(sortDesc);

    const topCreditor = creditors[0];
    const topDebtor = debtors[0];

    const transferMinor = Math.min(topCreditor.amountMinor, topDebtor.amountMinor);
    if (transferMinor <= 0) break;

    transactions.push({
      from: topDebtor.memberId,
      to: topCreditor.memberId,
      amountMinor: transferMinor,
    });

    topCreditor.amountMinor -= transferMinor;
    topDebtor.amountMinor -= transferMinor;

    if (topCreditor.amountMinor === 0) creditors.shift();
    if (topDebtor.amountMinor === 0) debtors.shift();
  }

  return transactions;
}

/**
 * Compute complete trip financials, live member balances, category/day analytics,
 * paid-vs-consumed breakdown, and minimized settlement plan.
 *
 * Payer Share Exclusion:
 * - For each expense, `paidMinor[paidBy] += totalMinor` and
 *   `consumedMinor[participantId] += shareMinor`.
 * - Because `netMinor = paidMinor - consumedMinor`, if the payer is included in
 *   their own split, their own share is subtracted from what they paid, so they are
 *   NEVER counted as owing themselves or being owed their own share.
 * - Pairwise obligations also explicitly skip `participantId === paidBy`.
 *
 * @param {Array<object>} [expenses=[]] - Raw expense records.
 * @param {Array<object>} [members=[]] - Trip member roster.
 * @param {string} [currencyCode='INR'] - ISO 4217 currency code.
 * @returns {object} Computed trip totals, member stats, analytics breakdowns, and settlements.
 */
export function computeTripFinancials(expenses = [], members = [], currencyCode = 'INR') {
  const statsById = {};

  for (const m of members) {
    statsById[m.id] = {
      memberId: m.id,
      name: m.name,
      role: m.role || 'member',
      isActive: m.isActive !== false && !m.leftAt,
      joinedAt: m.joinedAt,
      leftAt: m.leftAt || null,
      paidMinor: 0,
      consumedMinor: 0,
      netMinor: 0,
      paidCount: 0,
      includedCount: 0,
    };
  }

  const ensureMemberStat = (memberId) => {
    if (!statsById[memberId]) {
      statsById[memberId] = {
        memberId,
        name: 'Former Member',
        role: 'member',
        isActive: false,
        joinedAt: null,
        leftAt: null,
        paidMinor: 0,
        consumedMinor: 0,
        netMinor: 0,
        paidCount: 0,
        includedCount: 0,
      };
    }
    return statsById[memberId];
  };

  let totalCostMinor = 0;
  let fixedUpfrontMinor = 0;
  let onTripMinor = 0;

  const categoryTotals = {};
  for (const cat of EXPENSE_CATEGORIES) {
    categoryTotals[cat.id] = { category: cat.id, label: cat.label, color: cat.color, amountMinor: 0, count: 0 };
  }

  const dailyMap = {};
  const resolvedExpenses = [];

  for (const expense of expenses) {
    const { totalMinor, sharesByMember } = resolveExpenseShares(expense, members, currencyCode);
    if (totalMinor <= 0) continue;

    totalCostMinor += totalMinor;
    if (expense.isFixedUpfront) {
      fixedUpfrontMinor += totalMinor;
    } else {
      onTripMinor += totalMinor;
    }

    // Credit payer
    if (expense.paidBy) {
      const payerStat = ensureMemberStat(expense.paidBy);
      payerStat.paidMinor += totalMinor;
      payerStat.paidCount += 1;
    }

    // Debit each participant's exact share (skipping self-debt conceptually, while recording consumed share)
    for (const [participantId, shareMinor] of Object.entries(sharesByMember)) {
      const participantStat = ensureMemberStat(participantId);
      participantStat.consumedMinor += shareMinor;
      participantStat.includedCount += 1;
    }

    // Category aggregation
    const catKey = categoryTotals[expense.category] ? expense.category : 'other';
    categoryTotals[catKey].amountMinor += totalMinor;
    categoryTotals[catKey].count += 1;

    // Daily trend aggregation
    const dayKey = toDateKey(expense.date) || 'Undated';
    if (!dailyMap[dayKey]) {
      dailyMap[dayKey] = { date: dayKey, amountMinor: 0, count: 0 };
    }
    dailyMap[dayKey].amountMinor += totalMinor;
    dailyMap[dayKey].count += 1;

    resolvedExpenses.push({
      ...expense,
      totalMinor,
      sharesByMember,
    });
  }

  // Finalize net balances
  const netByMemberMinor = {};
  const memberStats = Object.values(statsById).map((stat) => {
    const netMinor = stat.paidMinor - stat.consumedMinor;
    netByMemberMinor[stat.memberId] = netMinor;
    return {
      ...stat,
      netMinor,
    };
  });

  // Sort category breakdown descending by spend
  const categoryBreakdown = Object.values(categoryTotals)
    .filter((c) => c.amountMinor > 0)
    .sort((a, b) => b.amountMinor - a.amountMinor)
    .map((c) => ({
      ...c,
      amount: fromMinorUnits(c.amountMinor, currencyCode),
      percentage: totalCostMinor > 0 ? Math.round((c.amountMinor / totalCostMinor) * 1000) / 10 : 0,
    }));

  // Sort daily trend chronologically and compute cumulative spend
  let runningCumulativeMinor = 0;
  const dailyTrend = Object.values(dailyMap)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      runningCumulativeMinor += d.amountMinor;
      return {
        ...d,
        amount: fromMinorUnits(d.amountMinor, currencyCode),
        cumulativeMinor: runningCumulativeMinor,
        cumulative: fromMinorUnits(runningCumulativeMinor, currencyCode),
      };
    });

  const settlements = computeMinimalSettlements(netByMemberMinor);

  const perPersonAverageMinor =
    members.length > 0 ? Math.round(totalCostMinor / members.length) : 0;

  return {
    totalCostMinor,
    fixedUpfrontMinor,
    onTripMinor,
    perPersonAverageMinor,
    memberStats,
    netByMemberMinor,
    categoryBreakdown,
    dailyTrend,
    settlements,
    resolvedExpenses,
  };
}
