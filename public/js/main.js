// Entry point: session, currency, scroll effects and a tiny hash router.
import { api } from './api.js';
import { $, $$, html, mount, state, money, toast, closeDialogs } from './ui.js';
import { refreshUser, showAuth, signOut } from './auth.js';
import { initHome, loadGrid } from './home.js';
import { renderTrips } from './trips.js';
import { renderAdmin } from './admin.js';

async function route() {
  const view = { '#/trips': renderTrips, '#/admin': renderAdmin }[location.hash];
  closeDialogs();
  $('#home').hidden = Boolean(view);
  $('#page').hidden = !view;
  onScroll();
  if (view) {
    scrollTo({ top: 0, behavior: 'instant' });
    $('#page').onclick = null;
    try { await view($('#page')); } catch (err) { toast(err.message, true); }
  }
}

function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  $('#progress').style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  $('#nav').classList.toggle('solid', scrollY > 40 || !$('#page').hidden);
  if (scrollY < innerHeight && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('#slides').style.translate = `0 ${scrollY * 0.3}px`; // parallax
  }
}

async function loadRates() {
  const { rates } = await api('/rates').catch(() => ({}));
  if (!rates) return; // stays in rupees
  state.rates = rates;
  mount($('#currency'), Object.keys(rates).map((c) => html`<option>${c}</option>`));
}

$('#currency').addEventListener('change', (e) => {
  state.currency = e.target.value;
  $$('[data-money]').forEach((el) => { el.textContent = money(Number(el.dataset.money)); });
  $('#priceOut').textContent = money(Number($('#price').value));
  if (!$('#page').hidden) route();
});

$('#authButton').addEventListener('click', () => (state.user ? signOut() : showAuth()));

document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-scroll]');
  if (!link) return;
  e.preventDefault();
  history.pushState(null, '', '#/');
  route();
  $(`#${link.dataset.scroll}`).scrollIntoView();
});

// missing photo: show generated artwork instead
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img.dataset?.fallback) {
    img.src = `/api/art/${img.dataset.fallback}`;
    delete img.dataset.fallback;
  }
}, true);

addEventListener('scroll', onScroll, { passive: true });
addEventListener('hashchange', route);
addEventListener('userchange', () => { if ($('#page').hidden) loadGrid(); else route(); });

await refreshUser().catch(() => {});
await initHome();
await loadRates();
await route();
