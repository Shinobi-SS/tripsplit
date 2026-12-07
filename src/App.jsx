import React, { useEffect, useState } from 'react';
import HomePage from './components/HomePage.jsx';
import TripWorkspace from './components/TripWorkspace.jsx';

function readTripIdFromUrl() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('trip') || null;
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
      <TripWorkspace
        tripId={tripId}
        onBackHome={() => navigateToTrip(null)}
      />
    );
  }

  return <HomePage onNavigateToTrip={navigateToTrip} />;
}
