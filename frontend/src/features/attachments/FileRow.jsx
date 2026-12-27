import { FileIcon } from '../../components/icons.jsx';
import { formatBytes } from '../../lib/files.js';
import { DownloadButton } from './DownloadButton.jsx';

/** A file with its name and size. Before it is sent there is nothing to download yet. */
export function FileRow({ file, note }) {
  return (
    <div className="flex min-h-14 items-center gap-2.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-selected text-link">
        <FileIcon />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold" title={file.name}>
          {file.name}
        </p>
        <p className="truncate text-sm text-muted">
          {file.format.toUpperCase()}, {formatBytes(file.bytes)}
          {note && `, ${note}`}
        </p>
      </div>
      {file.url && <DownloadButton file={file} />}
    </div>
  );
}
