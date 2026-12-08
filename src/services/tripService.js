import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase.js';
import { getOffsetDateKey } from '../utils/session.js';
import { splitEqualMinorUnits, toMinorUnits } from '../utils/settlement.js';

const JOIN_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function ensureDb() {
  if (!db) {
    throw new Error(
      'Firebase Firestore is not configured. Please fill in your VITE_FIREBASE_* values in .env.local.'
    );
  }
  return db;
}

/**
 * Generate a random human-friendly trip join code excluding ambiguous characters.
 *
 * @param {number} [length=6] - Number of characters in the join code.
 * @returns {string} Generated uppercase join code.
 */
export function generateJoinCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += JOIN_CODE_CHARS[Math.floor(Math.random() * JOIN_CODE_CHARS.length)];
  }
  return code;
}

function addDaysToDateKey(dateKey, offsetDays) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || '').trim());
  if (!match) return '';
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  dt.setDate(dt.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function diffDaysBetweenKeys(startKey, endKey) {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(startKey || '').trim());
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(endKey || '').trim());
  if (!m1 || !m2) return 0;
  const u1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const u2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.max(0, Math.round((u2 - u1) / (1000 * 60 * 60 * 24)));
}

/**
 * Create a new trip with initial Admin member and all ordered Route Stops atomically.
 *
 * @param {object} params - Trip creation parameters.
 * @returns {Promise<{ tripId: string, memberId: string, joinCode: string, origin: string, destination: string }>} Created trip identifiers.
 */
export async function createTrip({
  name,
  origin,
  destination,
  stops = [],
  defaultTravelMode = 'train',
  startDate,
  endDate,
  currency,
  creatorName,
  adminPin = '',
}) {
  const firestore = ensureDb();
  const nowIso = new Date().toISOString();
  const joinCode = generateJoinCode(6);

  const rawCities = [
    origin,
    ...(Array.isArray(stops) && stops.length > 0 ? stops : [destination]),
  ]
    .map((c) => String(c || '').trim())
    .filter(Boolean);

  // Deduplicate consecutive identical cities while preserving order
  const orderedCities = rawCities.filter(
    (city, idx) => idx === 0 || city.toLowerCase() !== rawCities[idx - 1].toLowerCase()
  );

  const originCity = orderedCities[0] || String(origin || '').trim();
  const finalDestination =
    orderedCities[orderedCities.length - 1] || String(destination || '').trim();

  const tripRef = doc(collection(firestore, 'trips'));
  const adminMemberRef = doc(collection(firestore, 'trips', tripRef.id, 'members'));
  const stopsCollection = collection(firestore, 'trips', tripRef.id, 'stops');
  const stopRefs = orderedCities.map(() => doc(stopsCollection));

  const batch = writeBatch(firestore);

  batch.set(tripRef, {
    name: name.trim(),
    origin: originCity,
    destination: finalDestination,
    startDate,
    endDate,
    currency: currency || 'INR',
    joinCode,
    status: 'active',
    isDemo: false,
    createdAt: nowIso,
    closedAt: null,
  });

  const firstStopRef = stopRefs[0];
  const lastStopRef = stopRefs[stopRefs.length - 1];

  batch.set(adminMemberRef, {
    name: creatorName.trim(),
    role: 'admin',
    pin: adminPin ? String(adminPin).trim() : '',
    joinedAt: startDate ? `${startDate}T09:00` : nowIso,
    leftAt: null,
    isActive: true,
    homeCity: originCity,
    joinStopId: firstStopRef?.id || null,
    leaveStopId: lastStopRef?.id || null,
    inboundMode: defaultTravelMode || 'train',
    outboundMode: defaultTravelMode || 'train',
    createdAt: nowIso,
  });

  const totalSpanDays = diffDaysBetweenKeys(startDate, endDate);
  const stopCount = orderedCities.length;

  orderedCities.forEach((cityName, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === stopCount - 1 && stopCount > 1;
    const dayOffset =
      stopCount > 1 ? Math.round((idx * totalSpanDays) / (stopCount - 1)) : 0;
    const stopDateKey = startDate ? addDaysToDateKey(startDate, dayOffset) : '';
    const nextDayOffset =
      stopCount > 1 && idx < stopCount - 1
        ? Math.round(((idx + 1) * totalSpanDays) / (stopCount - 1))
        : dayOffset;
    const departDateKey =
      startDate && nextDayOffset > dayOffset
        ? addDaysToDateKey(startDate, nextDayOffset)
        : stopDateKey;

    const arrivalAt = stopDateKey
      ? `${stopDateKey}T${isFirst ? '08:00' : isLast ? '12:00' : '11:00'}`
      : '';
    const departureAt = departDateKey
      ? `${departDateKey}T${isFirst ? '09:00' : isLast ? '18:00' : '16:00'}`
      : '';

    const duration = isFirst
      ? 'Start'
      : isLast
      ? 'Final stop'
      : nextDayOffset > dayOffset
      ? `${nextDayOffset - dayOffset}d 5h`
      : '5h';

    const notes = isFirst
      ? 'Trip origin & departure point'
      : isLast
      ? 'Main destination'
      : `Stop #${idx + 1} along route`;

    batch.set(stopRefs[idx], {
      name: cityName,
      order: (idx + 1) * 1000,
      arrivalAt,
      departureAt,
      duration,
      notes,
      travelModeToNext: defaultTravelMode || 'train',
      createdAt: nowIso,
    });
  });

  await batch.commit();

  return {
    tripId: tripRef.id,
    memberId: adminMemberRef.id,
    joinCode,
    origin: originCity,
    destination: finalDestination,
  };
}

