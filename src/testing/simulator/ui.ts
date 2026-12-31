/** Standalone browser module. No runtime import of the engine, server or a UI framework. */
import type { SimulationChoice } from 'footprint-blueprint/testing/simulator';

export interface PracticeControls {
  readonly catalog: readonly SimulationChoice[];
  readonly run: (id: string) => Promise<void | { observedStatus: number | null }>;
  /** Remove a previous app-owned explanation on a selection change and before every run. */
  readonly clear?: () => void;
}
const categories = new Map([
  ['store', 'Shop → Server'], ['provider', 'Server → Provider'],
  ['infrastructure', 'Server → Infrastructure'], ['business', 'Business rules'],
]);

/** A checkout may fail before a record exists. Never use the selected fault as a receipt. */
export function explainResponse(status: unknown) {
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599) {
    return { title: 'Response unknown', evidence: 'No verified reply' };
  }
  const title = status >= 500 ? 'Service error' : status >= 400 ? 'Request rejected' : 'Reply received';
  return { title, evidence: 'HTTP ' + status };
}

const css = `
:host { display:block; min-width:0; color:#203039; font:normal 15px/1.45 system-ui,sans-serif; }
* { box-sizing:border-box; min-width:0; }
section { container-type:inline-size; padding:clamp(12px,2.5vw,22px); background:#fff;
  border:1px solid #d8e0df; border-radius:16px; text-align:left; }
h2 { font-size:18px; margin:0; letter-spacing:-.3px }
p { color:#50616a; margin:4px 0 14px; font-size:14px }
.fields { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
label { display:grid; gap:5px; font-size:13px; font-weight:650; color:#354955 }
select,button { font:500 15px/1.3 system-ui,sans-serif; color:inherit; min-height:44px;
  border-radius:9px; border:1px solid #a6b6bb; padding:9px; background:white; cursor:pointer; }
select { width:100%; text-overflow:ellipsis; font-size:16px }
button { color:#fff; font-weight:650; background:var(--practice-accent,#08675f); border:none; padding:10px 19px }
:focus-visible { outline:3px solid #4671d8; outline-offset:3px }
:disabled { opacity:.65; cursor:progress }
.actions { display:flex; align-items:center; flex-wrap:wrap; margin-top:16px; gap:10px }
[role=status] { color:#435761; font-size:14px }
.reply { margin-top:16px; border-top:1px solid #dee4e5; padding-top:14px; }
.reply button { margin-left:12px; background:#edf4f6; color:#1c414c }
ol { list-style:none; padding:0; display:flex; align-items:center; gap:9px; flex-wrap:wrap }
li { background:#f0f5f6; padding:10px 14px; border-radius:10px; font-weight:600 }
li:first-child { background:#fff0dc; color:#7c4013 }
li+li::before { content:"← "; color:#335966 }
.reply p { margin-bottom:0 }
@container (max-width:540px) {
  .fields { grid-template-columns:1fr; gap:9px }
  .actions button { width:100% }
  ol { display:grid; gap:6px }
  li+li::before { content:"↑ "; }
}
`;
function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}
function showReply(slot: HTMLElement, status: unknown) {
  const { title, evidence } = explainResponse(status);
  const why = element('button', 'Why?');
  why.type = 'button';
  why.setAttribute('aria-expanded', 'false');
  const detail = element('div');
  detail.hidden = true;
  const list = element('ol');
  list.setAttribute('aria-label', 'Trace back to checkout');
  list.append(element('li', title), element('li', evidence), element('li', 'Checkout request'));
  detail.append(list, element('p', 'Payment status unknown. The browser reply alone cannot confirm a charge or explain the underlying cause.'));
  why.onclick = () => {
    detail.hidden = !detail.hidden;
    why.setAttribute('aria-expanded', String(!detail.hidden));
  };
  slot.className = 'reply';
  slot.append(element('strong', 'Checkout result'), why, detail);
}

/** The caller owns the host transport, authentication, and saved-order Why view. */
export function mountCommerceSimulator(container: HTMLElement, options: PracticeControls): () => void {
  const catalog = options.catalog.map(row => ({ ...row }));
  if (!catalog.length || catalog.length > 256 || new Set(catalog.map(row => row.id)).size !== catalog.length ||
    catalog.some(row => !categories.has(row.category) ||
      [row.service, row.api, row.id, row.label].some(value => typeof value !== 'string' || !value.trim()))) {
    throw new TypeError('Invalid practice menu');
  }
  const host = element('div');
  const root = host.attachShadow({ mode: 'open' });
  const panel = element('section');
  panel.setAttribute('aria-label', 'Error simulator');
  const fields = element('div');
  fields.className = 'fields';
  const controls = ['Connection', 'Service', 'API', 'Error type'].map(name => {
    const label = element('label', name);
    const select = element('select');
    select.setAttribute('aria-label', name);
    label.append(select);
    fields.append(label);
    return select;
  });
  const actions = element('div');
  actions.className = 'actions';
  const launch = element('button', 'Run simulation');
  launch.type = 'button';
  const status = element('span');
  status.setAttribute('role', 'status');
  const reply = element('div');
  actions.append(launch, status);
  panel.append(element('h2', 'Error simulator'), element('p', 'Offline practice with sample orders. Choose a connection to see its supported tests.'), fields, actions, reply);
  root.append(element('style', css), panel);
  const keys = ['category', 'service', 'api', 'id'] as const;
  function update(from: number) {
    let rows = catalog;
    for (const [i, key] of keys.entries()) {
      const select = controls[i];
      if (i >= from) {
        const pairs = new Map(rows.map(row => [row[key], i === 0 ? categories.get(row.category)! : i === 3 ? row.label : row[key]]));
        select.replaceChildren(...Array.from(pairs, ([value, text]) => new Option(text, value)));
      }
      rows = rows.filter(row => row[key] === select.value);
    }
    return rows[0]?.id;
  }
  function reset() {
    reply.replaceChildren();
    reply.className = '';
    status.textContent = '';
  }
  controls.forEach((select, i) => {
    select.onchange = () => {
      if (launch.disabled) return;
      reset();
      update(i + 1);
      options.clear?.();
    };
  });
  update(0);
  let mounted = true;
  launch.onclick = async () => {
    if (launch.disabled || !mounted) return;
    reset();
    const id = update(controls.length);
    if (!id) { status.textContent = 'Choose an available test.'; return; }
    for (const control of [...controls, launch]) control.disabled = true;
    status.textContent = 'Running the sample…';
    try {
      options.clear?.();
      if (!mounted) return;
      const result = await options.run(id);
      if (!mounted) return;
      status.textContent = '';
      if (result !== undefined) showReply(reply, result?.observedStatus);
    } catch {
      if (mounted) status.textContent = 'Practice interrupted. No result was verified.';
    } finally {
      if (mounted) for (const control of [...controls, launch]) control.disabled = false;
    }
  };
  container.append(host);
  return () => { mounted = false; host.remove(); };
}
