'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="page py-24 text-center">
      <h1>Something went wrong</h1>
      <p className="mt-2 text-stone-600">The marketplace could not load this page. It may be starting up, so try again in a few seconds.</p>
      <button type="button" onClick={reset} className="btn mt-6">Try again</button>
    </div>
  );
}
