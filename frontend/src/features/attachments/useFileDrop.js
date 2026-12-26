import { useEffect, useEffectEvent, useState } from 'react';

const hasFiles = (event) => event.dataTransfer?.types.includes('Files');

/**
 * Accepts files dropped anywhere in the window, since a miss would make the browser leave the
 * page to open the file. Returns whether files are being dragged over it.
 */
export function useFileDrop(onFiles) {
  const [isOver, setOver] = useState(false);
  const receive = useEffectEvent(onFiles);

  useEffect(() => {
    // Every element on the way fires its own enter and leave.
    let depth = 0;
    const move = (change) => {
      depth = Math.max(0, depth + change);
      setOver(depth > 0);
    };
    const onEnter = (event) => hasFiles(event) && move(1);
    const onLeave = (event) => hasFiles(event) && move(-1);
    const onOver = (event) => hasFiles(event) && event.preventDefault();
    const onDrop = (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setOver(false);
      receive(event.dataTransfer.files);
    };
    const listeners = { dragenter: onEnter, dragleave: onLeave, dragover: onOver, drop: onDrop };
    const entries = Object.entries(listeners);
    entries.forEach(([name, listener]) => window.addEventListener(name, listener));
    return () => entries.forEach(([name, listener]) => window.removeEventListener(name, listener));
  }, []);

  return isOver;
}
