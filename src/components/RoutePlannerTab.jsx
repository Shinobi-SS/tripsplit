import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Edit3,
  Footprints,
  Lightbulb,
  MapPin,
  Plane,
  Plus,
  Route,
  StickyNote,
  Train,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { TRAVEL_MODES } from '../utils/constants.js';
import {
  deleteStop,
  insertStopAt,
  removeAddedStopAndRestoreOrders,
  reorderStops,
  restoreDeletedStopAndOrders,
  restoreStopOrdersOnly,
  updateLegTravelMode,
  updateStop,
} from '../services/tripService.js';
import {
  computeDurationString,
  formatDisplayDateTime,
  toDateTimeLocalValue,
} from '../utils/session.js';
import TripJourneyLog from './TripJourneyLog.jsx';
import EditJourneysModal from './EditJourneysModal.jsx';
import { buildTravelerProfiles } from '../utils/journey.js';
import { getCityGuide } from '../utils/cityGuides.js';

const RouteMap = lazy(() => import('./RouteMap.jsx'));

const MODE_ICON = {
  'car/cab': Car,
  bus: Bus,
  train: Train,
  flight: Plane,
  'bike/two-wheeler': Bike,
  walking: Footprints,
};

function StopModal({ mode, initialStop, onClose, onSave, saving }) {
  const [name, setName] = useState(initialStop?.name || '');
  const [arrivalAt, setArrivalAt] = useState(toDateTimeLocalValue(initialStop?.arrivalAt));
  const [departureAt, setDepartureAt] = useState(toDateTimeLocalValue(initialStop?.departureAt));
  const [duration, setDuration] = useState(initialStop?.duration || '');
  const [notes, setNotes] = useState(initialStop?.notes || '');
  const [travelModeToNext, setTravelModeToNext] = useState(
    initialStop?.travelModeToNext || 'car/cab'
  );
  const [error, setError] = useState('');

  const handleArrivalChange = (val) => {
    setArrivalAt(val);
    const auto = computeDurationString(val, departureAt);
    if (auto) setDuration(auto);
  };

  const handleDepartureChange = (val) => {
    setDepartureAt(val);
    const auto = computeDurationString(arrivalAt, val);
    if (auto) setDuration(auto);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Please enter a stop / city name.');
      return;
    }
    if (arrivalAt && departureAt && departureAt < arrivalAt) {
      setError('Departure date/time cannot be before arrival date/time.');
      return;
    }
    try {
      await onSave({
        name: name.trim(),
        arrivalAt,
        departureAt,
        duration: duration.trim() || computeDurationString(arrivalAt, departureAt) || '',
        notes: notes.trim(),
        travelModeToNext,
      });
    } catch (err) {
      setError(err?.message || 'Could not save stop.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            {mode === 'edit' ? 'Edit Stop' : 'Add Stop to Route'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Stop / Place Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Pushkar"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Planned Arrival
              </label>
              <input
                type="datetime-local"
                value={arrivalAt}
                onChange={(e) => handleArrivalChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Planned Departure
              </label>
              <input
                type="datetime-local"
                value={departureAt}
                onChange={(e) => handleDepartureChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Duration of Stay
              </label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="Auto or e.g. 2 nights"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mode to Next Stop
              </label>
              <select
                value={travelModeToNext}
                onChange={(e) => setTravelModeToNext(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
              >
                {TRAVEL_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Notes & Custom Travel Tips
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Hotels, train numbers, local food or custom travel tips..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Add Stop'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function RoutePlannerTab({
  trip,
  stops,
  members = [],
  expenses = [],
  settlementRecords = [],
  onRecordAction,
}) {
  const [modalState, setModalState] = useState(null); // { mode: 'insert' | 'edit', insertIndex?, stop? }
  const [showJourneysModal, setShowJourneysModal] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [guideOverrides, setGuideOverrides] = useState({});

  const toggleGuide = (stopId, currentlyOpen) => {
    setGuideOverrides((prev) => ({
      ...prev,
      [stopId]: !currentlyOpen,
    }));
  };

  const travelerProfiles = useMemo(
    () => buildTravelerProfiles(members, stops),
    [members, stops]
  );

  const isClosed = trip.status === 'closed';

  const handleSaveStop = async (payload) => {
    setSaving(true);
    setActionError('');
    try {
      if (modalState.mode === 'edit') {
        const prevStop = modalState.stop;
        const prevEditable = {
          name: prevStop.name || '',
          arrivalAt: prevStop.arrivalAt || '',
          departureAt: prevStop.departureAt || '',
          duration: prevStop.duration || '',
          notes: prevStop.notes || '',
          travelModeToNext: prevStop.travelModeToNext || 'car/cab',
        };
        await updateStop(trip.id, prevStop.id, payload);
        onRecordAction?.({
          label: `Edit stop "${prevEditable.name}"`,
          toastMessage: 'Stop updated',
          undo: () => updateStop(trip.id, prevStop.id, prevEditable),
        });
      } else {
        const prevOrders = stops.map((s) => ({ id: s.id, order: s.order }));
        const newStopId = await insertStopAt(
          trip.id,
          stops,
          modalState.insertIndex,
          payload
        );
        onRecordAction?.({
          label: `Add stop "${payload.name}"`,
          toastMessage: 'Stop added',
          undo: () => removeAddedStopAndRestoreOrders(trip.id, newStopId, prevOrders),
        });
      }
      setModalState(null);
    } catch (err) {
      console.error('Failed to save route stop:', err);
      setActionError(err?.message || 'Could not save stop.');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (fromIndex, toIndex) => {
    setActionError('');
    try {
      const prevOrders = stops.map((s) => ({ id: s.id, order: s.order }));
      await reorderStops(trip.id, stops, fromIndex, toIndex);
      onRecordAction?.({
        label: 'Reorder route stops',
        toastMessage: 'Route reordered',
        undo: () => restoreStopOrdersOnly(trip.id, prevOrders),
      });
    } catch (err) {
      setActionError(err?.message || 'Failed to reorder stops.');
    }
  };

  const handleDelete = async (stopId) => {
    setActionError('');
    try {
      const targetStop = stops.find((s) => s.id === stopId);
      const { id: _id, ...rawStopData } = targetStop || {};
      const prevOrders = stops.map((s) => ({ id: s.id, order: s.order }));
      await deleteStop(trip.id, stops, stopId);
      if (targetStop) {
        onRecordAction?.({
          label: `Remove stop "${targetStop.name}"`,
          toastMessage: 'Stop removed',
          undo: () =>
            restoreDeletedStopAndOrders(trip.id, targetStop.id, rawStopData, prevOrders),
        });
      }
    } catch (err) {
      setActionError(err?.message || 'Failed to delete stop.');
    }
  };

  const handleLegModeChange = async (stopId, modeId) => {
    setActionError('');
    try {
      const targetStop = stops.find((s) => s.id === stopId);
      const prevMode = targetStop?.travelModeToNext || 'car/cab';
      if (prevMode === modeId) return;
      await updateLegTravelMode(trip.id, stopId, modeId);
      onRecordAction?.({
        label: `Change travel mode from ${targetStop?.name || 'stop'}`,
        toastMessage: 'Travel mode updated',
        undo: () => updateLegTravelMode(trip.id, stopId, prevMode),
      });
    } catch (err) {
      setActionError(err?.message || 'Failed to update leg travel mode.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 border-t-4 border-t-teal-500 bg-white/95 p-4 shadow-sm shadow-amber-900/5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Multi-Stop Route Timeline</h2>
          <p className="text-xs text-slate-500">
            Insert stops directly between any two legs, pick travel modes, and reorder stops in real
            time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={stops.length === 0 || members.length === 0}
            onClick={() => setShowJourneysModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Route className="h-4 w-4 text-brand-600" /> Edit Journeys
          </button>

          <button
            type="button"
            onClick={() => setModalState({ mode: 'insert', insertIndex: stops.length })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" /> Add Stop at End
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      )}

      {/* Top Traveler Legend Bar */}
      {travelerProfiles.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm shadow-amber-900/5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <Users className="h-3.5 w-3.5" /> Traveler Paths:
          </span>

          <button
            type="button"
            onClick={() => setSelectedMemberId(null)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
              selectedMemberId === null
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Travelers
          </button>

          {travelerProfiles.map((p) => {
            const active = selectedMemberId === p.memberId;
            return (
              <button
                key={p.memberId}
                type="button"
                onClick={() =>
                  setSelectedMemberId((prev) =>
                    prev === p.memberId ? null : p.memberId
                  )
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? p.palette.pillActive
                    : `${p.palette.pillBg} hover:opacity-90`
                }`}
              >
                <span
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  style={{
                    backgroundColor: active ? 'rgba(255,255,255,0.25)' : p.color,
                  }}
                >
                  {p.number}
                </span>
                <span>{p.name}</span>
                {p.homeCity && (
                  <span className="hidden text-[10px] opacity-80 sm:inline">
                    · {p.homeCity}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Split-Panel: Interactive Map (~60%) + Trip Journey Log (~40%) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="relative isolate z-10 lg:col-span-7">
          <Suspense
            fallback={
              <div className="flex h-80 items-center justify-center rounded-2xl border border-slate-200 border-t-4 border-t-teal-500 bg-white/95 text-xs font-semibold text-slate-500 shadow-sm sm:h-[420px]">
                Loading interactive map...
              </div>
            }
          >
            <RouteMap
              stops={stops}
              members={members}
              selectedMemberId={selectedMemberId}
              onSelectMember={setSelectedMemberId}
            />
          </Suspense>
        </div>
        <div className="lg:col-span-5">
          <TripJourneyLog
            trip={trip}
            stops={stops}
            members={members}
            expenses={expenses}
            settlementRecords={settlementRecords}
            selectedMemberId={selectedMemberId}
            onClearSpotlight={() => setSelectedMemberId(null)}
          />
        </div>
      </div>

      {stops.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <MapPin className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No stops added yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Start building your route from origin to destination.
          </p>
          <button
            type="button"
            onClick={() => setModalState({ mode: 'insert', insertIndex: 0 })}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add First Stop
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {stops.map((stop, index) => {
            const isFirst = index === 0;
            const isLast = index === stops.length - 1;
            const nextStop = !isLast ? stops[index + 1] : null;
            const currentMode = stop.travelModeToNext || 'car/cab';

            return (
              <React.Fragment key={stop.id}>
                {/* Stop Card */}
                <div className="rounded-2xl border border-slate-200 border-t-2 border-t-teal-400 bg-white/95 p-4 shadow-sm shadow-amber-900/5 transition hover:border-teal-300">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                          isFirst
                            ? 'bg-emerald-600 text-white'
                            : isLast
                            ? 'bg-slate-900 text-white'
                            : 'bg-brand-50 text-brand-700 ring-1 ring-brand-200'
                        }`}
                      >
                        {index + 1}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">{stop.name}</h3>
                          {isFirst && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                              Origin
                            </span>
                          )}
                          {isLast && stops.length > 1 && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                              Destination
                            </span>
                          )}
                          {stop.duration && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                              <Clock className="h-3 w-3" /> {stop.duration}
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span>
                            <strong className="font-medium text-slate-500">Arrive:</strong>{' '}
                            {formatDisplayDateTime(stop.arrivalAt)}
                          </span>
                          <span>
                            <strong className="font-medium text-slate-500">Depart:</strong>{' '}
                            {formatDisplayDateTime(stop.departureAt)}
                          </span>
                        </div>

                        {stop.notes && (
                          <p className="mt-2 inline-flex items-start gap-1.5 rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{stop.notes}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Controls */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => handleMove(index, index - 1)}
                        title="Move stop up"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => handleMove(index, index + 1)}
                        title="Move stop down"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalState({ mode: 'edit', stop })}
                        title="Edit stop"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-700"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {stops.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDelete(stop.id)}
                          title="Delete stop"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  {(() => {
                    const guide = getCityGuide(stop.name);
                    const isGuideOpen =
                      guideOverrides[stop.id] ?? (Boolean(trip.isDemo) && !guide.isGeneralFallback);

                    return (
                      <div className="mt-3 border-t border-slate-100 pt-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => toggleGuide(stop.id, isGuideOpen)}
                            aria-expanded={isGuideOpen}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                              isGuideOpen
                                ? 'border-amber-300 bg-amber-50 text-amber-900'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-200 hover:bg-amber-50/70 hover:text-amber-900'
                            }`}
                          >
                            <Compass className="h-3.5 w-3.5 text-amber-600" />
                            <span>Local Guide &amp; Food</span>
                            {isGuideOpen ? (
                              <ChevronUp className="h-3.5 w-3.5 text-amber-700" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                            )}
                          </button>
                          {!isGuideOpen && (
                            <span className="truncate text-xs text-slate-500">
                              Try: {guide.localFood.slice(0, 2).join(', ')}
                            </span>
                          )}
                        </div>

                        {isGuideOpen && (
                          <div className="mt-2.5 grid gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 sm:grid-cols-2">
                            <div>
                              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-900">
                                <MapPin className="h-3.5 w-3.5 text-amber-600" />
                                Must-Visit Places
                              </p>
                              <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                                {guide.mustVisit.map((place) => (
                                  <li key={place} className="flex items-start gap-1.5">
                                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                                    <span>{place}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div>
                              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-900">
                                <Utensils className="h-3.5 w-3.5 text-rose-600" />
                                Famous Local Food
                              </p>
                              <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                                {guide.localFood.map((dish) => (
                                  <li key={dish} className="flex items-start gap-1.5">
                                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-500" />
                                    <span>{dish}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="flex items-start gap-2 rounded-lg border border-amber-200/70 bg-white/95 px-2.5 py-2 text-xs text-slate-700 sm:col-span-2">
                              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                              <div>
                                <span className="font-semibold text-slate-900">Travel Tip: </span>
                                <span>{guide.travelTip}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Connector Leg between stop[index] and stop[index + 1] */}
                {nextStop && (
                  <div className="relative ml-4 flex flex-col gap-2 border-l-2 border-dashed border-brand-200 py-2 pl-6 sm:ml-6 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        {stop.name} → {nextStop.name}:
                      </span>
                      {TRAVEL_MODES.map((m) => {
                        const Icon = MODE_ICON[m.id] || Car;
                        const active = currentMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleLegModeChange(stop.id, m.id)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                              active
                                ? 'bg-slate-900 text-white shadow-sm'
                                : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700'
                            }`}
                          >
                            <Icon className="h-3 w-3" />
                            <span>{m.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setModalState({ mode: 'insert', insertIndex: index + 1 })
                      }
                      className="inline-flex w-fit items-center gap-1 rounded-full border border-dashed border-brand-300 bg-brand-50/70 px-3 py-1 text-[11px] font-semibold text-brand-700 transition hover:border-brand-500 hover:bg-brand-100"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add stop between
                    </button>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {isClosed && (
        <p className="text-center text-xs text-slate-400">
          Note: Trip is closed for final settlement; route edits still sync live if needed.
        </p>
      )}

      {modalState && (
        <StopModal
          mode={modalState.mode}
          initialStop={modalState.stop}
          saving={saving}
          onClose={() => setModalState(null)}
          onSave={handleSaveStop}
        />
      )}

      {showJourneysModal && (
        <EditJourneysModal
          trip={trip}
          members={members}
          stops={stops}
          onClose={() => setShowJourneysModal(false)}
          onRecordAction={onRecordAction}
        />
      )}
    </div>
  );
}
