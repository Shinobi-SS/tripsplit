import { TRAVEL_MODE_MAP } from './constants.js';
import { formatMinorCurrency, toDateKey } from './settlement.js';

export const TRAVELER_PALETTE = [
  {
    name: 'Teal',
    hex: '#0d9488',
    pillBg: 'bg-teal-50 border-teal-300 text-teal-900',
    pillActive: 'bg-teal-600 border-teal-600 text-white',
    dotClass: 'bg-teal-600',
  },
  {
    name: 'Amber',
    hex: '#ea580c',
    pillBg: 'bg-orange-50 border-orange-300 text-orange-900',
    pillActive: 'bg-orange-600 border-orange-600 text-white',
    dotClass: 'bg-orange-600',
  },
  {
    name: 'Violet',
    hex: '#7c3aed',
    pillBg: 'bg-violet-50 border-violet-300 text-violet-900',
    pillActive: 'bg-violet-600 border-violet-600 text-white',
    dotClass: 'bg-violet-600',
  },
  {
    name: 'Rose',
    hex: '#e11d48',
    pillBg: 'bg-rose-50 border-rose-300 text-rose-900',
    pillActive: 'bg-rose-600 border-rose-600 text-white',
    dotClass: 'bg-rose-600',
  },
  {
    name: 'Sky',
    hex: '#0284c7',
    pillBg: 'bg-sky-50 border-sky-300 text-sky-900',
    pillActive: 'bg-sky-600 border-sky-600 text-white',
    dotClass: 'bg-sky-600',
  },
  {
    name: 'Emerald',
    hex: '#059669',
    pillBg: 'bg-emerald-50 border-emerald-300 text-emerald-900',
    pillActive: 'bg-emerald-600 border-emerald-600 text-white',
    dotClass: 'bg-emerald-600',
  },
  {
    name: 'Indigo',
    hex: '#4f46e5',
    pillBg: 'bg-indigo-50 border-indigo-300 text-indigo-900',
    pillActive: 'bg-indigo-600 border-indigo-600 text-white',
    dotClass: 'bg-indigo-600',
  },
  {
    name: 'Fuchsia',
    hex: '#c026d3',
    pillBg: 'bg-fuchsia-50 border-fuchsia-300 text-fuchsia-900',
    pillActive: 'bg-fuchsia-600 border-fuchsia-600 text-white',
    dotClass: 'bg-fuchsia-600',
  },
];

export function getTravelerPalette(index) {
  return TRAVELER_PALETTE[index % TRAVELER_PALETTE.length];
}

function normalizeCity(name) {
  return String(name || '')
    .trim()
    .toLowerCase();
}

export function sameCityName(a, b) {
  const na = normalizeCity(a).split(',')[0].trim();
  const nb = normalizeCity(b).split(',')[0].trim();
  return Boolean(na && nb && na === nb);
}

/**
 * Resolve every member's traveler metadata (assigned color, 1-based badge number,
 * effective joinStopIndex, effective leaveStopIndex, homeCity, inbound/outbound modes).
 */
export function buildTravelerProfiles(members = [], stops = []) {
  const stopIndexById = Object.fromEntries(stops.map((s, idx) => [s.id, idx]));
  const lastIdx = Math.max(0, stops.length - 1);

  return members.map((member, idx) => {
    const palette = getTravelerPalette(idx);
    const hasValidJoin = member.joinStopId && stopIndexById[member.joinStopId] !== undefined;
    const hasValidLeave = member.leaveStopId && stopIndexById[member.leaveStopId] !== undefined;

    const joinIndex = hasValidJoin ? stopIndexById[member.joinStopId] : 0;
    let leaveIndex = hasValidLeave ? stopIndexById[member.leaveStopId] : lastIdx;
    if (leaveIndex < joinIndex) {
      leaveIndex = joinIndex;
    }

    const joinStop = stops[joinIndex] || null;
    const leaveStop = stops[leaveIndex] || null;

    return {
      member,
      memberId: member.id,
      name: member.name,
      number: idx + 1,
      palette,
      color: palette.hex,
      homeCity: (member.homeCity || '').trim(),
      joinStopId: joinStop?.id || null,
      leaveStopId: leaveStop?.id || null,
      joinIndex,
      leaveIndex,
      inboundMode: member.inboundMode || 'train',
      outboundMode: member.outboundMode || 'train',
    };
  });
}

