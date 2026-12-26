import { Button } from '../components/Button.jsx';
import { useServerStatus } from '../features/status/useServerStatus.js';
import { cn } from '../lib/cn.js';

const API_TEXT = {
  checking: 'Checking',
  waking: 'Waking up',
  up: 'Working',
  down: 'Not answering',
};

function databaseText(phase, health) {
  if (phase !== 'up') return 'Unknown until the API answers';
  return health.database === 'up' ? 'Working' : 'Not connected';
}

function Row({ name, value, isError }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2.5">
      <dt className="text-muted">{name}</dt>
      <dd className={cn('text-right font-medium', isError && 'text-error')}>{value}</dd>
    </div>
  );
}

export function StatusPage() {
  const { phase, health, retry } = useServerStatus();

  return (
    <main className="mx-auto w-full max-w-md px-5 py-12 sm:py-20">
      <title>Status, Chatterly</title>
      <h1 className="text-2xl font-bold">Chatterly</h1>
      <p className="mt-2 text-muted">
        Sign-in and chats are still being built. This page checks that the app can reach its API and
        database.
      </p>

      <dl aria-live="polite" className="mt-8 divide-y divide-line border-y border-line">
        <Row name="App" value="Working" />
        <Row name="API" value={API_TEXT[phase]} isError={phase === 'down'} />
        <Row
          name="Database"
          value={databaseText(phase, health)}
          isError={phase === 'up' && health.database !== 'up'}
        />
        {health && <Row name="Version" value={health.version} />}
      </dl>

      {phase === 'waking' && (
        <p className="mt-4">
          The server sleeps when nobody is using it. Waking it can take about a minute, and this
          page updates by itself.
        </p>
      )}
      {phase === 'down' && (
        <div className="mt-4 flex items-center justify-between gap-6">
          <p>The API did not answer for 90 seconds. Check your connection, then try again.</p>
          <Button variant="primary" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
    </main>
  );
}
