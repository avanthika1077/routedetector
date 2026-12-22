import React, { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { CorridorMap } from '../components/CorridorMap.tsx';
import { categoryLabel, formatDistance, formatDuration, formatMoney } from '../lib/format.ts';
import type { TripDetailDTO } from '../lib/types.ts';

export function LiveBriefPage({ token }: { token: string }) {
  const [trip, setTrip] = useState<TripDetailDTO | null>(null);
  const [shareLabel, setShareLabel] = useState('Live Brief');
  const [includeBudget, setIncludeBudget] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/live/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(d.error || 'This live brief link is unavailable.');
        }
        return res.json() as Promise<{
          shareLabel: string;
          includeBudget: boolean;
          trip: TripDetailDTO;
        }>;
      })
      .then((d) => {
        setShareLabel(d.shareLabel);
        setIncludeBudget(d.includeBudget);
        setTrip(d.trip);
        setSelectedStopId(d.trip.days[0]?.stops[0]?.id ?? null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load live brief.'))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <AppShell>
        <div className="py-12">
          <div className="h-80 animate-pulse rounded-xl bg-surface-subtle" />
        </div>
      </AppShell>
    );
  }

  if (error || !trip) {
    return (
      <AppShell>
        <div className="py-20 text-center">
          <h1 className="font-display text-2xl font-bold text-ink">Link Unavailable</h1>
          <p className="mt-2 text-sm text-ink-secondary">{error || 'This share token is invalid.'}</p>
        </div>
      </AppShell>
    );
  }

  const day = trip.days[activeDayIdx] ?? trip.days[0];

  return (
    <AppShell>
      <div className="py-8">
        <div className="border-b border-border-hairline pb-5">
          <p className="text-xs font-medium text-spruce">Read-only shared brief · {shareLabel}</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink">{trip.title}</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {trip.origin} → {trip.destination} · {formatDistance(trip.totalDistanceMi)} ·{' '}
            {formatDuration(trip.totalDriveMin)}
            {includeBudget ? ` · Logged spend ${formatMoney(trip.spentTotal)}` : ''}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-1 rounded-lg bg-surface-subtle p-1 w-fit">
          {trip.days.map((d, i) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setActiveDayIdx(i);
                setSelectedStopId(d.stops[0]?.id ?? null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                i === activeDayIdx ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Day {d.dayNumber}
            </button>
          ))}
        </div>

        {day && (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="divide-y divide-border-hairline overflow-hidden rounded-xl border border-border-hairline bg-white lg:col-span-5">
              <div className="px-5 py-3.5 text-xs font-medium text-ink-muted">
                Day {day.dayNumber}: {day.title} · Sunset {day.sunsetTime}
              </div>
              {day.stops.filter((s) => !s.isClosed).map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStopId(s.id)}
                  className={`flex w-full items-start gap-3 px-5 py-3.5 text-left cursor-pointer ${
                    s.id === selectedStopId ? 'bg-spruce-soft' : 'hover:bg-canvas'
                  }`}
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-spruce font-mono text-xs font-semibold text-white">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{s.name}</p>
                      <span className="font-mono text-xs text-ink-muted tabular-nums">{s.arrivalEta}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {categoryLabel(s.category)} · {s.openHours}
                    </p>
                  </div>
                </button>
              ))}
            </div>

            <div className="lg:col-span-7">
              <CorridorMap
                stops={day.stops}
                selectedStopId={selectedStopId}
                onSelectStop={(id) => setSelectedStopId(id || null)}
                heightClass="h-[460px]"
              />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