/**
 * Compute Day number (1-indexed) relative to trip.startDate.
 */
export function getTripDayNumber(dateValue, startDate) {
  const targetKey = toDateKey(dateValue);
  const startKey = toDateKey(startDate);
  if (!targetKey || !startKey) return null;

  const [ty, tm, td] = targetKey.split('-').map(Number);
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const diffDays = Math.round((targetUtc - startUtc) / (1000 * 60 * 60 * 24));
  return diffDays + 1;
}

/**
 * Generate a chronological Trip Journey Log combining:
 * - Member start / converge events
 * - Shared route leg movements
 * - Member departure / return events
 * - Trip expenses
 */
export function buildJourneyLog({
  trip,
  stops = [],
  members = [],
  expenses = [],
  settlementRecords = [],
}) {
  const profiles = buildTravelerProfiles(members, stops);
  const profileById = Object.fromEntries(profiles.map((p) => [p.memberId, p]));
  const events = [];

  const getDayLabel = (dateVal, fallbackIndex = 1) => {
    const dayNum = getTripDayNumber(dateVal, trip?.startDate);
    if (dayNum && dayNum >= 1) return `Day ${dayNum}`;
    return `Day ${fallbackIndex}`;
  };

  // 1. Stop arrival/leg & member join/leave events along ordered stops
  stops.forEach((stop, stopIdx) => {
    const stopDate = stop.arrivalAt || stop.departureAt || trip?.startDate;
    const stopDateKey = toDateKey(stopDate) || toDateKey(trip?.startDate) || '0000-00-00';
    const dayLabel = getDayLabel(stopDate, stopIdx + 1);

    // Members joining at this stop
    const joiningHere = profiles.filter((p) => p.joinIndex === stopIdx);
    joiningHere.forEach((p, jIdx) => {
      const joinDate = p.member.joinedAt || stopDate;
      const joinDateKey = toDateKey(joinDate) || stopDateKey;
      const joinDayLabel = getDayLabel(joinDate, stopIdx + 1);
      const modeLabel = TRAVEL_MODE_MAP[p.inboundMode]?.label || p.inboundMode;
      const startsAtThisStop = !p.homeCity || sameCityName(p.homeCity, stop.name);

      const text = startsAtThisStop
        ? `started from ${stop.name}`
        : stopIdx === 0
        ? `started from ${p.homeCity} → ${stop.name} (${modeLabel})`
        : `joined group at ${stop.name} from ${p.homeCity} (${modeLabel})`;

      events.push({
        id: `join-${p.memberId}-${stop.id}`,
        kind: 'join',
        category: 'route',
        dateKey: joinDateKey,
        sortTime: `${joinDateKey}T01:${String(jIdx).padStart(2, '0')}:00`,
        dayLabel: joinDayLabel,
        memberIds: [p.memberId],
        primaryProfile: p,
        stopId: stop.id,
        title: text,
        subtitle: stop.notes ? `${stop.name}` : null,
      });
    });

    // Leg travel to next stop
    if (stopIdx < stops.length - 1) {
      const nextStop = stops[stopIdx + 1];
      const legTravelers = profiles.filter(
        (p) => p.joinIndex <= stopIdx && p.leaveIndex >= stopIdx + 1
      );
      if (legTravelers.length > 0) {
        const legDate = stop.departureAt || stop.arrivalAt || trip?.startDate;
        const legDateKey = toDateKey(legDate) || stopDateKey;
        const legDayLabel = getDayLabel(legDate, stopIdx + 1);
        const modeLabel =
          TRAVEL_MODE_MAP[stop.travelModeToNext || 'car/cab']?.label || 'Car / Cab';

        events.push({
          id: `leg-${stop.id}-${nextStop.id}`,
          kind: 'leg',
          category: 'route',
          dateKey: legDateKey,
          sortTime: `${legDateKey}T08:${String(stopIdx).padStart(2, '0')}:00`,
          dayLabel: legDayLabel,
          memberIds: legTravelers.map((p) => p.memberId),
          profiles: legTravelers,
          stopId: stop.id,
          title: `Group traveled ${stop.name} → ${nextStop.name} (${modeLabel})`,
          subtitle: `${legTravelers.map((p) => p.name).join(', ')}`,
        });
      }
    }

    // Members leaving at this stop (either early leaver or returning homeCity != stop.name)
    const leavingHere = profiles.filter((p) => p.leaveIndex === stopIdx);
    leavingHere.forEach((p, lIdx) => {
      const isEarlyLeaver = stopIdx < stops.length - 1 || Boolean(p.member.leftAt);
      const returnsToOtherCity = p.homeCity && !sameCityName(p.homeCity, stop.name);
      if (!isEarlyLeaver && !returnsToOtherCity) return;

      const leaveDate = p.member.leftAt || stop.departureAt || trip?.endDate || stopDate;
      const leaveDateKey = toDateKey(leaveDate) || stopDateKey;
      const leaveDayLabel = getDayLabel(leaveDate, stopIdx + 1);
      const modeLabel = TRAVEL_MODE_MAP[p.outboundMode]?.label || p.outboundMode;

      const text = returnsToOtherCity
        ? `departed ${stop.name} → ${p.homeCity} (${modeLabel})`
        : `left the group at ${stop.name}`;

      events.push({
        id: `leave-${p.memberId}-${stop.id}`,
        kind: 'leave',
        category: 'route',
        dateKey: leaveDateKey,
        sortTime: `${leaveDateKey}T20:${String(lIdx).padStart(2, '0')}:00`,
        dayLabel: leaveDayLabel,
        memberIds: [p.memberId],
        primaryProfile: p,
        stopId: stop.id,
        title: text,
        subtitle: null,
      });
    });
  });

  // 2. Expense events
  expenses.forEach((exp, eIdx) => {
    const payerProfile = profileById[exp.paidBy] || null;
    const expDateKey = toDateKey(exp.date) || toDateKey(trip?.startDate) || '0000-00-00';
    const dayLabel = getDayLabel(exp.date, 1);
    const amountMinor =
      Number.isInteger(exp.amountMinor) && exp.amountMinor >= 0
        ? exp.amountMinor
        : Math.round((Number(exp.amount) || 0) * 100);
    const formattedAmount = formatMinorCurrency(amountMinor, trip?.currency || 'INR');
    const participantIds = Array.isArray(exp.splitAmong) ? exp.splitAmong : [];
    const involvedIds = [...new Set([exp.paidBy, ...participantIds].filter(Boolean))];

    events.push({
      id: `exp-${exp.id}`,
      kind: 'expense',
      category: 'expense',
      dateKey: expDateKey,
      sortTime: `${expDateKey}T14:${String(eIdx % 60).padStart(2, '0')}:00`,
      dayLabel,
      memberIds: involvedIds,
      primaryProfile: payerProfile,
      title: `paid ${formattedAmount} for ${exp.title}`,
      subtitle: `${participantIds.length} in split${
        exp.isFixedUpfront ? ' · Fixed upfront' : ''
      }`,
    });
  });

  // 3. Confirmed Settlement events
  settlementRecords.forEach((rec, sIdx) => {
    if (!rec.settled) return;
    const fromProfile = profileById[rec.from];
    const toProfile = profileById[rec.to];
    const confirmerProfile =
      (rec.settledById && profileById[rec.settledById]) ||
      profiles.find((p) => p.name === rec.settledBy) ||
      toProfile ||
      null;
    const confirmerName =
      (rec.settledBy && (profileById[rec.settledBy]?.name || rec.settledBy)) ||
      confirmerProfile?.name ||
      'Admin';

    const settledDateKey =
      toDateKey(rec.settledAt) || toDateKey(trip?.endDate) || toDateKey(trip?.startDate) || '0000-00-00';
    const dayLabel = getDayLabel(rec.settledAt || trip?.endDate, 1);
    const formattedAmount = formatMinorCurrency(
      rec.amountMinor || 0,
      trip?.currency || 'INR'
    );
    const fromName = fromProfile?.name || 'Member';
    const toName = toProfile?.name || 'Member';

    events.push({
      id: `settlement-${rec.id}`,
      kind: 'settlement',
      category: 'expense',
      dateKey: settledDateKey,
      sortTime: `${settledDateKey}T22:${String(sIdx % 60).padStart(2, '0')}:00`,
      dayLabel,
      memberIds: [...new Set([rec.from, rec.to, rec.settledById].filter(Boolean))],
      primaryProfile: confirmerProfile,
      title: `settled ${fromName} → ${toName} (${formattedAmount})`,
      subtitle: `Confirmed by ${confirmerName}`,
    });
  });

  // Sort chronologically
  events.sort((a, b) => a.sortTime.localeCompare(b.sortTime));
  return { profiles, events };
}
