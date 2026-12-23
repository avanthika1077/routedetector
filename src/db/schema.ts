import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  avatarUrl: text('avatar_url'),
  role: text('role').notNull().default('traveler'),
  vehicleName: text('vehicle_name').notNull().default('Subaru Outback Touring'),
  vehicleType: text('vehicle_type').notNull().default('gas'),
  mpgOrKwhPer100: real('mpg_or_kwh_per_100').notNull().default(28),
  tankOrBatteryCapacity: real('tank_or_battery_capacity').notNull().default(18.5),
  rangeBufferPct: integer('range_buffer_pct').notNull().default(18),
  defaultDietary: text('default_dietary').notNull().default('[]'),
  preferredUnits: text('preferred_units').notNull().default('mi'),
  currency: text('currency').notNull().default('USD'),
  maxDriveBlockMin: integer('max_drive_block_min').notNull().default(150),
  restCadenceMin: integer('rest_cadence_min').notNull().default(20),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const trips = pgTable('trips', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  origin: text('origin').notNull(),
  destination: text('destination').notNull(),
  status: text('status').notNull().default('draft'),
  startDate: text('start_date').notNull().default(''),
  endDate: text('end_date').notNull().default(''),
  totalBudget: real('total_budget').notNull().default(1200),
  fuelPricePerUnit: real('fuel_price_per_unit').notNull().default(4.15),
  vehicleName: text('vehicle_name').notNull().default('Subaru Outback Touring'),
  vehicleType: text('vehicle_type').notNull().default('gas'),
  mpgOrKwhPer100: real('mpg_or_kwh_per_100').notNull().default(28),
  tankOrBatteryCapacity: real('tank_or_battery_capacity').notNull().default(18.5),
  maxDriveBlockMin: integer('max_drive_block_min').notNull().default(150),
  restCadenceMin: integer('rest_cadence_min').notNull().default(20),
  driverNames: text('driver_names').notNull().default('["Maya Lin"]'),
  coverImageUrl: text('cover_image_url').notNull().default(''),
  totalDistanceMi: real('total_distance_mi').notNull().default(0),
  totalDriveMin: integer('total_drive_min').notNull().default(0),
  actualDistanceMi: real('actual_distance_mi'),
  highlightsNote: text('highlights_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tripCollaborators = pgTable('trip_collaborators', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  role: text('role').notNull().default('viewer'),
  invitedAt: timestamp('invited_at').defaultNow().notNull(),
});

export const tripDays = pgTable('trip_days', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  dayNumber: integer('day_number').notNull(),
  date: text('date').notNull().default(''),
  title: text('title').notNull(),
  startTime: text('start_time').notNull().default('08:30'),
  sunsetTime: text('sunset_time').notNull().default('19:35'),
  dietaryTags: text('dietary_tags').notNull().default('[]'),
  moodTags: text('mood_tags').notNull().default('[]'),
  notes: text('notes').notNull().default(''),
  driverHandoffAt: text('driver_handoff_at'),
});

export const stops = pgTable('stops', {
  id: serial('id').primaryKey(),
  tripDayId: integer('trip_day_id')
    .references(() => tripDays.id, { onDelete: 'cascade' })
    .notNull(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  orderIndex: integer('order_index').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('scenic'),
  address: text('address').notNull().default(''),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  elevationFt: integer('elevation_ft').notNull().default(0),
  placeId: text('place_id'),
  arrivalEta: text('arrival_eta').notNull().default('09:00'),
  departureTime: text('departure_time').notNull().default('09:45'),
  durationMin: integer('duration_min').notNull().default(45),
  openHours: text('open_hours').notNull().default('08:00 - 20:00'),
  verificationStatus: text('verification_status').notNull().default('verified'),
  placesVerified: boolean('places_verified').notNull().default(true),
  hoursMatchArrival: boolean('hours_match_arrival').notNull().default(true),
  routeChecked: boolean('route_checked').notNull().default(true),
  isLocked: boolean('is_locked').notNull().default(false),
  isScenic: boolean('is_scenic').notNull().default(false),
  isClosed: boolean('is_closed').notNull().default(false),
  estimatedCost: real('estimated_cost').notNull().default(0),
  dietaryMatch: text('dietary_match').notNull().default('[]'),
  moodTag: text('mood_tag').notNull().default(''),
  notes: text('notes').notNull().default(''),
  detourMin: integer('detour_min').notNull().default(0),
  detourMi: real('detour_mi').notNull().default(0),
  detourFuelCost: real('detour_fuel_cost').notNull().default(0),
  driverHandoff: boolean('driver_handoff').notNull().default(false),
  rangeWarning: text('range_warning'),
  sunsetFlag: boolean('sunset_flag').notNull().default(false),
  rating: real('rating'),
  sourceProvider: text('source_provider').notNull().default('adapter_sample'),
});

export const routeLegs = pgTable('route_legs', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  tripDayId: integer('trip_day_id')
    .references(() => tripDays.id, { onDelete: 'cascade' })
    .notNull(),
  fromStopId: integer('from_stop_id')
    .references(() => stops.id, { onDelete: 'cascade' })
    .notNull(),
  toStopId: integer('to_stop_id')
    .references(() => stops.id, { onDelete: 'cascade' })
    .notNull(),
  orderIndex: integer('order_index').notNull(),
  distanceMi: real('distance_mi').notNull(),
  durationMin: integer('duration_min').notNull(),
  elevationGainFt: integer('elevation_gain_ft').notNull().default(0),
  elevationLossFt: integer('elevation_loss_ft').notNull().default(0),
  fuelUsedUnits: real('fuel_used_units').notNull().default(0),
  estimatedFuelCost: real('estimated_fuel_cost').notNull().default(0),
  requiresStopBefore: boolean('requires_stop_before').notNull().default(false),
  warningNote: text('warning_note'),
  encodedPolyline: text('encoded_polyline'),
});

export const tripVersions = pgTable('trip_versions', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  authorName: text('author_name').notNull(),
  summary: text('summary').notNull(),
  diffDetail: text('diff_detail').notNull(),
  snapshotJson: text('snapshot_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  stopId: integer('stop_id').references(() => stops.id, { onDelete: 'set null' }),
  category: text('category').notNull().default('food'),
  title: text('title').notNull(),
  estimatedAmount: real('estimated_amount').notNull().default(0),
  actualAmount: real('actual_amount').notNull(),
  paidBy: text('paid_by').notNull(),
  receiptNote: text('receipt_note').notNull().default(''),
  expenseDate: text('expense_date').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const liveShares = pgTable('live_shares', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  token: text('token').notNull().unique(),
  label: text('label').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  includeBudget: boolean('include_budget').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),
});

export const usersRelations = relations(users, ({ many }) => ({
  trips: many(trips),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  owner: one(users, {
    fields: [trips.ownerId],
    references: [users.id],
  }),
  collaborators: many(tripCollaborators),
  days: many(tripDays),
  stops: many(stops),
  legs: many(routeLegs),
  versions: many(tripVersions),
  expenses: many(expenses),
  liveShares: many(liveShares),
}));

export const tripDaysRelations = relations(tripDays, ({ one, many }) => ({
  trip: one(trips, {
    fields: [tripDays.tripId],
    references: [trips.id],
  }),
  stops: many(stops),
  legs: many(routeLegs),
}));
