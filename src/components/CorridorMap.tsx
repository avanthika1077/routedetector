import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Lock, MapPin, Navigation } from 'lucide-react';
import type { StopDTO } from '../lib/types.ts';
import { categoryLabel, formatElevation } from '../lib/format.ts';

interface CorridorMapProps {
  stops: StopDTO[];
  selectedStopId: number | null;
  onSelectStop: (stopId: number) => void;
  units?: 'mi' | 'km';
  heightClass?: string;
}

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface PolylineInstance {
  setMap: (map: unknown) => void;
}

interface GoogleMapsRuntime {
  maps?: {
    LatLngBounds: new () => {
      extend: (pt: LatLngLiteral) => void;
    };
  };
}

function markerColor(stop: StopDTO): string {
  if (stop.isClosed) return '#94a3b8';
  if (stop.isLocked) return '#0f172a';
  if (stop.verificationStatus === 'unverified') return '#b91c1c';
  if (stop.sunsetFlag || stop.rangeWarning) return '#b45309';
  return '#0f5c5c';
}

function CorridorPolylineAndBounds({ stops }: { stops: StopDTO[] }) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const routesLib = useMapsLibrary('routes');
  const polylineRef = useRef<PolylineInstance | null>(null);
  const lastKeyRef = useRef<string>('');
  const inFlightRef = useRef<string>('');

  const stopsKey = useMemo(
    () =>
      stops
        .filter((s) => !s.isClosed)
        .map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`)
        .join('|'),
    [stops],
  );

  useEffect(() => {
    if (!map || !mapsLib) return;
    const active = stops.filter((s) => !s.isClosed);
    if (active.length === 0) return;

    const g = (window as unknown as { google?: GoogleMapsRuntime }).google;
    if (g?.maps?.LatLngBounds) {
      const bounds = new g.maps.LatLngBounds();
      for (const s of active) {
        bounds.extend({ lat: s.lat, lng: s.lng });
      }
      if (active.length === 1) {
        map.setCenter({ lat: active[0].lat, lng: active[0].lng });
        map.setZoom(11);
      } else {
        (map as unknown as { fitBounds: (b: unknown, p: Record<string, number>) => void }).fitBounds(
          bounds,
          { top: 48, right: 48, bottom: 48, left: 48 },
        );
      }
    }

    if (active.length < 2) {
      polylineRef.current?.setMap(null);
      return;
    }

    // Immediate fallback corridor polyline while Routes API computes road geometry
    const drawPath = (path: LatLngLiteral[], dashed = false) => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
      }
      const PolylineCtor = (mapsLib as unknown as {
        Polyline: new (opts: Record<string, unknown>) => PolylineInstance;
      }).Polyline;
      polylineRef.current = new PolylineCtor({
        path,
        geodesic: true,
        strokeColor: '#0f5c5c',
        strokeOpacity: dashed ? 0.55 : 0.9,
        strokeWeight: dashed ? 3 : 4,
        map,
      });
    };

    drawPath(
      active.map((s) => ({ lat: s.lat, lng: s.lng })),
      true,
    );

    if (!routesLib || lastKeyRef.current === stopsKey || inFlightRef.current === stopsKey) {
      return;
    }

    let cancelled = false;
    inFlightRef.current = stopsKey;

    const origin = { lat: active[0].lat, lng: active[0].lng };
    const destination = { lat: active[active.length - 1].lat, lng: active[active.length - 1].lng };
    const intermediates = active.slice(1, -1).map((s) => ({
      location: { lat: s.lat, lng: s.lng },
    }));

    const RouteClass = (routesLib as unknown as {
      Route?: {
        computeRoutes?: (req: Record<string, unknown>) => Promise<{
          routes?: Array<{ path?: Array<{ lat: () => number; lng: () => number }> }>;
        }>;
      };
    }).Route;

    if (RouteClass?.computeRoutes) {
      RouteClass.computeRoutes({
        origin,
        destination,
        intermediates,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis'],
      })
        .then((res) => {
          if (cancelled) return;
          lastKeyRef.current = stopsKey;
          inFlightRef.current = '';
          const routePath = res.routes?.[0]?.path;
          if (routePath && routePath.length > 1) {
            drawPath(
              routePath.map((p) => ({ lat: p.lat(), lng: p.lng() })),
              false,
            );
          }
        })
        .catch(() => {
          if (cancelled) return;
          lastKeyRef.current = stopsKey;
          inFlightRef.current = '';
          // Keep clean fallback polyline without retrying
        });
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, mapsLib, routesLib, stopsKey]);

  return null;
}

function InteractiveSvgFallbackMap({
  stops,
  selectedStopId,
  onSelectStop,
  units = 'mi',
  notice,
}: CorridorMapProps & { notice?: string }) {
  const active = stops.filter((s) => !s.isClosed);
  const { points, pathD } = useMemo(() => {
    if (active.length === 0) return { points: [] as Array<{ stop: StopDTO; x: number; y: number; num: number }>, pathD: '' };
    const lats = active.map((s) => s.lat);
    const lngs = active.map((s) => s.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = Math.max(0.05, maxLat - minLat);
    const lngSpan = Math.max(0.05, maxLng - minLng);

    const mapped = active.map((s, idx) => {
      const x = 90 + ((s.lng - minLng) / lngSpan) * 620;
      const y = 390 - ((s.lat - minLat) / latSpan) * 300;
      return { stop: s, x, y, num: idx + 1 };
    });

    const d = mapped
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    return { points: mapped, pathD: d };
  }, [active]);

  const selected = active.find((s) => s.id === selectedStopId) ?? active[0] ?? null;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg border border-border-hairline bg-[#eef3f4]">
      <svg
        viewBox="0 0 800 480"
        className="h-full w-full"
        role="img"
        aria-label="Corridor route map preview"
      >
        <defs>
          <pattern id="corridorGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#dbe4e6" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="800" height="480" fill="#f3f7f8" />
        <rect width="800" height="480" fill="url(#corridorGrid)" />
        {/* Subtle topographic contour lines */}
        <path d="M -20 120 Q 180 70, 360 150 T 820 110" fill="none" stroke="#d9e5e6" strokeWidth="1.2" />
        <path d="M -20 260 Q 220 200, 440 280 T 820 240" fill="none" stroke="#d9e5e6" strokeWidth="1.2" />
        <path d="M -20 390 Q 200 340, 480 410 T 820 360" fill="none" stroke="#d9e5e6" strokeWidth="1.2" />
        {pathD && (
          <>
            <path d={pathD} fill="none" stroke="#0f5c5c" strokeOpacity="0.18" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
            <path d={pathD} fill="none" stroke="#0f5c5c" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {points.map(({ stop, x, y, num }) => {
          const isSelected = stop.id === selected?.id;
          const color = markerColor(stop);
          return (
            <g
              key={stop.id}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer"
              onClick={() => onSelectStop(stop.id)}
            >
              {isSelected && <circle r="20" fill={color} fillOpacity="0.18" />}
              <circle r="13" fill={color} stroke="#ffffff" strokeWidth="2.5" />
              <text
                y="4"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="11"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {num}
              </text>
              <text
                y="-19"
                textAnchor="middle"
                fill="#0f172a"
                fontSize="11"
                fontWeight="600"
                fontFamily="DM Sans, sans-serif"
              >
                {stop.name.length > 22 ? `${stop.name.slice(0, 21)}…` : stop.name}
              </text>
            </g>
          );
        })}
      </svg>

      {notice && (
        <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-md border border-border-hairline bg-white/95 px-2.5 py-1.5 text-xs text-ink-secondary shadow-sm">
          <Navigation className="h-3.5 w-3.5 text-spruce" />
          <span>{notice}</span>
        </div>
      )}

      {selected && (
        <div className="absolute bottom-3 left-3 right-3 max-w-sm rounded-lg border border-border-hairline bg-white p-3.5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-ink">{selected.name}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {categoryLabel(selected.category)} · ETA <span className="font-mono tabular-nums">{selected.arrivalEta}</span> ·{' '}
                <span className="font-mono tabular-nums">{formatElevation(selected.elevationFt, units)}</span>
              </p>
            </div>
            {selected.isLocked && <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-label="Locked stop" />}
          </div>
          {(selected.sunsetFlag || selected.rangeWarning) && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-caution">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{selected.rangeWarning || 'Scenic ETA lands close to or after local dusk.'}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function CorridorMap({
  stops,
  selectedStopId,
  onSelectStop,
  units = 'mi',
  heightClass = 'h-[460px]',
}: CorridorMapProps) {
  const [quotaFallback, setQuotaFallback] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaFallback(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const activeStops = stops.filter((s) => !s.isClosed);
  const defaultCenter = activeStops[0]
    ? { lat: activeStops[0].lat, lng: activeStops[0].lng }
    : { lat: 36.3715, lng: -121.9017 };
  const selectedStop = activeStops.find((s) => s.id === selectedStopId) ?? null;

  if (!MAPS_API_KEY || quotaFallback) {
    return (
      <div className={heightClass}>
        <InteractiveSvgFallbackMap
          stops={stops}
          selectedStopId={selectedStopId}
          onSelectStop={onSelectStop}
          units={units}
          notice={
            quotaFallback
              ? 'Corridor preview canvas active (map quota limit reached)'
              : 'Interactive corridor schematic'
          }
        />
      </div>
    );
  }

  return (
    <div className={`${heightClass} relative w-full overflow-hidden rounded-lg border border-border-hairline bg-surface-subtle`}>
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="US">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={defaultCenter}
          defaultZoom={8}
          gestureHandling="greedy"
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          className="h-full w-full"
        >
          <CorridorPolylineAndBounds stops={stops} />
          {activeStops.map((stop, idx) => (
            <AdvancedMarker
              key={stop.id}
              position={{ lat: stop.lat, lng: stop.lng }}
              onClick={() => onSelectStop(stop.id)}
              zIndex={stop.id === selectedStopId ? 20 : 10}
            >
              <div
                className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white font-mono text-xs font-semibold text-white shadow-sm transition-transform hover:scale-110"
                style={{ backgroundColor: markerColor(stop) }}
                title={stop.name}
              >
                {idx + 1}
              </div>
            </AdvancedMarker>
          ))}

          {selectedStop && (
            <InfoWindow
              position={{ lat: selectedStop.lat, lng: selectedStop.lng }}
              pixelOffset={[0, -32]}
              onCloseClick={() => onSelectStop(0)}
            >
              <div className="max-w-[220px] p-1 text-slate-900">
                <p className="font-semibold leading-tight text-sm">{selectedStop.name}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {categoryLabel(selectedStop.category)} · ETA {selectedStop.arrivalEta}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Hours: {selectedStop.openHours}
                </p>
                {selectedStop.rangeWarning && (
                  <p className="mt-1 text-xs text-amber-700">{selectedStop.rangeWarning}</p>
                )}
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </APIProvider>
      <div className="pointer-events-none absolute bottom-2 left-2 hidden items-center gap-1.5 rounded bg-white/90 px-2 py-1 text-[11px] text-ink-muted sm:flex">
        <MapPin className="h-3 w-3 text-spruce" />
        <span>Google Maps corridor · {activeStops.length} active stops</span>
      </div>
    </div>
  );
}
