import bcrypt from 'bcryptjs';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  computePickupCodeHmac,
  constantTimeEquals,
  decryptPickupCode,
  encryptPickupCode,
  generatePickupCode,
  generateQrToken,
  verifyPickupCodeHmac,
} from './server/crypto.ts';
import {
  openDatabase,
  recalculateDonationStatus,
  runExpirySweep,
  seedIfEmpty,
} from './server/db.ts';
import { checkSlidingRateLimit, withReservationLock } from './server/rateLimit.ts';
import { loadOrGenerateSecrets } from './server/secrets.ts';
import type {
  DietType,
  DonorType,
  FoodCategory,
  StorageCondition,
  UserRole,
} from './src/types/domain.ts';
import { evaluateFoodHandlingCheck } from './src/utils/foodHandlingCheck.ts';

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const VALID_FOOD_CATEGORIES = new Set<FoodCategory>([
  'cooked_meals_curries',
  'rice_breads_bakery',
  'dairy_sweets',
  'fruits_salads',
  'snacks_dry_packaged',
  'beverages',
  'other',
]);
const VALID_DIET_TYPES = new Set<DietType>(['veg', 'non_veg', 'jain', 'other']);
const VALID_STORAGE = new Set<StorageCondition>([
  'refrigerated',
  'room_temperature',
  'other',
  'unknown',
]);
const VALID_DONOR_TYPES = new Set<DonorType>([
  'canteen',
  'restaurant',
  'hotel',
  'event',
  'other',
]);

interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  name: string;
  phone: string | null;
  canteen_name: string | null;
  donor_type: DonorType | null;
  created_at: string;
  verified: boolean | null;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

const secrets = loadOrGenerateSecrets();
const db = openDatabase();
seedIfEmpty(db, secrets);
runExpirySweep(db);

setInterval(() => {
  try {
    runExpirySweep(db);
  } catch (err) {
    console.error('Expiry sweep error:', err);
  }
}, 60_000).unref();

function loadAuthUserById(userId: string): AuthUser | null {
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.role, u.name, u.phone, u.canteen_name, u.donor_type, u.created_at,
              o.verified AS org_verified
       FROM users u
       LEFT JOIN organizations o ON o.id = u.id
       WHERE u.id = ?`,
    )
    .get(userId) as
    | {
        id: string;
        email: string;
        role: UserRole;
        name: string;
        phone: string | null;
        canteen_name: string | null;
        donor_type: DonorType | null;
        created_at: string;
        org_verified: number | null;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    name: row.name,
    phone: row.phone,
    canteen_name: row.canteen_name,
    donor_type: row.donor_type,
    created_at: row.created_at,
    verified: row.role === 'organization' ? row.org_verified === 1 : null,
  };
}

function signAuthToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, role: user.role }, secrets.jwtSecret, {
    expiresIn: '7d',
  });
}

function getOrgReliabilityPercent(orgId: string): number {
  const stats = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status IN ('picked_up', 'completed') THEN 1 ELSE 0 END), 0) AS good_cnt,
        COALESCE(SUM(CASE WHEN status = 'expired' OR locked_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS miss_cnt
       FROM reservations
       WHERE organization_id = ?`,
    )
    .get(orgId) as { good_cnt: number; miss_cnt: number };

  const total = stats.good_cnt + stats.miss_cnt;
  if (total === 0) return 100;
  return Math.round((stats.good_cnt / total) * 100);
}

