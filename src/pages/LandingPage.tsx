import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Fuel,
  ShieldCheck,
  Sun,
  AlertTriangle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { CorridorMap } from '../components/CorridorMap.tsx';
import { Link, useRouter } from '../lib/router.tsx';
import { useAuth } from '../lib/auth-context.tsx';
import type { StopDTO } from '../lib/types.ts';

const HERO_IMG = '/src/assets/images/hero_corridor_highway_1797955624249.jpg';

const SAMPLE_STOPS: StopDTO[] = [
  {
    id: 1,
    tripDayId: 1,
    tripId: 0,
    orderIndex: 0,
    name: 'San Francisco Embarcadero',
    category: 'rest',
    address: 'The Embarcadero, San Francisco, CA',
    lat: 37.7955,
    lng: -122.3937,
    elevationFt: 16,
    placeId: null,
    arrivalEta: '08:30',
    departureTime: '08:45',
    durationMin: 15,
    openHours: '00:00 - 23:59',
    verificationStatus: 'verified',
    placesVerified: true,
    hoursMatchArrival: true,
    routeChecked: true,
    isLocked: false,
    isScenic: false,
    isClosed: false,
    estimatedCost: 0,
    dietaryMatch: [],
    moodTag: 'Departure',
    notes: '',
    detourMin: 0,
    detourMi: 0,
    detourFuelCost: 0,
    driverHandoff: false,
    rangeWarning: null,
    sunsetFlag: false,
    rating: 4.8,
    sourceProvider: 'sample',
  },
  {
    id: 2,
    tripDayId: 1,
    tripId: 0,
    orderIndex: 1,
    name: 'Pigeon Point Lighthouse Vista',
    category: 'scenic',
    address: 'CA-1, Pescadero, CA',
    lat: 37.1817,
    lng: -122.3939,
    elevationFt: 115,
    placeId: null,
    arrivalEta: '09:58',
    departureTime: '10:33',
    durationMin: 35,
    openHours: '08:00 - 18:00',
    verificationStatus: 'verified',
    placesVerified: true,
    hoursMatchArrival: true,
    routeChecked: true,
    isLocked: false,
    isScenic: true,
    isClosed: false,
    estimatedCost: 0,
    dietaryMatch: [],
    moodTag: 'Coastal Bluff',
    notes: '',
    detourMin: 4,
    detourMi: 1.4,
    detourFuelCost: 0.25,
    driverHandoff: false,
    rangeWarning: null,
    sunsetFlag: false,
    rating: 4.8,
    sourceProvider: 'sample',
  },
  {
    id: 3,
    tripDayId: 1,
    tripId: 0,
    orderIndex: 2,
    name: 'Carmel Bakery & Lunch Pause',
    category: 'food',
    address: 'Ocean Ave, Carmel-by-the-Sea, CA',
    lat: 36.5552,
    lng: -121.9233,
    elevationFt: 220,
    placeId: null,
    arrivalEta: '12:14',
    departureTime: '13:09',
    durationMin: 55,
    openHours: '07:30 - 17:00',
    verificationStatus: 'verified',
    placesVerified: true,
    hoursMatchArrival: true,
    routeChecked: true,
    isLocked: false,
    isScenic: false,
    isClosed: false,
    estimatedCost: 42,
    dietaryMatch: ['Vegetarian'],
    moodTag: 'Village Pause',
    notes: '',
    detourMin: 0,
    detourMi: 0,
    detourFuelCost: 0,
    driverHandoff: true,
    rangeWarning: null,
    sunsetFlag: false,
    rating: 4.7,
    sourceProvider: 'sample',
  },
  {
    id: 4,
    tripDayId: 1,
    tripId: 0,
    orderIndex: 3,
    name: 'Bixby Creek Bridge Overlook',
    category: 'scenic',
    address: 'CA-1 Mile Marker 59, Big Sur, CA',
    lat: 36.3715,
    lng: -121.9017,
    elevationFt: 280,
    placeId: null,
    arrivalEta: '13:42',
    departureTime: '14:17',
    durationMin: 35,
    openHours: '06:00 - 20:00',
    verificationStatus: 'verified',
    placesVerified: true,
    hoursMatchArrival: true,
    routeChecked: true,
    isLocked: false,
    isScenic: true,
    isClosed: false,
    estimatedCost: 0,
    dietaryMatch: [],
    moodTag: 'Golden Hour',
    notes: '',
    detourMin: 0,
    detourMi: 0,
    detourFuelCost: 0,
    driverHandoff: false,
    rangeWarning: null,
    sunsetFlag: false,
    rating: 4.9,
    sourceProvider: 'sample',
  },
  {
    id: 5,
    tripDayId: 1,
    tripId: 0,
    orderIndex: 4,
    name: 'Big Sur River Inn Cabin',
    category: 'lodging',
    address: '46800 CA-1, Big Sur, CA',
    lat: 36.2704,
    lng: -121.8081,
    elevationFt: 240,
    placeId: null,
    arrivalEta: '14:58',
    departureTime: '14:58',
    durationMin: 0,
    openHours: 'Check-in 15:00 - 22:00',
    verificationStatus: 'verified',
    placesVerified: true,
    hoursMatchArrival: true,
    routeChecked: true,
    isLocked: true,
    isScenic: false,
    isClosed: false,
    estimatedCost: 340,
    dietaryMatch: [],
    moodTag: 'Locked Stay',
    notes: '',
    detourMin: 0,
    detourMi: 0,
    detourFuelCost: 0,
    driverHandoff: false,
    rangeWarning: null,
    sunsetFlag: false,
    rating: 4.6,
    sourceProvider: 'sample',
  },
];

