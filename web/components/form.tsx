'use client';

import { useId, useState } from 'react';
import { ApiError, problem } from '@/lib/client';

/** Label, input and error message, connected for screen readers. */
export function Field({ label, error, hint, children }: {
  label: string; error?: string; hint?: string;
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string; className: string }) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': error || hint ? `${id}-note` : undefined, className: 'input' })}
      {(error || hint) && <p id={`${id}-note`} className={`mt-1 text-sm ${error ? 'text-red-700' : 'text-stone-500'}`}>{error || hint}</p>}
    </div>
  );
}

export function Alert({ children, tone = 'error' }: { children: React.ReactNode; tone?: 'error' | 'good' }) {
  if (!children) return null;
  return <div role="alert" className={`rounded-lg px-4 py-3 text-sm ${tone === 'error' ? 'bg-red-50 text-red-800' : 'bg-leaf-100 text-leaf-800'}`}>{children}</div>;
}

/** Runs a server action once at a time and keeps its error messages. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  async function run(action: () => Promise<unknown>) {
    if (busy) return false;
    setBusy(true);
    setError('');
    setFields({});
    try {
      await action();
      return true;
    } catch (caught) {
      setError(problem(caught));
      if (caught instanceof ApiError) setFields(caught.fields);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, fields, run };
}

/** A button that asks "are you sure" in place, for steps that cannot be undone. */
export function ConfirmButton({ label, question, confirm, busy, danger, onConfirm }: {
  label: string; question: string; confirm: string; busy?: boolean; danger?: boolean; onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <button type="button" disabled={busy} onClick={() => setAsking(true)} className={`${danger ? 'btn-danger' : 'btn'} btn-small`}>{label}</button>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-stone-100 p-3 text-sm">
      <p className="w-full">{question}</p>
      <button type="button" disabled={busy} onClick={() => { setAsking(false); onConfirm(); }} className={`${danger ? 'btn-danger' : 'btn'} btn-small`}>{confirm}</button>
      <button type="button" onClick={() => setAsking(false)} className="btn-light btn-small">Go back</button>
    </div>
  );
}
