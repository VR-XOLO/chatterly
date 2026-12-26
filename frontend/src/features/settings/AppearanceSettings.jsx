import { useTheme } from '../../lib/theme.js';

const THEMES = [
  { value: 'system', label: 'System', about: 'Follows your device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function AppearanceSettings() {
  const [theme, setTheme] = useTheme();

  return (
    <fieldset>
      <legend className="mb-1 font-semibold">Theme</legend>
      <p className="mb-2 text-sm text-muted">Saved on this device only</p>
      <div className="divide-y divide-line border-y border-line">
        {THEMES.map(({ value, label, about }) => (
          <label key={value} className="flex min-h-11 items-center gap-3 py-2">
            <input
              type="radio"
              name="theme"
              className="size-4 accent-accent"
              checked={theme === value}
              onChange={() => setTheme(value)}
            />
            <span>
              {label}
              {about && <span className="ml-2 text-sm text-muted">{about}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
