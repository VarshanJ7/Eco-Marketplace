import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="page py-24 text-center">
      <h1>Page not found</h1>
      <p className="mt-2 text-stone-600">The item may have been removed by its owner.</p>
      <Link href="/browse" className="btn mt-6">Browse items</Link>
    </div>
  );
}
