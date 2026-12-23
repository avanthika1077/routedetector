import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Fuel,
  Lock,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { TripNav } from '../components/TripNav.tsx';
import { CorridorMap } from '../components/CorridorMap.tsx';
import { BenchmarkModal } from '../components/BenchmarkModal.tsx';
import { useAuth } from '../lib/auth-context.tsx';
import { useRouter } from '../lib/router.tsx';
import {
  categoryLabel,
  formatDistance,
  formatDuration,
  formatElevation,
  formatMoney,
} from '../lib/format.ts';
import type { BenchmarkResultDTO, DetourCandidateDTO, TripDetailDTO } from '../lib/types.ts';

const DIETARY_OPTIONS = ['Vegetarian', 'Vegan', 'Gluten-Free', 'Local Seafood', 'Coastal Coffee'];
const MOOD_OPTIONS = ['Scenic Coast', 'Golden Hour', 'Slow Morning', 'Easy Trails', 'Range Buffer'];

export function PlannerPage({ tripId }: { tripId: number }) {
  const { authFetch, user } = useAuth();
  const { navigate } = useRouter();

  const [trip, setTrip] = useState<TripDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeDayId, setActiveDayId] = useState<number | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Prompt bar
  const [promptInput, setPromptInput] = useState('');

  // Detour drawer
  const [detourOpen, setDetourOpen] = useState(false);
  const [detourQuery, setDetourQuery] = useState('');
  const [detourLoading, setDetourLoading] = useState(false);
  const [detourCandidates, setDetourCandidates] = useState<DetourCandidateDTO[]>([]);
  const [detourNotice, setDetourNotice] = useState<string | null>(null);

  // Benchmark modal
  const [benchmarkData, setBenchmarkData] = useState<BenchmarkResultDTO | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4000);
  };

  useEffect(() => {
    setLoading(true);
    setError(null);
    authFetch(`/api/trips/${tripId}`)
      .then(async (res) => {
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(d.error || 'Could not load trip planner.');
        }
        return res.json() as Promise<{ trip: TripDetailDTO }>;
      })
      .then((data) => {
        setTrip(data.trip);
        const firstDay = data.trip.days[0];
        if (firstDay) {
          setActiveDayId(firstDay.id);
          setSelectedStopId(firstDay.stops[0]?.id ?? null);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed loading trip.'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  const activeDay = trip?.days.find((d) => d.id === activeDayId) ?? trip?.days[0] ?? null;
  const units = user?.preferredUnits ?? 'mi';
  const currency = user?.currency ?? 'USD';

  const handlePromptAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDay || !promptInput.trim()) return;
    setBusyAction('prompt');
    try {
      const res = await authFetch(`/api/trips/${tripId}/prompt-adjust`, {
        method: 'POST',
        body: JSON.stringify({ prompt: promptInput.trim(), dayId: activeDay.id }),
      });
      if (!res.ok) throw new Error('Could not apply instruction.');
      const data = (await res.json()) as { trip: TripDetailDTO; message: string };
      setTrip(data.trip);
      setPromptInput('');
      showToast(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt adjustment failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisrupt = async (mode: 'late_90' | 'stop_closed' | 'road_block') => {
    if (!activeDay) return;
    setBusyAction(mode);
    try {
      const res = await authFetch(`/api/trips/${tripId}/disrupt`, {
        method: 'POST',
        body: JSON.stringify({ dayId: activeDay.id, mode, stopId: selectedStopId ?? undefined }),
      });
      if (!res.ok) throw new Error('Could not run disruption re-planner.');
      const data = (await res.json()) as { trip: TripDetailDTO; message: string };
      setTrip(data.trip);
      showToast(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-planner failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSolveDaylight = async () => {
    if (!activeDay) return;
    setBusyAction('daylight');
    try {
      const res = await authFetch(`/api/trips/${tripId}/solve-daylight`, {
        method: 'POST',
        body: JSON.stringify({ dayId: activeDay.id }),
      });
      if (!res.ok) throw new Error('Could not optimize daylight window.');
      const data = (await res.json()) as { trip: TripDetailDTO; message: string };
      setTrip(data.trip);
      showToast(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Daylight solver failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopPatch = async (stopId: number, payload: Record<string, unknown>) => {
    try {
      const res = await authFetch(`/api/trips/${tripId}/stops/${stopId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Update failed.');
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
    } catch {
      setError('Could not update stop.');
    }
  };

  const handleMoveStop = async (stopId: number, direction: 'up' | 'down') => {
    try {
      const res = await authFetch(`/api/trips/${tripId}/stops/${stopId}/move`, {
        method: 'POST',
        body: JSON.stringify({ direction }),
      });
      if (!res.ok) throw new Error('Reorder failed.');
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
    } catch {
      setError('Could not reorder stop.');
    }
  };

  const handleDeleteStop = async (stopId: number) => {
    try {
      const res = await authFetch(`/api/trips/${tripId}/stops/${stopId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
      showToast('Removed stop and recalculated corridor schedule.');
    } catch {
      setError('Could not remove stop.');
    }
  };

  const handleToggleDayTag = async (field: 'dietaryTags' | 'moodTags', tag: string) => {
    if (!activeDay) return;
    const current = activeDay[field];
    const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
    try {
      const res = await authFetch(`/api/trips/${tripId}/days/${activeDay.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: next }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
    } catch {
      setError('Could not update day filter.');
    }
  };

  const handlePacingChange = async (patch: { maxDriveBlockMin?: number; restCadenceMin?: number }) => {
    if (!trip) return;
    try {
      const res = await authFetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
      if (patch.maxDriveBlockMin !== undefined) {
        showToast(`Updated max driving block to ${patch.maxDriveBlockMin} min.`);
      } else if (patch.restCadenceMin !== undefined) {
        showToast(`Updated rest cadence to ${patch.restCadenceMin} min.`);
      }
    } catch {
      setError('Could not update pacing.');
    }
  };

  const openDetourDrawer = async (query = '') => {
    if (!activeDay) return;
    setDetourOpen(true);
    setDetourLoading(true);
    setDetourNotice(null);
    try {
      const res = await authFetch(`/api/trips/${tripId}/detour-search`, {
        method: 'POST',
        body: JSON.stringify({ dayId: activeDay.id, query }),
      });
      if (!res.ok) throw new Error('Search failed.');
      const data = (await res.json()) as {
        candidates: DetourCandidateDTO[];
        notice?: string;
      };
      setDetourCandidates(data.candidates);
      setDetourNotice(data.notice ?? null);
    } catch {
      setError('Could not search detour stops.');
    } finally {
      setDetourLoading(false);
    }
  };

  const handleAddDetourStop = async (c: DetourCandidateDTO) => {
    if (!activeDay) return;
    setBusyAction(`add-${c.id}`);
    try {
      const res = await authFetch(`/api/trips/${tripId}/stops`, {
        method: 'POST',
        body: JSON.stringify({
          dayId: activeDay.id,
          name: c.name,
          category: c.category,
          address: c.address,
          lat: c.lat,
          lng: c.lng,
          elevationFt: c.elevationFt,
          durationMin: c.durationMin,
          openHours: c.openHours,
          estimatedCost: c.estimatedCost,
          isScenic: c.isScenic,
          dietaryMatch: c.dietaryMatch,
          moodTag: c.moodTag,
          placeId: c.placeId,
          sourceProvider: c.sourceProvider,
          rating: c.rating,
        }),
      });
      if (!res.ok) throw new Error('Could not add stop.');
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
      setDetourOpen(false);
      showToast(`Added "${c.name}" (+${c.netExtraMin}m, +${formatDistance(c.netExtraMi, units)}).`);
    } catch {
      setError('Could not add detour stop.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenBenchmark = async () => {
    setBusyAction('benchmark');
    try {
      const res = await authFetch(`/api/trips/${tripId}/benchmark`);
      if (!res.ok) throw new Error('Could not load benchmark.');
      const data = (await res.json()) as { benchmark: BenchmarkResultDTO };
      setBenchmarkData(data.benchmark);
    } catch {
      setError('Could not load benchmark report.');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <AppShell fullWidth hideFooter>
        <div className="mx-auto max-w-[1440px] space-y-4 p-6">
          <div className="h-14 animate-pulse rounded-lg bg-surface-subtle" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="h-[540px] animate-pulse rounded-xl bg-surface-subtle lg:col-span-6" />
            <div className="h-[540px] animate-pulse rounded-xl bg-surface-subtle lg:col-span-6" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (!trip || !activeDay) {
    return (
      <AppShell>
        <div className="py-16 text-center">
          <p className="text-base font-medium text-ink">{error || 'Trip not found.'}</p>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="mt-4 rounded-lg bg-spruce px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            Back to Trips
          </button>
        </div>
      </AppShell>
    );
  }

  const sunsetFlagCount = activeDay.stops.filter((s) => s.sunsetFlag && !s.isClosed).length;
  const rangeWarningCount = activeDay.stops.filter((s) => Boolean(s.rangeWarning) && !s.isClosed).length;

  return (
    <AppShell fullWidth hideFooter>
      <TripNav
        trip={trip}
        activeTab="planner"
        units={units}
        rightAction={
          <button
            type="button"
            onClick={handleOpenBenchmark}
            disabled={busyAction === 'benchmark'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle cursor-pointer whitespace-nowrap"
          >
            <Scale className="h-3.5 w-3.5 text-spruce" />
            <span>Compare Grounded</span>
          </button>
        }
      />

      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
        {toast && (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-spruce-border bg-spruce-soft px-4 py-2.5 text-xs font-medium text-spruce">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-red-200 bg-flagged-soft px-4 py-2.5 text-xs font-medium text-flagged">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Natural-Language Prompt + Vehicle/Pacing Controls Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-border-hairline bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={handlePromptAdjust} className="flex flex-1 items-center gap-2">
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder='Adjust corridor: "Start earlier for sunset", "Add fuel buffer", or "Suggest coffee stop"...'
              className="flex-1 rounded-lg border border-border-strong bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-spruce focus:bg-white"
            />
            <button
              type="submit"
              disabled={busyAction === 'prompt' || !promptInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-spruce px-4 py-2 text-xs font-semibold text-white hover:bg-spruce-hover cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busyAction === 'prompt' ? 'Updating…' : 'Refine'}</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
            <span>
              Vehicle: <strong className="font-medium text-ink">{trip.vehicleName}</strong> ({trip.vehicleType.toUpperCase()})
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Max drive block:</span>
              <select
                value={trip.maxDriveBlockMin}
                onChange={(e) => handlePacingChange({ maxDriveBlockMin: Number(e.target.value) })}
                className="rounded border border-border-strong bg-white px-2 py-1 font-mono text-xs text-ink outline-none"
              >
                <option value={90}>90m</option>
                <option value={120}>120m</option>
                <option value={140}>140m</option>
                <option value={150}>150m</option>
                <option value={180}>180m</option>
                <option value={210}>210m</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>Rest cadence:</span>
              <select
                value={trip.restCadenceMin}
                onChange={(e) => handlePacingChange({ restCadenceMin: Number(e.target.value) })}
                className="rounded border border-border-strong bg-white px-2 py-1 font-mono text-xs text-ink outline-none"
              >
                <option value={10}>10m</option>
                <option value={15}>15m</option>
                <option value={20}>20m</option>
                <option value={30}>30m</option>
                <option value={45}>45m</option>
              </select>
            </label>
          </div>
        </div>

        {/* Split Workspace */}
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Timeline Column */}
          <div className="space-y-4 lg:col-span-6">
            {/* Day Selector Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-surface-subtle p-1">
                {trip.days.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setActiveDayId(d.id);
                      setSelectedStopId(d.stops[0]?.id ?? null);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      d.id === activeDay.id
                        ? 'bg-white text-ink shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Day {d.dayNumber}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => openDetourDrawer('')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-spruce-border bg-spruce-soft px-3 py-1.5 text-xs font-semibold text-spruce hover:bg-[#dfecea] cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Stop & Detour Cost</span>
              </button>
            </div>

            {/* Active Day Card & Segment Filters */}
            <div className="rounded-xl border border-border-hairline bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-ink">
                    Day {activeDay.dayNumber}: {activeDay.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-muted font-mono tabular-nums">
                    Depart {activeDay.startTime} · Sunset {activeDay.sunsetTime}
                    {activeDay.driverHandoffAt ? ` · Handoff @ ${activeDay.driverHandoffAt}` : ''}
                  </p>
                </div>

                {sunsetFlagCount > 0 && (
                  <button
                    type="button"
                    onClick={handleSolveDaylight}
                    disabled={busyAction === 'daylight'}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer whitespace-nowrap"
                  >
                    <Sun className="h-3.5 w-3.5" />
                    <span>Solve Daylight ({sunsetFlagCount})</span>
                  </button>
                )}
              </div>

              {(rangeWarningCount > 0 || sunsetFlagCount > 0) && (
                <div className="mt-3 flex flex-wrap gap-3 border-t border-border-hairline pt-2.5 text-xs text-caution">
                  {sunsetFlagCount > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Sun className="h-3.5 w-3.5" />
                      {sunsetFlagCount} scenic stop nears/passes dusk
                    </span>
                  )}
                  {rangeWarningCount > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Fuel className="h-3.5 w-3.5" />
                      {rangeWarningCount} elevation range buffer alert
                    </span>
                  )}
                </div>
              )}

              {/* Segment-level dietary & mood filters */}
              <div className="mt-3 border-t border-border-hairline pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-medium text-ink-muted">Dietary:</span>
                  {DIETARY_OPTIONS.map((tag) => {
                    const active = activeDay.dietaryTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleToggleDayTag('dietaryTags', tag)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'border-spruce bg-spruce text-white'
                            : 'border-border-hairline bg-canvas text-ink-secondary hover:border-border-strong'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-medium text-ink-muted">Mood:</span>
                  {MOOD_OPTIONS.map((tag) => {
                    const active = activeDay.moodTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleToggleDayTag('moodTags', tag)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'border-ink bg-ink text-white'
                            : 'border-border-hairline bg-canvas text-ink-secondary hover:border-border-strong'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Stops & Connecting Legs Timeline */}
            <div className="space-y-2.5">
              {activeDay.stops.map((stop, idx) => {
                const legAfter = activeDay.legs.find((l) => l.fromStopId === stop.id);
                const selected = stop.id === selectedStopId;
                return (
                  <React.Fragment key={stop.id}>
                    <div
                      onClick={() => setSelectedStopId(stop.id)}
                      className={`cursor-pointer rounded-xl border bg-white p-4 transition-colors ${
                        stop.isClosed
                          ? 'border-border-hairline opacity-60'
                          : selected
                          ? 'border-spruce bg-spruce-soft/40'
                          : 'border-border-hairline hover:border-border-strong'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold text-white ${
                              stop.isClosed
                                ? 'bg-slate-400'
                                : stop.isLocked
                                ? 'bg-ink'
                                : stop.verificationStatus === 'unverified'
                                ? 'bg-flagged'
                                : stop.sunsetFlag || stop.rangeWarning
                                ? 'bg-caution'
                                : 'bg-spruce'
                            }`}
                          >
                            {idx + 1}
                          </span>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className={`text-sm font-semibold text-ink ${stop.isClosed ? 'line-through' : ''}`}>
                                {stop.name}
                              </h3>
                              {stop.isLocked && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink">
                                  <Lock className="h-3 w-3" />
                                  Locked
                                </span>
                              )}
                              {stop.driverHandoff && (
                                <span className="text-[11px] font-medium text-spruce">
                                  · Driver Handoff
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {categoryLabel(stop.category)} · {stop.openHours} · {formatElevation(stop.elevationFt, units)}
                            </p>

                            {/* Explicit Verification Guardrail Readout */}
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  stop.placesVerified ? 'text-verified' : 'text-flagged'
                                }`}
                              >
                                {stop.placesVerified ? (
                                  <ShieldCheck className="h-3 w-3" />
                                ) : (
                                  <ShieldAlert className="h-3 w-3" />
                                )}
                                {stop.placesVerified ? 'Places Verified' : 'Unverified Flag'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  stop.hoursMatchArrival ? 'text-verified' : 'text-caution'
                                }`}
                              >
                                <Clock className="h-3 w-3" />
                                {stop.hoursMatchArrival ? 'Hours Match Window' : 'Check Hours'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  stop.routeChecked ? 'text-ink-secondary' : 'text-caution font-medium'
                                }`}
                              >
                                <CheckCircle2
                                  className={`h-3 w-3 ${stop.routeChecked ? 'text-spruce' : 'text-caution'}`}
                                />
                                {stop.routeChecked ? 'Route Checked' : 'Route Pending'}
                              </span>
                            </div>

                            {stop.sunsetFlag && !stop.isClosed && (
                              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-caution">
                                <Sun className="h-3.5 w-3.5 shrink-0" />
                                <span>ETA ({stop.arrivalEta}) falls near or after dusk ({activeDay.sunsetTime}).</span>
                              </p>
                            )}
                            {stop.rangeWarning && !stop.isClosed && (
                              <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-caution">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{stop.rangeWarning}</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                            {stop.arrivalEta}
                          </p>
                          <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                            {stop.durationMin > 0 ? `${stop.durationMin}m stay` : 'Check-in'}
                          </p>
                          {stop.estimatedCost > 0 && (
                            <p className="mt-0.5 font-mono text-[11px] text-ink-secondary tabular-nums">
                              ~{formatMoney(stop.estimatedCost, currency)}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Stop Action Row */}
                      <div
                        className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2.5 text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2 text-ink-muted">
                          {stop.detourMin > 0 && (
                            <span className="font-mono tabular-nums">
                              Detour +{stop.detourMin}m / +{formatDistance(stop.detourMi, units)}
                            </span>
                          )}
                          {!stop.placesVerified && (
                            <button
                              type="button"
                              onClick={() => handleStopPatch(stop.id, { placesVerified: true })}
                              className="font-medium text-spruce hover:underline cursor-pointer"
                            >
                              Mark Verified
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStopPatch(stop.id, { driverHandoff: !stop.driverHandoff })}
                            className={`rounded p-1 cursor-pointer ${
                              stop.driverHandoff
                                ? 'bg-spruce-soft text-spruce'
                                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                            }`}
                            title={stop.driverHandoff ? 'Clear driver handoff marker' : 'Mark driver handoff'}
                          >
                            <Users className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStopPatch(stop.id, { isLocked: !stop.isLocked })}
                            className="rounded p-1 text-ink-secondary hover:bg-surface-subtle hover:text-ink cursor-pointer"
                            title={stop.isLocked ? 'Unlock stop' : 'Lock reservation'}
                          >
                            {stop.isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveStop(stop.id, 'up')}
                            className="rounded p-1 text-ink-secondary hover:bg-surface-subtle hover:text-ink disabled:opacity-30 cursor-pointer"
                            title="Move earlier"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeDay.stops.length - 1}
                            onClick={() => handleMoveStop(stop.id, 'down')}
                            className="rounded p-1 text-ink-secondary hover:bg-surface-subtle hover:text-ink disabled:opacity-30 cursor-pointer"
                            title="Move later"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStop(stop.id)}
                            className="rounded p-1 text-ink-muted hover:bg-flagged-soft hover:text-flagged cursor-pointer"
                            title="Remove stop"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {legAfter && (
                      <div className="flex items-center justify-between px-6 py-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                        <span>
                          ↓ {formatDistance(legAfter.distanceMi, units)} · {formatDuration(legAfter.durationMin)} · +
                          {formatElevation(legAfter.elevationGainFt, units)} climb
                        </span>
                        <span>Est. {formatMoney(legAfter.estimatedFuelCost, currency)}</span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Right Sticky Map + Live Disruption Re-Planner */}
          <div className="space-y-4 lg:col-span-6">
            <div className="lg:sticky lg:top-20 space-y-4">
              <CorridorMap
                stops={activeDay.stops}
                selectedStopId={selectedStopId}
                onSelectStop={(id) => setSelectedStopId(id || null)}
                units={units}
                heightClass="h-[460px]"
              />

              {/* One-Tap Disruption Re-Planner */}
              <div className="rounded-xl border border-border-hairline bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink">
                      One-Tap Disruption Re-Planner
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Recalculates remaining ETAs while keeping locked lodging fixed.
                    </p>
                  </div>
                  <RotateCcw className="h-4 w-4 text-ink-muted" />
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleDisrupt('late_90')}
                    className="rounded-lg border border-border-strong bg-canvas px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'late_90' ? 'Re-planning…' : 'Running 90m Late'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleDisrupt('stop_closed')}
                    className="rounded-lg border border-border-strong bg-canvas px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'stop_closed' ? 'Bypassing…' : 'Stop Closed'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleDisrupt('road_block')}
                    className="rounded-lg border border-border-strong bg-canvas px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'road_block' ? 'Rerouting…' : 'Road Block'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Detour Cost Preview Drawer */}
      {detourOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
          <div className="flex h-full w-full max-w-md flex-col border-l border-border-hairline bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-border-hairline px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Detour Cost Calculator</h2>
                <p className="text-xs text-ink-secondary">
                  Preview net extra time, miles, and fuel cost before adding to Day {activeDay.dayNumber}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetourOpen(false)}
                className="rounded p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
                aria-label="Close detour drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                openDetourDrawer(detourQuery);
              }}
              className="flex gap-2 border-b border-border-hairline p-4"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={detourQuery}
                  onChange={(e) => setDetourQuery(e.target.value)}
                  placeholder="Search coffee, vista, EV charger, trail…"
                  className="w-full rounded-lg border border-border-strong py-2 pl-9 pr-3 text-sm outline-none focus:border-spruce"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-spruce px-4 py-2 text-xs font-semibold text-white hover:bg-spruce-hover cursor-pointer"
              >
                Search
              </button>
            </form>

            {detourNotice && (
              <div className="border-b border-border-hairline bg-canvas px-5 py-2 text-[11px] text-ink-muted">
                {detourNotice}
              </div>
            )}

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {detourLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-28 animate-pulse rounded-lg bg-surface-subtle" />
                  ))}
                </div>
              ) : detourCandidates.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-muted">No matching stops along this corridor leg.</p>
              ) : (
                detourCandidates.map((cand) => (
                  <div key={cand.id} className="rounded-lg border border-border-hairline p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-ink">{cand.name}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {categoryLabel(cand.category)} · {cand.openHours}
                        </p>
                      </div>
                      <span className="text-[11px] font-medium text-spruce">
                        {cand.sourceProvider === 'google_places_api' ? 'Google Places' : 'Adapter'}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border-hairline pt-2.5 text-xs">
                      <div>
                        <p className="font-mono font-semibold text-ink tabular-nums">+{cand.netExtraMin}m</p>
                        <p className="text-[11px] text-ink-muted">Extra time</p>
                      </div>
                      <div>
                        <p className="font-mono font-semibold text-ink tabular-nums">
                          +{formatDistance(cand.netExtraMi, units)}
                        </p>
                        <p className="text-[11px] text-ink-muted">Extra dist</p>
                      </div>
                      <div>
                        <p className="font-mono font-semibold text-ink tabular-nums">
                          +{formatMoney(cand.estimatedFuelCost, currency)}
                        </p>
                        <p className="text-[11px] text-ink-muted">Fuel cost</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busyAction === `add-${cand.id}`}
                      onClick={() => handleAddDetourStop(cand)}
                      className="mt-3 w-full rounded-lg bg-spruce py-2 text-xs font-semibold text-white hover:bg-spruce-hover cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === `add-${cand.id}` ? 'Adding…' : 'Add to Day'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <BenchmarkModal data={benchmarkData} onClose={() => setBenchmarkData(null)} />
    </AppShell>
  );
}
