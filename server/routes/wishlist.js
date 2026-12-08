import { Router } from 'express';
import { query } from '../db.js';
import { requireUser } from '../middleware/auth.js';
import { id, HttpError } from '../utils.js';

const router = Router();
router.use(requireUser);

router.get('/', async (req, res) => {
  const rows = await query(
    `SELECT d.id,d.name,d.country,d.price,d.duration_days FROM wishlists w
     JOIN destinations d ON d.id=w.destination_id WHERE w.user_id=? AND d.active=TRUE`, [req.user.id]);
  res.json(rows);
});

router.put('/:id', async (req, res) => {
  try {
    await query('INSERT INTO wishlists (user_id,destination_id) VALUES (?,?) ON DUPLICATE KEY UPDATE user_id=user_id',
      [req.user.id, id(req.params.id)]);
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') throw new HttpError(404, 'Trip not found');
    throw err;
  }
  res.status(204).end();
});

router.delete('/:id', async (req, res) => {
  await query('DELETE FROM wishlists WHERE user_id=? AND destination_id=?', [req.user.id, id(req.params.id)]);
  res.status(204).end();
});

export default router;
