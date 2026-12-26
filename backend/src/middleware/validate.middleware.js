import { AppError } from '../utils/AppError.js';

/** Checks parts of the request against Zod schemas. Controllers read the result from req.valid. */
export function validate(schemas) {
  return function validateRequest(req, _res, next) {
    const details = [];
    req.valid = {};

    for (const [part, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) req.valid[part] = result.data;
      else {
        for (const issue of result.error.issues) {
          details.push({ field: issue.path.join('.'), message: issue.message });
        }
      }
    }

    if (details.length === 0) return next();
    return next(new AppError(400, 'VALIDATION_ERROR', 'Some fields need fixing', details));
  };
}
