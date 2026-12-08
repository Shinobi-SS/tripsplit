import React, { Suspense, lazy, useEffect, useState } from 'react';
import HomePage from './components/HomePage.jsx';

const TripWorkspace = lazy(() => import('./components/TripWorkspace.jsx'));

function readTripIdFromUrl() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('trip') || null;
}

function WorkspaceFallback() {
  return (
    <div className="topo-canvas flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      <p className="mt-3 text-sm font-semibold text-slate-700">
        Loading TripSplit workspace...
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Connecting live trip data &amp; tools
      </p>
    </div>
  );
}

export default function App() {
  const [tripId, setTripId] = useState(() => readTripIdFromUrl());

  useEffect(() => {
    const handlePopState = () => {
      setTripId(readTripIdFromUrl());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToTrip = (nextTripId) => {
    const url = new URL(window.location.href);
    if (nextTripId) {
      url.searchParams.set('trip', nextTripId);
    } else {
      url.searchParams.delete('trip');
    }
    window.history.pushState({}, '', url.toString());
    setTripId(nextTripId || null);
  };

  if (tripId) {
    return (
      <Suspense fallback={<WorkspaceFallback />}>
        <TripWorkspace
          key={tripId}
          tripId={tripId}
          onBackHome={() => navigateToTrip(null)}
        />
      </Suspense>
    );
  }

  return <HomePage onNavigateToTrip={navigateToTrip} />;
}
