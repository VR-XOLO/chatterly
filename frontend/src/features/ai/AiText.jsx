import { lazy, Suspense } from 'react';
import { Button } from '../../components/Button.jsx';

// Brings the Markdown reader, which chats without AI do not need.
const Answer = lazy(async () => ({ default: (await import('./Answer.jsx')).Answer }));

const NOTES = {
  cut: 'The answer reached its longest length.',
  stopped: 'The answer was stopped.',
  failed: 'The answer broke off.',
};

/** The words of the AI in a chat with other people. */
export function AiText({ text, status }) {
  return (
    <>
      {text && (
        <div className="max-w-full min-w-0 rounded-md border border-line px-3 py-2">
          <Suspense fallback={<p className="wrap-anywhere whitespace-pre-wrap">{text}</p>}>
            <Answer text={text} />
          </Suspense>
        </div>
      )}
      {NOTES[status] && <p className="text-sm text-muted">{NOTES[status]}</p>}
    </>
  );
}

/** Below an answer that is not finished. */
export function AiProgress({ isWaiting, onStop }) {
  return (
    <div className="flex min-h-8.5 items-center gap-1 text-sm text-muted">
      {isWaiting ? 'Waiting for the answer before this one' : 'Answering'}
      {onStop && (
        <Button variant="ghost" onClick={onStop}>
          Stop
        </Button>
      )}
    </div>
  );
}
