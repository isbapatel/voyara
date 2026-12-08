// Landing page: hero slideshow, split-flap board, trip grid, mood rail and world map.
import { api } from './api.js';
import { $, $$, html, mount, state, money, photo, toast } from './ui.js';
import { openTrip } from './trip.js';
import { showAuth } from './auth.js';

const CATEGORIES = ['all', 'beach', 'mountain', 'city', 'heritage', 'nature'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const filters = { q: '', category: 'all', maxPrice: 250000, sort: 'popular', page: 1 };
let all = [];
let request = 0;

const reveal = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('seen'); reveal.unobserve(e.target); }
}, { threshold: 0.1 });

export async function initHome() {
  mount($('#chips'), CATEGORIES.map((c) => html`<button class="chip" data-category="${c}" aria-pressed="${c === 'all'}">${c}</button>`));
  bindFilters();
  $('#priceOut').textContent = money(filters.maxPrice);
  try {
    all = (await api('/destinations?limit=50')).items;
  } catch (err) {
    return toast(err.message, true);
  }
  // the price slider follows the catalogue, so trips added by an admin are never hidden
  const top = Math.max(250000, ...all.map((d) => d.price));
  const slider = $('#price');
  slider.max = Math.ceil(top / 5000) * 5000;
  slider.value = slider.max;
  filters.maxPrice = Number(slider.max);
  $('#priceOut').textContent = money(filters.maxPrice);

  heroSlides();
  departureBoard();
  moodRail();
  worldMap();
  await loadGrid();
}

function heroSlides() {
  const picks = all.filter((d) => ['Santorini', 'Ladakh', 'Banff', 'Bali'].includes(d.name));
  const slides = (picks.length ? picks : all.slice(0, 4)).map((d) => {
    const el = document.createElement('div');
    el.style.backgroundImage = `url("${photo(d.id)}")`;
    return el;
  });
  $('#slides').replaceChildren(...slides);
  let i = 0;
  slides[0]?.classList.add('on');
  if (!calm && slides.length > 1) {
    setInterval(() => {
      slides[i].classList.remove('on');
      i = (i + 1) % slides.length;
      slides[i].classList.add('on');
    }, 6000);
  }
}

// ---- split-flap board ----
const letters = (text, length, kind) => {
  const value = text.toUpperCase().slice(0, length).padEnd(length);
  return html`<span class="word ${kind}" aria-hidden="true">${[...value].map((c) => html`<i data-char="${c}">${c}</i>`)}</span>`;
};

function flip(root) {
  if (calm) return;
  const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  $$('i[data-char]', root).forEach((el, index) => {
    if (el.dataset.char === ' ') return;
    let ticks = 5 + (index % 14);
    el.classList.add('flip');
    const timer = setInterval(() => {
      el.textContent = ticks-- > 0 ? pool[Math.floor(Math.random() * pool.length)] : el.dataset.char;
      if (ticks < 0) { clearInterval(timer); el.classList.remove('flip'); }
    }, 70);
  });
}

function departureBoard() {
  let start = 0;
  const board = $('#board');
  const draw = () => {
    const rows = Array.from({ length: Math.min(5, all.length) }, (_, i) => all[(start + i) % all.length]);
    mount(board, rows.map((d) => html`<li><button data-open="${d.id}" aria-label="${d.name}, ${d.duration_days} days, ${money(d.price)}">
      ${letters(d.name, 12, 'name')}${letters(`${d.duration_days}D`, 3, 'days')}${letters(`${Math.round(d.price / 1000)}K`, 4, 'price')}
    </button></li>`));
    flip(board);
    start = (start + 5) % all.length;
  };
  draw();
  if (!calm) setInterval(() => { if (!board.matches(':hover, :focus-within') && !document.hidden) draw(); }, 8000);
  const tick = () => { $('#clock').textContent = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); };
  tick();
  setInterval(tick, 15000);
}

