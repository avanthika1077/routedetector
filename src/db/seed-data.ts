export interface SeedStopInput {
  name: string;
  category: 'scenic' | 'food' | 'fuel' | 'ev_charge' | 'lodging' | 'activity' | 'rest';
  address: string;
  lat: number;
  lng: number;
  elevationFt: number;
  durationMin: number;
  openHours: string;
  isLocked?: boolean;
  isScenic?: boolean;
  estimatedCost: number;
  dietaryMatch?: string[];
  moodTag?: string;
  notes?: string;
  detourMin?: number;
  detourMi?: number;
  detourFuelCost?: number;
  rating?: number;
  placesVerified?: boolean;
}

export interface SeedDayInput {
  dayNumber: number;
  date: string;
  title: string;
  startTime: string;
  sunsetTime: string;
  dietaryTags: string[];
  moodTags: string[];
  notes: string;
  stops: SeedStopInput[];
}

export interface SeedTripInput {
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
  actualDistanceMi?: number | null;
  highlightsNote?: string;
  days: SeedDayInput[];
  collaborators: Array<{ email: string; name: string; role: 'editor' | 'viewer' }>;
  expenses: Array<{
    category: 'fuel' | 'food' | 'lodging' | 'tolls' | 'activities';
    title: string;
    estimatedAmount: number;
    actualAmount: number;
    paidBy: string;
    receiptNote: string;
    expenseDate: string;
  }>;
  versionNote: { summary: string; diffDetail: string };
}

export const HERO_IMAGE_URL = '/src/assets/images/hero_corridor_highway_1797955624249.jpg';
export const BIG_SUR_IMAGE_URL = '/src/assets/images/trip_big_sur_1797955626122.jpg';
export const BLUE_RIDGE_IMAGE_URL = '/src/assets/images/trip_blue_ridge_1797955623656.jpg';
export const ZION_IMAGE_URL = '/src/assets/images/trip_zion_corridor_1797955626908.jpg';
export const CASCADE_IMAGE_URL = '/src/assets/images/trip_cascade_loop_1797955626079.jpg';

