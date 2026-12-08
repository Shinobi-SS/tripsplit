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
