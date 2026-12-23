import { db } from '../db';
import type { MatchLevel } from '../generated/prisma/client';
import { notify, type Note } from './notify';

/**
 * Smart Swap Matcher (rule-based, no machine learning).
 *
 * Listing A and listing B match when BOTH are true:
 *   1. B is something A's owner wants, and
 *   2. A is something B's owner wants.
 *
 * Each side is met at one of two levels:
 *   ITEM      the wanted words appear in the other listing's title ("desk lamp" -> "LED Desk Lamp")
 *   CATEGORY  only the wanted category is the same
 * The pair counts as an ITEM match only when both sides are at ITEM level.
 */
export type Swappable = {
  title: string;
  categoryId: string;
  wantedCategoryId: string | null;
  wantedItem: string | null;
};

// Different words students use for the same thing, including common Malay words.
const SAME_MEANING: string[][] = [
  ['laptop', 'macbook'],
  ['phone', 'smartphone', 'handphone', 'telefon', 'iphone'],
  ['book', 'textbook', 'buku'],
  ['shoe', 'sneaker', 'trainer', 'kasut'],
  ['bicycle', 'bike', 'basikal'],
  ['fan', 'kipas'],
  ['lamp', 'light', 'lampu'],
  ['table', 'desk', 'meja'],
  ['chair', 'kerusi'],
  ['bag', 'backpack', 'beg'],
  ['shirt', 'tshirt', 'baju'],
  ['trouser', 'pant', 'seluar'],
  ['jacket', 'coat', 'jaket'],
  ['earphone', 'headphone', 'earbud', 'headset'],
  ['monitor', 'screen'],
  ['kettle', 'cerek'],
];
const CANONICAL = new Map(SAME_MEANING.flatMap((group) => group.map((word) => [word, group[0]!] as const)));

const MAX_CATEGORY_NOTES = 10;

const IGNORED = new Set([
  'a', 'an', 'the', 'any', 'some', 'my', 'for', 'with', 'of', 'in', 'to', 'good', 'nice', 'new', 'used', 'old',
  'second', 'hand', 'preferably', 'something', 'like', 'similar', 'working', 'condition',
]);

function singular(word: string) {
  if (word.length <= 3 || word.endsWith('ss')) return word;
  if (/(ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  return word.endsWith('s') ? word.slice(0, -1) : word;
}

export function keywords(text: string): Set<string> {
  const words = text.toLowerCase().replace(/t-shirt/g, 'tshirt').match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(
    words
      .filter((word) => !IGNORED.has(word))
      .map((word) => CANONICAL.get(word) ?? CANONICAL.get(singular(word)) ?? singular(word)),
  );
}

/** "Desk lamp or table fan" means either one is fine. */
const alternatives = (wanted: string) =>
  wanted.split(/\s+(?:or|atau)\s+|[,;/|]/i).map(keywords).filter((words) => words.size > 0);

/** How well `item` meets what `seeker` wants, or null if it does not. */
export function meets(seeker: Swappable, item: Swappable): MatchLevel | null {
  if (seeker.wantedItem) {
    const title = keywords(item.title);
    if (alternatives(seeker.wantedItem).some((words) => words.isSubsetOf(title))) return 'ITEM';
  }
  return seeker.wantedCategoryId !== null && seeker.wantedCategoryId === item.categoryId ? 'CATEGORY' : null;
}

export function matchLevel(a: Swappable, b: Swappable): MatchLevel | null {
  const forA = meets(a, b);
  const forB = forA && meets(b, a);
  if (!forA || !forB) return null;
  return forA === 'ITEM' && forB === 'ITEM' ? 'ITEM' : 'CATEGORY';
}

/**
 * Runs every time a swap listing is published or edited. Saves new matches, removes ones that
 * no longer fit after an edit, and notifies both students about each new match.
 */
export async function findSwapMatches(listingId: string) {
  const startedAt = performance.now();
  const mine = await db.listing.findUnique({ where: { id: listingId }, include: { seller: true } });
  if (!mine) return [];

  const open = mine.status === 'ACTIVE' && mine.type !== 'SELL';
  const others = open
    ? await db.listing.findMany({
        where: {
          status: 'ACTIVE',
          type: { in: ['SWAP', 'BOTH'] },
          sellerId: { not: mine.sellerId },
          seller: { suspendedAt: null },
        },
        select: {
          id: true, title: true, categoryId: true, wantedCategoryId: true, wantedItem: true,
          sellerId: true, seller: { select: { name: true } },
        },
        orderBy: { createdAt: 'asc' },
      })
    : [];
  const found = others.flatMap((other) => {
    const level = matchLevel(mine, other);
    return level ? [{ other, level }] : [];
  });
  const latencyMs = Math.round(performance.now() - startedAt);

  const foundIds = found.map((match) => match.other.id);
  await db.swapMatch.deleteMany({
    where: {
      OR: [
        { listingAId: mine.id, listingBId: { notIn: foundIds } },
        { listingBId: mine.id, listingAId: { notIn: foundIds } },
      ],
    },
  });

  // The unique pair rule in the database means that when two students publish at the same
  // moment, the match is stored, and both are notified, exactly once.
  const pair = (otherId: string) =>
    mine.id < otherId ? { listingAId: mine.id, listingBId: otherId } : { listingAId: otherId, listingBId: mine.id };
  const created = await db.swapMatch.createManyAndReturn({
    data: found.map(({ other, level }) => ({ ...pair(other.id), level, latencyMs })),
    skipDuplicates: true,
  });
  const isNew = new Set(created.flatMap((row) => [row.listingAId, row.listingBId]));

  // Exact matches are all announced, and come last so that they stay on screen. A popular category
  // could match hundreds of listings, so only the newest of those are announced. Every match is
  // still listed on the Swap matches page.
  const fresh = found.filter(({ other }) => isNew.has(other.id));
  const announced = [
    ...fresh.filter(({ level }) => level === 'CATEGORY').slice(-MAX_CATEGORY_NOTES),
    ...fresh.filter(({ level }) => level === 'ITEM'),
  ];
  const notes: Note[] = announced.flatMap(({ other, level }) => {
      const title = level === 'ITEM' ? 'Swap match found!' : 'Possible swap match';
      return [
        {
          userId: mine.sellerId, type: 'MATCH' as const, title, link: `/listings/${other.id}`,
          body: `${other.seller.name} has "${other.title}" and may want your "${mine.title}".`,
        },
        {
          userId: other.sellerId, type: 'MATCH' as const, title, link: `/listings/${mine.id}`,
          body: `${mine.seller.name} has "${mine.title}" and may want your "${other.title}".`,
        },
      ];
    });
  await notify(...notes);
  return created;
}
