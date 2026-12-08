import { Router } from 'express';
import { query } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import { HttpError, validate, oneOf, id } from '../utils.js';

const router = Router();
router.use(requireAdmin);

router.get('/stats', async (_req, res) => {
  const [totals] = await query(`SELECT
      (SELECT COUNT(*) FROM users WHERE role='user') AS travellers,
      (SELECT COUNT(*) FROM bookings WHERE status<>'cancelled') AS bookings,
      (SELECT COALESCE(SUM(total_price),0) FROM bookings WHERE status<>'cancelled') AS revenue,
      (SELECT COUNT(*) FROM destinations WHERE active=TRUE) AS trips`);
  const top = await query(`SELECT d.name, SUM(b.total_price) AS revenue FROM bookings b
      JOIN destinations d ON d.id=b.destination_id WHERE b.status<>'cancelled'
      GROUP BY d.id, d.name ORDER BY revenue DESC LIMIT 5`);
  res.json({ ...totals, top });
});

router.get('/bookings', async (_req, res) => {
  res.json(await query(`SELECT b.*, d.name AS destination, u.name AS customer, u.email FROM bookings b
      JOIN destinations d ON d.id=b.destination_id JOIN users u ON u.id=b.user_id
      ORDER BY b.id DESC LIMIT 100`));
});

router.patch('/bookings/:id', async (req, res) => {
  const { status } = validate({ status: oneOf('cancelled', 'completed') }, req.body);
  // only confirmed bookings move on, so a cancelled one cannot silently take seats again
  const result = await query("UPDATE bookings SET status=? WHERE id=? AND status='confirmed'",
    [status, id(req.params.id)]);
  if (!result.affectedRows) throw new HttpError(409, 'Only confirmed bookings can be updated');
  res.json({ updated: true });
});

export default router;
