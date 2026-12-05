/**
 * Browser assets served from this origin, so pages keep `default-src 'self'` and carry no inline
 * script. `forms.js` turns `<form data-api="…">` into a JSON request to the API.
 *
 * - `data-method`: HTTP method (default POST).
 * - `data-extra`: JSON merged into the body (fixed values such as `{"decision":"approved"}`).
 * - `data-bool`: comma-separated fields whose "true"/"false" value becomes a boolean.
 * - `data-number`: comma-separated fields sent as numbers.
 * - Checkboxes are sent as booleans; empty optional text fields are left out.
 * - `data-success`: message shown in place of the form; `data-redirect`: page to open after;
 *   with neither, the page reloads.
 * - `data-error`: message shown when the request fails and the API's code has no message of its
 *   own (codes with a message, and the field they belong to, come from `uiMessages` in i18n).
 * - `data-done`: the note shown after the page reloads (default "Saved.").
 * - `data-reveal` (with `data-success`): shows a one-time calendar link from the response's `url`
 *   in a read-only field labelled by it; `data-reveal-open` adds a webcal:// link.
 * - `data-confirm`: question asked first; nothing is sent unless the person agrees.
 * - `data-include`: space-separated IDs of fields elsewhere on the page (often another form)
 *   sent along under their own names.
 * - `data-fill`: ID of a field that receives the response's `text` (AI drafts); the page stays,
 *   a hidden `[data-fill-box]` around the field is shown.
 * Pages with a `<meta name="csrf-token">` (the console) send it as `x-csrf-token`.
 */
