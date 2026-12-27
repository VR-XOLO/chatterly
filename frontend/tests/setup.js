import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Pages load when needed, which takes longer while the other suites run at the same time.
configure({ asyncUtilTimeout: 5000 });

// jsdom does not implement these browser features. The E2E tests cover the genuine ones.
HTMLDialogElement.prototype.showModal ??= function showModal() {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function close() {
  this.open = false;
  this.dispatchEvent(new Event('close'));
};
// jsdom hides popovers but has no way to show them.
HTMLElement.prototype.showPopover ??= function showPopover() {
  this.style.display = 'block';
};

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

// jsdom has no layout, so nothing ever changes its size.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
// It cannot scroll either. The message lists call these.
Element.prototype.scrollBy ??= () => {};
Element.prototype.scrollTo ??= () => {};
