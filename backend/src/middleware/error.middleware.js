import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/response.js';

export function notFound(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `No route for ${req.method} ${req.path}`));
}

// Errors thrown by express.json(), which carries its own type names.
const BODY_ERRORS = {
  'entity.parse.failed': [400, 'INVALID_JSON', 'The request body is not valid JSON'],
  'entity.too.large': [413, 'BODY_TOO_LARGE', 'The request body is too large'],
};

function toAppError(err) {
  if (err instanceof AppError) return err;
  if (BODY_ERRORS[err?.type]) return new AppError(...BODY_ERRORS[err.type]);
  // Other complaints of Express about the request, for example a broken address.
  if (err?.status >= 400 && err.status < 500) {
    return new AppError(err.status, 'BAD_REQUEST', 'The request could not be read');
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong on our side');
}

// Express recognises error middleware by its four arguments.
export function errorHandler(err, req, res, next) {
  // Half a response is already out, so let Express close the connection.
  if (res.headersSent) return next(err);

  const appError = toAppError(err);
  if (appError.status >= 500) req.log.error({ err }, 'Request failed');

  return sendError(res, appError);
}
