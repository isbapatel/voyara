import { html, money, niceDate } from './ui.js';

export const boardingPass = (b, actions = '') => html`
  <article class="pass ${b.status}">
    <div class="pass-main">
      <h3>${b.name}</h3><p>${b.country}</p>
      <dl>
        <div><dt>Departs</dt><dd>${niceDate(b.travel_date)}</dd></div>
        <div><dt>Duration</dt><dd>${b.duration_days} days</dd></div>
        <div><dt>Travellers</dt><dd>${b.travellers}</dd></div>
        <div><dt>Total</dt><dd data-money="${b.total_price}">${money(b.total_price)}</dd></div>
      </dl>
      ${actions}
    </div>
    <div class="pass-stub"><strong>${b.code}</strong><span>${b.status}</span></div>
  </article>`;
