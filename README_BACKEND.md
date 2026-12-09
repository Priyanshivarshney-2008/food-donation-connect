# Food Donation Connect — Backend Architecture & Operations (Stage 3)

This project runs a single-command **Express + SQLite** backend (`server.ts`) paired with the Vite React frontend on port `3000`. No external database or authentication service is required.

---

## 1. Quick Start (Single-Command)

### Development (Express API + Vite Middleware)
```bash
npm install
npm run dev
```
Runs `tsx server.ts` on `http://localhost:3000`, mounts Vite dev middleware, initializes `data/secrets.json` (if missing), creates `data/food_donation.db`, runs `server/schema.sql`, and seeds baseline demo records if the `users` table is empty.

### Production Build & Start
```bash
npm run build
npm start
```
`npm run build` outputs the frontend bundle to `dist/`, and `npm start` launches `NODE_ENV=production tsx server.ts` serving both `/api/*` and the static `dist/` SPA on port `3000`.

---

## 2. Database, Schema & Persistence

- **Engine:** SQLite (`better-sqlite3`, WAL mode, `PRAGMA foreign_keys = ON`).
- **Location:** `data/food_donation.db` (created automatically on first boot).
- **Schema:** `server/schema.sql` defines `users`, `organizations`, `donations`, `reservations`, `pickup_events`, and `recipient_requests`, including `CHECK (portions > 0)`, `CHECK (portions_requested > 0)`, `CHECK (pickup_end > prepared_at)`, `CHECK (pickup_attempts >= 0 AND pickup_attempts <= 5)`, and the partial unique index `idx_res_active_org` preventing duplicate active reservations per organization per donation.

### Cloud Run / Ephemeral Filesystem Notice
Both `data/food_donation.db` and `data/secrets.json` live under local `data/`. On ephemeral container platforms (such as Cloud Run without a persistent volume mount), container restarts or redeployments reset `data/` back to an empty directory and re-seed initial demo data on boot. Set `JWT_SECRET`, `PICKUP_CODE_PEPPER`, `PICKUP_CODE_ENC_KEY`, and `ADMIN_TOKEN` via environment variables in production, and back `data/` with persistent disk storage if cross-deploy state retention is needed.

---

## 3. Secrets & Pickup-Code Security

- **Auto-generated Secrets:** If `JWT_SECRET`, `PICKUP_CODE_PEPPER`, `PICKUP_CODE_ENC_KEY`, or `ADMIN_TOKEN` are unset in `process.env`, `server/secrets.ts` generates cryptographically random 32-byte hex strings on first boot and stores them in `data/secrets.json` (`0600` permissions, gitignored). Secrets are never sent to the frontend or logged.
- **Session Auth:** `bcryptjs` password hashing and `jsonwebtoken` (7-day expiry) returned via `Authorization: Bearer <token>`. The frontend stores the JWT in React memory only (not `localStorage`).
- **Pickup Codes:** 6-character CSPRNG uppercase alphanumeric codes (`server/crypto.ts`):
  - Stored hashed with **HMAC-SHA256** (`pickup_code_hmac` using `PICKUP_CODE_PEPPER`) and verified via `crypto.timingSafeEqual`.
  - Encrypted at rest with **AES-256-GCM** (`pickup_code_ciphertext` using `PICKUP_CODE_ENC_KEY`) so only the owning organization can decrypt it via `GET /api/reservations/:id/pickup-code` while status is `reserved` or `picked_up`.
  - `POST /api/reservations/:id/verify-code` enforces a **10 requests/minute** sliding rate limit per user and per IP (`429` + `Retry-After`), serializes per-reservation checks via mutex + immediate SQLite transaction, and locks the reservation after **5 failed attempts** (`locked_at`).

---

## 4. Organization Verification

New organization sign-ups start with `organizations.verified = 0` (`"Verification pending"`) and receive HTTP `403` when attempting to reserve food.

### Option A: CLI Script (Recommended)
```bash
# Verify an organization
npm run verify-org -- org@example.org

# Revoke verification
npm run verify-org -- org@example.org --unverify
```

### Option B: Admin API Endpoint
Send `POST /api/admin/verify` with the `x-admin-token` header matching `ADMIN_TOKEN` (from `process.env.ADMIN_TOKEN` or `data/secrets.json`):
```bash
curl -X POST http://localhost:3000/api/admin/verify \
  -H "Content-Type: application/json" \
  -H "x-admin-token: <ADMIN_TOKEN>" \
  -d '{"email":"org@example.org","verified":true}'
```

---

## 5. Seeded Demo Accounts (When `users` Table Is Empty)

| Role | Name | Email | DEMO Password | Verified |
| --- | --- | --- | --- | --- |
| Donor | GLA Central Canteen | `canteen@gla.demo` | `DemoDonor!2026` | N/A |
| Organization | Asha Welfare Foundation | `asha@ngo.demo` | `DemoOrgA!2026` | `1` (Verified) |
| Organization | Mathura Community Kitchen | `mathura@ngo.demo` | `DemoOrgB!2026` | `1` (Verified) |
| Organization | Seva Youth Volunteers | `seva@ngo.demo` | `DemoOrgUnv!2026` | `0` (Unverified) |

Initial donations seeded alongside those accounts:
- **Donation A:** Steamed Rice & Yellow Dal Tadka (20 portions, `+2h` pickup deadline; Asha holds 8, Mathura holds 7, 5 remaining).
- **Donation B:** Mixed Vegetable Pulao & Raita (15 portions, `+90m` pickup deadline; 15 remaining).

---

## 6. Real vs. Mock Components

- **Real (Express + SQLite):** Registration, login, JWT sessions, organization verification gate, donation publishing with server-side FHC-01..FHC-08 validation, reservations, AES-256-GCM pickup code decryption, HMAC verification with rate limiting & 5-attempt lockout, handover completion, cancellation portion restoration, deadline expiry sweeps, `/api/passport/:token`, and `/api/impact`.
- **Mock UI Features (Clearly Labelled):** The floating **Mock Assistant (not real AI)** widget (`src/components/DemoAssistant.tsx`) and optional **Photo-to-Listing** sample autofill helper on Offer Food use deterministic local helper data rather than live AI APIs.
