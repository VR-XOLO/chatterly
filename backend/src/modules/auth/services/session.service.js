import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AppError } from '../../../utils/AppError.js';
import { Session } from '../models/session.model.js';

export const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Two tabs can refresh at the same moment, or a reload can lose the response with the new
 * token. For this long the old token still works, instead of looking stolen.
 */
export const REUSE_GRACE_MS = 10_000;

// The token is 256 random bits, so a fast hash is enough. A stolen database holds no usable tokens.
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

const signedOut = () =>
  new AppError(401, 'SESSION_ENDED', 'Your session has ended. Sign in again.');

export async function startSession({ userId, userAgent, familyId = randomUUID() }) {
  const token = randomBytes(32).toString('base64url');
  await Session.create({
    userId,
    familyId,
    userAgent: userAgent?.slice(0, 300),
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
  });
  return { token, familyId };
}

const revokeFamily = (familyId) =>
  Session.updateMany({ familyId, revokedAt: null }, { revokedAt: new Date() });

/** Whether a sign-in still counts. Its access token cannot tell, because it lives on for a while. */
export const isSessionActive = async (familyId) =>
  Boolean(await Session.exists({ familyId, revokedAt: null, expiresAt: { $gt: new Date() } }));

/**
 * Swaps a refresh token for a new one. Using an old token again ends the whole family, and
 * onStolen is told which one.
 */
export async function rotateSession(token, userAgent, { onStolen } = {}) {
  if (!token) throw signedOut();
  const now = Date.now();
  const tokenHash = hashToken(token);

  // One atomic step, so only one request can be the first to use a token.
  let session = await Session.findOneAndUpdate(
    { tokenHash, rotatedAt: null, revokedAt: null, expiresAt: { $gt: new Date(now) } },
    { rotatedAt: new Date(now) },
  );

  if (!session) {
    session = await Session.findOne({ tokenHash });
    if (!session || session.revokedAt || session.expiresAt.getTime() <= now) throw signedOut();
    if (now - session.rotatedAt.getTime() > REUSE_GRACE_MS) {
      await revokeFamily(session.familyId);
      onStolen?.(session.familyId);
      throw signedOut();
    }
  }

  const { userId, familyId } = session;
  return { userId, ...(await startSession({ userId, familyId, userAgent })) };
}

/** Returns the id of the session that ended, if there was one. */
export async function endSession(token) {
  const session = token && (await Session.findOne({ tokenHash: hashToken(token) }));
  if (!session) return null;
  await revokeFamily(session.familyId);
  return session.familyId;
}

/** Ends every session except the one with this familyId. */
export const endOtherSessions = (userId, familyId) =>
  Session.updateMany(
    { userId, familyId: { $ne: familyId }, revokedAt: null },
    { revokedAt: new Date() },
  );

export const endAllSessions = (userId) =>
  Session.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