export const SEED_TRIPS: SeedTripInput[] = [
  {
    title: 'Pacific Coast & Big Sur Corridor',
    subtitle: 'Three-day cliffside drive with daylight-solved overlooks and verified fuel buffers.',
    origin: 'San Francisco, CA',
    destination: 'Santa Barbara, CA',
    status: 'active',
    startDate: '2026-10-14',
    endDate: '2026-10-16',
    totalBudget: 1650,
    fuelPricePerUnit: 4.85,
    vehicleName: 'Subaru Outback Touring',
    vehicleType: 'gas',
    mpgOrKwhPer100: 27,
    tankOrBatteryCapacity: 18.5,
    maxDriveBlockMin: 140,
    restCadenceMin: 20,
    driverNames: ['Maya Lin', 'Devon Park'],
    coverImageUrl: BIG_SUR_IMAGE_URL,
    highlightsNote: 'Golden hour at Bixby Creek ran right inside the daylight window after shifting lunch 25 minutes earlier.',
    collaborators: [
      { email: 'devon.park@corridorai.example', name: 'Devon Park', role: 'editor' },
      { email: 'sara.kim@corridorai.example', name: 'Sara Kim', role: 'viewer' },
    ],
    expenses: [
      { category: 'fuel', title: 'Half Moon Bay Fill-Up', estimatedAmount: 62, actualAmount: 65.4, paidBy: 'Maya Lin', receiptNote: '13.4 gal @ $4.88', expenseDate: '2026-10-14' },
      { category: 'food', title: 'Carmel Village Bakery', estimatedAmount: 42, actualAmount: 38.75, paidBy: 'Devon Park', receiptNote: 'Coffee & sourdough', expenseDate: '2026-10-14' },
      { category: 'lodging', title: 'Big Sur River Inn Cabin', estimatedAmount: 340, actualAmount: 355.0, paidBy: 'Maya Lin', receiptNote: 'Hard reservation incl. tax', expenseDate: '2026-10-14' },
      { category: 'activities', title: 'Point Lobos Reserve Entry', estimatedAmount: 10, actualAmount: 10.0, paidBy: 'Devon Park', receiptNote: 'Day vehicle pass', expenseDate: '2026-10-15' },
      { category: 'tolls', title: 'Golden Gate Corridor Return', estimatedAmount: 9.4, actualAmount: 9.4, paidBy: 'Maya Lin', receiptNote: 'FasTrak automatic', expenseDate: '2026-10-16' },
      { category: 'food', title: 'Cambria Seaside Dinner', estimatedAmount: 95, actualAmount: 108.2, paidBy: 'Devon Park', receiptNote: 'Shared seafood platter', expenseDate: '2026-10-15' },
    ],
    versionNote: {
      summary: 'Locked coastal cabin and reordered lunch before sunset window',
      diffDetail: 'Moved Big Sur Overlook 55 min earlier so arrival lands 42 min before 18:28 dusk. Verified Cambria fuel station before coastal grade.',
    },
    days: [
      {
        dayNumber: 1,
        date: '2026-10-14',
        title: 'Bay Area to Big Sur Redwoods',
        startTime: '08:30',
        sunsetTime: '18:32',
        dietaryTags: ['Vegetarian', 'Coastal Coffee'],
        moodTags: ['Scenic Coast', 'Slow Morning'],
        notes: 'Early departure clears South Bay traffic before Santa Cruz.',
        stops: [
          {
            name: 'San Francisco Embarcadero Start',
            category: 'rest',
            address: 'The Embarcadero, San Francisco, CA',
            lat: 37.7955,
            lng: -122.3937,
            elevationFt: 16,
            durationMin: 15,
            openHours: '00:00 - 23:59',
            estimatedCost: 0,
            moodTag: 'Departure',
            notes: 'Odometer reset and driver 1 shift starts.',
            rating: 4.8,
          },
          {
            name: 'Pigeon Point Lighthouse Vista',
            category: 'scenic',
            address: '210 Pigeon Point Rd, Pescadero, CA',
            lat: 37.1817,
            lng: -122.3939,
            elevationFt: 115,
            durationMin: 35,
            openHours: '08:00 - 18:00',
            isScenic: true,
            estimatedCost: 0,
            moodTag: 'Coastal Bluff',
            detourMin: 4,
            detourMi: 1.4,
            detourFuelCost: 0.25,
            rating: 4.8,
          },
          {
            name: 'Carmel-by-the-Sea Bakery Lunch',
            category: 'food',
            address: 'Ocean Ave, Carmel-by-the-Sea, CA',
            lat: 36.5552,
            lng: -121.9233,
            elevationFt: 220,
            durationMin: 55,
            openHours: '07:30 - 17:00',
            estimatedCost: 42,
            dietaryMatch: ['Vegetarian', 'Gluten-Free'],
            moodTag: 'Village Pause',
            rating: 4.7,
          },
          {
            name: 'Bixby Creek Bridge Overlook',
            category: 'scenic',
            address: 'CA-1 Mile Marker 59, Big Sur, CA',
            lat: 36.3715,
            lng: -121.9017,
            elevationFt: 280,
            durationMin: 35,
            openHours: '06:00 - 20:00',
            isScenic: true,
            estimatedCost: 0,
            moodTag: 'Golden Hour',
            detourMin: 0,
            detourMi: 0,
            detourFuelCost: 0,
            rating: 4.9,
          },
          {
            name: 'Big Sur River Inn Check-In',
            category: 'lodging',
            address: '46800 CA-1, Big Sur, CA',
            lat: 36.2704,
            lng: -121.8081,
            elevationFt: 240,
            durationMin: 0,
            openHours: 'Check-in 15:00 - 22:00',
            isLocked: true,
            estimatedCost: 340,
            moodTag: 'Hard Reservation',
            notes: 'Booked cabin #14 under Maya Lin. Non-refundable after 18:00.',
            rating: 4.6,
          },
        ],
      },
      {
        dayNumber: 2,
        date: '2026-10-15',
        title: 'Big Sur Cliffs to Cambria & SLO',
        startTime: '09:00',
        sunsetTime: '18:28',
        dietaryTags: ['Local Seafood', 'Pescatarian'],
        moodTags: ['Wild Coast', 'Easy Trails'],
        notes: 'Confirm fuel tank stays above 45% before Ragged Point grades.',
        stops: [
          {
            name: 'McWay Falls Trail Overlook',
            category: 'scenic',
            address: 'Julia Pfeiffer Burns State Park, CA',
            lat: 36.1581,
            lng: -121.6722,
            elevationFt: 380,
            durationMin: 45,
            openHours: '07:00 - 18:30',
            isScenic: true,
            estimatedCost: 10,
            moodTag: 'Iconic Cove',
            rating: 4.9,
          },
          {
            name: 'Ragged Point Cliffside Fuel & Rest',
            category: 'fuel',
            address: '19019 CA-1, San Simeon, CA',
            lat: 35.7802,
            lng: -121.3292,
            elevationFt: 420,
            durationMin: 25,
            openHours: '08:00 - 19:00',
            estimatedCost: 68,
            moodTag: 'Range Buffer',
            notes: 'Last reliable fuel pump for 45 miles heading north/south.',
            rating: 4.3,
          },
          {
            name: 'Piedras Blancas Elephant Seal Vista',
            category: 'scenic',
            address: 'CA-1, San Simeon, CA',
            lat: 35.6641,
            lng: -121.2589,
            elevationFt: 45,
            durationMin: 35,
            openHours: '06:00 - 20:00',
            isScenic: true,
            estimatedCost: 0,
            moodTag: 'Wildlife',
            rating: 4.8,
          },
          {
            name: 'Cambria Seaside Bistro',
            category: 'food',
            address: 'Moonstone Beach Dr, Cambria, CA',
            lat: 35.5736,
            lng: -121.1135,
            elevationFt: 65,
            durationMin: 75,
            openHours: '11:30 - 21:00',
            estimatedCost: 95,
            dietaryMatch: ['Local Seafood', 'Vegetarian'],
            moodTag: 'Oceanfront Dinner',
            rating: 4.7,
          },
          {
            name: 'Morro Bay Coastal Lodge',
            category: 'lodging',
            address: 'Embarcadero, Morro Bay, CA',
            lat: 35.3659,
            lng: -120.8499,
            elevationFt: 30,
            durationMin: 0,
            openHours: 'Check-in 15:00 - 23:00',
            isLocked: true,
            estimatedCost: 245,
            moodTag: 'Hard Reservation',
            rating: 4.5,
          },
        ],
      },
      {
        dayNumber: 3,
        date: '2026-10-16',
        title: 'Central Coast Vineyards to Santa Barbara',
        startTime: '09:30',
        sunsetTime: '18:24',
        dietaryTags: ['Gluten-Free', 'Farm-to-Table'],
        moodTags: ['Relaxed Cruise', 'Sunset Finish'],
        notes: 'Final leg transitions inland through Gaviota Pass.',
        stops: [
          {
            name: 'San Luis Obispo Coffee Roasters',
            category: 'food',
            address: 'Higuera St, San Luis Obispo, CA',
            lat: 35.2801,
            lng: -120.6625,
            elevationFt: 230,
            durationMin: 40,
            openHours: '07:00 - 17:00',
            estimatedCost: 28,
            dietaryMatch: ['Vegetarian', 'Gluten-Free'],
            moodTag: 'Morning Brew',
            rating: 4.7,
          },
          {
            name: 'Gaviota Coast Scenic Turnout',
            category: 'scenic',
            address: 'US-101 Southbound, Gaviota, CA',
            lat: 34.4742,
            lng: -120.2286,
            elevationFt: 190,
            durationMin: 25,
            openHours: '06:00 - 21:00',
            isScenic: true,
            estimatedCost: 0,
            moodTag: 'Ocean Horizon',
            rating: 4.6,
          },
          {
            name: 'Santa Barbara Waterfront Finish',
            category: 'activity',
            address: 'Stearns Wharf, Santa Barbara, CA',
            lat: 34.4099,
            lng: -119.6854,
            elevationFt: 15,
            durationMin: 60,
            openHours: '08:00 - 22:00',
            estimatedCost: 35,
            moodTag: 'Arrival',
            rating: 4.8,
          },
        ],
      },
    ],
  },
  {
    title: 'Blue Ridge Parkway Ridge Run',
    subtitle: 'High-elevation crest drive through autumn overlooks with EV range safety buffers.',
    origin: 'Charlottesville, VA',
    destination: 'Asheville, NC',
    status: 'draft',
    startDate: '2026-11-02',
    endDate: '2026-11-03',
    totalBudget: 940,
    fuelPricePerUnit: 0.36,
    vehicleName: 'Rivian R1S Dual-Motor',
    vehicleType: 'ev',
    mpgOrKwhPer100: 39,
    tankOrBatteryCapacity: 135,
    maxDriveBlockMin: 120,
    restCadenceMin: 25,
    driverNames: ['Maya Lin'],
    coverImageUrl: BLUE_RIDGE_IMAGE_URL,
    collaborators: [{ email: 'nina.patel@corridorai.example', name: 'Nina Patel', role: 'viewer' }],
    expenses: [
      { category: 'lodging', title: 'Roanoke Ridge Cabin Deposit', estimatedAmount: 210, actualAmount: 210, paidBy: 'Maya Lin', receiptNote: 'Deposit confirmed', expenseDate: '2026-11-02' },
    ],
    versionNote: {
      summary: 'Added DC fast charge buffer ahead of Mt. Mitchell climb',
      diffDetail: 'Inserted 25-minute Roanoke fast charge to protect 18% state-of-charge reserve over 4,800 ft elevation pass.',
    },
    days: [
      {
        dayNumber: 1,
        date: '2026-11-02',
        title: 'Shenandoah Crest to Roanoke',
        startTime: '08:15',
        sunsetTime: '17:28',
        dietaryTags: ['Vegan', 'Hot Drinks'],
        moodTags: ['Autumn Mist', 'Panoramic'],
        notes: 'Parkway speed limit averages 40–45 mph; expect wildlife crossings.',
        stops: [
          { name: 'Rockfish Gap Milepost 0', category: 'scenic', address: 'Blue Ridge Pkwy, Afton, VA', lat: 38.0315, lng: -78.8594, elevationFt: 1900, durationMin: 20, openHours: '06:00 - 20:00', isScenic: true, estimatedCost: 0, rating: 4.8 },
          { name: 'Peaks of Otter Lodge Cafe', category: 'food', address: '85554 Blue Ridge Pkwy, Bedford, VA', lat: 37.4491, lng: -79.5991, elevationFt: 2560, durationMin: 55, openHours: '08:00 - 19:00', estimatedCost: 34, dietaryMatch: ['Vegetarian'], rating: 4.5 },
          { name: 'Roanoke Fast Charge Plaza', category: 'ev_charge', address: 'Valley View Blvd, Roanoke, VA', lat: 37.3052, lng: -79.9631, elevationFt: 980, durationMin: 30, openHours: '00:00 - 23:59', estimatedCost: 22, rating: 4.4 },
          { name: 'Mill Mountain Hotel', category: 'lodging', address: 'Roanoke, VA', lat: 37.271, lng: -79.9414, elevationFt: 940, durationMin: 0, openHours: 'Check-in 15:00 - 23:00', isLocked: true, estimatedCost: 210, rating: 4.6 },
        ],
      },
      {
        dayNumber: 2,
        date: '2026-11-03',
        title: 'High Country Pass to Asheville',
        startTime: '08:30',
        sunsetTime: '17:32',
        dietaryTags: ['Farm-to-Table'],
        moodTags: ['Elevation Climb', 'Quiet Forest'],
        notes: 'Check Craggy Gardens visibility before detour.',
        stops: [
          { name: 'Linn Cove Viaduct Overlook', category: 'scenic', address: 'Milepost 304, Linville, NC', lat: 36.0933, lng: -81.8129, elevationFt: 4100, durationMin: 40, openHours: '06:00 - 19:30', isScenic: true, estimatedCost: 0, rating: 4.9 },
          { name: 'Craggy Gardens Pinnacle View', category: 'scenic', address: 'Milepost 364, Barnardsville, NC', lat: 35.7024, lng: -82.3752, elevationFt: 5640, durationMin: 45, openHours: '07:00 - 18:00', isScenic: true, estimatedCost: 0, placesVerified: true, rating: 4.8 },
          { name: 'Asheville River Arts District', category: 'activity', address: 'Foundy St, Asheville, NC', lat: 35.5885, lng: -82.5673, elevationFt: 2050, durationMin: 60, openHours: '10:00 - 20:00', estimatedCost: 48, rating: 4.7 },
        ],
      },
    ],
  },
  {
    title: 'Utah Red Rock Canyon Loop',
    subtitle: 'Completed desert circuit between Zion, Bryce, and Escalante with full receipt reconciliation.',
    origin: 'Las Vegas, NV',
    destination: 'Page, AZ',
    status: 'completed',
    startDate: '2026-09-05',
    endDate: '2026-09-06',
    totalBudget: 1100,
    fuelPricePerUnit: 3.92,
    vehicleName: 'Toyota RAV4 Hybrid',
    vehicleType: 'hybrid',
    mpgOrKwhPer100: 39,
    tankOrBatteryCapacity: 14.5,
    maxDriveBlockMin: 150,
    restCadenceMin: 20,
    driverNames: ['Maya Lin', 'Devon Park'],
    coverImageUrl: ZION_IMAGE_URL,
    actualDistanceMi: 368.4,
    highlightsNote: 'Completed 11 miles under detour projection. Sunrise at Bryce Amphitheater exceeded expectations; Kanab dinner ran $14 over estimate.',
    collaborators: [
      { email: 'devon.park@corridorai.example', name: 'Devon Park', role: 'editor' },
    ],
    expenses: [
      { category: 'fuel', title: 'St. George Fuel Top-Off', estimatedAmount: 42, actualAmount: 39.8, paidBy: 'Maya Lin', receiptNote: '10.1 gal @ $3.94', expenseDate: '2026-09-05' },
      { category: 'food', title: 'Springdale Canyon Kitchen', estimatedAmount: 58, actualAmount: 61.5, paidBy: 'Devon Park', receiptNote: 'Post-hike lunch', expenseDate: '2026-09-05' },
      { category: 'lodging', title: 'Bryce Canyon Rim Cabin', estimatedAmount: 280, actualAmount: 274.0, paidBy: 'Maya Lin', receiptNote: 'Booked direct rate', expenseDate: '2026-09-05' },
      { category: 'activities', title: 'National Parks Pass Entry', estimatedAmount: 35, actualAmount: 35.0, paidBy: 'Maya Lin', receiptNote: 'Zion & Bryce pass', expenseDate: '2026-09-05' },
      { category: 'food', title: 'Kanab Desert Bistro', estimatedAmount: 72, actualAmount: 86.4, paidBy: 'Devon Park', receiptNote: 'Added appetizers', expenseDate: '2026-09-06' },
      { category: 'tolls', title: 'Lake Powell Recreation Fee', estimatedAmount: 30, actualAmount: 30.0, paidBy: 'Maya Lin', receiptNote: 'Vehicle entry', expenseDate: '2026-09-06' },
    ],
    versionNote: {
      summary: 'Finalized actual mileage and post-trip receipt reconciliation',
      diffDetail: 'Logged 6 receipts totaling $526.70 vs. $517.00 estimated (+1.9% variance).',
    },
    days: [
      {
        dayNumber: 1,
        date: '2026-09-05',
        title: 'Zion Canyon to Bryce Rim',
        startTime: '07:30',
        sunsetTime: '19:48',
        dietaryTags: ['High Protein', 'Hydration'],
        moodTags: ['Desert Architecture', 'Golden Light'],
        notes: 'Entered Zion tunnel early to avoid RV escorts.',
        stops: [
          { name: 'Zion Canyon Visitor Trailhead', category: 'scenic', address: 'Zion Park Blvd, Springdale, UT', lat: 37.2001, lng: -112.9871, elevationFt: 4000, durationMin: 60, openHours: '07:00 - 20:00', isScenic: true, estimatedCost: 35, rating: 4.9 },
          { name: 'Checkerboard Mesa Overlook', category: 'scenic', address: 'UT-9 East Entrance, UT', lat: 37.2279, lng: -112.8794, elevationFt: 5790, durationMin: 25, openHours: '06:00 - 21:00', isScenic: true, estimatedCost: 0, rating: 4.8 },
          { name: 'Bryce Canyon Rim Cabin', category: 'lodging', address: 'UT-63, Bryce Canyon City, UT', lat: 37.6697, lng: -112.1558, elevationFt: 7900, durationMin: 0, openHours: 'Check-in 15:00 - 22:00', isLocked: true, estimatedCost: 280, rating: 4.7 },
        ],
      },
      {
        dayNumber: 2,
        date: '2026-09-06',
        title: 'Red Canyon to Horseshoe Bend',
        startTime: '08:00',
        sunsetTime: '19:44',
        dietaryTags: ['Casual Southwest'],
        moodTags: ['Open Highway'],
        notes: 'High desert climb cools quickly after sunset.',
        stops: [
          { name: 'Sunrise Point Amphitheater', category: 'scenic', address: 'Bryce Canyon National Park, UT', lat: 37.6283, lng: -112.1621, elevationFt: 8015, durationMin: 45, openHours: '05:30 - 21:00', isScenic: true, estimatedCost: 0, rating: 4.9 },
          { name: 'Kanab Fuel & Lunch Stop', category: 'food', address: 'Center St, Kanab, UT', lat: 37.0475, lng: -112.5263, elevationFt: 4970, durationMin: 55, openHours: '08:00 - 20:00', estimatedCost: 72, rating: 4.6 },
          { name: 'Horseshoe Bend Overlook', category: 'scenic', address: 'US-89 Milepost 545, Page, AZ', lat: 36.8791, lng: -111.5104, elevationFt: 4200, durationMin: 45, openHours: '06:00 - 20:30', isScenic: true, estimatedCost: 10, rating: 4.8 },
        ],
      },
    ],
  },
  {
    title: 'North Cascades Alpine Loop',
    subtitle: 'Glacial lake switchbacks and mountain pass pacing built for single-day alpine light.',
    origin: 'Seattle, WA',
    destination: 'Winthrop, WA',
    status: 'draft',
    startDate: '2026-08-19',
    endDate: '2026-08-20',
    totalBudget: 860,
    fuelPricePerUnit: 4.35,
    vehicleName: 'Subaru Outback Touring',
    vehicleType: 'gas',
    mpgOrKwhPer100: 27,
    tankOrBatteryCapacity: 18.5,
    maxDriveBlockMin: 150,
    restCadenceMin: 20,
    driverNames: ['Maya Lin'],
    coverImageUrl: CASCADE_IMAGE_URL,
    collaborators: [],
    expenses: [],
    versionNote: {
      summary: 'Initial alpine corridor route generated with pass range checks',
      diffDetail: 'Added Newhalem fuel caution ahead of Washington Pass (5,477 ft).',
    },
    days: [
      {
        dayNumber: 1,
        date: '2026-08-19',
        title: 'Puget Sound to Diablo Lake & Winthrop',
        startTime: '08:00',
        sunsetTime: '20:16',
        dietaryTags: ['Coffee & Bakery'],
        moodTags: ['Alpine Peaks', 'Glacial Lakes'],
        notes: 'Verify Highway 20 pass status before leaving Marblemount.',
        stops: [
          { name: 'Marblemount Fuel & Espresso', category: 'fuel', address: 'Cascade River Rd, Marblemount, WA', lat: 48.5293, lng: -121.4257, elevationFt: 320, durationMin: 25, openHours: '06:30 - 19:00', estimatedCost: 58, rating: 4.5 },
          { name: 'Diablo Lake Vista Point', category: 'scenic', address: 'WA-20 Milepost 132, WA', lat: 48.7118, lng: -121.1169, elevationFt: 1200, durationMin: 40, openHours: '06:00 - 21:00', isScenic: true, estimatedCost: 0, rating: 4.9 },
          { name: 'Washington Pass Overlook', category: 'scenic', address: 'WA-20 Milepost 162, WA', lat: 48.5276, lng: -120.6487, elevationFt: 5477, durationMin: 35, openHours: '07:00 - 20:00', isScenic: true, estimatedCost: 0, rating: 4.9 },
          { name: 'Winthrop Timberline Inn', category: 'lodging', address: 'Riverside Ave, Winthrop, WA', lat: 48.4779, lng: -120.1862, elevationFt: 1765, durationMin: 0, openHours: 'Check-in 15:00 - 22:00', isLocked: true, estimatedCost: 198, rating: 4.6 },
        ],
      },
    ],
  },
];
