import { Link } from 'react-router';
import { BackIcon } from '../../components/icons.jsx';
import { cn } from '../../lib/cn.js';

/**
 * A list next to the thing picked from it. Phones show one at a time, and because each has
 * its own address, the browser's Back button moves between them.
 */
export function Columns({ title, action, list, isDetailOpen, children }) {
  return (
    <main className="flex min-h-0 min-w-0 flex-1">
      <section
        aria-labelledby="list-title"
        className={cn(
          'min-h-0 w-full flex-col border-line md:flex md:w-80 md:shrink-0 md:border-r',
          isDetailOpen ? 'hidden' : 'flex',
        )}
      >
        <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-line pr-3 pl-4">
          <h1 id="list-title" className="text-lg font-bold">
            {title}
          </h1>
          {action}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{list}</div>
      </section>
      <div
        id="content"
        tabIndex={-1}
        className={cn(
          'min-h-0 min-w-0 flex-1 flex-col outline-none md:flex',
          isDetailOpen ? 'flex' : 'hidden',
        )}
      >
        {children}
      </div>
    </main>
  );
}

/** The bar on top of the right column, with a way back to the list on phones. */
export function DetailHeader({ title, note, subtitle, image, backTo, backLabel, action }) {
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-1 border-b border-line px-4 max-md:pl-1 md:px-6">
      <Link
        to={backTo}
        aria-label={backLabel}
        className="grid size-11 place-items-center rounded-md md:hidden"
      >
        <BackIcon />
      </Link>
      {image}
      <div className={cn('min-w-0 flex-1', image && 'ml-1.5')}>
        <div className="flex items-baseline gap-2">
          <h1 className="truncate text-lg leading-tight font-bold">{title}</h1>
          {note && <p className="shrink-0 text-sm font-semibold text-muted">{note}</p>}
        </div>
        {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
