import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { Link, useRouter } from '../lib/router.tsx';
import { useAuth } from '../lib/auth-context.tsx';
import { formatDistance, formatDuration, formatMoneyCompact } from '../lib/format.ts';
import type { TripSummaryDTO } from '../lib/types.ts';

export function DashboardPage() {
  const { authFetch, user } = useAuth();
  const { navigate } = useRouter();

  const [trips, setTrips] = useState<TripSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'active' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [wizardOpen, setWizardOpen] = useState(false);

  // Wizard form state
  const [title, setTitle] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [prompt, setPrompt] = useState('');
  const [totalBudget, setTotalBudget] = useState(1200);
  const [dayCount, setDayCount] = useState(2);
  const [vehicleType, setVehicleType] = useState<'gas' | 'ev' | 'hybrid'>(user?.vehicleType ?? 'gas');
  const [creating, setCreating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadTrips = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/trips');
      if (!res.ok) throw new Error('Unable to load your trips.');
      const data = (await res.json()) as { trips: TripSummaryDTO[] };
      setTrips(data.trips);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your trips.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrips();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.origin.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q)
      );
    });
  }, [trips, statusFilter, search]);

  const totals = useMemo(() => {
    const budget = trips.reduce((acc, t) => acc + t.totalBudget, 0);
    const spent = trips.reduce((acc, t) => acc + t.spentTotal, 0);
    const verified = trips.reduce((acc, t) => acc + t.verifiedCount, 0);
    const stops = trips.reduce((acc, t) => acc + t.stopCount, 0);
    return { budget, spent, verified, stops };
  }, [trips]);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !origin.trim() || !destination.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await authFetch('/api/trips', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          origin: origin.trim(),
          destination: destination.trim(),
          prompt: prompt.trim() || undefined,
          totalBudget: Number(totalBudget) || 1200,
          dayCount,
          vehicleType,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error || 'Could not create trip.');
      }
      const data = (await res.json()) as { trip: { id: number } };
      setWizardOpen(false);
      navigate(`/trips/${data.trip.id}/planner`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create trip.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteTrip = async (tripId: number) => {
    setConfirmDeleteId(null);
    const prev = trips;
    setTrips((list) => list.filter((t) => t.id !== tripId));
    try {
      const res = await authFetch(`/api/trips/${tripId}`, { method: 'DELETE' });
      if (!res.ok) {
        setTrips(prev);
        setError('Could not delete trip.');
      }
    } catch {
      setTrips(prev);
      setError('Could not delete trip.');
    }
  };

  const units = user?.preferredUnits ?? 'mi';
  const currency = user?.currency ?? 'USD';

  return (
    <AppShell>
      <div className="py-8">
        {/* Header Row */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
              Saved Road Trips
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Manage active corridors, budget variance, and post-trip wrap-ups.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setVehicleType(user?.vehicleType ?? 'gas');
              setWizardOpen(true);
            }}
            className="inline-flex items-center gap-2 self-start rounded-lg bg-spruce px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-spruce-hover cursor-pointer sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>New Road Trip</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-6 grid grid-cols-2 divide-y divide-border-hairline rounded-xl border border-border-hairline bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="text-xs text-ink-muted">Total Corridors</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">{trips.length}</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-ink-muted">Planned Budget</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">
              {formatMoneyCompact(totals.budget, currency)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-ink-muted">Logged Actuals</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">
              {formatMoneyCompact(totals.spent, currency)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-ink-muted">Verified Stops</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-verified tabular-nums">
              {totals.verified} / {totals.stops}
            </p>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-1 rounded-lg bg-surface-subtle p-1">
            {(['all', 'active', 'draft', 'completed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-ink shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, origin, destination…"
              className="w-full rounded-lg border border-border-hairline bg-white py-2 pl-9 pr-3 text-sm text-ink outline-none focus:border-spruce"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-flagged-soft px-4 py-3 text-sm text-flagged">
            {error}
          </div>
        )}

        {/* Trips Grid */}
        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="overflow-hidden rounded-xl border border-border-hairline bg-white">
                <div className="h-44 animate-pulse bg-surface-subtle" />
                <div className="space-y-3 p-5">
                  <div className="h-5 w-2/3 animate-pulse rounded bg-surface-subtle" />
                  <div className="h-4 w-full animate-pulse rounded bg-surface-subtle" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-surface-subtle" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-10 rounded-xl border border-border-hairline bg-white px-6 py-16 text-center">
            <Compass className="mx-auto h-10 w-10 text-ink-muted" />
            <h2 className="mt-4 font-display text-lg font-semibold text-ink">No trips match your view</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Adjust your filters or launch the wizard to draft a new corridor.
            </p>
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-spruce px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>New Road Trip</span>
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((trip) => (
              <article
                key={trip.id}
                className="flex flex-col overflow-hidden rounded-xl border border-border-hairline bg-white transition-colors hover:border-border-strong"
              >
                <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-[#0f5c5c] to-[#1e293b]">
                  {trip.coverImageUrl && (
                    <img
                      src={trip.coverImageUrl}
                      alt={trip.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                    <span className="capitalize font-medium text-spruce">{trip.status}</span>
                    <span className="font-mono tabular-nums">
                      {trip.dayCount} {trip.dayCount === 1 ? 'day' : 'days'} · {trip.verifiedCount}/{trip.stopCount} verified
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-lg font-semibold leading-snug text-ink">
                    {trip.title}
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    {trip.origin} → {trip.destination}
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm text-ink-secondary">
                    {trip.subtitle}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-border-hairline pt-3 text-xs text-ink-secondary font-mono tabular-nums">
                    <span>{formatDistance(trip.totalDistanceMi, units)} · {formatDuration(trip.totalDriveMin)}</span>
                    <span>{formatMoneyCompact(trip.spentTotal, currency)} / {formatMoneyCompact(trip.totalBudget, currency)}</span>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 pt-1">
                    <Link
                      to={`/trips/${trip.id}/planner`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-spruce px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-spruce-hover whitespace-nowrap"
                    >
                      <span>Open Planner</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <div className="flex items-center gap-3 text-xs font-medium text-ink-secondary">
                      <Link to={`/trips/${trip.id}/manage`} className="hover:text-ink">
                        Manage
                      </Link>
                      <Link to={`/trips/${trip.id}/summary`} className="hover:text-ink">
                        Summary
                      </Link>
                      {confirmDeleteId === trip.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteTrip(trip.id)}
                            className="rounded bg-flagged px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(trip.id)}
                          className="text-ink-muted hover:text-flagged cursor-pointer"
                          aria-label={`Delete ${trip.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* New Road Trip Wizard Modal */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border-hairline bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">New Road Trip Wizard</h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Draft a corridor with vehicle range, pacing, and optional natural-language instructions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
                aria-label="Close wizard"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTrip} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Trip Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Oregon Coast Lighthouse Run"
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary">Origin</label>
                  <input
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="Portland, OR"
                    className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary">Destination</label>
                  <input
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Crescent City, CA"
                    className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary">
                  Natural-Language Trip Prompt (optional)
                </label>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Scenic overlooks before sunset, vegetarian bakeries, easy coffee stops, and EV charging ahead of coastal climbs."
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary">Days</label>
                  <select
                    value={dayCount}
                    onChange={(e) => setDayCount(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-white px-2.5 py-2 text-sm outline-none focus:border-spruce"
                  >
                    <option value={1}>1 day</option>
                    <option value={2}>2 days</option>
                    <option value={3}>3 days</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary">Vehicle</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as 'gas' | 'ev' | 'hybrid')}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-white px-2.5 py-2 text-sm outline-none focus:border-spruce"
                  >
                    <option value="gas">Gas</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="ev">Electric (EV)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary">Budget ({currency})</label>
                  <input
                    type="number"
                    min={50}
                    max={50000}
                    value={totalBudget}
                    onChange={(e) => setTotalBudget(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-border-strong px-2.5 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setWizardOpen(false)}
                  className="rounded-lg border border-border-strong px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-spruce px-5 py-2 text-sm font-semibold text-white hover:bg-spruce-hover cursor-pointer disabled:opacity-60"
                >
                  {creating ? 'Generating Corridor…' : 'Create Trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
