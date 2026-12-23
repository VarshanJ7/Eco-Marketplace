'use client';

import { ImagePlus, Sparkles, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client';
import { CONDITIONS, photo } from '@/lib/format';
import type { Category, Condition, ListingDetail, ListingType } from '@/lib/types';
import { Alert, Field, useAction } from './form';

const MAX_PHOTOS = 5;

export function ListingForm({ categories, listing }: { categories: Category[]; listing?: ListingDetail }) {
  const router = useRouter();
  const save = useAction();
  const upload = useAction();
  const ai = useAction();
  const [images, setImages] = useState(listing?.images ?? []);
  const [aiGenerationId, setAiGenerationId] = useState<string>();
  const [form, setForm] = useState({
    title: listing?.title ?? '',
    description: listing?.description ?? '',
    categoryId: listing?.categoryId ?? '',
    condition: listing?.condition ?? ('' as Condition | ''),
    type: listing?.type ?? ('SELL' as ListingType),
    price: listing?.price ? String(Number(listing.price)) : '',
    wantedCategoryId: listing?.wantedCategoryId ?? '',
    wantedItem: listing?.wantedItem ?? '',
  });
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((now) => ({ ...now, [key]: event.target.value }));

  const addPhotos = (files: FileList) =>
    upload.run(async () => {
      for (const file of Array.from(files).slice(0, MAX_PHOTOS - images.length)) {
        const data = new FormData();
        data.set('photo', file);
        const { url } = await api<{ url: string }>('/uploads', 'POST', data);
        setImages((now) => [...now, url]);
      }
    });

  const askAi = () =>
    ai.run(async () => {
      const result = await api<{ id: string; title: string; description: string; categoryId: string | null }>('/ai/listing', 'POST', { imageUrl: images[0] });
      setAiGenerationId(result.id);
      setForm((now) => ({ ...now, title: result.title, description: result.description, categoryId: result.categoryId ?? now.categoryId }));
    });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    save.run(async () => {
      const body = { ...form, images, aiGenerationId };
      const saved = listing
        ? await api<{ id: string; matches: number }>(`/listings/${listing.id}`, 'PUT', body)
        : await api<{ id: string; matches: number }>('/listings', 'POST', body);
      router.push(saved.matches ? '/my/matches' : `/listings/${saved.id}`);
      router.refresh();
    });
  };

  const { fields } = save;
  return (
    <form onSubmit={submit} className="mt-6 space-y-6" noValidate>
      <section className="space-y-3">
        <h2>Photos</h2>
        <div className="flex flex-wrap gap-3">
          {images.map((url, index) => (
            <div key={url} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo(url, 300)} alt={`Photo ${index + 1}`} className="h-28 w-28 rounded-xl object-cover" />
              <button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => setImages(images.filter((other) => other !== url))} className="absolute -top-2 -right-2 grid h-8 w-8 place-items-center rounded-full bg-stone-800 text-white"><X size={16} aria-hidden /></button>
            </div>
          ))}
          {images.length < MAX_PHOTOS && (
            <label className="grid h-28 w-28 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-leaf-600 bg-leaf-50 text-center text-sm font-semibold text-leaf-700 focus-within:outline-2 focus-within:outline-leaf-600">
              <span className="grid justify-items-center gap-1"><ImagePlus aria-hidden />{upload.busy ? 'Uploading…' : 'Add photo'}</span>
              <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" multiple disabled={upload.busy} onChange={(event) => { if (event.target.files?.length) addPhotos(event.target.files); event.target.value = ''; }} />
            </label>
          )}
        </div>
        <Alert>{upload.error || fields.images}</Alert>
        {images.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-leaf-50 p-4">
            <button type="button" className="btn" onClick={askAi} disabled={ai.busy}><Sparkles size={18} aria-hidden />{ai.busy ? 'Looking at your photo…' : 'Write it for me with AI'}</button>
            <p className="text-sm text-stone-600">{aiGenerationId ? 'Done. Check the details below and fix anything that is not right.' : 'Uses your first photo to fill in the title, description and category.'}</p>
            {ai.error && <div className="w-full"><Alert>{ai.error}</Alert></div>}
          </div>
        )}
      </section>

      <section className="space-y-5">
        <h2>Details</h2>
        <Field label="Title" error={fields.title}>{(p) => <input {...p} value={form.title} onChange={set('title')} maxLength={80} placeholder="Rice Cooker (1L)" />}</Field>
        <Field label="Description" error={fields.description} hint={`${form.description.length} / 1000`}>{(p) => <textarea {...p} rows={4} value={form.description} onChange={set('description')} maxLength={1000} placeholder="Size, age, any defects" />}</Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Category" error={fields.categoryId}>{(p) => (
            <select {...p} value={form.categoryId} onChange={set('categoryId')}><option value="" disabled>Choose a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          )}</Field>
          <Field label="Condition" error={fields.condition}>{(p) => (
            <select {...p} value={form.condition} onChange={set('condition')}><option value="" disabled>Choose the condition</option>{Object.entries(CONDITIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
          )}</Field>
        </div>
      </section>

      <section className="space-y-5">
        <fieldset>
          <legend className="mb-3 text-xl font-bold">What do you want to do?</legend>
          <div className="grid grid-cols-3 gap-2">
            {([['SELL', 'Sell'], ['SWAP', 'Swap'], ['BOTH', 'Either']] as const).map(([value, label]) => (
              <label key={value} className="cursor-pointer rounded-xl border border-stone-300 py-3 text-center font-semibold has-checked:border-leaf-700 has-checked:bg-leaf-700 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf-600">
                <input type="radio" name="type" value={value} checked={form.type === value} onChange={set('type')} className="sr-only" />{label}
              </label>
            ))}
          </div>
        </fieldset>
        {form.type !== 'SWAP' && <Field label="Price (RM)" error={fields.price} hint="Buyers can offer this price or lower.">{(p) => <input {...p} type="number" inputMode="decimal" min="0.01" step="0.01" value={form.price} onChange={set('price')} placeholder="25.00" />}</Field>}
        {form.type !== 'SELL' && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="What kind of item do you want?" error={fields.wantedCategoryId}>{(p) => (
              <select {...p} value={form.wantedCategoryId} onChange={set('wantedCategoryId')}><option value="" disabled>Choose a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
            )}</Field>
            <Field label="Which item? (optional)" error={fields.wantedItem} hint="Put “or” between choices. This gives you better matches.">{(p) => <input {...p} value={form.wantedItem} onChange={set('wantedItem')} maxLength={120} placeholder="Desk lamp or table fan" />}</Field>
          </div>
        )}
      </section>

      <Alert>{save.error}</Alert>
      <button className="btn w-full sm:w-auto sm:px-10" disabled={save.busy || upload.busy || ai.busy}>{save.busy ? 'Saving…' : listing ? 'Save changes' : 'Publish'}</button>
    </form>
  );
}
