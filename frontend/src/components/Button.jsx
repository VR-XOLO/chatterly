import { buttonStyles } from './buttonStyles.js';

/**
 * While loading or disabled the button keeps keyboard focus, which the native disabled
 * attribute would drop. Clicks are blocked instead, including form submits.
 */
export function Button({
  variant,
  type = 'button',
  loading = false,
  loadingText,
  disabled = false,
  className,
  onClick,
  children,
  ...props
}) {
  const blocked = loading || disabled;

  return (
    <button
      type={type}
      aria-disabled={blocked || undefined}
      aria-busy={loading || undefined}
      className={buttonStyles({ variant, className })}
      onClick={blocked ? (event) => event.preventDefault() : onClick}
      {...props}
    >
      {loading ? (loadingText ?? children) : children}
    </button>
  );
}