export const FORMS_JS = `'use strict';
(() => {
  const meta = document.querySelector('meta[name="csrf-token"]');
  const csrf = meta ? meta.getAttribute('content') : '';
  let ui = { sending: '…', saved: '', failed: '', offline: '', errors: {} };
  try { ui = Object.assign(ui, JSON.parse(document.getElementById('hr-ui').textContent)); } catch (_) {}
  const list = (v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

  // A short note that stays after a reload ("Saved.", "Leave requested.").
  const toast = document.querySelector('.toast');
  const show = (text) => {
    if (!toast || !text) return;
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(show.t);
    show.t = setTimeout(() => { toast.hidden = true; }, 4500);
  };
  try {
    const flash = sessionStorage.getItem('hr-flash');
    if (flash) { sessionStorage.removeItem('hr-flash'); show(flash); }
  } catch (_) {}

  // <input data-filter="x"> narrows [data-filtered="x"] to rows whose data-search holds every word
  // typed (case, Turkish dotted/dotless i and accents folded).
  const fold = (v) => v.toLocaleLowerCase('tr').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/ı/g, 'i');
  document.addEventListener('input', (event) => {
    const box = event.target;
    if (!(box instanceof HTMLInputElement) || !box.dataset.filter) return;
    const scope = document.querySelector('[data-filtered="' + box.dataset.filter + '"]');
    if (!scope) return;
    const words = fold(box.value).split(/\\s+/).filter(Boolean);
    for (const row of scope.querySelectorAll('[data-search]')) {
      const text = fold(row.getAttribute('data-search') || '');
      row.hidden = !words.every((w) => text.includes(w));
    }
  });

  const clearErrors = (form) => {
    for (const el of form.querySelectorAll('[aria-invalid="true"]')) el.removeAttribute('aria-invalid');
    for (const el of form.querySelectorAll('.field-error')) el.remove();
  };
  // The message goes beside the field it is about, which is marked and focused; nothing typed is lost.
  const showError = (form, code, status) => {
    const entry = ui.errors[code];
    const message = entry ? entry[0] : (navigator.onLine === false ? ui.offline : (form.dataset.error || ui.failed));
    const fields = entry ? entry.slice(1) : [];
    for (const name of fields) {
      const field = form.querySelector('[name="' + name + '"]');
      if (!field) continue;
      field.setAttribute('aria-invalid', 'true');
      const note = document.createElement('small');
      note.className = 'field-error';
      note.id = 'err-' + name + '-' + Math.random().toString(36).slice(2, 7);
      note.textContent = message;
      field.setAttribute('aria-describedby', note.id);
      (field.closest('label') || field).insertAdjacentElement('afterend', note);
      field.focus();
      return;
    }
    if (status) status.textContent = message;
  };

  // <button data-print> prints the page (certificates).
  document.addEventListener('click', (event) => {
    const b = event.target instanceof Element ? event.target.closest('[data-print]') : null;
    if (b) window.print();
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const button = event.submitter || form.querySelector('button[type="submit"]') || form.querySelector('button');
    // Plain forms (choosing an organization, a month) still say they are working.
    if (!form.dataset.api) {
      if (button && form.method.toLowerCase() === 'post') {
        setTimeout(() => { button.disabled = true; button.textContent = ui.sending; }, 0);
      }
      return;
    }
    event.preventDefault();
    if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) return;
    clearErrors(form);
    let body = {};
    for (const [key, value] of new FormData(form)) {
      if (typeof value === 'string' && value.trim() === '') continue;
      body[key] = value;
    }
    for (const box of form.querySelectorAll('input[type="checkbox"][name]')) body[box.name] = box.checked;
    for (const name of list(form.dataset.bool)) if (name in body) body[name] = body[name] === 'true';
    for (const name of list(form.dataset.number)) if (name in body) body[name] = Number(body[name]);
    for (const id of (form.dataset.include || '').split(/\\s+/).filter(Boolean)) {
      const el = document.getElementById(id);
      if (el && el.name && typeof el.value === 'string' && el.value.trim() !== '') body[el.name] = el.value;
    }
    if (form.dataset.extra) body = Object.assign(body, JSON.parse(form.dataset.extra));
    const status = form.querySelector('[role="status"]');
    const label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = ui.sending; }
    if (status) status.textContent = '';
    let res = null;
    try {
      const headers = { 'content-type': 'application/json' };
      if (csrf) headers['x-csrf-token'] = csrf;
      res = await fetch(form.dataset.api, {
        method: form.dataset.method || 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify(body),
      });
    } catch (_) {}
    if (res && res.ok && form.dataset.fill) {
      let data = null;
      try { data = await res.json(); } catch (_) {}
      const target = document.getElementById(form.dataset.fill);
      if (target && data && typeof data.text === 'string') {
        const box = target.closest('[data-fill-box]');
        if (box) box.hidden = false;
        target.value = data.text;
        target.focus();
      }
      if (button) { button.disabled = false; button.textContent = label; }
      if (status) status.textContent = form.dataset.done || ui.aiReady || ui.saved;
      return;
    }
    if (res && res.ok) {
      let done = form.dataset.done || ui.saved;
      let next = '';
      try {
        const data = await res.clone().json();
        if (data && typeof data.message === 'string' && !form.dataset.success) done = data.message;
        // The server may name the next page (a same-site path), as setup does.
        if (data && typeof data.next === 'string' && /^[/](?![/])/.test(data.next)) next = data.next;
      } catch (_) {}
      if (next) {
        try { sessionStorage.setItem('hr-flash', done); } catch (_) {}
        location.assign(next);
      } else if (form.dataset.redirect) {
        try { sessionStorage.setItem('hr-flash', done); } catch (_) {}
        location.assign(form.dataset.redirect);
      } else if (form.dataset.success) {
        const box = document.createElement('div');
        box.className = 'notice';
        box.setAttribute('role', 'status');
        box.setAttribute('tabindex', '-1');
        const text = document.createElement('p');
        text.textContent = form.dataset.success;
        box.appendChild(text);
        let data = null;
        try { data = await res.json(); } catch (_) {}
        if (data && typeof data.status_url === 'string' && form.dataset.statusLabel &&
            data.status_url.startsWith(location.origin + '/careers/status/')) {
          const link = document.createElement('a');
          link.href = data.status_url;
          link.textContent = form.dataset.statusLabel;
          box.appendChild(link);
        }
        if (data && typeof data.url === 'string' && form.dataset.reveal &&
            data.url.startsWith(location.origin + '/calendar/')) {
          if (typeof data.message === 'string') text.textContent = data.message;
          const field = document.createElement('label');
          field.className = 'field';
          const caption = document.createElement('span');
          caption.textContent = form.dataset.reveal;
          const out = document.createElement('input');
          out.readOnly = true;
          out.value = data.url;
          out.className = 'mono';
          out.addEventListener('focus', () => out.select());
          field.append(caption, out);
          box.appendChild(field);
          if (form.dataset.revealOpen) {
            const open = document.createElement('a');
            open.href = data.url.replace(/^https:/, 'webcal:');
            open.textContent = form.dataset.revealOpen;
            box.appendChild(open);
          }
        }
        form.replaceWith(box);
        box.focus();
      } else {
        try { sessionStorage.setItem('hr-flash', done); } catch (_) {}
        location.reload();
      }
      return;
    }
    let code = '';
    if (res) { try { code = (await res.json()).error || ''; } catch (_) {} }
    if (!res) code = '';
    if (button) { button.disabled = false; button.textContent = label; }
    if (!res) { if (status) status.textContent = ui.offline; return; }
    if (code === 'step_up_required' || code === 'unauthorized') {
      if (status) status.textContent = (ui.errors[code] || [ui.failed])[0];
      return;
    }
    showError(form, code, status);
  });
})();
`;

