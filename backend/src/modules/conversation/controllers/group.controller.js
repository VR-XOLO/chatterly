import { sendSuccess } from '../../../utils/response.js';

export function createGroupController({ groups, uploads }) {
  /** Checks an upload and returns what is stored for it. */
  async function toAvatar(userId, publicId) {
    const { version } = await uploads.verify({ kind: 'avatar', userId, publicId });
    return { publicId, url: uploads.avatarUrl(publicId, version) };
  }

  /** Answers with the group after an action on it. */
  const change = (action) => async (req, res) => {
    const { params, body } = req.valid;
    sendSuccess(res, { conversation: await action(req.userId, params, body) });
  };

  async function replaceAvatar(userId, id, avatar) {
    const { conversation, replaced } = await groups.setAvatar(userId, id, avatar);
    if (replaced && replaced !== avatar?.publicId) await uploads.remove(replaced);
    return conversation;
  }

  return {
    async listContacts(req, res) {
      sendSuccess(res, { people: await groups.listContacts(req.userId) });
    },
    async create(req, res) {
      const { photoId, ...fields } = req.valid.body;
      const avatar = photoId && (await toAvatar(req.userId, photoId));
      const conversation = await groups.create(req.userId, { ...fields, avatar });
      sendSuccess(res, { conversation }, { status: 201 });
    },
    update: change((userId, { id }, body) => groups.update(userId, id, body)),
    saveAvatar: change(async (userId, { id }, { publicId }) =>
      replaceAvatar(userId, id, await toAvatar(userId, publicId)),
    ),
    removeAvatar: change((userId, { id }) => replaceAvatar(userId, id, null)),
    async listMembers(req, res) {
      sendSuccess(res, await groups.listMembers(req.userId, req.valid.params.id));
    },
    addMembers: change((userId, { id }, { userIds }) => groups.addMembers(userId, id, userIds)),
    removeMember: change((userId, params) => groups.removeMember(userId, params.id, params.userId)),
    setRole: change((userId, params, { role }) =>
      groups.setRole(userId, params.id, params.userId, role),
    ),
    async leave(req, res) {
      await groups.leave(req.userId, req.valid.params.id);
      sendSuccess(res);
    },
  };
}
