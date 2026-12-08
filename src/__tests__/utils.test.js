import { describe, expect, it } from 'vitest';
import { getCityGuide } from '../utils/cityGuides.js';
import { buildExpensesCsv } from '../utils/exportCsv.js';
import {
  computeDurationString,
  formatDisplayDate,
  toDateTimeLocalValue,
} from '../utils/session.js';
import {
  buildTravelerProfiles,
  getTripDayNumber,
  sameCityName,
} from '../utils/journey.js';
import { memberHasFinancialHistory } from '../utils/memberSafety.js';
import { getDefaultEligibleMemberIds } from '../utils/settlement.js';

describe('cityGuides helper', () => {
  it('returns curated highlights for all 5 Rajasthan demo cities', () => {
    for (const city of ['Delhi', 'Jaipur', 'Ajmer', 'Pushkar', 'Udaipur']) {
      const guide = getCityGuide(city);
      expect(guide.isGeneralFallback).toBe(false);
      expect(guide.city).toBe(city);
      expect(guide.mustVisit.length).toBeGreaterThan(0);
      expect(guide.localFood.length).toBeGreaterThan(0);
      expect(guide.travelTip.length).toBeGreaterThan(0);
    }
  });

  it('resolves aliases and comma-qualified city names', () => {
    expect(getCityGuide('New Delhi').city).toBe('Delhi');
    expect(getCityGuide('Jaipur, Rajasthan').city).toBe('Jaipur');
    expect(getCityGuide('Bangalore').city).toBe('Bengaluru');
  });

  it('returns a helpful general fallback checklist for unknown custom stops', () => {
    const custom = getCityGuide('Spiti Hamlet');
    expect(custom.isGeneralFallback).toBe(true);
    expect(custom.city).toBe('Spiti Hamlet');
    expect(custom.mustVisit[0]).toContain('Spiti Hamlet');
    expect(custom.localFood.length).toBeGreaterThan(0);

    const blank = getCityGuide('');
    expect(blank.isGeneralFallback).toBe(true);
    expect(blank.city).toBe('This Stop');
  });
});

describe('CSV export helper', () => {
  it('formats headers, rows, and escapes commas and double quotes per RFC-4180', () => {
    const trip = { name: 'Rajasthan', currency: 'INR' };
    const members = [
      { id: 'm1', name: 'Aman' },
      { id: 'm2', name: 'Riya' },
    ];
    const resolvedExpenses = [
      {
        date: '2026-12-04',
        title: 'Dinner, "Royal" Cafe',
        category: 'food',
        isFixedUpfront: false,
        totalMinor: 120050,
        paidBy: 'm1',
        splitType: 'equal',
        sharesByMember: { m1: 60025, m2: 60025 },
        notes: 'Line 1\nLine 2',
      },
    ];

    const csv = buildExpensesCsv(trip, members, resolvedExpenses);
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe(
      'Date,Title,Category,Fixed Upfront,Currency,Amount,Paid By,Split Type,Participants & Shares,Notes'
    );
    expect(csv).toContain('"Dinner, ""Royal"" Cafe"');
    expect(csv).toContain('1200.50');
    expect(csv).toContain('Aman: ₹600.25 | Riya: ₹600.25');
    expect(csv).toContain('"Line 1\nLine 2"');
  });
});

describe('Session date & stay duration helpers', () => {
  it('computes multi-day and same-day durations accurately', () => {
    expect(computeDurationString('2026-12-04T10:45', '2026-12-06T09:00')).toBe('1d 22h');
    expect(computeDurationString('2026-12-06T11:30', '2026-12-06T16:00')).toBe('4h 30m');
    expect(computeDurationString('2026-12-06T16:00', '2026-12-06T11:30')).toBe('');
    expect(computeDurationString('', '2026-12-06T11:30')).toBe('');
  });

  it('formats YYYY-MM-DD dates and datetime-local strings safely', () => {
    expect(formatDisplayDate('2026-12-04')).toContain('2026');
    expect(formatDisplayDate('')).toBe('—');
    expect(toDateTimeLocalValue('2026-12-04T09:30')).toBe('2026-12-04T09:30');
    expect(toDateTimeLocalValue('')).toBe('');
  });
});

describe('Journey helpers', () => {
  it('compares normalized city names and computes 1-based trip day numbers', () => {
    expect(sameCityName('Jaipur, Rajasthan', 'jaipur')).toBe(true);
    expect(sameCityName('Delhi', 'Udaipur')).toBe(false);
    expect(getTripDayNumber('2026-12-04', '2026-12-04')).toBe(1);
    expect(getTripDayNumber('2026-12-07', '2026-12-04')).toBe(4);
  });

  it('clamps leaveIndex >= joinIndex in buildTravelerProfiles', () => {
    const stops = [
      { id: 's1', name: 'Delhi' },
      { id: 's2', name: 'Jaipur' },
      { id: 's3', name: 'Udaipur' },
    ];
    const members = [
      { id: 'm1', name: 'Aman', joinStopId: 's3', leaveStopId: 's1' },
    ];
    const profiles = buildTravelerProfiles(members, stops);
    expect(profiles[0].joinIndex).toBe(2);
    expect(profiles[0].leaveIndex).toBe(2);
  });
});

describe('Safe member removal vs leftAt guard', () => {
  const expenses = [
    {
      id: 'e1',
      amountMinor: 90000,
      date: '2026-12-04',
      paidBy: 'm1',
      splitAmong: ['m1', 'm2'],
    },
  ];
  const settlementRecords = [{ id: 'm2__m1', from: 'm2', to: 'm1', settled: false }];

  it('marks a zero-expense member as eligible for hard removal', () => {
    expect(
      memberHasFinancialHistory('m3', {
        expenses,
        settlementRecords,
        financials: {
          memberStats: [
            { memberId: 'm1', paidMinor: 90000, consumedMinor: 45000, paidCount: 1, includedCount: 1 },
            { memberId: 'm2', paidMinor: 0, consumedMinor: 45000, paidCount: 0, includedCount: 1 },
            { memberId: 'm3', paidMinor: 0, consumedMinor: 0, paidCount: 0, includedCount: 0 },
          ],
          settlements: [{ from: 'm2', to: 'm1', amountMinor: 45000 }],
        },
      })
    ).toBe(false);
  });

  it('blocks hard removal for a member with expenses and preserves past splits via leftAt', () => {
    expect(
      memberHasFinancialHistory('m2', {
        expenses,
        settlementRecords,
      })
    ).toBe(true);

    const membersAfterSoftExit = [
      { id: 'm1', name: 'Aman', joinedAt: '2026-12-04T06:00', leftAt: null, isActive: true },
      { id: 'm2', name: 'Riya', joinedAt: '2026-12-04T06:00', leftAt: '2026-12-05T15:00', isActive: false },
    ];
    expect(getDefaultEligibleMemberIds(membersAfterSoftExit, '2026-12-04')).toEqual(['m1', 'm2']);
    expect(getDefaultEligibleMemberIds(membersAfterSoftExit, '2026-12-06')).toEqual(['m1']);
  });
});