export function LandingPage() {
  const { signInDemo, isAuthenticated } = useAuth();
  const { navigate } = useRouter();
  const [selectedStopId, setSelectedStopId] = useState<number>(4);
  const [demoLoading, setDemoLoading] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);

  const handleLaunchDemo = async () => {
    if (isAuthenticated) {
      navigate('/dashboard');
      return;
    }
    setDemoLoading(true);
    try {
      await signInDemo();
      navigate('/dashboard');
    } catch {
      navigate('/login');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <AppShell>
      {/* Hero Section */}
      <section className="py-10 lg:py-16">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="flex flex-col justify-center lg:col-span-5">
            <p className="text-xs font-medium tracking-wide text-spruce">
              Route-grounded planning · Daylight & range safety
            </p>
            <h1 className="mt-4 font-display text-4xl font-bold leading-[1.1] tracking-tight text-ink sm:text-5xl">
              Road trips built on real drive times, hours, and daylight.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-ink-secondary">
              CorridorAI pairs live map adapters with verification guardrails, detour cost math,
              elevation range buffers, and one-tap disruption re-planning—so booked stops stay
              locked and scenic overlooks never slip past dusk.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleLaunchDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-spruce px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-spruce-hover cursor-pointer disabled:opacity-60"
              >
                <span>{isAuthenticated ? 'Open Trips Workspace' : demoLoading ? 'Opening Demo…' : 'Try Demo Workspace'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                to={isAuthenticated ? '/settings' : '/signup'}
                className="inline-flex items-center rounded-lg border border-border-strong bg-white px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle"
              >
                {isAuthenticated ? 'Vehicle Preferences' : 'Create Account'}
              </Link>
            </div>
            <p className="mt-5 text-xs text-ink-muted">
              No setup required for Demo Traveler · Persisted PostgreSQL workspace · Google Sign-In ready
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[300px] overflow-hidden rounded-xl border border-border-hairline bg-surface-subtle lg:min-h-[430px]">
              {!heroImgError ? (
                <img
                  src={HERO_IMG}
                  alt="Aerial view of the Pacific Coast Highway winding along sunlit ocean cliffs"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0f5c5c] to-[#1e293b] text-white">
                  <Compass className="h-12 w-12 opacity-60" />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-5 text-white">
                <p className="font-mono text-xs tracking-wide text-slate-200 tabular-nums">
                  Sample corridor · CA-1 Big Sur · 156.4 mi · 3 verified overlooks
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column summary strip below hero */}
        <div className="mt-8 grid grid-cols-2 divide-y divide-border-hairline rounded-xl border border-border-hairline bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="font-mono text-2xl font-semibold text-ink tabular-nums">4 checks</p>
            <p className="mt-1 text-xs text-ink-muted">Places, hours, route & dusk window</p>
          </div>
          <div className="p-5">
            <p className="font-mono text-2xl font-semibold text-ink tabular-nums">+18% buffer</p>
            <p className="mt-1 text-xs text-ink-muted">EV & fuel climb reserve math</p>
          </div>
          <div className="p-5">
            <p className="font-mono text-2xl font-semibold text-ink tabular-nums">1-tap recovery</p>
            <p className="mt-1 text-xs text-ink-muted">Re-plan delays with locked stays</p>
          </div>
          <div className="p-5">
            <p className="font-mono text-2xl font-semibold text-ink tabular-nums">Diff & rollback</p>
            <p className="mt-1 text-xs text-ink-muted">Human-readable version history</p>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Grid */}
      <section id="capabilities" className="border-t border-border-hairline py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight text-ink">
            Four guardrails built for real highways
          </h2>
          <p className="mt-3 text-base text-ink-secondary">
            Generic chat itineraries drop closed bakeries and impossible mountain drives into your day.
            Every stop inside CorridorAI runs through deterministic verification checks before you depart.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-12">
          <div className="rounded-xl border border-border-hairline bg-white p-6 md:col-span-7">
            <div className="flex items-center gap-2 text-xs font-medium text-spruce">
              <ShieldCheck className="h-4 w-4" />
              <span>01. Verification Guardrails</span>
            </div>
            <h3 className="mt-3 font-display text-xl font-semibold text-ink">
              Every stop earns its place before you roll
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Each timeline row exposes four explicit verification checks: Places Verified, Hours Match Arrival Window,
              Route Checked, and Unverified Flag for prompt-drafted suggestions that still need confirmation.
            </p>
            <div className="mt-6 divide-y divide-border-hairline border-t border-border-hairline text-sm">
              <div className="flex items-center justify-between py-2.5">
                <span className="font-medium text-ink">Bixby Creek Bridge Overlook</span>
                <span className="text-xs font-medium text-verified">Places Verified · Hours OK</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="font-medium text-ink">Ragged Point Fuel & Rest</span>
                <span className="text-xs font-medium text-caution">Range Buffer Required</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="font-medium text-ink">Prompt-Suggested Cafe</span>
                <span className="text-xs font-medium text-flagged">Unverified Flag</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border-hairline bg-white p-6 md:col-span-5">
            <div className="flex items-center gap-2 text-xs font-medium text-spruce">
              <Fuel className="h-4 w-4" />
              <span>02. Detour Cost Calculator</span>
            </div>
            <h3 className="mt-3 font-display text-xl font-semibold text-ink">
              Know net detour cost before adding a stop
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Compare exact extra miles, minutes, and vehicle-specific fuel or kWh cost relative to the direct corridor leg before committing a stop to your day.
            </p>
            <div className="mt-6 grid grid-cols-3 gap-3 border-t border-border-hairline pt-4">
              <div>
                <p className="font-mono text-lg font-semibold text-ink tabular-nums">+14m</p>
                <p className="text-xs text-ink-muted">Net time</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-ink tabular-nums">+6.2 mi</p>
                <p className="text-xs text-ink-muted">Extra dist</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-ink tabular-nums">+$1.12</p>
                <p className="text-xs text-ink-muted">Fuel cost</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border-hairline bg-white p-6 md:col-span-5">
            <div className="flex items-center gap-2 text-xs font-medium text-spruce">
              <Sun className="h-4 w-4" />
              <span>03. Daylight Window Solver</span>
            </div>
            <h3 className="mt-3 font-display text-xl font-semibold text-ink">
              Protect scenic overlooks from dusk drift
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Automatically flags scenic viewpoints whose computed ETA approaches local sunset and offers one-click reordering while preserving locked hotel check-ins.
            </p>
          </div>

          <div className="rounded-xl border border-border-hairline bg-white p-6 md:col-span-7">
            <div className="flex items-center gap-2 text-xs font-medium text-spruce">
              <Clock className="h-4 w-4" />
              <span>04. One-Tap Disruption Re-Planner & Budget Ledger</span>
            </div>
            <h3 className="mt-3 font-display text-xl font-semibold text-ink">
              Adapt live when plans slip—and reconcile every receipt
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Trigger "Running 90 mins late", "Stop closed", or "Road block" to re-pack flexible stops around booked lodging. Track actual fuel, food, lodging, tolls, and activity receipts against your corridor estimate with full version diffs.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Sample Route Preview */}
      <section id="sample-corridor" className="border-t border-border-hairline py-16">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-ink">
              Interactive sample corridor
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Select any stop along Day 1 of San Francisco to Big Sur to inspect ETAs, elevation, and guardrails.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLaunchDemo}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-spruce hover:text-spruce-hover cursor-pointer"
          >
            <span>Open full editable workspace</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-xl border border-border-hairline bg-white lg:col-span-5">
            <div className="border-b border-border-hairline px-5 py-3.5 text-xs font-medium text-ink-muted">
              Day 1 · Bay Area to Big Sur · Sunset 18:32
            </div>
            <div className="divide-y divide-border-hairline">
              {SAMPLE_STOPS.map((stop, i) => {
                const active = stop.id === selectedStopId;
                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => setSelectedStopId(stop.id)}
                    className={`flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors cursor-pointer ${
                      active ? 'bg-spruce-soft' : 'hover:bg-canvas'
                    }`}
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-spruce font-mono text-xs font-semibold text-white">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink">{stop.name}</p>
                        <span className="font-mono text-xs text-ink-muted tabular-nums shrink-0">{stop.arrivalEta}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {stop.openHours}
                        {stop.driverHandoff ? ' · Driver handoff marker' : ''}
                        {stop.isLocked ? ' · Locked lodging' : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7">
            <CorridorMap
              stops={SAMPLE_STOPS}
              selectedStopId={selectedStopId}
              onSelectStop={(id) => id && setSelectedStopId(id)}
              heightClass="h-[410px]"
            />
          </div>
        </div>
      </section>

      {/* Grounded vs Ungrounded Benchmark */}
      <section id="comparison" className="border-t border-border-hairline py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight text-ink">
            Grounded corridors vs. ungrounded prompts
          </h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Sample benchmark across a 3-day Pacific Coast corridor before and after route verification checks.
          </p>
        </div>

        <div className="mt-8 overflow-x-auto rounded-xl border border-border-hairline bg-white">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-border-hairline bg-canvas text-xs font-semibold text-ink-secondary">
                <th className="px-5 py-3.5">Check</th>
                <th className="px-5 py-3.5">Grounded CorridorAI</th>
                <th className="px-5 py-3.5">Ungrounded Prompt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              <tr>
                <td className="px-5 py-3.5 font-medium text-ink">Venue Operating Hours</td>
                <td className="px-5 py-3.5 text-verified">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    Matched against ETA window
                  </span>
                </td>
                <td className="px-5 py-3.5 text-flagged">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" />
                    2 seasonally closed venues included
                  </span>
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-medium text-ink">Drive Time Realism</td>
                <td className="px-5 py-3.5 font-mono text-xs text-ink tabular-nums">6h 18m (grade-adjusted speed)</td>
                <td className="px-5 py-3.5 font-mono text-xs text-caution tabular-nums">4h 42m (unrealistic 65 mph avg)</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-medium text-ink">Daylight Scenic Window</td>
                <td className="px-5 py-3.5 text-ink">4 of 4 overlooks prior to sunset</td>
                <td className="px-5 py-3.5 text-caution">2 overlooks placed after dusk</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-medium text-ink">Elevation Fuel / EV Buffer</td>
                <td className="px-5 py-3.5 text-ink">Stop flagged before +1,400 ft climb</td>
                <td className="px-5 py-3.5 text-flagged">Range drop ignored on mountain leg</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
