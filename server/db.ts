import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateFoodHandlingCheck } from '../src/utils/foodHandlingCheck.ts';
import {
  computePickupCodeHmac,
  encryptPickupCode,
  generatePickupCode,
  generateQrToken,
} from './crypto.ts';
import type { ServerSecrets } from './secrets.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'food_donation.db');
const SCHEMA_PATH = path.resolve(process.cwd(), 'server', 'schema.sql');

export function openDatabase(): Database.Database {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  return db;
}

export const DEMO_ACCOUNTS = [
  {
    role: 'donor' as const,
    email: 'canteen@gla.demo',
    password: 'DemoDonor!2026',
    name: 'Ramesh Sharma',
    canteen_name: 'GLA Central Canteen',
    donor_type: 'canteen' as const,
    phone: '+91-98000-00001',
    verified: null,
  },
  {
    role: 'organization' as const,
    email: 'asha@ngo.demo',
    password: 'DemoOrgA!2026',
    name: 'Asha Welfare Foundation',
    canteen_name: null,
    donor_type: null,
    phone: '+91-98000-00002',
    verified: true,
  },
  {
    role: 'organization' as const,
    email: 'mathura@ngo.demo',
    password: 'DemoOrgB!2026',
    name: 'Mathura Community Kitchen',
    canteen_name: null,
    donor_type: null,
    phone: '+91-98000-00003',
    verified: true,
  },
  {
    role: 'organization' as const,
    email: 'seva@ngo.demo',
    password: 'DemoOrgUnv!2026',
    name: 'Seva Youth Volunteers',
    canteen_name: null,
    donor_type: null,
    phone: '+91-98000-00004',
    verified: false,
  },
];

