export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Local calendar date as YYYY-MM-DD */
export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// ---- tiny schema validator: every field is a function that returns the clean value or throws ----
const fail = (msg) => { throw new Error(msg); };

export const str = (min, max) => (v) => {
  if (typeof v !== 'string') fail('is required');
  const s = v.trim();
  if (s.length < min || s.length > max) fail(`must be ${min} to ${max} characters`);
  return s;
};
export const num = (min, max, { int = false } = {}) => (v) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) fail(`must be between ${min} and ${max}`);
  if (int && !Number.isInteger(n)) fail('must be a whole number');
  return n;
};
export const oneOf = (...values) => (v) => (values.includes(v) ? v : fail(`must be one of: ${values.join(', ')}`));
export const email = (v) => {
  const s = str(5, 160)(v).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : fail('is not a valid email address');
};
export const futureDate = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail('must be a date');
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) fail('is not a real date');
  if (v <= today()) fail('must be after today');
  return v;
};
export const httpsUrlOrEmpty = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const s = str(10, 600)(v);
  return /^https:\/\/\S+$/.test(s) ? s : fail('must start with https://');
};

export function validate(schema, input = {}) {
  const out = {};
  const errors = {};
  for (const [key, rule] of Object.entries(schema)) {
    try { out[key] = rule(input?.[key]); } catch (e) { errors[key] = e.message; }
  }
  const [first] = Object.entries(errors);
  if (first) throw new HttpError(422, `${first[0].replace(/_/g, ' ')} ${first[1]}`, errors);
  return out;
}

export const id = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(404, 'Not found');
  return n;
};
