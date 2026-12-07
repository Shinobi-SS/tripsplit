import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  addTripNote,
  deleteTripNote,
  restoreTripNote,
  updateTripNote,
} from '../services/tripService.js';
import { formatDisplayDateTime } from '../utils/session.js';

export default function NotesTab({
  trip,
  notes = [],
  currentMember,
  onRecordAction,
}) {
  const [text, setText] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [posting, setPosting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const { pendingNotes, completedNotes } = useMemo(() => {
    const pending = [];
    const completed = [];

    notes.forEach((n) => {
      if (n.isCompleted) {
        completed.push(n);
      } else {
        pending.push(n);
      }
    });

    // Pinned notes first, then newest createdAt
    pending.sort((a, b) => {
      if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
        return b.isPinned ? 1 : -1;
      }
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });

    completed.sort((a, b) =>
      String(b.completedAt || b.createdAt || '').localeCompare(
        String(a.completedAt || a.createdAt || '')
      )
    );

    return { pendingNotes: pending, completedNotes: completed };
  }, [notes]);

  const handleAddNote = async (e) => {
    e.preventDefault();
    setError('');
    const trimmed = text.trim();
    if (!trimmed) {
      setError('Write a reminder or note before posting.');
      return;
    }

    setPosting(true);
    try {
      const createdId = await addTripNote(trip.id, {
        text: trimmed,
        authorName: currentMember?.name || 'Member',
        isPinned,
      });
      setText('');
      setIsPinned(false);
      onRecordAction?.({
        label: 'Add trip note',
        toastMessage: 'Note posted',
        undo: () => deleteTripNote(trip.id, createdId),
      });
    } catch (err) {
      setError(err?.message || 'Could not post note.');
    } finally {
      setPosting(false);
    }
  };

  const handleMarkCompleted = async (note) => {
    setError('');
    setBusyId(note.id);
    try {
      const prevState = {
        isCompleted: Boolean(note.isCompleted),
        completedBy: note.completedBy || null,
        completedAt: note.completedAt || null,
      };
      const actorName = currentMember?.name || 'Member';
      await updateTripNote(trip.id, note.id, {
        isCompleted: true,
        completedBy: actorName,
        completedAt: new Date().toISOString(),
      });
      onRecordAction?.({
        label: 'Complete note',
        toastMessage: 'Note marked completed',
        undo: () => updateTripNote(trip.id, note.id, prevState),
      });
    } catch (err) {
      setError(err?.message || 'Could not mark note completed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReopenNote = async (note) => {
    setError('');
    setBusyId(note.id);
    try {
      const prevState = {
        isCompleted: Boolean(note.isCompleted),
        completedBy: note.completedBy || null,
        completedAt: note.completedAt || null,
      };
      await updateTripNote(trip.id, note.id, {
        isCompleted: false,
        completedBy: null,
        completedAt: null,
      });
      onRecordAction?.({
        label: 'Reopen note',
        toastMessage: 'Note reopened',
        undo: () => updateTripNote(trip.id, note.id, prevState),
      });
    } catch (err) {
      setError(err?.message || 'Could not reopen note.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePin = async (note) => {
    setError('');
    setBusyId(note.id);
    try {
      const prevPinned = Boolean(note.isPinned);
      await updateTripNote(trip.id, note.id, { isPinned: !prevPinned });
      onRecordAction?.({
        label: `${prevPinned ? 'Unpin' : 'Pin'} note`,
        toastMessage: prevPinned ? 'Note unpinned' : 'Note pinned to top',
        undo: () => updateTripNote(trip.id, note.id, { isPinned: prevPinned }),
      });
    } catch (err) {
      setError(err?.message || 'Could not update pin status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteNote = async (note) => {
    setError('');
    setBusyId(note.id);
    try {
      const { id: _id, ...rawFields } = note;
      await deleteTripNote(trip.id, note.id);
      onRecordAction?.({
        label: 'Delete trip note',
        toastMessage: 'Note deleted',
        undo: () => restoreTripNote(trip.id, note.id, rawFields),
      });
    } catch (err) {
      setError(err?.message || 'Could not delete note.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Quick-Add Reminder Form */}
      <div className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-500 bg-white/95 p-4 shadow-sm shadow-amber-900/5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Trip Notes &amp; Reminders
            </h2>
            <p className="text-xs text-slate-500">
              Share quick pickup reminders, booking checklists, and group handoffs in real time.
            </p>
          </div>
          <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-200">
            {pendingNotes.length} Pending · {completedNotes.length} Completed
          </span>
        </div>

        <form onSubmit={handleAddNote} className="mt-4 space-y-3">
          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Add a shared reminder as ${currentMember?.name || 'Member'} (e.g. Collect laundry before 8 AM cab)...`}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <Pin className="h-3.5 w-3.5 text-amber-600" />
              Pin reminder to top
            </label>

            <button
              type="submit"
              disabled={posting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              {posting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Post Note
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
        </form>
      </div>

      {/* Section 1: Pending / Pinned Notes */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Active &amp; Pinned Reminders ({pendingNotes.length})
          </h3>
        </div>

        {pendingNotes.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/95 p-8 text-center shadow-sm">
            <StickyNote className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">No active reminders</p>
            <p className="mt-1 text-xs text-slate-500">
              Post a note above for laundry pickups, ticket confirmations, or meeting spots.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {pendingNotes.map((note) => (
              <div
                key={note.id}
                className={`rounded-2xl border p-4 shadow-sm shadow-amber-900/5 transition ${
                  note.isPinned
                    ? 'border-amber-200 border-t-4 border-t-amber-500 bg-amber-50/40'
                    : 'border-slate-200 border-t-2 border-t-teal-400 bg-white/95'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {note.isPinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                          <Pin className="h-3 w-3" /> Pinned
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-700">
                        {note.authorName || 'Member'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        · {formatDisplayDateTime(note.createdAt)}
                      </span>
                    </div>

                    <p className="text-sm font-medium leading-relaxed text-slate-900">
                      {note.text}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === note.id}
                      onClick={() => handleMarkCompleted(note)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Completed
                    </button>

                    <button
                      type="button"
                      disabled={busyId === note.id}
                      onClick={() => handleTogglePin(note)}
                      title={note.isPinned ? 'Unpin reminder' : 'Pin reminder to top'}
                      className={`rounded-xl border p-1.5 transition disabled:opacity-50 ${
                        note.isPinned
                          ? 'border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200'
                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                      }`}
                    >
                      {note.isPinned ? (
                        <PinOff className="h-4 w-4" />
                      ) : (
                        <Pin className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={busyId === note.id}
                      onClick={() => handleDeleteNote(note)}
                      title="Delete note"
                      className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Completed Notes */}
      {completedNotes.length > 0 && (
        <section className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Completed ({completedNotes.length})
            </h3>
          </div>

          <div className="space-y-2">
            {completedNotes.map((note) => (
              <div
                key={note.id}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/45 p-4 shadow-sm shadow-amber-900/5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Completed by {note.completedBy || note.authorName || 'Member'}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        Posted by {note.authorName || 'Member'}
                      </span>
                      {note.completedAt && (
                        <span className="text-[11px] text-slate-400">
                          · {formatDisplayDateTime(note.completedAt)}
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-slate-600 line-through">{note.text}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === note.id}
                      onClick={() => handleReopenNote(note)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen
                    </button>

                    <button
                      type="button"
                      disabled={busyId === note.id}
                      onClick={() => handleDeleteNote(note)}
                      title="Delete note"
                      className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
