import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { TextArea } from '../../components/TextArea.jsx';
import {
  useLazyFindDirectQuery,
  useStartDirectMutation,
} from '../conversations/conversationsApi.js';
import { pathOf } from '../conversations/conversationsSlice.js';
import { PeopleSearch } from './PeopleSearch.jsx';
import { PersonSummary } from './PersonSummary.jsx';

/** Find a person, then write the first message. Mount it to open it. */
export function NewChatDialog({ onClose, onNewGroup }) {
  const navigate = useNavigate();
  const [person, setPerson] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  // One id per message, so trying again after a lost reply cannot send it twice.
  const [clientId, setClientId] = useState(() => crypto.randomUUID());
  const [findDirect] = useLazyFindDirectQuery();
  const [startDirect, { isLoading }] = useStartDirectMutation();

  const goTo = (conversation) => {
    onClose();
    navigate(pathOf(conversation));
  };

  const pick = async (picked) => {
    setError(null);
    const { data, error: problem } = await findDirect(picked.id);
    if (problem) setError(problem.message);
    else if (data.conversation) goTo(data.conversation);
    else setPerson(picked);
  };

  const send = async (event) => {
    event.preventDefault();
    if (text.trim() === '') {
      setError('Write a message');
      return;
    }
    setError(null);
    const { data, error: problem } = await startDirect({ userId: person.id, text, clientId });
    if (problem) setError(problem.details?.[0]?.message ?? problem.message);
    else goTo(data.conversation);
  };

  if (!person) {
    return (
      <Dialog
        open
        onClose={onClose}
        title="New chat"
        actions={<Button onClick={onNewGroup}>New group</Button>}
      >
        <PeopleSearch onPick={pick} />
        <p role="alert" className="mt-2 text-error empty:hidden">
          {error}
        </p>
      </Dialog>
    );
  }

  return (
    <Dialog open onClose={onClose} title={`Write to ${person.name}`}>
      <form onSubmit={send} className="grid gap-4">
        <PersonSummary person={person} hasPhotoView />
        <TextArea
          label="First message"
          maxLength={4000}
          autoFocus
          value={text}
          error={error}
          onChange={(event) => {
            setText(event.target.value);
            setClientId(crypto.randomUUID());
          }}
        />
        <p className="text-sm text-muted">
          {person.name} can accept or decline. You can write more once they accept.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setPerson(null)}>Choose someone else</Button>
          <Button type="submit" variant="primary" loading={isLoading} loadingText="Sending">
            Send request
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
