import { useRef } from 'react';

const HOLD_MS = 450;
const MOVE_PX = 10;

/**
 * Calls onOpen({ x, y }) for a right click or a long press. iPhones have no event for a long
 * press, so it is timed here. Returns the handlers for the element.
 */
export function useLongPress(onOpen) {
  const press = useRef({});

  const cancel = () => clearTimeout(press.current.timer);
  return {
    onPointerDown: (event) => {
      cancel();
      press.current = { x: event.clientX, y: event.clientY };
      if (event.pointerType !== 'touch') return;
      const { x, y } = press.current;
      press.current.timer = setTimeout(() => {
        press.current.isDone = true;
        onOpen({ x, y });
      }, HOLD_MS);
    },
    onPointerMove: ({ clientX, clientY }) => {
      const { x, y } = press.current;
      if (Math.hypot(clientX - x, clientY - y) > MOVE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    // Lifting the finger must not also open the photo or link below it.
    onClickCapture: (event) => {
      if (!press.current.isDone) return;
      press.current.isDone = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onContextMenu: (event) => {
      const isTouch = press.current.isDone || event.nativeEvent.pointerType === 'touch';
      // With a mouse, links and selected text keep the browser's own menu.
      const isBrowsers = event.target.closest('a') || !window.getSelection().isCollapsed;
      if (!isTouch && isBrowsers) return;
      event.preventDefault();
      cancel();
      if (press.current.isDone) return;
      press.current.isDone = isTouch;
      onOpen({ x: event.clientX, y: event.clientY });
    },
  };
}
