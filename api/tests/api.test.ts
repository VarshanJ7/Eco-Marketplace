import http from 'node:http';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { db } from '../src/db';
import { testOutbox } from '../src/lib/email';

type Agent = ReturnType<typeof request.agent>;
const PASSWORD = 'correct-horse';
let passwordHash: string;
let photo: string;
let category: Record<string, string>;

async function login(name: string, role: 'STUDENT' | 'ADMIN' = 'STUDENT') {
  const email = `${name.toLowerCase()}@student.upm.edu.my`;
  const user = await db.user.create({ data: { email, name, role, passwordHash, emailVerifiedAt: new Date() } });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  return { agent, id: user.id, email };
}

const listing = (over: object = {}) => ({
  title: 'Rice Cooker', description: 'Works well, small scratch.', categoryId: category.kitchen,
  condition: 'GOOD', type: 'SELL', price: 40, images: [photo], ...over,
});
const post = async (agent: Agent, over: object = {}) => {
  const res = await agent.post('/api/listings').send(listing(over));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as { id: string; matches: number };
};
const offer = async (agent: Agent, body: object) => {
  const res = await agent.post('/api/offers').send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.offer.id as string;
};
const notes = async (userId: string, type?: string) => db.notification.findMany({ where: { userId, type } });

beforeAll(async () => {
  passwordHash = await bcrypt.hash(PASSWORD, 4);
});
beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "User", "Category", "ActivityLog" CASCADE');
  testOutbox.length = 0;
  category = {};
  for (const name of ['kitchen', 'books', 'electronics']) {
    category[name] = (await db.category.create({ data: { name, slug: name } })).id;
  }
  photo = '/uploads/00000000-0000-0000-0000-000000000000.jpg';
});
afterAll(() => db.$disconnect());

describe('accounts', () => {
  const email = 'ali@student.upm.edu.my';
  const linkToken = () => testOutbox.at(-1)!.text.match(/token=([0-9a-f]+)/)![1]!;

  it('registers, verifies by email and logs in', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Ali', email: 'ALI@student.upm.edu.my', password: PASSWORD }).expect(201);
    const early = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
    expect(early.status).toBe(403);
    expect(early.body.fields.unverified).toBe('yes');

    const token = linkToken();
    const agent = request.agent(app);
    await agent.post('/api/auth/verify-email').send({ token }).expect(200);
    const me = await agent.get('/api/auth/me');
    expect(me.body.user.email).toBe(email);
    expect(JSON.stringify(me.body)).not.toContain('passwordHash');
    await request(app).post('/api/auth/verify-email').send({ token }).expect(400); // only works once
    await request(app).post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
    await request(app).post('/api/auth/login').send({ email, password: 'wrong-password' }).expect(401);
  });

  it.each(['ali@gmail.com', 'ali@student.upm.edu.my.evil.com', 'ali@xstudent.upm.edu.my', 'ali@upm.edu.my'])(
    'refuses %s', async (bad) => {
      await request(app).post('/api/auth/register').send({ name: 'Ali', email: bad, password: PASSWORD }).expect(422);
      expect(testOutbox).toHaveLength(0);
    },
  );

  it('lets the real owner take over an address someone else tried to register', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Thief', email, password: 'thief-password' });
    const oldToken = linkToken();
    await request(app).post('/api/auth/register').send({ name: 'Ali', email, password: PASSWORD }).expect(201);
    await request(app).post('/api/auth/verify-email').send({ token: oldToken }).expect(400);
    await request(app).post('/api/auth/verify-email').send({ token: linkToken() }).expect(200);
    await request(app).post('/api/auth/login').send({ email, password: 'thief-password' }).expect(401);
  });

  it('resets a password and signs out old logins', async () => {
    const ali = await login('Ali');
    await request(app).post('/api/auth/forgot-password').send({ email }).expect(200);
    await request(app).post('/api/auth/reset-password').send({ token: linkToken(), password: 'brand-new-pass' }).expect(200);
    expect((await ali.agent.get('/api/auth/me')).body.user).toBeNull();
    await request(app).post('/api/auth/login').send({ email, password: 'brand-new-pass' }).expect(200);
  });
});

