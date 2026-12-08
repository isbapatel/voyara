import { Router } from 'express';
import { query } from '../db.js';
import { requireUser } from '../middleware/auth.js';
import { HttpError, id } from '../utils.js';

const router = Router();

// authors can delete their own review; admins can moderate any review
router.delete('/:id', requireUser, async (req, res) => {
  const result = await query("DELETE FROM reviews WHERE id=? AND (user_id=? OR ?='admin')",
    [id(req.params.id), req.user.id, req.user.role]);
  if (!result.affectedRows) throw new HttpError(404, 'Review not found');
  res.status(204).end();
});

export default router;
