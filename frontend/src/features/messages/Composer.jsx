import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { AttachIcon, EmojiIcon, MicrophoneIcon, SendIcon } from '../../components/icons.jsx';
import { ACCEPT } from '../../lib/files.js';
import { cn } from '../../lib/cn.js';
import { hasTouchKeyboard } from '../../lib/hooks.js';
import { mentionsAi } from '../ai/mention.js';
import { attachFiles, takeAttachments } from '../attachments/attachmentActions.js';
import { selectAttachments } from '../attachments/attachmentsSlice.js';
import { AttachmentTray } from '../attachments/AttachmentTray.jsx';
import { useFileDrop } from '../attachments/useFileDrop.js';
import { faceOf } from '../conversations/conversationsSlice.js';
import { EmojiPanel } from '../emoji/EmojiPanel.jsx';
import { useGetGifKeyQuery } from '../gifs/gifsApi.js';
import { useTypingSignal } from '../typing/useTypingSignal.js';
import { canRecord } from '../voice/recorder.js';
import { RecordingBar } from '../voice/RecordingBar.jsx';
import { useRecorder } from '../voice/useRecorder.js';
import { ComposingBanner } from './ComposingBanner.jsx';
import { isSendKey, useGrowingField } from './field.js';
import { saveEdit, send } from './messageActions.js';
import { useMentions } from './useMentions.jsx';
import { messagesActions, selectComposing, selectDraft } from './messagesSlice.js';

const MAX_LENGTH = 4000;
const NONE = [];
const count = new Intl.NumberFormat();

