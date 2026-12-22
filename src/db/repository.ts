import crypto from 'node:crypto';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  expenses,
  liveShares,
  routeLegs,
  stops,
  tripCollaborators,
  tripDays,
  trips,
  tripVersions,
  users,
} from './schema.ts';
import { SEED_TRIPS, type SeedTripInput } from './seed-data.ts';
import { computeDaySchedule, type VehicleConfig } from '../lib/maps-adapter.ts';
import type { TripDetailDTO, TripSummaryDTO, UserProfileDTO } from '../lib/types.ts';

function safeParseArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function mapUserRow(row: typeof users.$inferSelect, isDemo = false): UserProfileDTO {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatarUrl,
    role: row.role,
    vehicleName: row.vehicleName,
    vehicleType: (row.vehicleType === 'ev' || row.vehicleType === 'hybrid' ? row.vehicleType : 'gas'),
    mpgOrKwhPer100: row.mpgOrKwhPer100,
    tankOrBatteryCapacity: row.tankOrBatteryCapacity,
    rangeBufferPct: row.rangeBufferPct,
    defaultDietary: safeParseArray(row.defaultDietary),
    preferredUnits: row.preferredUnits === 'km' ? 'km' : 'mi',
    currency:
      row.currency === 'EUR' || row.currency === 'GBP' || row.currency === 'CAD' ? row.currency : 'USD',
    maxDriveBlockMin: row.maxDriveBlockMin,
    restCadenceMin: row.restCadenceMin,
    isDemo,
  };
}

export async function getOrCreateUser(uid: string, email: string, name: string, avatarUrl?: string) {
  try {
    const [existing] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing) {
      if (avatarUrl && existing.avatarUrl !== avatarUrl) {
        const [updated] = await db
          .update(users)
          .set({ avatarUrl, email })
          .where(eq(users.id, existing.id))
          .returning();
        return updated;
      }
      return existing;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        name: name || email.split('@')[0] || 'Traveler',
        avatarUrl: avatarUrl ?? null,
        defaultDietary: JSON.stringify(['Vegetarian Options']),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    // Seed showcase portfolio corridors for new users so they land on a rich workspace immediately
    await ensureUserSeedTrips(created.id, created.name);
    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Could not load user profile. Please try again.', { cause: error });
  }
}

export async function ensureUserSeedTrips(ownerId: number, authorName: string) {
  const existing = await db.select({ id: trips.id }).from(trips).where(eq(trips.ownerId, ownerId)).limit(1);
  if (existing.length > 0) return;

  for (const seed of SEED_TRIPS) {
    await insertTripFromSeed(ownerId, authorName, seed);
  }
}

export async function insertTripFromSeed(ownerId: number, authorName: string, seed: SeedTripInput) {
  const [trip] = await db
    .insert(trips)
    .values({
      ownerId,
      title: seed.title,
      subtitle: seed.subtitle,
      origin: seed.origin,
      destination: seed.destination,
      status: seed.status,
      startDate: seed.startDate,
      endDate: seed.endDate,
      totalBudget: seed.totalBudget,
      fuelPricePerUnit: seed.fuelPricePerUnit,
      vehicleName: seed.vehicleName,
      vehicleType: seed.vehicleType,
      mpgOrKwhPer100: seed.mpgOrKwhPer100,
      tankOrBatteryCapacity: seed.tankOrBatteryCapacity,
      maxDriveBlockMin: seed.maxDriveBlockMin,
      restCadenceMin: seed.restCadenceMin,
      driverNames: JSON.stringify(seed.driverNames),
      coverImageUrl: seed.coverImageUrl,
      actualDistanceMi: seed.actualDistanceMi ?? null,
      highlightsNote: seed.highlightsNote ?? '',
    })
    .returning();

  for (const collab of seed.collaborators) {
    await db.insert(tripCollaborators).values({
      tripId: trip.id,
      email: collab.email,
      name: collab.name,
      role: collab.role,
    });
  }

  for (const daySeed of seed.days) {
    const [day] = await db
      .insert(tripDays)
      .values({
        tripId: trip.id,
        dayNumber: daySeed.dayNumber,
        date: daySeed.date,
        title: daySeed.title,
        startTime: daySeed.startTime,
        sunsetTime: daySeed.sunsetTime,
        dietaryTags: JSON.stringify(daySeed.dietaryTags),
        moodTags: JSON.stringify(daySeed.moodTags),
        notes: daySeed.notes,
      })
      .returning();

    for (let idx = 0; idx < daySeed.stops.length; idx++) {
      const s = daySeed.stops[idx];
      await db.insert(stops).values({
        tripDayId: day.id,
        tripId: trip.id,
        orderIndex: idx,
        name: s.name,
        category: s.category,
        address: s.address,
        lat: s.lat,
        lng: s.lng,
        elevationFt: s.elevationFt,
        durationMin: s.durationMin,
        openHours: s.openHours,
        placesVerified: s.placesVerified ?? true,
        isLocked: s.isLocked ?? false,
        isScenic: s.isScenic ?? false,
        estimatedCost: s.estimatedCost,
        dietaryMatch: JSON.stringify(s.dietaryMatch ?? []),
        moodTag: s.moodTag ?? '',
        notes: s.notes ?? '',
        detourMin: s.detourMin ?? 0,
        detourMi: s.detourMi ?? 0,
        detourFuelCost: s.detourFuelCost ?? 0,
        rating: s.rating ?? null,
        sourceProvider: 'adapter_sample',
      });
    }
  }

  for (const exp of seed.expenses) {
    await db.insert(expenses).values({
      tripId: trip.id,
      category: exp.category,
      title: exp.title,
      estimatedAmount: exp.estimatedAmount,
      actualAmount: exp.actualAmount,
      paidBy: exp.paidBy,
      receiptNote: exp.receiptNote,
      expenseDate: exp.expenseDate,
    });
  }

  await recalculateTripSchedules(trip.id);

  await saveTripVersion(trip.id, authorName, seed.versionNote.summary, seed.versionNote.diffDetail);

  // Create one active share token for the primary active trip
  if (seed.status === 'active') {
    await db.insert(liveShares).values({
      tripId: trip.id,
      token: crypto.randomBytes(12).toString('hex'),
      label: 'Co-Traveler Live Brief',
      isActive: true,
      includeBudget: false,
    });
  }

  return trip;
}

