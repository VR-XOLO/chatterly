import { Link } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { WakingNotice } from '../../components/WakingNotice.jsx';

/** The layout shared by the sign-in and register screens. */
export function AuthForm({
  title,
  submitText,
  busyText,
  isBusy,
  error,
  onSubmit,
  footer,
  children,
}) {
  return (
    <main className="mx-auto w-full max-w-sm px-5 py-10 sm:py-20">
      <title>{`${title}, Chatterly`}</title>
      <Link to="/" className="inline-flex items-center gap-2 font-bold pointer-coarse:min-h-11">
        <img src="/favicon.svg" alt="" className="size-6" />
        Chatterly
      </Link>
      <h1 className="mt-8 text-2xl font-bold">{title}</h1>

      <form noValidate onSubmit={onSubmit} className="mt-6 grid gap-4">
        {children}
        <p role="alert" className="text-error empty:hidden">
          {error}
        </p>
        <Button
          type="submit"
          variant="primary"
          loading={isBusy}
          loadingText={busyText}
          className="w-full"
        >
          {submitText}
        </Button>
        {isBusy && <WakingNotice />}
      </form>

      <p className="mt-6 text-muted">{footer}</p>
    </main>
  );
}
