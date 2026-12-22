export interface UserProfileDTO {
  id: number;
  uid: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  vehicleName: string;
  vehicleType: 'gas' | 'ev' | 'hybrid';
  mpgOrKwhPer100: number;
  tankOrBatteryCapacity: number;
  rangeBufferPct: number;
  defaultDietary: string[];
  preferredUnits: 'mi' | 'km';
  currency: 'USD' | 'EUR' | 'GBP' | 'CAD';
  maxDriveBlockMin: number;
  restCadenceMin: number;
  isDemo?: boolean;
}

export interface StopDTO {
  id: number;
  tripDayId: number;
  tripId: number;
  orderIndex: number;
  name: string;
  category: 'scenic' | 'food' | 'fuel' | 'ev_charge' | 'lodging' | 'activity' | 'rest';
  address: string;
  lat: number;
  lng: number;
  elevationFt: number;
  placeId: string | null;
  arrivalEta: string;
  departureTime: string;
  durationMin: number;
  openHours: string;
  verificationStatus: 'verified' | 'hours_warning' | 'unverified';
  placesVerified: boolean;
  hoursMatchArrival: boolean;
  routeChecked: boolean;
  isLocked: boolean;
  isScenic: boolean;
  isClosed: boolean;
  estimatedCost: number;
  dietaryMatch: string[];
  moodTag: string;
  notes: string;
  detourMin: number;
  detourMi: number;
  detourFuelCost: number;
  driverHandoff: boolean;
  rangeWarning: string | null;
  sunsetFlag: boolean;
  rating: number | null;
  sourceProvider: string;
}

export interface RouteLegDTO {
  id: number;
  tripId: number;
  tripDayId: number;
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
  encodedPolyline: string | null;
}

export interface TripDayDTO {
  id: number;
  tripId: number;
  dayNumber: number;
  date: string;
  title: string;
  startTime: string;
  sunsetTime: string;
  dietaryTags: string[];
  moodTags: string[];
  notes: string;
  driverHandoffAt: string | null;
  stops: StopDTO[];
  legs: RouteLegDTO[];
}

export interface CollaboratorDTO {
  id: number;
  tripId: number;
  email: string;
  name: string;
  role: 'owner' | 'editor' | 'viewer';
  invitedAt: string;
}

export interface TripVersionDTO {
  id: number;
  tripId: number;
  versionNumber: number;
  authorName: string;
  summary: string;
  diffDetail: string;
  createdAt: string;
}

export interface ExpenseDTO {
  id: number;
  tripId: number;
  stopId: number | null;
  category: 'fuel' | 'food' | 'lodging' | 'tolls' | 'activities';
  title: string;
  estimatedAmount: number;
  actualAmount: number;
  paidBy: string;
  receiptNote: string;
  expenseDate: string;
  createdAt: string;
}

export interface LiveShareDTO {
  id: number;
  tripId: number;
  token: string;
  label: string;
  isActive: boolean;
  includeBudget: boolean;
  createdAt: string;
}

export interface TripSummaryDTO {
  id: number;
  ownerId: number;
  title: string;
  subtitle: string;
  origin: string;
  destination: string;
  status: 'draft' | 'active' | 'completed';
  startDate: string;
  endDate: string;
  totalBudget: number;
  fuelPricePerUnit: number;
  vehicleName: string;
  vehicleType: 'gas' | 'ev' | 'hybrid';
  mpgOrKwhPer100: number;
  tankOrBatteryCapacity: number;
  maxDriveBlockMin: number;
  restCadenceMin: number;
  driverNames: string[];
  coverImageUrl: string;
  totalDistanceMi: number;
  totalDriveMin: number;
  actualDistanceMi: number | null;
  highlightsNote: string;
  stopCount: number;
  verifiedCount: number;
  dayCount: number;
  spentTotal: number;
  updatedAt: string;
}

export interface TripDetailDTO extends TripSummaryDTO {
  days: TripDayDTO[];
  collaborators: CollaboratorDTO[];
  versions: TripVersionDTO[];
  expenses: ExpenseDTO[];
  liveShares: LiveShareDTO[];
  myRole: 'owner' | 'editor' | 'viewer';
}

export interface DetourCandidateDTO {
  id: string;
  name: string;
  category: 'scenic' | 'food' | 'fuel' | 'ev_charge' | 'activity' | 'rest';
  address: string;
  lat: number;
  lng: number;
  elevationFt: number;
  openHours: string;
  estimatedCost: number;
  durationMin: number;
  dietaryMatch: string[];
  moodTag: string;
  isScenic: boolean;
  netExtraMin: number;
  netExtraMi: number;
  estimatedFuelCost: number;
  rating: number | null;
  placeId: string | null;
  sourceProvider: 'google_places_api' | 'adapter_sample';
}

export interface BenchmarkResultDTO {
  tripTitle: string;
  grounded: {
    verifiedStops: number;
    totalStops: number;
    closedAvoided: number;
    realisticDriveMin: number;
    detourOverheadMin: number;
    daylightSafeScenic: number;
    totalScenic: number;
    rangeWarningsCaught: number;
  };
  ungrounded: {
    closedVenueHits: number;
    impossibleLegs: number;
    driveTimeDeltaMin: number;
    detourInflationMi: number;
    duskMissedScenic: number;
    issues: Array<{
      stopName: string;
      severity: 'high' | 'medium';
      category: string;
      detail: string;
    }>;
  };
}
