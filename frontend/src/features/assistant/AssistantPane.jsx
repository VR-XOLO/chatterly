import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AiAvatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { WakingNotice } from '../../components/WakingNotice.jsx';
import { useGetAiInfoQuery } from '../ai/aiApi.js';
import { DetailHeader } from '../shell/Columns.jsx';
import { PageTitle } from '../shell/PageTitle.jsx';
import { ask, clear, loadOlder, open, regenerate, retryAsk } from './assistantActions.js';
import { AssistantComposer } from './AssistantComposer.jsx';
import { assistantActions, selectAssistant } from './assistantSlice.js';
import { Question, TurnView } from './TurnView.jsx';
import { useStickToEnd } from './useStickToEnd.js';

function Introduction({ isPaidTier }) {
  return (
    <div className="max-w-lg space-y-3 rounded-lg bg-bubble p-5">
      <h2 className="text-lg font-bold">Ask the AI a question</h2>
      <p>
        It answers from what it learned in training, so it can be wrong and does not know the latest
        news. It sees this chat only, never the ones with other people.
      </p>
      <p>
        What you write here goes to Google Gemini.{' '}
        {isPaidTier
          ? 'Google does not use it to improve its products.'
          : 'Google may use it to improve its products, and people at Google may read it. Do not write anything private or confidential.'}
      </p>
    </div>
  );
}

function ClearDialog({ onClose }) {
  const dispatch = useDispatch();
  const [isBusy, setBusy] = useState(false);
  const clearChat = async () => {
    setBusy(true);
    await dispatch(clear());
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Clear this chat?"
      actions={
        <>
          <Button data-autofocus onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={isBusy} loadingText="Clearing" onClick={clearChat}>
            Clear chat
          </Button>
        </>
      }
    >
      <p>
        This deletes all questions and answers, and what the AI remembers about them. It cannot be
        undone.
      </p>
    </Dialog>
  );
}

function Pending({ pending }) {
  const dispatch = useDispatch();
  return (
    <Question text={pending.text}>
      {pending.error ? (
        <div className="flex flex-wrap items-center justify-end text-sm">
          <span className="mr-1 text-error">Not sent. {pending.error.message}</span>
          <Button variant="ghost" onClick={() => dispatch(retryAsk())}>
            Retry
          </Button>
          <Button variant="ghost" onClick={() => dispatch(assistantActions.pendingRemoved())}>
            Remove
          </Button>
        </div>
      ) : (
        <span className="pt-0.5 text-sm text-muted">Sending</span>
      )}
    </Question>
  );
}

function Chat({ info }) {
  const dispatch = useDispatch();
  const assistant = useSelector(selectAssistant);
  const { turns, hasOlder, older, reply, pending, problem, endedId } = assistant;
  const listRef = useRef(null);
  const list = useStickToEnd(listRef, assistant, turns[0]?.id);
  const [isStarting, setStarting] = useState(false);
  const isBusy = Boolean(reply || pending || isStarting);
  const answerAgain = useCallback(
    async (turnId) => {
      setStarting(true);
      await dispatch(regenerate(turnId));
      setStarting(false);
    },
    [dispatch],
  );

  return (
    <>
      <div className="relative min-h-0 flex-1">
        <div
          ref={listRef}
          onScroll={list.onScroll}
          role="region"
          aria-label="Messages"
          tabIndex={0}
          className="h-full overflow-y-auto px-4 pt-4 -outline-offset-2 [overflow-anchor:none] md:px-6"
        >
          <div className="mx-auto max-w-3xl">
            {hasOlder && (
              <div className="pb-4 text-center">
                <Button
                  loading={older === 'loading'}
                  loadingText="Loading"
                  onClick={() => dispatch(loadOlder())}
                >
                  Show older
                </Button>
                {older === 'failed' && (
                  <p className="pt-1 text-sm text-error">The older messages did not load.</p>
                )}
              </div>
            )}
            {turns.length === 0 && !pending && <Introduction {...info} />}
            {turns.map((turn, index) => (
              <TurnView
                key={turn.id}
                turn={turn}
                streamed={reply?.turnId === turn.id ? reply.text : undefined}
                problem={problem?.turnId === turn.id ? problem.message : undefined}
                onRegenerate={index === turns.length - 1 && !isBusy ? answerAgain : undefined}
              />
            ))}
            {pending && <Pending pending={pending} />}
          </div>
        </div>
        {!list.isAtEnd && (
          <Button className="absolute right-4 bottom-3 shadow-pop" onClick={list.toEnd}>
            Jump to latest
          </Button>
        )}
        <p role="status" className="sr-only">
          {reply && 'The AI is answering'}
          {!reply && endedId && (problem ? 'The answer failed' : 'The AI has answered')}
        </p>
      </div>
      <AssistantComposer
        info={info}
        isBusy={isBusy}
        onAsk={(text) => {
          list.toEnd();
          dispatch(ask(text));
        }}
      />
    </>
  );
}

/** Someone's own chat with the AI. */
export function AssistantPane() {
  const dispatch = useDispatch();
  const { status, error, turns, endedId } = useSelector(selectAssistant);
  const { data: info, error: infoError, refetch } = useGetAiInfoQuery();
  const [isClearing, setClearing] = useState(false);

  useEffect(() => {
    dispatch(open());
  }, [dispatch]);
  // Each answer changes how many are left today.
  useEffect(() => {
    if (endedId) refetch();
  }, [endedId, refetch]);

  const problem = error ?? (info ? null : infoError);
  const retry = () => {
    if (error) dispatch(open());
    if (!info) refetch();
  };
  let content;
  if (problem) {
    content = (
      <div className="p-4 md:p-6">
        <p className="mb-3 text-muted">{problem.message}</p>
        <Button onClick={retry}>Try again</Button>
      </div>
    );
  } else if (!info || status !== 'ready') {
    content = (
      <div className="p-4 md:p-6">
        <p className="text-muted">Loading</p>
        <WakingNotice />
      </div>
    );
  } else if (!info.isAvailable) {
    content = <p className="p-4 text-muted md:p-6">AI is not available on this server.</p>;
  } else content = <Chat info={info} />;

  return (
    <>
      <PageTitle>AI assistant</PageTitle>
      <DetailHeader
        title="AI assistant"
        subtitle="Google Gemini"
        image={<AiAvatar />}
        backTo="/chats"
        backLabel="Back to chats"
        action={turns.length > 0 && <Button onClick={() => setClearing(true)}>Clear chat</Button>}
      />
      {content}
      {isClearing && <ClearDialog onClose={() => setClearing(false)} />}
    </>
  );
}
