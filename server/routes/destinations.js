import { Router } from 'express';
import { query } from '../db.js';
import { requireUser, requireAdmin } from '../middleware/auth.js';
import * as live from '../services/live.js';
import { art } from '../services/art.js';
import { HttpError, validate, str, num, oneOf, httpsUrlOrEmpty, futureDate, slugify, id } from '../utils.js';

const router = Router();
export const CATEGORIES = ['beach', 'mountain', 'city', 'heritage', 'nature'];

const SELECT = `
  SELECT d.*, COALESCE(r.rating,0) AS rating, COALESCE(r.reviews,0) AS reviews
  FROM destinations d
  LEFT JOIN (SELECT destination_id, ROUND(AVG(rating),1) AS rating, COUNT(*) AS reviews
             FROM reviews GROUP BY destination_id) r ON r.destination_id=d.id`;

const SORTS = {
  popular: 'rating DESC, reviews DESC, d.id',
  price_asc: 'd.price ASC',
  price_desc: 'd.price DESC',
  duration: 'd.duration_days ASC, d.price ASC',
};

const schema = {
  name: str(2, 100),
  country: str(2, 80),
  category: oneOf(...CATEGORIES),
  description: str(20, 2000),
  price: num(1, 10_000_000),
  duration_days: num(1, 60, { int: true }),
  seats: num(1, 500, { int: true }),
  latitude: num(-90, 90),
  longitude: num(-180, 180),
  image_url: httpsUrlOrEmpty,
};

// READ (list): search, filter, sort and paginate
router.get('/', async (req, res) => {
  const where = ['d.active=TRUE'];
  const params = [];
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    where.push('(d.name LIKE ? OR d.country LIKE ?)');
    params.push(like, like);
  }
  if (CATEGORIES.includes(req.query.category)) { where.push('d.category=?'); params.push(req.query.category); }
  const max = Number(req.query.maxPrice);
  if (max > 0) { where.push('d.price<=?'); params.push(max); }

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 9, 1), 50);
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 1000);
  const order = SORTS[Object.hasOwn(SORTS, req.query.sort) ? req.query.sort : 'popular'];
  const clause = `WHERE ${where.join(' AND ')}`;

  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM destinations d ${clause}`, params);
  // LIMIT/OFFSET are clamped integers, so they are safe to place in the SQL text
  const items = await query(
    `${SELECT} ${clause} ORDER BY ${order} LIMIT ${limit} OFFSET ${(page - 1) * limit}`, params);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

const find = async (destinationId) => {
  const [row] = await query(`${SELECT} WHERE d.id=?`, [id(destinationId)]);
  if (!row) throw new HttpError(404, 'Trip not found');
  return row;
};

router.get('/:id', async (req, res) => {
  const destination = await find(req.params.id);
  if (!destination.active && req.user?.role !== 'admin') throw new HttpError(404, 'Trip not found');
  res.json(destination);
});

// Photo: admin URL first, then Wikipedia (saved for next time), then generated artwork
router.get('/:id/photo', async (req, res) => {
  const d = await find(req.params.id);
  let url = d.image_url;
  if (!url && d.wiki_title) {
    url = await live.wikiPhoto(d.wiki_title);
    if (url) await query('UPDATE destinations SET image_url=? WHERE id=?', [url.slice(0, 600), d.id]);
  }
  if (url) return res.redirect(302, url);
  res.set('Cache-Control', 'no-cache').type('image/svg+xml').send(art(d.category, d.id));
});

router.get('/:id/weather', async (req, res) => {
  const d = await find(req.params.id);
  res.json({ weather: await live.weather(d.latitude, d.longitude) });
});

router.get('/:id/availability', async (req, res) => {
  const d = await find(req.params.id);
  const { date } = validate({ date: futureDate }, req.query);
  const [{ taken }] = await query(
    `SELECT COALESCE(SUM(travellers),0) AS taken FROM bookings
     WHERE destination_id=? AND travel_date=? AND status<>'cancelled'`, [d.id, date]);
  res.json({ left: Math.max(0, d.seats - Number(taken)) });
});

// ---- admin CREATE / UPDATE / DELETE ----
router.post('/', requireAdmin, async (req, res) => {
  const d = validate(schema, req.body);
  try {
    const result = await query(
      `INSERT INTO destinations (slug,${Object.keys(schema).join(',')},wiki_title)
       VALUES (?,${Object.keys(schema).map(() => '?').join(',')},?)`,
      [slugify(d.name), ...Object.values(d), d.name]);
    res.status(201).json(await find(result.insertId));
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'A trip with this name already exists');
    throw err;
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  const current = await find(req.params.id);
  const d = validate(schema, req.body);
  await query(
    `UPDATE destinations SET ${Object.keys(schema).map((k) => `${k}=?`).join(',')}, active=TRUE WHERE id=?`,
    [...Object.values(d), current.id]);
  res.json(await find(current.id));
});

router.delete('/:id', requireAdmin, async (req, res) => {
  const d = await find(req.params.id);
  try {
    await query('DELETE FROM destinations WHERE id=?', [d.id]);
    res.json({ deleted: true });
  } catch (err) {
    if (err.code !== 'ER_ROW_IS_REFERENCED_2') throw err;
    // soft delete: booking history must stay intact
    await query('UPDATE destinations SET active=FALSE WHERE id=?', [d.id]);
    res.json({ archived: true });
  }
});

// ---- reviews belonging to a destination ----
router.get('/:id/reviews', async (req, res) => {
  res.json(await query(
    `SELECT r.id,r.user_id,r.rating,r.comment,r.created_at,u.name FROM reviews r
     JOIN users u ON u.id=r.user_id WHERE r.destination_id=? ORDER BY r.id DESC LIMIT 50`,
    [id(req.params.id)]));
});

// create, or update your existing review
router.put('/:id/reviews', requireUser, async (req, res) => {
  const d = await find(req.params.id);
  const r = validate({ rating: num(1, 5, { int: true }), comment: str(5, 600) }, req.body);
  await query(
    `INSERT INTO reviews (user_id,destination_id,rating,comment) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE rating=?, comment=?`,
    [req.user.id, d.id, r.rating, r.comment, r.rating, r.comment]);
  res.json({ saved: true });
});

export default router;
