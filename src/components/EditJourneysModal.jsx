import React, { useState } from 'react';
import { Loader2, Route, X } from 'lucide-react';
import { TRAVEL_MODES } from '../utils/constants.js';
import { buildTravelerProfiles } from '../utils/journey.js';
import { updateMemberJourneysBatch } from '../services/tripService.js';

export default function EditJourneysModal({
  trip,
  members,
  stops,
  onClose,
  onRecordAction,
}) {
  const initialProfiles = buildTravelerProfiles(members, stops);

  const [drafts, setDrafts] = useState(() =>
    Object.fromEntries(
      initialProfiles.map((p) => [
        p.memberId,
        {
          homeCity: p.homeCity,
          joinStopId: p.joinStopId || stops[0]?.id || '',
          leaveStopId: p.leaveStopId || stops[stops.length - 1]?.id || '',
          inboundMode: p.inboundMode || 'train',
          outboundMode: p.outboundMode || 'train',
        },
      ])
    )
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const stopIndexById = Object.fromEntries(stops.map((s, idx) => [s.id, idx]));

  const updateField = (memberId, field, value) => {
    setDrafts((prev) => {
      const current = prev[memberId] || {};
      const next = { ...current, [field]: value };

      // Keep leaveStopId >= joinStopId in stop order
      const jIdx = stopIndexById[next.joinStopId] ?? 0;
      const lIdx = stopIndexById[next.leaveStopId] ?? Math.max(0, stops.length - 1);
      if (field === 'joinStopId' && lIdx < jIdx) {
        next.leaveStopId = next.joinStopId;
      } else if (field === 'leaveStopId' && lIdx < jIdx) {
        next.joinStopId = next.leaveStopId;
      }
      return { ...prev, [memberId]: next };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    try {
      const prevUpdates = members.map((m) => ({
        memberId: m.id,
        data: {
          homeCity: m.homeCity || '',
          joinStopId: m.joinStopId || null,
          leaveStopId: m.leaveStopId || null,
          inboundMode: m.inboundMode || 'train',
          outboundMode: m.outboundMode || 'train',
        },
      }));

      const nextUpdates = members.map((m) => {
        const d = drafts[m.id] || {};
        return {
          memberId: m.id,
          data: {
            homeCity: (d.homeCity || '').trim(),
            joinStopId: d.joinStopId || null,
            leaveStopId: d.leaveStopId || null,
            inboundMode: d.inboundMode || 'train',
            outboundMode: d.outboundMode || 'train',
          },
        };
      });

      await updateMemberJourneysBatch(trip.id, nextUpdates);

      onRecordAction?.({
        label: 'Update traveler journeys',
        toastMessage: 'Traveler journeys updated',
        undo: () => updateMemberJourneysBatch(trip.id, prevUpdates),
      });

      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save traveler journeys.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Route className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Edit Traveler Journeys
              </h3>
              <p className="text-xs text-slate-500">
                Set each member&apos;s starting city, join stop, departure stop, and travel modes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {initialProfiles.map((p) => {
            const draft = drafts[p.memberId] || {};
            return (
              <div
                key={p.memberId}
                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5"
              >
                <div className="mb-3 flex items-center gap-2">
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.number}
                  </span>
                  <span className="text-sm font-bold text-slate-900">{p.name}</span>
                  <span className="text-[11px] text-slate-400">
                    ({p.palette.name} path)
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Home / Origin City
                    </label>
                    <input
                      type="text"
                      value={draft.homeCity || ''}
                      onChange={(e) =>
                        updateField(p.memberId, 'homeCity', e.target.value)
                      }
                      placeholder="e.g. Chennai"
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Joins Group At
                    </label>
                    <select
                      value={draft.joinStopId || ''}
                      onChange={(e) =>
                        updateField(p.memberId, 'joinStopId', e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                    >
                      {stops.map((s, idx) => (
                        <option key={s.id} value={s.id}>
                          #{idx + 1} {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Inbound Mode
                    </label>
                    <select
                      value={draft.inboundMode || 'train'}
                      onChange={(e) =>
                        updateField(p.memberId, 'inboundMode', e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                    >
                      {TRAVEL_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Leaves Group At
                    </label>
                    <select
                      value={draft.leaveStopId || ''}
                      onChange={(e) =>
                        updateField(p.memberId, 'leaveStopId', e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                    >
                      {stops.map((s, idx) => (
                        <option key={s.id} value={s.id}>
                          #{idx + 1} {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Outbound Mode
                    </label>
                    <select
                      value={draft.outboundMode || 'train'}
                      onChange={(e) =>
                        updateField(p.memberId, 'outboundMode', e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                    >
                      {TRAVEL_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            );
          })}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? 'Saving...' : 'Save Journeys'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
