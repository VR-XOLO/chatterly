import { lazy, Suspense, useState } from 'react';
import { useParams } from 'react-router';
import { Button } from '../components/Button.jsx';
import { AssistantRow } from '../features/assistant/AssistantRow.jsx';
import { ConversationList } from '../features/conversations/ConversationList.jsx';
import { ConversationPane } from '../features/conversations/ConversationPane.jsx';
import { NewGroupDialog } from '../features/groups/NewGroupDialog.jsx';
import { NewChatDialog } from '../features/people/NewChatDialog.jsx';
import { PageTitle } from '../features/shell/PageTitle.jsx';
import { Columns } from '../features/shell/Columns.jsx';

// Brings the Markdown reader, which nothing else needs.
const AssistantPane = lazy(async () => ({
  default: (await import('../features/assistant/AssistantPane.jsx')).AssistantPane,
}));

const SECTIONS = {
  chats: {
    title: 'Chats',
    empty: 'No chats yet. Choose "New chat" to find someone by username or email.',
    nothingPicked: 'Pick a chat to read it here.',
  },
  requests: {
    title: 'Requests',
    empty: 'No requests. When someone new writes to you, it appears here first.',
    nothingPicked: 'Pick a request to read and answer it.',
  },
};

export function ChatsPage({ section }) {
  const { id } = useParams();
  // "chat" or "group"
  const [adding, setAdding] = useState(null);
  const close = () => setAdding(null);
  const { title, empty, nothingPicked } = SECTIONS[section];
  const isAssistant = section === 'chats' && id === 'assistant';

  return (
    <>
      <Columns
        title={title}
        isDetailOpen={Boolean(id)}
        action={section === 'chats' && <Button onClick={() => setAdding('chat')}>New chat</Button>}
        list={
          <>
            {section === 'chats' && <AssistantRow />}
            <ConversationList key={section} filter={section} empty={empty} />
          </>
        }
      >
        {isAssistant && (
          <Suspense fallback={<p className="p-4 text-muted md:p-6">Loading</p>}>
            <AssistantPane />
          </Suspense>
        )}
        {!isAssistant && id && <ConversationPane key={id} id={id} section={section} />}
        {!id && (
          <>
            <PageTitle>{title}</PageTitle>
            <p className="m-auto p-6 text-muted">{nothingPicked}</p>
          </>
        )}
      </Columns>
      {/* Outside the columns, because phones hide the one that is not in use. */}
      {adding === 'chat' && <NewChatDialog onClose={close} onNewGroup={() => setAdding('group')} />}
      {adding === 'group' && <NewGroupDialog onClose={close} />}
    </>
  );
}
