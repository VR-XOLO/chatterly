import { useRouteError } from 'react-router';
import { Button } from '../components/Button.jsx';
import { MessagePage } from './MessagePage.jsx';

/** Shown when a page crashes while rendering or fails to load. */
export function ErrorPage() {
  const error = useRouteError();

  return (
    <MessagePage
      title="This page stopped working"
      action={
        <Button variant="primary" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
      }
    >
      <p>Reloading usually fixes it. Anything already sent is safe.</p>
      {import.meta.env.DEV && (
        <pre className="mt-4 overflow-x-auto rounded-md bg-panel p-3 text-sm text-error">
          {error?.stack ?? String(error)}
        </pre>
      )}
    </MessagePage>
  );
}
