// End-to-end API tests against a real MySQL database. Run "npm run db:setup" first.
// They create their own users and trip, and delete them afterwards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../server/app.js';
import { pool, query } from '../server/db.js';

const run = Date.now();
let server;
let base;

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      redirect: 'manual',
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) },
      body: body && JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    return { status: res.status, body: type.includes('json') ? await res.json() : await res.text(), headers: res.headers };
  };
}

const alice = client();
const bob = client();
const admin = client();
const guest = client();
const date = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
let trip;
let booking;

const tripBody = {
  name: `Test Island ${run}`, country: 'Testland', category: 'beach', price: 1000.5,
  duration_days: 3, seats: 5, latitude: 10, longitude: 20, description: 'A temporary trip used by the tests.',
};

test.before(async () => {
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

test.after(async () => {
  if (trip) {
    await query('DELETE FROM bookings WHERE destination_id=?', [trip.id]);
    await query('DELETE FROM destinations WHERE id=?', [trip.id]);
  }
  await query('DELETE FROM users WHERE email LIKE ?', [`%${run}@test.local`]);
  server.close();
  await pool.end();
});

test('health check reaches the database', async () => {
  assert.equal((await guest('GET', '/health')).status, 200);
});

test('registration, validation and duplicate email', async () => {
  const user = { name: 'Alice', email: `alice${run}@test.local`, password: 'password123' };
  assert.equal((await alice('POST', '/auth/register', { ...user, password: 'short' })).status, 422);
  const created = await alice('POST', '/auth/register', { ...user, role: 'admin' });
  assert.equal(created.status, 201);
  assert.equal(created.body.user.role, 'user', 'role cannot be chosen by the client');
  assert.match(created.headers.get('set-cookie'), /HttpOnly/);
  assert.equal((await guest('POST', '/auth/register', user)).status, 409);
  assert.equal((await guest('POST', '/auth/login', { email: user.email, password: 'wrong-pass' })).status, 401);
  await bob('POST', '/auth/register', { name: 'Bob', email: `bob${run}@test.local`, password: 'password123' });
});

test('only admins can create trips', async () => {
  assert.equal((await guest('POST', '/destinations', tripBody)).status, 401);
  assert.equal((await alice('POST', '/destinations', tripBody)).status, 403);
  await admin('POST', '/auth/register', { name: 'Boss', email: `boss${run}@test.local`, password: 'password123' });
  await query("UPDATE users SET role='admin' WHERE email=?", [`boss${run}@test.local`]);
  const res = await admin('POST', '/destinations', tripBody);
  assert.equal(res.status, 201);
  trip = res.body;
});

test('search, SQL injection attempt and update', async () => {
  const found = await guest('GET', `/destinations?q=${run}`);
  assert.equal(found.body.total, 1);
  const attack = await guest('GET', `/destinations?q=${encodeURIComponent("' OR 1=1 --")}&sort=__proto__`);
  assert.equal(attack.status, 200);
  assert.equal(attack.body.total, 0);
  const updated = await admin('PUT', `/destinations/${trip.id}`, { ...tripBody, price: 2000 });
  assert.equal(updated.body.price, 2000);
});

test('server calculates the price', async () => {
  const res = await alice('POST', '/bookings', { destination_id: trip.id, travel_date: date, travellers: 2, total_price: 1 });
  assert.equal(res.status, 201);
  assert.equal(res.body.total_price, 4000);
  booking = res.body;
  const past = await alice('POST', '/bookings', { destination_id: trip.id, travel_date: '2020-01-01', travellers: 1 });
  assert.equal(past.status, 422);
});

test('users cannot touch each other\'s bookings', async () => {
  assert.equal((await bob('PUT', `/bookings/${booking.id}`, { travel_date: date, travellers: 1 })).status, 404);
  assert.equal((await bob('PATCH', `/bookings/${booking.id}/cancel`)).status, 404);
  assert.equal((await bob('GET', '/bookings')).body.length, 0);
});

test('parallel requests can never overbook', async () => {
  // 5 seats, 2 already taken: of 8 simultaneous requests exactly 3 may succeed
  const results = await Promise.all(Array.from({ length: 8 }, () =>
    bob('POST', '/bookings', { destination_id: trip.id, travel_date: date, travellers: 1 })));
  assert.equal(results.filter((r) => r.status === 201).length, 3);
  assert.equal(results.filter((r) => r.status === 409).length, 5);
  assert.equal((await guest('GET', `/destinations/${trip.id}/availability?date=${date}`)).body.left, 0);
});

test('update, cancel and delete a booking', async () => {
  const smaller = await alice('PUT', `/bookings/${booking.id}`, { travel_date: date, travellers: 1 });
  assert.equal(smaller.body.total_price, 2000);
  assert.equal((await alice('DELETE', `/bookings/${booking.id}`)).status, 409);
  assert.equal((await alice('PATCH', `/bookings/${booking.id}/cancel`)).status, 200);
  assert.equal((await alice('DELETE', `/bookings/${booking.id}`)).status, 204);
});

test('reviews and wishlist', async () => {
  const url = `/destinations/${trip.id}/reviews`;
  await alice('PUT', url, { rating: 3, comment: 'Test review text' });
  await alice('PUT', url, { rating: 5, comment: 'Edited test review' });
  const list = (await guest('GET', url)).body;
  assert.equal(list.length, 1);
  assert.equal(list[0].rating, 5);
  assert.equal((await bob('DELETE', `/reviews/${list[0].id}`)).status, 404);
  assert.equal((await alice('DELETE', `/reviews/${list[0].id}`)).status, 204);
  assert.equal((await alice('PUT', `/wishlist/${trip.id}`)).status, 204);
  assert.equal((await alice('GET', '/wishlist')).body.length, 1);
  assert.equal((await alice('DELETE', `/wishlist/${trip.id}`)).status, 204);
});

test('admin stats, and deleting a booked trip archives it', async () => {
  assert.equal((await alice('GET', '/admin/stats')).status, 403);
  assert.equal((await admin('GET', '/admin/stats')).status, 200);
  assert.equal((await admin('DELETE', `/destinations/${trip.id}`)).body.archived, true);
  assert.equal((await guest('GET', `/destinations/${trip.id}`)).status, 404);
});

test('photo and weather work or fall back safely', async () => {
  const [first] = (await guest('GET', '/destinations')).body.items;
  assert.ok([200, 302].includes((await guest('GET', `/destinations/${first.id}/photo`)).status));
  assert.equal((await guest('GET', `/destinations/${first.id}/weather`)).status, 200);
});
