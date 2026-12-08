export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const state = { user: null, saved: new Set(), rates: { INR: 1 }, currency: 'INR' };

// html`` escapes every interpolated value, which blocks XSS. Nested html`` is kept as markup.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const escape = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const render = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(render).join('') : v === false ? '' : escape(v));
export const html = (parts, ...values) =>
  new Safe(parts.reduce((out, part, i) => out + part + (i < values.length ? render(values[i]) : ''), ''));
export const mount = (el, content) => { el.innerHTML = render(content); return el; };

export function money(inr) {
  const rate = state.rates[state.currency] || 1;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: state.currency, maximumFractionDigits: 0,
  }).format(inr * rate);
}

export const niceDate = (d) =>
  new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function tomorrow() {
  const d = new Date(Date.now() + 86400000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const photo = (id) => `/api/destinations/${id}/photo`;

export function toast(message, bad = false) {
  const el = document.createElement('div');
  el.className = `toast${bad ? ' bad' : ''}`;
  el.textContent = message;
  // an open <dialog> sits above everything, so the toast has to live inside it
  const host = $$('dialog[open]').at(-1) || document.body;
  // redrawing a dialog removes its children, so recreate the box when it is gone
  const box = $('#toasts') || Object.assign(document.createElement('div'), { id: 'toasts' });
  if (box.parentElement !== host) host.append(box);
  box.append(el);
  setTimeout(() => el.remove(), 3800);
}

/** Handle a form: disables the button while saving and shows server errors inline. */
export function onSubmit(form, handler) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $('button:not([type=button])', form);
    const error = $('.form-error', form);
    button.disabled = true;
    if (error) error.textContent = '';
    try {
      await handler(Object.fromEntries(new FormData(form)));
    } catch (err) {
      if (error) error.textContent = err.message; else toast(err.message, true);
    } finally {
      button.disabled = false;
    }
  });
}

export function openModal(content) {
  const modal = $('#modal');
  mount(modal, html`<button class="close" data-close aria-label="Close">×</button>${content}`);
  if (!modal.open) modal.showModal();
  return modal;
}

export const closeDialogs = () => $$('dialog[open]').forEach((d) => d.close());

// click on [data-close] or on the backdrop closes a dialog
for (const dialog of $$('dialog')) {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });
}
