import { AppError } from '../../../utils/AppError.js';
import { sendSuccess } from '../../../utils/response.js';
import { endOtherSessions } from '../../auth/services/session.service.js';
import {
  changePassword,
  findUserById,
  searchUsers,
  toPublicUser,
  setAvatar,
  toOwnUser,
  updateProfile,
} from '../services/user.service.js';

export function createUserController({ uploads, realtime }) {
  const sendUser = (res, user) => {
    if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue');
    sendSuccess(res, { user: toOwnUser(user) });
  };

  return {
    async getMe(req, res) {
      sendUser(res, await findUserById(req.userId));
    },

    async search(req, res) {
      const users = await searchUsers(req.valid.query.q, { exceptId: req.userId });
      sendSuccess(res, { users: users.map(toPublicUser) });
    },

    async updateMe(req, res) {
      sendUser(res, await updateProfile(req.userId, req.valid.body));
    },

    async changePassword(req, res) {
      await changePassword(req.userId, req.valid.body);
      await endOtherSessions(req.userId, req.sessionId);
      realtime.disconnectUser(req.userId, { exceptSession: req.sessionId });
      sendSuccess(res);
    },

    async saveAvatar(req, res) {
      const { publicId } = req.valid.body;
      const { version } = await uploads.verify({ kind: 'avatar', userId: req.userId, publicId });
      const avatar = { publicId, url: uploads.avatarUrl(publicId, version) };
      const { user, replaced } = await setAvatar(req.userId, avatar);
      if (replaced && replaced !== publicId) await uploads.remove(replaced);
      sendUser(res, user);
    },

    async removeAvatar(req, res) {
      const { user, replaced } = await setAvatar(req.userId, null);
      if (replaced) await uploads.remove(replaced);
      sendUser(res, user);
    },
  };
}
