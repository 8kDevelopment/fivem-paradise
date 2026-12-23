const $ = (s) => document.querySelector(s);
let config = {}, data = null, chooseCurrency = '$';

const post = (name, body = {}) => fetch(`https://${GetParentResourceName()}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const el = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text }, more);
const money = (n, sign = config.currency) => sign + Number(n || 0).toLocaleString('en-US');

function hud() {
  const box = $('#hud');
  box.hidden = !data || !config.hud;
  if (box.hidden) return;
  box.className = config.hudPlace || '';
  const need = (label, v) => { const d = el('div', label, { className: 'need' }), i = el('i', ''); i.style.setProperty('--v', v + '%'); d.append(i); return d; };
  box.replaceChildren(el('b', money(data.accounts.cash)), el('div', `Bank ${money(data.accounts.bank)}`), el('div', `${data.job.label}, ${data.job.gradeLabel}`), ...(config.needs ? [need('Food', data.meta.hunger ?? 100), need('Water', data.meta.thirst ?? 100)] : []));
}

function bag() {
  if (!data || $('#bag').hidden) return;
  $('#weight').textContent = `${data.weight.toFixed(1)} / ${config.max} kg`;
  const names = Object.keys(data.items).sort();
  $('#empty').hidden = names.length > 0;
  $('#items').replaceChildren(...names.map((name) => {
    const li = el('li', ''), row = el('div', ''), count = el('input', '', { type: 'number', min: 1, max: data.items[name], value: 1, ariaLabel: 'Count' });
    const act = (label, what) => el('button', label, { onclick: () => post('item', { what, name, count: Math.max(1, Math.min(data.items[name] || 1, Math.floor(+count.value) || 1)) }) });
    row.append(act('Use', 'use'), count, act('Give', 'give'), act('Throw away', 'throw'));
    li.append(el('span', config.items[name]?.label || name), el('b', data.items[name]), row);
    return li;
  }));
}

function choose(m) {
  chooseCurrency = m.currency;
  $('#choose').hidden = false;
  $('#choose h1').textContent = m.name;
  $('#list').replaceChildren(...m.list.map((c) => {
    const li = el('li', ''), play = el('button', c.name, { onclick: () => post('pick', { slot: c.slot }) }), del = el('button', 'Delete');
    play.append(el('small', `${c.job}, ${money(c.cash, chooseCurrency)} cash`));
    del.onclick = () => { if (del.dataset.sure) return post('delete', { slot: c.slot }); del.dataset.sure = 1; del.textContent = 'Delete for good?'; };
    li.append(play, del);
    return li;
  }));
  $('#new').hidden = m.list.length >= m.slots || m.list.length === 0;
  $('#form').hidden = m.list.length > 0;
}

let page = null;
const act = (action, value, extra) => post('act', { page: page.name, action, value, extra });
function rows() {
  const word = $('#find').value.trim().toLowerCase();
  const list = page.rows.filter((r) => !word || `${r.title} ${r.text || ''}`.toLowerCase().includes(word));
  $('#rows').replaceChildren(...(list.length ? list.map((r) => {
    const li = el('li', ''), info = el('div', r.title), count = r.count && el('input', '', { type: 'number', min: 1, max: 100, value: 1, ariaLabel: 'Count' });
    if (r.text) info.append(el('small', r.text));
    li.append(info);
    if (r.right) li.append(el('strong', r.right));
    if (count) li.append(count);
    for (const [k, b] of [['go', r.button], ['', r.second]]) if (b) {
      const button = el('button', b[1], { className: k });
      button.onclick = () => { if (b[3] && !button.dataset.sure) { button.dataset.sure = 1; button.textContent = 'Are you sure?'; return; } act(b[0], b[2], count ? { count: +count.value } : undefined); };
      li.append(button);
    }
    return li;
  }) : [el('li', page.empty || 'Nothing found.')]));
}
function showPage(m) {
  const same = page && m.page && page.name === m.page.name;
  page = m.page || null;
  $('#page').hidden = !page;
  if (!page) return;
  for (const k of ['rows', 'stats', 'forms']) if (!Array.isArray(page[k])) page[k] = [];
  $('#page h1').textContent = page.title;
  $('#page h2').textContent = page.heading || '';
  $('#note').textContent = page.note || '';
  $('#find').hidden = !page.search;
  if (!same) $('#find').value = '';
  $('#stats').replaceChildren(...page.stats.map(([label, value]) => { const d = el('div', label); d.append(el('b', value)); return d; }));
  if (!same || page.name === 'bill') $('#forms').replaceChildren(...page.forms.map((f) => {
    const form = el('form', '');
    form.append(...(Array.isArray(f.fields) ? f.fields : []).map(([name, label, type]) => { const l = el('label', label); l.append(el('input', '', { name, type: type || 'text', required: true, min: 0 })); return l; }), el('button', f.label, { className: 'go' }));
    form.onsubmit = (e) => { e.preventDefault(); const { value, ...extra } = Object.fromEntries(new FormData(form)); act(f.action, value, extra); form.reset(); };
    return form;
  }));
  rows();
}

const on = {
  page: showPage,
  notify(m) { const p = el('p', m.text, { className: m.kind || '' }); $('#notes').append(p); setTimeout(() => p.remove(), 5000); },
  data(m) { data = m.data; if (Array.isArray(data.items)) data.items = {}; hud(); bag(); },
  enter(m) { config = m.config; $('#choose').hidden = true; },
  choose,
  left() { data = null; showPage({}); hud(); $('#bag').hidden = true; },
  inventory(m) { $('#bag').hidden = !m.open; bag(); },
};
addEventListener('message', (e) => on[e.data.action]?.(e.data));
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (!$('#page').hidden) $('#closePage').click(); else if (!$('#bag').hidden) post('close'); });
$('#closePage').onclick = () => { showPage({}); post('closePage'); };
$('#find').oninput = () => rows();
$('#close').onclick = () => post('close');
$('#new').onclick = () => { $('#form').hidden = false; $('#new').hidden = true; };
$('#form').onsubmit = (e) => { e.preventDefault(); post('create', Object.fromEntries(new FormData(e.target))); };
