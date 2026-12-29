import { api } from '../api.js';
import { el } from '../dom.js';

/** Password given in the link as #password=…, removed from the address bar as soon as the page loads. */
const linkPassword = (() => {
  const value = new URLSearchParams(location.hash.slice(1)).get('password');
  if (value !== null) history.replaceState(null, '', location.pathname + location.search);
  return value;
})();

/** `options`: { mfa, demoPassword, demoUrl } from GET /api/session. */
export function renderLogin(root, onSuccess, { mfa = false, demoPassword = null, demoUrl = null } = {}) {
  const input = el('input', { class: 'field', type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: true });
  const code = mfa && el('input', {
    class: 'field', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: 'Authenticator code', maxlength: 8,
  });
  const error = el('div', { class: 'error' });
  const submit = el('button', { class: 'primary', type: 'submit' }, 'Sign in');

  const form = el('form', {
    class: 'login',
    onSubmit: async (event) => {
      event.preventDefault();
      submit.disabled = true;
      error.textContent = '';
      try {
        const result = await api.login(input.value, code ? code.value : undefined);
        if (result?.redirect) {
          location.assign(result.redirect);
          return;
        }
        onSuccess();
      } catch (e) {
        error.textContent = e.message;
        submit.disabled = false;
        input.select();
      }
    },
  },
  el('h1', {}, 'Start a Claude session'),
  el('p', {}, 'Sign in to launch remote-control sessions on your machines.'),
  demoPassword && el('p', {}, `New here? The demo password, “${demoPassword}”, is filled in: just sign in to look around.`),
  demoUrl && el('p', {}, 'Just looking around? ', el('a', { href: demoUrl }, 'Open the demo'), '.'),
  input, code, submit, error);

  root.replaceChildren(form);
  input.focus();
  if (linkPassword) {
    input.value = linkPassword;
    form.requestSubmit();
  } else if (demoPassword) {
    input.value = demoPassword;
    input.select();
  }
}
