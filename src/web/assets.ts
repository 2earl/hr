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
 * - `data-error`: message shown when the request fails.
 * - `data-confirm`: question asked first; nothing is sent unless the person agrees.
 * Pages with a `<meta name="csrf-token">` (the console) send it as `x-csrf-token`.
 */
export const FORMS_JS = `'use strict';
(() => {
  const meta = document.querySelector('meta[name="csrf-token"]');
  const csrf = meta ? meta.getAttribute('content') : '';
  const list = (v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
  // <input data-filter="x"> narrows <ul data-filtered="x"> to rows whose data-search contains
  // every word typed (Turkish dotted/dotless i folded).
  const fold = (v) => v.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  document.addEventListener('input', (event) => {
    const box = event.target;
    if (!(box instanceof HTMLInputElement) || !box.dataset.filter) return;
    const list = document.querySelector('[data-filtered="' + box.dataset.filter + '"]');
    if (!list) return;
    const words = fold(box.value).split(/\\s+/).filter(Boolean);
    for (const row of list.querySelectorAll('[data-search]')) {
      const text = fold(row.getAttribute('data-search') || '');
      row.hidden = !words.every((w) => text.includes(w));
    }
  });
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.api) return;
    event.preventDefault();
    if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) return;
    let body = {};
    for (const [key, value] of new FormData(form)) {
      if (typeof value === 'string' && value.trim() === '') continue;
      body[key] = value;
    }
    for (const box of form.querySelectorAll('input[type="checkbox"][name]')) body[box.name] = box.checked;
    for (const name of list(form.dataset.bool)) if (name in body) body[name] = body[name] === 'true';
    for (const name of list(form.dataset.number)) if (name in body) body[name] = Number(body[name]);
    if (form.dataset.extra) body = Object.assign(body, JSON.parse(form.dataset.extra));
    const button = form.querySelector('button[type="submit"]') || form.querySelector('button');
    const status = form.querySelector('[role="status"]');
    if (button) button.disabled = true;
    if (status) status.textContent = '';
    try {
      const headers = { 'content-type': 'application/json' };
      if (csrf) headers['x-csrf-token'] = csrf;
      const res = await fetch(form.dataset.api, {
        method: form.dataset.method || 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify(body),
      });
      if (res.ok) {
        if (form.dataset.redirect) {
          location.assign(form.dataset.redirect);
        } else if (form.dataset.success) {
          const done = document.createElement('div');
          done.className = 'notice';
          done.setAttribute('role', 'status');
          done.setAttribute('tabindex', '-1');
          const text = document.createElement('p');
          text.textContent = form.dataset.success;
          done.appendChild(text);
          let data = null;
          try { data = await res.json(); } catch (_) {}
          if (data && typeof data.status_url === 'string' && form.dataset.statusLabel &&
              data.status_url.startsWith(location.origin + '/careers/status/')) {
            const link = document.createElement('a');
            link.href = data.status_url;
            link.textContent = form.dataset.statusLabel;
            done.appendChild(link);
          }
          form.replaceWith(done);
          done.focus();
        } else {
          location.reload();
        }
        return;
      }
    } catch (_) {}
    if (status) status.textContent = form.dataset.error || '';
    if (button) button.disabled = false;
  });
})();
`;

/** Layout and form styles added to the 2earl theme for product pages, careers and the console. */
export const PAGE_CSS = `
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
details > summary { cursor: pointer; font-family: var(--display); font-weight: 600; }
details[open] > summary { margin-bottom: 1rem; }
.inline-forms { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-top: 0.75rem; }
.inline-forms form { display: inline; }
.inline-forms [role="status"] { display: inline; margin-left: 0.5rem; }
.sla-late { color: var(--alert); font-weight: 600; }
`;
