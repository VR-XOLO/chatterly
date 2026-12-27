import { useId } from 'react';
import { cn } from '../lib/cn.js';

export function TextArea({ label, error, ...props }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
      </label>
      <textarea
        id={id}
        rows={4}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          'block w-full resize-y rounded-md border bg-surface px-3.5 py-2.5 pointer-coarse:text-[1rem]',
          error ? 'border-error' : 'border-line-strong',
        )}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}
