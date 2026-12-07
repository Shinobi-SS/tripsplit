import React, { useMemo, useState } from 'react';
import { CheckCircle2, Flag, LogOut, Navigation, Receipt, Sparkles } from 'lucide-react';
import { buildJourneyLog } from '../utils/journey.js';

export default function TripJourneyLog({
  trip,
  stops = [],
  members = [],
  expenses = [],
  settlementRecords = [],
  selectedMemberId = null,
  onClearSpotlight,
}) {
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'route'

  const { profiles, events } = useMemo(
    () => buildJourneyLog({ trip, stops, members, expenses, settlementRecords }),
    [trip, stops, members, expenses, settlementRecords]
  );

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.memberId === selectedMemberId) || null,
    [profiles, selectedMemberId]
  );

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (filterMode === 'route' && ev.category !== 'route') return false;
      if (selectedMemberId && !ev.memberIds.includes(selectedMemberId)) {
        return false;
      }
      return true;
    });
  }, [events, filterMode, selectedMemberId]);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 border-t-4 border-t-teal-500 bg-white/95 shadow-sm shadow-amber-900/5">
      {/* Header */}
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Trip Journey Log</h3>
              <p className="text-[11px] text-slate-500">
                Chronological feed of joins, routes &amp; expenses
              </p>
            </div>
          </div>

          <div className="flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded-lg px-2.5 py-1 transition ${
                filterMode === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Events
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('route')}
              className={`rounded-lg px-2.5 py-1 transition ${
                filterMode === 'route'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Route &amp; Joins
            </button>
          </div>
        </div>

        {selectedProfile && (
          <div className="mt-2 flex items-center justify-between rounded-xl bg-slate-50 px-2.5 py-1.5 text-[11px]">
            <span className="flex items-center gap-1.5 font-medium text-slate-700">
              <span>Showing events for</span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold text-white"
                style={{ backgroundColor: selectedProfile.color }}
              >
                [{selectedProfile.number}] {selectedProfile.name}
              </span>
            </span>
            <button
              type="button"
              onClick={onClearSpotlight}
              className="font-semibold text-brand-700 hover:underline"
            >
              Show all
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Timeline */}
      <div className="max-h-[420px] flex-1 overflow-y-auto p-3 sm:p-4">
        {filteredEvents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            No journey events match the current filter.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filteredEvents.map((ev) => {
              const p = ev.primaryProfile;
              const Icon =
                ev.kind === 'join'
                  ? Flag
                  : ev.kind === 'leave'
                  ? LogOut
                  : ev.kind === 'settlement'
                  ? CheckCircle2
                  : ev.kind === 'expense'
                  ? Receipt
                  : Navigation;

              return (
                <li
                  key={ev.id}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 text-xs transition hover:border-slate-200 hover:bg-white"
                >
                  <div
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: p?.color || '#334155' }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                        {ev.dayLabel}
                      </span>

                      {p && (
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: p.color }}
                        >
                          [{p.number}] {p.name}
                        </span>
                      )}

                      {ev.kind === 'leg' && ev.profiles && (
                        <div className="flex items-center gap-1">
                          {ev.profiles.map((lp) => (
                            <span
                              key={lp.memberId}
                              title={lp.name}
                              className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                              style={{ backgroundColor: lp.color }}
                            >
                              {lp.number}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <p className="mt-1 font-medium leading-snug text-slate-800">
                      {p ? (
                        <>
                          <span className="font-bold text-slate-900">{p.name}</span>{' '}
                          {ev.title}
                        </>
                      ) : (
                        ev.title
                      )}
                    </p>

                    {ev.subtitle && (
                      <p className="mt-0.5 text-[11px] text-slate-500">{ev.subtitle}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
