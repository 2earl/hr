/**
 * Browser assets served from this origin, so pages keep `default-src 'self'` and carry no inline
 * script.
 */
export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><clipPath id="r"><rect width="32" height="32" rx="7"/></clipPath><g clip-path="url(#r)"><rect width="16" height="16" fill="#ed1c24"/><rect x="16" width="16" height="16" fill="#f15a24"/><rect y="16" width="16" height="16" fill="#f7931e"/><rect x="16" y="16" width="16" height="16" fill="#fbb03b"/></g></svg>`;

/**
 * Tiny FOUC-preventing color-scheme script (`/assets/theme.js`), served from `'self'` so CSP stays
 * `script-src 'self'`. Follows Modern Web Guidance two-state toggle: system default (`light dark`)
 * vs. opposite override (`light` or `dark`), persisted in `localStorage` and synced across tabs.
 */
export const THEME_JS = `'use strict';
(() => {
  const key = 'color-scheme';
  const meta = document.querySelector('meta[name="color-scheme"]');
  const read = () => { try { const v = localStorage.getItem(key); return v === 'light' || v === 'dark' ? v : null; } catch (_) { return null; } };
  const apply = (v) => { if (meta) meta.setAttribute('content', v || 'light dark'); };
  apply(read());
  window.addEventListener('storage', (e) => { if (e.key === key) apply(read()); });
  document.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-theme-toggle]') : null;
    if (!btn) return;
    const sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const current = read() || (sysDark ? 'dark' : 'light');
    const target = current === 'dark' ? 'light' : 'dark';
    const next = target === (sysDark ? 'dark' : 'light') ? null : target;
    try { if (next) localStorage.setItem(key, next); else localStorage.removeItem(key); } catch (_) {}
    apply(next);
  });
})();
`;

/**
 * `forms.js` turns `<form data-api="…">` into a JSON request to the API, handles native `<dialog>`
 * confirmations, `[data-copy]` clipboard buttons, and `/` search focus shortcuts.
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
 * - `data-confirm`: question asked first in a native `<dialog>` modal; nothing is sent unless confirmed.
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

  // <button data-print> prints the page (certificates); <button data-copy="..."> copies text.
  document.addEventListener('click', async (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('[data-print]')) { window.print(); return; }
    const copyBtn = target.closest('[data-copy]');
    if (copyBtn) {
      const value = copyBtn.getAttribute('data-copy') || '';
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        show(ui.copied || ui.saved);
      } catch (_) {}
    }
  });

  // Pressing "/" focuses the first table/list filter input on the page when not typing in a field.
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    const filter = document.querySelector('input[data-filter]');
    if (filter instanceof HTMLInputElement) {
      event.preventDefault();
      filter.focus();
      filter.select();
    }
  });

  // Native <dialog> confirmation (falls back to window.confirm only if dialog is absent).
  const confirmDialog = document.getElementById('hr-confirm');
  const askConfirm = (question) => {
    if (!(confirmDialog instanceof HTMLDialogElement) || typeof confirmDialog.showModal !== 'function') {
      return Promise.resolve(window.confirm(question));
    }
    const msg = document.getElementById('hr-confirm-msg');
    if (msg) msg.textContent = question;
    return new Promise((resolve) => {
      const onClose = () => {
        const ok = confirmDialog.returnValue === 'confirm';
        confirmDialog.returnValue = '';
        resolve(ok);
      };
      confirmDialog.addEventListener('close', onClose, { once: true });
      confirmDialog.showModal();
    });
  };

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
    if (form.dataset.confirm && !(await askConfirm(form.dataset.confirm))) return;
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
@media print { .no-print, footer, .toast, .topbar { display: none !important; } body { background: #fff; } .certificate { border: none; box-shadow: none; } }
.lead { font-size: 1.12rem; color: var(--muted); max-width: 40rem; line-height: 1.62; }
.eyebrow {
  display: inline-flex; align-items: center; gap: 0.45rem;
  font-size: 0.82rem; font-weight: 600; color: var(--link);
  background: var(--brand-tint); border: 1px solid color-mix(in srgb, var(--vermilion) 24%, var(--rule));
  padding: 0.28rem 0.75rem; border-radius: 999px; margin: 0 0 1rem;
}
.hero { padding: 2.5rem 0 2rem; }
.hero h1 { font-size: clamp(2.05rem, 4.4vw, 3.15rem); line-height: 1.08; margin: 0 0 1rem; font-weight: 600; }
.hero-grid {
  display: grid; gap: 2.25rem; align-items: center;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
}
@media (max-width: 56rem) {
  .hero-grid { grid-template-columns: 1fr; gap: 1.75rem; }
  .hero { padding: 1.75rem 0 1.25rem; }
}
.actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.5rem; align-items: center; }
.btn-quiet {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem;
  font-family: var(--display); font-weight: 600; color: var(--fg);
  background: var(--surface); border: 1px solid var(--rule); border-radius: 0.55rem;
  padding: 0.65rem 1.2rem; text-decoration: none; cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.btn-quiet:hover { border-color: var(--field); background: var(--surface-2); }
.btn, .btn-quiet { font-size: 0.95rem; line-height: 1.3; min-height: 2.75rem; }
.inline-forms .btn, .inline-forms .btn-quiet { padding: 0.45rem 0.85rem; font-size: 0.88rem; min-height: 2.35rem; }
.grid.four { grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr)); }
.linklike { background: none; border: none; padding: 0; font: inherit; color: var(--link);
  text-decoration: underline; cursor: pointer; }
.btn:disabled, .btn-quiet:disabled { opacity: 0.6; cursor: progress; }
.grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(15.5rem, 1fr)); }
.grid.two { grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr)); }
.grid .card { margin: 0; }
.card h3 { margin: 0 0 0.45rem; font-size: 1.05rem; font-weight: 600; }
.card p:last-child { margin-bottom: 0; }
section.block { margin: 3.5rem 0; }
section.block > h2 { margin: 0 0 0.5rem; font-size: clamp(1.4rem, 2.5vw, 1.75rem); font-weight: 600; }
.section-lead { margin: 0 0 1.35rem; color: var(--muted); max-width: 42rem; }
.steps { counter-reset: step; list-style: none; padding: 0; display: grid; gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
.steps li { counter-increment: step; background: var(--surface); border: 1px solid var(--rule);
  border-radius: 0.85rem; padding: 1.35rem; box-shadow: var(--shadow-sm); }
.steps li::before { content: counter(step); display: inline-grid; place-items: center;
  width: 2rem; height: 2rem; border-radius: 999px; background: var(--brand-tint);
  color: var(--link); border: 1px solid color-mix(in srgb, var(--vermilion) 28%, var(--rule));
  font-family: var(--display); font-weight: 700; font-size: 0.9rem; margin-bottom: 0.75rem; }

/* Crisp left accent bar without pinched rounded corners. */
.promise { position: relative; overflow: hidden; padding-left: 1.65rem; }
.promise::before {
  content: ''; position: absolute; inset: 0 auto 0 0; width: 0.3rem;
  background: linear-gradient(180deg, var(--red), var(--vermilion), var(--orange));
}
.feature-card { display: flex; flex-direction: column; gap: 0.45rem; transition: border-color 140ms ease, transform 140ms ease; }
.feature-card:hover { border-color: var(--field); }
.feature-ico {
  width: 2.25rem; height: 2.25rem; border-radius: 0.6rem;
  display: inline-grid; place-items: center; margin-bottom: 0.35rem;
  background: var(--brand-tint); color: var(--link);
}
.glossary-card { display: flex; flex-direction: column; gap: 0.35rem; }
.glossary-meaning { font-size: 0.84rem; font-weight: 600; color: var(--link); }
.access-card {
  background: linear-gradient(135deg, var(--surface) 0%, color-mix(in srgb, var(--brand-tint) 42%, var(--surface)) 100%);
  border: 1px solid var(--rule); border-radius: 0.95rem; padding: 1.75rem; box-shadow: var(--shadow-sm);
}
.access-list { list-style: none; padding: 0; margin: 1rem 0 0; display: grid; gap: 0.6rem; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); }
.access-list li { position: relative; padding-left: 1.55rem; font-size: 0.95rem; }
.access-list li::before { content: '✓'; position: absolute; left: 0; color: var(--good); font-weight: 700; }

/* Interactive zero-JS workspace preview in the hero. */
.preview-card {
  background: var(--surface); border: 1px solid var(--rule); border-radius: 1rem;
  box-shadow: var(--shadow-md); overflow: hidden;
}
.preview-chrome {
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  padding: 0.75rem 1rem; background: var(--surface-2); border-bottom: 1px solid var(--rule);
  font-size: 0.82rem; font-weight: 600;
}
.preview-chrome-left { display: inline-flex; align-items: center; gap: 0.5rem; }
.preview-dots { display: inline-flex; gap: 0.3rem; }
.preview-dots i { width: 0.55rem; height: 0.55rem; border-radius: 999px; background: var(--rule); display: block; }
.preview-tabs { position: relative; }
.pt-radio { position: absolute; opacity: 0; pointer-events: none; }
.pt-bar {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.25rem;
  padding: 0.45rem; background: var(--bg); border-bottom: 1px solid var(--rule);
}
.pt-tab {
  display: flex; align-items: center; justify-content: center; text-align: center;
  min-height: 2.35rem; padding: 0.35rem 0.5rem; border-radius: 0.5rem;
  font-family: var(--display); font-size: 0.82rem; font-weight: 600;
  color: var(--muted); cursor: pointer; transition: background-color 140ms ease, color 140ms ease;
}
.pt-tab:hover { color: var(--fg); background: var(--surface-2); }
#pt-0:checked ~ .pt-bar label[for="pt-0"],
#pt-1:checked ~ .pt-bar label[for="pt-1"],
#pt-2:checked ~ .pt-bar label[for="pt-2"] {
  background: var(--surface); color: var(--fg); box-shadow: var(--shadow-sm);
}
#pt-0:focus-visible ~ .pt-bar label[for="pt-0"],
#pt-1:focus-visible ~ .pt-bar label[for="pt-1"],
#pt-2:focus-visible ~ .pt-bar label[for="pt-2"] {
  outline: 2px solid var(--focus); outline-offset: -2px;
}
.pt-panel { display: none; padding: 1rem 1.1rem 1.1rem; }
#pt-0:checked ~ .pt-panel[data-pt="0"],
#pt-1:checked ~ .pt-panel[data-pt="1"],
#pt-2:checked ~ .pt-panel[data-pt="2"] { display: block; }
.pt-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.85rem; }
.pt-head strong { font-family: var(--display); font-size: 0.96rem; font-weight: 600; }
.pt-rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.pt-row {
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  padding: 0.65rem 0.75rem; border-radius: 0.6rem; background: var(--bg);
  border: 1px solid var(--rule);
}
.pt-row-main { min-width: 0; }
.pt-row-title { display: block; font-size: 0.88rem; font-weight: 600; color: var(--fg); }
.pt-row-meta { display: block; font-size: 0.78rem; color: var(--muted); }
.pt-pill {
  flex: none; font-size: 0.74rem; font-weight: 600; padding: 0.16rem 0.55rem;
  border-radius: 999px; white-space: nowrap;
}
.pt-pill.good { background: var(--good-tint); color: var(--good); }
.pt-pill.wait { background: var(--wait-tint); color: var(--wait); }
.pt-pill.info { background: var(--info-tint); color: var(--info); }
.pt-foot {
  margin-top: 0.85rem; padding-top: 0.75rem; border-top: 1px solid var(--rule);
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem;
}
.pt-promise {
  display: inline-flex; border: 1px solid var(--rule); border-radius: 999px; overflow: hidden;
  font-size: 0.76rem; font-weight: 600;
}
.pt-promise span { padding: 0.18rem 0.6rem; background: var(--good-tint); color: var(--good); }
.pt-promise span + span { border-left: 1px solid var(--rule); }
.pt-caption { font-size: 0.78rem; color: var(--muted); margin: 0; }

/* Unified public topbar with >= 44px mobile touch targets. */
.topbar {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem;
  padding: 0.35rem 0 1.25rem; border-bottom: 1px solid var(--rule); margin-bottom: 0.5rem;
}
.topbar a { text-decoration: none; }
.brandmark {
  display: inline-flex; align-items: center; gap: 0.6rem; min-height: 2.75rem;
  font-family: var(--display); font-weight: 700; font-size: 1.05rem; color: var(--fg);
}
.topbar-links { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
.topbar-link {
  display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0 0.75rem;
  border-radius: 0.5rem; font-size: 0.92rem; font-weight: 500; color: var(--fg);
}
.topbar-link:hover, .topbar-link[aria-current="page"] { background: var(--surface-2); color: var(--link); }
.topbar-cta {
  display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0 0.95rem;
  border-radius: 0.55rem; font-family: var(--display); font-size: 0.9rem; font-weight: 600;
  background: var(--surface); border: 1px solid var(--rule); color: var(--fg);
}
.topbar-cta:hover { border-color: var(--field); background: var(--surface-2); }

/* Rich footer and theme toggle. */
.site-footer {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem;
  font-size: 0.88rem;
}
.footer-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.65rem; }
.footer-brand { display: inline-flex; align-items: center; gap: 0.45rem; font-family: var(--display); font-weight: 600; color: var(--fg); }
.footer-brand .mark { width: 1.25rem; height: 1.25rem; border-radius: 0.3rem; }
.footer-links { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 1rem; }
.footer-links a { display: inline-flex; align-items: center; min-height: 2.25rem; }
.theme-toggle {
  display: inline-flex; align-items: center; min-height: 2.25rem; padding: 0.25rem 0.65rem;
  border-radius: 999px; border: 1px solid var(--rule); background: var(--surface);
  color: var(--fg); font: inherit; font-size: 0.82rem; font-weight: 500; cursor: pointer;
}
.theme-toggle:hover { border-color: var(--field); background: var(--surface-2); }
.theme-toggle span { align-items: center; gap: 0.35rem; }

/* Read-only demo banner. */
.demo-banner {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem;
  padding: 0.85rem 1.1rem; border-radius: 0.75rem; margin: 1rem 0 0.5rem;
  background: var(--brand-tint); border: 1px solid color-mix(in srgb, var(--vermilion) 28%, var(--rule));
  font-size: 0.92rem;
}
.demo-banner p { margin: 0; }

/* Native confirmation <dialog> (Modern Web Guidance). */
dialog.confirm-dialog {
  max-width: 28rem; width: calc(100vw - 2rem); padding: 1.5rem;
  border: 1px solid var(--rule); border-radius: 0.9rem;
  background: var(--surface); color: var(--fg); box-shadow: var(--shadow-md);
}
dialog.confirm-dialog:modal { overscroll-behavior: contain; }
dialog.confirm-dialog::backdrop {
  background: rgb(18 17 20 / 55%); backdrop-filter: blur(3px);
  overflow: hidden; overscroll-behavior: contain;
}
.confirm-title { margin: 0 0 1.25rem; font-size: 1.1rem; font-weight: 600; line-height: 1.4; }
.confirm-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.65rem; }

label.field { display: block; margin-bottom: 0.9rem; }
label.field > span { display: block; font-size: 0.92rem; color: var(--muted); margin-bottom: 0.25rem; }
input[type="text"], input[type="email"], input[type="url"], input[type="tel"], input[type="date"],
input[type="number"], select, textarea {
  width: 100%; font: inherit; padding: 0.6rem 0.75rem; border: 1px solid var(--field);
  border-radius: 0.55rem; background: var(--surface); color: var(--fg);
}
textarea { min-height: 5.5rem; }
.row { display: grid; gap: 0 1rem; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); }
.check { display: flex; gap: 0.5rem; align-items: flex-start; margin-bottom: 0.9rem; }
.notice { background: var(--surface-2); border: 1px solid var(--rule); border-radius: 0.6rem;
  padding: 0.8rem 1rem; }
[role="status"]:empty { display: none; }
form [role="status"] { color: var(--alert); }
.toast { position: fixed; left: 50%; bottom: 1.5rem; transform: translateX(-50%); z-index: 10;
  background: var(--fg); color: var(--bg); padding: 0.7rem 1.15rem; border-radius: 0.65rem;
  box-shadow: 0 8px 24px -10px rgb(0 0 0 / 40%); font-weight: 600; max-width: calc(100vw - 2rem); }
.field-error { display: block; color: var(--alert); font-size: 0.88rem; margin: -0.5rem 0 0.9rem; }
[aria-invalid="true"] { border-color: var(--alert) !important; outline-color: var(--alert); }
details > summary { cursor: pointer; font-family: var(--display); font-weight: 600; }
details[open] > summary { margin-bottom: 1rem; }
.inline-forms { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-top: 0.75rem; }
.inline-forms form { display: inline; }
.inline-forms [role="status"] { display: inline; margin-left: 0.5rem; }
.sla-late { color: var(--alert); font-weight: 600; }
.share-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.65rem; margin-top: 1.25rem; }
@media (prefers-reduced-motion: reduce) {
  .btn, .btn-quiet, .feature-card, .pt-tab { transition: none; }
}
`;
