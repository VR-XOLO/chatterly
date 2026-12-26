/** Copies the API's field errors into the form. Returns a message when there are none to copy. */
export function applyServerError(error, setError) {
  if (!error.details?.length) return error.message;
  error.details.forEach(({ field, message }, index) =>
    setError(field, { type: 'server', message }, { shouldFocus: index === 0 }),
  );
  return null;
}
