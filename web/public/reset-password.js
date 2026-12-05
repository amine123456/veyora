(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const token = new URLSearchParams(location.search).get('token');

  // One page, two jobs: without a token ask where to send the link, with one choose the
  // new password. Which half is shown is decided here rather than by two routes, so the
  // link in the email can never land on the wrong form.
  const panel = token ? 'reset-choose' : 'reset-ask';
  $(panel).hidden = false;

  async function post(path, body, form) {
    const error = form.querySelector('.form__error');
    const submit = form.querySelector('button[type="submit"]');
    error.hidden = true;
    submit.disabled = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'same-origin',
        signal: controller.signal,
      });
      let data = {};
      try { data = await response.json(); } catch { /* non-JSON response */ }
      if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
      return data;
    } catch (caught) {
      error.textContent = caught.name === 'AbortError'
        ? 'That took too long. Check your connection and try again.'
        : caught.message;
      error.hidden = false;
      return null;
    } finally {
      clearTimeout(timeout);
      submit.disabled = false;
    }
  }

  if (!token) {
    const form = $('reset-ask-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = form.elements.email.value.trim();
      if (!email) return;
      const sent = await post('/api/forgot-password', { email }, form);
      // The answer is the same whether or not the address has an account, so the page
      // must not imply one exists either.
      if (sent) {
        $('reset-ask').hidden = true;
        $('reset-sent').hidden = false;
      }
    });
    return;
  }

  const form = $('reset-choose-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = form.elements.password.value;
    const confirm = form.elements.confirm.value;
    const error = form.querySelector('.form__error');
    if (password !== confirm) {
      error.textContent = 'Those two passwords are not the same.';
      error.hidden = false;
      return;
    }
    if (password.length < 10) {
      error.textContent = 'Use at least 10 characters.';
      error.hidden = false;
      return;
    }
    const done = await post('/api/reset-password', { token, password }, form);
    if (done) {
      $('reset-choose').hidden = true;
      $('reset-done').hidden = false;
      setTimeout(() => { location.assign('/account'); }, 1200);
    }
  });
})();
