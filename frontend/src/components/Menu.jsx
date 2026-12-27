import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn.js';
import { Button } from './Button.jsx';

const GAP = 4;
const EDGE = 8;

/** Opens below the anchor, or above when there is no room, and never leaves the screen. */
function place(menu, anchor) {
  const { width, height } = menu.getBoundingClientRect();

  const fitsBelow = anchor.bottom + GAP + height + EDGE <= window.innerHeight;
  const top = fitsBelow ? anchor.bottom + GAP : anchor.top - GAP - height;
  const left = Math.min(anchor.left, window.innerWidth - width - EDGE);

  menu.style.top = `${Math.max(EDGE, top)}px`;
  menu.style.left = `${Math.max(EDGE, left)}px`;
}

/**
 * The open menu. point is where to show it instead of at the button, as { x, y }. children go
 * above the items and take part in the arrow keys when they have a menuitem role.
 */
export function MenuList({
  id,
  label,
  labelledBy,
  items,
  buttonRef,
  startAt,
  point,
  onClose,
  children,
}) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const menu = ref.current;
    // The popover API puts the menu above everything, even open dialogs.
    menu.showPopover?.();
    place(
      menu,
      point
        ? { left: point.x, top: point.y, bottom: point.y }
        : buttonRef.current.getBoundingClientRect(),
    );
    const options = menu.querySelectorAll('[role^="menuitem"]');
    options[startAt === 'last' ? options.length - 1 : 0]?.focus();
  }, [buttonRef, startAt, point]);

  useEffect(() => {
    const closeIfOutside = (event) => {
      if (ref.current.contains(event.target) || buttonRef.current.contains(event.target)) return;
      onClose({ refocus: false });
    };
    const close = () => onClose({ refocus: false });

    document.addEventListener('pointerdown', closeIfOutside);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [buttonRef, onClose]);

  const onKeyDown = (event) => {
    const options = [...ref.current.querySelectorAll('[role^="menuitem"]')];
    const index = options.indexOf(document.activeElement);
    const targets = {
      ArrowDown: (index + 1) % options.length,
      ArrowUp: (index - 1 + options.length) % options.length,
      ArrowRight: (index + 1) % options.length,
      ArrowLeft: (index - 1 + options.length) % options.length,
      Home: 0,
      End: options.length - 1,
    };

    if (event.key in targets) {
      event.preventDefault();
      options[targets[event.key]].focus();
    } else if (event.key === 'Escape') {
      // Stop here, or a dialog around the menu would close as well.
      event.preventDefault();
      event.stopPropagation();
      onClose({ refocus: true });
    } else if (event.key === 'Tab') {
      onClose({ refocus: true });
    }
  };

  return (
    <div
      ref={ref}
      id={id}
      role="menu"
      tabIndex={-1}
      popover="manual"
      aria-label={label}
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className="fixed inset-auto m-0 min-w-44 rounded-lg border bg-surface p-1.5 text-ink shadow-pop"
    >
      {children}
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          tabIndex={-1}
          onClick={() => {
            onClose({ refocus: true });
            item.onSelect();
          }}
          className={cn(
            'block w-full rounded-sm px-3 py-2 text-left -outline-offset-2 hover:bg-panel focus-visible:bg-panel pointer-coarse:min-h-11',
            item.isDanger && 'text-error',
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** items: [{ label, onSelect, isDanger? }] */
export function Menu({ label, items, variant }) {
  const id = useId();
  const buttonId = `${id}-button`;
  const buttonRef = useRef(null);
  const [startAt, setStartAt] = useState(null);
  const isOpen = startAt !== null;

  const [close] = useState(() => ({ refocus }) => {
    setStartAt(null);
    if (refocus) buttonRef.current.focus();
  });

  return (
    <>
      <Button
        ref={buttonRef}
        id={buttonId}
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={() => setStartAt(isOpen ? null : 'first')}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          setStartAt(event.key === 'ArrowUp' ? 'last' : 'first');
        }}
      >
        {label}
      </Button>
      {isOpen && (
        <MenuList
          id={id}
          labelledBy={buttonId}
          items={items}
          buttonRef={buttonRef}
          startAt={startAt}
          onClose={close}
        />
      )}
    </>
  );
}
