// Adds the starting categories. With --demo it also adds sample students and items for trying things out.
//   npm run db:seed            (safe everywhere, can be run again)
//   npm run db:seed -- --demo  (development only)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { config } from '../src/config';
import { db } from '../src/db';
import { findSwapMatches } from '../src/lib/matcher';
import { savePhoto } from '../src/lib/storage';

const CATEGORIES = [
  ['Books & Stationery', 'books', '📚'],
  ['Electronics', 'electronics', '💻'],
  ['Clothes & Shoes', 'clothes', '👕'],
  ['Kitchen', 'kitchen', '🍳'],
  ['Hostel & Room', 'hostel', '🛏️'],
  ['Sports & Outdoors', 'sports', '🚲'],
  ['Bags & Accessories', 'bags', '🎒'],
  ['Others', 'others', '📦'],
] as const;

for (const [sort, [name, slug, icon]] of CATEGORIES.entries()) {
  await db.category.upsert({ where: { slug }, create: { name, slug, icon, sort }, update: {} });
}
console.log('Categories are ready.');

type Demo = {
  owner: number; title: string; category: string; condition: 'LIKE_NEW' | 'GOOD' | 'FAIR'; photo: string; description: string;
  price?: number; wants?: [category: string, item?: string];
};

const DEMO_PASSWORD = 'putra12345';
const STUDENTS = [
  ['Aina Sofea', 'aina', 'Computer Science and Information Technology'],
  ['Lim Wei Jie', 'weijie', 'Engineering'],
  ['Arjun Nair', 'arjun', 'Agriculture'],
  ['Farah Nadia', 'farah', 'Modern Languages and Communication'],
] as const;
const ITEMS: Demo[] = [
  { owner: 0, title: 'Air Fryer (3.5L)', category: 'kitchen', condition: 'LIKE_NEW', photo: 'air-fryer', price: 90, description: 'Digital air fryer, used for one semester. Basket is non-stick and still spotless. Box included.' },
  { owner: 1, title: 'Mini Fridge (46L)', category: 'kitchen', condition: 'GOOD', photo: 'mini-fridge', price: 280, description: 'Compact fridge with small freezer compartment. Quiet enough for a hostel room. Self pick-up at Kolej 10.' },
  { owner: 3, title: 'Baju Kurung (Size M)', category: 'clothes', condition: 'LIKE_NEW', photo: 'baju-kurung', price: 60, description: 'Pink floral baju kurung with green kain, worn once for Hari Raya. Dry-cleaned.' },
  { owner: 2, title: 'White Sneakers (UK 7)', category: 'clothes', condition: 'GOOD', photo: 'sneakers', price: 85, description: 'Clean white casual sneakers, worn a few times to class. Comes with spare laces.' },
  { owner: 0, title: 'Programming Textbooks (C++ & Java)', category: 'books', condition: 'GOOD', photo: 'programming-books', price: 55, wants: ['bags', 'Backpack'], description: 'Two textbooks used for first-year programming courses. A few notes in pencil, easy to erase.' },
  { owner: 1, title: 'Scientific Calculator (Casio fx-991)', category: 'books', condition: 'LIKE_NEW', photo: 'calculator-fx991', price: 50, description: 'Exam-approved calculator with solar backup. Comes with cover and manual.' },
  { owner: 2, title: 'Foldable Study Table', category: 'hostel', condition: 'GOOD', photo: 'study-table', price: 60, description: 'Wooden foldable table, 100 x 50 cm. Sturdy enough for a laptop and books, folds flat for moving out.' },
  { owner: 3, title: 'Wireless Headphones', category: 'electronics', condition: 'GOOD', photo: 'headphones', price: 120, description: 'Over-ear Bluetooth headphones, around 20 hours of battery life. Great for studying in noisy hostels.' },
  { owner: 0, title: 'Rice Cooker (1L)', category: 'kitchen', condition: 'GOOD', photo: 'rice-cooker', wants: ['kitchen', 'Electric kettle'], description: 'Compact 1L rice cooker, enough for 2 to 3 people. Non-stick inner pot still in good shape.' },
  { owner: 3, title: 'Electric Kettle (1.7L)', category: 'kitchen', condition: 'LIKE_NEW', photo: 'kettle', wants: ['kitchen', 'Rice cooker or table fan'], description: 'Stainless steel kettle with auto shut-off. Bought for the hostel but my roommate already has one.' },
  { owner: 2, title: 'City Bicycle (26")', category: 'sports', condition: 'FAIR', photo: 'bicycle', price: 150, wants: ['electronics', 'Monitor'], description: 'Handy for getting between faculties and to KTM Serdang. Tyres replaced recently, some surface rust on the frame.' },
  { owner: 1, title: '24" Full HD Monitor', category: 'electronics', condition: 'GOOD', photo: 'monitor', wants: ['sports', 'Bicycle'], description: '24-inch 1080p monitor with HDMI cable. No dead pixels. Perfect as a second screen for coding or assignments.' },
  { owner: 3, title: 'Laptop Backpack', category: 'bags', condition: 'GOOD', photo: 'backpack', wants: ['books'], description: 'Fits a 15.6" laptop, padded compartment, water-resistant fabric. One small scuff on the bottom.' },
  { owner: 1, title: 'LED Desk Lamp', category: 'hostel', condition: 'LIKE_NEW', photo: 'desk-lamp', price: 25, wants: ['electronics', 'Extension plug or USB fan'], description: 'Adjustable arm, 3 brightness levels, USB powered. Great for late-night study sessions in the hostel.' },
];

if (process.argv.includes('--demo')) {
  if (config.isProduction) throw new Error('Demo accounts have a known password, so they are not allowed in production.');
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const people = [];
  for (const [name, login, faculty] of STUDENTS) {
    const email = `${login}@${config.emailDomain}`;
    people.push(await db.user.upsert({ where: { email }, create: { email, name, faculty, passwordHash, emailVerifiedAt: new Date() }, update: {} }));
  }
  await db.user.upsert({
    where: { email: 'admin@putramarket.local' },
    create: { email: 'admin@putramarket.local', name: 'Demo Admin', role: 'ADMIN', passwordHash, emailVerifiedAt: new Date() },
    update: {},
  });
  const category = new Map((await db.category.findMany()).map((row) => [row.slug, row.id]));
  for (const { owner, wants, photo, category: slug, ...item } of ITEMS) {
    const sellerId = people[owner]!.id;
    if (await db.listing.findFirst({ where: { sellerId, title: item.title } })) continue;
    const drawing = await readFile(path.join(import.meta.dirname, 'demo', `${photo}.svg`));
    const image = await savePhoto(await sharp(drawing, { density: 150 }).resize(900, 900, { fit: 'inside' }).png().toBuffer());
    const listing = await db.listing.create({
      data: {
        ...item, sellerId, images: [image], categoryId: category.get(slug)!,
        type: wants ? (item.price ? 'BOTH' : 'SWAP') : 'SELL',
        wantedCategoryId: wants ? category.get(wants[0]) : null,
        wantedItem: wants?.[1],
      },
    });
    await findSwapMatches(listing.id);
  }
  console.log(`Demo data is ready. Log in as aina@${config.emailDomain} (or weijie, arjun, farah) or admin@putramarket.local.`);
  console.log(`Password for all of them: ${DEMO_PASSWORD}`);
}
await db.$disconnect();
