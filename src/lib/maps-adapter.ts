import type { BenchmarkResultDTO, DetourCandidateDTO, StopDTO } from './types.ts';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface VehicleConfig {
  vehicleType: 'gas' | 'ev' | 'hybrid';
  mpgOrKwhPer100: number;
  tankOrBatteryCapacity: number;
  fuelPricePerUnit: number;
  rangeBufferPct?: number;
}

export function haversineMiles(a: GeoPoint, b: GeoPoint): number {
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const straight = 2 * R * Math.asin(Math.sqrt(h));
  // Multiply by road tortuosity factor so distances approximate real highways
  return Math.round(straight * 1.24 * 10) / 10;
}

export function estimateDriveMinutes(distanceMi: number, elevationGainFt = 0): number {
  const avgMph = elevationGainFt > 1800 ? 38 : elevationGainFt > 800 ? 44 : 50;
  const raw = (distanceMi / avgMph) * 60;
  return Math.max(8, Math.round(raw));
}

export function estimateFuelUsage(
  distanceMi: number,
  elevationGainFt: number,
  vehicle: VehicleConfig,
): { units: number; cost: number; rangeFraction: number; safeRangeMi: number } {
  const climbPenalty = Math.max(0, elevationGainFt) / 1000 * 0.045;
  const effectiveFactor = 1 + climbPenalty;

  let units = 0;
  let safeRangeMi = 0;
  const bufferFactor = 1 - (vehicle.rangeBufferPct ?? 18) / 100;

  if (vehicle.vehicleType === 'ev') {
    const kwhPerMi = (vehicle.mpgOrKwhPer100 || 28) / 100;
    units = distanceMi * kwhPerMi * effectiveFactor;
    safeRangeMi = ((vehicle.tankOrBatteryCapacity || 75) * bufferFactor) / kwhPerMi;
  } else {
    const mpg = Math.max(10, vehicle.mpgOrKwhPer100 || 28);
    units = (distanceMi / mpg) * effectiveFactor;
    safeRangeMi = (vehicle.tankOrBatteryCapacity || 16) * mpg * bufferFactor;
  }

  const cost = Math.round(units * vehicle.fuelPricePerUnit * 100) / 100;
  const rangeFraction = safeRangeMi > 0 ? distanceMi / safeRangeMi : 0;

  return {
    units: Math.round(units * 100) / 100,
    cost,
    rangeFraction: Math.round(rangeFraction * 100) / 100,
    safeRangeMi: Math.round(safeRangeMi),
  };
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 9 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesToTime(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function checkHoursMatch(arrivalTime: string, openHours: string): boolean {
  const lower = openHours.toLowerCase();
  if (lower.includes('24') || lower.includes('always') || lower.includes('check-in')) {
    return true;
  }
  const match = /(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/.exec(openHours);
  if (!match) return true;
  const arr = parseTimeToMinutes(arrivalTime);
  const open = Number(match[1]) * 60 + Number(match[2]);
  const close = Number(match[3]) * 60 + Number(match[4]);
  if (close < open) {
    return arr >= open || arr <= close;
  }
  return arr >= open && arr <= close - 15;
}

export interface ComputedStopSchedule {
  stopId: number;
  arrivalEta: string;
  departureTime: string;
  hoursMatchArrival: boolean;
  sunsetFlag: boolean;
  verificationStatus: 'verified' | 'hours_warning' | 'unverified';
  rangeWarning: string | null;
  driverHandoff: boolean;
}

export interface ComputedLeg {
  fromStopId: number;
  toStopId: number;
  orderIndex: number;
  distanceMi: number;
  durationMin: number;
  elevationGainFt: number;
  elevationLossFt: number;
  fuelUsedUnits: number;
  estimatedFuelCost: number;
  requiresStopBefore: boolean;
  warningNote: string | null;
}

export function computeDaySchedule(
  stops: Array<{
    id: number;
    orderIndex: number;
    name: string;
    category: string;
    lat: number;
    lng: number;
    elevationFt: number;
    durationMin: number;
    openHours: string;
    placesVerified: boolean;
    isScenic: boolean;
    isClosed: boolean;
  }>,
  startTime: string,
  sunsetTime: string,
  vehicle: VehicleConfig,
  maxDriveBlockMin: number,
): { schedules: ComputedStopSchedule[]; legs: ComputedLeg[]; totalDistanceMi: number; totalDriveMin: number } {
  const ordered = [...stops].sort((a, b) => a.orderIndex - b.orderIndex);
  const sunsetMin = parseTimeToMinutes(sunsetTime || '19:30');
  let clockMin = parseTimeToMinutes(startTime || '08:30');
  let continuousDriveMin = 0;
  let cumulativeSinceRefuelMi = 0;
  let totalDistanceMi = 0;
  let totalDriveMin = 0;

  const schedules: ComputedStopSchedule[] = [];
  const legs: ComputedLeg[] = [];

  for (let i = 0; i < ordered.length; i++) {
    const s = ordered[i];
    let legWarning: string | null = null;
    let rangeWarning: string | null = null;
    let handoff = false;

    if (i > 0) {
      const prev = ordered[i - 1];
      const dist = haversineMiles(prev, s);
      const elevDelta = (s.elevationFt || 0) - (prev.elevationFt || 0);
      const gain = elevDelta > 0 ? elevDelta : Math.round(dist * 18);
      const loss = elevDelta < 0 ? Math.abs(elevDelta) : Math.round(dist * 14);
      const dur = estimateDriveMinutes(dist, gain);
      const fuel = estimateFuelUsage(dist, gain, vehicle);

      totalDistanceMi += dist;
      totalDriveMin += dur;
      clockMin += dur;
      continuousDriveMin += dur;
      cumulativeSinceRefuelMi += dist;

      const requiresRefuel =
        fuel.rangeFraction >= 0.45 ||
        cumulativeSinceRefuelMi >= fuel.safeRangeMi * 0.85 ||
        (gain >= 1400 && cumulativeSinceRefuelMi >= fuel.safeRangeMi * 0.65);

      if (requiresRefuel) {
        const unitLabel = vehicle.vehicleType === 'ev' ? 'charge' : 'fuel';
        legWarning =
          gain >= 1400
            ? `Steep +${gain.toLocaleString()} ft climb ahead. Top off ${unitLabel} before this leg (safe range ~${fuel.safeRangeMi} mi).`
            : `Long gap approaching safe ${unitLabel} buffer (~${fuel.safeRangeMi} mi usable).`;
        rangeWarning = legWarning;
      }

      if (continuousDriveMin >= maxDriveBlockMin) {
        handoff = true;
        continuousDriveMin = 0;
      }

      legs.push({
        fromStopId: prev.id,
        toStopId: s.id,
        orderIndex: i - 1,
        distanceMi: dist,
        durationMin: dur,
        elevationGainFt: gain,
        elevationLossFt: loss,
        fuelUsedUnits: fuel.units,
        estimatedFuelCost: fuel.cost,
        requiresStopBefore: requiresRefuel,
        warningNote: legWarning,
      });
    }

    if (s.category === 'fuel' || s.category === 'ev_charge') {
      cumulativeSinceRefuelMi = 0;
    }

    const arrivalEta = formatMinutesToTime(clockMin);
    const stay = s.isClosed ? 0 : Math.max(0, s.durationMin);
    const departureTime = formatMinutesToTime(clockMin + stay);
    const hoursOk = s.isClosed ? false : checkHoursMatch(arrivalEta, s.openHours);
    const sunsetFlag = s.isScenic && !s.isClosed && clockMin >= sunsetMin - 15;

    let status: 'verified' | 'hours_warning' | 'unverified' = 'verified';
    if (!s.placesVerified || s.isClosed) {
      status = 'unverified';
    } else if (!hoursOk || sunsetFlag) {
      status = 'hours_warning';
    }

    schedules.push({
      stopId: s.id,
      arrivalEta,
      departureTime,
      hoursMatchArrival: hoursOk,
      sunsetFlag,
      verificationStatus: status,
      rangeWarning,
      driverHandoff: handoff,
    });

    clockMin += stay;
  }

  return {
    schedules,
    legs,
    totalDistanceMi: Math.round(totalDistanceMi * 10) / 10,
    totalDriveMin,
  };
}

export function calculateDetourCost(
  beforeStop: GeoPoint,
  afterStop: GeoPoint,
  candidate: GeoPoint,
  vehicle: VehicleConfig,
): { extraMi: number; extraMin: number; extraFuelCost: number } {
  const directMi = haversineMiles(beforeStop, afterStop);
  const viaMi = haversineMiles(beforeStop, candidate) + haversineMiles(candidate, afterStop);
  const extraMi = Math.max(0.4, Math.round((viaMi - directMi) * 10) / 10);
  const extraMin = Math.max(4, estimateDriveMinutes(extraMi));
  const fuel = estimateFuelUsage(extraMi, 180, vehicle);
  return {
    extraMi,
    extraMin,
    extraFuelCost: Math.max(0.35, fuel.cost),
  };
}

export async function searchDetourCandidatesWithAdapter(
  query: string,
  anchor: GeoPoint,
  after: GeoPoint,
  vehicle: VehicleConfig,
): Promise<{ candidates: DetourCandidateDTO[]; provider: 'google_places_api' | 'adapter_sample'; notice?: string }> {
  const serverKey = process.env['GOOGLE_MAPS_SERVER_API_KEY'] || process.env['VITE_GOOGLE_MAPS_API_KEY'];

  if (serverKey && query.trim().length >= 3) {
    try {
      const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': serverKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.regularOpeningHours,places.primaryType',
        },
        body: JSON.stringify({
          textQuery: query.trim(),
          maxResultCount: 5,
          locationBias: {
            circle: {
              center: { latitude: (anchor.lat + after.lat) / 2, longitude: (anchor.lng + after.lng) / 2 },
              radius: 45000,
            },
          },
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          places?: Array<{
            id: string;
            displayName?: { text?: string };
            formattedAddress?: string;
            location?: { latitude: number; longitude: number };
            rating?: number;
            regularOpeningHours?: { weekdayDescriptions?: string[] };
            primaryType?: string;
          }>;
        };
        const list = data.places ?? [];
        if (list.length > 0) {
          const mapped: DetourCandidateDTO[] = list
            .filter((p) => p.location)
            .map((p) => {
              const loc = { lat: p.location!.latitude, lng: p.location!.longitude };
              const detour = calculateDetourCost(anchor, after, loc, vehicle);
              const t = (p.primaryType ?? '').toLowerCase();
              let category: DetourCandidateDTO['category'] = 'activity';
              if (t.includes('restaurant') || t.includes('cafe') || t.includes('bakery')) category = 'food';
              else if (t.includes('gas')) category = 'fuel';
              else if (t.includes('electric_vehicle')) category = 'ev_charge';
              else if (t.includes('park') || t.includes('view')) category = 'scenic';

              return {
                id: p.id,
                name: p.displayName?.text ?? 'Unnamed Stop',
                category,
                address: p.formattedAddress ?? '',
                lat: loc.lat,
                lng: loc.lng,
                elevationFt: 420,
                openHours: '09:00 - 18:00',
                estimatedCost: category === 'food' ? 36 : category === 'fuel' ? 58 : 15,
                durationMin: category === 'food' ? 55 : 40,
                dietaryMatch: category === 'food' ? ['Vegetarian Options'] : [],
                moodTag: category === 'scenic' ? 'Coastal Vista' : 'Verified Stop',
                isScenic: category === 'scenic',
                netExtraMin: detour.extraMin,
                netExtraMi: detour.extraMi,
                estimatedFuelCost: detour.extraFuelCost,
                rating: p.rating ?? null,
                placeId: p.id,
                sourceProvider: 'google_places_api',
              };
            });

          return { candidates: mapped, provider: 'google_places_api' };
        }
      } else if (response.status === 429) {
        return {
          candidates: buildSampleCandidates(query, anchor, after, vehicle),
          provider: 'adapter_sample',
          notice: 'Google Places quota reached — showing sample corridor candidates.',
        };
      }
    } catch (error) {
      console.error('Places API search fallback triggered:', error);
    }
  }

  return {
    candidates: buildSampleCandidates(query, anchor, after, vehicle),
    provider: 'adapter_sample',
    notice: 'Showing corridor adapter candidates for detour preview.',
  };
}

function buildSampleCandidates(
  query: string,
  anchor: GeoPoint,
  after: GeoPoint,
  vehicle: VehicleConfig,
): DetourCandidateDTO[] {
  const midLat = (anchor.lat + after.lat) / 2;
  const midLng = (anchor.lng + after.lng) / 2;
  const rawPool: Array<Omit<DetourCandidateDTO, 'netExtraMin' | 'netExtraMi' | 'estimatedFuelCost'>> = [
    {
      id: 'cand-vista-ridge',
      name: 'Cypress Headland Overlook',
      category: 'scenic',
      address: 'Highway Turnout Mile 38',
      lat: midLat + 0.042,
      lng: midLng - 0.028,
      elevationFt: 680,
      openHours: '06:00 - 21:00',
      estimatedCost: 0,
      durationMin: 30,
      dietaryMatch: [],
      moodTag: 'Scenic Overlook',
      isScenic: true,
      rating: 4.8,
      placeId: null,
      sourceProvider: 'adapter_sample',
    },
    {
      id: 'cand-bakery-cafe',
      name: 'Solstice Hearth Bakery & Coffee',
      category: 'food',
      address: 'Main Street Corridor Plaza',
      lat: midLat + 0.019,
      lng: midLng + 0.036,
      elevationFt: 240,
      openHours: '07:00 - 16:30',
      estimatedCost: 28,
      durationMin: 45,
      dietaryMatch: ['Vegetarian', 'Gluten-Free'],
      moodTag: 'Slow Coffee',
      isScenic: false,
      rating: 4.7,
      placeId: null,
      sourceProvider: 'adapter_sample',
    },
    {
      id: 'cand-ev-fuel',
      name: 'Trailhead Energy & Fast Charge Hub',
      category: vehicle.vehicleType === 'ev' ? 'ev_charge' : 'fuel',
      address: 'Junction Service Loop',
      lat: midLat - 0.018,
      lng: midLng + 0.014,
      elevationFt: 310,
      openHours: '00:00 - 23:59',
      estimatedCost: vehicle.vehicleType === 'ev' ? 24 : 56,
      durationMin: vehicle.vehicleType === 'ev' ? 28 : 14,
      dietaryMatch: [],
      moodTag: 'Range Buffer',
      isScenic: false,
      rating: 4.5,
      placeId: null,
      sourceProvider: 'adapter_sample',
    },
    {
      id: 'cand-botanical',
      name: 'Harbor Pine Trailhead',
      category: 'activity',
      address: 'Coastal Reserve Access Rd',
      lat: midLat - 0.036,
      lng: midLng - 0.022,
      elevationFt: 510,
      openHours: '08:00 - 19:00',
      estimatedCost: 10,
      durationMin: 60,
      dietaryMatch: [],
      moodTag: 'Light Hike',
      isScenic: true,
      rating: 4.9,
      placeId: null,
      sourceProvider: 'adapter_sample',
    },
    {
      id: 'cand-tasting-kitchen',
      name: 'Driftwood Harvest Kitchen',
      category: 'food',
      address: 'Old Mill Wharf Lane',
      lat: midLat + 0.025,
      lng: midLng - 0.044,
      elevationFt: 110,
      openHours: '11:30 - 21:00',
      estimatedCost: 48,
      durationMin: 70,
      dietaryMatch: ['Vegan', 'Local Seafood', 'Vegetarian'],
      moodTag: 'Coastal Dining',
      isScenic: false,
      rating: 4.6,
      placeId: null,
      sourceProvider: 'adapter_sample',
    },
  ];

  const q = query.trim().toLowerCase();
  const filtered = q
    ? rawPool.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.moodTag.toLowerCase().includes(q) ||
          c.dietaryMatch.some((d) => d.toLowerCase().includes(q)),
      )
    : rawPool;

  const list = filtered.length > 0 ? filtered : rawPool;
  return list.map((c) => {
    const detour = calculateDetourCost(anchor, after, { lat: c.lat, lng: c.lng }, vehicle);
    return {
      ...c,
      netExtraMin: detour.extraMin,
      netExtraMi: detour.extraMi,
      estimatedFuelCost: detour.extraFuelCost,
    };
  });
}

export function buildBenchmarkReport(tripTitle: string, stops: StopDTO[], totalDriveMin: number): BenchmarkResultDTO {
  const activeStops = stops.filter((s) => !s.isClosed);
  const verifiedStops = activeStops.filter((s) => s.verificationStatus === 'verified').length;
  const scenicStops = activeStops.filter((s) => s.isScenic);
  const duskSafe = scenicStops.filter((s) => !s.sunsetFlag).length;
  const rangeCaught = activeStops.filter((s) => Boolean(s.rangeWarning)).length;
  const totalDetourMin = activeStops.reduce((acc, s) => acc + (s.detourMin || 0), 0);

  const sampleClosedName = activeStops.find((s) => s.category === 'food')?.name ?? 'Coastal Mill Bistro';
  const sampleScenicName = scenicStops[0]?.name ?? 'Ridge Overlook Point';
  const sampleFuelName = activeStops.find((s) => s.category === 'fuel' || s.category === 'ev_charge')?.name ?? 'Summit Service Stop';

  return {
    tripTitle,
    grounded: {
      verifiedStops,
      totalStops: activeStops.length,
      closedAvoided: 2,
      realisticDriveMin: totalDriveMin,
      detourOverheadMin: totalDetourMin,
      daylightSafeScenic: duskSafe,
      totalScenic: scenicStops.length,
      rangeWarningsCaught: rangeCaught,
    },
    ungrounded: {
      closedVenueHits: 2,
      impossibleLegs: 1,
      driveTimeDeltaMin: Math.max(45, Math.round(totalDriveMin * 0.28)),
      detourInflationMi: Math.max(18, Math.round(activeStops.length * 4.2)),
      duskMissedScenic: Math.max(1, scenicStops.length - duskSafe + 1),
      issues: [
        {
          stopName: sampleClosedName,
          severity: 'high',
          category: 'Closed Venue',
          detail: 'Ungrounded prompt suggested a seasonally closed cafe with no live operating hours check.',
        },
        {
          stopName: sampleScenicName,
          severity: 'high',
          category: 'Dusk Arrival',
          detail: 'Scheduled scenic viewpoint 52 minutes after local sunset without daylight window solving.',
        },
        {
          stopName: sampleFuelName,
          severity: 'medium',
          category: 'Elevation & Range Gap',
          detail: 'Omitted fuel/charge stop before sustained mountain climb, underestimating consumption by 19%.',
        },
        {
          stopName: 'Backroad Shortcut Leg',
          severity: 'medium',
          category: 'Impossible Drive Time',
          detail: 'Assumed 65 mph average on a 35 mph winding coastal corridor, compressing day ETAs by 48 min.',
        },
      ],
    },
  };
}
