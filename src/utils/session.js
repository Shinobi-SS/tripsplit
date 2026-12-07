/**
 * Session & Date Helper Utilities
 * -------------------------------
 * Active member identity per trip is stored in sessionStorage so evaluators can
 * open two browser tabs on the same machine as two different users (e.g., Admin
 * in Tab 1, Member in Tab 2) without email/password friction, while keeping
 * recent trip bookmarks in localStorage.
 */

const RECENT_TRIPS_KEY = 'tripsplit:recentTrips:v1';

export function getTabMemberId(tripId) {
  if (!tripId) return null;
  try {
    return sessionStorage.getItem(`tripsplit:member:${tripId}`) || null;
  } catch {
    return null;
  }
}

export function setTabMemberId(tripId, memberId) {
  if (!tripId || !memberId) return;
  try {
    sessionStorage.setItem(`tripsplit:member:${tripId}`, memberId);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearTabMemberId(tripId) {
  if (!tripId) return;
  try {
    sessionStorage.removeItem(`tripsplit:member:${tripId}`);
  } catch {
    // Ignore
  }
}

export function saveCachedMemberPin(tripId, memberId, pin) {
  if (!tripId || !memberId) return;
  try {
    const key = `tripsplit:pin:${tripId}:${memberId}`;
    if (pin) {
      localStorage.setItem(key, String(pin));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export function getCachedMemberPin(tripId, memberId) {
  if (!tripId || !memberId) return '';
  try {
    return localStorage.getItem(`tripsplit:pin:${tripId}:${memberId}`) || '';
  } catch {
    return '';
  }
}

export function getRecentTrips() {
  try {
    const raw = localStorage.getItem(RECENT_TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentTrip(tripSummary) {
  if (!tripSummary?.id) return;
  try {
    const existing = getRecentTrips().filter((t) => t.id !== tripSummary.id);
    const updated = [
      {
        id: tripSummary.id,
        name: tripSummary.name,
        origin: tripSummary.origin,
        destination: tripSummary.destination,
        joinCode: tripSummary.joinCode,
        currency: tripSummary.currency,
        visitedAt: new Date().toISOString(),
      },
      ...existing,
    ].slice(0, 10);
    localStorage.setItem(RECENT_TRIPS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
}

export function removeRecentTrip(tripId) {
  try {
    const filtered = getRecentTrips().filter((t) => t.id !== tripId);
    localStorage.setItem(RECENT_TRIPS_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore
  }
}

/**
 * Format YYYY-MM-DD or ISO datetime string into a compact readable date.
 */
export function formatDisplayDate(value) {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Format ISO datetime or datetime-local string cleanly.
 */
export function formatDisplayDateTime(value) {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Convert an ISO / Date value into an HTML datetime-local string (YYYY-MM-DDTHH:mm).
 */
export function toDateTimeLocalValue(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value))) {
    return value;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

/**
 * Compute human-readable duration between arrivalAt and departureAt strings.
 */
export function computeDurationString(arrivalAt, departureAt) {
  if (!arrivalAt || !departureAt) return '';
  const start = new Date(arrivalAt);
  const end = new Date(departureAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const diffMs = end.getTime() - start.getTime();
  if (diffMs <= 0) return '';

  const totalMinutes = Math.round(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 && days === 0) parts.push(`${mins}m`);
  return parts.join(' ') || '0m';
}

/**
 * Return local YYYY-MM-DD string shifted by `offsetDays` from today.
 */
export function getOffsetDateKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
