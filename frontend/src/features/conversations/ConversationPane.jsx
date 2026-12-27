import { useDispatch, useSelector } from 'react-redux';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { InfoIcon } from '../../components/icons.jsx';
import { iconButton } from '../../components/buttonStyles.js';
import { cn } from '../../lib/cn.js';
import { Composer } from '../messages/Composer.jsx';
import { MessageList } from '../messages/MessageList.jsx';
import { usePresenceText } from '../presence/usePresenceText.js';
import { InfoPanel } from './InfoPanel.jsx';
import { DetailHeader, Pane } from '../shell/Columns.jsx';
import { ProfilePhoto } from '../people/ProfilePhoto.jsx';
import { PageTitle } from '../shell/PageTitle.jsx';
import { selectTypingText } from '../typing/typingSlice.js';
import { toastShown } from '../toast/toastSlice.js';
import {
  useAcceptRequestMutation,
  useDeclineRequestMutation,
  useGetConversationQuery,
} from './conversationsApi.js';
import { faceOf, isGroup, pathOf, selectConversation } from './conversationsSlice.js';

function RequestActions({ conversation }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [accept, accepting] = useAcceptRequestMutation();
  const [decline, declining] = useDeclineRequestMutation();
  const { id, person } = conversation;
  const isBusy = accepting.isLoading || declining.isLoading;

  const answer = async (action, path) => {
    const { error } = await action(id);
    if (error) dispatch(toastShown({ message: error.message, tone: 'error' }));
    else navigate(path, { replace: true });
  };

  return (
    <>
      {person.about && <p className="mb-2 wrap-anywhere text-muted">{person.about}</p>}
      <p className="mb-3">
        {person.name} wants to chat with you. They are not told if you decline.
      </p>
      <div className="flex gap-2">
        <Button
          variant="primary"
          disabled={isBusy}
          loading={accepting.isLoading}
          loadingText="Accepting"
          onClick={() => answer(accept, `/chats/${id}`)}
        >
          Accept
        </Button>
        <Button
          disabled={isBusy}
          loading={declining.isLoading}
          loadingText="Declining"
          onClick={() => answer(decline, '/requests')}
        >
          Decline
        </Button>
      </div>
    </>
  );
}

function Footer({ conversation }) {
  const { status, isRequester, person } = conversation;
  if (status === 'accepted') return <Composer conversation={conversation} />;
  return (
    <div className="mx-4 mb-4 shrink-0 rounded-lg bg-surface p-4">
      {isRequester ? (
        <p className="text-muted">Request sent. You can write more once {person.name} accepts.</p>
      ) : (
        <RequestActions conversation={conversation} />
      )}
    </div>
  );
}

/** One chat or request. */
export function ConversationPane({ id, section }) {
  const { pathname } = useLocation();
  const { error, refetch } = useGetConversationQuery(id);
  const conversation = useSelector((state) => selectConversation(state, id));
  const presenceText = usePresenceText(conversation ?? {});
  const typingText = useSelector((state) => selectTypingText(state, id));
  const back = {
    backTo: `/${section}`,
    backLabel: section === 'requests' ? 'Back to requests' : 'Back to chats',
  };

  if (!conversation) {
    if (!error) {
      return (
        <Pane>
          <DetailHeader title="Loading" {...back} />
        </Pane>
      );
    }
    const isMissing = [400, 404].includes(error.status);
    return (
      <Pane>
        <DetailHeader title={isMissing ? 'Chat not found' : 'Chat not loaded'} {...back} />
        <div className="p-4 md:p-6">
          <p className="mb-3 text-muted">
            {isMissing ? 'It may have been removed, or the link is wrong.' : error.message}
          </p>
          {!isMissing && <Button onClick={refetch}>Try again</Button>}
        </div>
      </Pane>
    );
  }
  // For example a request that was accepted in another tab.
  const path = pathOf(conversation);
  if (path !== `/${section}/${id}`) return <Navigate to={path} replace />;

  const { name, avatarUrl, username } = faceOf(conversation);
  const { memberCount, status } = conversation;
  const inGroup = isGroup(conversation);
  const isInfoOpen = pathname === `${path}/info`;
  if (isInfoOpen && status !== 'accepted') return <Navigate to={path} replace />;
  const about = inGroup
    ? `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`
    : (presenceText ?? `@${username}`);

  return (
    <>
      <PageTitle>{name}</PageTitle>
      <Pane className={cn(isInfoOpen && 'max-xl:hidden')}>
        <DetailHeader
          title={name}
          note={conversation.isAiOn && 'AI on'}
          subtitle={typingText ?? about}
          image={<ProfilePhoto name={name} src={avatarUrl} />}
          action={
            status === 'accepted' && (
              <Link
                to={isInfoOpen ? path : `${path}/info`}
                aria-label={inGroup ? 'Group info' : 'Chat info'}
                title={inGroup ? 'Group info' : 'Chat info'}
                className={cn(iconButton, 'bg-surface text-link hover:bg-panel')}
              >
                <InfoIcon />
              </Link>
            )
          }
          {...back}
        />
        <MessageList conversation={conversation} canRead={status === 'accepted'} />
        <Footer conversation={conversation} />
      </Pane>
      {isInfoOpen && <InfoPanel conversation={conversation} closePath={path} />}
    </>
  );
}
