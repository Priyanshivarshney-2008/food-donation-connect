import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface ServerSecrets {
  jwtSecret: string;
  pickupCodePepper: string;
  pickupCodeEncKey: string;
  adminToken: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SECRETS_FILE = path.join(DATA_DIR, 'secrets.json');

function ensureRandomHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Loads server secrets from process.env; generates and persists missing ones
 * in gitignored data/secrets.json on first start without ever logging them.
 */
export function loadOrGenerateSecrets(): ServerSecrets {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  let persisted: Partial<ServerSecrets> = {};
  if (fs.existsSync(SECRETS_FILE)) {
    try {
      const raw = fs.readFileSync(SECRETS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ServerSecrets>;
      if (parsed && typeof parsed === 'object') {
        persisted = parsed;
      }
    } catch {
      persisted = {};
    }
  }

  let dirty = false;

  const envOrStore = (
    envVal: string | undefined,
    storedVal: string | undefined,
    assign: (val: string) => void,
  ): string => {
    const fromEnv = envVal?.trim();
    if (fromEnv) return fromEnv;
    const fromFile = storedVal?.trim();
    if (fromFile) return fromFile;
    const generated = ensureRandomHex(32);
    assign(generated);
    dirty = true;
    return generated;
  };

  const jwtSecret = envOrStore(process.env.JWT_SECRET, persisted.jwtSecret, (v) => {
    persisted.jwtSecret = v;
  });
  const pickupCodePepper = envOrStore(
    process.env.PICKUP_CODE_PEPPER,
    persisted.pickupCodePepper,
    (v) => {
      persisted.pickupCodePepper = v;
    },
  );
  const pickupCodeEncKey = envOrStore(
    process.env.PICKUP_CODE_ENC_KEY,
    persisted.pickupCodeEncKey,
    (v) => {
      persisted.pickupCodeEncKey = v;
    },
  );
  const adminToken = envOrStore(process.env.ADMIN_TOKEN, persisted.adminToken, (v) => {
    persisted.adminToken = v;
  });

  if (dirty) {
    fs.writeFileSync(SECRETS_FILE, JSON.stringify(persisted, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  }

  return {
    jwtSecret,
    pickupCodePepper,
    pickupCodeEncKey,
    adminToken,
  };
}