export function recalculateDonationStatus(
  db: Database.Database,
  donationId: string,
): void {
  const donation = db
    .prepare('SELECT id, portions, status, pickup_end FROM donations WHERE id = ?')
    .get(donationId) as
    | { id: string; portions: number; status: string; pickup_end: string }
    | undefined;
  if (!donation) return;
  if (donation.status === 'expired' || donation.status === 'completed') return;

  const stats = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status IN ('reserved', 'picked_up', 'completed') THEN portions_requested ELSE 0 END), 0) AS allocated,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_cnt,
        COALESCE(SUM(CASE WHEN status IN ('reserved', 'picked_up') THEN 1 ELSE 0 END), 0) AS open_cnt
      FROM reservations
      WHERE donation_id = ?`,
    )
    .get(donationId) as { allocated: number; completed_cnt: number; open_cnt: number };

  let nextStatus = 'available';
  if (stats.allocated >= donation.portions) {
    if (stats.open_cnt === 0 && stats.completed_cnt > 0) {
      nextStatus = 'completed';
    } else {
      nextStatus = 'fully_reserved';
    }
  } else if (stats.allocated > 0) {
    nextStatus = 'partially_reserved';
  }

  db.prepare('UPDATE donations SET status = ? WHERE id = ?').run(
    nextStatus,
    donationId,
  );
}

/**
 * Marks past-deadline donations expired and their reserved reservations expired;
 * if remaining reservations are all picked_up/completed and none pending,
 * donation becomes completed (completed beats expired).
 */
export function runExpirySweep(
  db: Database.Database,
  nowMs = Date.now(),
): { expiredDonations: number; completedDonations: number; expiredReservations: number } {
  const nowIso = new Date(nowMs).toISOString();

  const tx = db.transaction(() => {
    const staleDonations = db
      .prepare(
        `SELECT id FROM donations
         WHERE status IN ('available', 'partially_reserved', 'fully_reserved')
           AND pickup_end <= ?`,
      )
      .all(nowIso) as { id: string }[];

    let expiredDonations = 0;
    let completedDonations = 0;
    let expiredReservations = 0;

    for (const d of staleDonations) {
      const staleReserved = db
        .prepare(
          `SELECT id, organization_id FROM reservations
           WHERE donation_id = ? AND status = 'reserved'`,
        )
        .all(d.id) as { id: string; organization_id: string }[];

      for (const r of staleReserved) {
        db.prepare(`UPDATE reservations SET status = 'expired' WHERE id = ?`).run(
          r.id,
        );
        db.prepare(
          `INSERT INTO pickup_events (id, reservation_id, actor_id, event_type, detail, created_at)
           VALUES (?, ?, ?, 'reservation_expired', 'Reservation expired past pickup deadline', ?)`,
        ).run(crypto.randomUUID(), r.id, r.organization_id, nowIso);
        expiredReservations++;
      }

      const summary = db
        .prepare(
          `SELECT
            COALESCE(SUM(CASE WHEN status IN ('picked_up', 'completed') THEN 1 ELSE 0 END), 0) AS fulfilled_cnt,
            COALESCE(SUM(CASE WHEN status = 'reserved' THEN 1 ELSE 0 END), 0) AS reserved_cnt,
            COALESCE(SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END), 0) AS expired_cnt
          FROM reservations
          WHERE donation_id = ?`,
        )
        .get(d.id) as {
        fulfilled_cnt: number;
        reserved_cnt: number;
        expired_cnt: number;
      };

      const nextStatus =
        summary.fulfilled_cnt > 0 &&
        summary.reserved_cnt === 0 &&
        summary.expired_cnt === 0
          ? 'completed'
          : 'expired';

      db.prepare('UPDATE donations SET status = ? WHERE id = ?').run(
        nextStatus,
        d.id,
      );
      if (nextStatus === 'completed') completedDonations++;
      else expiredDonations++;
    }

    return { expiredDonations, completedDonations, expiredReservations };
  });

  return tx();
}

export function seedIfEmpty(db: Database.Database, secrets: ServerSecrets): void {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as {
    cnt: number;
  };
  if (row.cnt > 0) return;

  const baseNow = Date.now();
  const minsAgo = (m: number) => new Date(baseNow - m * 60_000).toISOString();
  const minsAhead = (m: number) => new Date(baseNow + m * 60_000).toISOString();

  const tx = db.transaction(() => {
    const ids: Record<string, string> = {};

    for (const acc of DEMO_ACCOUNTS) {
      const id = crypto.randomUUID();
      ids[acc.email] = id;
      const hash = bcrypt.hashSync(acc.password, 10);
      db.prepare(
        `INSERT INTO users (id, email, password_hash, role, name, phone, canteen_name, donor_type, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        acc.email,
        hash,
        acc.role,
        acc.name,
        acc.phone,
        acc.canteen_name,
        acc.donor_type,
        minsAgo(1440),
      );

      if (acc.role === 'organization') {
        db.prepare(
          `INSERT INTO organizations (id, name, verified, created_at)
           VALUES (?, ?, ?, ?)`,
        ).run(id, acc.name, acc.verified ? 1 : 0, minsAgo(1440));
      }
    }

    const donorId = ids['canteen@gla.demo'];
    const orgAId = ids['asha@ngo.demo'];
    const orgBId = ids['mathura@ngo.demo'];

    // Donation A: 20 portions, pickup +2h, Org A 8 & Org B 7 reserved (5 remaining)
    const donAId = crypto.randomUUID();
    const donAPrep = minsAgo(30);
    const donAEnd = minsAhead(120);
    const donACreated = minsAgo(25);
    const donAFhc = evaluateFoodHandlingCheck(
      {
        food_category: 'cooked_meals_curries',
        prepared_at: donAPrep,
        pickup_end: donAEnd,
        storage_condition: 'refrigerated',
        room_temp_minutes: 15,
        kept_continuously_cold: true,
        ambient_temp_c: null,
        allergens: 'Ghee (Dairy), Cashews',
        allergens_none_declared: false,
        handling_notes:
          'Unserved lunch batch portioned into covered stainless steel trays.',
      },
      new Date(donACreated).getTime(),
    );

    db.prepare(
      `INSERT INTO donations (
        id, donor_id, food, food_category, diet_type, portions, prepared_at, pickup_end,
        allergens, allergens_none_declared, photo_url, storage_condition, room_temp_minutes,
        ambient_temp_c, kept_continuously_cold, handling_notes, safety_result, safety_warnings,
        responsibility_acknowledged, status, qr_token, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    ).run(
      donAId,
      donorId,
      'Vegetable Pulao & Dal Tadka Meal Trays',
      'cooked_meals_curries',
      'veg',
      20,
      donAPrep,
      donAEnd,
      'Ghee (Dairy), Cashews',
      0,
      null,
      'refrigerated',
      15,
      null,
      1,
      'Unserved lunch batch portioned into covered stainless steel trays.',
      donAFhc.result,
      JSON.stringify(donAFhc.warnings),
      'partially_reserved',
      generateQrToken(),
      donACreated,
    );

    // Donation B: 15 portions, available, pickup +90m
    const donBId = crypto.randomUUID();
    const donBPrep = minsAgo(20);
    const donBEnd = minsAhead(90);
    const donBCreated = minsAgo(15);
    const donBFhc = evaluateFoodHandlingCheck(
      {
        food_category: 'rice_breads_bakery',
        prepared_at: donBPrep,
        pickup_end: donBEnd,
        storage_condition: 'room_temperature',
        room_temp_minutes: 25,
        kept_continuously_cold: null,
        ambient_temp_c: 27.0,
        allergens: 'Wheat (Gluten)',
        allergens_none_declared: false,
        handling_notes: 'Freshly packed in insulated foil-lined containers.',
      },
      new Date(donBCreated).getTime(),
    );

    db.prepare(
      `INSERT INTO donations (
        id, donor_id, food, food_category, diet_type, portions, prepared_at, pickup_end,
        allergens, allergens_none_declared, photo_url, storage_condition, room_temp_minutes,
        ambient_temp_c, kept_continuously_cold, handling_notes, safety_result, safety_warnings,
        responsibility_acknowledged, status, qr_token, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    ).run(
      donBId,
      donorId,
      'Whole Wheat Rotis & Mixed Vegetable Sabzi',
      'rice_breads_bakery',
      'jain',
      15,
      donBPrep,
      donBEnd,
      'Wheat (Gluten)',
      0,
      null,
      'room_temperature',
      25,
      27.0,
      null,
      'Freshly packed in insulated foil-lined containers.',
      donBFhc.result,
      JSON.stringify(donBFhc.warnings),
      'available',
      generateQrToken(),
      donBCreated,
    );

    // Seed Org A (8) and Org B (7) reservations on Donation A with encrypted + HMAC pickup codes
    for (const item of [
      { orgId: orgAId, orgName: 'Asha Welfare Foundation', portions: 8, ago: 18 },
      { orgId: orgBId, orgName: 'Mathura Community Kitchen', portions: 7, ago: 10 },
    ]) {
      const resId = crypto.randomUUID();
      const plainCode = generatePickupCode();
      const hmac = computePickupCodeHmac(plainCode, secrets.pickupCodePepper);
      const cipher = encryptPickupCode(plainCode, secrets.pickupCodeEncKey);
      const createdIso = minsAgo(item.ago);

      db.prepare(
        `INSERT INTO reservations (
          id, donation_id, organization_id, portions_requested, status,
          pickup_code_hmac, pickup_code_ciphertext, pickup_code_expires_at,
          pickup_attempts, locked_at, picked_up_at, completed_at,
          org_acknowledged_at, donor_acknowledged_at, created_at
        ) VALUES (?, ?, ?, ?, 'reserved', ?, ?, ?, 0, NULL, NULL, NULL, ?, NULL, ?)`,
      ).run(
        resId,
        donAId,
        item.orgId,
        item.portions,
        hmac,
        cipher,
        donAEnd,
        createdIso,
        createdIso,
      );

      db.prepare(
        `INSERT INTO pickup_events (id, reservation_id, actor_id, event_type, detail, created_at)
         VALUES (?, ?, ?, 'code_issued', ?, ?)`,
      ).run(
        crypto.randomUUID(),
        resId,
        item.orgId,
        `Pickup code issued for ${item.orgName} (${item.portions} portions)`,
        createdIso,
      );
    }
  });

  tx();
}
