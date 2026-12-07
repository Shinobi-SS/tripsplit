import { CATEGORY_MAP } from './constants.js';
import { formatMinorCurrency, fromMinorUnits } from './settlement.js';

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildExpensesCsv(trip, members = [], resolvedExpenses = []) {
  const memberLookup = Object.fromEntries(members.map((m) => [m.id, m]));
  const headers = [
    'Date',
    'Title',
    'Category',
    'Fixed Upfront',
    'Currency',
    'Amount',
    'Paid By',
    'Split Type',
    'Participants & Shares',
    'Notes',
  ];

  const rows = resolvedExpenses.map((exp) => {
    const payerName = memberLookup[exp.paidBy]?.name || 'Member';
    const catLabel = CATEGORY_MAP[exp.category]?.label || exp.category || 'Other';
    const sharesSummary = Object.entries(exp.sharesByMember || {})
      .map(([memberId, shareMinor]) => {
        const name = memberLookup[memberId]?.name || 'Member';
        return `${name}: ${formatMinorCurrency(shareMinor, trip.currency)}`;
      })
      .join(' | ');

    return [
      exp.date || '',
      exp.title || '',
      catLabel,
      exp.isFixedUpfront ? 'Yes' : 'No',
      trip.currency || 'INR',
      fromMinorUnits(exp.totalMinor, trip.currency).toFixed(
        trip.currency === 'JPY' ? 0 : 2
      ),
      payerName,
      exp.splitType === 'exact' ? 'Exact' : 'Equal',
      sharesSummary,
      exp.notes || '',
    ].map(escapeCsvCell);
  });

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join(
    '\r\n'
  );
}

export function downloadExpensesCsv(trip, members, resolvedExpenses) {
  const csvBody = buildExpensesCsv(trip, members, resolvedExpenses);
  const blob = new Blob(['\uFEFF' + csvBody], {
    type: 'text/csv;charset=utf-8;',
  });
  const slug = String(trip.name || 'tripsplit')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const filename = `${slug || 'tripsplit'}-expenses.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
