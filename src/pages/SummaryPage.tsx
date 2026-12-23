import React, { useEffect, useState } from 'react';
import { Copy, Download, FileText, Printer, Save } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { TripNav } from '../components/TripNav.tsx';
import { useAuth } from '../lib/auth-context.tsx';
import { useRouter } from '../lib/router.tsx';
import { formatDistance, formatDuration, formatMoney } from '../lib/format.ts';
import type { TripDetailDTO } from '../lib/types.ts';

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SummaryPage({ tripId }: { tripId: number }) {
  const { authFetch, user } = useAuth();
  const { navigate } = useRouter();

  const [trip, setTrip] = useState<TripDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [actualDistance, setActualDistance] = useState('');
  const [highlights, setHighlights] = useState('');
  const [status, setStatus] = useState<'draft' | 'active' | 'completed'>('completed');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [cloning, setCloning] = useState(false);

  const units = user?.preferredUnits ?? 'mi';
  const currency = user?.currency ?? 'USD';

  useEffect(() => {
    authFetch(`/api/trips/${tripId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { trip: TripDetailDTO } | null) => {
        if (d?.trip) {
          setTrip(d.trip);
          setActualDistance(
            d.trip.actualDistanceMi
              ? String(
                  units === 'km'
                    ? Math.round(d.trip.actualDistanceMi * 1.60934 * 10) / 10
                    : d.trip.actualDistanceMi,
                )
              : '',
          );
          setHighlights(d.trip.highlightsNote || '');
          setStatus(d.trip.status);
        }
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  const handleSaveWrapUp = async () => {
    const parsedDist = actualDistance ? Number(actualDistance) : null;
    const distanceMi = parsedDist !== null ? (units === 'km' ? parsedDist / 1.60934 : parsedDist) : null;
    const res = await authFetch(`/api/trips/${tripId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        actualDistanceMi: distanceMi !== null ? Math.round(distanceMi * 10) / 10 : null,
        highlightsNote: highlights,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
      setSavedMsg('Wrap-up notes saved.');
      setTimeout(() => setSavedMsg(null), 3000);
    }
  };

  const handleClone = async () => {
    setCloning(true);
    try {
      const res = await authFetch(`/api/trips/${tripId}/clone`, { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as { trip: TripDetailDTO };
        navigate(`/trips/${data.trip.id}/planner`);
      }
    } finally {
      setCloning(false);
    }
  };

  const handleExportJson = () => {
    if (!trip) return;
    downloadFile(
      `${trip.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`,
      JSON.stringify(trip, null, 2),
      'application/json',
    );
  };

  const handleExportMarkdown = () => {
    if (!trip) return;
    const lines = [
      `# ${trip.title}`,
      ``,
      `- Route: ${trip.origin} -> ${trip.destination}`,
      `- Planned distance: ${formatDistance(trip.totalDistanceMi, units)}`,
      `- Actual distance: ${formatDistance(trip.actualDistanceMi ?? trip.totalDistanceMi, units)}`,
      `- Total spend: ${formatMoney(trip.spentTotal, currency)} / ${formatMoney(trip.totalBudget, currency)} budget`,
      `- Verified stops: ${trip.verifiedCount} / ${trip.stopCount}`,
      ``,
      `## Highlights`,
      trip.highlightsNote || 'No notes recorded.',
      ``,
      ...trip.days.flatMap((d) => [
        `## Day ${d.dayNumber}: ${d.title}`,
        ...d.stops.map((s) => `- **${s.arrivalEta}** ${s.name} (${s.category}) — ${s.openHours}`),
        ``,
      ]),
    ];
    downloadFile(
      `${trip.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
      lines.join('\n'),
      'text/markdown',
    );
  };

  if (loading || !trip) {
    return (
      <AppShell fullWidth>
        <div className="mx-auto max-w-[1440px] p-8">
          <div className="h-64 animate-pulse rounded-xl bg-surface-subtle" />
        </div>
      </AppShell>
    );
  }

  const budgetDiff = trip.spentTotal - trip.totalBudget;

  return (
    <AppShell fullWidth>
      <TripNav
        trip={trip}
        activeTab="summary"
        units={units}
        rightAction={
          <button
            type="button"
            disabled={cloning}
            onClick={handleClone}
            className="inline-flex items-center gap-1.5 rounded-lg bg-spruce px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-spruce-hover cursor-pointer whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{cloning ? 'Cloning…' : 'Clone for Next Trip'}</span>
          </button>
        }
      />

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Hero Cover */}
        <div className="relative h-56 overflow-hidden rounded-xl border border-border-hairline bg-gradient-to-br from-[#0f5c5c] to-[#1e293b]">
          {trip.coverImageUrl && (
            <img
              src={trip.coverImageUrl}
              alt={trip.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 text-white">
            <p className="text-xs font-medium text-slate-200">
              {trip.origin} → {trip.destination} · {trip.vehicleName}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{trip.title}</h2>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 divide-y divide-border-hairline rounded-xl border border-border-hairline bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="text-xs text-ink-muted">Planned vs. Actual</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
              {formatDistance(trip.actualDistanceMi ?? trip.totalDistanceMi, units)}
            </p>
            <p className="font-mono text-[11px] text-ink-muted tabular-nums">
              Plan {formatDistance(trip.totalDistanceMi, units)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-ink-muted">Total Drive Time</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
              {formatDuration(trip.totalDriveMin)}
            </p>
            <p className="text-[11px] text-ink-muted">{trip.dayCount} days</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-ink-muted">Actual Spend</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
              {formatMoney(trip.spentTotal, currency)}
            </p>
            <p className={`text-[11px] font-medium ${budgetDiff > 0 ? 'text-flagged' : 'text-verified'}`}>
              {budgetDiff > 0 ? '+' : ''}
              {formatMoney(budgetDiff, currency)} vs. budget
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-ink-muted">Verified Stops</p>
            <p className="mt-1 font-mono text-lg font-semibold text-verified tabular-nums">
              {trip.verifiedCount} / {trip.stopCount}
            </p>
            <p className="text-[11px] text-ink-muted">{trip.versions.length} version snapshots</p>
          </div>
        </div>

        {/* Highlights & Status Editor */}
        <div className="rounded-xl border border-border-hairline bg-white p-6">
          <h3 className="font-display text-lg font-semibold text-ink">Post-Trip Highlights & Actuals</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink-secondary">Trip Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'draft' | 'active' | 'completed')}
                className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-sm outline-none focus:border-spruce"
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary">
                Actual Distance ({units === 'km' ? 'km' : 'miles'})
              </label>
              <input
                type="number"
                step="0.1"
                value={actualDistance}
                onChange={(e) => setActualDistance(e.target.value)}
                placeholder={String(
                  units === 'km'
                    ? Math.round(trip.totalDistanceMi * 1.60934 * 10) / 10
                    : trip.totalDistanceMi,
                )}
                className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
              />
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium text-ink-secondary">Highlights & Lessons Learned</label>
            <textarea
              rows={4}
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              placeholder="Best scenic light, road closures encountered, favorite lunch stop..."
              className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
            />
          </div>

          <div className="no-print mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Export Markdown</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print / PDF</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              {savedMsg && <span className="text-xs font-medium text-verified">{savedMsg}</span>}
              <button
                type="button"
                onClick={handleSaveWrapUp}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Wrap-Up</span>
              </button>
            </div>
          </div>
        </div>

        {/* Route Log Overview */}
        <div className="rounded-xl border border-border-hairline bg-white p-6">
          <h3 className="font-display text-lg font-semibold text-ink">Final Route Log</h3>
          <div className="mt-4 space-y-5">
            {trip.days.map((d) => (
              <div key={d.id}>
                <h4 className="text-sm font-semibold text-spruce">
                  Day {d.dayNumber}: {d.title}
                </h4>
                <div className="mt-2 divide-y divide-border-hairline border-t border-border-hairline text-sm">
                  {d.stops.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 py-2.5">
                      <span className="text-ink">{s.name}</span>
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        {s.arrivalEta} · {s.openHours}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
