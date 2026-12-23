import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';

const PASSWORD = 'putra12345';
const PHOTO = path.join(import.meta.dirname, 'photo.jpg');

async function student(browser: Browser, name: string, options: object) {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto('/login');
  await page.getByLabel('UPM student email').fill(name === 'admin' ? 'admin@putramarket.local' : `${name}@student.upm.edu.my`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('link', { name: /^Notifications/ })).toBeVisible();
  return page;
}

async function addItem(page: Page, item: { title: string; kind: 'Sell' | 'Swap'; price?: string; wants?: string; category?: string }) {
  await page.goto('/sell');
  await page.locator('input[type=file]').setInputFiles(PHOTO);
  await expect(page.getByAltText('Photo 1')).toBeVisible();
  await page.getByLabel('Title').fill(item.title);
  await page.getByLabel('Description').fill('Used for one semester, works well.');
  await page.getByLabel('Category', { exact: true }).selectOption({ label: item.category ?? 'Kitchen' });
  await page.getByLabel('Condition').selectOption({ label: 'Good' });
  await page.getByText(item.kind, { exact: true }).click();
  if (item.price) await page.getByLabel('Price (RM)').fill(item.price);
  if (item.wants) {
    await page.getByLabel('What kind of item do you want?').selectOption({ label: item.category ?? 'Kitchen' });
    await page.getByLabel('Which item? (optional)').fill(item.wants);
  }
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page).not.toHaveURL(/\/sell/);
}

let unique = '';
test.beforeEach(({}, info) => {
  unique = `${info.project.name}${Date.now() % 100000}`;
});

test('sell an item: offer, chat, mark as sold, review', async ({ browser, contextOptions }) => {
  const seller = await student(browser, 'aina', contextOptions);
  const buyer = await student(browser, 'arjun', contextOptions);
  const title = `Toaster ${unique}`;
  await addItem(seller, { title, kind: 'Sell', price: '30' });
  await expect(seller.getByRole('heading', { name: title })).toBeVisible();
  const url = seller.url();

  await buyer.goto(`/browse?q=${encodeURIComponent(title)}`);
  await buyer.getByRole('link', { name: title }).click();
  await buyer.getByLabel('Your offer (RM)').fill('25');
  await buyer.getByRole('button', { name: 'Send offer' }).click();
  await expect(buyer.getByText('Offer sent.')).toBeVisible();

  // The seller is told right away, without refreshing.
  await expect(seller.getByText(`Arjun Nair offered RM 25.00 for "${title}".`)).toBeVisible();
  await seller.goto('/my/offers');
  const received = seller.getByRole('listitem').filter({ hasText: title });
  await received.getByRole('button', { name: 'Accept' }).click();
  await received.getByRole('button', { name: 'Open chat' }).click();

  await buyer.goto(url);
  await buyer.getByRole('button', { name: /^Chat with/ }).click();
  await expect(buyer).toHaveURL(/\/messages\//);
  await expect(seller).toHaveURL(buyer.url()); // both are in the same chat
  await buyer.getByLabel('Message', { exact: true }).fill('Library at 3pm?');
  await buyer.getByRole('button', { name: 'Send' }).click();
  await expect(seller.getByText('Library at 3pm?')).toBeVisible();

  await seller.goto('/my/offers');
  await received.getByRole('button', { name: 'Mark as sold' }).click();
  await received.getByRole('button', { name: 'Yes, the deal is done' }).click();
  await expect(received.getByText('Completed')).toBeVisible();

  await buyer.goto('/my/deals');
  const deal = buyer.getByRole('listitem').filter({ hasText: title });
  await deal.getByLabel('5 stars').click();
  await deal.getByLabel('Comment (optional)').fill(`Great ${unique}`);
  await deal.getByRole('button', { name: 'Post review' }).click();
  await expect(deal.getByText('Your review:')).toBeVisible();
  await deal.getByRole('link', { name: 'Aina Sofea' }).click();
  await expect(buyer.getByText(`Great ${unique}`)).toBeVisible();
  await buyer.goto(`/browse?q=${encodeURIComponent(title)}`);
  await expect(buyer.getByText('No items found')).toBeVisible();
});

test('swap matcher tells both students, and the swap can be finished', async ({ browser, contextOptions }) => {
  const first = await student(browser, 'weijie', contextOptions);
  const second = await student(browser, 'farah', contextOptions);
  const [mine, theirs] = [`Waffle${unique}`, `Juicer${unique}`];
  await addItem(first, { title: mine, kind: 'Swap', wants: theirs, category: 'Others' });
  await addItem(second, { title: theirs, kind: 'Swap', wants: mine, category: 'Others' });

  await expect(first.getByText(`Farah Nadia has "${theirs}" and may want your "${mine}".`)).toBeVisible();
  await expect(second).toHaveURL('/my/matches');
  const match = second.getByRole('listitem').filter({ hasText: mine }).filter({ hasText: theirs });
  await expect(match.getByText('Exact match')).toBeVisible();
  await match.getByRole('link', { name: 'Offer a swap' }).click();
  await second.getByLabel('Which of your items?').selectOption({ label: theirs });
  await second.getByRole('button', { name: 'Send offer' }).click();
  await expect(second.getByText('Offer sent.')).toBeVisible();

  await first.goto('/my/offers');
  const received = first.getByRole('listitem').filter({ hasText: theirs });
  await received.getByRole('button', { name: 'Accept' }).click();
  await received.getByRole('button', { name: 'Mark as swapped' }).click();
  await received.getByRole('button', { name: 'Yes, the deal is done' }).click();
  await expect(received.getByText('Completed')).toBeVisible();
  await first.goto('/my/deals');
  await expect(first.getByRole('listitem').filter({ hasText: theirs }).getByText('You received this')).toBeVisible();
});

test('guests can browse but must log in to trade, and only UPM emails can join', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /Kitchen/ }).first().click();
  await page.getByRole('link', { name: 'Air Fryer (3.5L)' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.goto('/sell');
  await expect(page).toHaveURL(/\/login\?next=%2Fsell/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login/);

  await page.goto('/register');
  await page.getByLabel('Your name').fill('Test Student');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('UPM student email').fill('someone@gmail.com');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Use your UPM student email')).toBeVisible();
  await page.getByLabel('UPM student email').fill(`${unique}@student.upm.edu.my`);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
});

test('AI button explains itself when no key is set, and the form still works', async ({ browser, contextOptions }) => {
  const page = await student(browser, 'aina', contextOptions);
  await page.goto('/sell');
  await page.locator('input[type=file]').setInputFiles(PHOTO);
  await page.getByRole('button', { name: 'Write it for me with AI' }).click();
  await expect(page.getByText('The AI helper is not set up yet')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Title is required.').first()).toBeVisible();
});

test('every page fits the screen without errors', async ({ browser, contextOptions }) => {
  const page = await student(browser, 'admin', contextOptions);
  const problems: string[] = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', (error) => problems.push(error.message));
  const pages = ['/', '/browse', '/sell', '/my/listings', '/my/offers', '/my/matches', '/my/deals', '/messages', '/notifications', '/settings',
    '/admin', '/admin?tab=users', '/admin?tab=listings', '/admin?tab=reports', '/admin?tab=categories'];
  for (const url of pages) {
    await page.goto(url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${url} scrolls sideways`).toBeLessThanOrEqual(0);
  }
  expect(problems).toEqual([]);
});
