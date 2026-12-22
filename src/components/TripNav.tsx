import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from '../lib/router.tsx';
import type { TripDetailDTO } from '../lib/types.ts';
import { formatDistance, formatDuration } from '../lib/format.ts';

export function TripNav({
  trip,
  activeTab,
  units = 'mi',
  rightAction,
}: {
  trip: TripDetailDTO;
  activeTab: 'planner' | 'manage' | 'summary';
  units?: 'mi' | 'km';
  rightAction?: React.ReactNode;
}) {
  return (
    <div className="no-print border-b border-border-hairline bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <Link to="/dashboard" className="inline-flex items-center gap-1 hover:text-ink">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Trips</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span className="capitalize">{trip.status}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatDistance(trip.totalDistanceMi, units)} · {formatDuration(trip.totalDriveMin)}
            </span>
          </div>
          <h1 className="mt-1 truncate font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
            {trip.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 rounded-lg bg-surface-subtle p-1">
            <Link
              to={`/trips/${trip.id}/planner`}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'planner' ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Planner
            </Link>
            <Link
              to={`/trips/${trip.id}/manage`}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'manage' ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Manage & Budget
            </Link>
            <Link
              to={`/trips/${trip.id}/summary`}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'summary' ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Wrap-Up
            </Link>
          </div>
          {rightAction}
        </div>
      </div>
    </div>
  );
}