describe('listings', () => {
  it('lets guests browse but not post', async () => {
    const ali = await login('Ali');
    const { id } = await post(ali.agent);
    expect((await request(app).get('/api/listings')).body.total).toBe(1);
    const detail = await request(app).get(`/api/listings/${id}`);
    expect(detail.body.listing.title).toBe('Rice Cooker');
    expect(JSON.stringify(detail.body)).not.toContain('@student');
    await request(app).post('/api/listings').send(listing()).expect(401);
    await request(app).post('/api/ai/listing').send({ imageUrl: photo }).expect(401);
  });

  it('searches, filters and sorts', async () => {
    const { agent } = await login('Ali');
    await post(agent, { title: 'Blue Kettle', price: 10 });
    await post(agent, { title: 'Red Kettle', price: 30, condition: 'FAIR' });
    await post(agent, { title: 'Java Book', categoryId: category.books, type: 'SWAP', price: null, wantedCategoryId: category.kitchen });
    const find = async (query: string) =>
      (await request(app).get(`/api/listings?${query}`)).body.items.map((row: { title: string }) => row.title);
    expect(await find('q=kettle red')).toEqual(['Red Kettle']);
    expect(await find('q=100%25')).toEqual([]);
    expect(await find('category=books')).toEqual(['Java Book']);
    expect(await find('type=swap')).toEqual(['Java Book']);
    expect(await find('condition=FAIR')).toEqual(['Red Kettle']);
    expect(await find('min=&max=20')).toEqual(['Blue Kettle']);
    expect(await find('sort=price-desc')).toEqual(['Red Kettle', 'Blue Kettle', 'Java Book']);
  });

  it('checks the form', async () => {
    const { agent } = await login('Ali');
    const fields = async (over: object) => Object.keys((await agent.post('/api/listings').send(listing(over)).expect(422)).body.fields);
    expect(await fields({ price: '' })).toEqual(['price']);
    expect(await fields({ price: -5 })).toEqual(['price']);
    expect(await fields({ type: 'SWAP' })).toEqual(['wantedCategoryId']);
    expect(await fields({ images: ['https://evil.example/x.jpg'] })).toEqual(['images']);
    expect(await fields({ categoryId: 'nope' })).toEqual(['categoryId']);
  });

  it('only lets the owner edit or remove', async () => {
    const ali = await login('Ali');
    const siti = await login('Siti');
    const { id } = await post(ali.agent);
    await siti.agent.put(`/api/listings/${id}`).send(listing({ title: 'Stolen' })).expect(403);
    await siti.agent.delete(`/api/listings/${id}`).expect(403);
    await ali.agent.put(`/api/listings/${id}`).send(listing({ title: 'Better title' })).expect(200);
    await ali.agent.delete(`/api/listings/${id}`).expect(200);
    await request(app).get(`/api/listings/${id}`).expect(404);
  });

  it('cleans photos and refuses files that are not photos', async () => {
    const { agent } = await login('Ali');
    const jpeg = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'green' } })
      .withExif({ IFD0: { Copyright: 'SECRET-LOCATION' } }).jpeg().toBuffer();
    expect(jpeg.includes('SECRET-LOCATION')).toBe(true);
    const res = await agent.post('/api/uploads').attach('photo', jpeg, 'a.jpg').expect(201);
    const saved = await request(app).get(res.body.url).expect(200);
    expect(saved.body.includes('SECRET-LOCATION')).toBe(false);
    await agent.post('/api/uploads').attach('photo', Buffer.from('<?php evil(); ?>'), 'a.jpg').expect(422);
    await agent.post('/api/uploads').attach('photo', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'), 'a.svg').expect(422);
  });
});