export function Composer({ conversation }) {
  const dispatch = useDispatch();
  const noteId = useId();
  const field = useRef(null);
  const { id } = conversation;
  const text = useSelector((state) => selectDraft(state, id));
  const signalTyping = useTypingSignal(id);
  const length = text.trim().length;
  const isTooLong = length > MAX_LENGTH;
  const picker = useRef(null);
  const composing = useSelector((state) => selectComposing(state, id));
  const isEditing = composing?.mode === 'edit';
  const [isSaving, setSaving] = useState(false);
  const attached = useSelector((state) => selectAttachments(state, id));
  // They belong to the next message, so they wait while an earlier one is edited.
  const files = isEditing ? NONE : attached;
  const isWaiting = files.some((file) => file.status !== 'ready');
  const hasContent =
    length > 0 || files.length > 0 || (isEditing && composing.message.attachments.length > 0);
  const canSend = hasContent && !isTooLong && !isWaiting && !isSaving;

  const mentions = useMentions({
    ...{ conversation, field, text, isDisabled: isEditing },
    onText: (value) => dispatch(messagesActions.draftChanged({ id, text: value })),
  });
  const isAsking = !isEditing && mentionsAi(text);

  const attach = (added) => {
    if (isEditing) return;
    dispatch(attachFiles(id, added));
    if (!hasTouchKeyboard()) field.current.focus();
  };
  const isDropping = useFileDrop(attach);

  const { data: gifs } = useGetGifKeyQuery();
  const hasGifs = Boolean(gifs?.key) && !isEditing;
  const emojiLabel = hasGifs ? 'Emoji and GIFs' : 'Emoji';
  const recorder = useRecorder(id);
  const isRecording = recorder.now !== null;
  // The field is hidden while recording. Afterwards the keyboard goes on from there.
  const wasRecording = useRef(false);
  useEffect(() => {
    if (wasRecording.current && !isRecording && !hasTouchKeyboard()) field.current.focus();
    wasRecording.current = isRecording;
  }, [isRecording]);
  const offersRecording = !hasContent && !isEditing && canRecord();
  const sendLabel = offersRecording ? 'Record a voice message' : 'Send';
  const mainLabel = isEditing ? undefined : sendLabel;

  const emojiButton = useRef(null);
  const [isEmojiOpen, setEmojiOpen] = useState(false);
  const nextCursor = useRef(null);
  const closeEmoji = useCallback(({ refocus = false } = {}) => {
    setEmojiOpen(false);
    if (refocus) field.current.focus();
  }, []);
  const insertEmoji = (emoji) => {
    const { selectionStart, selectionEnd } = field.current;
    const changed = text.slice(0, selectionStart) + emoji + text.slice(selectionEnd);
    nextCursor.current = selectionStart + emoji.length;
    dispatch(messagesActions.draftChanged({ id, text: changed }));
    if (!isEditing) signalTyping(changed);
  };
  // Goes out at once. What is being written stays for the next message.
  const sendGif = (gif) => {
    dispatch(send(id, '', { attachments: [gif], replyTo: composing?.message }));
    if (composing) endComposing();
    closeEmoji({ refocus: !hasTouchKeyboard() });
  };
  // React writes the text first, and the browser then moves the cursor to the end.
  useLayoutEffect(() => {
    if (nextCursor.current === null) return;
    field.current.setSelectionRange(nextCursor.current, nextCursor.current);
    nextCursor.current = null;
  }, [text]);

  useGrowingField(field, text);

  // On phones this would open the keyboard over the messages.
  useLayoutEffect(() => {
    if (!hasTouchKeyboard()) field.current.focus();
    // An unsent text that is still there continues at its end.
    const { length: end } = field.current.value;
    if (end > 0) field.current.setSelectionRange(end, end);
  }, []);

  const composingId = composing?.message.id;
  useEffect(() => {
    if (!composingId) return;
    field.current.focus();
    field.current.setSelectionRange(field.current.value.length, field.current.value.length);
  }, [composingId, isEditing]);

  const endComposing = () => dispatch(messagesActions.composingEnded(id));

  const save = async () => {
    setSaving(true);
    const isSaved =
      text.trim() === composing.message.text ||
      (await dispatch(saveEdit(composing.message.id, text.trim())));
    setSaving(false);
    if (isSaved) endComposing();
  };

  const submit = (event) => {
    event.preventDefault();
    if (!canSend) return;
    if (isEditing) {
      save();
      return;
    }
    dispatch(messagesActions.draftChanged({ id, text: '' }));
    signalTyping('');
    const replyTo = composing?.message;
    dispatch(send(id, text.trim(), { attachments: dispatch(takeAttachments(id)), replyTo }));
    endComposing();
  };

  const onKeyDown = (event) => {
    if (mentions.onKeyDown(event)) return;
    if (event.key === 'Escape' && composing && !isSaving) endComposing();
    if (isSendKey(event)) submit(event);
  };

  const onPaste = (event) => {
    const { files: pasted, types } = event.clipboardData;
    // Spreadsheets put a picture next to the copied text. There, the text is meant.
    if (pasted.length === 0 || types.includes('text/plain')) return;
    event.preventDefault();
    attach(pasted);
  };

  return (
    <div className="relative shrink-0 px-4 pt-1 pb-4">
      {/* Outside the form, so that Enter in its search does not send the message. */}
      {isEmojiOpen && (
        <EmojiPanel
          label={emojiLabel}
          buttonRef={emojiButton}
          onPick={insertEmoji}
          onPickGif={hasGifs ? sendGif : undefined}
          onClose={closeEmoji}
        />
      )}
      <form onSubmit={submit}>
        {isDropping && !isEditing && (
          <p className="mb-2 rounded-lg border border-dashed border-line-strong bg-selected p-4 text-center font-semibold">
            Drop to attach
          </p>
        )}
        <div className="rounded-lg bg-surface p-1.5 outline-line-strong focus-within:outline-[1.5px]">
          {composing && <ComposingBanner conversation={conversation} composing={composing} />}
          <AttachmentTray id={id} items={files} />
          {isRecording && (
            <RecordingBar now={recorder.now} onCancel={recorder.cancel} onStop={recorder.finish} />
          )}
          <div className={cn('relative items-end gap-1.5', isRecording ? 'hidden' : 'flex')}>
            {mentions.element}
            <Button
              variant="ghost"
              className="size-11 px-0!"
              aria-label="Attach files"
              title="Attach files"
              disabled={isEditing}
              onClick={() => picker.current.click()}
            >
              <AttachIcon />
            </Button>
            <Button
              ref={emojiButton}
              variant="ghost"
              className="-ml-1.5 size-11 px-0!"
              aria-label={emojiLabel}
              title={emojiLabel}
              aria-expanded={isEmojiOpen}
              onClick={() => (isEmojiOpen ? closeEmoji({ refocus: true }) : setEmojiOpen(true))}
            >
              <EmojiIcon />
            </Button>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              accept={ACCEPT}
              aria-label="Choose files"
              onChange={(event) => {
                attach([...event.target.files]);
                event.target.value = ''; // So the same file can be picked again.
              }}
            />
            <textarea
              {...mentions.fieldProps}
              ref={field}
              rows={1}
              aria-label={`Message to ${faceOf(conversation).name}`}
              aria-describedby={noteId}
              aria-invalid={isTooLong || undefined}
              placeholder={files.length > 0 ? 'Add a caption' : 'Write a message'}
              value={text}
              onChange={(event) => {
                dispatch(messagesActions.draftChanged({ id, text: event.target.value }));
                mentions.onTextChange(event);
                if (!isEditing) signalTyping(event.target.value);
              }}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              className="block max-h-40 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2.75 outline-none placeholder:text-muted pointer-coarse:text-[1rem]"
            />
            {/* One button for all, so the keyboard stays on it after sending. */}
            <Button
              type={offersRecording ? 'button' : 'submit'}
              variant="primary"
              className={isEditing ? 'min-h-11' : 'size-11 px-0!'}
              aria-label={mainLabel}
              title={mainLabel}
              disabled={!canSend && !offersRecording}
              // Keeps the focus in the field, and with it the keyboard on phones.
              onPointerDown={(event) => event.preventDefault()}
              // The second half of a double click on "Send" must not start a recording.
              onClick={(event) => offersRecording && event.detail < 2 && recorder.start()}
            >
              {isEditing ? 'Save' : offersRecording ? <MicrophoneIcon /> : <SendIcon />}
            </Button>
          </div>
        </div>
        {isAsking && (
          <p className="px-2 pt-1.5 text-sm text-muted">
            {conversation.isAiOn
              ? 'The AI answers here for everyone. Recent messages go to Google Gemini.'
              : 'AI is off in this chat, so it will not answer.'}
          </p>
        )}
        <p id={noteId} role="status" className="px-2 text-sm text-error">
          {isTooLong &&
            `${count.format(length - MAX_LENGTH)} characters too long. The limit is ${count.format(MAX_LENGTH)}.`}
        </p>
      </form>
    </div>
  );
}
