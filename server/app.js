import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { query } from './db.js';
import * as live from './services/live.js';
import { art } from './services/art.js';
import { loadUser } from './middleware/auth.js';
import { notFound, errorHandler } from './middleware/errors.js';
import auth from './routes/auth.js';
import destinations from './routes/destinations.js';
import bookings from './routes/bookings.js';
import wishlist from './routes/wishlist.js';
import reviews from './routes/reviews.js';
import admin from './routes/admin.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export const app = express();

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      scriptSrc: ["'self'", 'https://unpkg.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com', 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      upgradeInsecureRequests: null,
    },
  },
  // OpenStreetMap's tile servers require a Referer
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));
app.use(express.static(publicDir));

app.use('/api', rateLimit({ windowMs: 60_000, limit: 600 }), express.json({ limit: '20kb' }), cookieParser(), loadUser);

app.get('/api/health', async (_req, res) => {
  await query('SELECT 1');
  res.json({ ok: true });
});
app.get('/api/rates', async (_req, res) => res.json({ rates: await live.rates() }));
app.get('/api/art/:category', (req, res) => res.type('image/svg+xml').send(art(req.params.category, 5)));
app.use('/api/auth', auth);
app.use('/api/destinations', destinations);
app.use('/api/bookings', bookings);
app.use('/api/wishlist', wishlist);
app.use('/api/reviews', reviews);
app.use('/api/admin', admin);
app.use('/api', notFound);
app.use(errorHandler);
