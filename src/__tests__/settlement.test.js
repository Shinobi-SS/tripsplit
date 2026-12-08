import { describe, expect, it } from 'vitest';
import {
  computeMinimalSettlements,
  computeTripFinancials,
  formatMinorCurrency,
  fromMinorUnits,
  getDefaultEligibleMemberIds,
  isMemberActiveOnDate,
  resolveExpenseShares,
  splitEqualMinorUnits,
  toMinorUnits,
  validateExactSplitMinor,
} from '../utils/settlement.js';

describe('Currency minor-unit helpers', () => {
  it('converts major units to integer minor units without floating-point drift', () => {
    expect(toMinorUnits(19.99, 'INR')).toBe(1999);
    expect(toMinorUnits('1250.5', 'INR')).toBe(125050);
    expect(toMinorUnits(4500, 'JPY')).toBe(4500);
    expect(toMinorUnits('not-a-number', 'INR')).toBe(0);
    expect(fromMinorUnits(1999, 'INR')).toBe(19.99);
    expect(fromMinorUnits(4500, 'JPY')).toBe(4500);
  });

  it('formats minor currency values cleanly with signs', () => {
    expect(formatMinorCurrency(490000, 'INR', { showSign: true })).toBe('+₹4,900');
    expect(formatMinorCurrency(-170000, 'INR')).toBe('-₹1,700');
    expect(formatMinorCurrency(3334, 'INR')).toBe('₹33.34');
  });
});

describe('Equal split & uneven paise rounding', () => {
  it('splits ₹100 (10000 paise) across 3 members as ₹33.34 + ₹33.33 + ₹33.33 summing to exact total', () => {
    const shares = splitEqualMinorUnits(10000, ['u3', 'u1', 'u2']);
    expect(shares).toEqual({
      u1: 3334,
      u2: 3333,
      u3: 3333,
    });
    const sum = Object.values(shares).reduce((acc, v) => acc + v, 0);
    expect(sum).toBe(10000);
  });

  it('distributes arbitrary remainders deterministically and deduplicates participant IDs', () => {
    const shares = splitEqualMinorUnits(1003, ['m3', 'm1', 'm2', 'm1', 'm4', 'm5']);
    expect(shares).toEqual({
      m1: 201,
      m2: 201,
      m3: 201,
      m4: 200,
      m5: 200,
    });
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBe(1003);
  });

  it('returns empty shares for empty participants or non-positive totals', () => {
    expect(splitEqualMinorUnits(10000, [])).toEqual({});
    expect(splitEqualMinorUnits(0, ['u1', 'u2'])).toEqual({});
    expect(splitEqualMinorUnits(-500, ['u1', 'u2'])).toEqual({});
  });
});

describe('Exact split validation', () => {
  it('validates exact total match, shortfall, and excess', () => {
    expect(validateExactSplitMinor(50000, { a: 20000, b: 30000 })).toEqual({
      isValid: true,
      assignedMinor: 50000,
      remainingMinor: 0,
    });

    expect(validateExactSplitMinor(50000, { a: 20000, b: 29999 })).toEqual({
      isValid: false,
      assignedMinor: 49999,
      remainingMinor: 1,
    });

    expect(validateExactSplitMinor(50000, { a: 30000, b: 25000 })).toEqual({
      isValid: false,
      assignedMinor: 55000,
      remainingMinor: -5000,
    });

    expect(validateExactSplitMinor(0, { a: 0 }).isValid).toBe(false);
  });
});