export async function recalculateTripSchedules(tripId: number) {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) return;

  const daysRows = await db
    .select()
    .from(tripDays)
    .where(eq(tripDays.tripId, tripId))
    .orderBy(asc(tripDays.dayNumber));

  const vehicle: VehicleConfig = {
    vehicleType: trip.vehicleType === 'ev' || trip.vehicleType === 'hybrid' ? trip.vehicleType : 'gas',
    mpgOrKwhPer100: trip.mpgOrKwhPer100,
    tankOrBatteryCapacity: trip.tankOrBatteryCapacity,
    fuelPricePerUnit: trip.fuelPricePerUnit,
  };

  let grandDistance = 0;
  let grandDriveMin = 0;

  await db.delete(routeLegs).where(eq(routeLegs.tripId, tripId));

  for (const day of daysRows) {
    const dayStops = await db
      .select()
      .from(stops)
      .where(eq(stops.tripDayId, day.id))
      .orderBy(asc(stops.orderIndex));

    if (dayStops.length === 0) continue;

    const { schedules, legs, totalDistanceMi, totalDriveMin } = computeDaySchedule(
      dayStops,
      day.startTime,
      day.sunsetTime,
      vehicle,
      trip.maxDriveBlockMin,
    );

    grandDistance += totalDistanceMi;
    grandDriveMin += totalDriveMin;

    let handoffLabel: string | null = null;
    for (const sched of schedules) {
      if (sched.driverHandoff && !handoffLabel) {
        const stopName = dayStops.find((s) => s.id === sched.stopId)?.name;
        handoffLabel = stopName ? `${stopName} (${sched.arrivalEta})` : sched.arrivalEta;
      }
      await db
        .update(stops)
        .set({
          arrivalEta: sched.arrivalEta,
          departureTime: sched.departureTime,
          hoursMatchArrival: sched.hoursMatchArrival,
          sunsetFlag: sched.sunsetFlag,
          verificationStatus: sched.verificationStatus,
          rangeWarning: sched.rangeWarning,
          driverHandoff: sched.driverHandoff,
        })
        .where(eq(stops.id, sched.stopId));
    }

    await db
      .update(tripDays)
      .set({ driverHandoffAt: handoffLabel })
      .where(eq(tripDays.id, day.id));

    for (const leg of legs) {
      await db.insert(routeLegs).values({
        tripId,
        tripDayId: day.id,
        fromStopId: leg.fromStopId,
        toStopId: leg.toStopId,
        orderIndex: leg.orderIndex,
        distanceMi: leg.distanceMi,
        durationMin: leg.durationMin,
        elevationGainFt: leg.elevationGainFt,
        elevationLossFt: leg.elevationLossFt,
        fuelUsedUnits: leg.fuelUsedUnits,
        estimatedFuelCost: leg.estimatedFuelCost,
        requiresStopBefore: leg.requiresStopBefore,
        warningNote: leg.warningNote,
      });
    }
  }

  await db
    .update(trips)
    .set({
      totalDistanceMi: Math.round(grandDistance * 10) / 10,
      totalDriveMin: grandDriveMin,
      updatedAt: new Date(),
    })
    .where(eq(trips.id, tripId));
}