function parseSafetyWarnings(raw: string): unknown[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function sanitizePhotoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) {
      try {
        const decoded = jwt.verify(token, secrets.jwtSecret) as { sub?: string };
        if (decoded?.sub) {
          const user = loadAuthUserById(decoded.sub);
          if (user) req.authUser = user;
        }
      } catch {
        // Invalid or expired token -> treated as unauthenticated on optional routes
      }
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    const decoded = jwt.verify(token, secrets.jwtSecret) as { sub?: string };
    if (!decoded?.sub) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    const user = loadAuthUserById(decoded.sub);
    if (!user) {
      res.status(401).json({ error: 'User account not found.' });
      return;
    }
    req.authUser = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Run expiry sweep on every /api request
  app.use('/api', (_req, _res, next) => {
    runExpirySweep(db);
    next();
  });

  // ---------------------------------------------------------------------------
  // AUTH ROUTES
  // ---------------------------------------------------------------------------
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { email, password, role, name, phone, canteen_name, donor_type } =
      req.body ?? {};

    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'A valid email address is required.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (role !== 'donor' && role !== 'organization') {
      res.status(400).json({ error: 'Role must be donor or organization.' });
      return;
    }
    if (typeof name !== 'string' || name.trim().length === 0) {
      res.status(400).json({ error: 'Name is required.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
      .get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const cleanDonorType =
      role === 'donor' && typeof donor_type === 'string' && VALID_DONOR_TYPES.has(donor_type as DonorType)
        ? (donor_type as DonorType)
        : role === 'donor'
          ? 'canteen'
          : null;
    const cleanCanteen =
      role === 'donor' && typeof canteen_name === 'string' && canteen_name.trim()
        ? canteen_name.trim()
        : null;
    const cleanPhone =
      typeof phone === 'string' && phone.trim() ? phone.trim() : null;

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const passwordHash = bcrypt.hashSync(password, 10);

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, role, name, phone, canteen_name, donor_type, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        cleanEmail,
        passwordHash,
        role,
        name.trim(),
        cleanPhone,
        cleanCanteen,
        cleanDonorType,
        nowIso,
      );

      // Organizations always initialize with verified = 0 (never self-verified)
      if (role === 'organization') {
        db.prepare(
          `INSERT INTO organizations (id, name, verified, created_at) VALUES (?, ?, 0, ?)`,
        ).run(id, name.trim(), nowIso);
      }
    });
    tx();

    const user = loadAuthUserById(id)!;
    const token = signAuthToken(user);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT id, password_hash FROM users WHERE LOWER(email) = ?')
      .get(email.trim().toLowerCase()) as
      | { id: string; password_hash: string }
      | undefined;

    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = loadAuthUserById(row.id);
    if (!user) {
      res.status(401).json({ error: 'Account unavailable.' });
      return;
    }

    const token = signAuthToken(user);
    res.json({ token, user });
  });

  app.get('/api/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  // ---------------------------------------------------------------------------
  // DONATION ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/donations', optionalAuth, (req: AuthedRequest, res: Response) => {
    const nowIso = new Date().toISOString();
    const rows = db
      .prepare(
        `SELECT d.id, d.donor_id, d.food, d.food_category, d.diet_type, d.portions,
                d.prepared_at, d.pickup_end, d.allergens, d.allergens_none_declared,
                d.photo_url, d.storage_condition, d.room_temp_minutes, d.ambient_temp_c,
                d.kept_continuously_cold, d.handling_notes, d.safety_result, d.safety_warnings,
                d.responsibility_acknowledged, d.status, d.created_at,
                u.name AS donor_name, u.canteen_name AS donor_canteen_name, u.donor_type AS donor_type,
                COALESCE((
                  SELECT SUM(r.portions_requested)
                  FROM reservations r
                  WHERE r.donation_id = d.id
                    AND r.status IN ('reserved', 'picked_up', 'completed')
                ), 0) AS allocated_portions
         FROM donations d
         JOIN users u ON u.id = d.donor_id
         WHERE d.status IN ('available', 'partially_reserved')
           AND d.pickup_end > ?
         ORDER BY d.pickup_end ASC`,
      )
      .all(nowIso) as Record<string, unknown>[];

    const caller = req.authUser;
    let orgReservationMap = new Map<
      string,
      { id: string; portions_requested: number; status: string }
    >();
    if (caller?.role === 'organization') {
      const ownRows = db
        .prepare(
          `SELECT id, donation_id, portions_requested, status
           FROM reservations
           WHERE organization_id = ?
             AND status IN ('reserved', 'picked_up', 'completed')`,
        )
        .all(caller.id) as {
        id: string;
        donation_id: string;
        portions_requested: number;
        status: string;
      }[];
      orgReservationMap = new Map(ownRows.map((r) => [r.donation_id, r]));
    }

    const items = rows.map((r) => {
      const total = Number(r.portions);
      const allocated = Number(r.allocated_portions);
      return {
        id: r.id,
        donor_id: r.donor_id,
        donor_name: r.donor_name,
        donor_canteen_name: r.donor_canteen_name,
        donor_type: r.donor_type,
        food: r.food,
        food_category: r.food_category,
        diet_type: r.diet_type,
        portions: total,
        remaining_portions: Math.max(0, total - allocated),
        prepared_at: r.prepared_at,
        pickup_end: r.pickup_end,
        allergens: r.allergens,
        allergens_none_declared: r.allergens_none_declared === 1,
        photo_url: r.photo_url,
        storage_condition: r.storage_condition,
        room_temp_minutes: r.room_temp_minutes,
        ambient_temp_c: r.ambient_temp_c,
        kept_continuously_cold:
          r.kept_continuously_cold === null
            ? null
            : r.kept_continuously_cold === 1,
        handling_notes: r.handling_notes,
        safety_result: r.safety_result,
        safety_warnings: parseSafetyWarnings(String(r.safety_warnings ?? '[]')),
        responsibility_acknowledged: r.responsibility_acknowledged === 1,
        status: r.status,
        created_at: r.created_at,
        my_reservation: orgReservationMap.get(String(r.id)) ?? null,
      };
    });

    res.json({ donations: items });
  });

  app.get('/api/my-donations', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authUser!.role !== 'donor') {
      res.status(403).json({ error: 'Only donors can view their donations.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT d.*,
                COALESCE((
                  SELECT SUM(r.portions_requested)
                  FROM reservations r
                  WHERE r.donation_id = d.id
                    AND r.status IN ('reserved', 'picked_up', 'completed')
                ), 0) AS allocated_portions,
                (
                  SELECT COUNT(*) FROM reservations r WHERE r.donation_id = d.id
                ) AS reservations_count
         FROM donations d
         WHERE d.donor_id = ?
         ORDER BY d.created_at DESC`,
      )
      .all(req.authUser!.id) as Record<string, unknown>[];

    const items = rows.map((r) => {
      const total = Number(r.portions);
      const allocated = Number(r.allocated_portions);
      return {
        id: r.id,
        donor_id: r.donor_id,
        donor_name: req.authUser!.name,
        donor_canteen_name: req.authUser!.canteen_name,
        donor_type: req.authUser!.donor_type,
        food: r.food,
        food_category: r.food_category,
        diet_type: r.diet_type,
        portions: total,
        remaining_portions: Math.max(0, total - allocated),
        reservations_count: Number(r.reservations_count ?? 0),
        prepared_at: r.prepared_at,
        pickup_end: r.pickup_end,
        allergens: r.allergens,
        allergens_none_declared: r.allergens_none_declared === 1,
        photo_url: r.photo_url,
        storage_condition: r.storage_condition,
        room_temp_minutes: r.room_temp_minutes,
        ambient_temp_c: r.ambient_temp_c,
        kept_continuously_cold:
          r.kept_continuously_cold === null
            ? null
            : r.kept_continuously_cold === 1,
        handling_notes: r.handling_notes,
        safety_result: r.safety_result,
        safety_warnings: parseSafetyWarnings(String(r.safety_warnings ?? '[]')),
        responsibility_acknowledged: r.responsibility_acknowledged === 1,
        status: r.status,
        qr_token: r.qr_token,
        created_at: r.created_at,
      };
    });

    res.json({ donations: items });
  });

  app.get('/api/donations/:id', optionalAuth, (req: AuthedRequest, res: Response) => {
    const id = req.params.id;
    const row = db
      .prepare(
        `SELECT d.*,
                u.name AS donor_name, u.canteen_name AS donor_canteen_name, u.donor_type AS donor_type,
                COALESCE((
                  SELECT SUM(r.portions_requested)
                  FROM reservations r
                  WHERE r.donation_id = d.id
                    AND r.status IN ('reserved', 'picked_up', 'completed')
                ), 0) AS allocated_portions
         FROM donations d
         JOIN users u ON u.id = d.donor_id
         WHERE d.id = ?`,
      )
      .get(id) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Donation not found.' });
      return;
    }

    const caller = req.authUser;
    const isOwningDonor = caller?.role === 'donor' && caller.id === row.donor_id;
    const total = Number(row.portions);
    const allocated = Number(row.allocated_portions);

    // Visibility rule: public sees active/not expired; owning donor always sees; org with reservation sees
    let ownOrgRes: Record<string, unknown> | undefined;
    if (caller?.role === 'organization') {
      ownOrgRes = db
        .prepare(
          `SELECT id, donation_id, organization_id, portions_requested, status,
                  pickup_code_expires_at, pickup_attempts, locked_at,
                  picked_up_at, completed_at, org_acknowledged_at, donor_acknowledged_at, created_at
           FROM reservations
           WHERE donation_id = ? AND organization_id = ?
           ORDER BY created_at DESC LIMIT 1`,
        )
        .get(id, caller.id) as Record<string, unknown> | undefined;
    }

    const isActive =
      (row.status === 'available' || row.status === 'partially_reserved') &&
      String(row.pickup_end) > new Date().toISOString();

    if (!isActive && !isOwningDonor && !ownOrgRes) {
      res.status(404).json({ error: 'Donation is no longer available.' });
      return;
    }

    let donorReservations: Record<string, unknown>[] = [];
    let pickupEvents: Record<string, unknown>[] = [];

    if (isOwningDonor) {
      const resRows = db
        .prepare(
          `SELECT r.id, r.donation_id, r.organization_id, r.portions_requested, r.status,
                  r.pickup_code_expires_at, r.pickup_attempts, r.locked_at,
                  r.picked_up_at, r.completed_at, r.org_acknowledged_at, r.donor_acknowledged_at, r.created_at,
                  o.name AS organization_name
           FROM reservations r
           JOIN organizations o ON o.id = r.organization_id
           WHERE r.donation_id = ?
           ORDER BY r.created_at DESC`,
        )
        .all(id) as Record<string, unknown>[];

      donorReservations = resRows.map((rr) => ({
        ...rr,
        organization_reliability: getOrgReliabilityPercent(
          String(rr.organization_id),
        ),
      }));

      pickupEvents = db
        .prepare(
          `SELECT pe.id, pe.reservation_id, pe.actor_id, pe.event_type, pe.detail, pe.created_at
           FROM pickup_events pe
           JOIN reservations r ON r.id = pe.reservation_id
           WHERE r.donation_id = ?
           ORDER BY pe.created_at DESC
           LIMIT 30`,
        )
        .all(id) as Record<string, unknown>[];
    }

    res.json({
      donation: {
        id: row.id,
        donor_id: row.donor_id,
        donor_name: row.donor_name,
        donor_canteen_name: row.donor_canteen_name,
        donor_type: row.donor_type,
        food: row.food,
        food_category: row.food_category,
        diet_type: row.diet_type,
        portions: total,
        remaining_portions: Math.max(0, total - allocated),
        prepared_at: row.prepared_at,
        pickup_end: row.pickup_end,
        allergens: row.allergens,
        allergens_none_declared: row.allergens_none_declared === 1,
        photo_url: row.photo_url,
        storage_condition: row.storage_condition,
        room_temp_minutes: row.room_temp_minutes,
        ambient_temp_c: row.ambient_temp_c,
        kept_continuously_cold:
          row.kept_continuously_cold === null
            ? null
            : row.kept_continuously_cold === 1,
        handling_notes: row.handling_notes,
        safety_result: row.safety_result,
        safety_warnings: parseSafetyWarnings(String(row.safety_warnings ?? '[]')),
        responsibility_acknowledged: row.responsibility_acknowledged === 1,
        status: row.status,
        qr_token: isOwningDonor ? row.qr_token : null,
        created_at: row.created_at,
      },
      my_reservation: ownOrgRes ?? null,
      reservations: isOwningDonor ? donorReservations : [],
      pickup_events: isOwningDonor ? pickupEvents : [],
    });
  });

  app.post('/api/donations', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authUser!.role !== 'donor') {
      res.status(403).json({ error: 'Only donors can publish donations.' });
      return;
    }

    const body = req.body ?? {};
    const food = typeof body.food === 'string' ? body.food.trim() : '';
    const foodCategory = body.food_category as FoodCategory;
    const dietType = body.diet_type as DietType;
    const portions = Number(body.portions);
    const preparedAtRaw = typeof body.prepared_at === 'string' ? body.prepared_at : '';
    const pickupEndRaw = typeof body.pickup_end === 'string' ? body.pickup_end : '';
    const storageCondition = body.storage_condition as StorageCondition;
    const allergensNoneDeclared = Boolean(body.allergens_none_declared);
    const allergens = allergensNoneDeclared
      ? null
      : typeof body.allergens === 'string' && body.allergens.trim()
        ? body.allergens.trim()
        : null;
    const handlingNotes =
      typeof body.handling_notes === 'string' && body.handling_notes.trim()
        ? body.handling_notes.trim()
        : null;
    const responsibilityAcknowledged = body.responsibility_acknowledged === true;

    const roomTempMinutes =
      body.room_temp_minutes === null ||
      body.room_temp_minutes === undefined ||
      body.room_temp_minutes === ''
        ? null
        : Math.round(Number(body.room_temp_minutes));
    const ambientTempC =
      body.ambient_temp_c === null ||
      body.ambient_temp_c === undefined ||
      body.ambient_temp_c === ''
        ? null
        : Number(body.ambient_temp_c);
    const keptContinuouslyCold =
      storageCondition === 'refrigerated'
        ? body.kept_continuously_cold === true
          ? true
          : body.kept_continuously_cold === false
            ? false
            : null
        : null;

    if (!food) {
      res.status(400).json({ error: 'Food item name is required.' });
      return;
    }
    if (!VALID_FOOD_CATEGORIES.has(foodCategory)) {
      res.status(400).json({ error: 'Invalid food category.' });
      return;
    }
    if (!VALID_DIET_TYPES.has(dietType)) {
      res.status(400).json({ error: 'Invalid diet type.' });
      return;
    }
    if (!Number.isInteger(portions) || portions <= 0) {
      res.status(400).json({ error: 'Portions must be an integer greater than 0.' });
      return;
    }
    if (!VALID_STORAGE.has(storageCondition)) {
      res.status(400).json({ error: 'Invalid storage condition.' });
      return;
    }
    if (
      roomTempMinutes !== null &&
      (!Number.isFinite(roomTempMinutes) || roomTempMinutes < 0)
    ) {
      res.status(400).json({ error: 'Room-temperature minutes must be >= 0.' });
      return;
    }
    if (ambientTempC !== null && !Number.isFinite(ambientTempC)) {
      res.status(400).json({ error: 'Ambient temperature must be a number.' });
      return;
    }
    if (!responsibilityAcknowledged) {
      res.status(400).json({
        error: 'Donor responsibility acknowledgement checkbox is required.',
      });
      return;
    }

    const nowMs = Date.now();
    const prepMs = new Date(preparedAtRaw).getTime();
    const endMs = new Date(pickupEndRaw).getTime();
    if (Number.isNaN(prepMs) || Number.isNaN(endMs)) {
      res.status(400).json({ error: 'Valid preparation and pickup dates are required.' });
      return;
    }
    if (prepMs > nowMs) {
      res.status(400).json({ error: 'Preparation time cannot be in the future.' });
      return;
    }
    if (endMs <= nowMs) {
      res.status(400).json({ error: 'Pickup deadline must be in the future.' });
      return;
    }
    if (endMs <= prepMs) {
      res.status(400).json({ error: 'Pickup deadline must be after preparation time.' });
      return;
    }

    const preparedAtIso = new Date(prepMs).toISOString();
    const pickupEndIso = new Date(endMs).toISOString();

    // Server is the sole authority on safety_result & safety_warnings (ignores any client-sent safety values)
    const fhcEval = evaluateFoodHandlingCheck(
      {
        food_category: foodCategory,
        prepared_at: preparedAtIso,
        pickup_end: pickupEndIso,
        storage_condition: storageCondition,
        room_temp_minutes: roomTempMinutes,
        kept_continuously_cold: keptContinuouslyCold,
        ambient_temp_c: ambientTempC,
        allergens,
        allergens_none_declared: allergensNoneDeclared,
        handling_notes: handlingNotes,
      },
      nowMs,
    );

    if (fhcEval.result === 'hold') {
      res.status(400).json({
        error:
          'Blocked by server Food Handling Check (Hold). Resolve flagged rules before publishing.',
        safety_result: fhcEval.result,
        safety_warnings: fhcEval.warnings,
      });
      return;
    }

    const id = crypto.randomUUID();
    const qrToken = generateQrToken();
    const createdAtIso = new Date(nowMs).toISOString();
    const cleanPhotoUrl = sanitizePhotoUrl(body.photo_url);

    db.prepare(
      `INSERT INTO donations (
        id, donor_id, food, food_category, diet_type, portions, prepared_at, pickup_end,
        allergens, allergens_none_declared, photo_url, storage_condition, room_temp_minutes,
        ambient_temp_c, kept_continuously_cold, handling_notes, safety_result, safety_warnings,
        responsibility_acknowledged, status, qr_token, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'available', ?, ?)`,
    ).run(
      id,
      req.authUser!.id,
      food,
      foodCategory,
      dietType,
      portions,
      preparedAtIso,
      pickupEndIso,
      allergens,
      allergensNoneDeclared ? 1 : 0,
      cleanPhotoUrl,
      storageCondition,
      roomTempMinutes,
      ambientTempC,
      keptContinuouslyCold === null ? null : keptContinuouslyCold ? 1 : 0,
      handlingNotes,
      fhcEval.result,
      JSON.stringify(fhcEval.warnings),
      qrToken,
      createdAtIso,
    );

    res.status(201).json({
      donation: {
        id,
        donor_id: req.authUser!.id,
        food,
        food_category: foodCategory,
        diet_type: dietType,
        portions,
        remaining_portions: portions,
        prepared_at: preparedAtIso,
        pickup_end: pickupEndIso,
        allergens,
        allergens_none_declared: allergensNoneDeclared,
        photo_url: cleanPhotoUrl,
        storage_condition: storageCondition,
        room_temp_minutes: roomTempMinutes,
        ambient_temp_c: ambientTempC,
        kept_continuously_cold: keptContinuouslyCold,
        handling_notes: handlingNotes,
        safety_result: fhcEval.result,
        safety_warnings: fhcEval.warnings,
        responsibility_acknowledged: true,
        status: 'available',
        qr_token: qrToken,
        created_at: createdAtIso,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // ORGANIZATION PICKUPS & RESERVATIONS ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/my-pickups', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authUser!.role !== 'organization') {
      res.status(403).json({ error: 'Only organizations have pickups.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT r.id, r.donation_id, r.organization_id, r.portions_requested, r.status,
                r.pickup_code_expires_at, r.pickup_attempts, r.locked_at,
                r.picked_up_at, r.completed_at, r.org_acknowledged_at, r.donor_acknowledged_at, r.created_at,
                d.food, d.food_category, d.diet_type, d.pickup_end, d.allergens, d.allergens_none_declared,
                d.storage_condition, u.name AS donor_name, u.canteen_name AS donor_canteen_name
         FROM reservations r
         JOIN donations d ON d.id = r.donation_id
         JOIN users u ON u.id = d.donor_id
         WHERE r.organization_id = ?
         ORDER BY r.created_at DESC`,
      )
      .all(req.authUser!.id) as Record<string, unknown>[];

    const pickups = rows.map((r) => ({
      ...r,
      allergens_none_declared: r.allergens_none_declared === 1,
    }));

    res.json({ pickups });
  });

  app.post('/api/reservations', requireAuth, (req: AuthedRequest, res: Response) => {
    const caller = req.authUser!;
    if (caller.role !== 'organization') {
      res.status(403).json({ error: 'Only verified organizations can reserve food.' });
      return;
    }
    if (!caller.verified) {
      res.status(403).json({
        error: 'Verification pending. Cannot reserve until an administrator verifies your organization.',
      });
      return;
    }

    const { donation_id, portions_requested, acknowledged } = req.body ?? {};
    if (typeof donation_id !== 'string' || !donation_id.trim()) {
      res.status(400).json({ error: 'donation_id is required.' });
      return;
    }
    if (acknowledged !== true) {
      res.status(400).json({
        error: 'Please check the allergen & handling responsibility acknowledgement.',
      });
      return;
    }
    const requested = Number(portions_requested);
    if (!Number.isInteger(requested) || requested <= 0) {
      res.status(400).json({ error: 'portions_requested must be an integer > 0.' });
      return;
    }

    const tx = db.transaction(() => {
      const nowIso = new Date().toISOString();
      const donation = db
        .prepare('SELECT * FROM donations WHERE id = ?')
        .get(donation_id) as Record<string, unknown> | undefined;

      if (!donation) {
        return { status: 404, error: 'Donation not found.' };
      }
      if (donation.donor_id === caller.id) {
        return { status: 403, error: 'Donors cannot reserve their own donations.' };
      }
      if (
        donation.status !== 'available' &&
        donation.status !== 'partially_reserved'
      ) {
        return { status: 409, error: 'Donation is not active for reservation.' };
      }
      if (String(donation.pickup_end) <= nowIso) {
        return { status: 409, error: 'Pickup deadline has already passed.' };
      }

      const dup = db
        .prepare(
          `SELECT id FROM reservations
           WHERE donation_id = ? AND organization_id = ?
             AND status IN ('reserved', 'picked_up', 'completed')`,
        )
        .get(donation_id, caller.id);
      if (dup) {
        return {
          status: 409,
          error: 'Your organization already holds an active reservation on this item.',
        };
      }

      const allocRow = db
        .prepare(
          `SELECT COALESCE(SUM(portions_requested), 0) AS allocated
           FROM reservations
           WHERE donation_id = ? AND status IN ('reserved', 'picked_up', 'completed')`,
        )
        .get(donation_id) as { allocated: number };

      const remaining = Number(donation.portions) - allocRow.allocated;
      if (requested > remaining) {
        return {
          status: 409,
          error: `Only ${Math.max(0, remaining)} portion(s) remain.`,
        };
      }

      const reservationId = crypto.randomUUID();
      const plainCode = generatePickupCode();
      const hmac = computePickupCodeHmac(plainCode, secrets.pickupCodePepper);
      const ciphertext = encryptPickupCode(plainCode, secrets.pickupCodeEncKey);
      const expiresAt = String(donation.pickup_end);

      db.prepare(
        `INSERT INTO reservations (
          id, donation_id, organization_id, portions_requested, status,
          pickup_code_hmac, pickup_code_ciphertext, pickup_code_expires_at,
          pickup_attempts, locked_at, picked_up_at, completed_at,
          org_acknowledged_at, donor_acknowledged_at, created_at
        ) VALUES (?, ?, ?, ?, 'reserved', ?, ?, ?, 0, NULL, NULL, NULL, ?, NULL, ?)`,
      ).run(
        reservationId,
        donation_id,
        caller.id,
        requested,
        hmac,
        ciphertext,
        expiresAt,
        nowIso,
        nowIso,
      );

      db.prepare(
        `INSERT INTO pickup_events (id, reservation_id, actor_id, event_type, detail, created_at)
         VALUES (?, ?, ?, 'code_issued', ?, ?)`,
      ).run(
        crypto.randomUUID(),
        reservationId,
        caller.id,
        `Pickup code issued for ${caller.name} (${requested} portions)`,
        nowIso,
      );

      recalculateDonationStatus(db, donation_id);

      return {
        status: 201,
        reservation: {
          id: reservationId,
          donation_id,
          organization_id: caller.id,
          portions_requested: requested,
          status: 'reserved',
          pickup_code_expires_at: expiresAt,
          pickup_attempts: 0,
          locked_at: null,
          picked_up_at: null,
          completed_at: null,
          org_acknowledged_at: nowIso,
          donor_acknowledged_at: null,
          created_at: nowIso,
          pickup_code: plainCode,
        },
      };
    });

    const outcome = tx.immediate();
    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.status(201).json({ reservation: outcome.reservation });
  });

  app.get(
    '/api/reservations/:id/pickup-code',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const caller = req.authUser!;
      if (caller.role !== 'organization') {
        res.status(403).json({
          error: 'Only the reserving organization can view pickup codes.',
        });
        return;
      }

      const row = db
        .prepare(
          `SELECT id, organization_id, status, pickup_code_ciphertext,
                  pickup_code_expires_at, pickup_attempts, locked_at
           FROM reservations
           WHERE id = ?`,
        )
        .get(req.params.id) as
        | {
            id: string;
            organization_id: string;
            status: string;
            pickup_code_ciphertext: string;
            pickup_code_expires_at: string;
            pickup_attempts: number;
            locked_at: string | null;
          }
        | undefined;

      if (!row || row.organization_id !== caller.id) {
        res.status(404).json({ error: 'Reservation not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const isLocked = Boolean(row.locked_at) || row.pickup_attempts >= 5;
      const isInactive =
        row.status === 'expired' ||
        row.status === 'cancelled' ||
        row.status === 'completed' ||
        row.pickup_code_expires_at <= nowIso;

      if (isLocked || isInactive) {
        res.json({
          masked: true,
          pickup_code: null,
          status: row.status,
          locked: isLocked,
          attempts_left: Math.max(0, 5 - row.pickup_attempts),
        });
        return;
      }

      const plainCode = decryptPickupCode(
        row.pickup_code_ciphertext,
        secrets.pickupCodeEncKey,
      );
      res.json({
        masked: false,
        pickup_code: plainCode,
        status: row.status,
        locked: false,
        attempts_left: Math.max(0, 5 - row.pickup_attempts),
      });
    },
  );

  app.post(
    '/api/reservations/:id/verify-code',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const caller = req.authUser!;
      if (caller.role !== 'donor') {
        res.status(403).json({ error: 'Only the owning donor can verify pickup codes.' });
        return;
      }

      // 10/min sliding window per user AND per IP
      const nowMs = Date.now();
      const userRl = checkSlidingRateLimit(`verify:user:${caller.id}`, nowMs);
      const ipRl = checkSlidingRateLimit(`verify:ip:${req.ip || 'unknown'}`, nowMs);
      if (!userRl.allowed || !ipRl.allowed) {
        const retryAfter = Math.max(
          userRl.retryAfterSeconds,
          ipRl.retryAfterSeconds,
        );
        res.setHeader('Retry-After', String(retryAfter));
        res.status(429).json({
          error: `Too many verification attempts. Retry in ${retryAfter}s.`,
          retry_after_seconds: retryAfter,
        });
        return;
      }

      const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      if (!rawCode) {
        res.status(400).json({ error: 'Enter the 6-character pickup code.' });
        return;
      }

      const reservationId = req.params.id;
      const outcome = await withReservationLock(reservationId, () => {
        const tx = db.transaction(() => {
          const currentNowIso = new Date().toISOString();
          const row = db
            .prepare(
              `SELECT r.*, d.donor_id, o.name AS organization_name
               FROM reservations r
               JOIN donations d ON d.id = r.donation_id
               JOIN organizations o ON o.id = r.organization_id
               WHERE r.id = ?`,
            )
            .get(reservationId) as Record<string, unknown> | undefined;

          if (!row) {
            return { status: 404, error: 'Reservation not found.' };
          }
          if (row.donor_id !== caller.id) {
            return {
              status: 403,
              error: 'You do not own the donation for this reservation.',
            };
          }

          const attempts = Number(row.pickup_attempts);
          if (row.locked_at || attempts >= 5) {
            return {
              status: 423,
              error: 'Reservation is locked after 5 wrong attempts.',
              attempts_left: 0,
              locked: true,
            };
          }
          if (row.status !== 'reserved') {
            return {
              status: 409,
              error: `Cannot verify code when reservation status is "${row.status}".`,
            };
          }
          if (String(row.pickup_code_expires_at) <= currentNowIso) {
            return {
              status: 409,
              error: 'Pickup code has expired.',
            };
          }

          const matched = verifyPickupCodeHmac(
            rawCode,
            String(row.pickup_code_hmac),
            secrets.pickupCodePepper,
          );

          if (matched) {
            db.prepare(
              `UPDATE reservations SET status = 'picked_up', picked_up_at = ? WHERE id = ?`,
            ).run(currentNowIso, reservationId);
            db.prepare(
              `INSERT INTO pickup_events (id, reservation_id, actor_id, event_type, detail, created_at)
               VALUES (?, ?, ?, 'code_verify_success', ?, ?)`,
            ).run(
              crypto.randomUUID(),
              reservationId,
              caller.id,
              `Pickup code verified for ${row.organization_name}`,
              currentNowIso,
            );
            return {
              status: 200,
              ok: true,
              message: 'Pickup code verified! Confirm handover to complete.',
              attempts_left: 5 - attempts,
              locked: false,
            };
          }

          const nextAttempts = attempts + 1;
          const attemptsLeft = Math.max(0, 5 - nextAttempts);
          const lockedNow = nextAttempts >= 5;

          db.prepare(
            `UPDATE reservations
             SET pickup_attempts = ?, locked_at = ?
             WHERE id = ?`,
          ).run(nextAttempts, lockedNow ? currentNowIso : null, reservationId);

          db.prepare(
            `INSERT INTO pickup_events (id, reservation_id, actor_id, event_type, detail, created_at)
             VALUES (?, ?, ?, 'code_verify_failed', ?, ?)`,
          ).run(
            crypto.randomUUID(),
            reservationId,
            caller.id,
            `Wrong code attempt ${nextAttempts}/5 (${attemptsLeft} left)`,
            currentNowIso,
          );

          if (lockedNow) {
            db.prepare(
              `INSERT INTO pickup_events (id, reservation_id, actor_id, event_type, detail, created_at)
               VALUES (?, ?, ?, 'reservation_locked', 'Reservation locked after 5 wrong attempts', ?)`,
            ).run(crypto.randomUUID(), reservationId, caller.id, currentNowIso);
          }

          return {
            status: lockedNow ? 423 : 400,
            error: lockedNow
              ? 'Locked after 5 wrong attempts. Verification disabled.'
              : `Wrong code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left`,
            attempts_left: attemptsLeft,
            locked: lockedNow,
          };
        });

        return tx.immediate();
      });

      if ('error' in outcome) {
        res.status(outcome.status).json({
          error: outcome.error,
          attempts_left: outcome.attempts_left,
          locked: outcome.locked,
        });
        return;
      }

      res.json(outcome);
    },
  );

  app.post(
    '/api/reservations/:id/complete',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const caller = req.authUser!;
      if (caller.role !== 'donor') {
        res.status(403).json({ error: 'Only the owning donor can confirm handover.' });
        return;
      }
      if (req.body?.donor_acknowledged !== true) {
        res.status(400).json({
          error: 'Please check the donor handover acknowledgement box.',
        });
        return;
      }

      const reservationId = req.params.id;
      const tx = db.transaction(() => {
        const nowIso = new Date().toISOString();
        const row = db
          .prepare(
            `SELECT r.*, d.donor_id, o.name AS organization_name
             FROM reservations r
             JOIN donations d ON d.id = r.donation_id
             JOIN organizations o ON o.id = r.organization_id
             WHERE r.id = ?`,
          )
          .get(reservationId) as Record<string, unknown> | undefined;

        if (!row) {
          return { status: 404, error: 'Reservation not found.' };
        }
        if (row.donor_id !== caller.id) {
          return { status: 403, error: 'Donation ownership check failed.' };
        }
        // Valid transition check: strictly picked_up -> completed
        if (row.status !== 'picked_up') {
          return {
            status: 409,
            error: `Cannot complete handover from status "${row.status}". Verify pickup code first.`,
          };
        }

        db.prepare(
          `UPDATE reservations
           SET status = 'completed', completed_at = ?, donor_acknowledged_at = ?
           WHERE id = ?`,
        ).run(nowIso, nowIso, reservationId);

        db.prepare(
          `INSERT INTO pickup_events (id, reservation_id, actor_id, event_type, detail, created_at)
           VALUES (?, ?, ?, 'handover_completed', ?, ?)`,
        ).run(
          crypto.randomUUID(),
          reservationId,
          caller.id,
          `Handover confirmed for ${row.organization_name} (${row.portions_requested} portions)`,
          nowIso,
        );

        recalculateDonationStatus(db, String(row.donation_id));
        return { status: 200, message: 'Handover confirmed and reservation completed.' };
      });

      const outcome = tx.immediate();
      if ('error' in outcome) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ ok: true, message: outcome.message });
    },
  );

  app.post(
    '/api/reservations/:id/cancel',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const caller = req.authUser!;
      if (caller.role !== 'organization') {
        res.status(403).json({
          error: 'Only the owning organization can cancel a reservation.',
        });
        return;
      }

      const reservationId = req.params.id;
      const tx = db.transaction(() => {
        const nowIso = new Date().toISOString();
        const row = db
          .prepare(
            `SELECT r.*, d.pickup_end, d.status AS donation_status
             FROM reservations r
             JOIN donations d ON d.id = r.donation_id
             WHERE r.id = ?`,
          )
          .get(reservationId) as Record<string, unknown> | undefined;

        if (!row || row.organization_id !== caller.id) {
          return { status: 404, error: 'Reservation not found.' };
        }
        // Valid transition check: strictly reserved -> cancelled
        if (row.status !== 'reserved') {
          return {
            status: 409,
            error: `Cannot cancel reservation in status "${row.status}".`,
          };
        }
        if (
          row.donation_status === 'expired' ||
          String(row.pickup_end) <= nowIso
        ) {
          return {
            status: 409,
            error: 'Cannot cancel or restore portions after the pickup deadline.',
          };
        }

        db.prepare(`UPDATE reservations SET status = 'cancelled' WHERE id = ?`).run(
          reservationId,
        );
        db.prepare(
          `INSERT INTO pickup_events (id, reservation_id, actor_id, event_type, detail, created_at)
           VALUES (?, ?, ?, 'reservation_cancelled', ?, ?)`,
        ).run(
          crypto.randomUUID(),
          reservationId,
          caller.id,
          `${caller.name} cancelled ${row.portions_requested} portion(s); portions restored`,
          nowIso,
        );

        recalculateDonationStatus(db, String(row.donation_id));
        return {
          status: 200,
          message: 'Reservation cancelled and portions restored.',
        };
      });

      const outcome = tx.immediate();
      if ('error' in outcome) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json({ ok: true, message: outcome.message });
    },
  );

  // ---------------------------------------------------------------------------
  // PUBLIC PASSPORT & IMPACT ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/passport/:token', (req: Request, res: Response) => {
    const token = req.params.token?.trim();
    if (!token) {
      res.status(400).json({ error: 'Token is required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT d.food, d.food_category, d.diet_type, d.prepared_at, d.pickup_end,
                d.allergens, d.allergens_none_declared, d.status,
                u.canteen_name, u.name AS donor_name
         FROM donations d
         JOIN users u ON u.id = d.donor_id
         WHERE d.qr_token = ?`,
      )
      .get(token) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Food Passport not found.' });
      return;
    }

    // Strictly return non-PII passport fields only; never changes any status
    res.json({
      passport: {
        food: row.food,
        food_category: row.food_category,
        diet_type: row.diet_type,
        canteen_name: row.canteen_name || row.donor_name,
        prepared_at: row.prepared_at,
        pickup_end: row.pickup_end,
        allergens: row.allergens,
        allergens_none_declared: row.allergens_none_declared === 1,
        status: row.status,
      },
    });
  });

  app.get('/api/impact', (_req: Request, res: Response) => {
    const donatedRow = db
      .prepare('SELECT COALESCE(SUM(portions), 0) AS total FROM donations')
      .get() as { total: number };

    const collectedRow = db
      .prepare(
        `SELECT COALESCE(SUM(portions_requested), 0) AS total
         FROM reservations WHERE status IN ('picked_up', 'completed')`,
      )
      .get() as { total: number };

    const pendingRow = db
      .prepare(
        `SELECT COALESCE(SUM(portions_requested), 0) AS total
         FROM reservations WHERE status = 'reserved'`,
      )
      .get() as { total: number };

    const expiredResRow = db
      .prepare(
        `SELECT COALESCE(SUM(portions_requested), 0) AS total
         FROM reservations WHERE status = 'expired'`,
      )
      .get() as { total: number };

    const expiredUnreservedRow = db
      .prepare(
        `SELECT COALESCE(SUM(
           MAX(0, d.portions - COALESCE((
             SELECT SUM(r.portions_requested)
             FROM reservations r
             WHERE r.donation_id = d.id AND r.status IN ('reserved', 'picked_up', 'completed', 'expired')
           ), 0))
         ), 0) AS total
         FROM donations d
         WHERE d.status = 'expired'`,
      )
      .get() as { total: number };

    const partners = db
      .prepare(
        `SELECT o.id, o.name,
                COALESCE(SUM(CASE WHEN r.status IN ('picked_up', 'completed') THEN r.portions_requested ELSE 0 END), 0) AS collected_portions
         FROM organizations o
         LEFT JOIN reservations r ON r.organization_id = o.id
         WHERE o.verified = 1
         GROUP BY o.id, o.name
         ORDER BY collected_portions DESC, o.name ASC`,
      )
      .all() as { id: string; name: string; collected_portions: number }[];

    const verifiedPartners = partners.map((p) => ({
      ...p,
      reliability_percent: getOrgReliabilityPercent(p.id),
    }));

    res.json({
      donated: donatedRow.total,
      collected: collectedRow.total,
      pending: pendingRow.total,
      expired: expiredResRow.total + expiredUnreservedRow.total,
      verified_partners: verifiedPartners,
    });
  });

  // ---------------------------------------------------------------------------
  // ADMIN VERIFICATION ROUTE (Protected by ADMIN_TOKEN)
  // ---------------------------------------------------------------------------
  app.post('/api/admin/verify', (req: Request, res: Response) => {
    const tokenHeader = req.headers['x-admin-token'];
    if (
      typeof tokenHeader !== 'string' ||
      !constantTimeEquals(tokenHeader, secrets.adminToken)
    ) {
      res.status(403).json({ error: 'Invalid or missing admin token.' });
      return;
    }

    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    const verified = req.body?.verified === false ? 0 : 1;

    if (!email) {
      res.status(400).json({ error: 'email is required.' });
      return;
    }

    const user = db
      .prepare('SELECT id, role, name, email FROM users WHERE LOWER(email) = ?')
      .get(email) as
      | { id: string; role: string; name: string; email: string }
      | undefined;

    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (user.role !== 'organization') {
      res.status(400).json({ error: 'Target user is not an organization.' });
      return;
    }

    db.prepare('UPDATE organizations SET verified = ? WHERE id = ?').run(
      verified,
      user.id,
    );

    res.json({
      ok: true,
      organization: {
        id: user.id,
        name: user.name,
        email: user.email,
        verified: verified === 1,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC ASSETS
  // ---------------------------------------------------------------------------
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Food Donation Connect running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
