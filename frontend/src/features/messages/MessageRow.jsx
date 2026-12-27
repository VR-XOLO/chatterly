import { useRef } from 'react';
import { AiAvatar, Avatar } from '../../components/Avatar.jsx';
import { Button } from '../../components/Button.jsx';
import { MoreIcon } from '../../components/icons.jsx';
import { nameColour } from '../../components/person.js';
import { cn } from '../../lib/cn.js';
import { formatDay, formatTime } from '../../lib/format.js';
import { linkify } from '../../lib/linkify.js';
import { AiProgress, AiText } from '../ai/AiText.jsx';
import { FileRow } from '../attachments/FileRow.jsx';
import { GifView } from '../gifs/GifView.jsx';
import { PhotoGrid } from '../attachments/PhotoGrid.jsx';
import { VoicePlayer } from '../voice/VoicePlayer.jsx';
import { Quote } from './Quote.jsx';
import { Receipt } from './Receipt.jsx';
import { useLongPress } from './useLongPress.js';

const MessageText = ({ text }) => (
  <span>
    {linkify(text).map((part, index) =>
      part.url ? (
        <a
          key={index}
          href={part.url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          {part.url}
        </a>
      ) : (
        part
      ),
    )}
  </span>
);

/** Every emoji once, and how many people reacted. */
function Reactions({ reactions, isMine, onOpen }) {
  const emojis = [...new Set(reactions.map(({ emoji }) => emoji))];
  const count = reactions.length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'mr-auto flex min-h-7 items-center gap-1 rounded-sm px-2 text-sm font-semibold pointer-coarse:min-h-8',
        isMine ? 'bg-shade outline-on-accent' : 'bg-selected hover:bg-fill',
      )}
    >
      <span>{emojis.join(' ')}</span>
      {count > 1 && <span>{count}</span>}
      <span className="sr-only">{count === 1 ? ', 1 reaction' : ' reactions'}</span>
    </button>
  );
}

/** The time of a message, and how far mine got. In groups that opens the details. */
function Status({ row, receipt, onShowInfo }) {
  if (row.status !== 'sent') return <span>Sending</span>;
  const time = formatTime(row.createdAt);
  if (!row.isMine) return <span>{time}</span>;
  const content = (
    <>
      {time} <Receipt value={receipt} isOnAccent={!row.deletedAt} />
    </>
  );
  if (!onShowInfo) return <span>{content}</span>;
  return (
    <button
      type="button"
      onClick={() => onShowInfo(row)}
      className={cn('min-h-6 rounded-sm hover:underline', !row.deletedAt && 'outline-on-accent')}
    >
      {content}
      <span className="sr-only">, message info</span>
    </button>
  );
}

/** The corner that points at the writer, cut like the one in the logo. */
const Tail = ({ isMine }) => (
  <svg
    viewBox="0 0 16 11"
    aria-hidden="true"
    className={cn(
      'pointer-events-none absolute top-[calc(100%-0.5px)] h-2.75 w-4',
      isMine ? 'right-0 fill-accent' : 'left-0 fill-bubble',
    )}
  >
    <path d={isMine ? 'M16 0H0l16 11z' : 'M0 0h16L0 11z'} />
  </svg>
);

/**
 * Spacing is padding, never margin, because the list measures each row. Groups show the
 * sender's name, which showName asks for.
 */
