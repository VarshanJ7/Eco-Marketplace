// Creates an administrator, or turns an existing account into one.
//   npm run make-admin -- someone@example.com "Their Name"
// The password is read from ADMIN_PASSWORD so that it does not stay in the terminal history file.
import bcrypt from 'bcryptjs';
import { db } from '../db';

const [email, name = 'Administrator'] = process.argv.slice(2);
const password = process.env.ADMIN_PASSWORD;
if (!email) {
  console.error('Usage: ADMIN_PASSWORD=... npm run make-admin -- email "Name"');
  process.exit(1);
}
const address = email.toLowerCase();
const existing = await db.user.findUnique({ where: { email: address } });
if (!existing && (!password || password.length < 10)) {
  console.error('Set ADMIN_PASSWORD to at least 10 characters for a new administrator.');
  process.exit(1);
}
await db.user.upsert({
  where: { email: address },
  create: { email: address, name, role: 'ADMIN', emailVerifiedAt: new Date(), passwordHash: await bcrypt.hash(password!, 12) },
  update: { role: 'ADMIN' },
});
console.log(`${address} is now an administrator.`);
await db.$disconnect();
