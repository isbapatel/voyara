// "My trips": read, update, cancel and delete your own bookings.
import { api } from './api.js';
import { $, html, mount, state, money, tomorrow, toast, openModal, onSubmit } from './ui.js';
import { showAuth } from './auth.js';
import { boardingPass } from './pass.js';

export async function renderTrips(page) {
  if (!state.user) {
    mount(page, html`<div class="banner"><h2>My trips</h2></div>
      <p>Sign in to see your bookings and saved places.</p><br><button class="btn" id="go">Sign in</button>`);
    $('#go', page).onclick = () => showAuth();
    return;
  }
  const [bookings, saved] = await Promise.all([api('/bookings'), api('/wishlist')]);
  mount(page, html`
    <div class="banner"><h2>My trips</h2><p>${state.user.name}, here is everything you have booked and saved.</p></div>
    <div class="stack">
      ${bookings.length ? bookings.map((b) => boardingPass(b, html`<div class="actions">
        ${b.status === 'confirmed' && b.travel_date >= tomorrow() && html`
          <button class="btn small ghost" data-edit="${b.id}">Change</button>
          <button class="btn small danger" data-cancel="${b.id}">Cancel booking</button>`}
        ${b.status === 'cancelled' && html`<button class="btn small ghost" data-remove="${b.id}">Remove from list</button>`}
      </div>`)) : html`<p>No bookings yet. <a href="#/" data-scroll="explore">Find your first trip</a>.</p>`}
    </div>
    <h3 class="block">Saved places</h3>
    <div class="actions">${saved.length
      ? saved.map((d) => html`<button class="btn ghost" data-open="${d.id}">${d.name}, <span data-money="${d.price}">${money(d.price)}</span></button>`)
      : html`<p>Tap the heart on any trip to save it here.</p>`}</div>`);

  page.onclick = async (e) => {
    const { edit, cancel, remove } = e.target.closest('button')?.dataset ?? {};
    try {
      if (edit) editBooking(bookings.find((b) => b.id === Number(edit)), page);
      if (cancel && confirm('Cancel this booking?')) {
        await api(`/bookings/${cancel}/cancel`, { method: 'PATCH' });
        toast('Booking cancelled');
        await renderTrips(page);
      }
      if (remove) {
        await api(`/bookings/${remove}`, { method: 'DELETE' });
        toast('Booking removed');
        await renderTrips(page);
      }
    } catch (err) { toast(err.message, true); }
  };
}

function editBooking(b, page) {
  const modal = openModal(html`
    <h2>Change your ${b.name} trip</h2>
    <form class="form">
      <label>Travel date<input type="date" name="travel_date" required min="${tomorrow()}" value="${b.travel_date}"></label>
      <label>Travellers<input type="number" name="travellers" required min="1" max="10" value="${b.travellers}"></label>
      <p class="form-error" role="alert"></p>
      <button class="btn">Save changes</button>
    </form>`);
  onSubmit($('form', modal), async (body) => {
    await api(`/bookings/${b.id}`, { method: 'PUT', body });
    modal.close();
    toast('Changes saved');
    await renderTrips(page);
  });
}
