import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Loader2,
  Map,
  Receipt,
  StickyNote,
  Users,
} from 'lucide-react';
import {
  setTripStatus,
  subscribeToTripWorkspace,
} from '../services/tripService.js';
import { computeTripFinancials } from '../utils/settlement.js';
import {
  clearTabMemberId,
  getTabMemberId,
  saveRecentTrip,
  setTabMemberId,
} from '../utils/session.js';
import TripHeader from './TripHeader.jsx';
import JoinTripScreen from './JoinTripScreen.jsx';
import FirebaseSetupBanner from './FirebaseSetupBanner.jsx';
import UndoToast from './UndoToast.jsx';
import PinPromptModal from './PinPromptModal.jsx';
import { isFirebaseConfigured } from '../lib/firebase.js';

const ExpensesTab = lazy(() => import('./ExpensesTab.jsx'));
const RoutePlannerTab = lazy(() => import('./RoutePlannerTab.jsx'));
const AnalyticsTab = lazy(() => import('./AnalyticsTab.jsx'));
const MembersTab = lazy(() => import('./MembersTab.jsx'));
const NotesTab = lazy(() => import('./NotesTab.jsx'));

function TabLoadingFallback() {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white/95 p-10 text-center shadow-sm shadow-amber-900/5">
      <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
      <p className="mt-2.5 text-xs font-semibold text-slate-600">Loading view...</p>
    </div>
  );
}

const MAX_UNDO_HISTORY = 15;

const TABS = [
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'route', label: 'Route Planner', icon: Map },
  { id: 'analytics', label: 'Balances & Analytics', icon: BarChart3 },
  { id: 'notes', label: 'Trip Notes', icon: StickyNote },
  { id: 'members', label: 'Members', icon: Users },
];