export async function saveTripVersion(
  tripId: number,
  authorName: string,
  summary: string,
  diffDetail: string,
) {
  const existingVersions = await db
    .select({ versionNumber: tripVersions.versionNumber })
    .from(tripVersions)
    .where(eq(tripVersions.tripId, tripId))
    .orderBy(desc(tripVersions.versionNumber))
    .limit(1);

  const nextNum = existingVersions.length > 0 ? existingVersions[0].versionNumber + 1 : 1;
  const daysRows = await db
    .select()
    .from(tripDays)
    .where(eq(tripDays.tripId, tripId))
    .orderBy(asc(tripDays.dayNumber));
  const stopRows = await db
    .select()
    .from(stops)
    .where(eq(stops.tripId, tripId))
    .orderBy(asc(stops.tripDayId), asc(stops.orderIndex));

  const snapshot = {
    days: daysRows.map((d) => ({
      id: d.id,
      dayNumber: d.dayNumber,
      title: d.title,
      startTime: d.startTime,
      sunsetTime: d.sunsetTime,
      dietaryTags: d.dietaryTags,
      moodTags: d.moodTags,
      notes: d.notes,
      stops: stopRows
        .filter((s) => s.tripDayId === d.id)
        .map((s) => ({
          orderIndex: s.orderIndex,
          name: s.name,
          category: s.category,
          address: s.address,
          lat: s.lat,
          lng: s.lng,
          elevationFt: s.elevationFt,
          placeId: s.placeId,
          durationMin: s.durationMin,
          openHours: s.openHours,
          placesVerified: s.placesVerified,
          isLocked: s.isLocked,
          isScenic: s.isScenic,
          isClosed: s.isClosed,
          estimatedCost: s.estimatedCost,
          dietaryMatch: s.dietaryMatch,
          moodTag: s.moodTag,
          notes: s.notes,
          detourMin: s.detourMin,
          detourMi: s.detourMi,
          detourFuelCost: s.detourFuelCost,
          rating: s.rating,
          sourceProvider: s.sourceProvider,
        })),
    })),
  };

  await db.insert(tripVersions).values({
    tripId,
    versionNumber: nextNum,
    authorName,
    summary,
    diffDetail,
    snapshotJson: JSON.stringify(snapshot),
  });
}

export async function getUserTripsSummary(userId: number): Promise<TripSummaryDTO[]> {
  try {
    const ownedTrips = await db
      .select()
      .from(trips)
      .where(eq(trips.ownerId, userId))
      .orderBy(desc(trips.updatedAt));

    const results: TripSummaryDTO[] = [];
    for (const t of ownedTrips) {
      const stopRows = await db
        .select({ verificationStatus: stops.verificationStatus, isClosed: stops.isClosed })
        .from(stops)
        .where(eq(stops.tripId, t.id));
      const dayRows = await db.select({ id: tripDays.id }).from(tripDays).where(eq(tripDays.tripId, t.id));
      const expRows = await db.select({ actualAmount: expenses.actualAmount }).from(expenses).where(eq(expenses.tripId, t.id));

      const activeStops = stopRows.filter((s) => !s.isClosed);
      results.push({
        id: t.id,
        ownerId: t.ownerId,
        title: t.title,
        subtitle: t.subtitle,
        origin: t.origin,
        destination: t.destination,
        status: t.status === 'active' || t.status === 'completed' ? t.status : 'draft',
        startDate: t.startDate,
        endDate: t.endDate,
        totalBudget: t.totalBudget,
        fuelPricePerUnit: t.fuelPricePerUnit,
        vehicleName: t.vehicleName,
        vehicleType: t.vehicleType === 'ev' || t.vehicleType === 'hybrid' ? t.vehicleType : 'gas',
        mpgOrKwhPer100: t.mpgOrKwhPer100,
        tankOrBatteryCapacity: t.tankOrBatteryCapacity,
        maxDriveBlockMin: t.maxDriveBlockMin,
        restCadenceMin: t.restCadenceMin,
        driverNames: safeParseArray(t.driverNames),
        coverImageUrl: t.coverImageUrl,
        totalDistanceMi: t.totalDistanceMi,
        totalDriveMin: t.totalDriveMin,
        actualDistanceMi: t.actualDistanceMi,
        highlightsNote: t.highlightsNote,
        stopCount: activeStops.length,
        verifiedCount: activeStops.filter((s) => s.verificationStatus === 'verified').length,
        dayCount: dayRows.length,
        spentTotal: Math.round(expRows.reduce((acc, e) => acc + e.actualAmount, 0) * 100) / 100,
        updatedAt: t.updatedAt.toISOString(),
      });
    }
    return results;
  } catch (error) {
    console.error('Failed loading user trips:', error);
    throw new Error('Could not load saved trips.', { cause: error });
  }
}