describe('Smart Swap Matcher', () => {
  const swap = (title: string, wantedItem: string, over: object = {}) => ({
    title, wantedItem, type: 'SWAP', price: null, wantedCategoryId: category.kitchen, ...over,
  });

  it('notifies both students when a match is published', async () => {
    const ali = await login('Ali');
    const siti = await login('Siti');
    const first = await post(ali.agent, swap('Rice Cooker', 'kettle'));
    expect(first.matches).toBe(0);
    const second = await post(siti.agent, swap('Electric Kettle', 'rice cooker'));
    expect(second.matches).toBe(1);
    const [forAli] = await notes(ali.id, 'MATCH');
    const [forSiti] = await notes(siti.id, 'MATCH');
    expect(forAli!.link).toBe(`/listings/${second.id}`);
    expect(forSiti!.link).toBe(`/listings/${first.id}`);
    const { items } = (await ali.agent.get('/api/listings/matches')).body;
    expect(items).toMatchObject([{ level: 'ITEM', mine: { id: first.id }, theirs: { id: second.id } }]);
  });

  it('does not match one-sided wishes, own items or items for sale only', async () => {
    const ali = await login('Ali');
    const siti = await login('Siti');
    await post(ali.agent, swap('Rice Cooker', 'kettle'));
    await post(ali.agent, swap('Kettle', 'rice cooker'));
    await post(siti.agent, { title: 'Kettle' });
    await post(siti.agent, swap('Kettle', 'novel', { wantedCategoryId: category.books }));
    expect(await db.swapMatch.count()).toBe(0);
  });

  it('does not notify again on an edit, and drops matches that no longer fit', async () => {
    const ali = await login('Ali');
    const siti = await login('Siti');
    const { id } = await post(ali.agent, swap('Rice Cooker', 'kettle'));
    await post(siti.agent, swap('Electric Kettle', 'rice cooker'));
    await ali.agent.put(`/api/listings/${id}`).send(listing(swap('Rice Cooker (1L)', 'kettle'))).expect(200);
    expect(await notes(siti.id, 'MATCH')).toHaveLength(1);
    await ali.agent.put(`/api/listings/${id}`).send(listing({ title: 'Rice Cooker' })).expect(200);
    expect(await db.swapMatch.count()).toBe(0);
  });

  it('always announces exact matches but not every category match', async () => {
    const ali = await login('Ali');
    const siti = await login('Siti');
    await post(siti.agent, swap('Electric Kettle', 'rice cooker'));
    for (let i = 0; i < 12; i++) await post(siti.agent, swap(`Mug ${i}`, 'spoon'));
    expect((await post(ali.agent, swap('Rice Cooker', 'kettle'))).matches).toBe(13);
    const received = await notes(ali.id, 'MATCH');
    expect(received).toHaveLength(11);
    expect(received.filter((note) => note.title === 'Swap match found!')).toHaveLength(1);
  });

  it('stores a match once when both publish at the same moment', async () => {
    const ali = await login('Ali');
    const siti = await login('Siti');
    await Promise.all([post(ali.agent, swap('Rice Cooker', 'kettle')), post(siti.agent, swap('Kettle', 'rice cooker'))]);
    expect(await db.swapMatch.count()).toBe(1);
    expect(await notes(ali.id, 'MATCH')).toHaveLength(1);
    expect(await notes(siti.id, 'MATCH')).toHaveLength(1);
  });
});

