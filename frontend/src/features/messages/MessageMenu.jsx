import { MenuList } from '../../components/Menu.jsx';
import { cn } from '../../lib/cn.js';
import { QUICK } from './emojis.js';

const EDIT_WINDOW_MS = 15 * 60_000;

/**
 * What can be done with a message. opened is { row, button, point, at }: the message, the button
 * that gets the focus back, where to show the menu if not there, and when it was opened.
 */
export function MessageMenu({ opened, myId, canReply, canForward = true, onAction, onClose }) {
  const { row, button, point, at } = opened;
  const close = ({ refocus }) => onClose({ refocus, button });
  const { isMine, text, deletedAt, reactions } = row;
  const canEdit =
    isMine && !row.isForwarded && at - new Date(row.createdAt).getTime() < EDIT_WINDOW_MS;
  const mine = reactions.find(({ userId }) => userId === myId)?.emoji;

  const items = [
    !deletedAt && canReply && ['Reply', 'reply'],
    !deletedAt && canForward && !row.isAi && ['Forward', 'forward'],
    !deletedAt && text && ['Copy text', 'copy'],
    !deletedAt && canEdit && ['Edit', 'edit'],
    ['Delete', 'delete'],
  ].filter(Boolean);
  const act = (action, value) => {
    close({ refocus: true });
    onAction(action, row, value);
  };

  return (
    <MenuList
      label="Message actions"
      buttonRef={{ current: button }}
      point={point}
      onClose={close}
      items={items.map(([label, action]) => ({
        label,
        isDanger: action === 'delete',
        onSelect: () => onAction(action, row),
      }))}
    >
      {!deletedAt && canReply && (
        <div className="mb-1 flex border-b border-line px-1 pb-1">
          {QUICK.map(([emoji, name]) => (
            <button
              key={emoji}
              type="button"
              role="menuitemradio"
              aria-checked={emoji === mine}
              aria-label={name}
              title={name}
              tabIndex={-1}
              onClick={() => act('react', emoji)}
              className={cn(
                'grid size-9 place-items-center rounded-sm text-xl hover:bg-panel pointer-coarse:size-11',
                emoji === mine && 'bg-selected',
              )}
            >
              {emoji}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => act('pickReaction')}
            className="rounded-sm px-2 text-sm font-semibold text-link hover:bg-panel"
          >
            More <span className="sr-only">reactions</span>
          </button>
        </div>
      )}
    </MenuList>
  );
}
