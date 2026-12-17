/**
 * The console's workspace, after the 2earl dashboard layout (theme doc: rail, top bar, page head,
 * stats, cards with a head, rows for to-dos) and one signature element of HR's own: the promise
 * pair, showing both sides of a mutual promise (the organization's and the person's) side by side.
 */
export const WORKSPACE_CSS = `
:root {
  --radius-md: 0.625rem; --radius-lg: 0.85rem; --target: 2.75rem;
  --shadow-card: 0 1px 2px rgb(26 25 29 / 6%), 0 8px 24px -12px rgb(26 25 29 / 18%);
  --mono: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  accent-color: var(--vermilion);
}
:root:has(> head > meta[name="color-scheme"][content="dark"]) {
  --shadow-card: 0 1px 2px rgb(0 0 0 / 40%), 0 12px 28px -14px rgb(0 0 0 / 70%);
}
@media (prefers-color-scheme: dark) {
  :root:not(:has(> head > meta[name="color-scheme"][content="light"])) {
    --shadow-card: 0 1px 2px rgb(0 0 0 / 40%), 0 12px 28px -14px rgb(0 0 0 / 70%);
  }
}
body.workspace { min-height: 100vh; }
.shell { display: grid; grid-template-columns: 15.5rem minmax(0, 1fr); min-height: calc(100vh - var(--band));
  background: linear-gradient(to right, var(--surface) calc(15.5rem - 1px), var(--rule) calc(15.5rem - 1px), var(--rule) 15.5rem, transparent 15.5rem); }
.rail { border-right: 1px solid var(--rule); background: var(--surface); padding: 1.25rem 0.75rem;
  position: sticky; top: 0; height: calc(100vh - var(--band)); overflow-y: auto; display: flex; flex-direction: column; gap: 1rem; }
.rail .brand { display: flex; align-items: center; gap: 0.55rem; padding: 0 0.5rem; text-decoration: none; color: var(--fg);
  font-family: var(--display); font-weight: 600; font-size: 1.05rem; }
.mark { width: 1.9rem; height: 1.9rem; border-radius: 0.45rem; display: grid; grid-template-columns: 1fr 1fr; overflow: hidden; flex: none; }
.mark i:nth-child(1) { background: var(--red); } .mark i:nth-child(2) { background: var(--vermilion); }
.mark i:nth-child(3) { background: var(--orange); } .mark i:nth-child(4) { background: var(--amber); }
.org-chip { margin: 0 0.5rem; padding: 0.6rem 0.75rem; border: 1px solid var(--rule); border-radius: var(--radius-md);
  background: var(--bg); font-size: 0.9rem; }
.org-chip strong { display: block; }
.org-chip a { font-size: 0.82rem; }
.nav-group { display: grid; gap: 0.15rem; }
.nav-group > span { font-size: 0.72rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); padding: 0.25rem 0.6rem; }
.nav-link { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; min-height: 2.5rem;
  padding: 0 0.6rem; border-radius: var(--radius-md); color: var(--fg); text-decoration: none; font-weight: 500; font-size: 0.95rem; }
.nav-link:hover { background: var(--surface-2); }
.nav-link[aria-current="page"] { background: var(--brand-tint); color: var(--link); }
.nav-count { font-size: 0.78rem; min-width: 1.4rem; text-align: center; border-radius: 999px; padding: 0 0.4rem;
  background: var(--wait-tint); color: var(--wait); font-weight: 600; }
.rail-foot { margin-top: auto; padding: 0.75rem 0.5rem 0; border-top: 1px solid var(--rule); font-size: 0.9rem; display: grid; gap: 0.4rem; }
.mobile-menu { display: none; }
.main { min-width: 0; }
.appbar { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 1rem;
  min-height: 3.5rem; padding: 0 2rem; background: color-mix(in srgb, var(--bg) 92%, transparent);
  backdrop-filter: blur(8px); border-bottom: 1px solid var(--rule); font-size: 0.9rem; }
.appbar-tools { display: inline-flex; align-items: center; gap: 0.75rem; }
.crumbs { color: var(--muted); }
.crumbs strong { color: var(--fg); font-weight: 600; }
.content { padding: 1.75rem 2rem 4rem; max-width: 78rem; }
.page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 1rem; margin-bottom: 1.5rem; }
.page-head h1 { margin: 0; font-size: 1.75rem; font-weight: 500; }
.page-head p { margin: 0.35rem 0 0; color: var(--muted); max-width: 46rem; }
.page-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.stats { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); margin-bottom: 1.5rem; }
.stat { position: relative; overflow: hidden; display: block; background: var(--surface); border: 1px solid var(--rule); border-radius: var(--radius-lg);
  padding: 0.95rem 1.05rem 0.95rem 1.2rem; color: var(--fg); text-decoration: none; box-shadow: var(--shadow-sm);
  transition: border-color 140ms ease, transform 140ms ease; }
.stat::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 0.28rem; background: var(--rule); }
.stat:hover { border-color: var(--field); }
.stat .label { font-size: 0.85rem; color: var(--muted); }
.stat .value { font-family: var(--display); font-size: 1.75rem; font-weight: 500; line-height: 1.2; font-variant-numeric: tabular-nums; }
.stat .note { font-size: 0.8rem; color: var(--muted); }
.stat.late::before { background: var(--alert); } .stat.wait::before { background: var(--wait); }
.stat.good::before { background: var(--good); } .stat.zero .value { color: var(--muted); }
.panel { background: var(--surface); border: 1px solid var(--rule); border-radius: var(--radius-lg); margin-bottom: 1rem; overflow: hidden; }
.panel.current { box-shadow: var(--shadow-card); }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.85rem 1.1rem;
  border-bottom: 1px solid var(--rule); }
.panel-head h2, .panel-head h3 { margin: 0; font-size: 1.05rem; font-weight: 500; }
.panel-head .count { font-size: 0.85rem; color: var(--muted); font-weight: 400; margin-left: 0.4rem; }
.panel-body { padding: 1rem 1.1rem; }
.panel-body > :first-child { margin-top: 0; } .panel-body > :last-child { margin-bottom: 0; }
.panel-foot { padding: 0.65rem 1.1rem; border-top: 1px solid var(--rule); font-size: 0.85rem; color: var(--muted); }
.split { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr) 22rem; align-items: start; }
.split > aside { position: sticky; top: 4.5rem; }
.rows { list-style: none; margin: 0; padding: 0; }
.rows li { display: flex; align-items: center; gap: 0.85rem; padding: 0.75rem 1.1rem; border-bottom: 1px solid var(--rule); min-height: var(--target); }
.rows li:last-child { border-bottom: none; }
.rows .ico { flex: none; width: 2rem; height: 2rem; border-radius: 999px; display: grid; place-items: center; font-size: 0.85rem;
  background: var(--surface-2); color: var(--muted); font-weight: 700; }
.rows .ico.late { background: var(--alert-tint); color: var(--alert); } .rows .ico.wait { background: var(--wait-tint); color: var(--wait); }
.rows .ico.info { background: var(--info-tint); color: var(--info); } .rows .ico.good { background: var(--good-tint); color: var(--good); }
.rows .what { flex: 1; min-width: 0; }
.rows .what a { font-weight: 600; text-decoration: none; }
.rows .what small { display: block; color: var(--muted); font-size: 0.85rem; }
.rows .end { flex: none; font-size: 0.85rem; color: var(--muted); }
.rows li.dim { opacity: 0.55; }
.status { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.8rem; font-weight: 600; padding: 0.15rem 0.6rem;
  border-radius: 999px; background: var(--surface-2); color: var(--muted); white-space: nowrap; }
.status.good { background: var(--good-tint); color: var(--good); } .status.wait { background: var(--wait-tint); color: var(--wait); }
.status.late { background: var(--alert-tint); color: var(--alert); } .status.info { background: var(--info-tint); color: var(--info); }
/* Signature: the promise pair. Two halves, the organization's side and the person's side. */
.promise-pair { display: inline-flex; border: 1px solid var(--rule); border-radius: 999px; overflow: hidden; font-size: 0.78rem; font-weight: 600; }
.promise-pair span { padding: 0.15rem 0.6rem; display: inline-flex; gap: 0.3rem; align-items: center; color: var(--muted); }
.promise-pair span + span { border-left: 1px solid var(--rule); }
.promise-pair .kept { background: var(--good-tint); color: var(--good); }
.promise-pair .owed { background: var(--wait-tint); color: var(--wait); }
.promise-pair .missed { background: var(--alert-tint); color: var(--alert); }
.board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(13rem, 1fr); gap: 0.75rem; overflow-x: auto; padding-bottom: 0.5rem; }
.column { background: var(--surface-2); border-radius: var(--radius-lg); padding: 0.6rem; min-height: 8rem; }
.column h3 { margin: 0.2rem 0.3rem 0.6rem; font-size: 0.9rem; font-weight: 600; display: flex; justify-content: space-between; }
.cand { display: block; background: var(--surface); border: 1px solid var(--rule); border-radius: var(--radius-md); padding: 0.7rem 0.8rem;
  margin-bottom: 0.5rem; text-decoration: none; color: var(--fg); }
.cand:hover { border-color: var(--field); }
.cand.late { border-left: 4px solid var(--alert); }
.cand strong { display: block; font-size: 0.95rem; }
.cand small { display: block; color: var(--muted); font-size: 0.8rem; margin-top: 0.15rem; }
.funnel { display: flex; gap: 2px; height: 0.45rem; border-radius: 999px; overflow: hidden; background: var(--surface-2); margin-top: 0.5rem; }
.funnel i { display: block; background: var(--orange); }
.funnel i:nth-child(2) { background: var(--vermilion); } .funnel i:nth-child(3) { background: var(--red); }
.funnel i:nth-child(4) { background: var(--good); }
.cal-wrap { overflow-x: auto; }
table.cal { border-collapse: collapse; font-size: 0.8rem; min-width: 100%; }
table.cal th, table.cal td { border: 1px solid var(--rule); padding: 0; text-align: center; height: 2.1rem; min-width: 1.9rem; }
table.cal th.who { text-align: left; padding: 0 0.6rem; min-width: 10rem; position: sticky; left: 0; background: var(--surface); font-weight: 500; white-space: nowrap; }
table.cal thead th { font-weight: 600; color: var(--muted); }
table.cal td.weekend, table.cal th.weekend { background: var(--surface-2); }
table.cal td.holiday { background: var(--info-tint); }
table.cal td.away { background: var(--orange); }
table.cal td.pending { background: repeating-linear-gradient(45deg, var(--wait-tint), var(--wait-tint) 4px, transparent 4px, transparent 8px); }
table.cal td.today, table.cal th.today { outline: 2px solid var(--link); outline-offset: -2px; }
.legend { display: flex; flex-wrap: wrap; gap: 1rem; font-size: 0.8rem; color: var(--muted); margin-top: 0.6rem; }
.legend i { display: inline-block; width: 0.9rem; height: 0.9rem; border-radius: 0.2rem; vertical-align: -0.15rem; margin-right: 0.3rem; border: 1px solid var(--rule); }
.facts { display: grid; grid-template-columns: max-content 1fr; gap: 0.4rem 1rem; margin: 0; font-size: 0.92rem; }
.facts dt { color: var(--muted); } .facts dd { margin: 0; }
.thread { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.75rem; }
.thread li { border-left: 3px solid var(--rule); padding: 0.1rem 0 0.1rem 0.85rem; }
.thread li .muted { font-size: 0.8rem; }
.search { width: 100%; max-width: 22rem; }
table.data { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
table.data th, table.data td { padding: 0.6rem 1.1rem; border-bottom: 1px solid var(--rule); text-align: left; }
table.data th { font-size: 0.8rem; color: var(--muted); font-weight: 600; }
table.data td.num, table.data th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
table.data tr:last-child td { border-bottom: none; }
.mono { font-family: var(--mono); font-size: 0.82rem; }
.btn, .btn-quiet { min-height: 2.5rem; }
.btn-danger { display: inline-block; font-weight: 600; color: var(--alert); background: var(--surface); border: 1px solid var(--alert);
  border-radius: 0.5rem; padding: 0.55rem 1rem; cursor: pointer; font-size: 0.95rem; }
@media (max-width: 64rem) {
  .shell { grid-template-columns: 1fr; background: none; }
  .rail { display: none; }
  .mobile-menu { display: block; border-bottom: 1px solid var(--rule); background: var(--surface); padding: 0.5rem 1rem; }
  .mobile-menu summary { min-height: var(--target); display: flex; align-items: center; justify-content: space-between; font-weight: 600; list-style: none; }
  .mobile-menu .nav-group { margin: 0.5rem 0 0.75rem; }
  .appbar { padding: 0 1rem; }
  .content { padding: 1.25rem 1rem 3rem; }
  .split { grid-template-columns: 1fr; }
  .split > aside { position: static; }
  .stats { grid-template-columns: 1fr 1fr; }
}
@media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; } }

.gate-bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 0.9rem 1.5rem;
  border-bottom: 1px solid var(--rule); background: var(--surface); font-size: 0.95rem; }
.gate-bar .brand { display: flex; align-items: center; gap: 0.55rem; text-decoration: none; color: var(--fg);
  font-family: var(--display); font-weight: 600; }
.gate { max-width: 44rem; margin: 0 auto; padding: 2rem 1rem 4rem; }
.checks { list-style: none; padding: 0; margin: 0 0 1.25rem; display: grid; gap: 0.5rem; }
.checks li { padding-left: 1.6rem; position: relative; }
.checks li::before { content: '✓'; position: absolute; left: 0; color: var(--good); font-weight: 700; }
.steps-list { list-style: none; margin: 0; padding: 0; counter-reset: s; }
.steps-list li { counter-increment: s; display: flex; gap: 0.85rem; align-items: center; padding: 0.75rem 1.1rem; border-bottom: 1px solid var(--rule); }
.steps-list li:last-child { border-bottom: none; }
.steps-list li::before { content: counter(s); flex: none; width: 1.75rem; height: 1.75rem; border-radius: 999px; display: grid; place-items: center;
  background: var(--surface-2); color: var(--muted); font-weight: 700; font-size: 0.85rem; }
.steps-list li.done::before { content: '✓'; background: var(--good-tint); color: var(--good); }
.steps-list li.done .what a, .steps-list li.done .what strong { color: var(--muted); text-decoration: line-through; }
.steps-list .what { flex: 1; } .steps-list .what small { display: block; color: var(--muted); }
.skip { position: absolute; left: -999px; top: 0.5rem; background: var(--surface); padding: 0.5rem 0.9rem; border-radius: 0.5rem; z-index: 20; }
.skip:focus { left: 0.5rem; }
.preview { background: var(--surface-2); border-radius: var(--radius-md); padding: 0.85rem 1rem; margin: 0.6rem 0; white-space: pre-line; font-size: 0.92rem; }
.ai-help.ai-bare { border: none; padding: 0; margin: 0; background: none; }
.ai-help { border: 1px dashed var(--rule); border-radius: var(--radius-md); padding: 0.6rem 0.9rem; margin: 0.75rem 0; background: var(--surface); }
.ai-help > summary { cursor: pointer; font-weight: 500; }
.ai-help[open] > summary { margin-bottom: 0.5rem; }
.ai-mark { color: var(--accent, currentColor); }
.ai-row { display: grid; gap: 0 0.75rem; grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr)); align-items: start; }
.steps-done > summary { cursor: pointer; padding: 0.7rem 1.1rem; color: var(--muted); font-size: 0.92rem; }
.steps-done[open] > summary { border-bottom: 1px solid var(--rule); }
`;