describe('offers and deals', () => {
  it('goes from price offer to sold to review', async () => {
    const seller = await login('Seller');
    const buyer = await login('Buyer');
    const rival = await login('Rival');
    const { id } = await post(seller.agent, { price: 40 });

    await buyer.agent.post('/api/offers').send({ kind: 'PRICE', listingId: id, amount: 41 }).expect(422);
    await seller.agent.post('/api/offers').send({ kind: 'PRICE', listingId: id, amount: 10 }).expect(400);
    const replaced = await offer(buyer.agent, { kind: 'PRICE', listingId: id, amount: 30 });
    const offerId = await offer(buyer.agent, { kind: 'PRICE', listingId: id, amount: 35 });
    expect((await db.offer.findUnique({ where: { id: replaced } }))!.status).toBe('WITHDRAWN');
    const rivalOffer = await offer(rival.agent, { kind: 'PRICE', listingId: id, amount: 40 });

    await buyer.agent.post(`/api/offers/${offerId}/accept`).expect(403);
    await rival.agent.post(`/api/offers/${offerId}/withdraw`).expect(404);
    await seller.agent.post(`/api/offers/${offerId}/complete`).expect(409); // must be accepted first
    await seller.agent.post(`/api/offers/${offerId}/accept`).expect(200);
    await seller.agent.post(`/api/offers/${rivalOffer}/accept`).expect(409);
    expect((await request(app).get(`/api/listings/${id}`)).body.listing.status).toBe('ACTIVE'); // still listed until done
    const done = await seller.agent.post(`/api/offers/${offerId}/complete`).expect(200);

    expect((await request(app).get('/api/listings')).body.total).toBe(0);
    expect((await db.offer.findUnique({ where: { id: rivalOffer } }))!.status).toBe('CLOSED');
    expect(await notes(rival.id, 'OFFER')).toHaveLength(1);

    const review = `/api/deals/${done.body.transactionId}/review`;
    await rival.agent.post(review).send({ rating: 1 }).expect(404);
    await seller.agent.post(review).send({ rating: 5 }).expect(403);
    await buyer.agent.post(review).send({ rating: 6 }).expect(422);
    await buyer.agent.post(review).send({ rating: 4, comment: 'Smooth deal' }).expect(201);
    await buyer.agent.post(review).send({ rating: 5 }).expect(409);
    const profile = (await request(app).get(`/api/users/${seller.id}`)).body;
    expect(profile).toMatchObject({ rating: 4, reviewCount: 1, deals: 1 });
  });

  it('completes a swap for both items and lets both sides review', async () => {
    const ali = await login('Ali');
    const siti = await login('Siti');
    const rival = await login('Rival');
    const { id } = await post(ali.agent, { type: 'SWAP', price: null, wantedCategoryId: category.books });
    const book = await post(siti.agent, { title: 'Java Book', categoryId: category.books });
    const onBook = await offer(rival.agent, { kind: 'PRICE', listingId: book.id, amount: 20 });
    await siti.agent.post('/api/offers').send({ kind: 'PRICE', listingId: id, amount: 5 }).expect(400);
    await siti.agent.post('/api/offers').send({ kind: 'SWAP', listingId: id, offeredListingId: id }).expect(422);
    const offerId = await offer(siti.agent, { kind: 'SWAP', listingId: id, offeredListingId: book.id });
    await ali.agent.post(`/api/offers/${offerId}/accept`).expect(200);
    const { transactionId } = (await ali.agent.post(`/api/offers/${offerId}/complete`).expect(200)).body;

    const both = await db.listing.findMany({ where: { id: { in: [id, book.id] } } });
    expect(both.map((row) => row.status)).toEqual(['SWAPPED', 'SWAPPED']);
    expect((await db.offer.findUnique({ where: { id: onBook } }))!.status).toBe('CLOSED');
    await ali.agent.post(`/api/deals/${transactionId}/review`).send({ rating: 5 }).expect(201);
    await siti.agent.post(`/api/deals/${transactionId}/review`).send({ rating: 4 }).expect(201);
  });

  it('accepts only one of two offers accepted at the same moment', async () => {
    const seller = await login('Seller');
    const [a, b] = [await login('Aaa'), await login('Bbb')];
    const { id } = await post(seller.agent);
    const ids = await Promise.all([a, b].map((who) => offer(who.agent, { kind: 'PRICE', listingId: id, amount: 20 })));
    const results = await Promise.all(ids.map((one) => seller.agent.post(`/api/offers/${one}/accept`)));
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it('cannot give one item away in two swaps', async () => {
    const siti = await login('Siti');
    const book = await post(siti.agent, { title: 'Java Book', categoryId: category.books });
    const owners = [await login('Aaa'), await login('Bbb')];
    const ids: string[] = [];
    for (const owner of owners) {
      const { id } = await post(owner.agent, { type: 'SWAP', price: null, wantedCategoryId: category.books });
      const offerId = await offer(siti.agent, { kind: 'SWAP', listingId: id, offeredListingId: book.id });
      await owner.agent.post(`/api/offers/${offerId}/accept`).expect(200);
      ids.push(offerId);
    }
    const results = await Promise.all(owners.map((owner, i) => owner.agent.post(`/api/offers/${ids[i]}/complete`)));
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await db.transaction.count()).toBe(1);
  });
});

describe('chat', () => {
  it('is private to the two people in it and counts unread messages', async () => {
    const seller = await login('Seller');
    const buyer = await login('Buyer');
    const stranger = await login('Stranger');
    const { id: listingId } = await post(seller.agent);
    const { id } = (await buyer.agent.post('/api/conversations').send({ listingId }).expect(200)).body;
    expect((await buyer.agent.post('/api/conversations').send({ listingId })).body.id).toBe(id);
    await buyer.agent.post(`/api/conversations/${id}/messages`).send({ body: 'Hi, still available?' }).expect(201);
    await stranger.agent.get(`/api/conversations/${id}`).expect(404);
    await stranger.agent.post(`/api/conversations/${id}/messages`).send({ body: 'x' }).expect(404);
    expect((await seller.agent.get('/api/notifications')).body.unreadMessages).toBe(1);
    expect((await seller.agent.get(`/api/conversations/${id}`)).body.messages).toHaveLength(1);
    expect((await seller.agent.get('/api/notifications')).body.unreadMessages).toBe(0);
  });

  it('delivers messages live', async () => {
    const seller = await login('Seller');
    const buyer = await login('Buyer');
    const { id: listingId } = await post(seller.agent);
    const { id } = (await buyer.agent.post('/api/conversations').send({ listingId })).body;
    const cookie = (await request(app).post('/api/auth/login').send({ email: seller.email, password: PASSWORD })).headers['set-cookie']![0]!;
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    const received = new Promise<string>((resolve) => {
      http.get({ port, path: '/api/live', headers: { cookie } }, (res) => {
        res.on('data', (chunk) => {
          if (String(chunk).includes('event: ready')) {
            void buyer.agent.post(`/api/conversations/${id}/messages`).send({ body: 'live hello' }).then();
          }
          if (String(chunk).includes('live hello')) {
            res.destroy();
            resolve(String(chunk));
          }
        });
      });
    });
    expect(await received).toContain('event: message');
    server.close();
  });
});

describe('AI Listing Generator', () => {
  // A stand-in for OpenAI. It checks what we send and returns a reply in the same shape.
  let fake: http.Server;
  let sent: any;
  let reply: object;
  beforeAll(async () => {
    fake = http.createServer((req, res) => {
      let data = '';
      req.on('data', (chunk) => (data += chunk));
      req.on('end', () => {
        sent = JSON.parse(data);
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({
          id: 'r', object: 'response', status: 'completed', model: sent.model, output: [{
            type: 'message', id: 'm', role: 'assistant', status: 'completed',
            content: [{ type: 'output_text', text: JSON.stringify(reply), annotations: [] }],
          }],
        }));
      });
    });
    await new Promise<void>((resolve) => fake.listen(4999, '127.0.0.1', resolve));
  });
  afterAll(() => void fake.close());

  it('turns a photo into an editable suggestion and records it', async () => {
    const { agent } = await login('Ali');
    const jpeg = await sharp({ create: { width: 40, height: 40, channels: 3, background: 'red' } }).jpeg().toBuffer();
    const { url } = (await agent.post('/api/uploads').attach('photo', jpeg, 'a.jpg')).body;
    reply = { hasItem: true, title: 'Red Kettle', description: 'A red electric kettle.', category: 'kitchen' };
    const res = await agent.post('/api/ai/listing').send({ imageUrl: url });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ title: 'Red Kettle', categoryId: category.kitchen });
    expect(sent.input[0].content[1].image_url).toMatch(/^data:image\/jpeg;base64,/);
    expect(sent.text.format.schema.properties.category.enum).toEqual(expect.arrayContaining(['kitchen', 'books']));

    const { id } = await post(agent, { title: 'My Red Kettle', aiGenerationId: res.body.id });
    expect(await db.aiGeneration.findFirst()).toMatchObject({ suggestedTitle: 'Red Kettle', listingId: id });

    reply = { hasItem: false, title: '', description: '', category: 'kitchen' };
    await agent.post('/api/ai/listing').send({ imageUrl: url }).expect(422);
  });

  it('stops at the daily limit', async () => {
    const { agent, id } = await login('Ali');
    await db.activityLog.createMany({ data: Array.from({ length: 20 }, () => ({ userId: id, action: 'ai_listing' })) });
    await agent.post('/api/ai/listing').send({ imageUrl: photo }).expect(429);
  });
});

