import { Link } from 'react-router';
import { BackIcon } from '../../components/icons.jsx';
import { cn } from '../../lib/cn.js';

/**
 * A list next to the thing picked from it. Phones show one at a time, and because each has
 * its own address, the browser's Back button moves between them. children is a Pane, and
 * whatever stands beside it. tools stay above the list while it scrolls.
 */
export function Columns({ title, action, tools, list, isDetailOpen, children }) {
  return (
    <main className="flex min-h-0 min-w-0 flex-1">
      <section
        aria-labelledby="list-title"
        className={cn(
          'min-h-0 w-full flex-col bg-surface max-md:rounded-b-xl md:flex md:w-84 md:shrink-0 md:rounded-l-xl',
          isDetailOpen ? 'hidden' : 'flex',
        )}
      >
        <header className="flex min-h-18 shrink-0 items-center justify-between gap-3 px-5 pt-2">
          <h1 id="list-title" className="text-2xl font-bold">
            {title}
          </h1>
          {action}
        </header>
        {tools}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">{list}</div>
      </section>
      <div
        id="content"
        tabIndex={-1}
        className={cn(
          'min-h-0 min-w-0 flex-1 outline-none md:flex xl:gap-3',
          isDetailOpen ? 'flex' : 'hidden',
        )}
      >
        {children}
      </div>
    </main>
  );
}

// The logo's bubble, each one 46 larger on every side.
const RINGS = [0, 1, 2, 3, 4, 5, 6].map((step) => {
  const grow = step * 46;
  const [x, y] = [330 - grow, 330 - grow];
  const r = 34 + grow * 0.6;
  const [width, height] = [200 + 2 * (grow - r), 150 + 2 * (grow - r)];
  return `M${x + r} ${y}h${width}a${r} ${r} 0 0 1 ${r} ${r}v${height}a${r} ${r} 0 0 1-${r} ${r}H${x + r + 46}l-46 34v-34a${r} ${r} 0 0 1-${r}-${r}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}z`;
});

/** The right column: a tinted area set into the white panel. isPlain leaves out the pattern. */
export function Pane({ isPlain = false, className, children }) {
  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 flex-1 bg-surface md:rounded-r-xl md:py-2 md:pr-2',
        className,
      )}
    >
      <div className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-ground md:rounded-lg">
        {!isPlain && (
          <svg
            viewBox="0 0 860 640"
            aria-hidden="true"
            fill="none"
            strokeWidth="1.5"
            className="pointer-events-none absolute -top-10 -right-42 -z-10 h-186 w-250 max-w-none overflow-visible stroke-pattern"
          >
            {RINGS.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
        )}
        {children}
      </div>
    </div>
  );
}

/** The bar on top of the right column, with a way back to the list on phones. */
export function DetailHeader({ title, note, subtitle, image, backTo, backLabel, action }) {
  return (
    <header className="flex min-h-18 shrink-0 items-center gap-1 px-4 max-md:pl-1 md:px-5">
      <Link
        to={backTo}
        aria-label={backLabel}
        className="grid size-11 place-items-center rounded-md md:hidden"
      >
        <BackIcon />
      </Link>
      {image}
      <div className={cn('min-w-0 flex-1', image && 'ml-2')}>
        <div className="flex items-baseline gap-2">
          <h1 className="truncate text-xl leading-tight font-bold">{title}</h1>
          {note && <p className="shrink-0 text-sm font-semibold text-muted">{note}</p>}
        </div>
        {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
