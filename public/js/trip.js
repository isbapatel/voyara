// The slide-in panel for one trip: weather, map, booking and reviews.
import { api } from './api.js';
import { $, html, mount, state, money, niceDate, tomorrow, photo, toast, onSubmit } from './ui.js';
import { showAuth } from './auth.js';
import { boardingPass } from './pass.js';

const dialog = () => $('#tripDialog');
let map;

const sky = (code) =>
  code === 0 ? ['☀️', 'Clear'] : code <= 3 ? ['⛅', 'Cloudy'] : code <= 48 ? ['🌫️', 'Fog']
    : code <= 67 || (code >= 80 && code <= 82) ? ['🌧️', 'Rain'] : code <= 86 ? ['❄️', 'Snow'] : ['⛈️', 'Storm'];

export async function openTrip(id) {
  const trip = await api(`/destinations/${id}`);
  const el = dialog();
  map?.remove();
  map = null;
  mount(el, html`
    <button class="close" data-close aria-label="Close">×</button>
    <div class="drawer-photo" id="tripPhoto"><div>
      <h2>${trip.name}</h2>
      <p>${trip.country}, ${trip.duration_days} days, <span data-money="${trip.price}">${money(trip.price)}</span> per traveller</p>
    </div></div>
    <div class="drawer-body">
      <p>${trip.description}</p>
      <section class="panel"><h3>Weather there now</h3><div id="weather">Loading the forecast…</div></section>
      <section class="panel"><h3>Book this trip</h3>
        <form class="form" id="bookForm">
          <div class="two">
            <label>Travel date<input type="date" name="travel_date" required min="${tomorrow()}"></label>
            <label>Travellers<input type="number" name="travellers" min="1" max="10" value="2" required></label>
          </div>
          <p id="seats"></p>
          <p>Total: <strong id="total">${money(trip.price * 2)}</strong></p>
          <p class="form-error" role="alert"></p>
          <button class="btn sun">Book trip</button>
        </form>
      </section>
      <div id="map" class="map"></div>
      <section class="panel"><h3>Reviews</h3><div id="reviews"></div></section>
    </div>`);
  $('#tripPhoto', el).style.backgroundImage = `url("${photo(trip.id)}")`;
  if (!el.open) el.showModal();
  el.scrollTop = 0;

  const form = $('#bookForm', el);
  form.addEventListener('input', async (e) => {
    const { travel_date: date, travellers } = Object.fromEntries(new FormData(form));
    $('#total', el).textContent = money(trip.price * (Number(travellers) || 0));
    if (e.target.name === 'travel_date' && date >= tomorrow()) {
      const { left } = await api(`/destinations/${trip.id}/availability?date=${date}`);
      $('#seats', el).textContent = left ? `${left} seats left on ${niceDate(date)}` : 'Sold out on that date';
    }
  });

  onSubmit(form, async (body) => {
    if (!state.user) return showAuth('login');
    const booking = await api('/bookings', { method: 'POST', body: { ...body, destination_id: trip.id } });
    mount(form, html`<div class="printing">${boardingPass(booking)}</div>
      <a class="btn" href="#/trips" data-close>See my trips</a>`);
    toast('Trip booked');
  });

  showMap(trip);
  showWeather(trip.id);
  showReviews(trip.id);
}

function showMap(trip) {
  const box = $('#map', dialog());
  if (!window.L) return mount(box, html`<p class="map-note">The map could not load. Check your internet connection.</p>`);
  map = L.map(box, { scrollWheelZoom: false }).setView([trip.latitude, trip.longitude], 7);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(map);
  L.circleMarker([trip.latitude, trip.longitude], { radius: 10, color: '#082a3a', fillColor: '#ffc845', fillOpacity: 1 }).addTo(map);
  setTimeout(() => map?.invalidateSize(), 550);
}

async function showWeather(id) {
  const box = $('#weather', dialog());
  const { weather } = await api(`/destinations/${id}/weather`).catch(() => ({}));
  if (!weather) return mount(box, 'The forecast is unavailable right now. Try again in a minute.');
  mount(box, html`
    <p>${Math.round(weather.temperature)}°C, ${sky(weather.code)[1].toLowerCase()}</p>
    <div class="forecast">${weather.days.map((d) => html`<div>
      ${new Date(`${d.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' })}
      <span title="${sky(d.code)[1]}">${sky(d.code)[0]}</span>
      ${Math.round(d.max)}° / ${Math.round(d.min)}°
    </div>`)}</div>`);
}

async function showReviews(id) {
  const box = $('#reviews', dialog());
  const reviews = await api(`/destinations/${id}/reviews`);
  const mine = reviews.find((r) => r.user_id === state.user?.id);
  mount(box, html`
    ${reviews.length ? reviews.map((r) => html`<article class="review">
      <strong>${r.name}</strong> <span class="stars" aria-label="${r.rating} out of 5">${'★'.repeat(r.rating)}</span>
      <p>${r.comment}</p>
      ${(r.user_id === state.user?.id || state.user?.role === 'admin') && html`<button class="link" data-delete="${r.id}">Delete review</button>`}
    </article>`) : html`<p>No reviews yet. Be the first to write one.</p>`}
    <form class="form">
      <label>Your rating<select name="rating">${[5, 4, 3, 2, 1].map((n) =>
        html`<option value="${n}" ${mine?.rating === n ? 'selected' : ''}>${n} of 5</option>`)}</select></label>
      <label>Your review<textarea name="comment" rows="3" required minlength="5" maxlength="600">${mine?.comment}</textarea></label>
      <p class="form-error" role="alert"></p>
      <button class="btn">${mine ? 'Update review' : 'Post review'}</button>
    </form>`);

  onSubmit($('form', box), async (body) => {
    if (!state.user) return showAuth('login');
    await api(`/destinations/${id}/reviews`, { method: 'PUT', body });
    toast('Review saved');
    await showReviews(id);
  });
  box.onclick = async (e) => {
    const target = e.target.closest('[data-delete]');
    if (!target) return;
    await api(`/reviews/${target.dataset.delete}`, { method: 'DELETE' });
    toast('Review deleted');
    await showReviews(id);
  };
}
