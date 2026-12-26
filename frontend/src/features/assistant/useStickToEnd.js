import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const NEAR_PX = 40;

/**
 * Keeps the scrolling element in ref at its end while it grows, unless someone scrolled up.
 * firstKey names the first item: when it changes, older items were added on top, and the view
 * stays in place.
 */
export function useStickToEnd(ref, content, firstKey) {
  const isStuck = useRef(true);
  const [isAtEnd, setAtEnd] = useState(true);
  const before = useRef({ height: 0, firstKey });

  const toEnd = useCallback(() => {
    isStuck.current = true;
    ref.current.scrollTo({ top: ref.current.scrollHeight });
  }, [ref]);

  useLayoutEffect(() => {
    const { scrollHeight, scrollTop } = ref.current;
    if (isStuck.current) toEnd();
    else if (before.current.firstKey !== firstKey) {
      ref.current.scrollTo({ top: scrollTop + scrollHeight - before.current.height });
    }
    before.current = { height: scrollHeight, firstKey };
  }, [ref, toEnd, content, firstKey]);

  // For example when the keyboard of a phone opens.
  useEffect(() => {
    const observer = new ResizeObserver(() => isStuck.current && toEnd());
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, toEnd]);

  const onScroll = () => {
    const { scrollHeight, scrollTop, clientHeight } = ref.current;
    isStuck.current = scrollHeight - scrollTop - clientHeight < NEAR_PX;
    setAtEnd(isStuck.current);
  };
  return { onScroll, isAtEnd, toEnd };
}
