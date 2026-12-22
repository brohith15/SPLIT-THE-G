export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function text(value, max, label) {
  const s = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!s) throw new HttpError(400, 'missing', `${label} is missing.`);
  if (s.length > max) throw new HttpError(400, 'too-long', `${label} is too long (${max} characters at most).`);
  return s;
}
