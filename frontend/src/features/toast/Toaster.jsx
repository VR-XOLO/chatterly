import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { cn } from '../../lib/cn.js';
import { toastDismissed } from './toastSlice.js';

export const INFO_VISIBLE_MS = 5_000;

function Toast({ id, message, tone }) {
  const dispatch = useDispatch();
  const isError = tone === 'error';

  // Errors stay until dismissed, so nobody misses one by looking away.
  useEffect(() => {
    if (isError) return undefined;
    const timer = setTimeout(() => dispatch(toastDismissed(id)), INFO_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [dispatch, id, isError]);

  return (
    <li
      className={cn(
        'pointer-events-auto flex items-center gap-3 rounded-lg border bg-surface py-1.5 pr-1.5 pl-4 shadow-pop',
        isError ? 'border-error text-error' : 'border-line',
      )}
    >
      <span className="min-w-0 flex-1 wrap-anywhere">{message}</span>
      <Button variant="ghost" onClick={() => dispatch(toastDismissed(id))}>
        Dismiss
      </Button>
    </li>
  );
}

export function Toaster() {
  const toasts = useSelector((state) => state.toast);

  // The live region is always on the page. Screen readers miss regions added with their content.
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-18 z-50 sm:left-auto sm:w-96 md:bottom-4"
    >
      <ul className="flex flex-col gap-2">
        {toasts.map((toast) => (
          <Toast key={toast.id} {...toast} />
        ))}
      </ul>
    </div>
  );
}
