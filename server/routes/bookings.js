import { Router } from 'express';
import { query, transaction } from '../db.js';
import { requireUser } from '../middleware/auth.js';
import { reserve, bookingCode } from '../services/bookings.js';
import { HttpError, validate, num, futureDate, today, id } from '../utils.js';

const router = Router();
router.use(requireUser);

const changes = { travel_date: futureDate, travellers: num(1, 10, { int: true }) };

const SELECT = `SELECT b.*, d.name, d.country, d.duration_days
  FROM bookings b JOIN destinations d ON d.id=b.destination_id`;

// ownership is part of the WHERE clause, so one user can never touch another's booking
async function ownBooking(conn, bookingId, userId) {
  const [[row]] = await conn.execute(
    'SELECT * FROM bookings WHERE id=? AND user_id=? FOR UPDATE', [id(bookingId), userId]);
  if (!row) throw new HttpError(404, 'Booking not found');
  return row;
}

function assertChangeable(b) {
  if (b.status !== 'confirmed') throw new HttpError(409, `This booking is ${b.status} and cannot be changed`);
  if (b.travel_date <= today()) throw new HttpError(409, 'This trip has already started');
}

router.get('/', async (req, res) => {
  res.json(await query(`${SELECT} WHERE b.user_id=? ORDER BY b.travel_date DESC, b.id DESC`, [req.user.id]));
});

router.post('/', async (req, res) => {
  const data = validate({ destination_id: num(1, 4_000_000_000, { int: true }), ...changes }, req.body);
  const newId = await transaction(async (conn) => {
    const { total } = await reserve(conn, {
      destinationId: data.destination_id, date: data.travel_date, travellers: data.travellers,
    });
    const [result] = await conn.execute(
      'INSERT INTO bookings (code,user_id,destination_id,travel_date,travellers,total_price) VALUES (?,?,?,?,?,?)',
      [bookingCode(), req.user.id, data.destination_id, data.travel_date, data.travellers, total]);
    return result.insertId;
  });
  const [booking] = await query(`${SELECT} WHERE b.id=?`, [newId]);
  res.status(201).json(booking);
});

router.put('/:id', async (req, res) => {
  const data = validate(changes, req.body);
  await transaction(async (conn) => {
    const booking = await ownBooking(conn, req.params.id, req.user.id);
    assertChangeable(booking);
    const { total } = await reserve(conn, {
      destinationId: booking.destination_id, date: data.travel_date,
      travellers: data.travellers, ignoreBookingId: booking.id,
    });
    await conn.execute('UPDATE bookings SET travel_date=?, travellers=?, total_price=? WHERE id=?',
      [data.travel_date, data.travellers, total, booking.id]);
  });
  const [booking] = await query(`${SELECT} WHERE b.id=?`, [id(req.params.id)]);
  res.json(booking);
});

router.patch('/:id/cancel', async (req, res) => {
  await transaction(async (conn) => {
    const booking = await ownBooking(conn, req.params.id, req.user.id);
    assertChangeable(booking);
    await conn.execute("UPDATE bookings SET status='cancelled' WHERE id=?", [booking.id]);
  });
  res.json({ cancelled: true });
});

router.delete('/:id', async (req, res) => {
  const result = await query("DELETE FROM bookings WHERE id=? AND user_id=? AND status='cancelled'",
    [id(req.params.id), req.user.id]);
  if (!result.affectedRows) throw new HttpError(409, 'Only your cancelled bookings can be removed');
  res.status(204).end();
});

export default router;
