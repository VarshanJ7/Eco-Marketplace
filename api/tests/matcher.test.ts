import { describe, expect, it } from 'vitest';
import { keywords, matchLevel, meets, type Swappable } from '../src/lib/matcher';

const item = (title: string, categoryId: string, wantedCategoryId: string | null, wantedItem: string | null = null): Swappable => ({
  title, categoryId, wantedCategoryId, wantedItem,
});

describe('keywords', () => {
  it('ignores filler words, plurals, case and punctuation', () => {
    expect(keywords('Any good Desk Lamps!')).toEqual(keywords('desk lamp'));
  });
  it('knows common Malay words', () => {
    expect(keywords('kipas meja')).toEqual(keywords('Table Fan'));
  });
});

describe('meets', () => {
  it('finds the wanted item in the title', () => {
    expect(meets(item('x', 'a', 'z', 'desk lamp'), item('LED Desk Lamp', 'room', null))).toBe('ITEM');
  });
  it('accepts either choice around "or"', () => {
    expect(meets(item('x', 'a', 'z', 'rice cooker or table fan'), item('Table Fan (12")', 'room', null))).toBe('ITEM');
  });
  it('needs every word of a choice', () => {
    expect(meets(item('x', 'a', 'z', 'desk lamp'), item('Computer Desk', 'room', null))).toBeNull();
  });
  it('does not match part of a word', () => {
    expect(meets(item('x', 'a', 'z', 'fan'), item('Fancy Dress', 'clothes', null))).toBeNull();
  });
  it('falls back to the category', () => {
    expect(meets(item('x', 'a', 'kitchen', 'toaster'), item('Blender', 'kitchen', null))).toBe('CATEGORY');
  });
  it('does not treat a wish made only of filler words as matching everything', () => {
    expect(meets(item('x', 'a', 'z', 'something good'), item('Blender', 'kitchen', null))).toBeNull();
  });
});

describe('matchLevel', () => {
  const kettle = item('Electric Kettle', 'kitchen', 'kitchen', 'rice cooker');
  const cooker = item('Rice Cooker (1L)', 'kitchen', 'kitchen', 'kettle');
  it('is ITEM when both get the exact thing', () => expect(matchLevel(kettle, cooker)).toBe('ITEM'));
  it('is CATEGORY when only one side is exact', () => {
    expect(matchLevel(kettle, item('Rice Cooker', 'kitchen', 'kitchen', 'toaster'))).toBe('CATEGORY');
  });
  it('is null when only one side wants the swap', () => {
    expect(matchLevel(kettle, item('Rice Cooker', 'kitchen', 'books', 'novel'))).toBeNull();
  });
  it('gives the same answer from either side', () => {
    expect(matchLevel(cooker, kettle)).toBe(matchLevel(kettle, cooker));
  });
});
