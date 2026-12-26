import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { MORE } from './emojis.js';

export function ReactionPicker({ onPick, onClose }) {
  return (
    <Dialog open onClose={onClose} title="React">
      <ul className="grid max-h-80 grid-cols-6 gap-1 overflow-y-auto sm:grid-cols-8">
        {MORE.map(([emoji, name]) => (
          <li key={emoji}>
            <button
              type="button"
              aria-label={name}
              title={name}
              onClick={() => onPick(emoji)}
              className="grid aspect-square w-full place-items-center rounded-sm text-2xl -outline-offset-2 hover:bg-panel"
            >
              {emoji}
            </button>
          </li>
        ))}
      </ul>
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