// ---- trip grid ----
export async function loadGrid() {
  const grid = $('#grid');
  const mine = ++request;
  mount(grid, [1, 2, 3, 4].map(() => html`<div class="skeleton"></div>`));
  const params = new URLSearchParams({ ...filters, category: filters.category === 'all' ? '' : filters.category, limit: 8 });
  let data;
  try {
    data = await api(`/destinations?${params}`);
  } catch (err) {
    return mount(grid, html`<p class="empty">${err.message}</p>`);
  }
  if (mine !== request) return; // a newer search has already started

  $('#resultCount').textContent = `${data.total} ${data.total === 1 ? 'trip' : 'trips'} found`;
  mount(grid, data.items.length ? data.items.map((d) => html`
    <article class="card">
      <img src="${photo(d.id)}" alt="${d.name}, ${d.country}" loading="lazy" data-fallback="${d.category}">
      <span class="tag">${d.duration_days} days</span>
      <button class="open" data-open="${d.id}">
        <h3>${d.name}</h3>
        <span class="row"><span>${d.country}<br>${d.reviews ? `★ ${d.rating} (${d.reviews})` : 'New trip'}</span>
        <span class="money" data-money="${d.price}">${money(d.price)}</span></span>
      </button>
      <button class="heart" data-save="${d.id}" aria-pressed="${state.saved.has(d.id)}" aria-label="Save ${d.name}">♥</button>
    </article>`) : html`<div class="empty"><h3>No trips match</h3><p>Raise the price limit or choose a different type.</p></div>`);

  $$('.card', grid).forEach((card) => { reveal.observe(card); tilt(card); });
  mount($('#pager'), data.pages > 1 ? Array.from({ length: data.pages }, (_, i) =>
    html`<button class="chip" data-page="${i + 1}" aria-pressed="${i + 1 === data.page}">${i + 1}</button>`) : '');
}

function tilt(card) {
  if (calm || !matchMedia('(pointer:fine)').matches) return;
  card.addEventListener('pointermove', (e) => {
    const box = card.getBoundingClientRect();
    card.style.setProperty('--ry', `${((e.clientX - box.left) / box.width - 0.5) * 6}deg`);
    card.style.setProperty('--rx', `${((e.clientY - box.top) / box.height - 0.5) * -6}deg`);
  });
  card.addEventListener('pointerleave', () => { card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); });
}

function setCategory(category) {
  filters.category = category;
  filters.page = 1;
  $$('#chips .chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.category === category));
  loadGrid();
}

function bindFilters() {
  let timer;
  const later = () => { clearTimeout(timer); timer = setTimeout(loadGrid, 300); };
  $('#searchInput').addEventListener('input', (e) => { filters.q = e.target.value; filters.page = 1; later(); });
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); $('#explore').scrollIntoView(); });
  $('#chips').addEventListener('click', (e) => { const c = e.target.dataset.category; if (c) setCategory(c); });
  $('#price').addEventListener('input', (e) => {
    filters.maxPrice = Number(e.target.value);
    filters.page = 1;
    $('#priceOut').textContent = money(filters.maxPrice);
    later();
  });
  $('#sort').addEventListener('change', (e) => { filters.sort = e.target.value; filters.page = 1; loadGrid(); });
  $('#pager').addEventListener('click', async (e) => {
    if (!e.target.dataset.page) return;
    filters.page = Number(e.target.dataset.page);
    await loadGrid();
    $('#explore').scrollIntoView();
  });

  document.addEventListener('click', async (e) => {
    const open = e.target.closest('[data-open]');
    if (open) return openTrip(open.dataset.open).catch((err) => toast(err.message, true));
    const heart = e.target.closest('[data-save]');
    if (!heart) return;
    if (!state.user) return showAuth();
    const id = Number(heart.dataset.save);
    const saved = state.saved.has(id);
    try {
      await api(`/wishlist/${id}`, { method: saved ? 'DELETE' : 'PUT' });
      state.saved[saved ? 'delete' : 'add'](id);
      heart.setAttribute('aria-pressed', !saved);
      toast(saved ? 'Removed from saved places' : 'Saved');
    } catch (err) { toast(err.message, true); }
  });
}

function moodRail() {
  mount($('#rail'), CATEGORIES.slice(1).map((c) => html`<button class="mood" data-mood="${c}">${c}</button>`));
  $$('.mood').forEach((el) => {
    const example = all.find((d) => d.category === el.dataset.mood);
    el.style.backgroundImage = `url("${example ? photo(example.id) : `/api/art/${el.dataset.mood}`}")`;
    el.addEventListener('click', () => { setCategory(el.dataset.mood); $('#explore').scrollIntoView(); });
  });
}

function worldMap() {
  const box = $('#worldMap');
  if (!window.L) return mount(box, html`<p class="map-note">The map could not load. Check your internet connection.</p>`);
  const map = L.map(box, { scrollWheelZoom: false, worldCopyJump: true }).setView([22, 40], 2);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(map);
  for (const d of all) {
    const label = document.createElement('button');
    label.className = 'link';
    label.dataset.open = d.id;
    label.textContent = `View ${d.name}`;
    L.circleMarker([d.latitude, d.longitude], { radius: 8, color: '#082a3a', fillColor: '#ffc845', fillOpacity: 1 })
      .bindPopup(label).addTo(map);
  }
  // Leaflet stops click bubbling inside popups, so wire the button directly
  map.on('popupopen', (e) => {
    const button = e.popup.getElement().querySelector('[data-open]');
    button.onclick = () => openTrip(button.dataset.open);
  });
}
