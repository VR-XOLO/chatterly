import { useId } from 'react';
import { cn } from '../lib/cn.js';

/** A labelled text field. The hint and error are read out together with the label. */
export function Input({ label, hint, error, className, ...props }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ');

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          'block w-full rounded-md border bg-surface px-2.5 py-1.5 placeholder:text-muted',
          // Phones zoom into fields with text smaller than 16px.
          'pointer-coarse:min-h-11 pointer-coarse:text-[1rem]',
          error ? 'border-error' : 'border-line-strong',
        )}
        {...props}
      />
      {hint && (
        <p id={hintId} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1 text-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}
