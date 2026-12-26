import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { copyText } from '../toast/copyText.js';
import { DeleteDialog } from './DeleteDialog.jsx';
import { ForwardDialog } from './ForwardDialog.jsx';
import { setReaction } from './messageActions.js';
import { MessageMenu } from './MessageMenu.jsx';
import { messagesActions } from './messagesSlice.js';
import { ReactionList, ReactionPicker } from './ReactionDialogs.jsx';

/**
 * The menu of a message and everything it opens. It belongs to the list and not to the row,
 * because rows go away while scrolling. Returns { openMenu, openReactions, elements }.
 */
export function useMessageActions({ conversation, items, myId, nameOf }) {
  const dispatch = useDispatch();
  const { id } = conversation;
  const canReply = conversation.status === 'accepted';
  const [menu, setMenu] = useState(null);
  // { type, message, at }
  const [dialog, setDialog] = useState(null);
  const closeDialog = () => setDialog(null);
  const [closeMenu] = useState(() => ({ refocus, button }) => {
    setMenu(null);
    if (refocus) button?.focus();
  });

  const react = (message, emoji) => {
    const current = items.find((item) => item.id === message.id) ?? message;
    const mine = current.reactions?.find(({ userId }) => userId === myId)?.emoji;
    dispatch(setReaction(message.id, emoji === mine ? null : emoji));
  };

  const onAction = (action, message, value) => {
    if (action === 'react') react(message, value);
    else if (action === 'copy') dispatch(copyText(message.text));
    else if (action === 'reply') dispatch(messagesActions.replyStarted({ id, message }));
    else if (action === 'edit') dispatch(messagesActions.editStarted({ id, message }));
    else setDialog({ type: action, message, at: Date.now() });
  };

  const reactions = items.find((item) => item.id === dialog?.message.id)?.reactions ?? [];

  return {
    openMenu: (row, button, point) => setMenu({ row, button, point, at: Date.now() }),
    openReactions: (message) => setDialog({ type: 'reactions', message }),
    elements: (
      <>
        {menu && (
          <MessageMenu
            key={menu.at}
            opened={menu}
            myId={myId}
            canReply={canReply}
            onAction={onAction}
            onClose={closeMenu}
          />
        )}
        {dialog?.type === 'forward' && (
          <ForwardDialog message={dialog.message} onClose={closeDialog} />
        )}
        {dialog?.type === 'delete' && (
          <DeleteDialog message={dialog.message} at={dialog.at} onClose={closeDialog} />
        )}
        {dialog?.type === 'pickReaction' && (
          <ReactionPicker
            onClose={closeDialog}
            onPick={(emoji) => {
              closeDialog();
              dispatch(setReaction(dialog.message.id, emoji));
            }}
          />
        )}
        {dialog?.type === 'reactions' && reactions.length > 0 && (
          <ReactionList
            reactions={reactions}
            myId={myId}
            nameOf={nameOf}
            onClose={closeDialog}
            onRemove={
              canReply &&
              (() => {
                closeDialog();
                dispatch(setReaction(dialog.message.id, null));
              })
            }
          />
        )}
      </>
    ),
  };
}
