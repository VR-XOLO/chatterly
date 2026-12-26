import { toastShown } from './toastSlice.js';

/** Copies text and says so. */
export const copyText =
  (text, message = 'Text copied') =>
  async (dispatch) => {
    try {
      await navigator.clipboard.writeText(text);
      dispatch(toastShown({ message }));
    } catch {
      dispatch(toastShown({ message: 'The text could not be copied', tone: 'error' }));
    }
  };
