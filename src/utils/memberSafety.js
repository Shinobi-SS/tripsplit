/**
 * Determine whether a member has any financial history in the trip
 * (payer or participant in any expense, or referenced in any settlement).
 *
 * Members with zero financial history can be safely hard-removed; members with
 * any financial history must be soft-exited via `leftAt` so historical splits
 * and balances stay intact.
 *
 * @param {string} memberId - Target member document ID.
 * @param {{ expenses?: Array<object>, settlementRecords?: Array<object>, financials?: object|null }} [context] - Trip financial records.
 * @returns {boolean} True when the member has any expense or settlement history.
 */
export function memberHasFinancialHistory(
  memberId,
  { expenses = [], settlementRecords = [], financials = null } = {}
) {
  if (!memberId) return false;

  const expenseList =
    Array.isArray(expenses) && expenses.length > 0
      ? expenses
      : financials?.resolvedExpenses || [];

  for (const exp of expenseList) {
    if (!exp) continue;
    if (exp.paidBy === memberId) return true;
    if (Array.isArray(exp.splitAmong) && exp.splitAmong.includes(memberId)) {
      return true;
    }
    if (
      exp.exactSharesMinor &&
      Object.prototype.hasOwnProperty.call(exp.exactSharesMinor, memberId) &&
      Number(exp.exactSharesMinor[memberId]) > 0
    ) {
      return true;
    }
    if (
      exp.sharesByMember &&
      Object.prototype.hasOwnProperty.call(exp.sharesByMember, memberId) &&
      Number(exp.sharesByMember[memberId]) > 0
    ) {
      return true;
    }
  }

  for (const rec of settlementRecords || []) {
    if (!rec) continue;
    if (
      rec.from === memberId ||
      rec.to === memberId ||
      rec.settledById === memberId
    ) {
      return true;
    }
  }

  for (const tx of financials?.settlements || []) {
    if (tx && (tx.from === memberId || tx.to === memberId)) {
      return true;
    }
  }

  const stat = financials?.memberStats?.find((s) => s.memberId === memberId);
  if (
    stat &&
    (stat.paidMinor > 0 ||
      stat.consumedMinor > 0 ||
      stat.paidCount > 0 ||
      stat.includedCount > 0)
  ) {
    return true;
  }

  return false;
}
