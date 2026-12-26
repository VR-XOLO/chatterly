import { useEffect, useId, useRef } from 'react';
import { Button } from './Button.jsx';

/**
 * Built on the native dialog element, which keeps focus inside, closes on Escape and
 * returns focus to whatever opened it.
 */
export function Dialog({ open, onClose, title, children, actions }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) {
      dialog.showModal();
      // The browser focuses the first button when a dialog opens, which undoes React's autoFocus.
      dialog.querySelector('[data-autofocus]')?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // The panel covers the whole dialog, so only a click on the backdrop has it as the target.
      onClick={(event) => event.target === ref.current && ref.current.close()}
      className="m-auto w-full max-w-md rounded-lg border bg-surface p-0 text-ink shadow-pop backdrop:bg-backdrop max-sm:max-w-[calc(100vw-2rem)]"
    >
      {open && (
        <div className="p-5">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="pt-1 text-lg font-bold">
              {title}
            </h2>
            <Button variant="ghost" className="-mt-0.5 -mr-2" onClick={() => ref.current.close()}>
              Close
            </Button>
          </div>
          <div className="mt-3">{children}</div>
          {actions && <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div>}
        </div>
      )}
    </dialog>
  );
}
