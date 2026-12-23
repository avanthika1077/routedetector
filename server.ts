import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  expenses,
  liveShares,
  stops,
  tripCollaborators,
  tripDays,
  trips,
  tripVersions,
  users,
} from './src/db/schema.ts';
import {
  ensureUserSeedTrips,
  getOrCreateUser,
  getTripDetailById,
  getUserTripsSummary,
  hydrateTripDetail,
  mapUserRow,
  recalculateTripSchedules,
  saveTripVersion,
} from './src/db/repository.ts';
import {
  BIG_SUR_IMAGE_URL,
  BLUE_RIDGE_IMAGE_URL,
  CASCADE_IMAGE_URL,
  ZION_IMAGE_URL,
} from './src/db/seed-data.ts';
import {
  createDemoToken,
  createEmailSessionToken,
  DEMO_USER_EMAIL,
  DEMO_USER_NAME,
  DEMO_USER_UID,
  hashPassword,
  verifyPassword,
} from './src/lib/demo-auth.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  buildBenchmarkReport,
  calculateDetourCost,
  formatMinutesToTime,
  parseTimeToMinutes,
  searchDetourCandidatesWithAdapter,
  type VehicleConfig,
} from './src/lib/maps-adapter.ts';
import { getGeminiClient } from './src/lib/gemini.ts';

const app = express();
app.use(express.json({ limit: '2mb' }));

const PORT = Number(process.env['PORT'] || 3000);

function sanitizeId(raw: string | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function pickCoverImage(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('utah') || lower.includes('zion') || lower.includes('desert') || lower.includes('canyon') || lower.includes('arizona')) {
    return ZION_IMAGE_URL;
  }
  if (lower.includes('ridge') || lower.includes('smoky') || lower.includes('appalachian') || lower.includes('vermont') || lower.includes('autumn') || lower.includes('asheville')) {
    return BLUE_RIDGE_IMAGE_URL;
  }
  if (lower.includes('cascade') || lower.includes('seattle') || lower.includes('oregon') || lower.includes('mountain') || lower.includes('lake') || lower.includes('alpine')) {
    return CASCADE_IMAGE_URL;
  }
  return BIG_SUR_IMAGE_URL;
}

async function resolveSessionUser(req: AuthRequest) {
  const u = req.authUser!;
  return getOrCreateUser(u.uid, u.email, u.name, u.avatarUrl);
}

async function verifyTripWriteAccess(
  tripId: number,
  userId: number,
  userEmail: string,
): Promise<
  | { ok: true; trip: typeof trips.$inferSelect; role: 'owner' | 'editor' }
  | { ok: false; error: string; status: 403 | 404 }
> {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) return { ok: false, error: 'Trip not found.', status: 404 };
  if (trip.ownerId === userId) return { ok: true, trip, role: 'owner' };
  const [collab] = await db
    .select()
    .from(tripCollaborators)
    .where(and(eq(tripCollaborators.tripId, tripId), eq(tripCollaborators.email, userEmail)))
    .limit(1);
  if (collab && collab.role === 'editor') return { ok: true, trip, role: 'editor' };
  return { ok: false, error: 'You do not have permission to edit this trip.', status: 403 };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'corridorai' });
});

// One-click Demo Traveler session (server-signed token, persisted PostgreSQL user)
app.post('/api/auth/demo', async (_req: Request, res: Response) => {
  try {
    const dbUser = await getOrCreateUser(DEMO_USER_UID, DEMO_USER_EMAIL, DEMO_USER_NAME);
    await ensureUserSeedTrips(dbUser.id, dbUser.name);
    const token = createDemoToken();
    res.json({ token, user: mapUserRow(dbUser, true) });
  } catch (error) {
    console.error('Demo login failed:', error);
    res.status(500).json({ error: 'Unable to start demo session.' });
  }
});

const registerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(128),
});

