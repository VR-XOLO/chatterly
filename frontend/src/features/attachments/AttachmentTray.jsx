import { useDispatch } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { FileIcon } from '../../components/icons.jsx';
import { Progress } from '../../components/Progress.jsx';
import { formatBytes } from '../../lib/files.js';
import { VoicePlayer } from '../voice/VoicePlayer.jsx';
import { removeAttachment, retryUpload } from './attachmentActions.js';

function Item({ id, item }) {
  const dispatch = useDispatch();
  const { kind, name, status } = item;
  const isVoice = kind === 'voice';
  return (
    <li className="flex items-center gap-2.5 py-1.5">
      {isVoice ? null : kind === 'image' ? (
        <img src={item.previewUrl} alt="" className="size-10 shrink-0 rounded-sm object-cover" />
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-panel text-muted">
          <FileIcon />
        </span>
      )}
      <div className="min-w-0 flex-1">
        {isVoice ? (
          <VoicePlayer src={item.previewUrl} duration={item.duration} peaks={item.peaks} />
        ) : (
          <p className="truncate">{name}</p>
        )}
        {status === 'uploading' && (
          <Progress label={`Uploading ${name}`} value={item.progress} className="mt-1.5" />
        )}
        {status === 'ready' && !isVoice && (
          <p className="text-sm text-muted">{formatBytes(item.bytes)}</p>
        )}
        {status === 'failed' && <p className="text-sm text-error">Not uploaded</p>}
      </div>
      {status === 'failed' && (
        <Button variant="ghost" onClick={() => dispatch(retryUpload(id, item))}>
          Retry <span className="sr-only">{name}</span>
        </Button>
      )}
      <Button variant="ghost" onClick={() => dispatch(removeAttachment(id, item))}>
        {status === 'uploading' ? 'Cancel ' : 'Remove '}
        <span className="sr-only">{name}</span>
      </Button>
    </li>
  );
}

/** The files that go with the message being written. */
export function AttachmentTray({ id, items }) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="Attached files" className="max-h-48 overflow-y-auto px-2 pb-1">
      {items.map((item) => (
        <Item key={item.key} id={id} item={item} />
      ))}
    </ul>
  );
}
