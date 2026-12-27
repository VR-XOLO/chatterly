import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { iconButton } from '../../components/buttonStyles.js';
import { CloseIcon } from '../../components/icons.jsx';
import { cn } from '../../lib/cn.js';
import { AiSettings } from '../ai/AiSettings.jsx';
import { SharedFiles } from '../attachments/SharedFiles.jsx';
import { GroupInfo } from '../groups/GroupInfo.jsx';
import { ProfilePhoto } from '../people/ProfilePhoto.jsx';
import { InfoCard } from './InfoCard.jsx';
import { isGroup } from './conversationsSlice.js';

function PersonInfo({ conversation }) {
  const myId = useSelector((state) => state.session.user.id);
  const { name, username, about, avatarUrl } = conversation.person;
  return (
    <>
      <section className="px-5 pb-4">
        <ProfilePhoto name={name} src={avatarUrl} size="lg" />
        <h2 className="mt-3 text-xl font-bold wrap-anywhere">{name}</h2>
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
  const header = (
    <header className="flex min-h-14 items-center justify-between pt-2 pr-2 pl-5">
      <h1 id="info-title" className="text-lg font-semibold">
        {isGroup(conversation) ? 'Group info' : 'Chat info'}
      </h1>
      <Link
        to={closePath}
        aria-label="Close"
        title="Close"
        className={cn(iconButton, 'text-muted hover:bg-hover')}
      >
        <CloseIcon />
      </Link>
    </header>
  );
  return (
    <aside
      aria-labelledby="info-title"
      className="flex min-h-0 w-full flex-col gap-3 max-xl:overflow-y-auto max-xl:bg-surface md:max-xl:rounded-r-xl xl:w-84 xl:shrink-0"
    >
      {isGroup(conversation) ? (
        <GroupInfo group={conversation} header={header} />
      ) : (
        <InfoCard className="xl:flex-1">
          {header}
          <PersonInfo conversation={conversation} />
        </InfoCard>
      )}
    </aside>
  );
}