export function MessageRow({
  row,
  receipt,
  senderName,
  senderPhoto,
  showName,
  systemMessage,
  onShowInfo,
  onOpenPhoto,
  onOpenMenu,
  onOpenReactions,
  onJump,
  quotedName,
  isHighlighted,
  onRetry,
  onRemove,
  onStop,
  onSummarize,
}) {
  const button = useRef(null);
  const hasMenu = row.status === 'sent' && !systemMessage;
  const press = useLongPress((point) => onOpenMenu(row, button.current, point));
  // The list cannot measure a row without any height.
  if (row.isHidden) return <div className="h-px" />;
  const { isMine, status, attachments, replyTo, deletedAt } = row;
  const photos = attachments.filter(({ kind }) => kind === 'image');
  const files = attachments.filter(({ kind }) => kind === 'file');
  const voices = attachments.filter(({ kind }) => kind === 'voice');
  const gif = attachments.find(({ kind }) => kind === 'gif');
  const hasPicture = photos.length > 0 || Boolean(gif);
  const isAnswering = status === 'answering';
  const hasTail = row.isGroupEnd && !deletedAt;
  const hasStatus = !['failed', 'answering'].includes(status);
  return (
    <div
      className={cn(
        'px-4 transition-colors duration-300 md:px-5',
        row.isGroupEnd ? 'pb-4' : 'pb-1',
        isHighlighted && 'bg-mark',
      )}
    >
      {row.isNewDay && (
        <p className="pt-1 pb-3 text-center text-sm font-semibold text-muted">
          <time className="inline-block rounded-md bg-surface px-3.5 py-1">
            {formatDay(row.createdAt)}
          </time>
        </p>
      )}
      {row.isFirstUnread && (
        <div className="pt-1 pb-3">
          <div className="flex min-h-10 items-center justify-between rounded-lg bg-mark py-1 pr-1 pl-4">
            <p className="font-semibold text-link">New messages</p>
            {onSummarize && (
              <Button variant="light" onClick={onSummarize}>
                Summarise unread
              </Button>
            )}
          </div>
        </div>
      )}
      {systemMessage ? (
        <p className="px-6 text-center text-sm wrap-anywhere text-muted">{systemMessage}</p>
      ) : (
        <div className={cn('flex flex-col', isMine ? 'items-end' : 'items-start')}>
          <div className={cn('flex w-full items-end gap-2.5', isMine && 'justify-end')}>
            {!isMine && (
              // With one other person, phones have no room to repeat their face.
              <span className={cn('w-9 shrink-0', !showName && !row.isAi && 'max-md:hidden')}>
                {row.isGroupEnd &&
                  (row.isAi ? (
                    <AiAvatar size="sm" />
                  ) : (
                    <Avatar name={senderName} src={senderPhoto} size="sm" />
                  ))}
              </span>
            )}
            <div
              className={cn(
                'group relative flex max-w-[min(82%,34rem)] min-w-0 flex-col gap-1.5 rounded-lg',
                'pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]',
                hasPicture ? 'p-1.5' : 'px-3.5 py-2',
                deletedAt && 'border border-line-strong text-muted',
                !deletedAt && (isMine ? 'bg-accent text-on-accent' : 'bg-bubble'),
                hasTail && (isMine ? 'rounded-br-none' : 'rounded-bl-none'),
              )}
              {...(hasMenu && press)}
            >
              <span className="sr-only">{isMine ? 'You' : senderName}: </span>
              {(showName || row.isAi) && !isMine && row.isGroupStart && (
                <span
                  aria-hidden="true"
                  className={cn(
                    '-mb-1 max-w-full truncate text-sm font-bold',
                    hasPicture && 'px-2',
                    row.isAi ? 'text-link' : nameColour(senderName),
                  )}
                >
                  {senderName}
                </span>
              )}
              {row.isForwarded && (
                <span className={cn('text-sm', hasPicture && 'px-2', !isMine && 'text-muted')}>
                  Forwarded
                </span>
              )}
              {replyTo && (
                <button
                  type="button"
                  onClick={() => onJump(replyTo.seq)}
                  className={cn(
                    'self-stretch rounded-md px-3 py-1.5 text-left text-sm',
                    !hasPicture && '-mx-1.5',
                    isMine ? 'bg-shade outline-on-accent' : 'bg-panel',
                  )}
                >
                  <span className="sr-only">Reply to </span>
                  <Quote name={quotedName} quote={replyTo} isOnAccent={isMine} />
                </button>
              )}
              {deletedAt && (
                <p>{isMine ? 'You deleted this message' : 'This message was deleted'}</p>
              )}
              {photos.length > 0 && (
                <PhotoGrid photos={photos} onOpen={(photo) => onOpenPhoto(photo)} />
              )}
              {gif && <GifView gif={gif} />}
              {voices.map(({ url, thumbUrl, duration, peaks }, index) => (
                <VoicePlayer
                  key={index}
                  // Before it is sent, it plays from this device.
                  src={url ?? thumbUrl}
                  duration={duration}
                  peaks={peaks}
                />
              ))}
              {files.map((file, index) => (
                <div
                  key={index}
                  className={cn(
                    'w-76 max-w-full rounded-md pr-1 pl-2 text-ink',
                    photos.length === 0 && '-mx-1.5 max-w-[calc(100%+0.75rem)]',
                    isMine ? 'bg-surface' : 'bg-panel',
                  )}
                >
                  <FileRow file={file} />
                </div>
              ))}
              {row.isAi && !deletedAt && <AiText text={row.text} status={row.aiStatus} />}
              {row.text && !row.isAi && (
                <p
                  className={cn(
                    'max-w-full wrap-anywhere whitespace-pre-wrap',
                    hasPicture && 'px-2',
                  )}
                >
                  <MessageText text={row.text} />
                </p>
              )}
              {(hasStatus || row.reactions.length > 0) && (
                <div
                  className={cn(
                    '-mt-0.5 flex items-center justify-end gap-2 text-xs',
                    hasPicture && 'px-2',
                    (!isMine || deletedAt) && 'text-muted',
                  )}
                >
                  {row.reactions.length > 0 && (
                    <Reactions
                      reactions={row.reactions}
                      isMine={isMine}
                      onOpen={() => onOpenReactions(row)}
                    />
                  )}
                  {row.editedAt && !deletedAt && <span>Edited</span>}
                  {hasStatus && <Status row={row} receipt={receipt} onShowInfo={onShowInfo} />}
                </div>
              )}
              {hasTail && <Tail isMine={isMine} />}
              {hasMenu && (
                <button
                  ref={button}
                  type="button"
                  aria-label="Message actions"
                  aria-haspopup="menu"
                  title="Message actions"
                  onClick={() => onOpenMenu(row, button.current)}
                  className={cn(
                    'absolute top-0 grid size-8 place-items-center rounded-sm text-muted opacity-0',
                    'group-hover:opacity-100 hover:bg-hover focus-visible:opacity-100',
                    // Phones use a long press. Screen readers still find the button.
                    'pointer-coarse:pointer-events-none pointer-coarse:sr-only',
                    isMine ? 'right-full mr-1' : 'left-full ml-1',
                  )}
                >
                  <MoreIcon />
                </button>
              )}
            </div>
          </div>
          {status === 'failed' && (
            <div className="flex items-center pt-1 text-sm">
              <span className="mr-1 text-error">Not sent</span>
              <Button variant="ghost" onClick={onRetry}>
                Retry
              </Button>
              <Button variant="ghost" onClick={() => onRemove(row.key)}>
                Remove
              </Button>
            </div>
          )}
          {isAnswering && (
            <div className="pt-2 pl-11.5">
              <AiProgress isWaiting={row.isWaiting} onStop={onStop} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
