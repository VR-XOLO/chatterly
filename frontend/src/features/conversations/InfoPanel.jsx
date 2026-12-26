import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Avatar } from '../../components/Avatar.jsx';
import { buttonStyles } from '../../components/buttonStyles.js';
import { AiSettings } from '../ai/AiSettings.jsx';
import { SharedFiles } from '../attachments/SharedFiles.jsx';
import { GroupInfo } from '../groups/GroupInfo.jsx';
import { isGroup } from './conversationsSlice.js';

function PersonInfo({ conversation }) {
  const myId = useSelector((state) => state.session.user.id);
  const { name, username, about, avatarUrl } = conversation.person;
  return (
    <>
      <section className="border-b border-line p-4">
        <Avatar name={name} src={avatarUrl} size="lg" />
        <h2 className="mt-3 text-lg font-bold wrap-anywhere">{name}</h2>
        <p className="text-muted">@{username}</p>
        {about && <p className="mt-2 wrap-anywhere">{about}</p>}
      </section>
      <AiSettings conversation={conversation} />
      <SharedFiles conversation={conversation} myId={myId} />
    </>
  );
}

/** The side panel of a chat. Phones show it instead of the messages. */
export function InfoPanel({ conversation, closePath }) {
  return (
    <aside
      aria-labelledby="info-title"
      className="flex min-h-0 w-full flex-col border-line lg:w-88 lg:shrink-0 lg:border-l"
    >
      <header className="flex min-h-14 shrink-0 items-center justify-between border-b border-line pr-1 pl-4">
        <h1 id="info-title" className="text-lg font-bold">
          {isGroup(conversation) ? 'Group info' : 'Chat info'}
        </h1>
        <Link to={closePath} className={buttonStyles({ variant: 'ghost' })}>
          Close
        </Link>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {isGroup(conversation) ? (
          <GroupInfo group={conversation} />
        ) : (
          <PersonInfo conversation={conversation} />
        )}
      </div>
    </aside>
  );
}
