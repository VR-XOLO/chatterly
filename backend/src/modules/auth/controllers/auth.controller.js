import { sendSuccess } from '../../../utils/response.js';
import { isUsernameAvailable } from '../../user/services/user.service.js';
import { createAuthService } from '../services/auth.service.js';
import { endAllSessions, endSession, SESSION_LIFETIME_MS } from '../services/session.service.js';

const COOKIE = 'chatterly_refresh';

function readCookie(req) {
  const pair = (req.get('Cookie') ?? '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1);
}

export function createAuthController({ env, realtime }) {
  const auth = createAuthService({ env, realtime });

  // Scripts cannot read it, other sites cannot send it, and only these routes receive it.
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.NODE_ENV === 'production',
    path: '/api/auth',
  };

  const sendSession = (res, { refreshToken, body }, status) => {
    res.cookie(COOKIE, refreshToken, { ...cookieOptions, maxAge: SESSION_LIFETIME_MS });
    res.set('Cache-Control', 'no-store');
    sendSuccess(res, body, { status });
  };

  return {
    async register(req, res) {
      sendSession(res, await auth.register(req.valid.body, req.get('User-Agent')), 201);
    },

    async login(req, res) {
      sendSession(res, await auth.login(req.valid.body, req.get('User-Agent')));
    },

    async refresh(req, res) {
      sendSession(res, await auth.refresh(readCookie(req), req.get('User-Agent')));
    },

    async logout(req, res) {
      const sessionId = await endSession(readCookie(req));
      if (sessionId) realtime.disconnectSession(sessionId);
      res.clearCookie(COOKIE, cookieOptions);
      sendSuccess(res);
    },

    async logoutAll(req, res) {
      await endAllSessions(req.userId);
      realtime.disconnectUser(req.userId);
      res.clearCookie(COOKIE, cookieOptions);
      sendSuccess(res);
    },

    async usernameAvailable(req, res) {
      sendSuccess(res, { available: await isUsernameAvailable(req.valid.query.username) });
    },
  };
}
