import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('theme', () => {
  let theme;
  let systemIsDark;
  let onSystemChange;

  beforeEach(async () => {
    systemIsDark = false;
    window.matchMedia = () => ({
      get matches() {
        return systemIsDark;
      },
      addEventListener: (_type, listener) => {
        onSystemChange = listener;
      },
    });
    vi.resetModules();
    theme = await import('../src/lib/theme.js');
    theme.startTheme();
  });

  const shown = () => document.documentElement.dataset.theme;

  it('follows the system until a theme is chosen', () => {
    expect(shown()).toBe('light');
    systemIsDark = true;
    onSystemChange();
    expect(shown()).toBe('dark');

    act(() => theme.setTheme('light'));
    onSystemChange();
    expect(shown()).toBe('light');
  });

  it('remembers the choice and tells components about it', () => {
    const { result } = renderHook(() => theme.useTheme());
    expect(result.current[0]).toBe('system');
    act(() => result.current[1]('dark'));
    expect(result.current[0]).toBe('dark');
    expect(localStorage.getItem('chatterly.theme')).toBe('dark');
  });
});
