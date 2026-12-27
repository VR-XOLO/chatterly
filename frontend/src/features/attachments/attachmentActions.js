import { checkFile, MAX_FILES } from '../../lib/files.js';
import { uploadFile } from '../../lib/upload.js';
import { settingsApi } from '../settings/settingsApi.js';
import { toastShown } from '../toast/toastSlice.js';
import { stopVoice } from '../voice/player.js';
import { attachmentsActions as actions, selectAttachments } from './attachmentsSlice.js';

/** What cannot go into the store: { file, abort } by key. */
const running = new Map();

/** Reads the size of an image, which also shows whether it is one. */
async function measure(file) {
  const image = await createImageBitmap(file);
  const { width, height } = image;
  image.close();
  return { width, height };
}

async function describe(file) {
  const { kind, format, problem } = checkFile(file);
  if (problem) return { problem };
  const item = {
    key: crypto.randomUUID(),
    kind,
    format,
    name: file.name,
    bytes: file.size,
    status: 'uploading',
    progress: 0,
  };
  if (kind === 'file') return { item, file };
  try {
    return {
      item: { ...item, ...(await measure(file)), previewUrl: URL.createObjectURL(file) },
      file,
    };
  } catch {
    return { problem: `${file.name} could not be opened as a photo.` };
  }
}

const upload = (id, item) => async (dispatch) => {
  const { key, kind, format, bytes } = item;
  const { file } = running.get(key);
  const abort = new AbortController();
  running.set(key, { file, abort });
  dispatch(actions.changed({ id, key, status: 'uploading', progress: 0 }));
  try {
    const signature = await dispatch(
      settingsApi.endpoints.signUpload.initiate({ kind, format, bytes }, { track: false }),
    ).unwrap();
    abort.signal.throwIfAborted();
    await uploadFile(signature, file, {
      signal: abort.signal,
      onProgress: (progress) => dispatch(actions.changed({ id, key, progress })),
    });
    const publicId = signature.fields.public_id;
    dispatch(actions.changed({ id, key, status: 'ready', publicId }));
  } catch {
    if (!abort.signal.aborted) dispatch(actions.changed({ id, key, status: 'failed' }));
  }
};

/** Starts uploading right away, so that sending later is instant. */
export const attachFiles = (id, files) => async (dispatch, getState) => {
  const described = await Promise.all([...files].map(describe));
  const room = MAX_FILES - selectAttachments(getState(), id).length;
  const good = described.filter(({ item }) => item);
  const problems = described.map(({ problem }) => problem).filter(Boolean);
  if (good.length > room) problems.push(`You can send up to ${MAX_FILES} files at once.`);
  good.slice(room).forEach(({ item }) => URL.revokeObjectURL(item.previewUrl));
  if (problems.length > 0) {
    dispatch(toastShown({ message: problems.join(' '), tone: 'error' }));
  }

  const added = good.slice(0, room);
  if (added.length === 0) return;
  added.forEach(({ item, file }) => running.set(item.key, { file }));
  dispatch(actions.added({ id, items: added.map(({ item }) => item) }));
  await Promise.all(added.map(({ item }) => dispatch(upload(id, item))));
};

/** Puts a finished recording next to the text field, where it can be heard before it is sent. */
export const attachRecording =
  (id, { blob, format, duration, peaks }) =>
  (dispatch, getState) => {
    // Signing out also ends a recording.
    if (!getState().session?.user) return;
    const item = {
      key: crypto.randomUUID(),
      kind: 'voice',
      format,
      name: `Voice message.${format}`,
      bytes: blob.size,
      status: 'uploading',
      progress: 0,
      previewUrl: URL.createObjectURL(blob),
      ...{ duration, peaks },
    };
    running.set(item.key, { file: blob });
    dispatch(actions.added({ id, items: [item] }));
    dispatch(upload(id, item));
  };

export const retryUpload = (id, item) => upload(id, item);

/** Also cancels. What already arrived is deleted by the API after a day. */
export const removeAttachment = (id, item) => (dispatch) => {
  running.get(item.key)?.abort?.abort();
  running.delete(item.key);
  stopVoice(item.previewUrl);
  URL.revokeObjectURL(item.previewUrl);
  dispatch(actions.removed({ id, key: item.key }));
};

/** Hands the finished uploads over to a message, which now owns the previews. */
export const takeAttachments = (id) => (dispatch, getState) => {
  const items = selectAttachments(getState(), id);
  items.forEach(({ key }) => running.delete(key));
  dispatch(actions.cleared(id));
  return items.map(({ kind, name, bytes, format, publicId, previewUrl, ...item }) => ({
    ...{ kind, name, bytes, format, publicId },
    ...{ width: item.width, height: item.height, duration: item.duration, peaks: item.peaks },
    thumbUrl: previewUrl,
  }));
};