app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter your name, a valid email, and a password (6+ characters).' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing) {
      if (existing.passwordHash) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      } else {
        res.status(409).json({ error: 'This email is already linked to Google Sign-In. Please continue with Google.' });
      }
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const uid = `email:${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        name: parsed.data.name,
        passwordHash,
        defaultDietary: JSON.stringify(['Vegetarian Options']),
      })
      .returning();

    await ensureUserSeedTrips(created.id, created.name);
    const token = createEmailSessionToken(created.uid, created.email, created.name);
    res.status(201).json({
      token,
      user: mapUserRow(created, false),
      providers: {
        googleMapsClientConfigured: Boolean(process.env['VITE_GOOGLE_MAPS_API_KEY']),
        googleMapsServerConfigured: Boolean(process.env['GOOGLE_MAPS_SERVER_API_KEY'] || process.env['VITE_GOOGLE_MAPS_API_KEY']),
        geminiConfigured: Boolean(process.env['GEMINI_API_KEY'] && process.env['GEMINI_API_KEY'] !== 'MY_GEMINI_API_KEY'),
        databaseConfigured: Boolean(process.env['SQL_HOST']),
      },
    });
  } catch (error) {
    console.error('Register failed:', error);
    res.status(500).json({ error: 'Unable to create account right now. Please try again.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email and password.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const [account] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!account) {
      res.status(401).json({ error: 'No account found for that email. Switch to Create Account to sign up.' });
      return;
    }
    if (!account.passwordHash) {
      res.status(401).json({ error: 'This account uses Google Sign-In. Click Continue with Google below.' });
      return;
    }
    const valid = await verifyPassword(parsed.data.password, account.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Incorrect password. Please try again.' });
      return;
    }
    const token = createEmailSessionToken(account.uid, account.email, account.name);
    res.json({
      token,
      user: mapUserRow(account, false),
      providers: {
        googleMapsClientConfigured: Boolean(process.env['VITE_GOOGLE_MAPS_API_KEY']),
        googleMapsServerConfigured: Boolean(process.env['GOOGLE_MAPS_SERVER_API_KEY'] || process.env['VITE_GOOGLE_MAPS_API_KEY']),
        geminiConfigured: Boolean(process.env['GEMINI_API_KEY'] && process.env['GEMINI_API_KEY'] !== 'MY_GEMINI_API_KEY'),
        databaseConfigured: Boolean(process.env['SQL_HOST']),
      },
    });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

// Authenticated user profile
app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveSessionUser(req);
    res.json({
      user: mapUserRow(dbUser, req.authUser?.isDemo ?? false),
      providers: {
        googleMapsClientConfigured: Boolean(process.env['VITE_GOOGLE_MAPS_API_KEY']),
        googleMapsServerConfigured: Boolean(process.env['GOOGLE_MAPS_SERVER_API_KEY'] || process.env['VITE_GOOGLE_MAPS_API_KEY']),
        geminiConfigured: Boolean(process.env['GEMINI_API_KEY'] && process.env['GEMINI_API_KEY'] !== 'MY_GEMINI_API_KEY'),
        databaseConfigured: Boolean(process.env['SQL_HOST']),
      },
    });
  } catch (error) {
    console.error('GET /api/me failed:', error);
    res.status(500).json({ error: 'Could not load profile.' });
  }
});

const updateSettingsSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  vehicleName: z.string().trim().min(1).max(80).optional(),
  vehicleType: z.enum(['gas', 'ev', 'hybrid']).optional(),
  mpgOrKwhPer100: z.number().min(5).max(150).optional(),
  tankOrBatteryCapacity: z.number().min(5).max(250).optional(),
  rangeBufferPct: z.number().int().min(5).max(40).optional(),
  defaultDietary: z.array(z.string().trim().max(40)).max(12).optional(),
  preferredUnits: z.enum(['mi', 'km']).optional(),
  currency: z.enum(['USD', 'EUR', 'GBP', 'CAD']).optional(),
  maxDriveBlockMin: z.number().int().min(45).max(360).optional(),
  restCadenceMin: z.number().int().min(5).max(90).optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings input.', details: parsed.error.flatten() });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const v = parsed.data;
    const [updated] = await db
      .update(users)
      .set({
        ...(v.name !== undefined ? { name: v.name } : {}),
        ...(v.vehicleName !== undefined ? { vehicleName: v.vehicleName } : {}),
        ...(v.vehicleType !== undefined ? { vehicleType: v.vehicleType } : {}),
        ...(v.mpgOrKwhPer100 !== undefined ? { mpgOrKwhPer100: v.mpgOrKwhPer100 } : {}),
        ...(v.tankOrBatteryCapacity !== undefined ? { tankOrBatteryCapacity: v.tankOrBatteryCapacity } : {}),
        ...(v.rangeBufferPct !== undefined ? { rangeBufferPct: v.rangeBufferPct } : {}),
        ...(v.defaultDietary !== undefined ? { defaultDietary: JSON.stringify(v.defaultDietary) } : {}),
        ...(v.preferredUnits !== undefined ? { preferredUnits: v.preferredUnits } : {}),
        ...(v.currency !== undefined ? { currency: v.currency } : {}),
        ...(v.maxDriveBlockMin !== undefined ? { maxDriveBlockMin: v.maxDriveBlockMin } : {}),
        ...(v.restCadenceMin !== undefined ? { restCadenceMin: v.restCadenceMin } : {}),
      })
      .where(eq(users.id, dbUser.id))
      .returning();

    res.json({ user: mapUserRow(updated, req.authUser?.isDemo ?? false) });
  } catch (error) {
    console.error('PATCH /api/me failed:', error);
    res.status(500).json({ error: 'Could not save preferences.' });
  }
});

// List trips
app.get('/api/trips', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await resolveSessionUser(req);
    const list = await getUserTripsSummary(dbUser.id);
    res.json({ trips: list });
  } catch (error) {
    console.error('GET /api/trips failed:', error);
    res.status(500).json({ error: 'Could not load trips.' });
  }
});

// Create new trip (optional natural-language prompt via Gemini Interactions API)
const createTripSchema = z.object({
  title: z.string().trim().min(2).max(120),
  origin: z.string().trim().min(2).max(120),
  destination: z.string().trim().min(2).max(120),
  prompt: z.string().trim().max(600).optional(),
  startDate: z.string().trim().max(20).optional(),
  endDate: z.string().trim().max(20).optional(),
  totalBudget: z.number().min(50).max(50000).optional(),
  vehicleType: z.enum(['gas', 'ev', 'hybrid']).optional(),
  vehicleName: z.string().trim().max(80).optional(),
  mpgOrKwhPer100: z.number().min(5).max(150).optional(),
  tankOrBatteryCapacity: z.number().min(5).max(250).optional(),
  maxDriveBlockMin: z.number().int().min(45).max(360).optional(),
  dayCount: z.number().int().min(1).max(7).optional(),
});

app.post('/api/trips', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createTripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid trip details.' });
      return;
    }

    const dbUser = await resolveSessionUser(req);
    const data = parsed.data;
    const coverImageUrl = pickCoverImage(`${data.title} ${data.origin} ${data.destination} ${data.prompt ?? ''}`);

    const [createdTrip] = await db
      .insert(trips)
      .values({
        ownerId: dbUser.id,
        title: data.title,
        subtitle: data.prompt
          ? data.prompt.slice(0, 140)
          : `Grounded corridor from ${data.origin} to ${data.destination}.`,
        origin: data.origin,
        destination: data.destination,
        status: 'draft',
        startDate: data.startDate ?? '2026-10-20',
        endDate: data.endDate ?? '2026-10-21',
        totalBudget: data.totalBudget ?? 1000,
        fuelPricePerUnit: data.vehicleType === 'ev' ? 0.38 : 4.25,
        vehicleName: data.vehicleName ?? dbUser.vehicleName,
        vehicleType: data.vehicleType ?? dbUser.vehicleType,
        mpgOrKwhPer100: data.mpgOrKwhPer100 ?? dbUser.mpgOrKwhPer100,
        tankOrBatteryCapacity: data.tankOrBatteryCapacity ?? dbUser.tankOrBatteryCapacity,
        maxDriveBlockMin: data.maxDriveBlockMin ?? dbUser.maxDriveBlockMin,
        restCadenceMin: dbUser.restCadenceMin,
        driverNames: JSON.stringify([dbUser.name]),
        coverImageUrl,
      })
      .returning();

    const numDays = Math.min(3, Math.max(1, data.dayCount ?? 2));
    let generatedDays: Array<{
      title: string;
      moodTags: string[];
      dietaryTags: string[];
      stops: Array<{
        name: string;
        category: 'scenic' | 'food' | 'fuel' | 'ev_charge' | 'lodging' | 'activity' | 'rest';
        address: string;
        lat: number;
        lng: number;
        elevationFt: number;
        durationMin: number;
        openHours: string;
        isScenic: boolean;
        isLocked: boolean;
        estimatedCost: number;
      }>;
    }> | null = null;

    const ai = getGeminiClient();
    if (ai && data.prompt) {
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are CorridorAI, a road trip corridor planner. Return valid JSON matching the schema with realistic coordinates along the requested route, plausible stop names, elevation estimates in feet, operating hours, and costs. Mark places carefully for review.',
          input: `Plan a ${numDays}-day road trip from ${data.origin} to ${data.destination}. Preferences: ${data.prompt}. Vehicle: ${createdTrip.vehicleType}. Include 3-4 stops per day (scenic, food, fuel/ev_charge, lodging on final stop of non-final days).`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                days: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      moodTags: { type: 'array', items: { type: 'string' } },
                      dietaryTags: { type: 'array', items: { type: 'string' } },
                      stops: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            name: { type: 'string' },
                            category: { type: 'string' },
                            address: { type: 'string' },
                            lat: { type: 'number' },
                            lng: { type: 'number' },
                            elevationFt: { type: 'integer' },
                            durationMin: { type: 'integer' },
                            openHours: { type: 'string' },
                            isScenic: { type: 'boolean' },
                            isLocked: { type: 'boolean' },
                            estimatedCost: { type: 'number' },
                          },
                          required: ['name', 'category', 'lat', 'lng'],
                        },
                      },
                    },
                    required: ['title', 'stops'],
                  },
                },
              },
              required: ['days'],
            },
          },
        });
        if (interaction.output_text) {
          const obj = JSON.parse(interaction.output_text) as {
            days?: Array<{
              title: string;
              moodTags: string[];
              dietaryTags: string[];
              stops: Array<{
                name: string;
                category: 'scenic' | 'food' | 'fuel' | 'ev_charge' | 'lodging' | 'activity' | 'rest';
                address: string;
                lat: number;
                lng: number;
                elevationFt: number;
                durationMin: number;
                openHours: string;
                isScenic: boolean;
                isLocked: boolean;
                estimatedCost: number;
              }>;
            }>;
          };
          if (Array.isArray(obj.days) && obj.days.length > 0) {
            generatedDays = obj.days;
          }
        }
      } catch (aiErr) {
        console.error('Gemini trip generation fallback:', aiErr);
      }
    }

    if (!generatedDays) {
      generatedDays = [
        {
          title: `${data.origin} Departure Corridor`,
          moodTags: ['Scenic Drive', 'Measured Pace'],
          dietaryTags: ['Local Cafe'],
          stops: [
            { name: `${data.origin} Start Point`, category: 'rest', address: data.origin, lat: 37.7749, lng: -122.4194, elevationFt: 120, durationMin: 15, openHours: '00:00 - 23:59', isScenic: false, isLocked: false, estimatedCost: 0 },
            { name: 'Mid-Corridor Scenic Overlook', category: 'scenic', address: 'Highway Turnout', lat: 37.185, lng: -122.05, elevationFt: 920, durationMin: 40, openHours: '06:00 - 20:00', isScenic: true, isLocked: false, estimatedCost: 0 },
            { name: 'Crossroads Kitchen & Roasters', category: 'food', address: 'Main St Corridor', lat: 36.85, lng: -121.65, elevationFt: 380, durationMin: 55, openHours: '08:00 - 20:00', isScenic: false, isLocked: false, estimatedCost: 42 },
            { name: createdTrip.vehicleType === 'ev' ? 'Corridor Fast Charge Station' : 'Ridgeway Fuel & Rest', category: createdTrip.vehicleType === 'ev' ? 'ev_charge' : 'fuel', address: 'Service Junction', lat: 36.62, lng: -121.42, elevationFt: 540, durationMin: 25, openHours: '00:00 - 23:59', isScenic: false, isLocked: false, estimatedCost: createdTrip.vehicleType === 'ev' ? 24 : 58 },
          ],
        },
        ...(numDays > 1
          ? [
              {
                title: `Approach to ${data.destination}`,
                moodTags: ['Golden Hour', 'Relaxed'],
                dietaryTags: ['Regional Dining'],
                stops: [
                  { name: 'Valley Overlook Turnout', category: 'scenic' as const, address: 'Scenic Loop Rd', lat: 36.35, lng: -121.15, elevationFt: 1180, durationMin: 35, openHours: '06:30 - 19:30', isScenic: true, isLocked: false, estimatedCost: 0 },
                  { name: `${data.destination} Arrival Stop`, category: 'activity' as const, address: data.destination, lat: 36.05, lng: -120.92, elevationFt: 260, durationMin: 60, openHours: '09:00 - 21:00', isScenic: false, isLocked: false, estimatedCost: 30 },
                ],
              },
            ]
          : []),
      ];
    }

    const allowedCategories = new Set(['scenic', 'food', 'fuel', 'ev_charge', 'lodging', 'activity', 'rest']);
    for (let i = 0; i < generatedDays.length; i++) {
      const d = generatedDays[i];
      const [dayRow] = await db
        .insert(tripDays)
        .values({
          tripId: createdTrip.id,
          dayNumber: i + 1,
          date: data.startDate ?? '2026-10-20',
          title: d.title,
          startTime: '08:30',
          sunsetTime: '18:45',
          dietaryTags: JSON.stringify(d.dietaryTags ?? []),
          moodTags: JSON.stringify(d.moodTags ?? []),
        })
        .returning();

      for (let sIdx = 0; sIdx < d.stops.length; sIdx++) {
        const s = d.stops[sIdx];
        const cat = allowedCategories.has(s.category) ? s.category : 'scenic';
        await db.insert(stops).values({
          tripDayId: dayRow.id,
          tripId: createdTrip.id,
          orderIndex: sIdx,
          name: s.name,
          category: cat,
          address: s.address || `${data.origin} – ${data.destination}`,
          lat: Number.isFinite(s.lat) ? s.lat : 37.5 - i * 0.4 - sIdx * 0.12,
          lng: Number.isFinite(s.lng) ? s.lng : -122.0 + sIdx * 0.14,
          elevationFt: Number.isFinite(s.elevationFt) ? s.elevationFt : 420,
          durationMin: Number.isFinite(s.durationMin) ? Math.max(10, Math.min(240, s.durationMin)) : 40,
          openHours: s.openHours || '08:00 - 20:00',
          placesVerified: !Boolean(data.prompt), // Prompt-suggested stops start flagged if unverified until checked
          isScenic: Boolean(s.isScenic || cat === 'scenic'),
          isLocked: Boolean(s.isLocked || cat === 'lodging'),
          estimatedCost: Number.isFinite(s.estimatedCost) ? Math.max(0, s.estimatedCost) : 0,
          sourceProvider: data.prompt && ai ? 'gemini_draft_unverified' : 'adapter_sample',
        });
      }
    }

    await recalculateTripSchedules(createdTrip.id);
    await saveTripVersion(
      createdTrip.id,
      dbUser.name,
      data.prompt ? 'Drafted corridor from natural-language prompt' : 'Created initial road trip draft',
      `${generatedDays.length} days initialized from ${data.origin} to ${data.destination}.`,
    );

    const detail = await getTripDetailById(createdTrip.id, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.status(201).json({ trip: detail.trip });
  } catch (error) {
    console.error('POST /api/trips failed:', error);
    res.status(500).json({ error: 'Could not create trip.' });
  }
});

// Get trip detail
app.get('/api/trips/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const result = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ trip: result.trip });
  } catch (error) {
    console.error('GET /api/trips/:id failed:', error);
    res.status(500).json({ error: 'Could not load trip details.' });
  }
});

// Update trip metadata / pacing / vehicle / summary notes
const patchTripSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['draft', 'active', 'completed']).optional(),
  totalBudget: z.number().min(0).max(100000).optional(),
  fuelPricePerUnit: z.number().min(0.1).max(20).optional(),
  vehicleName: z.string().trim().min(1).max(80).optional(),
  vehicleType: z.enum(['gas', 'ev', 'hybrid']).optional(),
  mpgOrKwhPer100: z.number().min(5).max(150).optional(),
  tankOrBatteryCapacity: z.number().min(5).max(250).optional(),
  maxDriveBlockMin: z.number().int().min(45).max(360).optional(),
  restCadenceMin: z.number().int().min(5).max(90).optional(),
  actualDistanceMi: z.number().min(0).max(20000).nullable().optional(),
  highlightsNote: z.string().max(2000).optional(),
  driverNames: z.array(z.string().trim().min(1).max(60)).max(6).optional(),
});

app.patch('/api/trips/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const parsed = patchTripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update fields.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const v = parsed.data;
    await db
      .update(trips)
      .set({
        ...(v.title !== undefined ? { title: v.title } : {}),
        ...(v.status !== undefined ? { status: v.status } : {}),
        ...(v.totalBudget !== undefined ? { totalBudget: v.totalBudget } : {}),
        ...(v.fuelPricePerUnit !== undefined ? { fuelPricePerUnit: v.fuelPricePerUnit } : {}),
        ...(v.vehicleName !== undefined ? { vehicleName: v.vehicleName } : {}),
        ...(v.vehicleType !== undefined ? { vehicleType: v.vehicleType } : {}),
        ...(v.mpgOrKwhPer100 !== undefined ? { mpgOrKwhPer100: v.mpgOrKwhPer100 } : {}),
        ...(v.tankOrBatteryCapacity !== undefined ? { tankOrBatteryCapacity: v.tankOrBatteryCapacity } : {}),
        ...(v.maxDriveBlockMin !== undefined ? { maxDriveBlockMin: v.maxDriveBlockMin } : {}),
        ...(v.restCadenceMin !== undefined ? { restCadenceMin: v.restCadenceMin } : {}),
        ...(v.actualDistanceMi !== undefined ? { actualDistanceMi: v.actualDistanceMi } : {}),
        ...(v.highlightsNote !== undefined ? { highlightsNote: v.highlightsNote } : {}),
        ...(v.driverNames !== undefined ? { driverNames: JSON.stringify(v.driverNames) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(trips.id, tripId));

    await recalculateTripSchedules(tripId);
    const result = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ trip: result.trip });
  } catch (error) {
    console.error('PATCH /api/trips/:id failed:', error);
    res.status(500).json({ error: 'Could not update trip.' });
  }
});

// Delete trip
app.delete('/api/trips/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const [existing] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    if (existing.ownerId !== dbUser.id) {
      res.status(403).json({ error: 'Only the trip owner can delete this trip.' });
      return;
    }
    await db.delete(trips).where(eq(trips.id, tripId));
    res.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/trips/:id failed:', error);
    res.status(500).json({ error: 'Could not delete trip.' });
  }
});

// Update day dietary/mood tags or start time
app.patch('/api/trips/:id/days/:dayId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const dayId = sanitizeId(req.params['dayId']);
    if (!tripId || !dayId) {
      res.status(400).json({ error: 'Invalid identifier.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const schema = z.object({
      startTime: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
      dietaryTags: z.array(z.string().trim().max(40)).max(10).optional(),
      moodTags: z.array(z.string().trim().max(40)).max(10).optional(),
      notes: z.string().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid day settings.' });
      return;
    }

    await db
      .update(tripDays)
      .set({
        ...(parsed.data.startTime ? { startTime: parsed.data.startTime } : {}),
        ...(parsed.data.dietaryTags ? { dietaryTags: JSON.stringify(parsed.data.dietaryTags) } : {}),
        ...(parsed.data.moodTags ? { moodTags: JSON.stringify(parsed.data.moodTags) } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      })
      .where(and(eq(tripDays.id, dayId), eq(tripDays.tripId, tripId)));

    await recalculateTripSchedules(tripId);
    const result = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ trip: result.trip });
  } catch (error) {
    console.error('PATCH day failed:', error);
    res.status(500).json({ error: 'Could not update day settings.' });
  }
});

// Natural-language AI corridor prompt adjustment on an existing trip
app.post('/api/trips/:id/prompt-adjust', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const promptText = String(req.body?.prompt ?? '').trim();
    const dayId = sanitizeId(String(req.body?.dayId ?? ''));
    if (promptText.length < 3 || !dayId) {
      res.status(400).json({ error: 'Provide a prompt instruction and day selection.' });
      return;
    }

    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const [day] = await db
      .select()
      .from(tripDays)
      .where(and(eq(tripDays.id, dayId), eq(tripDays.tripId, tripId)))
      .limit(1);
    if (!day) {
      res.status(404).json({ error: 'Day not found.' });
      return;
    }

    const dayStops = await db
      .select()
      .from(stops)
      .where(eq(stops.tripDayId, dayId))
      .orderBy(asc(stops.orderIndex));

    const lower = promptText.toLowerCase();
    let actionSummary = '';

    if (lower.includes('earlier') || lower.includes('sunrise') || lower.includes('sunset')) {
      const shifted = formatMinutesToTime(Math.max(360, parseTimeToMinutes(day.startTime) - 45));
      await db.update(tripDays).set({ startTime: shifted }).where(eq(tripDays.id, dayId));
      actionSummary = `Shifted Day ${day.dayNumber} start earlier to ${shifted} to protect daylight windows.`;
    } else if (lower.includes('later') || lower.includes('sleep in')) {
      const shifted = formatMinutesToTime(Math.min(720, parseTimeToMinutes(day.startTime) + 45));
      await db.update(tripDays).set({ startTime: shifted }).where(eq(tripDays.id, dayId));
      actionSummary = `Relaxed Day ${day.dayNumber} departure to ${shifted}.`;
    } else if (lower.includes('fuel') || lower.includes('ev') || lower.includes('charge')) {
      const mid = dayStops[Math.floor(dayStops.length / 2)] ?? dayStops[0];
      const newCategory = access.trip.vehicleType === 'ev' ? 'ev_charge' : 'fuel';
      const insertIdx = Math.max(1, dayStops.length - 1);
      for (const s of dayStops) {
        if (s.orderIndex >= insertIdx) {
          await db.update(stops).set({ orderIndex: s.orderIndex + 1 }).where(eq(stops.id, s.id));
        }
      }
      await db.insert(stops).values({
        tripDayId: dayId,
        tripId,
        orderIndex: insertIdx,
        name: newCategory === 'ev_charge' ? 'Corridor DC Fast Charger' : 'Range Buffer Fuel Station',
        category: newCategory,
        address: 'Highway Service Loop',
        lat: (mid?.lat ?? 36.2) + 0.02,
        lng: (mid?.lng ?? -121.6) - 0.02,
        elevationFt: mid?.elevationFt ?? 450,
        durationMin: newCategory === 'ev_charge' ? 28 : 15,
        openHours: '00:00 - 23:59',
        placesVerified: true,
        estimatedCost: newCategory === 'ev_charge' ? 22 : 55,
        moodTag: 'Range Buffer',
        detourMin: 6,
        detourMi: 2.1,
        detourFuelCost: 0.45,
        sourceProvider: 'adapter_sample',
      });
      actionSummary = `Inserted a ${newCategory === 'ev_charge' ? 'DC fast charging' : 'fuel buffer'} stop on Day ${day.dayNumber}.`;
    } else {
      let advisorNote = `Applied preference "${promptText.slice(0, 60)}" to Day ${day.dayNumber} notes.`;
      const ai = getGeminiClient();
      if (ai) {
        try {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction: 'Reply in one concise sentence summarizing how you adapted the road trip day notes for the traveler request. No markdown.',
            input: `Day ${day.dayNumber}: ${day.title}. Stops: ${dayStops.map((s) => s.name).join(', ')}. Request: ${promptText}`,
            store: false,
          });
          if (interaction.output_text) advisorNote = interaction.output_text.trim().slice(0, 200);
        } catch (err) {
          console.error('Gemini prompt note failed:', err);
        }
      }
      await db
        .update(tripDays)
        .set({ notes: day.notes ? `${day.notes} · ${advisorNote}` : advisorNote })
        .where(eq(tripDays.id, dayId));
      actionSummary = advisorNote;
    }

    await recalculateTripSchedules(tripId);
    await saveTripVersion(tripId, dbUser.name, `Prompt refinement: "${promptText.slice(0, 48)}"`, actionSummary);

    const result = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ trip: result.trip, message: actionSummary });
  } catch (error) {
    console.error('POST prompt-adjust failed:', error);
    res.status(500).json({ error: 'Could not apply prompt adjustment.' });
  }
});

// Detour candidate search (with live Places API New proxy + adapter fallback)
app.post('/api/trips/:id/detour-search', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const dayId = sanitizeId(String(req.body?.dayId ?? ''));
    const query = String(req.body?.query ?? '');
    if (!tripId || !dayId) {
      res.status(400).json({ error: 'Trip ID and Day ID are required.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const result = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const day = result.trip.days.find((d) => d.id === dayId);
    if (!day || day.stops.length === 0) {
      res.json({ candidates: [], provider: 'adapter_sample' });
      return;
    }
    const anchor = day.stops[Math.max(0, day.stops.length - 2)];
    const after = day.stops[day.stops.length - 1];
    const vehicle: VehicleConfig = {
      vehicleType: result.trip.vehicleType,
      mpgOrKwhPer100: result.trip.mpgOrKwhPer100,
      tankOrBatteryCapacity: result.trip.tankOrBatteryCapacity,
      fuelPricePerUnit: result.trip.fuelPricePerUnit,
    };

    const searchRes = await searchDetourCandidatesWithAdapter(query, anchor, after, vehicle);
    res.json(searchRes);
  } catch (error) {
    console.error('POST detour-search failed:', error);
    res.status(500).json({ error: 'Could not search detour stops.' });
  }
});

// Add stop with detour metrics
const addStopSchema = z.object({
  dayId: z.number().int().positive(),
  name: z.string().trim().min(2).max(120),
  category: z.enum(['scenic', 'food', 'fuel', 'ev_charge', 'lodging', 'activity', 'rest']),
  address: z.string().max(240).optional(),
  lat: z.number(),
  lng: z.number(),
  elevationFt: z.number().int().optional(),
  durationMin: z.number().int().min(5).max(360).optional(),
  openHours: z.string().max(80).optional(),
  estimatedCost: z.number().min(0).max(5000).optional(),
  isScenic: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  dietaryMatch: z.array(z.string()).optional(),
  moodTag: z.string().max(50).optional(),
  placeId: z.string().nullable().optional(),
  sourceProvider: z.string().max(50).optional(),
  rating: z.number().nullable().optional(),
});

app.post('/api/trips/:id/stops', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const parsed = addStopSchema.safeParse(req.body);
    if (!tripId || !parsed.success) {
      res.status(400).json({ error: 'Invalid stop payload.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const data = parsed.data;
    const dayStops = await db
      .select()
      .from(stops)
      .where(and(eq(stops.tripDayId, data.dayId), eq(stops.tripId, tripId)))
      .orderBy(asc(stops.orderIndex));

    // Insert before final locked lodging stop if present
    const lastStop = dayStops[dayStops.length - 1];
    const insertIdx = lastStop?.isLocked ? Math.max(0, dayStops.length - 1) : dayStops.length;
    for (const s of dayStops) {
      if (s.orderIndex >= insertIdx) {
        await db.update(stops).set({ orderIndex: s.orderIndex + 1 }).where(eq(stops.id, s.id));
      }
    }

    const before = dayStops[Math.max(0, insertIdx - 1)] ?? { lat: data.lat, lng: data.lng };
    const after = dayStops[insertIdx] ?? before;
    const detour = calculateDetourCost(before, after, { lat: data.lat, lng: data.lng }, {
      vehicleType: access.trip.vehicleType === 'ev' || access.trip.vehicleType === 'hybrid' ? access.trip.vehicleType : 'gas',
      mpgOrKwhPer100: access.trip.mpgOrKwhPer100,
      tankOrBatteryCapacity: access.trip.tankOrBatteryCapacity,
      fuelPricePerUnit: access.trip.fuelPricePerUnit,
    });

    await db.insert(stops).values({
      tripDayId: data.dayId,
      tripId,
      orderIndex: insertIdx,
      name: data.name,
      category: data.category,
      address: data.address ?? '',
      lat: data.lat,
      lng: data.lng,
      elevationFt: data.elevationFt ?? 320,
      placeId: data.placeId ?? null,
      durationMin: data.durationMin ?? 40,
      openHours: data.openHours ?? '08:00 - 20:00',
      placesVerified: data.sourceProvider === 'google_places_api' || Boolean(data.placeId),
      isScenic: Boolean(data.isScenic || data.category === 'scenic'),
      isLocked: Boolean(data.isLocked || data.category === 'lodging'),
      estimatedCost: data.estimatedCost ?? 0,
      dietaryMatch: JSON.stringify(data.dietaryMatch ?? []),
      moodTag: data.moodTag ?? '',
      detourMin: detour.extraMin,
      detourMi: detour.extraMi,
      detourFuelCost: detour.extraFuelCost,
      rating: data.rating ?? null,
      sourceProvider: data.sourceProvider ?? 'adapter_sample',
    });

    await recalculateTripSchedules(tripId);
    await saveTripVersion(
      tripId,
      dbUser.name,
      `Added stop: ${data.name}`,
      `Detour impact: +${detour.extraMin} min, +${detour.extraMi} mi, ~$${detour.extraFuelCost.toFixed(2)} fuel.`,
    );

    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.status(201).json({ trip: detail.trip });
  } catch (error) {
    console.error('POST stop failed:', error);
    res.status(500).json({ error: 'Could not add stop.' });
  }
});

// Toggle lock / verify / reorder / delete stop
app.patch('/api/trips/:id/stops/:stopId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const stopId = sanitizeId(req.params['stopId']);
    if (!tripId || !stopId) {
      res.status(400).json({ error: 'Invalid stop ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const schema = z.object({
      isLocked: z.boolean().optional(),
      placesVerified: z.boolean().optional(),
      driverHandoff: z.boolean().optional(),
      durationMin: z.number().int().min(5).max(360).optional(),
      notes: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid stop update.' });
      return;
    }
    const [updatedStop] = await db
      .update(stops)
      .set(parsed.data)
      .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId)))
      .returning();

    if (
      parsed.data.durationMin !== undefined ||
      parsed.data.placesVerified !== undefined ||
      parsed.data.isLocked !== undefined
    ) {
      await recalculateTripSchedules(tripId);
    } else if (parsed.data.driverHandoff !== undefined && updatedStop) {
      const dayStops = await db
        .select()
        .from(stops)
        .where(eq(stops.tripDayId, updatedStop.tripDayId))
        .orderBy(asc(stops.orderIndex));
      const firstHandoff = dayStops.find((s) => s.driverHandoff && !s.isClosed);
      await db
        .update(tripDays)
        .set({
          driverHandoffAt: firstHandoff
            ? `${firstHandoff.name} (${firstHandoff.arrivalEta})`
            : null,
        })
        .where(eq(tripDays.id, updatedStop.tripDayId));
    }

    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.json({ trip: detail.trip });
  } catch (error) {
    console.error('PATCH stop failed:', error);
    res.status(500).json({ error: 'Could not update stop.' });
  }
});

app.delete('/api/trips/:id/stops/:stopId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const stopId = sanitizeId(req.params['stopId']);
    if (!tripId || !stopId) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const [target] = await db
      .select()
      .from(stops)
      .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId)))
      .limit(1);
    if (!target) {
      res.status(404).json({ error: 'Stop not found.' });
      return;
    }
    await db.delete(stops).where(eq(stops.id, stopId));
    await recalculateTripSchedules(tripId);
    await saveTripVersion(tripId, dbUser.name, `Removed stop: ${target.name}`, 'Recomputed corridor schedule and fuel buffers.');
    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.json({ trip: detail.trip });
  } catch (error) {
    console.error('DELETE stop failed:', error);
    res.status(500).json({ error: 'Could not remove stop.' });
  }
});

// Move stop up/down
app.post('/api/trips/:id/stops/:stopId/move', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const stopId = sanitizeId(req.params['stopId']);
    const direction = req.body?.direction === 'up' ? 'up' : 'down';
    if (!tripId || !stopId) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const [target] = await db.select().from(stops).where(and(eq(stops.id, stopId), eq(stops.tripId, tripId))).limit(1);
    if (!target) {
      res.status(404).json({ error: 'Stop not found.' });
      return;
    }
    const siblings = await db
      .select()
      .from(stops)
      .where(eq(stops.tripDayId, target.tripDayId))
      .orderBy(asc(stops.orderIndex));
    const idx = siblings.findIndex((s) => s.id === stopId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx >= 0 && swapIdx >= 0 && swapIdx < siblings.length) {
      const other = siblings[swapIdx];
      await db.update(stops).set({ orderIndex: other.orderIndex }).where(eq(stops.id, target.id));
      await db.update(stops).set({ orderIndex: target.orderIndex }).where(eq(stops.id, other.id));
      await recalculateTripSchedules(tripId);
      await saveTripVersion(
        tripId,
        dbUser.name,
        `Reordered ${target.name} ${direction}`,
        `Swapped order with ${other.name} and recomputed ETAs & daylight flags.`,
      );
    }
    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.json({ trip: detail.trip });
  } catch (error) {
    console.error('Move stop failed:', error);
    res.status(500).json({ error: 'Could not reorder stop.' });
  }
});

// One-click Daylight / Sunset Window Solver
app.post('/api/trips/:id/solve-daylight', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const dayId = sanitizeId(String(req.body?.dayId ?? ''));
    if (!tripId || !dayId) {
      res.status(400).json({ error: 'Invalid trip/day ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const dayStops = await db
      .select()
      .from(stops)
      .where(and(eq(stops.tripDayId, dayId), eq(stops.tripId, tripId)))
      .orderBy(asc(stops.orderIndex));

    const unlocked = dayStops.filter((s) => !s.isLocked && !s.isClosed);
    const locked = dayStops.filter((s) => s.isLocked || s.isClosed);
    const scenicFirst = [
      ...unlocked.filter((s) => s.isScenic),
      ...unlocked.filter((s) => !s.isScenic),
      ...locked,
    ];

    for (let i = 0; i < scenicFirst.length; i++) {
      await db.update(stops).set({ orderIndex: i }).where(eq(stops.id, scenicFirst[i].id));
    }

    const [day] = await db.select().from(tripDays).where(eq(tripDays.id, dayId)).limit(1);
    if (day) {
      const earlier = formatMinutesToTime(Math.max(420, parseTimeToMinutes(day.startTime) - 30));
      await db.update(tripDays).set({ startTime: earlier }).where(eq(tripDays.id, dayId));
    }

    await recalculateTripSchedules(tripId);
    await saveTripVersion(
      tripId,
      dbUser.name,
      'Solved daylight window for scenic stops',
      'Moved unlocked scenic viewpoints ahead of dusk and shifted departure 30 minutes earlier while keeping lodging locked.',
    );

    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.json({ trip: detail.trip, message: 'Reordered scenic stops inside the daylight window.' });
  } catch (error) {
    console.error('solve-daylight failed:', error);
    res.status(500).json({ error: 'Could not reorder for daylight.' });
  }
});

// One-tap Disruption Re-Planner
app.post('/api/trips/:id/disrupt', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const dayId = sanitizeId(String(req.body?.dayId ?? ''));
    const mode = String(req.body?.mode ?? 'late_90');
    const stopId = sanitizeId(String(req.body?.stopId ?? ''));

    if (!tripId || !dayId) {
      res.status(400).json({ error: 'Trip and day are required.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const [day] = await db.select().from(tripDays).where(and(eq(tripDays.id, dayId), eq(tripDays.tripId, tripId))).limit(1);
    if (!day) {
      res.status(404).json({ error: 'Day not found.' });
      return;
    }

    const dayStops = await db
      .select()
      .from(stops)
      .where(eq(stops.tripDayId, dayId))
      .orderBy(asc(stops.orderIndex));

    let summary = '';
    let diffDetail = '';

    if (mode === 'late_90') {
      const shiftedStart = formatMinutesToTime(parseTimeToMinutes(day.startTime) + 90);
      await db.update(tripDays).set({ startTime: shiftedStart }).where(eq(tripDays.id, dayId));
      // Trim non-locked stop durations by 30% to protect locked lodging check-in
      let trimmedCount = 0;
      for (const s of dayStops) {
        if (!s.isLocked && !s.isClosed && s.durationMin > 25 && s.category !== 'fuel' && s.category !== 'ev_charge') {
          const nextDur = Math.max(20, Math.round(s.durationMin * 0.7));
          await db.update(stops).set({ durationMin: nextDur }).where(eq(stops.id, s.id));
          trimmedCount++;
        }
      }
      summary = 'Re-planned Day after 90 min delay';
      diffDetail = `Shifted departure to ${shiftedStart}, compressed ${trimmedCount} flexible stops, and preserved locked reservations.`;
    } else if (mode === 'stop_closed') {
      const target =
        (stopId ? dayStops.find((s) => s.id === stopId && !s.isLocked) : undefined) ??
        dayStops.find((s) => !s.isLocked && !s.isClosed && s.category !== 'lodging');
      if (target) {
        await db.update(stops).set({ isClosed: true, verificationStatus: 'unverified' }).where(eq(stops.id, target.id));
        summary = `Bypassed closed stop: ${target.name}`;
        diffDetail = `Marked ${target.name} closed and recalculated downstream ETAs while locking booked lodging.`;
      } else {
        summary = 'No unlocked stops to close';
        diffDetail = 'All remaining stops are locked reservations.';
      }
    } else if (mode === 'road_block') {
      // Compress discretionary stops and insert bypass note
      const optionalScenic = dayStops.find((s) => !s.isLocked && !s.isClosed && s.detourMin > 0);
      if (optionalScenic) {
        await db.update(stops).set({ isClosed: true, notes: 'Bypassed due to active road closure.' }).where(eq(stops.id, optionalScenic.id));
        summary = 'Rerouted around road block';
        diffDetail = `Bypassed detour stop "${optionalScenic.name}" to maintain hard arrival window via alternate arterial corridor.`;
      } else {
        const shiftedStart = formatMinutesToTime(parseTimeToMinutes(day.startTime) + 35);
        await db.update(tripDays).set({ startTime: shiftedStart, notes: `${day.notes ? day.notes + ' · ' : ''}Alternate corridor active (+35 min detour).` }).where(eq(tripDays.id, dayId));
        summary = 'Applied road-block detour buffer (+35 min)';
        diffDetail = `Added 35-minute alternate routing buffer on Day ${day.dayNumber} while keeping locked reservations fixed.`;
      }
    }

    await recalculateTripSchedules(tripId);
    await saveTripVersion(tripId, dbUser.name, summary, diffDetail);

    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.json({ trip: detail.trip, message: diffDetail });
  } catch (error) {
    console.error('POST disrupt failed:', error);
    res.status(500).json({ error: 'Could not run disruption re-planner.' });
  }
});

// Grounded vs Ungrounded Benchmark
app.get('/api/trips/:id/benchmark', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    const allStops = detail.trip.days.flatMap((d) => d.stops);
    res.json({ benchmark: buildBenchmarkReport(detail.trip.title, allStops, detail.trip.totalDriveMin) });
  } catch (error) {
    console.error('GET benchmark failed:', error);
    res.status(500).json({ error: 'Could not compute benchmark comparison.' });
  }
});

// Version rollback
app.post('/api/trips/:id/versions/:versionId/rollback', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const versionId = sanitizeId(req.params['versionId']);
    if (!tripId || !versionId) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const [ver] = await db
      .select()
      .from(tripVersions)
      .where(and(eq(tripVersions.id, versionId), eq(tripVersions.tripId, tripId)))
      .limit(1);
    if (!ver) {
      res.status(404).json({ error: 'Version not found.' });
      return;
    }
    const snap = JSON.parse(ver.snapshotJson) as {
      days: Array<{
        dayNumber: number;
        title: string;
        startTime: string;
        sunsetTime: string;
        dietaryTags: string;
        moodTags: string;
        notes: string;
        stops: Array<Record<string, unknown>>;
      }>;
    };

    await db.delete(tripDays).where(eq(tripDays.tripId, tripId));
    for (const d of snap.days) {
      const [dayRow] = await db
        .insert(tripDays)
        .values({
          tripId,
          dayNumber: d.dayNumber,
          title: d.title,
          startTime: d.startTime,
          sunsetTime: d.sunsetTime,
          dietaryTags: d.dietaryTags || '[]',
          moodTags: d.moodTags || '[]',
          notes: d.notes || '',
        })
        .returning();

      for (let i = 0; i < d.stops.length; i++) {
        const s = d.stops[i];
        await db.insert(stops).values({
          tripDayId: dayRow.id,
          tripId,
          orderIndex: i,
          name: String(s['name'] ?? 'Stop'),
          category: String(s['category'] ?? 'scenic'),
          address: String(s['address'] ?? ''),
          lat: Number(s['lat'] ?? 36.5),
          lng: Number(s['lng'] ?? -121.8),
          elevationFt: Number(s['elevationFt'] ?? 0),
          placeId: typeof s['placeId'] === 'string' ? s['placeId'] : null,
          durationMin: Number(s['durationMin'] ?? 40),
          openHours: String(s['openHours'] ?? '08:00 - 20:00'),
          placesVerified: Boolean(s['placesVerified'] ?? true),
          isLocked: Boolean(s['isLocked'] ?? false),
          isScenic: Boolean(s['isScenic'] ?? false),
          isClosed: Boolean(s['isClosed'] ?? false),
          estimatedCost: Number(s['estimatedCost'] ?? 0),
          dietaryMatch: String(s['dietaryMatch'] ?? '[]'),
          moodTag: String(s['moodTag'] ?? ''),
          notes: String(s['notes'] ?? ''),
          detourMin: Number(s['detourMin'] ?? 0),
          detourMi: Number(s['detourMi'] ?? 0),
          detourFuelCost: Number(s['detourFuelCost'] ?? 0),
          rating: typeof s['rating'] === 'number' ? s['rating'] : null,
          sourceProvider: String(s['sourceProvider'] ?? 'adapter_sample'),
        });
      }
    }

    await recalculateTripSchedules(tripId);
    await saveTripVersion(
      tripId,
      dbUser.name,
      `Rolled back to v${ver.versionNumber}`,
      `Restored corridor state from v${ver.versionNumber}: "${ver.summary}".`,
    );

    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.json({ trip: detail.trip });
  } catch (error) {
    console.error('Rollback failed:', error);
    res.status(500).json({ error: 'Could not roll back trip version.' });
  }
});

// Expenses
const expenseSchema = z.object({
  category: z.enum(['fuel', 'food', 'lodging', 'tolls', 'activities']),
  title: z.string().trim().min(2).max(120),
  estimatedAmount: z.number().min(0).max(50000),
  actualAmount: z.number().min(0).max(50000),
  paidBy: z.string().trim().min(1).max(80),
  receiptNote: z.string().max(240).optional(),
  expenseDate: z.string().max(20).optional(),
});

app.post('/api/trips/:id/expenses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const parsed = expenseSchema.safeParse(req.body);
    if (!tripId || !parsed.success) {
      res.status(400).json({ error: 'Invalid expense entry.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    await db.insert(expenses).values({
      tripId,
      ...parsed.data,
      receiptNote: parsed.data.receiptNote ?? '',
      expenseDate: parsed.data.expenseDate ?? new Date().toISOString().slice(0, 10),
    });
    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.status(201).json({ trip: detail.trip });
  } catch (error) {
    console.error('POST expense failed:', error);
    res.status(500).json({ error: 'Could not log expense.' });
  }
});

app.delete('/api/trips/:id/expenses/:expenseId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const expenseId = sanitizeId(req.params['expenseId']);
    if (!tripId || !expenseId) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    await db.delete(expenses).where(and(eq(expenses.id, expenseId), eq(expenses.tripId, tripId)));
    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.json({ trip: detail.trip });
  } catch (error) {
    console.error('DELETE expense failed:', error);
    res.status(500).json({ error: 'Could not delete expense.' });
  }
});

// Collaborators
app.post('/api/trips/:id/collaborators', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const schema = z.object({
      email: z.string().trim().email(),
      name: z.string().trim().min(1).max(80),
      role: z.enum(['editor', 'viewer']),
    });
    const parsed = schema.safeParse(req.body);
    if (!tripId || !parsed.success) {
      res.status(400).json({ error: 'Valid name, email, and role are required.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    await db.insert(tripCollaborators).values({
      tripId,
      email: parsed.data.email.toLowerCase(),
      name: parsed.data.name,
      role: parsed.data.role,
    });
    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.status(201).json({ trip: detail.trip });
  } catch (error) {
    console.error('POST collaborator failed:', error);
    res.status(500).json({ error: 'Could not invite co-traveler.' });
  }
});

app.delete('/api/trips/:id/collaborators/:collabId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    const collabId = sanitizeId(req.params['collabId']);
    if (!tripId || !collabId) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    await db.delete(tripCollaborators).where(and(eq(tripCollaborators.id, collabId), eq(tripCollaborators.tripId, tripId)));
    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.json({ trip: detail.trip });
  } catch (error) {
    console.error('DELETE collaborator failed:', error);
    res.status(500).json({ error: 'Could not remove collaborator.' });
  }
});

// Live Share link creation & public read-only view
app.post('/api/trips/:id/shares', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const access = await verifyTripWriteAccess(tripId, dbUser.id, dbUser.email);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }
    const label = String(req.body?.label ?? 'Live Leg Brief').trim().slice(0, 80) || 'Live Leg Brief';
    const includeBudget = Boolean(req.body?.includeBudget);
    const token = crypto.randomBytes(12).toString('hex');
    await db.insert(liveShares).values({ tripId, token, label, isActive: true, includeBudget });
    const detail = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.status(201).json({ trip: detail.trip });
  } catch (error) {
    console.error('POST live share failed:', error);
    res.status(500).json({ error: 'Could not create share link.' });
  }
});

app.get('/api/live/:token', async (req: Request, res: Response) => {
  try {
    const token = String(req.params['token'] ?? '').trim();
    if (!token || token.length < 10 || token.length > 64) {
      res.status(404).json({ error: 'Share link not found.' });
      return;
    }
    const [share] = await db
      .select()
      .from(liveShares)
      .where(and(eq(liveShares.token, token), eq(liveShares.isActive, true)))
      .limit(1);
    if (!share) {
      res.status(404).json({ error: 'This live brief link is inactive or does not exist.' });
      return;
    }
    const [tripRow] = await db.select().from(trips).where(eq(trips.id, share.tripId)).limit(1);
    if (!tripRow) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    const full = await hydrateTripDetail(tripRow, [], 'viewer');
    // Redact private collaborators and optionally budget
    res.json({
      shareLabel: share.label,
      includeBudget: share.includeBudget,
      trip: {
        ...full,
        collaborators: [],
        versions: [],
        liveShares: [],
        expenses: share.includeBudget ? full.expenses : [],
        totalBudget: share.includeBudget ? full.totalBudget : 0,
      },
    });
  } catch (error) {
    console.error('GET /api/live/:token failed:', error);
    res.status(500).json({ error: 'Could not load shared brief.' });
  }
});

// Clone trip for next adventure
app.post('/api/trips/:id/clone', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = sanitizeId(req.params['id']);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const dbUser = await resolveSessionUser(req);
    const sourceRes = await getTripDetailById(tripId, dbUser.id, dbUser.email);
    if ('error' in sourceRes) {
      res.status(sourceRes.status).json({ error: sourceRes.error });
      return;
    }
    const src = sourceRes.trip;
    const [cloned] = await db
      .insert(trips)
      .values({
        ownerId: dbUser.id,
        title: `${src.title} (Next Edition)`,
        subtitle: src.subtitle,
        origin: src.origin,
        destination: src.destination,
        status: 'draft',
        startDate: src.startDate,
        endDate: src.endDate,
        totalBudget: src.totalBudget,
        fuelPricePerUnit: src.fuelPricePerUnit,
        vehicleName: src.vehicleName,
        vehicleType: src.vehicleType,
        mpgOrKwhPer100: src.mpgOrKwhPer100,
        tankOrBatteryCapacity: src.tankOrBatteryCapacity,
        maxDriveBlockMin: src.maxDriveBlockMin,
        restCadenceMin: src.restCadenceMin,
        driverNames: JSON.stringify(src.driverNames),
        coverImageUrl: src.coverImageUrl,
      })
      .returning();

    for (const d of src.days) {
      const [newDay] = await db
        .insert(tripDays)
        .values({
          tripId: cloned.id,
          dayNumber: d.dayNumber,
          date: d.date,
          title: d.title,
          startTime: d.startTime,
          sunsetTime: d.sunsetTime,
          dietaryTags: JSON.stringify(d.dietaryTags),
          moodTags: JSON.stringify(d.moodTags),
          notes: d.notes,
        })
        .returning();

      for (let idx = 0; idx < d.stops.length; idx++) {
        const s = d.stops[idx];
        await db.insert(stops).values({
          tripDayId: newDay.id,
          tripId: cloned.id,
          orderIndex: idx,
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
          isClosed: false,
          estimatedCost: s.estimatedCost,
          dietaryMatch: JSON.stringify(s.dietaryMatch),
          moodTag: s.moodTag,
          notes: s.notes,
          detourMin: s.detourMin,
          detourMi: s.detourMi,
          detourFuelCost: s.detourFuelCost,
          rating: s.rating,
          sourceProvider: s.sourceProvider,
        });
      }
    }

    await recalculateTripSchedules(cloned.id);
    await saveTripVersion(cloned.id, dbUser.name, `Cloned from "${src.title}"`, 'Copied days and stops as a fresh draft.');

    const detail = await getTripDetailById(cloned.id, dbUser.id, dbUser.email);
    if ('error' in detail) {
      res.status(detail.status).json({ error: detail.error });
      return;
    }
    res.status(201).json({ trip: detail.trip });
  } catch (error) {
    console.error('Clone trip failed:', error);
    res.status(500).json({ error: 'Could not clone trip.' });
  }
});

// Start Vite dev middleware or serve static dist
async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CorridorAI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CorridorAI server:', err);
  process.exit(1);
});
