import { useSelector } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { formatListTime } from '../../lib/format.js';
import { useGetSummaryQuery } from './aiApi.js';

function Point({ point: { text, sources }, whoIs, onJump }) {
  return (
    <li className="py-3 first:pt-0">
      <p className="wrap-anywhere">{text}</p>
      <ul className="mt-1 flex flex-wrap gap-x-4" aria-label="Messages this came from">
        {sources.map(({ seq, senderId, createdAt }) => (
          <li key={seq} className="max-w-full">
            <button
              type="button"
              onClick={() => onJump(seq)}
              className="max-w-full truncate rounded-sm text-sm text-link underline pointer-coarse:min-h-11"
            >
              {whoIs(senderId)}, {formatListTime(createdAt)}
            </button>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** What I missed. range is { after, upTo }, and stays the same while more messages arrive. */
export function SummaryDialog({ id, range, whoIs, onJump, onClose }) {
  const userId = useSelector((state) => state.session.user.id);
  const { data, error, isFetching, refetch } = useGetSummaryQuery({ id, userId, ...range });
  const isWriting = isFetching || (!data && !error);

  return (
    <Dialog open onClose={onClose} title="AI summary of unread messages">
      <div aria-live="polite">
        {isWriting && <p className="text-muted">Google Gemini is reading the messages</p>}
        {!isWriting && error && (
          <>
            <p className="mb-3">{error.message}</p>
            {error.code !== 'NOTHING_TO_SUMMARISE' && <Button onClick={refetch}>Try again</Button>}
          </>
        )}
        {!isWriting && !error && (
          <>
            <ul className="max-h-[55dvh] divide-y divide-line overflow-y-auto">
              {data.points.map((point) => (
                <Point key={point.text} point={point} whoIs={whoIs} onJump={onJump} />
              ))}
            </ul>
            <p className="border-t border-line pt-3 text-sm text-muted">
              {data.messageCount === 1
                ? 'Made from 1 message.'
                : `Made from ${data.isShortened ? 'the newest ' : ''}${data.messageCount} messages.`}{' '}
              Photos and files are not included. AI can be wrong, so check the messages it links to.
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}
