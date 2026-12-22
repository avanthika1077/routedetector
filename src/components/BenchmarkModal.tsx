import React from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { BenchmarkResultDTO } from '../lib/types.ts';
import { formatDuration } from '../lib/format.ts';

export function BenchmarkModal({
  data,
  onClose,
}: {
  data: BenchmarkResultDTO | null;
  onClose: () => void;
}) {
  if (!data) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border-hairline bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-ink">
              Grounded vs. Ungrounded Benchmark
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Comparing verified corridor checks for {data.tripTitle} against a typical ungrounded prompt itinerary.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
            aria-label="Close benchmark modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-emerald-200 bg-verified-soft p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-verified">
              <CheckCircle2 className="h-4 w-4" />
              <span>Grounded CorridorAI</span>
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Verified stops</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">
                  {data.grounded.verifiedStops} / {data.grounded.totalStops}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Realistic drive time</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">
                  {formatDuration(data.grounded.realisticDriveMin)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Daylight-safe scenic stops</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">
                  {data.grounded.daylightSafeScenic} / {data.grounded.totalScenic}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Closed venues avoided</dt>
                <dd className="font-mono font-semibold text-verified tabular-nums">
                  {data.grounded.closedAvoided}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-red-200 bg-flagged-soft p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-flagged">
              <AlertTriangle className="h-4 w-4" />
              <span>Ungrounded Baseline</span>
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Closed venue hits</dt>
                <dd className="font-mono font-semibold text-flagged tabular-nums">
                  {data.ungrounded.closedVenueHits}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Drive time underestimate</dt>
                <dd className="font-mono font-semibold text-flagged tabular-nums">
                  -{formatDuration(data.ungrounded.driveTimeDeltaMin)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Scenic stops missed dusk</dt>
                <dd className="font-mono font-semibold text-caution tabular-nums">
                  {data.ungrounded.duskMissedScenic}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Detour inflation</dt>
                <dd className="font-mono font-semibold text-caution tabular-nums">
                  +{data.ungrounded.detourInflationMi} mi
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-6">
          <h3 className="text-xs font-semibold text-ink-secondary">
            Specific failure modes prevented
          </h3>
          <div className="mt-2 divide-y divide-border-hairline rounded-lg border border-border-hairline">
            {data.ungrounded.issues.map((issue, idx) => (
              <div key={idx} className="p-3.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink">{issue.stopName}</span>
                  <span
                    className={`text-xs font-medium ${
                      issue.severity === 'high' ? 'text-flagged' : 'text-caution'
                    }`}
                  >
                    {issue.category}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">{issue.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
