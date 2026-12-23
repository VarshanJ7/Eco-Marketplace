export type Category = { id: string; name: string; slug: string; icon: string; _count?: { listings: number } };
export type Person = { id: string; name: string; faculty: string | null; createdAt: string };
export type Me = { id: string; name: string; email: string; role: 'STUDENT' | 'ADMIN'; faculty: string | null; bio: string | null };
export type Condition = 'LIKE_NEW' | 'GOOD' | 'FAIR';
export type ListingType = 'SELL' | 'SWAP' | 'BOTH';
export type ListingStatus = 'ACTIVE' | 'SOLD' | 'SWAPPED' | 'REMOVED';

export type Listing = {
  id: string; title: string; type: ListingType; status: ListingStatus; condition: Condition;
  price: string | null; images: string[]; wantedItem: string | null; createdAt: string; sellerId: string;
  category: Category; wantedCategory: Category | null; seller: Person;
  _count?: { offers: number };
};
export type ListingDetail = Listing & { description: string; categoryId: string; wantedCategoryId: string | null };

export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN' | 'CANCELLED' | 'COMPLETED' | 'CLOSED';
export type Offer = {
  id: string; kind: 'PRICE' | 'SWAP'; amount: string | null; message: string | null; status: OfferStatus;
  createdAt: string; updatedAt: string; listing: Listing; offeredListing: Listing | null; buyer: Person;
};
export type MyOffer = Omit<Offer, 'listing' | 'offeredListing' | 'buyer'> & { offeredListing: { id: string; title: string } | null };

export type Deal = {
  id: string; kind: 'PRICE' | 'SWAP'; amount: string | null; completedAt: string;
  sellerId: string; buyerId: string; seller: Person; buyer: Person;
  listing: Listing; offeredListing: Listing | null;
  myReview: { rating: number; comment: string | null } | null; canReview: boolean;
};
export type Match = { id: string; level: 'ITEM' | 'CATEGORY'; createdAt: string; mine: Listing; theirs: Listing };
export type Note = { id: string; type: string; title: string; body: string; link: string; readAt: string | null; createdAt: string };
export type Message = { id: string; conversationId: string; senderId: string; body: string; createdAt: string };
export type Chat = {
  id: string; listing: Listing; other: Person; buyerId: string; sellerId: string; lastMessageAt: string;
  lastMessage?: Message | null; unread?: number;
};
