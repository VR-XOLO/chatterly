/** An error we expect and are happy to show to the client. Anything else becomes a plain 500. */
export class AppError extends Error {
  name = 'AppError';

  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