describe('Late-joiner (joinedAt) and early-leaver (leftAt) eligibility', () => {
  const members = [
    { id: 'aman', name: 'Aman', role: 'admin', joinedAt: '2026-12-01T06:00', leftAt: null, isActive: true },
    { id: 'riya', name: 'Riya', role: 'member', joinedAt: '2026-12-01T06:00', leftAt: null, isActive: true },
    { id: 'karan', name: 'Karan', role: 'member', joinedAt: '2026-12-01T06:00', leftAt: '2026-12-05T18:00', isActive: false },
    { id: 'neha', name: 'Neha', role: 'member', joinedAt: '2026-12-04T09:30', leftAt: null, isActive: true },
  ];

  it('excludes late joiner before joinedAt date and includes from joinedAt onward', () => {
    expect(isMemberActiveOnDate(members[3], '2026-12-03')).toBe(false);
    expect(isMemberActiveOnDate(members[3], '2026-12-04')).toBe(true);
    expect(getDefaultEligibleMemberIds(members, '2026-12-02')).toEqual(['aman', 'riya', 'karan']);
    expect(getDefaultEligibleMemberIds(members, '2026-12-04')).toEqual(['aman', 'riya', 'karan', 'neha']);
  });

  it('includes early leaver up to leftAt date and excludes after leftAt date', () => {
    expect(isMemberActiveOnDate(members[2], '2026-12-05')).toBe(true);
    expect(isMemberActiveOnDate(members[2], '2026-12-06')).toBe(false);
    expect(getDefaultEligibleMemberIds(members, '2026-12-06')).toEqual(['aman', 'riya', 'neha']);
  });

  it('respects Admin manual override when splitAmong explicitly includes a late joiner', () => {
    const resolved = resolveExpenseShares(
      {
        id: 'exp-override',
        amountMinor: 120000,
        date: '2026-12-01',
        paidBy: 'aman',
        splitType: 'equal',
        splitAmong: ['aman', 'riya', 'karan', 'neha'],
      },
      members,
      'INR'
    );
    expect(resolved.sharesByMember).toEqual({
      aman: 30000,
      riya: 30000,
      karan: 30000,
      neha: 30000,
    });
  });
});

describe('Payer share exclusion & financial aggregation', () => {
  const members = [
    { id: 'aman', name: 'Aman', joinedAt: '2026-12-01', leftAt: null, isActive: true },
    { id: 'riya', name: 'Riya', joinedAt: '2026-12-01', leftAt: null, isActive: true },
    { id: 'karan', name: 'Karan', joinedAt: '2026-12-01', leftAt: null, isActive: true },
  ];

  it('subtracts payer own share so payer is only owed the remainder', () => {
    const fin = computeTripFinancials(
      [
        {
          id: 'e1',
          title: 'Lunch',
          amountMinor: 90000,
          category: 'food',
          date: '2026-12-01',
          paidBy: 'aman',
          splitType: 'equal',
          splitAmong: ['aman', 'riya', 'karan'],
        },
      ],
      members,
      'INR'
    );

    expect(fin.netByMemberMinor).toEqual({
      aman: 60000,
      riya: -30000,
      karan: -30000,
    });
    expect(fin.settlements).toEqual([
      { from: 'karan', to: 'aman', amountMinor: 30000 },
      { from: 'riya', to: 'aman', amountMinor: 30000 },
    ]);
  });

  it('credits 100% of expense to payer when payer is excluded from splitAmong', () => {
    const fin = computeTripFinancials(
      [
        {
          id: 'e2',
          title: 'Cab for Riya & Karan',
          amountMinor: 50000,
          category: 'transport',
          date: '2026-12-01',
          paidBy: 'aman',
          splitType: 'equal',
          splitAmong: ['riya', 'karan'],
        },
      ],
      members,
      'INR'
    );

    expect(fin.netByMemberMinor).toEqual({
      aman: 50000,
      riya: -25000,
      karan: -25000,
    });
  });

  it('handles empty expenses and balanced spends cleanly', () => {
    const emptyFin = computeTripFinancials([], members, 'INR');
    expect(emptyFin.totalCostMinor).toBe(0);
    expect(emptyFin.perPersonAverageMinor).toBe(0);
    expect(emptyFin.settlements).toEqual([]);
    expect(emptyFin.netByMemberMinor).toEqual({ aman: 0, riya: 0, karan: 0 });
  });
});

