import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { HttpError } from '../utils.js';

const COOKIE = 'voyara_session';
const options = { httpOnly: true, sameSite: 'strict', secure: config.production, path: '/' };

export function startSession(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, { ...options, maxAge: 7 * 24 * 3600 * 1000 });
}

export const endSession = (res) => res.clearCookie(COOKIE, options);

/** Attaches req.user when the cookie is valid. Role is read from the database every time. */
export async function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    let payload;
    try { payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }); } catch { payload = null; }
    if (payload) {
      const [user] = await query('SELECT id,name,email,role FROM users WHERE id=?', [Number(payload.sub)]);
      req.user = user;
    }
  }
  next();
}

export function requireUser(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Sign in to continue');
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Sign in to continue');
  if (req.user.role !== 'admin') throw new HttpError(403, 'Only admins can do this');
  next();
}
