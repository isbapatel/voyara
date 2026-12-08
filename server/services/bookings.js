import crypto from 'node:crypto';
import { HttpError } from '../utils.js';

/**
 * Must be called inside a transaction.
 * Locking the destination row makes bookings for it run one at a time,
 * so two people can never both take the last seat.
 */
export async function reserve(conn, { destinationId, date, travellers, ignoreBookingId = 0 }) {
  const [[destination]] = await conn.execute(
    'SELECT id,price,seats,active FROM destinations WHERE id=? FOR UPDATE', [destinationId]);
  if (!destination || !destination.active) throw new HttpError(404, 'This trip is no longer available');

  const [[{ taken }]] = await conn.execute(
    `SELECT COALESCE(SUM(travellers),0) AS taken FROM bookings
     WHERE destination_id=? AND travel_date=? AND status<>'cancelled' AND id<>?`,
    [destinationId, date, ignoreBookingId]);

  const left = destination.seats - Number(taken);
  if (travellers > left) {
    throw new HttpError(409, left > 0 ? `Only ${left} seats left on that date` : 'That date is sold out');
  }
  // the price always comes from the database, never from the browser
  return { total: Math.round(destination.price * travellers * 100) / 100 };
}

export const bookingCode = () => `VY${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
