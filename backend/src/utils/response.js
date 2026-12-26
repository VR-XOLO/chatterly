/** The two response shapes of the API. Every endpoint uses one of them. */

export function sendSuccess(res, data = {}, { status = 200, message } = {}) {
  return res.status(status).json({ success: true, data, message });
}

export function sendError(res, { status = 500, code, message, details }) {
  return res.status(status).json({ success: false, error: { code, message, details } });
}