/**
 * Look up a trip by its 6-character join code.
 *
 * @param {string} rawCode - User-entered join code.
 * @returns {Promise<object|null>} Matching trip document or null.
 */
export async function findTripByJoinCode(rawCode) {
  const firestore = ensureDb();
  const normalized = String(rawCode || '')
    .trim()
    .toUpperCase();
  if (!normalized) return null;

  const q = query(
    collection(firestore, 'trips'),
    where('joinCode', '==', normalized)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const first = snap.docs[0];
  return { id: first.id, ...first.data() };
}

/**
 * Fetch a single trip document once.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @returns {Promise<object|null>} Trip document or null if not found.
 */
export async function getTripById(tripId) {
  const firestore = ensureDb();
  const snap = await getDoc(doc(firestore, 'trips', tripId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

/**
 * Add a new member to a trip (records exact joinedAt timestamp).
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {{ name: string, role?: string, joinedAt?: string, pin?: string }} memberInput - New member profile fields.
 * @returns {Promise<string>} Created member document ID.
 */
export async function joinTripAsNewMember(tripId, { name, role = 'member', joinedAt, pin = '' }) {
  const firestore = ensureDb();
  const nowIso = new Date().toISOString();
  const memberRef = await addDoc(collection(firestore, 'trips', tripId, 'members'), {
    name: name.trim(),
    role,
    pin: pin ? String(pin).trim() : '',
    joinedAt: joinedAt || nowIso,
    leftAt: null,
    isActive: true,
    createdAt: nowIso,
  });
  return memberRef.id;
}

/**
 * Mark a member as Left/Inactive with an exact leftAt timestamp.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} memberId - Member document ID.
 * @param {string} [leftAtValue] - ISO or datetime-local departure timestamp.
 * @returns {Promise<void>}
 */
export async function markMemberLeft(tripId, memberId, leftAtValue) {
  const firestore = ensureDb();
  await updateDoc(doc(firestore, 'trips', tripId, 'members', memberId), {
    isActive: false,
    leftAt: leftAtValue || new Date().toISOString(),
  });
}

/**
 * Reactivate a previously departed member and clear their leftAt timestamp.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} memberId - Member document ID.
 * @returns {Promise<void>}
 */
export async function reactivateMember(tripId, memberId) {
  const firestore = ensureDb();
  await updateDoc(doc(firestore, 'trips', tripId, 'members', memberId), {
    isActive: true,
    leftAt: null,
  });
}

/**
 * Update specific fields on a trip member document.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} memberId - Member document ID.
 * @param {object} updates - Partial member field updates.
 * @returns {Promise<void>}
 */
export async function updateMemberDetails(tripId, memberId, updates) {
  const firestore = ensureDb();
  await updateDoc(doc(firestore, 'trips', tripId, 'members', memberId), updates);
}

/**
 * Hard-delete a member document (only safe when member has zero financial history).
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} memberId - Member document ID to delete.
 * @returns {Promise<void>}
 */
export async function removeMember(tripId, memberId) {
  const firestore = ensureDb();
  await deleteDoc(doc(firestore, 'trips', tripId, 'members', memberId));
}

/**
 * Restore a previously deleted member document with its original ID (for Undo).
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} memberId - Original member document ID.
 * @param {object} memberData - Previously saved member document fields.
 * @returns {Promise<void>}
 */
export async function restoreMember(tripId, memberId, memberData) {
  const firestore = ensureDb();
  await setDoc(doc(firestore, 'trips', tripId, 'members', memberId), memberData);
}

/**
 * Atomically update journey fields (`homeCity`, `joinStopId`, `leaveStopId`, `inboundMode`, `outboundMode`)
 * across one or more members without overwriting unrelated member, stop, or expense fields.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {Array<{ memberId: string, data: object }>} [journeyUpdates=[]] - Member journey updates.
 * @returns {Promise<void>}
 */
export async function updateMemberJourneysBatch(tripId, journeyUpdates = []) {
  const firestore = ensureDb();
  const batch = writeBatch(firestore);
  journeyUpdates.forEach(({ memberId, data }) => {
    batch.update(doc(firestore, 'trips', tripId, 'members', memberId), data);
  });
  await batch.commit();
}

/**
 * Close or reopen a trip.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {'active'|'closed'} status - Next lifecycle status.
 * @returns {Promise<void>}
 */
export async function setTripStatus(tripId, status) {
  const firestore = ensureDb();
  await updateDoc(doc(firestore, 'trips', tripId), {
    status,
    closedAt: status === 'closed' ? new Date().toISOString() : null,
  });
}

/**
 * Insert a new stop directly between two existing stops (or at start/end),
 * reindexing stop `order` values atomically via writeBatch to avoid concurrent collisions.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {Array<object>} currentOrderedStops - Existing ordered stops.
 * @param {number} insertIndex - Target index for the new stop.
 * @param {object} stopPayload - New stop details.
 * @returns {Promise<string>} Created stop document ID.
 */
export async function insertStopAt(tripId, currentOrderedStops, insertIndex, stopPayload) {
  const firestore = ensureDb();
  const nowIso = new Date().toISOString();
  const newStopRef = doc(collection(firestore, 'trips', tripId, 'stops'));

  const newStopEntry = {
    id: newStopRef.id,
    isNew: true,
    name: stopPayload.name.trim(),
    arrivalAt: stopPayload.arrivalAt || '',
    departureAt: stopPayload.departureAt || '',
    duration: stopPayload.duration || '',
    notes: stopPayload.notes || '',
    travelModeToNext: stopPayload.travelModeToNext || 'car/cab',
    createdAt: nowIso,
  };

  const nextList = [...currentOrderedStops];
  nextList.splice(insertIndex, 0, newStopEntry);

  const batch = writeBatch(firestore);
  nextList.forEach((stop, idx) => {
    const order = (idx + 1) * 1000;
    if (stop.isNew) {
      const { id: _id, isNew: _isNew, ...fields } = stop;
      batch.set(newStopRef, { ...fields, order });
    } else {
      batch.update(doc(firestore, 'trips', tripId, 'stops', stop.id), { order });
    }
  });

  await batch.commit();
  return newStopRef.id;
}

/**
 * Update a stop's details atomically.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} stopId - Stop document ID.
 * @param {object} updates - Partial stop field updates.
 * @returns {Promise<void>}
 */
export async function updateStop(tripId, stopId, updates) {
  const firestore = ensureDb();
  await updateDoc(doc(firestore, 'trips', tripId, 'stops', stopId), updates);
}

/**
 * Update the travel mode for the leg leaving `stopId` toward the next stop.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} stopId - Stop document ID.
 * @param {string} travelModeToNext - Travel mode identifier.
 * @returns {Promise<void>}
 */
export async function updateLegTravelMode(tripId, stopId, travelModeToNext) {
  const firestore = ensureDb();
  await updateDoc(doc(firestore, 'trips', tripId, 'stops', stopId), {
    travelModeToNext,
  });
}

/**
 * Delete a stop and compact remaining stop orders cleanly in a batch.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {Array<object>} currentOrderedStops - Current ordered stops.
 * @param {string} stopId - Stop document ID to delete.
 * @returns {Promise<void>}
 */
export async function deleteStop(tripId, currentOrderedStops, stopId) {
  const firestore = ensureDb();
  const remaining = currentOrderedStops.filter((s) => s.id !== stopId);
  const batch = writeBatch(firestore);

  batch.delete(doc(firestore, 'trips', tripId, 'stops', stopId));
  remaining.forEach((stop, idx) => {
    batch.update(doc(firestore, 'trips', tripId, 'stops', stop.id), {
      order: (idx + 1) * 1000,
    });
  });

  await batch.commit();
}

/**
 * Reorder a stop from `fromIndex` to `toIndex` using an atomic batch update.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {Array<object>} currentOrderedStops - Current ordered stops.
 * @param {number} fromIndex - Original stop index.
 * @param {number} toIndex - Target stop index.
 * @returns {Promise<void>}
 */
export async function reorderStops(tripId, currentOrderedStops, fromIndex, toIndex) {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= currentOrderedStops.length ||
    toIndex >= currentOrderedStops.length
  ) {
    return;
  }

  const firestore = ensureDb();
  const reordered = [...currentOrderedStops];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(toIndex, 0, moved);

  const batch = writeBatch(firestore);
  reordered.forEach((stop, idx) => {
    batch.update(doc(firestore, 'trips', tripId, 'stops', stop.id), {
      order: (idx + 1) * 1000,
    });
  });

  await batch.commit();
}

/**
 * Add a new expense to the trip's expenses subcollection.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {object} expenseData - Expense fields.
 * @returns {Promise<string>} Created expense document ID.
 */
export async function addExpense(tripId, expenseData) {
  const firestore = ensureDb();
  const nowIso = new Date().toISOString();
  const docRef = await addDoc(collection(firestore, 'trips', tripId, 'expenses'), {
    ...expenseData,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return docRef.id;
}

/**
 * Update an existing expense document.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} expenseId - Expense document ID.
 * @param {object} expenseData - Updated expense fields.
 * @returns {Promise<void>}
 */
export async function updateExpense(tripId, expenseId, expenseData) {
  const firestore = ensureDb();
  await updateDoc(doc(firestore, 'trips', tripId, 'expenses', expenseId), {
    ...expenseData,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Delete an expense document from Firestore.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {string} expenseId - Expense document ID.
 * @returns {Promise<void>}
 */
export async function deleteExpense(tripId, expenseId) {
  const firestore = ensureDb();
  await deleteDoc(doc(firestore, 'trips', tripId, 'expenses', expenseId));
}

/**
 * Item-level Undo helper: restore an expense document with its exact original ID.
 * Used both when undoing an expense deletion and when reverting an expense edit.
 */
export async function restoreExpense(tripId, expenseId, previousExpenseData) {
  const firestore = ensureDb();
  await setDoc(doc(firestore, 'trips', tripId, 'expenses', expenseId), previousExpenseData);
}

/**
 * Item-level Undo helper: restore only the `order` field on stops that still exist,
 * preserving concurrent edits made by other collaborators to stop names/notes/modes.
 */
export async function restoreStopOrdersOnly(tripId, previousOrderEntries) {
  const firestore = ensureDb();
  const snap = await getDocs(collection(firestore, 'trips', tripId, 'stops'));
  const existingIds = new Set(snap.docs.map((d) => d.id));

  const batch = writeBatch(firestore);
  for (const entry of previousOrderEntries) {
    if (existingIds.has(entry.id)) {
      batch.update(doc(firestore, 'trips', tripId, 'stops', entry.id), {
        order: entry.order,
      });
    }
  }
  await batch.commit();
}

/**
 * Item-level Undo helper: delete a recently inserted stop and restore previous stop orders.
 */
export async function removeAddedStopAndRestoreOrders(
  tripId,
  addedStopId,
  previousOrderEntries
) {
  const firestore = ensureDb();
  const snap = await getDocs(collection(firestore, 'trips', tripId, 'stops'));
  const existingIds = new Set(snap.docs.map((d) => d.id));

  const batch = writeBatch(firestore);
  if (existingIds.has(addedStopId)) {
    batch.delete(doc(firestore, 'trips', tripId, 'stops', addedStopId));
  }
  for (const entry of previousOrderEntries) {
    if (existingIds.has(entry.id)) {
      batch.update(doc(firestore, 'trips', tripId, 'stops', entry.id), {
        order: entry.order,
      });
    }
  }
  await batch.commit();
}

/**
 * Item-level Undo helper: re-create a deleted stop with its original ID and restore
 * the previous `order` values on remaining existing stops.
 */
export async function restoreDeletedStopAndOrders(
  tripId,
  deletedStopId,
  deletedStopData,
  previousOrderEntries
) {
  const firestore = ensureDb();
  const snap = await getDocs(collection(firestore, 'trips', tripId, 'stops'));
  const existingIds = new Set(snap.docs.map((d) => d.id));

  const batch = writeBatch(firestore);
  batch.set(doc(firestore, 'trips', tripId, 'stops', deletedStopId), deletedStopData);
  for (const entry of previousOrderEntries) {
    if (entry.id !== deletedStopId && existingIds.has(entry.id)) {
      batch.update(doc(firestore, 'trips', tripId, 'stops', entry.id), {
        order: entry.order,
      });
    }
  }
  await batch.commit();
}

/**
 * Persist a settlement row's settled/pending state to Firestore subcollection `settlements`.
 * Uses deterministic key `${from}__${to}` so concurrent toggles on different transfers never collide.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {{ from: string, to: string, amountMinor: number }} tx - Settlement transfer object.
 * @param {boolean} isSettled - Whether the transfer is confirmed settled.
 * @param {object|string|null} actor - Member or name confirming the settlement.
 * @returns {Promise<void>}
 */
export async function setSettlementStatus(tripId, tx, isSettled, actor) {
  const firestore = ensureDb();
  const key = `${tx.from}__${tx.to}`;
  const actorName = typeof actor === 'object' ? actor?.name || null : actor || null;
  const actorId = typeof actor === 'object' ? actor?.id || null : null;

  await setDoc(doc(firestore, 'trips', tripId, 'settlements', key), {
    from: tx.from,
    to: tx.to,
    amountMinor: tx.amountMinor,
    settled: Boolean(isSettled),
    settledAt: isSettled ? new Date().toISOString() : null,
    settledBy: isSettled ? actorName : null,
    settledById: isSettled ? actorId : null,
  });
}

/**
 * Create a new trip note in `trips/{tripId}/notes`.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {{ text: string, authorName?: string, isPinned?: boolean }} noteInput - Note fields.
 * @returns {Promise<string>} Created note document ID.
 */
export async function addTripNote(tripId, { text, authorName, isPinned = false }) {
  const firestore = ensureDb();
  const nowIso = new Date().toISOString();
  const docRef = await addDoc(collection(firestore, 'trips', tripId, 'notes'), {
    text: String(text || '').trim(),
    authorName: authorName || 'Member',
    isPinned: Boolean(isPinned),
    isCompleted: false,
    completedBy: null,
    completedAt: null,
    createdAt: nowIso,
  });
  return docRef.id;
}

export async function updateTripNote(tripId, noteId, updates) {
  const firestore = ensureDb();
  await updateDoc(doc(firestore, 'trips', tripId, 'notes', noteId), updates);
}

export async function deleteTripNote(tripId, noteId) {
  const firestore = ensureDb();
  await deleteDoc(doc(firestore, 'trips', tripId, 'notes', noteId));
}

export async function restoreTripNote(tripId, noteId, noteData) {
  const firestore = ensureDb();
  await setDoc(doc(firestore, 'trips', tripId, 'notes', noteId), noteData);
}

/**
 * Subscribe to real-time updates for a trip and its members, stops, expenses, settlements, and notes subcollections.
 *
 * @param {string} tripId - Firestore trip document ID.
 * @param {object} callbacks - Listener callbacks (`onTrip`, `onMembers`, `onStops`, `onExpenses`, `onSettlements`, `onNotes`, `onError`).
 * @returns {() => void} Unsubscribe cleanup function.
 */
export function subscribeToTripWorkspace(tripId, callbacks) {
  const firestore = ensureDb();
  const { onTrip, onMembers, onStops, onExpenses, onSettlements, onNotes, onError } = callbacks;

  const unsubTrip = onSnapshot(
    doc(firestore, 'trips', tripId),
    (snap) => {
      onTrip(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    },
    onError
  );

  const unsubMembers = onSnapshot(
    query(collection(firestore, 'trips', tripId, 'members'), orderBy('createdAt', 'asc')),
    (snap) => {
      onMembers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError
  );

  const unsubStops = onSnapshot(
    query(collection(firestore, 'trips', tripId, 'stops'), orderBy('order', 'asc')),
    (snap) => {
      onStops(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError
  );

  const unsubExpenses = onSnapshot(
    query(collection(firestore, 'trips', tripId, 'expenses'), orderBy('date', 'desc')),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
        if (dateCmp !== 0) return dateCmp;
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
      onExpenses(list);
    },
    onError
  );

  const unsubSettlements = onSnapshot(
    collection(firestore, 'trips', tripId, 'settlements'),
    (snap) => {
      onSettlements?.(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError
  );

  const unsubNotes = onSnapshot(
    query(collection(firestore, 'trips', tripId, 'notes'), orderBy('createdAt', 'desc')),
    (snap) => {
      onNotes?.(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError
  );

  return () => {
    unsubTrip();
    unsubMembers();
    unsubStops();
    unsubExpenses();
    unsubSettlements();
    unsubNotes();
  };
}

/**
 * One-Click Demo Trip (Rajasthan):
 * Writes a fresh 6-day Rajasthan trip to Firestore with Aman, Riya, Karan, and Day-4 joiner Neha.
 *
 * @returns {Promise<{ tripId: string, memberId: string, joinCode: string, tripSummary: object }>} Seeded demo trip metadata.
 */
export async function createDemoRajasthanTrip() {
  const firestore = ensureDb();
  const nowIso = new Date().toISOString();
  const joinCode = generateJoinCode(6);

  // Anchor Day 4 to today so adding new expenses defaults to all 4 active members,
  // while Day 1-3 expenses automatically exclude Neha (Day 4 joiner).
  const day1 = getOffsetDateKey(-3);
  const day2 = getOffsetDateKey(-2);
  const day3 = getOffsetDateKey(-1);
  const day4 = getOffsetDateKey(0);
  const day5 = getOffsetDateKey(1);
  const day6 = getOffsetDateKey(2);

  const tripRef = doc(collection(firestore, 'trips'));
  const membersCol = collection(firestore, 'trips', tripRef.id, 'members');
  const stopsCol = collection(firestore, 'trips', tripRef.id, 'stops');
  const expensesCol = collection(firestore, 'trips', tripRef.id, 'expenses');

  const amanRef = doc(membersCol);
  const riyaRef = doc(membersCol);
  const karanRef = doc(membersCol);
  const nehaRef = doc(membersCol);

  const delhiRef = doc(stopsCol);
  const jaipurRef = doc(stopsCol);
  const ajmerRef = doc(stopsCol);
  const pushkarRef = doc(stopsCol);
  const udaipurRef = doc(stopsCol);

  const batch = writeBatch(firestore);

  batch.set(tripRef, {
    name: 'Royal Rajasthan 6-Day Circuit',
    origin: 'Delhi',
    destination: 'Udaipur',
    startDate: day1,
    endDate: day6,
    currency: 'INR',
    joinCode,
    status: 'active',
    isDemo: true,
    createdAt: nowIso,
    closedAt: null,
  });

  // Members with converging multi-city journeys across India
  batch.set(amanRef, {
    name: 'Aman',
    role: 'admin',
    joinedAt: `${day1}T06:00`,
    leftAt: null,
    isActive: true,
    homeCity: 'Delhi',
    joinStopId: delhiRef.id,
    leaveStopId: udaipurRef.id,
    inboundMode: 'train',
    outboundMode: 'train',
    createdAt: '2026-01-01T00:00:01.000Z',
  });
  batch.set(riyaRef, {
    name: 'Riya',
    role: 'member',
    joinedAt: `${day1}T06:00`,
    leftAt: null,
    isActive: true,
    homeCity: 'Chennai',
    joinStopId: jaipurRef.id,
    leaveStopId: udaipurRef.id,
    inboundMode: 'flight',
    outboundMode: 'flight',
    createdAt: '2026-01-01T00:00:02.000Z',
  });
  batch.set(karanRef, {
    name: 'Karan',
    role: 'member',
    joinedAt: `${day1}T06:00`,
    leftAt: null,
    isActive: true,
    homeCity: 'Mumbai',
    joinStopId: jaipurRef.id,
    leaveStopId: udaipurRef.id,
    inboundMode: 'train',
    outboundMode: 'train',
    createdAt: '2026-01-01T00:00:03.000Z',
  });
  batch.set(nehaRef, {
    name: 'Neha',
    role: 'member',
    joinedAt: `${day4}T09:30`,
    leftAt: null,
    isActive: true,
    homeCity: 'Ahmedabad',
    joinStopId: pushkarRef.id,
    leaveStopId: udaipurRef.id,
    inboundMode: 'bus',
    outboundMode: 'bus',
    createdAt: '2026-01-01T00:00:04.000Z',
  });

  // Stops: Delhi -> Jaipur -> Ajmer -> Pushkar -> Udaipur
  const demoStops = [
    {
      ref: delhiRef,
      name: 'Delhi',
      order: 1000,
      arrivalAt: `${day1}T05:30`,
      departureAt: `${day1}T06:10`,
      duration: '40m',
      notes: 'Meet at New Delhi Railway Station for Shatabdi Express.',
      travelModeToNext: 'train',
    },
    {
      ref: jaipurRef,
      name: 'Jaipur',
      order: 2000,
      arrivalAt: `${day1}T10:45`,
      departureAt: `${day3}T09:00`,
      duration: '1d 22h',
      notes: 'Riya (Chennai) & Karan (Mumbai) converge here! Amber Fort & Chokhi Dhani.',
      travelModeToNext: 'car/cab',
    },
    {
      ref: ajmerRef,
      name: 'Ajmer',
      order: 3000,
      arrivalAt: `${day3}T11:30`,
      departureAt: `${day3}T16:00`,
      duration: '4h 30m',
      notes: 'Ajmer Sharif Dargah & Ana Sagar Lake promenade.',
      travelModeToNext: 'bus',
    },
    {
      ref: pushkarRef,
      name: 'Pushkar',
      order: 4000,
      arrivalAt: `${day3}T16:45`,
      departureAt: `${day4}T19:00`,
      duration: '1d 2h',
      notes: 'Neha joins on Day 4 morning from Ahmedabad! Sunset scooter ride & Pushkar Lake.',
      travelModeToNext: 'train',
    },
    {
      ref: udaipurRef,
      name: 'Udaipur',
      order: 5000,
      arrivalAt: `${day5}T06:30`,
      departureAt: `${day6}T20:00`,
      duration: '1d 13h',
      notes: 'City Palace, Lake Pichola sunset cruise & wrap-up dinner.',
      travelModeToNext: 'car/cab',
    },
  ];

  demoStops.forEach(({ ref, ...stop }) => {
    batch.set(ref, {
      ...stop,
      createdAt: nowIso,
    });
  });

  // Demo Expenses
  const exp1Participants = [amanRef.id, riyaRef.id, karanRef.id];
  const exp1Minor = toMinorUnits(9000, 'INR');
  batch.set(doc(expensesCol), {
    title: 'Jaipur Heritage Hotel (Fixed Advance)',
    amount: 9000,
    amountMinor: exp1Minor,
    category: 'stay',
    date: day1,
    paidBy: amanRef.id,
    isFixedUpfront: true,
    splitType: 'equal',
    splitAmong: exp1Participants,
    exactSharesMinor: splitEqualMinorUnits(exp1Minor, exp1Participants),
    isManualOverride: false,
    notes: 'Pre-booked 2-night heritage stay for the Day 1–3 crew (excludes Neha).',
    createdBy: amanRef.id,
    createdAt: '2026-01-01T00:00:10.000Z',
    updatedAt: nowIso,
  });

  const exp2Participants = [amanRef.id, riyaRef.id, karanRef.id];
  const exp2Minor = toMinorUnits(2400, 'INR');
  batch.set(doc(expensesCol), {
    title: 'Day 2 Rajasthani Thali Dinner',
    amount: 2400,
    amountMinor: exp2Minor,
    category: 'food',
    date: day2,
    paidBy: riyaRef.id,
    isFixedUpfront: false,
    splitType: 'equal',
    splitAmong: exp2Participants,
    exactSharesMinor: splitEqualMinorUnits(exp2Minor, exp2Participants),
    isManualOverride: false,
    notes: 'Dinner in Jaipur before Ajmer departure.',
    createdBy: riyaRef.id,
    createdAt: '2026-01-01T00:00:20.000Z',
    updatedAt: nowIso,
  });

  const exp3Participants = [amanRef.id, riyaRef.id, karanRef.id, nehaRef.id];
  const exp3Minor = toMinorUnits(1200, 'INR');
  batch.set(doc(expensesCol), {
    title: 'Day 4 Pushkar Scooter Rentals',
    amount: 1200,
    amountMinor: exp3Minor,
    category: 'transport',
    date: day4,
    paidBy: karanRef.id,
    isFixedUpfront: false,
    splitType: 'equal',
    splitAmong: exp3Participants,
    exactSharesMinor: splitEqualMinorUnits(exp3Minor, exp3Participants),
    isManualOverride: false,
    notes: '4 scooters rented after Neha arrived on Day 4.',
    createdBy: karanRef.id,
    createdAt: '2026-01-01T00:00:30.000Z',
    updatedAt: nowIso,
  });

  // Demo Trip Notes & Reminders (timestamps anchored inside trip window)
  const karanNoteAt = new Date(`${day2}T20:15:00`).toISOString();
  const riyaNoteAt = new Date(`${day3}T18:30:00`).toISOString();
  const notesCol = collection(firestore, 'trips', tripRef.id, 'notes');
  batch.set(doc(notesCol), {
    text: 'Gave clothes to Jaipur hotel laundry — collect before 8:00 AM cab',
    authorName: 'Karan',
    isPinned: true,
    isCompleted: false,
    completedBy: null,
    completedAt: null,
    createdAt: karanNoteAt,
  });
  batch.set(doc(notesCol), {
    text: 'Confirm Pushkar–Udaipur bus seats and save e-tickets',
    authorName: 'Riya',
    isPinned: false,
    isCompleted: true,
    completedBy: 'Riya',
    completedAt: nowIso,
    createdAt: riyaNoteAt,
  });

  await batch.commit();

  return {
    tripId: tripRef.id,
    memberId: amanRef.id,
    joinCode,
    tripSummary: {
      id: tripRef.id,
      name: 'Royal Rajasthan 6-Day Circuit',
      origin: 'Delhi',
      destination: 'Udaipur',
      joinCode,
      currency: 'INR',
    },
  };
}
