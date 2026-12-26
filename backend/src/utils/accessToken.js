import jwt from 'jsonwebtoken';

const LIFETIME = '15m';

export function signAccessToken(userId, sessionId, secret) {
  return jwt.sign({ sid: sessionId }, secret, {
    subject: String(userId),
    expiresIn: LIFETIME,
    algorithm: 'HS256',
  });
}

/** Returns { userId, sessionId }, or null when the token is missing, expired or not ours. */
export function verifyAccessToken(token, secret) {
  try {
    const { sub, sid } = jwt.verify(token, secret, { algorithms: ['HS256'] });
    return sub && sid ? { userId: sub, sessionId: sid } : null;
  } catch {
    return null;
  }
}
