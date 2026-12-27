import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { LazyEmojiPicker } from '../emoji/LazyEmojiPicker.jsx';

export function ReactionPicker({ onPick, onClose }) {
  return (
    <Dialog open onClose={onClose} title="React">
      <div className="-mx-2 h-[min(22rem,60dvh)]">
        <LazyEmojiPicker onPick={onPick} />
      </div>
    </Dialog>
  );
}

/** Who reacted with what. */
export function ReactionList({ reactions, myId, nameOf, onRemove, onClose }) {
  return (
    <Dialog open onClose={onClose} title="Reactions">
      <ul className="max-h-96 divide-y divide-line overflow-y-auto">
        {reactions.map(({ userId, emoji }) => (
          <li key={userId} className="flex min-h-12 items-center gap-3">
            <span className="text-xl">{emoji}</span>
            <span className="min-w-0 flex-1 truncate">
              {userId === myId ? 'You' : nameOf(userId)}
            </span>
            {userId === myId && onRemove && (
              <Button variant="ghost" onClick={onRemove}>
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
