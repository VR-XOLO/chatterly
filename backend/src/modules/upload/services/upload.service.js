import { randomUUID } from 'node:crypto';
import { AppError } from '../../../utils/AppError.js';
import { Upload } from '../models/upload.model.js';
import { MESSAGE_KINDS, UPLOAD_KINDS } from '../upload.validation.js';

const ABANDONED_AFTER_MS = 24 * 60 * 60_000;
const CLEANUP_BATCH = 200;

const notFound = () =>
  new AppError(400, 'UPLOAD_NOT_FOUND', 'The upload was not found. Try again.');

const isAllowed = (kind, { bytes, format }) =>
  bytes <= UPLOAD_KINDS[kind].maxBytes && UPLOAD_KINDS[kind].formats.includes(format);

/** People see and save files under this name, so its ending has to tell the truth. */
function honestName(name, format) {
  const ending = name.split('.').pop().toLowerCase();
  const isHonest = name.includes('.') && (ending === 'jpeg' ? 'jpg' : ending) === format;
  return isHonest ? name : `${name}.${format}`;
}

export function createUploadService({ storage, logger }) {
  const requireStorage = () => {
    if (!storage) {
      throw new AppError(503, 'UPLOADS_NOT_SET_UP', 'Uploads are not set up on this server yet');
    }
    return storage;
  };

  const folderFor = (kind, userId) => `chatterly/${UPLOAD_KINDS[kind].folder}/${userId}`;

  async function remove(publicId, kind = 'avatar') {
    try {
      await storage?.remove(publicId, UPLOAD_KINDS[kind].resource);
      return true;
    } catch (err) {
      // A leftover file is no reason to fail what the person asked for.
      logger.error({ err, publicId }, 'Could not delete a file from Cloudinary');
      return false;
    }
  }

  return {
    remove,

    /** The name and formats are part of the signature, so the browser cannot change them. */
    async sign({ kind, userId, format }) {
      const store = requireStorage();
      const { resource, formats, transformation } = UPLOAD_KINDS[kind];
      const isImage = resource === 'image';
      // Cloudinary does not look inside raw files. Their signed name decides the format.
      const publicId = `${folderFor(kind, userId)}/${randomUUID()}${isImage ? '' : `.${format}`}`;
      await Upload.create({ publicId, userId, kind });
      return store.signUpload(
        {
          public_id: publicId,
          overwrite: 'false',
          ...(isImage && { allowed_formats: formats.join(',') }),
          ...(transformation && { transformation }),
        },
        resource,
      );
    },

    /**
     * Cloudinary signatures cannot limit the size, so what arrived is checked before use.
     * Returns { version }.
     */
    async verify({ kind, userId, publicId }) {
      const store = requireStorage();
      const folder = `${folderFor(kind, userId)}/`;
      // The rest becomes part of an address, so nothing like "../" may be in it.
      const isOwn = publicId.startsWith(folder) && /^[\w-]+$/.test(publicId.slice(folder.length));
      if (!isOwn) throw notFound();

      const file = await store.inspect(publicId);
      if (!file) throw notFound();

      await Upload.deleteOne({ publicId });
      if (!isAllowed(kind, file)) {
        await remove(publicId);
        throw new AppError(400, 'UPLOAD_REJECTED', 'This file is too large or not a photo');
      }
      return file;
    },

    /**
     * Checks files for a message, given as [{ publicId, name, voice? }], and returns what to store.
     * They are still unused afterwards, until claim.
     */
    async prepare(userId, items) {
      if (items.length === 0) return [];
      const store = requireStorage();
      const ids = items.map((item) => item.publicId);
      const records = await Upload.find({
        publicId: { $in: ids },
        userId,
        kind: { $in: MESSAGE_KINDS },
        status: 'pending',
      }).lean();
      const kindOf = new Map(records.map(({ publicId, kind }) => [publicId, kind]));
      if (kindOf.size !== ids.length) throw notFound();

      // The length and the waveform come with voice messages, and with nothing else.
      if (items.some((item) => Boolean(item.voice) !== (kindOf.get(item.publicId) === 'voice'))) {
        throw new AppError(400, 'UPLOAD_REJECTED', 'This is not a voice message');
      }

      const inspect = async (resource) => {
        const some = ids.filter((id) => UPLOAD_KINDS[kindOf.get(id)].resource === resource);
        return some.length === 0 ? [] : [...(await store.inspectMany(some, resource))];
      };
      const found = new Map((await Promise.all(['image', 'raw'].map(inspect))).flat());

      return Promise.all(
        items.map(async ({ publicId, name, voice }) => {
          const kind = kindOf.get(publicId);
          const file = found.get(publicId);
          if (!file) throw notFound();
          const format = kind === 'image' ? file.format : publicId.split('.').pop();
          if (!isAllowed(kind, { ...file, format })) {
            if (await remove(publicId, kind)) await Upload.deleteOne({ publicId });
            throw new AppError(400, 'UPLOAD_REJECTED', 'A file is too large or not allowed');
          }
          const { bytes, version, width, height } = file;
          return {
            kind,
            publicId,
            name: honestName(name, format),
            bytes,
            format,
            ...voice,
            ...(kind === 'image'
              ? { width, height, ...store.imageUrls(publicId, { version, format }) }
              : { url: store.fileUrl(publicId, version) }),
          };
        }),
      );
    },

    /** Marks files as used, inside the transaction that stores them. Works once per file. */
    async claim(publicIds, session) {
      if (publicIds.length === 0) return;
      const { deletedCount } = await Upload.deleteMany(
        { publicId: { $in: publicIds }, status: 'pending' },
        { session },
      );
      if (deletedCount !== publicIds.length) throw notFound();
    },

    /** Deletes files that no message uses any more. The record makes a failure get another try. */
    async discard(userId, files) {
      for (const { publicId, kind } of files) {
        const record = await Upload.create({ publicId, kind, userId, status: 'removing' });
        if (await remove(publicId, kind)) await Upload.deleteOne({ _id: record._id });
      }
    },

    /** Deletes files that were uploaded a day ago or more and never used. Returns how many. */
    async removeAbandoned(now = Date.now()) {
      if (!storage) return 0;
      const old = await Upload.find({ createdAt: { $lt: new Date(now - ABANDONED_AFTER_MS) } })
        .sort({ createdAt: 1 })
        .limit(CLEANUP_BATCH);
      let count = 0;
      for (const { _id, publicId, kind } of old) {
        // From here on it cannot be claimed. If deleting fails, the next round tries again.
        const mine = await Upload.findOneAndUpdate({ _id }, { status: 'removing' });
        if (mine && (await remove(publicId, kind))) {
          await Upload.deleteOne({ _id });
          count += 1;
        }
      }
      return count;
    },

    avatarUrl: (publicId, version) => requireStorage().avatarUrl(publicId, version),
  };
}