describe('Circular debt collapse & <= n - 1 bound', () => {
  it('collapses a balanced A -> B -> C -> A cycle to zero transfers', () => {
    const members = [
      { id: 'a', name: 'A', joinedAt: '2026-12-01' },
      { id: 'b', name: 'B', joinedAt: '2026-12-01' },
      { id: 'c', name: 'C', joinedAt: '2026-12-01' },
    ];
    // A pays 100 for B, B pays 100 for C, C pays 100 for A
    const fin = computeTripFinancials(
      [
        { id: '1', amountMinor: 10000, paidBy: 'a', date: '2026-12-01', splitAmong: ['b'] },
        { id: '2', amountMinor: 10000, paidBy: 'b', date: '2026-12-01', splitAmong: ['c'] },
        { id: '3', amountMinor: 10000, paidBy: 'c', date: '2026-12-01', splitAmong: ['a'] },
      ],
      members,
      'INR'
    );

    expect(fin.netByMemberMinor).toEqual({ a: 0, b: 0, c: 0 });
    expect(fin.settlements).toEqual([]);
  });

  it('respects <= n - 1 transfers and settles every non-zero balance exactly', () => {
    const balances = {
      u1: 45000,
      u2: 25000,
      u3: -30000,
      u4: -25000,
      u5: -15000,
    };
    const transfers = computeMinimalSettlements(balances);
    const nonZeroCount = Object.values(balances).filter((v) => v !== 0).length;

    expect(transfers.length).toBeLessThanOrEqual(nonZeroCount - 1);

    // Apply transfers and verify every balance becomes 0
    const settled = { ...balances };
    for (const tx of transfers) {
      settled[tx.from] += tx.amountMinor;
      settled[tx.to] -= tx.amountMinor;
    }
    expect(settled).toEqual({ u1: 0, u2: 0, u3: 0, u4: 0, u5: 0 });
  });
});

describe('Rajasthan demo trip totals', () => {
  it('computes +₹4,900 / -₹1,700 / -₹2,900 / -₹300 net balances and 3 transfers', () => {
    const demoMembers = [
      { id: 'aman', name: 'Aman', role: 'admin', joinedAt: '2026-12-04T06:00', leftAt: null, isActive: true },
      { id: 'riya', name: 'Riya', role: 'member', joinedAt: '2026-12-04T06:00', leftAt: null, isActive: true },
      { id: 'karan', name: 'Karan', role: 'member', joinedAt: '2026-12-04T06:00', leftAt: null, isActive: true },
      { id: 'neha', name: 'Neha', role: 'member', joinedAt: '2026-12-07T09:30', leftAt: null, isActive: true },
    ];

    const demoExpenses = [
      {
        id: 'e1',
        title: 'Jaipur Heritage Hotel (Fixed Booking)',
        amountMinor: toMinorUnits(9000, 'INR'),
        category: 'stay',
        date: '2026-12-04',
        paidBy: 'aman',
        isFixedUpfront: true,
        splitType: 'equal',
        splitAmong: ['aman', 'riya', 'karan'],
      },
      {
        id: 'e2',
        title: 'Day 2 Chokhi Dhani Group Dinner',
        amountMinor: toMinorUnits(2400, 'INR'),
        category: 'food',
        date: '2026-12-05',
        paidBy: 'riya',
        isFixedUpfront: false,
        splitType: 'equal',
        splitAmong: ['aman', 'riya', 'karan'],
      },
      {
        id: 'e3',
        title: 'Pushkar Sunset Scooters & Fuel',
        amountMinor: toMinorUnits(1200, 'INR'),
        category: 'transport',
        date: '2026-12-07',
        paidBy: 'karan',
        isFixedUpfront: false,
        splitType: 'equal',
        splitAmong: ['aman', 'riya', 'karan', 'neha'],
      },
    ];

    const fin = computeTripFinancials(demoExpenses, demoMembers, 'INR');
    expect(fin.totalCostMinor).toBe(1260000);
    expect(fin.fixedUpfrontMinor).toBe(900000);
    expect(fin.netByMemberMinor).toEqual({
      aman: 490000,
      riya: -170000,
      karan: -290000,
      neha: -30000,
    });
    expect(fin.settlements).toEqual([
      { from: 'karan', to: 'aman', amountMinor: 290000 },
      { from: 'riya', to: 'aman', amountMinor: 170000 },
      { from: 'neha', to: 'aman', amountMinor: 30000 },
    ]);
  });
});
