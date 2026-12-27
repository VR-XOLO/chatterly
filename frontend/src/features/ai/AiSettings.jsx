import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { isGroup } from '../conversations/conversationsSlice.js';
import { toastShown } from '../toast/toastSlice.js';
import { useGetAiInfoQuery, useSetAiSwitchMutation } from './aiApi.js';

/** Says what is sent, to whom and from when, before anything is. */
function TurnOnDialog({ conversation, onTurnOn, onClose }) {
  const { data: info, error, refetch } = useGetAiInfoQuery();
  const [isBusy, setBusy] = useState(false);
  const turnOn = async () => {
    setBusy(true);
    await onTurnOn();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Turn on AI in this chat?"
      actions={
        <>
          <Button data-autofocus onClick={onClose}>
            Cancel
          </Button>
          {error ? (
            <Button variant="primary" onClick={refetch}>
              Try again
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={!info?.isAvailable}
              loading={isBusy}
              loadingText="Turning on"
              onClick={turnOn}
            >
              Turn on AI
            </Button>
          )}
        </>
      }
    >
      {error && <p>{error.message}</p>}
      {!error && !info && <p className="text-muted">Loading</p>}
      {info && !info.isAvailable && <p>AI is not available on this server.</p>}
      {info?.isAvailable && (
        <div className="space-y-3">
          <p>
            When someone here writes @ai in a message, the AI answers for everyone to see. For that,
            Chatterly sends recent messages from this chat to Google Gemini, with the names of the
            people who wrote them. The same happens when someone asks for a summary of their unread
            messages, which only they see.
          </p>
          <p>
            Only messages written after you turn this on can be sent. Photos and files stay out.
          </p>
          <p>
            {info.isPaidTier
              ? 'Google does not use them to improve its products.'
              : 'Google may use them to improve its products, and people at Google may read them. Do not turn this on in chats with private or confidential messages.'}
          </p>
          <p>
            {isGroup(conversation)
              ? 'All members will see that you turned it on. Any admin can turn it off again.'
              : `${conversation.person.name} will see that you turned it on. Both of you can turn it off again.`}
          </p>
        </div>
      )}
    </Dialog>
  );
}

/** The AI switch of one chat, in the info panel. */
export function AiSettings({ conversation }) {
  const dispatch = useDispatch();
  const [setSwitch, { isLoading }] = useSetAiSwitchMutation();
  const [isAsking, setAsking] = useState(false);
  const { id, isAiOn, role } = conversation;
  const canChange = !isGroup(conversation) || role === 'admin';

  const change = async (isOn) => {
    const { error } = await setSwitch({ id, isOn });
    if (error) dispatch(toastShown({ message: error.message, tone: 'error' }));
    setAsking(false);
  };

  return (
    <section className="mx-3 rounded-lg bg-panel px-4 py-3">
      <div className="flex min-h-8.5 items-center justify-between gap-2">
        <h2 className="font-semibold">{isAiOn ? 'AI is on' : 'AI is off'}</h2>
        {canChange && !isAiOn && <Button onClick={() => setAsking(true)}>Turn on AI</Button>}
        {canChange && isAiOn && (
          <Button loading={isLoading} loadingText="Turning off" onClick={() => change(false)}>
            Turn off AI
          </Button>
        )}
      </div>
      <p className="mt-1 text-sm text-muted">
        {isAiOn
          ? 'Write @ai in a message to ask it something, or get a summary when you have many unread messages. It can only read messages from after it was turned on.'
          : 'Nothing from this chat is sent to an AI.'}
        {!canChange && ' Only admins can change this.'}
      </p>
      {isAsking && (
        <TurnOnDialog
          conversation={conversation}
          onTurnOn={() => change(true)}
          onClose={() => setAsking(false)}
        />
      )}
    </section>
  );
}