export async function getTripDetailById(
  tripId: number,
  requesterUserId: number,
  requesterEmail: string,
): Promise<{ trip: TripDetailDTO } | { error: string; status: number }> {
  const [t] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!t) return { error: 'Trip not found.', status: 404 };

  const collabRows = await db.select().from(tripCollaborators).where(eq(tripCollaborators.tripId, tripId));
  let myRole: 'owner' | 'editor' | 'viewer' | null = null;
  if (t.ownerId === requesterUserId) {
    myRole = 'owner';
  } else {
    const matched = collabRows.find((c) => c.email.toLowerCase() === requesterEmail.toLowerCase());
    if (matched) myRole = matched.role === 'editor' ? 'editor' : 'viewer';
  }

  if (!myRole) {
    return { error: 'You do not have access to this trip.', status: 403 };
  }

  const trip = await hydrateTripDetail(t, collabRows, myRole);
  return { trip };
}

export async function hydrateTripDetail(
  t: typeof trips.$inferSelect,
  collabRows: Array<typeof tripCollaborators.$inferSelect>,
  myRole: 'owner' | 'editor' | 'viewer',
): Promise<TripDetailDTO> {
  const dayRows = await db
    .select()
    .from(tripDays)
    .where(eq(tripDays.tripId, t.id))
    .orderBy(asc(tripDays.dayNumber));
  const stopRows = await db
    .select()
    .from(stops)
    .where(eq(stops.tripId, t.id))
    .orderBy(asc(stops.orderIndex));
  const legRows = await db
    .select()
    .from(routeLegs)
    .where(eq(routeLegs.tripId, t.id))
    .orderBy(asc(routeLegs.orderIndex));
  const versionRows = await db
    .select({
      id: tripVersions.id,
      tripId: tripVersions.tripId,
      versionNumber: tripVersions.versionNumber,
      authorName: tripVersions.authorName,
      summary: tripVersions.summary,
      diffDetail: tripVersions.diffDetail,
      createdAt: tripVersions.createdAt,
    })
    .from(tripVersions)
    .where(eq(tripVersions.tripId, t.id))
    .orderBy(desc(tripVersions.versionNumber));
  const expenseRows = await db
    .select()
    .from(expenses)
    .where(eq(expenses.tripId, t.id))
    .orderBy(desc(expenses.createdAt));
  const shareRows = await db
    .select()
    .from(liveShares)
    .where(eq(liveShares.tripId, t.id))
    .orderBy(desc(liveShares.createdAt));

  const activeStops = stopRows.filter((s) => !s.isClosed);

  return {
    id: t.id,
    ownerId: t.ownerId,
    title: t.title,
    subtitle: t.subtitle,
    origin: t.origin,
    destination: t.destination,
    status: t.status === 'active' || t.status === 'completed' ? t.status : 'draft',
    startDate: t.startDate,
    endDate: t.endDate,
    totalBudget: t.totalBudget,
    fuelPricePerUnit: t.fuelPricePerUnit,
    vehicleName: t.vehicleName,
    vehicleType: t.vehicleType === 'ev' || t.vehicleType === 'hybrid' ? t.vehicleType : 'gas',
    mpgOrKwhPer100: t.mpgOrKwhPer100,
    tankOrBatteryCapacity: t.tankOrBatteryCapacity,
    maxDriveBlockMin: t.maxDriveBlockMin,
    restCadenceMin: t.restCadenceMin,
    driverNames: safeParseArray(t.driverNames),
    coverImageUrl: t.coverImageUrl,
    totalDistanceMi: t.totalDistanceMi,
    totalDriveMin: t.totalDriveMin,
    actualDistanceMi: t.actualDistanceMi,
    highlightsNote: t.highlightsNote,
    stopCount: activeStops.length,
    verifiedCount: activeStops.filter((s) => s.verificationStatus === 'verified').length,
    dayCount: dayRows.length,
    spentTotal: Math.round(expenseRows.reduce((acc, e) => acc + e.actualAmount, 0) * 100) / 100,
    updatedAt: t.updatedAt.toISOString(),
    myRole,
    days: dayRows.map((d) => ({
      id: d.id,
      tripId: d.tripId,
      dayNumber: d.dayNumber,
      date: d.date,
      title: d.title,
      startTime: d.startTime,
      sunsetTime: d.sunsetTime,
      dietaryTags: safeParseArray(d.dietaryTags),
      moodTags: safeParseArray(d.moodTags),
      notes: d.notes,
      driverHandoffAt: d.driverHandoffAt,
      stops: stopRows
        .filter((s) => s.tripDayId === d.id)
        .map((s) => ({
          id: s.id,
          tripDayId: s.tripDayId,
          tripId: s.tripId,
          orderIndex: s.orderIndex,
          name: s.name,
          category: s.category as TripDetailDTO['days'][0]['stops'][0]['category'],
          address: s.address,
          lat: s.lat,
          lng: s.lng,
          elevationFt: s.elevationFt,
          placeId: s.placeId,
          arrivalEta: s.arrivalEta,
          departureTime: s.departureTime,
          durationMin: s.durationMin,
          openHours: s.openHours,
          verificationStatus:
            s.verificationStatus === 'hours_warning' || s.verificationStatus === 'unverified'
              ? s.verificationStatus
              : 'verified',
          placesVerified: s.placesVerified,
          hoursMatchArrival: s.hoursMatchArrival,
          routeChecked: s.routeChecked,
          isLocked: s.isLocked,
          isScenic: s.isScenic,
          isClosed: s.isClosed,
          estimatedCost: s.estimatedCost,
          dietaryMatch: safeParseArray(s.dietaryMatch),
          moodTag: s.moodTag,
          notes: s.notes,
          detourMin: s.detourMin,
          detourMi: s.detourMi,
          detourFuelCost: s.detourFuelCost,
          driverHandoff: s.driverHandoff,
          rangeWarning: s.rangeWarning,
          sunsetFlag: s.sunsetFlag,
          rating: s.rating,
          sourceProvider: s.sourceProvider,
        })),
      legs: legRows
        .filter((l) => l.tripDayId === d.id)
        .map((l) => ({
          id: l.id,
          tripId: l.tripId,
          tripDayId: l.tripDayId,
          fromStopId: l.fromStopId,
          toStopId: l.toStopId,
          orderIndex: l.orderIndex,
          distanceMi: l.distanceMi,
          durationMin: l.durationMin,
          elevationGainFt: l.elevationGainFt,
          elevationLossFt: l.elevationLossFt,
          fuelUsedUnits: l.fuelUsedUnits,
          estimatedFuelCost: l.estimatedFuelCost,
          requiresStopBefore: l.requiresStopBefore,
          warningNote: l.warningNote,
          encodedPolyline: l.encodedPolyline,
        })),
    })),
    collaborators: collabRows.map((c) => ({
      id: c.id,
      tripId: c.tripId,
      email: c.email,
      name: c.name,
      role: c.role === 'editor' ? 'editor' : c.role === 'owner' ? 'owner' : 'viewer',
      invitedAt: c.invitedAt.toISOString(),
    })),
    versions: versionRows.map((v) => ({
      id: v.id,
      tripId: v.tripId,
      versionNumber: v.versionNumber,
      authorName: v.authorName,
      summary: v.summary,
      diffDetail: v.diffDetail,
      createdAt: v.createdAt.toISOString(),
    })),
    expenses: expenseRows.map((e) => ({
      id: e.id,
      tripId: e.tripId,
      stopId: e.stopId,
      category:
        e.category === 'fuel' ||
        e.category === 'food' ||
        e.category === 'lodging' ||
        e.category === 'tolls' ||
        e.category === 'activities'
          ? e.category
          : 'food',
      title: e.title,
      estimatedAmount: e.estimatedAmount,
      actualAmount: e.actualAmount,
      paidBy: e.paidBy,
      receiptNote: e.receiptNote,
      expenseDate: e.expenseDate,
      createdAt: e.createdAt.toISOString(),
    })),
    liveShares: shareRows.map((s) => ({
      id: s.id,
      tripId: s.tripId,
      token: s.token,
      label: s.label,
      isActive: s.isActive,
      includeBudget: s.includeBudget,
      createdAt: s.createdAt.toISOString(),
    })),
  };
}