/** Layout and form styles added to the 2earl theme for product pages, careers and the console. */
export const PAGE_CSS = `
@media print { .no-print, footer, .toast { display: none !important; } body { background: #fff; } .certificate { border: none; box-shadow: none; } }
.lead { font-size: 1.15rem; color: var(--muted); max-width: 40rem; }
.hero { padding: 3rem 0 2rem; }
.hero h1 { font-size: clamp(2rem, 5vw, 3rem); line-height: 1.1; margin: 0 0 1rem; }
.actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.5rem; }
.btn-quiet {
  display: inline-block; font-family: var(--display); font-weight: 600; color: var(--fg);
  background: var(--surface); border: 1px solid var(--rule); border-radius: 0.5rem;
  padding: 0.65rem 1.15rem; text-decoration: none; cursor: pointer;
}
.btn-quiet:hover { border-color: var(--field); }
.btn, .btn-quiet { font-size: 0.95rem; line-height: 1.3; }
.inline-forms .btn, .inline-forms .btn-quiet { padding: 0.45rem 0.85rem; font-size: 0.88rem; }
.grid.four { grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); }
.linklike { background: none; border: none; padding: 0; font: inherit; color: var(--link);
  text-decoration: underline; cursor: pointer; }
.btn:disabled, .btn-quiet:disabled { opacity: 0.6; cursor: progress; }
.grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
.grid .card { margin: 0; }
.card h3 { margin: 0 0 0.4rem; font-size: 1.05rem; }
.card p:last-child { margin-bottom: 0; }
section.block { margin: 3rem 0; }
section.block > h2 { margin: 0 0 1rem; }
.steps { counter-reset: step; list-style: none; padding: 0; display: grid; gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
.steps li { counter-increment: step; background: var(--surface); border: 1px solid var(--rule);
  border-radius: 0.75rem; padding: 1.25rem; }
.steps li::before { content: counter(step); display: inline-grid; place-items: center;
  width: 1.75rem; height: 1.75rem; border-radius: 999px; background: var(--action);
  color: var(--action-fg); font-weight: 700; margin-bottom: 0.5rem; }
.promise { border-left: var(--band) solid var(--vermilion); }
.topbar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
.topbar a { text-decoration: none; }
.brandmark { font-family: var(--display); font-weight: 700; color: var(--fg); }
label.field { display: block; margin-bottom: 0.9rem; }
label.field > span { display: block; font-size: 0.92rem; color: var(--muted); margin-bottom: 0.25rem; }
input[type="text"], input[type="email"], input[type="url"], input[type="tel"], input[type="date"],
input[type="number"], select, textarea {
  width: 100%; font: inherit; padding: 0.55rem 0.65rem; border: 1px solid var(--field);
  border-radius: 0.5rem; background: var(--surface); color: var(--fg);
}
textarea { min-height: 5.5rem; }
.row { display: grid; gap: 0 1rem; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); }
.check { display: flex; gap: 0.5rem; align-items: flex-start; margin-bottom: 0.9rem; }
.notice { background: var(--surface-2); border: 1px solid var(--rule); border-radius: 0.5rem;
  padding: 0.75rem 1rem; }
[role="status"]:empty { display: none; }
form [role="status"] { color: var(--alert); }
.toast { position: fixed; left: 50%; bottom: 1.5rem; transform: translateX(-50%); z-index: 10;
  background: var(--fg); color: var(--bg); padding: 0.7rem 1.1rem; border-radius: 0.6rem;
  box-shadow: 0 8px 24px -10px rgb(0 0 0 / 40%); font-weight: 600; max-width: calc(100vw - 2rem); }
.field-error { display: block; color: var(--alert); font-size: 0.88rem; margin: -0.5rem 0 0.9rem; }
[aria-invalid="true"] { border-color: var(--alert) !important; outline-color: var(--alert); }
details > summary { cursor: pointer; font-family: var(--display); font-weight: 600; }
details[open] > summary { margin-bottom: 1rem; }
.inline-forms { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-top: 0.75rem; }
.inline-forms form { display: inline; }
.inline-forms [role="status"] { display: inline; margin-left: 0.5rem; }
.sla-late { color: var(--alert); font-weight: 600; }
`;
