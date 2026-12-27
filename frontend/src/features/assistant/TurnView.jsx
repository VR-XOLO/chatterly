import { memo } from 'react';
import { useDispatch } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { copyText } from '../toast/copyText.js';
import { Answer } from '../ai/Answer.jsx';

const NOTES = {
  cut: 'The answer reached its longest length. Write "go on" for the rest.',
  stopped: 'You stopped this answer.',
  failed: 'The answer broke off.',
};

export function Question({ text, children }) {
  return (
    <div className="flex flex-col items-end">
      <p className="relative max-w-[85%] rounded-lg rounded-br-none bg-accent px-3.5 py-2 wrap-anywhere whitespace-pre-wrap text-on-accent">
        <span className="sr-only">You: </span>
        {text}
      </p>
      {children}
    </div>
  );
}

/** What went wrong with an answer, or null. problem is the reason, if this browser saw it. */
function noteOn({ answer }, problem) {
  if (!answer) return problem ?? 'This question has no answer yet.';
  // The old answer is still there after a failed try to replace it.
  if (problem && answer.status !== 'failed') return `There is no new answer. ${problem}`;
  return [NOTES[answer.status], problem].filter(Boolean).join(' ');
}

/**
 * One question and its answer. streamed is the text so far while the answer is being written.
 * onRegenerate is there for the last turn, when nothing else is being answered.
 */
export const TurnView = memo(function TurnView({ turn, streamed, problem, onRegenerate }) {
  const dispatch = useDispatch();
  const { question, answer } = turn;
  const isStreaming = streamed !== undefined;
  const text = isStreaming ? streamed : answer?.text;
  const note = isStreaming ? '' : noteOn(turn, problem);
  const isWhole = answer && answer.status !== 'failed';
  return (
    <div className="space-y-3 pb-6">
      <Question text={question} />
      <div className="w-fit max-w-full rounded-lg bg-bubble px-4 py-3">
        <p className="pb-0.5 text-sm font-bold text-link">AI</p>
        {text && <Answer text={text} />}
        {isStreaming && <p className="pt-1 text-sm text-muted">Answering</p>}
        {note && <p className="pt-1 text-sm text-muted">{note}</p>}
        {!isStreaming && (
          <div className="-mb-1.5 -ml-3.5 flex flex-wrap pt-1">
            {answer && (
              <Button variant="ghost" onClick={() => dispatch(copyText(answer.text))}>
                Copy
              </Button>
            )}
            {onRegenerate && (
              <Button variant="ghost" onClick={() => onRegenerate(turn.id)}>
                {isWhole ? 'Answer again' : 'Try again'}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
