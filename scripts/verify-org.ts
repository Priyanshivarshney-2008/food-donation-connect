import { openDatabase } from '../server/db.ts';

const args = process.argv.slice(2);
const unverify = args.includes('--unverify');
const email = args.find((a) => !a.startsWith('--'))?.trim().toLowerCase();

if (!email) {
  console.error('Usage: npm run verify-org -- <organization-email> [--unverify]');
  process.exit(1);
}

const db = openDatabase();
const user = db
  .prepare('SELECT id, email, role, name FROM users WHERE LOWER(email) = ?')
  .get(email) as
  | { id: string; email: string; role: string; name: string }
  | undefined;

if (!user) {
  console.error(`No user found with email: ${email}`);
  process.exit(1);
}

if (user.role !== 'organization') {
  console.error(`User ${email} has role "${user.role}" (only organizations can be verified).`);
  process.exit(1);
}

const nextVerified = unverify ? 0 : 1;
db.prepare('UPDATE organizations SET verified = ? WHERE id = ?').run(
  nextVerified,
  user.id,
);

console.log(
  `Organization "${user.name}" (${user.email}) is now ${nextVerified === 1 ? 'VERIFIED' : 'UNVERIFIED'}.`,
);
