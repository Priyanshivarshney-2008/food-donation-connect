PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('donor', 'organization')),
  name TEXT NOT NULL,
  phone TEXT,
  canteen_name TEXT,
  donor_type TEXT CHECK (donor_type IS NULL OR donor_type IN ('canteen', 'restaurant', 'hotel', 'event', 'other')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY,
  donor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  food TEXT NOT NULL,
  food_category TEXT NOT NULL CHECK (food_category IN (
    'cooked_meals_curries',
    'rice_breads_bakery',
    'dairy_sweets',
    'fruits_salads',
    'snacks_dry_packaged',
    'beverages',
    'other'
  )),
  diet_type TEXT NOT NULL CHECK (diet_type IN ('veg', 'non_veg', 'jain', 'other')),
  portions INTEGER NOT NULL CHECK (portions > 0),
  prepared_at TEXT NOT NULL,
  pickup_end TEXT NOT NULL,
  allergens TEXT,
  allergens_none_declared INTEGER NOT NULL DEFAULT 0 CHECK (allergens_none_declared IN (0, 1)),
  photo_url TEXT,
  storage_condition TEXT NOT NULL CHECK (storage_condition IN ('refrigerated', 'room_temperature', 'other', 'unknown')),
  room_temp_minutes INTEGER CHECK (room_temp_minutes IS NULL OR room_temp_minutes >= 0),
  ambient_temp_c REAL,
  kept_continuously_cold INTEGER CHECK (kept_continuously_cold IS NULL OR kept_continuously_cold IN (0, 1)),
  handling_notes TEXT,
  safety_result TEXT NOT NULL CHECK (safety_result IN ('no_warning', 'review_required', 'hold')),
  safety_warnings TEXT NOT NULL DEFAULT '[]',
  responsibility_acknowledged INTEGER NOT NULL CHECK (responsibility_acknowledged = 1),
  status TEXT NOT NULL CHECK (status IN ('available', 'partially_reserved', 'fully_reserved', 'completed', 'expired')),
  qr_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  CHECK (pickup_end > prepared_at)
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  donation_id TEXT NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  portions_requested INTEGER NOT NULL CHECK (portions_requested > 0),
  status TEXT NOT NULL CHECK (status IN ('reserved', 'picked_up', 'completed', 'cancelled', 'expired')),
  pickup_code_hmac TEXT NOT NULL,
  pickup_code_ciphertext TEXT NOT NULL,
  pickup_code_expires_at TEXT NOT NULL,
  pickup_attempts INTEGER NOT NULL DEFAULT 0 CHECK (pickup_attempts >= 0 AND pickup_attempts <= 5),
  locked_at TEXT,
  picked_up_at TEXT,
  completed_at TEXT,
  org_acknowledged_at TEXT NOT NULL,
  donor_acknowledged_at TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reservations_active_unique
  ON reservations(donation_id, organization_id)
  WHERE status IN ('reserved', 'picked_up', 'completed');

CREATE TABLE IF NOT EXISTS pickup_events (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recipient_requests (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  food_category TEXT NOT NULL,
  diet_type TEXT NOT NULL,
  portions_required INTEGER NOT NULL CHECK (portions_required > 0),
  needed_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
);
