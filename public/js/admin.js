// Admin dashboard: statistics, destination CRUD and booking management.
import { api } from './api.js';
import { $, html, mount, state, money, niceDate, toast, openModal, onSubmit } from './ui.js';

const CATEGORIES = ['beach', 'mountain', 'city', 'heritage', 'nature'];

export async function renderAdmin(page) {
  if (state.user?.role !== 'admin') {
    return mount(page, html`<div class="banner"><h2>Admin</h2></div><p>Sign in with an admin account to open this page.</p>`);
  }
  const [stats, list, bookings] = await Promise.all([
    api('/admin/stats'), api('/destinations?limit=50&sort=price_asc'), api('/admin/bookings'),
  ]);
  const best = Math.max(...stats.top.map((t) => t.revenue), 1);

  mount(page, html`
    <div class="banner"><h2>Dashboard</h2><p>Live figures from the database, in Indian rupees.</p></div>
    <div class="stats">
      ${[['Revenue', `₹${Number(stats.revenue).toLocaleString('en-IN')}`], ['Active bookings', stats.bookings],
        ['Travellers signed up', stats.travellers], ['Trips on sale', stats.trips]]
        .map(([label, value]) => html`<div class="panel">${label}<strong>${value}</strong></div>`)}
    </div>
    <h3 class="block">Top trips by revenue</h3>
    <div class="panel">${stats.top.length ? stats.top.map((t) => html`<div class="bar">
      <span>${t.name}</span><i data-width="${(t.revenue / best) * 100}"></i><span>₹${Number(t.revenue).toLocaleString('en-IN')}</span>
    </div>`) : 'Revenue appears here after the first booking.'}</div>

    <h3 class="block">Trips</h3>
    <button class="btn sun" data-add>Add a trip</button><br><br>
    <div class="table"><table>
      <tr><th>Name</th><th>Country</th><th>Price</th><th>Days</th><th>Seats</th><th></th></tr>
      ${list.items.map((d) => html`<tr><td>${d.name}</td><td>${d.country}</td><td>${money(d.price)}</td>
        <td>${d.duration_days}</td><td>${d.seats}</td>
        <td><button class="link" data-edit="${d.id}">Edit</button> <button class="link" data-delete="${d.id}">Delete</button></td></tr>`)}
    </table></div>

    <h3 class="block">Recent bookings</h3>
    <div class="table"><table>
      <tr><th>Code</th><th>Customer</th><th>Trip</th><th>Date</th><th>Total</th><th>Status</th></tr>
      ${bookings.map((b) => html`<tr><td>${b.code}</td><td title="${b.email}">${b.customer}</td><td>${b.destination}</td>
        <td>${niceDate(b.travel_date)}</td><td>${money(b.total_price)}</td>
        <td>${b.status}${b.status === 'confirmed' && html`
          <button class="link" data-status="completed" data-id="${b.id}">Complete</button>
          <button class="link" data-status="cancelled" data-id="${b.id}">Cancel</button>`}</td></tr>`)}
    </table></div>`);

  for (const bar of page.querySelectorAll('[data-width]')) bar.style.setProperty('--w', `${bar.dataset.width}%`);

  page.onclick = async (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const { edit, status, id } = button.dataset;
    try {
      if ('add' in button.dataset) tripForm(null, page);
      if (edit) tripForm(list.items.find((d) => d.id === Number(edit)), page);
      if (button.dataset.delete && confirm('Delete this trip? Trips with bookings are archived instead.')) {
        const result = await api(`/destinations/${button.dataset.delete}`, { method: 'DELETE' });
        toast(result.archived ? 'Trip archived' : 'Trip deleted');
        await renderAdmin(page);
      }
      if (status) {
        await api(`/admin/bookings/${id}`, { method: 'PATCH', body: { status } });
        toast(`Booking ${status}`);
        await renderAdmin(page);
      }
    } catch (err) { toast(err.message, true); }
  };
}

function tripForm(trip, page) {
  const field = (label, name, type = 'text', extra = '') =>
    html`<label>${label}<input name="${name}" type="${type}" step="any" value="${trip?.[name]}" ${extra}></label>`;
  const modal = openModal(html`
    <h2>${trip ? `Edit ${trip.name}` : 'Add a trip'}</h2>
    <form class="form">
      <div class="two">${field('Name', 'name')}${field('Country', 'country')}</div>
      <div class="two">
        <label>Type<select name="category">${CATEGORIES.map((c) =>
          html`<option ${trip?.category === c ? 'selected' : ''}>${c}</option>`)}</select></label>
        ${field('Price (INR)', 'price', 'number')}
      </div>
      <div class="two">${field('Days', 'duration_days', 'number')}${field('Seats per date', 'seats', 'number')}</div>
      <div class="two">${field('Latitude', 'latitude', 'number')}${field('Longitude', 'longitude', 'number')}</div>
      ${field('Photo link (optional, https)', 'image_url', 'url')}
      <label>Description<textarea name="description" rows="3">${trip?.description}</textarea></label>
      <p class="form-error" role="alert"></p>
      <button class="btn">${trip ? 'Save changes' : 'Add trip'}</button>
    </form>`);
  onSubmit($('form', modal), async (body) => {
    await api(trip ? `/destinations/${trip.id}` : '/destinations', { method: trip ? 'PUT' : 'POST', body });
    modal.close();
    toast(trip ? 'Changes saved' : 'Trip added');
    await renderAdmin(page);
  });
}
