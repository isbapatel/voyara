import { api } from './api.js';
import { $, html, state, openModal, onSubmit, toast } from './ui.js';

export async function refreshUser() {
  state.user = (await api('/auth/me')).user;
  state.saved = new Set(state.user ? (await api('/wishlist')).map((d) => d.id) : []);
  $('#authButton').textContent = state.user ? 'Sign out' : 'Sign in';
  $('#adminLink').hidden = state.user?.role !== 'admin';
}

export function showAuth(mode = 'login') {
  const register = mode === 'register';
  const modal = openModal(html`
    <h2>${register ? 'Create your account' : 'Welcome back'}</h2>
    <form class="form">
      ${register ? html`<label>Name<input name="name" required minlength="2" maxlength="80" autocomplete="name"></label>` : ''}
      <label>Email<input name="email" type="email" required autocomplete="email"></label>
      <label>Password<input name="password" type="password" required minlength="${register ? 8 : 1}" maxlength="72"
        autocomplete="${register ? 'new-password' : 'current-password'}"></label>
      <p class="form-error" role="alert"></p>
      <button class="btn">${register ? 'Create account' : 'Sign in'}</button>
      <button type="button" class="link" data-swap>${register ? 'I already have an account' : 'Create an account'}</button>
    </form>`);
  $('[data-swap]', modal).addEventListener('click', () => showAuth(register ? 'login' : 'register'));
  onSubmit($('form', modal), async (body) => {
    await api(`/auth/${mode}`, { method: 'POST', body });
    await refreshUser();
    modal.close();
    toast(`Signed in as ${state.user.name}`);
    window.dispatchEvent(new Event('userchange'));
  });
}

export async function signOut() {
  await api('/auth/logout', { method: 'POST' });
  await refreshUser();
  toast('Signed out');
  location.hash = '#/';
  window.dispatchEvent(new Event('userchange'));
}
