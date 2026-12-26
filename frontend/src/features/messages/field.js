import { useLayoutEffect } from 'react';
import { hasTouchKeyboard } from '../../lib/hooks.js';

/** Makes a text field as high as its text. The maximum comes from its class. */
export function useGrowingField(field, text) {
  useLayoutEffect(() => {
    const element = field.current;
    element.style.setProperty('height', 'auto');
    element.style.setProperty('height', `${element.scrollHeight + 2}px`);
  }, [field, text]);
}

/**
 * Touch keyboards have no Shift+Enter, so there Enter adds a line and the button sends.
 * While composing, for example in Japanese, Enter picks a word.
 */
export const isSendKey = (event) =>
  event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !hasTouchKeyboard();
