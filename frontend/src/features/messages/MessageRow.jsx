import { useRef } from 'react';
import { Button } from '../../components/Button.jsx';
import { MoreIcon } from '../../components/icons.jsx';
import { cn } from '../../lib/cn.js';
import { formatDay, formatTime } from '../../lib/format.js';
import { linkify } from '../../lib/linkify.js';
import { AiProgress, AiText } from '../ai/AiText.jsx';
import { FileRow } from '../attachments/FileRow.jsx';
import { PhotoGrid } from '../attachments/PhotoGrid.jsx';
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
function Reactions({ reactions, onOpen }) {
  const emojis = [...new Set(reactions.map(({ emoji }) => emoji))];
  const count = reactions.length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-7 items-center gap-1 rounded-md border border-line px-1.5 text-sm hover:bg-panel pointer-coarse:min-h-9"
    >
      <span>{emojis.join(' ')}</span>
      {count > 1 && <span className="text-muted">{count}</span>}
      <span className="sr-only">{count === 1 ? ', 1 reaction' : ' reactions'}</span>
    </button>
  );
}

/** The time below a run of messages, and how far mine got. In groups that opens the details. */
function Status({ row, receipt, onShowInfo }) {
  if (row.status !== 'sent') return <span className="pt-0.5 text-sm text-muted">Sending</span>;
  const time = formatTime(row.createdAt);
  if (!row.isMine) return <span className="pt-0.5 text-sm text-muted">{time}</span>;
  const content = (
    <>
      {time} <Receipt value={receipt} />
    </>
  );
  if (!onShowInfo) return <span className="pt-0.5 text-sm text-muted">{content}</span>;
  return (
    <button
      type="button"
      onClick={() => onShowInfo(row)}
      className="rounded-sm pt-0.5 text-sm text-muted hover:underline pointer-coarse:min-h-11"
    >
      {content}
      <span className="sr-only">, message info</span>
    </button>
  );
}

/**
 * Spacing is padding, never margin, because the list measures each row. Groups show the
 * sender's name above, which showName asks for.
 */
export function MessageRow({
  row,
  receipt,
  senderName,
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
  return (
    <div
      className={cn(
        'px-4 transition-colors duration-300 md:px-6',
        row.isGroupEnd ? 'pb-3' : 'pb-0.5',
        isHighlighted && 'bg-selected',
      )}
    >
      {row.isNewDay && (
        <p className="pt-2 pb-3 text-center text-sm text-muted">{formatDay(row.createdAt)}</p>
      )}
      {row.isFirstUnread && (
        <div className="pt-1 pb-2">
          <div className="flex items-end justify-between border-b border-accent pb-0.5">
            <p className="text-sm font-semibold text-link">New messages</p>
            {onSummarize && (
              <Button className="mb-1" onClick={onSummarize}>
                Summarise unread
              </Button>
            )}
          </div>
        </div>
      )}
      {systemMessage ? (
        <p className="text-center text-sm wrap-anywhere text-muted">{systemMessage}</p>
      ) : (
        <div className={cn('flex flex-col', isMine ? 'items-end' : 'items-start')}>
          {(showName || row.isAi) && !isMine && row.isGroupStart && (
            <span
              aria-hidden="true"
              className="max-w-full truncate pb-0.5 text-sm font-semibold text-muted"
            >
              {senderName}
            </span>
          )}
          <div
            className={cn(
              'group relative flex max-w-[min(85%,38rem)] flex-col gap-1',
              'pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]',
              isMine ? 'items-end' : 'items-start',
            )}
            {...(hasMenu && press)}
          >
            <span className="sr-only">{isMine ? 'You' : senderName}: </span>
            {row.isForwarded && <span className="text-sm text-muted">Forwarded</span>}
            {replyTo && (
              <button
                type="button"
                onClick={() => onJump(replyTo.seq)}
                className="max-w-full rounded-md bg-selected px-2.5 py-1.5 text-left text-sm"
              >
                <span className="sr-only">Reply to </span>
                <Quote name={quotedName} quote={replyTo} />
              </button>
            )}
            {deletedAt && (
              <p className="rounded-md border border-line px-2.5 py-1.5 text-muted">
                {isMine ? 'You deleted this message' : 'This message was deleted'}
              </p>
            )}
            {photos.length > 0 && (
              <PhotoGrid photos={photos} onOpen={(photo) => onOpenPhoto(photo)} />
            )}
            {files.map((file, index) => (
              <div
                key={index}
                className="w-80 max-w-full rounded-md border border-line pr-1 pl-2.5"
              >
                <FileRow file={file} />
              </div>
            ))}
            {row.isAi && !deletedAt && <AiText text={row.text} status={row.aiStatus} />}
            {row.text && !row.isAi && (
              <p
                className={cn(
                  'max-w-full rounded-md px-2.5 py-1.5 wrap-anywhere whitespace-pre-wrap',
                  isMine ? 'bg-accent text-on-accent' : 'bg-panel',
                )}
              >
                <MessageText text={row.text} />
                {row.editedAt && <span className="ml-2 text-sm opacity-85">Edited</span>}
              </p>
            )}
            {row.reactions.length > 0 && (
              <Reactions reactions={row.reactions} onOpen={() => onOpenReactions(row)} />
            )}
            {hasMenu && (
              <button
                ref={button}
                type="button"
                aria-label="Message actions"
                aria-haspopup="menu"
                title="Message actions"
                onClick={() => onOpenMenu(row, button.current)}
                className={cn(
                  'absolute top-0 grid size-8 place-items-center rounded-md text-muted opacity-0',
                  'group-hover:opacity-100 hover:bg-panel focus-visible:opacity-100',
                  // Phones use a long press. Screen readers still find the button.
                  'pointer-coarse:pointer-events-none pointer-coarse:sr-only',
                  isMine ? 'right-full mr-1' : 'left-full ml-1',
                )}
              >
                <MoreIcon />
              </button>
            )}
          </div>
          {status === 'failed' && (
            <div className="flex items-center text-sm">
              <span className="mr-1 text-error">Not sent</span>
              <Button variant="ghost" onClick={onRetry}>
                Retry
              </Button>
              <Button variant="ghost" onClick={() => onRemove(row.key)}>
                Remove
              </Button>
            </div>
          )}
          {status === 'answering' && <AiProgress isWaiting={row.isWaiting} onStop={onStop} />}
          {!['failed', 'answering'].includes(status) && row.isGroupEnd && (
            <Status row={row} receipt={receipt} onShowInfo={onShowInfo} />
          )}
        </div>
      )}
    </div>
  );
}