export default function TripWorkspace({ tripId, onBackHome }) {
  const [trip, setTrip] = useState(null);
  const [members, setMembers] = useState([]);
  const [stops, setStops] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [settlementRecords, setSettlementRecords] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState('expenses');
  const [activeMemberId, setActiveMemberId] = useState(() =>
    getTabMemberId(tripId)
  );
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [undoStack, setUndoStack] = useState([]);
  const [toast, setToast] = useState(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [pendingSwitchMember, setPendingSwitchMember] = useState(null);
  const toastTimerRef = useRef(null);

  const scheduleToastClear = useCallback((durationMs) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setActiveMemberId(getTabMemberId(tripId));
    setUndoStack([]);
    setToast(null);
  }, [tripId]);

  useEffect(() => {
    if (!tripId || !isFirebaseConfigured) {
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setLoadError('');

    let gotTrip = false;
    const unsubscribe = subscribeToTripWorkspace(tripId, {
      onTrip: (tripDoc) => {
        gotTrip = true;
        setTrip(tripDoc);
        setLoading(false);
        if (tripDoc) {
          saveRecentTrip(tripDoc);
        }
      },
      onMembers: (list) => setMembers(list),
      onStops: (list) => setStops(list),
      onExpenses: (list) => setExpenses(list),
      onSettlements: (list) => setSettlementRecords(list),
      onNotes: (list) => setNotes(list),
      onError: (err) => {
        setLoadError(
          err?.message ||
            'Failed to sync trip data from Firestore. Check your connection and Firestore rules.'
        );
        if (!gotTrip) setLoading(false);
      },
    });

    return () => unsubscribe();
  }, [tripId]);

  const currentMember = useMemo(
    () => members.find((m) => m.id === activeMemberId) || null,
    [members, activeMemberId]
  );

  const pendingNotesCount = useMemo(
    () => notes.filter((n) => !n.isCompleted).length,
    [notes]
  );

  const financials = useMemo(
    () => computeTripFinancials(expenses, members, trip?.currency || 'INR'),
    [expenses, members, trip?.currency]
  );

  const handleSelectMember = (memberId) => {
    if (!memberId) {
      clearTabMemberId(tripId);
      setActiveMemberId(null);
      return;
    }

    const targetMember = members.find((m) => m.id === memberId);
    if (
      trip &&
      !trip.isDemo &&
      targetMember?.pin &&
      targetMember.id !== activeMemberId
    ) {
      setPendingSwitchMember(targetMember);
      return;
    }

    setTabMemberId(tripId, memberId);
    setActiveMemberId(memberId);
  };

  const recordUndoableAction = useCallback(
    ({ label, toastMessage, undo }) => {
      const actionId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const entry = { id: actionId, label, undo };
      setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), entry]);
      setToast({
        id: actionId,
        kind: 'action',
        message: toastMessage,
        actionId,
      });
      scheduleToastClear(5000);
    },
    [scheduleToastClear]
  );

  const handleUndo = useCallback(
    async (targetActionId = null) => {
      if (isUndoing || undoStack.length === 0) return;

      const entry = targetActionId
        ? undoStack.find((item) => item.id === targetActionId) ||
          undoStack[undoStack.length - 1]
        : undoStack[undoStack.length - 1];

      if (!entry) return;

      setIsUndoing(true);
      try {
        await entry.undo();
        setUndoStack((prev) => prev.filter((item) => item.id !== entry.id));
        setToast({
          id: `${Date.now()}-reverted`,
          kind: 'reverted',
          message: 'Change reverted',
        });
        scheduleToastClear(3000);
      } catch (err) {
        setToast({
          id: `${Date.now()}-error`,
          kind: 'error',
          message: err?.message || 'Could not revert change.',
        });
        scheduleToastClear(4500);
      } finally {
        setIsUndoing(false);
      }
    },
    [isUndoing, undoStack, scheduleToastClear]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (e.key.toLowerCase() !== 'z') return;

      const target = e.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (undoStack.length === 0 || isUndoing) return;
      e.preventDefault();
      handleUndo();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoStack.length, isUndoing, handleUndo]);

  const handleToggleTripStatus = async () => {
    if (!trip || currentMember?.role !== 'admin') return;
    const nextStatus = trip.status === 'closed' ? 'active' : 'closed';
    setTogglingStatus(true);
    try {
      await setTripStatus(trip.id, nextStatus);
      if (nextStatus === 'closed') {
        setActiveTab('analytics');
      }
    } catch (err) {
      setLoadError(err?.message || 'Could not update trip status.');
    } finally {
      setTogglingStatus(false);
    }
  };

  if (!isFirebaseConfigured) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6">
        <FirebaseSetupBanner />
        <div className="text-center">
          <button
            type="button"
            onClick={onBackHome}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="topo-canvas flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        <p className="mt-3 text-sm font-semibold text-slate-700">
          Syncing TripSplit workspace...
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Connecting live Firestore listeners for stops, members &amp; expenses
        </p>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-rose-500" />
          <h2 className="text-lg font-bold text-slate-900">Trip Not Found</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {loadError ||
              'This trip link may be invalid, deleted, or blocked by Firestore security rules.'}
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="mt-5 rounded-xl bg-brand-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-700"
          >
            Go to Home Page
          </button>
        </div>
      </div>
    );
  }

  // If this tab hasn't chosen or joined as a member yet, show lightweight Join screen
  if (!currentMember) {
    return (
      <JoinTripScreen
        trip={trip}
        members={members}
        onSelectMember={handleSelectMember}
        onBackHome={onBackHome}
      />
    );
  }

  return (
    <div className="topo-canvas min-h-screen pb-20 sm:pb-12">
      <TripHeader
        trip={trip}
        members={members}
        currentMember={currentMember}
        financials={financials}
        onBackHome={onBackHome}
        onSwitchMember={handleSelectMember}
        onToggleTripStatus={handleToggleTripStatus}
        togglingStatus={togglingStatus}
        canUndo={undoStack.length > 0}
        undoCount={undoStack.length}
        lastUndoLabel={undoStack[undoStack.length - 1]?.label || ''}
        isUndoing={isUndoing}
        onUndo={() => handleUndo()}
      />

      {loadError && (
        <div className="mx-auto mt-4 max-w-6xl px-4 sm:px-6">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            {loadError}
          </div>
        </div>
      )}

      {/* Desktop / Tablet Tab Bar */}
      <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
        <nav className="mb-5 flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-sm shadow-amber-900/5 backdrop-blur-sm no-scrollbar">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const badge =
              tab.id === 'expenses'
                ? expenses.length
                : tab.id === 'route'
                ? stops.length
                : tab.id === 'notes'
                ? pendingNotesCount
                : tab.id === 'members'
                ? members.length
                : null;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {badge !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Tab Content */}
        <Suspense fallback={<TabLoadingFallback />}>
          {activeTab === 'expenses' && (
            <ExpensesTab
              trip={trip}
              members={members}
              currentMember={currentMember}
              financials={financials}
              rawExpenses={expenses}
              onRecordAction={recordUndoableAction}
            />
          )}

          {activeTab === 'route' && (
            <RoutePlannerTab
              trip={trip}
              stops={stops}
              members={members}
              expenses={expenses}
              settlementRecords={settlementRecords}
              onRecordAction={recordUndoableAction}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsTab
              trip={trip}
              members={members}
              currentMember={currentMember}
              financials={financials}
              settlementRecords={settlementRecords}
              onToggleTripStatus={handleToggleTripStatus}
              togglingStatus={togglingStatus}
              onRecordAction={recordUndoableAction}
            />
          )}

          {activeTab === 'notes' && (
            <NotesTab
              trip={trip}
              notes={notes}
              currentMember={currentMember}
              onRecordAction={recordUndoableAction}
            />
          )}

          {activeTab === 'members' && (
            <MembersTab
              trip={trip}
              members={members}
              currentMember={currentMember}
              financials={financials}
              onRecordAction={recordUndoableAction}
            />
          )}
        </Suspense>
      </div>

      <UndoToast
        toast={toast}
        isUndoing={isUndoing}
        onUndo={(actionId) => handleUndo(actionId)}
        onDismiss={() => setToast(null)}
      />

      {pendingSwitchMember && (
        <PinPromptModal
          member={pendingSwitchMember}
          onClose={() => setPendingSwitchMember(null)}
          onVerified={(verifiedId) => {
            setPendingSwitchMember(null);
            setTabMemberId(tripId, verifiedId);
            setActiveMemberId(verifiedId);
          }}
        />
      )}
    </div>
  );
}
