import { AppError } from '../../../utils/AppError.js';
import { signAccessToken } from '../../../utils/accessToken.js';
import {
  createUser,
  findByCredentials,
  findUserById,
  toOwnUser,
} from '../../user/services/user.service.js';
import { rotateSession, startSession } from './session.service.js';

export function createAuthService({ env, realtime }) {
  const result = (user, { token, familyId }) => ({
    refreshToken: token,
    body: {
      accessToken: signAccessToken(user._id, familyId, env.JWT_ACCESS_SECRET),
      user: toOwnUser(user),
    },
  });

  return {
    async register(details, userAgent) {
      const user = await createUser(details);
      return result(user, await startSession({ userId: user._id, userAgent }));
    },

    async login({ email, password }, userAgent) {
      const user = await findByCredentials(email, password);
      // The same answer for both cases, so nobody can test which emails have accounts here.
      if (!user) throw new AppError(401, 'WRONG_CREDENTIALS', 'The email or password is wrong');
      return result(user, await startSession({ userId: user._id, userAgent }));
    },

    async refresh(oldToken, userAgent) {
      const { userId, ...session } = await rotateSession(oldToken, userAgent, {
        onStolen: realtime.disconnectSession,
      });
      const user = await findUserById(userId);
      if (!user) throw new AppError(401, 'SESSION_ENDED', 'This account no longer exists');
      return result(user, session);
    },
  };
}
