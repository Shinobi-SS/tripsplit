import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  Coffee,
  Compass,
  Hash,
  Loader2,
  MapPin,
  Plus,
  PlusCircle,
  Route,
  Sparkles,
  Train,
  Trash2,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { CURRENCIES, TRAVEL_MODES } from '../utils/constants.js';
import { isFirebaseConfigured } from '../lib/firebaseConfig.js';
import {
  getOffsetDateKey,
  getRecentTrips,
  removeRecentTrip,
  saveCachedMemberPin,
  saveRecentTrip,
  setTabMemberId,
} from '../utils/session.js';
import FirebaseSetupBanner from './FirebaseSetupBanner.jsx';

function parseCityTokens(raw) {
  return String(raw || '')
    .split(/\s*(?:->|→|,|;)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export default function HomePage({ onNavigateToTrip }) {
  const [recentTrips, setRecentTrips] = useState(() => getRecentTrips());

  // Create Trip Form
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [stopInputs, setStopInputs] = useState(['']);
  const [defaultTravelMode, setDefaultTravelMode] = useState('train');
  const [startDate, setStartDate] = useState(() => getOffsetDateKey(0));
  const [endDate, setEndDate] = useState(() => getOffsetDateKey(3));
  const [currency, setCurrency] = useState('INR');
  const [creatorName, setCreatorName] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Join by Code
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  // Demo Trip
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [demoError, setDemoError] = useState('');

  const handleLaunchDemo = async () => {
    setDemoError('');
    if (!isFirebaseConfigured) {
      setDemoError('Please configure Firebase in .env.local first to write the demo trip.');
      return;
    }
    setLaunchingDemo(true);
    try {
      const { createDemoRajasthanTrip } = await import('../services/tripService.js');
      const result = await createDemoRajasthanTrip();
      setTabMemberId(result.tripId, result.memberId);
      saveRecentTrip(result.tripSummary);
      onNavigateToTrip(result.tripId);
    } catch (err) {
      setDemoError(err?.message || 'Could not create demo trip. Check Firestore rules and network.');
    } finally {
      setLaunchingDemo(false);
    }
  };

  const parsedOriginTokens = parseCityTokens(origin);
  const resolvedOriginPreview = parsedOriginTokens[0] || '';
  const resolvedStopsPreview = [
    ...parsedOriginTokens.slice(1),
    ...stopInputs.flatMap((val) => parseCityTokens(val)),
  ];

  const handleStopChange = (index, value) => {
    setStopInputs((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const handleStopBlur = (index) => {
    const tokens = parseCityTokens(stopInputs[index]);
    if (tokens.length > 1) {
      setStopInputs((prev) => {
        const next = [...prev];
        next.splice(index, 1, ...tokens);
        return next;
      });
    }
  };

  const handleOriginBlur = () => {
    const tokens = parseCityTokens(origin);
    if (tokens.length > 1) {
      setOrigin(tokens[0]);
      setStopInputs((prev) => {
        const existingNonEmpty = prev.filter((item) => item.trim());
        return [...tokens.slice(1), ...existingNonEmpty];
      });
    }
  };

  const handleAddStopInput = () => {
    setStopInputs((prev) => [...prev, '']);
  };

  const handleRemoveStopInput = (index) => {
    setStopInputs((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));
  };

  const handleCreateTrip = async (e) => {
    e.preventDefault();
    setCreateError('');

    if (!isFirebaseConfigured) {
      setCreateError('Firebase is not configured yet. Add your credentials to .env.local.');
      return;
    }

    const originTokens = parseCityTokens(origin);
    const parsedOrigin = originTokens[0] || '';
    const parsedStops = [
      ...originTokens.slice(1),
      ...stopInputs.flatMap((val) => parseCityTokens(val)),
    ];

    if (!name.trim() || !parsedOrigin || parsedStops.length === 0 || !creatorName.trim()) {
      setCreateError(
        'Please fill in trip name, starting city, at least one destination stop, and your name.'
      );
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setCreateError('End date cannot be earlier than start date.');
      return;
    }
    const cleanedPin = adminPin.trim();
    if (cleanedPin && !/^\d{4}$/.test(cleanedPin)) {
      setCreateError('Admin PIN must be exactly 4 digits (or leave blank).');
      return;
    }

    setCreating(true);
    try {
      const { createTrip } = await import('../services/tripService.js');
      const result = await createTrip({
        name,
        origin: parsedOrigin,
        stops: parsedStops,
        destination: parsedStops[parsedStops.length - 1],
        defaultTravelMode,
        startDate,
        endDate,
        currency,
        creatorName,
        adminPin: cleanedPin,
      });
      setTabMemberId(result.tripId, result.memberId);
      if (cleanedPin) {
        saveCachedMemberPin(result.tripId, result.memberId, cleanedPin);
      }
      saveRecentTrip({
        id: result.tripId,
        name: name.trim(),
        origin: result.origin || parsedOrigin,
        destination: result.destination || parsedStops[parsedStops.length - 1],
        joinCode: result.joinCode,
        currency,
      });
      onNavigateToTrip(result.tripId);
    } catch (err) {
      setCreateError(err?.message || 'Failed to create trip. Verify your Firestore setup.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    setJoinError('');

    if (!isFirebaseConfigured) {
      setJoinError('Firebase is not configured yet. Add your credentials to .env.local.');
      return;
    }

    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      setJoinError('Enter the 6-character trip join code.');
      return;
    }

    setJoining(true);
    try {
      const { findTripByJoinCode } = await import('../services/tripService.js');
      const trip = await findTripByJoinCode(cleaned);
      if (!trip) {
        setJoinError(`No trip found with code "${cleaned}". Double-check and try again.`);
        return;
      }
      saveRecentTrip(trip);
      onNavigateToTrip(trip.id);
    } catch (err) {
      setJoinError(err?.message || 'Unable to look up join code.');
    } finally {
      setJoining(false);
    }
  };

  const handleRemoveRecent = (tripId) => {
    removeRecentTrip(tripId);
    setRecentTrips(getRecentTrips());
  };

  return (
    <div className="topo-canvas min-h-screen">
      {/* Top Navbar */}
      <header className="border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">TripSplit</span>
              <span className="ml-2 hidden rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 sm:inline-block">
                Real-Time Group Sync
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="hidden sm:inline">No-signup name joining · Exact integer splits</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <FirebaseSetupBanner />

        {/* Hero + One-Click Demo with Lively Multi-Modal Travel Illustration */}
        <section className="relative mb-8 overflow-hidden rounded-3xl border border-amber-200/80 bg-gradient-to-br from-sky-100 via-[#fef6e8] to-orange-100/90 p-6 pb-24 shadow-md sm:p-8 sm:pb-28">
          {/* Decorative Travel Scene SVG (Sky-to-Sunset + Flight Arc + Viaduct Train + Road Campervan + Scooter) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            {/* Warm sunset & sky glows (softer behind text) */}
            <div className="absolute -right-12 -top-14 h-64 w-64 rounded-full bg-gradient-to-br from-amber-300/45 via-orange-200/35 to-transparent blur-2xl" />
            <div className="absolute -left-10 top-12 h-48 w-48 rounded-full bg-sky-200/35 blur-2xl" />

            {/* Overhead Dotted Flight Arc + Airplane (soft behind text) */}
            <svg
              viewBox="0 0 1200 480"
              preserveAspectRatio="xMidYMid slice"
              className="absolute inset-0 h-full w-full"
            >
              {/* Soft sky clouds */}
              <g fill="#ffffff" fillOpacity="0.6">
                <ellipse cx="180" cy="68" rx="46" ry="15" />
                <ellipse cx="212" cy="64" rx="28" ry="12" />
                <ellipse cx="940" cy="58" rx="54" ry="16" />
                <ellipse cx="980" cy="54" rx="30" ry="12" />
              </g>

              {/* Dotted flight arc curving overhead */}
              <path
                d="M 70 190 Q 430 18 890 122"
                fill="none"
                stroke="#0f766e"
                strokeOpacity="0.24"
                strokeWidth="2.2"
                strokeDasharray="7 7"
              />
              <path
                d="M 890 122 Q 1030 154 1140 126"
                fill="none"
                stroke="#ea580c"
                strokeOpacity="0.22"
                strokeWidth="1.8"
                strokeDasharray="5 6"
              />

              {/* Cheerful Airplane along the arc */}
              <g transform="translate(658, 66) rotate(5) scale(1.2)">
                <path
                  d="M0 0 L20 5 L8 9 L10 16 L6 16 L3 10 L-5 11 L-7 15 L-10 15 L-8 9 L-12 5 L-7 5 L-5 7 L3 6 L6 0 Z"
                  fill="#0f766e"
                  fillOpacity="0.7"
                />
                <circle cx="9" cy="6" r="1.2" fill="#ffffff" fillOpacity="0.85" />
              </g>

              {/* Destination map pin on the flight arc */}
              <g transform="translate(890, 122)">
                <circle r="10" fill="#ea580c" fillOpacity="0.16" />
                <circle r="4.5" fill="#ea580c" fillOpacity="0.7" />
              </g>
            </svg>

            {/* Bottom Scenic Multi-Modal Transport Horizon (opacity-85) */}
            <svg
              viewBox="0 0 1200 165"
              preserveAspectRatio="xMidYMax slice"
              className="absolute inset-x-0 bottom-0 h-24 w-full opacity-85 sm:h-28"
            >
              {/* Distant warm sage & sandstone hills */}
              <path
                d="M0 95 Q 150 38, 320 78 T 660 66 T 980 82 T 1200 56 L1200 165 L0 165 Z"
                fill="#99d5c9"
                fillOpacity="0.55"
              />
              <path
                d="M0 112 Q 210 62, 430 96 T 840 82 T 1200 100 L1200 165 L0 165 Z"
                fill="#52b7a0"
                fillOpacity="0.45"
              />

              {/* Stone Railway Viaduct Bridge across the hills */}
              <g>
                <rect x="40" y="92" width="440" height="8" rx="3" fill="#d97706" fillOpacity="0.65" />
                {/* Viaduct arches */}
                <path
                  d="M65 100 L65 135 L90 135 L90 112 A 18 18 0 0 1 126 112 L126 135 L155 135 L155 112 A 18 18 0 0 1 191 112 L191 135 L220 135 L220 112 A 18 18 0 0 1 256 112 L256 135 L285 135 L285 112 A 18 18 0 0 1 321 112 L321 135 L350 135 L350 112 A 18 18 0 0 1 386 112 L386 135 L415 135 L415 112 A 18 18 0 0 1 451 112 L451 135 L468 135 L468 100 Z"
                  fill="#b45309"
                  fillOpacity="0.42"
                />

                {/* Mountain Train (Locomotive + 2 Passenger Coaches) */}
                <g transform="translate(132, 74)">
                  {/* Coach 2 */}
                  <rect x="0" y="3" width="52" height="15" rx="3" fill="#0284c7" />
                  <rect x="6" y="6" width="8" height="6" rx="1" fill="#e0f2fe" />
                  <rect x="18" y="6" width="8" height="6" rx="1" fill="#e0f2fe" />
                  <rect x="30" y="6" width="8" height="6" rx="1" fill="#e0f2fe" />
                  <rect x="42" y="6" width="6" height="6" rx="1" fill="#e0f2fe" />
                  <rect x="52" y="12" width="5" height="2" fill="#334155" />

                  {/* Coach 1 */}
                  <rect x="57" y="3" width="52" height="15" rx="3" fill="#0ea5e9" />
                  <rect x="63" y="6" width="8" height="6" rx="1" fill="#e0f2fe" />
                  <rect x="75" y="6" width="8" height="6" rx="1" fill="#e0f2fe" />
                  <rect x="87" y="6" width="8" height="6" rx="1" fill="#e0f2fe" />
                  <rect x="99" y="6" width="6" height="6" rx="1" fill="#e0f2fe" />
                  <rect x="109" y="12" width="5" height="2" fill="#334155" />

                  {/* Engine */}
                  <path
                    d="M114 3 L156 3 C162 3 166 7 168 14 L168 18 L114 18 Z"
                    fill="#ea580c"
                  />
                  <rect x="114" y="13" width="54" height="3" fill="#facc15" />
                  <path d="M148 5 L159 5 L163 11 L148 11 Z" fill="#fef3c7" />
                  <rect x="122" y="6" width="9" height="5" rx="1" fill="#fef3c7" />
                  <rect x="135" y="6" width="9" height="5" rx="1" fill="#fef3c7" />
                </g>
              </g>

              {/* Stylized pine trees along hills */}
              <g fill="#0f766e" fillOpacity="0.6">
                <polygon points="535,108 545,82 555,108" />
                <polygon points="552,112 560,90 568,112" />
                <polygon points="1030,104 1041,76 1052,104" />
                <polygon points="1052,108 1061,84 1070,108" />
                <polygon points="1135,106 1145,80 1155,106" />
              </g>

              {/* Foreground green valley & winding scenic road */}
              <path
                d="M0 124 Q 260 105, 560 120 T 1200 112 L1200 165 L0 165 Z"
                fill="#147e6b"
                fillOpacity="0.35"
              />
              <path
                d="M0 144 Q 320 116, 650 136 T 1200 128 L1200 165 L0 165 Z"
                fill="#334155"
                fillOpacity="0.82"
              />
              <path
                d="M10 154 Q 320 126, 650 146 T 1190 138"
                fill="none"
                stroke="#fef3c7"
                strokeOpacity="0.75"
                strokeWidth="2.5"
                strokeDasharray="14 14"
              />

              {/* Cheerful Road-Trip Campervan / Cab cruising on the road */}
              <g transform="translate(650, 102)">
                {/* Luggage / surfboard rack */}
                <rect x="14" y="0" width="32" height="4" rx="2" fill="#f59e0b" />
                <rect x="18" y="4" width="24" height="2" fill="#78350f" />
                {/* Van body */}
                <path
                  d="M6 12 C6 8 10 6 15 6 L54 6 C61 6 66 10 68 18 L70 28 C70 30 68 32 65 32 L8 32 C5 32 4 30 4 27 Z"
                  fill="#14b8a6"
                />
                <path d="M4 20 L69 20 L70 28 C70 30 68 32 65 32 L8 32 C5 32 4 30 4 27 Z" fill="#fef3c7" />
                {/* Windows */}
                <rect x="11" y="9" width="12" height="8" rx="1.5" fill="#e0f2fe" />
                <rect x="27" y="9" width="12" height="8" rx="1.5" fill="#e0f2fe" />
                <path d="M43 9 L55 9 C59 9 61 12 62 17 L43 17 Z" fill="#e0f2fe" />
                {/* Headlight */}
                <circle cx="67" cy="24" r="2.2" fill="#facc15" />
                {/* Wheels */}
                <circle cx="19" cy="32" r="6" fill="#0f172a" />
                <circle cx="19" cy="32" r="2.6" fill="#e2e8f0" />
                <circle cx="54" cy="32" r="6" fill="#0f172a" />
                <circle cx="54" cy="32" r="2.6" fill="#e2e8f0" />
              </g>

              {/* Rider on a Scooter / Bike */}
              <g transform="translate(885, 105)">
                {/* Rider */}
                <circle cx="15" cy="6" r="4" fill="#f97316" />
                <path d="M13 6 L19 6" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
                <path d="M14 10 L11 19 L17 20" stroke="#7c3aed" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                {/* Scooter body */}
                <path
                  d="M6 22 Q 16 20 22 25 L28 16 L31 16"
                  fill="none"
                  stroke="#fb7185"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <circle cx="8" cy="28" r="4.5" fill="#0f172a" />
                <circle cx="8" cy="28" r="1.8" fill="#e2e8f0" />
                <circle cx="29" cy="28" r="4.5" fill="#0f172a" />
                <circle cx="29" cy="28" r="1.8" fill="#e2e8f0" />
              </g>
            </svg>
          </div>

          <div className="relative z-10 grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-300/70 bg-white/90 px-3 py-1 text-xs font-semibold text-brand-800 shadow-sm backdrop-blur-sm">
                <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                Multi-Stop Route Planner + Smart Fair Splits
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Plan routes together.{' '}
                <span className="text-brand-700">Split every rupee fairly.</span>
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">
                Build multi-stop itineraries, handle late joiners and early leavers automatically,
                prevent rounding drift with integer-paisa math, and settle up in the fewest possible
                transfers.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleLaunchDemo}
                  disabled={launchingDemo}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {launchingDemo ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Try Demo Trip (Rajasthan)
                </button>

                <span className="rounded-lg bg-white/85 px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-sm">
                  Creates a fresh 6-day Delhi → Udaipur trip with 4 converging travelers
                </span>
              </div>

              {demoError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {demoError}
                </div>
              )}
            </div>

            {/* Feature Pills */}
            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
              <div className="rounded-2xl border border-white/90 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
                <MapPin className="mb-2 h-5 w-5 text-brand-600" />
                <h3 className="text-sm font-semibold text-slate-900">Insert Stops Anywhere</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Add stops between any two legs with train, cab, bus, flight, bike, or walk modes.
                </p>
              </div>
              <div className="rounded-2xl border border-white/90 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
                <Users className="mb-2 h-5 w-5 text-sky-600" />
                <h3 className="text-sm font-semibold text-slate-900">Late Joiner Logic</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Auto-includes only members active on the expense date, with Admin override.
                </p>
              </div>
              <div className="rounded-2xl border border-white/90 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
                <Wallet className="mb-2 h-5 w-5 text-amber-600" />
                <h3 className="text-sm font-semibold text-slate-900">Zero Rounding Drift</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Exact integer cents/paise math &amp; greedy min-cash-flow settlement plans.
                </p>
              </div>
              <div className="rounded-2xl border border-white/90 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
                <Hash className="mb-2 h-5 w-5 text-violet-600" />
                <h3 className="text-sm font-semibold text-slate-900">2-Tab Instant Testing</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Share a 6-char code or <code className="text-[11px]">?trip=ID</code> link to join
                  as another user.
                </p>
              </div>
            </div>
          </div>

          {/* Playful "Trip Vibes" Floating Sticker Pills along the horizon (hidden on narrow mobile) */}
          <div
            aria-hidden="true"
            className="relative z-10 mt-6 hidden flex-wrap items-center justify-center gap-3 md:flex lg:justify-between lg:px-4"
          >
            <span className="inline-flex -rotate-2 items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50/95 px-3 py-1 text-xs font-semibold text-rose-800 shadow-sm">
              <Utensils className="h-3.5 w-3.5 text-rose-500" />
              Midnight Pizza
            </span>
            <span className="inline-flex rotate-2 items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50/95 px-3 py-1 text-xs font-semibold text-sky-800 shadow-sm">
              <Train className="h-3.5 w-3.5 text-sky-600" />
              Window-Seat Trains
            </span>
            <span className="inline-flex -rotate-1 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/95 px-3 py-1 text-xs font-semibold text-amber-900 shadow-sm">
              <Coffee className="h-3.5 w-3.5 text-amber-600" />
              Highway Chai Stops
            </span>
            <span className="inline-flex rotate-2 items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50/95 px-3 py-1 text-xs font-semibold text-violet-800 shadow-sm">
              <Camera className="h-3.5 w-3.5 text-violet-600" />
              Group Memories
            </span>
          </div>
        </section>

        {/* Main Grid: Create Trip + Join Trip */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Create Trip Card */}
          <section className="rounded-3xl border border-slate-200/90 border-t-4 border-t-teal-500 bg-white/95 p-6 shadow-md shadow-amber-900/5 lg:col-span-7">
            <div className="mb-5 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <PlusCircle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Start a New Trip</h2>
                <p className="text-xs text-slate-500">
                  You&apos;ll be the Trip Admin and get a shareable invite link &amp; join code.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateTrip} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Trip Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Spiti Valley Roadtrip"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Starting City
                  </label>
                  <input
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    onBlur={handleOriginBlur}
                    placeholder="e.g. Delhi"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Default Mode Between Stops
                  </label>
                  <select
                    value={defaultTravelMode}
                    onChange={(e) => setDefaultTravelMode(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  >
                    {TRAVEL_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Dynamic Route Stops Builder */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:col-span-2">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Route className="h-3.5 w-3.5 text-brand-600" />
                      Route Stops
                    </label>
                    <button
                      type="button"
                      onClick={handleAddStopInput}
                      className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-100"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Another Destination
                    </button>
                  </div>

                  <div className="space-y-2">
                    {stopInputs.map((stopVal, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={stopVal}
                          onChange={(e) => handleStopChange(idx, e.target.value)}
                          onBlur={() => handleStopBlur(idx)}
                          placeholder={
                            idx === 0
                              ? 'e.g. Jaipur (or Jaipur, Udaipur, Jaisalmer)'
                              : `Stop #${idx + 1} city`
                          }
                          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                        />
                        {stopInputs.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveStopInput(idx)}
                            title="Remove stop"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <p className="mt-2 text-[11px] text-slate-500">
                    Tip: Paste or type comma/arrow-separated cities (e.g.{' '}
                    <span className="font-medium text-slate-700">Jaipur -&gt; Udaipur -&gt; Jaisalmer</span>
                    ) to split them into ordered stops automatically.
                  </p>

                  {resolvedOriginPreview && resolvedStopsPreview.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-brand-100 bg-white px-3 py-2 text-[11px]">
                      <span className="font-semibold text-slate-500">Route Preview:</span>
                      {[resolvedOriginPreview, ...resolvedStopsPreview].map((city, idx, arr) => (
                        <React.Fragment key={`${city}-${idx}`}>
                          <span className="rounded-md bg-brand-50 px-1.5 py-0.5 font-semibold text-brand-800">
                            {city}
                          </span>
                          {idx < arr.length - 1 && (
                            <span className="text-slate-400">→</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Base Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol.trim()}) — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Your Name (Trip Admin)
                  </label>
                  <input
                    type="text"
                    value={creatorName}
                    onChange={(e) => setCreatorName(e.target.value)}
                    placeholder="e.g. Aman"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Admin 4-Digit PIN <span className="font-normal text-slate-400">(optional — prevents impersonation)</span>
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 1234 (leave blank for no PIN)"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 sm:max-w-xs"
                  />
                </div>
              </div>

              {createError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {createError}
                </div>
              )}

              <button
                type="submit"
                disabled={creating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                Create Trip &amp; Open Planner
              </button>
            </form>
          </section>

          {/* Right Column: Join by Code + Recent Trips */}
          <div className="space-y-6 lg:col-span-5">
            <section className="rounded-3xl border border-slate-200/90 border-t-4 border-t-sky-500 bg-white/95 p-6 shadow-md shadow-amber-900/5">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <Hash className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Join with Code</h2>
                  <p className="text-xs text-slate-500">
                    Enter the 6-character code shared by your Trip Admin.
                  </p>
                </div>
              </div>

              <form onSubmit={handleJoinByCode} className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. R7K4M2"
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-mono text-sm font-semibold uppercase tracking-widest text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                  <button
                    type="submit"
                    disabled={joining}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
                  >
                    {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Join'}
                  </button>
                </div>

                {joinError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {joinError}
                  </p>
                )}
              </form>
            </section>

            {/* Recent Trips */}
            <section className="rounded-3xl border border-slate-200/90 border-t-4 border-t-amber-500 bg-white/95 p-6 shadow-md shadow-amber-900/5">
              <h2 className="text-base font-bold text-slate-900">Recent Trips on This Browser</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Jump back into trips you created or visited recently.
              </p>

              {recentTrips.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center text-xs text-slate-500">
                  No recent trips yet. Create a trip or click{' '}
                  <span className="font-semibold text-brand-700">Try Demo Trip (Rajasthan)</span>{' '}
                  above!
                </div>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {recentTrips.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-brand-200 hover:bg-brand-50/30"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigateToTrip(t.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-sm font-semibold text-slate-900">{t.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>
                            {t.origin} → {t.destination}
                          </span>
                          {t.joinCode && (
                            <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                              {t.joinCode}
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveRecent(t.id)}
                        title="Remove from recent list"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