describe('admin', () => {
  it('is closed to students', async () => {
    const { agent } = await login('Ali');
    for (const path of ['stats', 'users', 'listings', 'reports']) await agent.get(`/api/admin/${path}`).expect(403);
    await request(app).get('/api/admin/stats').expect(401);
  });

  it('handles reports, removes listings and suspends students', async () => {
    const admin = await login('Boss', 'ADMIN');
    const ali = await login('Ali');
    const siti = await login('Siti');
    const bad = await post(ali.agent, { title: 'Bad item' });
    const other = await post(ali.agent);
    const offerId = await offer(siti.agent, { kind: 'PRICE', listingId: other.id, amount: 5 });
    await siti.agent.post(`/api/listings/${bad.id}/report`).send({ reason: 'Not allowed on campus' }).expect(201);
    expect((await admin.agent.get('/api/admin/reports')).body.items).toHaveLength(1);
    await admin.agent.delete(`/api/admin/listings/${bad.id}`).expect(200);
    expect((await admin.agent.get('/api/admin/reports')).body.items).toHaveLength(0);
    expect(await notes(ali.id, 'ADMIN')).toHaveLength(1);

    await admin.agent.post(`/api/admin/users/${ali.id}/suspend`).send({ suspended: true }).expect(200);
    expect((await ali.agent.get('/api/auth/me')).body.user).toBeNull();
    await request(app).post('/api/auth/login').send({ email: ali.email, password: PASSWORD }).expect(403);
    expect((await request(app).get('/api/listings')).body.total).toBe(0);
    expect((await db.offer.findUnique({ where: { id: offerId } }))!.status).toBe('CLOSED');
    await admin.agent.post(`/api/admin/users/${admin.id}/suspend`).send({ suspended: true }).expect(400);
    await admin.agent.get('/api/admin/stats').expect(200);
  });
});
