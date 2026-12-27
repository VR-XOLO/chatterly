import { AI_ID } from '../features/ai/mention.js';

export const MAX_FILES = 10;
const MAX_BYTES = 10 * 1024 * 1024;

// The API decides. These only save people a wait.
const IMAGES = ['jpg', 'png', 'webp', 'gif'];
const FILES = [
  ...['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp'],
  ...['txt', 'csv', 'md', 'zip', 'mp3', 'mp4'],
];

export const ACCEPT = [...IMAGES, 'jpeg', ...FILES].map((format) => `.${format}`).join(',');

/** Returns { kind, format }, or { problem } with a sentence that says what is wrong. */
export function checkFile({ name, size }) {
  const ending = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const format = ending === 'jpeg' ? 'jpg' : ending;
  const kind = IMAGES.includes(format) ? 'image' : FILES.includes(format) ? 'file' : null;
  if (!kind) return { problem: `${name} cannot be sent. This type of file is not supported.` };
  if (size === 0) return { problem: `${name} is empty.` };
  if (size > MAX_BYTES) return { problem: `${name} is larger than 10 MB.` };
  return { kind, format };
}

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${number.format(bytes / 1024 / 1024)} MB`;
}

const plural = (count, one, many) => (count === 1 ? one : `${count} ${many}`);

/** One line for a message, also for deleted ones and those with files: "2 photos", "plan.pdf", or "Photo: At the beach". */
export function summarize({ senderId, text, attachments = [], deletedAt, isDeleted, isHidden }) {
  if (deletedAt || isDeleted || isHidden) return 'Deleted message';
  // One line has no room for the Markdown of an answer.
  if (senderId === AI_ID) return text.replace(/[*`#|>]+/g, '').trim();
  if (attachments.length === 0) return text;
  if (attachments[0].kind === 'gif') return text ? `GIF: ${text}` : 'GIF';
  const files = attachments.filter(({ kind }) => kind === 'file');
  const voices = attachments.filter(({ kind }) => kind === 'voice').length;
  const photos = attachments.length - files.length - voices;
  const parts = [
    photos > 0 && plural(photos, 'Photo', 'photos'),
    files.length > 0 && plural(files.length, files[0].name, 'files'),
    voices > 0 && plural(voices, 'Voice message', 'voice messages'),
  ].filter(Boolean);
  return `${parts.join(' and ')}${text ? `: ${text}` : ''}`;
}

/** Saves a file under its own name. A plain link cannot do that for another website. */
export async function saveFile({ url, name }) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  const address = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement('a'), { href: address, download: name });
  link.click();
  // Some browsers read the address only after the click.
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}
