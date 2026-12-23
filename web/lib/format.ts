import type { Condition, ListingType, OfferStatus } from './types';

export const rm = (amount: string | number | null) =>
  `RM ${Number(amount).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const CONDITIONS: Record<Condition, string> = { LIKE_NEW: 'Like new', GOOD: 'Good', FAIR: 'Fair' };
export const TYPES: Record<ListingType, string> = { SELL: 'For sale', SWAP: 'For swap', BOTH: 'Sale or swap' };
export const OFFER_STATUS: Record<OfferStatus, string> = {
  PENDING: 'Waiting', ACCEPTED: 'Accepted', DECLINED: 'Declined', WITHDRAWN: 'Withdrawn',
  CANCELLED: 'Cancelled', COMPLETED: 'Completed', CLOSED: 'Closed',
};

// A fixed time zone keeps the server and the browser showing the same text.
export const day = (date: string) =>
  new Date(date).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' });
export const dayTime = (date: string) =>
  new Date(date).toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' });

/** Asks Cloudinary for a smaller copy. Photos stored locally are used as they are. */
export const photo = (url: string | undefined, width: number) =>
  url?.replace('/image/upload/', `/image/upload/w_${width},c_limit,q_auto,f_auto/`);

/** Only allows addresses inside this site, so a login link cannot send people elsewhere. */
export const safeNext = (next: string | null | undefined) =>
  next && /^\/(?![/\\])/.test(next) ? next : '/';
