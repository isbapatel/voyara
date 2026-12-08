import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { query } from '../db.js';
import { startSession, endSession } from '../middleware/auth.js';
import { HttpError, validate, str, email } from '../utils.js';

const router = Router();
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  message: { error: 'Too many attempts. Wait 15 minutes and try again.' },
});

router.post('/register', limiter, async (req, res) => {
  const data = validate({ name: str(2, 80), email, password: str(8, 72) }, req.body);
  const hash = await bcrypt.hash(data.password, 12);
  try {
    const result = await query('INSERT INTO users (name,email,password_hash) VALUES (?,?,?)',
      [data.name, data.email, hash]);
    startSession(res, result.insertId);
    res.status(201).json({ user: { id: result.insertId, name: data.name, email: data.email, role: 'user' } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'That email already has an account. Sign in instead.');
    throw err;
  }
});

router.post('/login', limiter, async (req, res) => {
  const data = validate({ email, password: str(1, 72) }, req.body);
  const [user] = await query('SELECT * FROM users WHERE email=?', [data.email]);
  if (!user || !(await bcrypt.compare(data.password, user.password_hash))) {
    throw new HttpError(401, 'Email or password is incorrect');
  }
  startSession(res, user.id);
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

router.post('/logout', (_req, res) => {
  endSession(res);
  res.status(204).end();
});

router.get('/me', (req, res) => res.json({ user: req.user ?? null }));

export default router;
