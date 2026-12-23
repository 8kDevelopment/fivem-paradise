{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const size = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB', plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

/* ---- worker pool: checksums, decompression and texture work run on every CPU core ---- */
const pool = (() => {
  const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)); let ws = null, seq = 0; const wait = new Map();
  const start = () => { ws = []; try { const url = URL.createObjectURL(new Blob([$('#engine').textContent, '\nonmessage=async e=>{const{id,n,a}=e.data;try{postMessage({id,r:await Core[n](a)})}catch(x){postMessage({id,x:x.message})}}'], { type: 'text/javascript' }));
      for (let i = 0; i < n; i++) { const w = new Worker(url); w.busy = 0; w.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); w.busy--; e.data.x ? p.no(new Error(e.data.x)) : p.ok(e.data.r); }; w.onerror = () => { ws = []; for (const [, p] of wait) p.ok(Core[p.n](p.a)); wait.clear(); }; ws.push(w); } } catch { ws = []; } };
  const job = (n, a) => { if (!ws) start(); if (!ws.length) return Core[n](a); const w = ws.reduce((x, y) => y.busy < x.busy ? y : x); w.busy++; return new Promise((ok, no) => { const id = ++seq; wait.set(id, { ok, no, n, a }); w.postMessage({ id, n, a }); }); };
  return async (list, fn) => { let i = 0; await Promise.all([...Array(Math.min(list.length, n * 2))].map(async () => { while (i < list.length) await fn(list[i++], job); })); };
})();

/* ---- saving ---- */
let dl = null, dlReady = false; const embedded = !!window.claude?.use, D = window.desktop, canDir = !embedded && (D || 'showDirectoryPicker' in window);
if (embedded) window.claude.use('downloads').then(d => { dl = d; dlReady = true; paintSave(); }, () => { dlReady = true; paintSave(); });
const say = (el, t) => { el.textContent = t; };
const native = async (id, path, blob) => { for (let o = 0; o === 0 || o < blob.size; o += 8388608) await D.save.write(id, path, await blob.slice(o, o + 8388608).arrayBuffer(), o === 0); };
async function saveZip(files, name, st) {
  say(st, 'Packing…');
  try { const z = Core.writeZip(await Convert.seal(files));
    if (D) { const t = await D.save.file(name + '.zip'); if (!t) return say(st, ''); try { await native(t.id, '', z); } finally { D.save.end(t.id); } return say(st, `Saved ${t.name}`); }
    if (embedded) { if (!dl) return say(st, 'Saving is not available in this view. Open the page on claude.ai or use the offline file.'); await dl.save({ filename: name + '.zip', data: z }); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(z); a.download = name + '.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    say(st, `Saved ${name}.zip (${size(z.size)})`);
  } catch (e) { say(st, e?.code === 'declined' ? 'Save cancelled.' : e?.code === 'rate_limited' ? 'Please wait a moment, then save again.' : 'Could not save: ' + (e?.message || e)); }
}
async function saveDir(files, st) {
  if (D) { let t; try { t = await D.save.dir(); if (!t) return; let i = 0, done = 0; await Promise.all([...Array(6)].map(async () => { while (i < files.length) { const f = files[i++]; await native(t.id, f.path, f.blob); say(st, `Writing ${++done} of ${files.length}`); } })); say(st, `Saved ${plural(files.length, 'file')} in ${t.name}`); } catch (e) { say(st, 'Could not save: ' + e.message); } finally { if (t) D.save.end(t.id); } return; }
  try { const root = await showDirectoryPicker({ mode: 'readwrite', id: 'fivem' }), dirs = new Map([['', Promise.resolve(root)]]); let i = 0, done = 0;
    const dir = p => { if (!dirs.has(p)) { const k = p.lastIndexOf('/'); dirs.set(p, dir(k < 0 ? '' : p.slice(0, k)).then(d => d.getDirectoryHandle(p.slice(k + 1), { create: true }))); } return dirs.get(p); };
    await Promise.all([...Array(8)].map(async () => { while (i < files.length) { const f = files[i++], h = await (await dir(Core.dirOf(f.path))).getFileHandle(Core.base(f.path), { create: true }), w = await h.createWritable(); await w.write(f.blob); await w.close(); say(st, `Writing ${++done} of ${files.length}`); } }));
    say(st, `Wrote ${plural(files.length, 'file')} to ${root.name}`);
  } catch (e) { say(st, e.name === 'AbortError' ? '' : 'Could not write: ' + e.message); }
}
const saveRow = () => `<div class="save">${D ? '<button class="go" data-save="dir">Save into a folder</button><button data-save="zip">Save as ZIP</button><button data-save="server" hidden>Send to my server</button><button data-save="fivem" hidden>Install in my FiveM</button>' : `<button class="go" data-save="zip">Download ZIP</button>${canDir ? '<button data-save="dir">Save into a folder</button>' : ''}`}<span role="status"></span></div>`;
function paintSave() { if (D) for (const r of $$('.save')) { const o = out[r.closest('section')?.id.slice(2)]?.files, s = $('[data-save=server]', r), f = $('[data-save=fivem]', r); if (!s) continue; s.hidden = !(linkState.server && o?.some(f => /^[^/]+\/(fxmanifest|__resource)\.lua$/.test(f.path)) && o.every(f => f.path.includes('/'))); f.hidden = !(linkState.fivem && o?.some(f => /\.rpf$/i.test(f.path)) && !o.some(f => /fxmanifest\.lua$/.test(f.path))); } $$('[data-save=zip]').forEach(b => { b.disabled = embedded && dlReady && !dl; if (b.disabled) say($('[role=status]', b.parentNode), 'Saving is not available in this view. Open the page on claude.ai or use the offline file.'); }); }
/* straight into the connected server, or into this PC's FiveM */
async function saveLink(files, st, to) {
  let t; try { const tops = [...new Set(files.map(f => f.path.split('/')[0]))], list = to === 'fivem' ? files.filter(f => /\.rpf$/i.test(f.path)).map(f => ({ path: Core.base(f.path), blob: f.blob })) : files; t = await D.link.save(to, tops); let i = 0; for (const f of list) { await native(t.id, f.path, f.blob); say(st, `Writing ${++i} of ${list.length}`); }
    if (to === 'fivem') return say(st, `Installed in FiveM. Restart FiveM to load it. Servers can block player mods.`); let bak = null; for (const n of tops) bak = await D.link.setRes(n, true) || bak; const moved = t.moved.length ? ` The older version was moved to paradise-backups.` : ''; say(st, 'Saved. Starting it on your server…');
    try { for (const n of tops) await D.link.rconRes('ensure', n); say(st, `${tops.join(', ')} is on your server and was started.${moved}`); } catch (e) { say(st, `Saved in your server and added to server.cfg. It starts with the next server restart.${moved}`); } }
  catch (e) { say(st, 'Could not send: ' + why(e)); } finally { if (t) D.save.end(t.id); } }
const why = e => String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); let linkState = {};
const out = {};                                                  // tab -> {files, name}
document.addEventListener('click', e => { const b = e.target.closest('[data-save]'); if (!b) return; const o = out[b.closest('section').id.slice(2)], st = $('[role=status]', b.parentNode); b.dataset.save === 'dir' ? saveDir(o.files, st) : b.dataset.save === 'zip' ? saveZip(o.files, o.name, st) : saveLink(o.files, st, b.dataset.save); });
document.addEventListener('click', async e => { const b = e.target.closest('[data-copy]'); if (!b) return; const t = b.dataset.copy === '#code' ? $('#code').textContent : b.dataset.copy; try { await navigator.clipboard.writeText(t); const o = b.textContent; b.textContent = 'Copied'; setTimeout(() => b.textContent = o, 1200); } catch { b.textContent = 'Copy blocked'; } });

/* ---- results ---- */
const LV = { danger: 'Danger', error: 'Problem', warn: 'Check', perf: 'Slow', fix: 'Fixed', info: 'Note' };
const shown = 200, noteList = (n, id) => n.length ? `<ul class="notes" id="${id}">${n.slice(0, shown).map(x => `<li class="${x.level}"><b>${LV[x.level]}</b><div>${x.file ? `<b>${E(x.file)}${x.line ? ', line ' + x.line : ''}</b> ` : ''}${E(x.text)}</div></li>`).join('')}</ul>${n.length > shown ? `<p>${n.length - shown} more are in the report file.</p>` : ''}` : '';
const fileList = f => `<details${f.length < 40 ? ' open' : ''}><summary>${plural(f.length, 'file')} ${D ? 'ready to save' : 'in the download'}</summary><div class="files" id="files">${f.slice(0, 500).map(x => `<div><span>${E(x.path)}</span><i>${size(x.blob.size)}</i></div>`).join('')}${f.length > 500 ? `<div><span>and ${f.length - 500} more</span></div>` : ''}</div></details>`;
addEventListener('claude:export', e => { for (const k in out) if (!$('#p-' + k).hidden && $('#files')) e.detail.setRows('#files', out[k].files.map(f => ({ File: f.path, Size: size(f.blob.size) }))); });
const busy = (el, t) => { el.innerHTML = `<h2>${E(t)}</h2><div class="bar"><i></i></div><p></p>`; const i = $('i', el), p = $('p', el); let last = 0; return (a, b) => { const now = performance.now(); if (now - last < 60 && a !== b) return; last = now; if (typeof b === 'number') { i.style.width = a / b * 100 + '%'; p.textContent = `${a.toLocaleString()} of ${b.toLocaleString()} files`; } else p.textContent = `${plural(a, 'file')} found. Reading ${Core.base(b)}`; }; };
const texFig = s => s.texFiles ? `<div><b>${size(s.texBefore - s.texAfter)}</b><span>graphics memory saved in ${plural(s.texFiles, 'texture file')}</span></div>` : '';
const reportFile = (n, extra = []) => new Blob([[...n.map(x => `[${LV[x.level]}] ${x.file || ''}${x.line ? ':' + x.line : ''} ${x.text}`), ...extra].join('\r\n') + '\r\n']);

const S = { convert: null, clothing: null, optimize: null }, chain = {}, gen = {};
function rebuild(k) { gen[k] = (gen[k] || 0) + 1; const g = gen[k]; chain[k] = (chain[k] || Promise.resolve()).then(() => g === gen[k] ? build[k](() => g === gen[k]) : 0).catch(e => { console.error(e); $('#r-' + k).innerHTML = `<h2>That did not work</h2><p>${E(e.message)}</p>`; }); return chain[k]; }
const val = id => $('#' + id).value, on = id => $('#' + id).checked;
const time = t => { const s = (performance.now() - t) / 1000; return s < 10 ? s.toFixed(1) + ' s' : Math.round(s) + ' s'; };

const build = {
  async convert(ok) {
    const r = $('#r-convert'), s = S.convert; if (!s) return; const t0 = performance.now(), client = on('c-out-client'), notes = [...s.notes];
    const o = { name: val('c-name'), author: val('c-author'), maxTex: +val('c-tex'), split: on('c-split') }, tick = busy(r, client ? 'Building mod pack' : 'Building resource');
    const res = await (client ? Convert.toClient(s.files, s.archives, notes, o, pool, tick) : Convert.toServer(s.files, notes, o, pool, tick)); if (!ok()) return;
    const left = s.files.filter(f => f.kind === 'drop'), why = new Map(); for (const f of left) why.set(f.why, [...(why.get(f.why) || []), f]);
    const leftHtml = left.length ? `<details><summary>${plural(left.length, 'file')} left out</summary><ul class="notes">${[...why].map(([w, f]) => `<li><b>${f.length}</b><div>${E(w[0].toUpperCase() + w.slice(1))}: ${E(f.slice(0, 6).map(x => Core.base(x.path)).join(', '))}${f.length > 6 ? ' and more' : ''}</div></li>`).join('')}</ul></details>` : '';
    rank(notes);
    if (!res.files.length) { r.innerHTML = `<h2>Nothing here can be converted</h2><p style="margin:8px 0 18px">${client && s.files.some(f => f.kind !== 'drop') ? 'These files only work as a server resource. Switch the output on the left.' : 'No models, maps, textures or game data were found.'}</p>${noteList(notes, 'n-convert')}${leftHtml}`; return; }
    if (notes.length || left.length) res.files.push({ path: client ? 'conversion_report.txt' : res.resources[0].name + '/docs/conversion_report.txt', blob: reportFile(notes, left.map(f => `[Left out] ${f.path}: ${f.why}`)) });
    out.convert = { files: client ? res.files : res.files, name: client ? Core.slug(o.name) + '_client' : Core.slug(o.name) };
    const n = res.resources, bad = notes.filter(x => x.level === 'error').length, start = n.map(x => 'ensure ' + x.name);
    r.innerHTML = `<h2 style="margin-bottom:16px">${client ? 'Mod pack ready' : n.length > 1 ? n.length + ' resources ready' : E(n[0].name) + ' is ready'}${bad ? ', with ' + plural(bad, 'problem') : ''}</h2>
<div class="figs"><div><b>${n.reduce((a, x) => a + x.stream, 0).toLocaleString()}</b><span>models, maps and textures</span></div><div><b>${n.reduce((a, x) => a + x.data, 0)}</b><span>${client ? 'game data files and DLC packs' : 'data entries in the manifest'}</span></div>${texFig(res.stats)}${res.stats.dup ? `<div><b>${res.stats.dup}</b><span>duplicate files removed</span></div>` : ''}<div><b>${time(t0)}</b><span>build time</span></div></div>${saveRow()}
<div class="how">${client ? `Put <code>${E(n[0].name)}</code> in the <code>mods</code> folder of your FiveM application data (<code>%localappdata%\\FiveM\\FiveM.app\\mods</code>), then restart FiveM. It only loads on servers that allow client mods (<code>sv_pureLevel 0</code>).` : `Put the folder${n.length > 1 ? 's' : ''} in your server's <code>resources</code> folder and add this to server.cfg:<br>${start.slice(0, 8).map(x => `<code>${E(x)}</code>`).join('<br>')}${start.length > 8 ? '<br>and the rest' : ''} <button data-copy="${E(start.join('\n'))}" style="min-height:36px;padding:5px 12px;margin-top:8px;background:var(--bg)">Copy</button>`}</div>
${notes.length ? '<h3>What to know</h3>' + noteList(notes, 'n-convert') : ''}${fileList(res.files)}${leftHtml}`; paintSave();
  },
  async clothing(ok) {
    const r = $('#r-clothing'); if (!S.clothing?.items.length) return; const t0 = performance.now(), o = { name: val('k-name'), author: val('k-author'), maxTex: +val('k-tex'), mode: on('k-mode-replace') ? 'replace' : 'addon' }, tick = busy(r, 'Building clothing pack');
    const res = await Convert.buildClothes(S.clothing.items, o, pool, tick); if (!ok()) return; const notes = rank([...S.clothing.notes, ...res.notes]);
    if (!res.files.length) { r.innerHTML = `<h2>No items to build</h2><p style="margin:8px 0">Every item needs a model and at least one texture.</p>${noteList(notes, 'n-clothing')}`; return; }
    out.clothing = { files: res.files, name: res.resources[0].name }; const n = S.clothing.items.filter(i => i.on && i.tex.length).length;
    r.innerHTML = `<h2 style="margin-bottom:16px">${E(out.clothing.name)} is ready</h2><div class="figs"><div><b>${n}</b><span>clothing items</span></div><div><b>${res.files.filter(f => f.path.endsWith('.ytd')).length}</b><span>textures</span></div>${texFig(res.stats)}<div><b>${time(t0)}</b><span>build time</span></div></div>${saveRow()}
<div class="how">Put the folder in <code>resources</code> and add <code>ensure ${E(out.clothing.name)}</code> to server.cfg. ${o.mode === 'addon' ? 'New items come after the original clothing in your clothing menu.' : ''}</div>${notes.length ? '<h3>What to know</h3>' + noteList(notes, 'n-clothing') : ''}${fileList(res.files)}`; paintSave();
  },
  async optimize(ok) {
    const r = $('#r-optimize'), s = S.optimize; if (!s) return; const t0 = performance.now(), res = await Lint.run(s.files, [], { maxTex: +val('o-tex'), fix: on('o-fix') }, pool, busy(r, 'Checking')); if (!ok()) return;
    let rep = [...s.notes.map(n => ({ ...n })), ...res.report]; if (!on('o-fix')) rep = rep.filter(x => !(x.fixed && !/manifest|__resource/.test(x.file))); const st = res.stats, c = k => rep.filter(x => k.includes(x.level)).length, bad = c(['danger', 'error']), fixes = rep.filter(x => x.fixed).length; rank(rep);
    if (!res.files.length) { r.innerHTML = `<h2>No files found</h2>${noteList(rep, 'n-optimize')}`; return; }
    if (rep.length) res.files.push({ path: 'optimizer_report.txt', blob: reportFile(rep) }); out.optimize = { files: res.files, name: (res.resources.length === 1 ? Core.slug(res.resources[0].name) : 'resources') + '_optimized' };
    r.innerHTML = `<h2 style="margin-bottom:16px">${bad ? plural(bad, 'problem') + ' to look at' : rep.length ? 'No serious problems' : 'Nothing to improve'}</h2><div class="figs"><div><b>${res.resources.length}</b><span>resource${res.resources.length === 1 ? '' : 's'} checked</span></div><div><b>${fixes}</b><span>fixes applied</span></div><div><b>${c(['perf'])}</b><span>slow spots</span></div>${texFig(st)}${st.junk ? `<div><b>${size(st.junkBytes)}</b><span>leftover files removed</span></div>` : ''}<div><b>${time(t0)}</b><span>check time</span></div></div>${saveRow()}
<div class="how">Your originals are untouched. Test the optimized copy before you replace them.</div>${rep.length ? '<h3>Findings</h3>' + noteList(rep, 'n-optimize') : ''}${fileList(res.files)}`; paintSave();
  } };
const rank = n => { const o = { danger: 0, error: 1, warn: 2, perf: 3, fix: 4, info: 5 }; return n.sort((a, b) => o[a.level] - o[b.level]); };

/* ---- file intake ---- */
async function walk(entry, pre, list) {
  if (entry.isFile) { const f = await new Promise((a, b) => entry.file(a, b)); list.push({ path: pre + entry.name, blob: f, size: f.size }); return; }
  const rd = entry.createReader(); for (;;) { const b = await new Promise((a, c) => rd.readEntries(a, c)); if (!b.length) break; await Promise.all(b.map(x => walk(x, pre + entry.name + '/', list))); }
}
async function take(k, inputs) {
  if (!inputs.length) return; inputs.sort((a, b) => a.path < b.path ? -1 : 1);
  const el = $('#r-' + k), tick = busy(el, 'Opening files'); gen[k] = (gen[k] || 0) + 1;
  try {
    if (k === 'convert') { S.convert = await Convert.scan(inputs, tick); const n = $('#c-name'); if (n.dataset.auto !== 'off') { const p = inputs[0].path.split('/')[0].replace(/\.(zip|rpf|oiv)$/i, ''), packs = new Set(S.convert.files.map(f => f.pack)); n.value = Core.slug(p === 'dlc' ? [...packs][0] : p, 'my_mod'); } }
    if (k === 'clothing') { const s = await Core.expand(inputs, tick); s.files.sort((a, b) => a.id < b.id ? -1 : 1); S.clothing = { notes: s.notes, items: Convert.findClothes(s.files) }; drawItems(); if (!S.clothing.items.length) { el.innerHTML = `<h2>No clothing models found</h2><p style="margin:8px 0">Drop the .ydd model files together with their .ytd textures.</p>${noteList(s.notes, 'n-clothing')}`; return; } }
    if (k === 'optimize') { const files = inputs.map(f => ({ ...f, path: Core.safePath(f.path) })), z = files.filter(f => Core.ext(f.path) === 'zip'); const s = z.length ? await Core.expand(files, tick) : { files, notes: [] }; for (const f of s.files) f.id = f.path.toLowerCase(); S.optimize = s; }
    await rebuild(k);
  } catch (e) { console.error(e); el.innerHTML = `<h2>That did not work</h2><p>${E(e.message)}</p>`; }
}
for (const d of $$('.drop')) { const k = d.dataset.in;
  d.ondragover = e => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over');
  d.onclick = e => { const p = e.target.dataset.pick; if (!p) return; const f = $(p === 'dir' ? '#f-dir' : '#f-files'); f.value = ''; f.onchange = () => take(k, [...f.files].map(x => ({ path: x.webkitRelativePath || x.name, blob: x, size: x.size }))); f.click(); }; }
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => { e.preventDefault(); $$('.over').forEach(x => x.classList.remove('over')); const k = tab; if (k === 'scripts' || k === 'ai' || k === 'link' || k === 'files') return; if (k === 'tools' && !globalThis.TB?.drop) return; const it = [...e.dataTransfer.items || []].map(i => i.webkitGetAsEntry?.()).filter(Boolean), list = []; if (it.length) await Promise.all(it.map(x => walk(x, '', list))); else for (const f of e.dataTransfer.files) list.push({ path: f.name, blob: f, size: f.size }); k === 'tools' ? TB.drop(list) : take(k, list); });

/* ---- clothing table ---- */
let page = 0; const PER = 60;
function drawItems() {
  const a = S.clothing.items, el = $('#k-items'); if (!a.length) { el.innerHTML = ''; return; } const rep = on('k-mode-replace'), pages = Math.ceil(a.length / PER); page = Math.min(page, pages - 1);
  const slots = t => Convert.COMP_LABEL.concat(Convert.PROP_LABEL).map((n, i) => `<option value="${i}"${i === t ? ' selected' : ''}>${n}</option>`).join('');
  el.innerHTML = `<div class="hd"><h2>${plural(a.length, 'item')} found</h2>${pages > 1 ? `<span><button id="k-prev"${page ? '' : ' disabled'}>Previous</button> ${page + 1} of ${pages} <button id="k-next"${page < pages - 1 ? '' : ' disabled'}>Next</button></span>` : ''}</div><div class="scroll"><table><thead><tr><th>Use</th><th>Model</th><th>Body</th><th>Type</th>${rep ? '<th>Number</th>' : ''}<th>Textures</th><th>Fit</th></tr></thead><tbody>${a.slice(page * PER, page * PER + PER).map((i, n) => { const x = page * PER + n, id = `i${x}`; return `<tr data-i="${x}"><td data-l="Use"><input type="checkbox" id="${id}-on" aria-label="Use ${E(i.label)}"${i.on ? ' checked' : ''}></td><td data-l="Model">${E(i.label)}</td><td data-l="Body"><select id="${id}-g" aria-label="Body"><option value="m"${i.g === 'm' ? ' selected' : ''}>Male</option><option value="f"${i.g === 'f' ? ' selected' : ''}>Female</option></select></td><td data-l="Type"><select id="${id}-t" aria-label="Type">${slots(i.t)}</select></td>${rep ? `<td data-l="Number"><input type="number" id="${id}-num" min="0" max="255" value="${i.num}" aria-label="Item number to replace"></td>` : ''}<td data-l="Textures">${i.tex.length || '<b style="color:var(--hot)">None</b>'}</td><td data-l="Fit">${rep ? '' : i.t === 6 ? `<label><small>Heel height</small><input type="number" id="${id}-heels" min="0" max="1" step="0.1" value="${i.heels}"></label>` : i.t === 12 ? `<label><small>Flatten hair</small><input type="number" id="${id}-hair" min="0" max="1" step="0.1" value="${i.hair}"></label>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
}
$('#k-items').addEventListener('click', e => { if (e.target.id === 'k-prev') page--; else if (e.target.id === 'k-next') page++; else return; drawItems(); });
$('#k-items').addEventListener('change', e => { const i = S.clothing.items[+e.target.closest('tr').dataset.i], k = e.target.id.split('-')[1], v = e.target.value; if (k === 'on') i.on = e.target.checked; else if (k === 'g') i.g = v; else i[k] = Math.max(0, +v || 0); if (k === 'num') i.num = Math.min(255, Math.round(i.num)); if (k === 't') drawItems(); rebuild('clothing'); });

/* ---- scripts ---- */
const FE = [['shop', 'Shop with a shopkeeper'], ['garage', 'Vehicle rental'], ['teleport', 'Teleport between two places'], ['command', 'Admin repair command'], ['item', 'Usable healing item'], ['log', 'Discord log']];
$('#s-feats').innerHTML = '<b style="font-weight:600">Include</b>' + FE.map(([k, l]) => `<label class="chk"><input type="checkbox" id="s-f-${k}"${k === 'shop' || k === 'log' ? ' checked' : ''}><span>${l}</span></label>`).join('');
const inp = (id, l, v, area) => `<label><span>${l}</span>${area ? `<textarea id="${id}" spellcheck="false">${v}</textarea>` : `<input id="${id}" value="${v}" spellcheck="false">`}</label>`;
$('#s-opts').innerHTML = `<div data-for="shop" class="side">${inp('s-shopAt', 'Shop position (x, y, z, heading)', '25.7, -1347.3, 29.49, 270')}${inp('s-items', 'Items for sale (name, label, price)', 'weapon_flashlight, Flashlight, 50\narmour, Body armour, 400', 1)}</div><div data-for="garage" class="side">${inp('s-garageAt', 'Rental position (x, y, z, heading)', '215.8, -810.1, 30.73, 160')}${inp('s-vehicles', 'Vehicles (model, label, price)', 'blista, Blista, 250\nsultan, Sultan, 900', 1)}</div><div data-for="teleport" class="side">${inp('s-tpA', 'First place', '-1044.8, -2749.9, 21.36, 330')}${inp('s-tpB', 'Second place', '330.2, -593.8, 43.28, 70')}</div><div data-for="command" class="side">${inp('s-command', 'Command', 'fixcar')}</div><div data-for="item" class="side">${inp('s-item', 'Item name', 'bandage')}</div>`;
const FW = {
  standalone: 'Works on any server. Shops can sell weapons and body armour.', auto: 'One script for every framework in this list. It checks which one the server runs when it starts.',
  own: 'For a framework from Toolbox, Framework builder. Type the name you gave it.', vmenu: 'vMenu and the basic txAdmin server have no money or items, so the script uses its own cash wallet.', sk: ['StreetKings', 'streetkings-fivem/streetkings', 'Apache-2.0', 0, ' Players have cash but no item inventory, and they stay in their own car, so usable items and vehicle rental are off.'],
  esx: ['ESX Legacy', 'esx-framework/esx_core', 'GPL-3.0'], qb: ['QBCore', 'qbcore-fivem/qb-core', 'GPL-3.0'], qbox: ['Qbox', 'Qbox-project/qbx_core', 'GPL-3.0', 1], ox: ['ox_core', 'overextended/ox_core', 'LGPL-3.0', 1], nd: ['ND Framework', 'ND-Framework/ND_Core', 'GPL-3.0', 1], qs: ['Quasar Framework', 'imnotquasar/qs-core', 'GPL-3.0'], ai: ['AI-Core', 'aicore8/ai-core', 'GPL-3.0'], vrp2: ['vRP 2', 'vRP-framework/vRP', 'MIT'], vrp1: ['vRP 1', 'ImagicTheCat/vRP', 'MIT'] };
const aboutFw = k => typeof FW[k] === 'string' ? FW[k] : `Free and open source (${FW[k][2]}).${FW[k][3] ? ' Uses ox_inventory for items.' : ''}${FW[k][4] || ''} <a href="https://github.com/${FW[k][1]}" target="_blank" rel="noopener">Get ${FW[k][0]}</a>`;
const SELL = ['weapon_flashlight, Flashlight, 50\narmour, Body armour, 400', 'water, Water, 10\nbandage, Bandage, 50', 'edible|water, Water, 10\nedible|coffee, Coffee, 15'];
let cur = 'client.lua', script = null;
function drawScript() {
  const fw = val('s-fw'), it = $('#s-f-item'), bare = ['standalone', 'vmenu', 'sk'].includes(fw); $('#s-ownbox').hidden = fw !== 'own'; $('#s-f-garage').disabled = fw === 'sk'; $('#s-f-garage').parentNode.style.opacity = fw === 'sk' ? .5 : 1; $('#s-about').innerHTML = aboutFw(fw); if (SELL.includes(val('s-items').trim())) $('#s-items').value = SELL[bare ? 0 : fw === 'vrp2' ? 2 : 1]; it.disabled = bare; it.parentNode.style.opacity = it.disabled ? .5 : 1; it.parentNode.title = it.disabled ? 'Needs a framework with an inventory' : '';
  const features = FE.map(f => f[0]).filter(k => on('s-f-' + k) && !$('#s-f-' + k).disabled); $$('#s-opts>div').forEach(d => d.hidden = !features.includes(d.dataset.for));
  const o = { name: val('s-name'), author: val('s-author').trim() || Convert.myName(), framework: fw, own: val('s-own'), features }; for (const k of ['shopAt', 'items', 'garageAt', 'vehicles', 'tpA', 'tpB', 'command', 'item']) o[k] = val('s-' + k);
  const r = $('#r-scripts'); if (!features.some(f => f !== 'log')) { r.innerHTML = '<div class="empty"><h2>Choose at least one part</h2><p style="margin-top:8px">The files appear here as you choose.</p></div>'; return; }
  script = Scripts.build(o); if (!script.files.some(f => f[0] === cur)) cur = 'client.lua'; out.scripts = { name: script.name, files: script.files.map(([p, c]) => ({ path: script.name + '/' + p, blob: new Blob([c]) })) };
  const cfg = []; if (features.includes('command')) cfg.push(`add_ace group.admin command.${(o.command || 'fixcar').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'fixcar'} allow`); if (features.includes('log')) cfg.push(`set ${script.name}_webhook "your webhook address"`); cfg.push('ensure ' + script.name);
  const bad = !bare || !features.includes('shop') ? '' : o.items.split('\n').map(l => l.split(',')[0].trim().toLowerCase()).filter(n => n && n !== 'armour' && !n.startsWith('weapon_')).join(', ');
  r.innerHTML = `<h2 style="margin-bottom:14px">${E(script.name)}</h2>${saveRow()}<div class="how">Add to server.cfg:<br>${cfg.map(c => `<code>${E(c)}</code>`).join('<br>')}${fw === 'standalone' || fw === 'vmenu' ? '' : `<br>Put these lines below the line that starts your framework.${features.includes('shop') && !bare ? ' Items must already exist in its inventory.' : ''}`}${bad ? `<br><b>${E(bad)}</b> cannot be sold here because there is no item inventory. This shop can sell <code>weapon_</code> names and <code>armour</code>.` : ''}</div><div class="ftabs" role="tablist">${script.files.map(([p]) => `<button role="tab" aria-selected="${p === cur}" data-f="${E(p)}">${E(p)}</button>`).join('')}</div><pre class="code" id="code" tabindex="0"></pre><p style="margin-top:10px"><button data-copy="#code">Copy this file</button></p>`;
  $('#code').textContent = script.files.find(f => f[0] === cur)[1]; paintSave();
}
$('#r-scripts').addEventListener('click', e => { const f = e.target.dataset.f; if (f) { cur = f; $$('.ftabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.f === f)); $('#code').textContent = script.files.find(x => x[0] === f)[1]; } });

/* ---- settings are remembered in this browser ---- */
const KEY = 'forge1', fields = $$('main input[id],main select[id],main textarea[id]').filter(e => !e.closest('#k-items')); let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { }
for (const f of fields) if (f.id in saved && f.id !== 'c-name') { if (/checkbox|radio/.test(f.type)) f.checked = saved[f.id]; else f.value = saved[f.id]; }
const keep = () => { const s = {}; for (const f of fields) s[f.id] = /checkbox|radio/.test(f.type) ? f.checked : f.value; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { } };
$('main').addEventListener('input', e => { if (e.target.closest('#p-scripts')) drawScript(); if (e.target.id === 'c-name') e.target.dataset.auto = e.target.value ? 'off' : ''; keep(); });
$('main').addEventListener('change', e => { const s = e.target.closest('section')?.id.slice(2), i = e.target.id; keep(); $('#c-splitrow').hidden = on('c-out-client'); if (/^k-mode/.test(i) && S.clothing) drawItems(); if (/^(c|k|o)-/.test(i) && s in S && S[s]) rebuild(s); });
$('#c-splitrow').hidden = on('c-out-client');

/* ---- first screens ---- */
const empty = (id, h, rows, ex) => $('#r-' + id).innerHTML = `<div class="empty"><h2>${h}</h2><ul>${rows.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>${ex ? `<button class="go" id="ex-${id}">Try it with an example</button>` : ''}</div>`;
empty('convert', 'What it does with your mod', [['Archives', 'Opens dlc.rpf, OIV and ZIP files, including archives inside archives'], ['Models and maps', 'Sorted into the stream folder, duplicates removed, damaged files reported'], ['Game data', 'Handling, vehicles, weapons, peds and engine sounds are registered in fxmanifest.lua with the right types'], ['Names', 'Vehicle and item names from the mod keep working'], ['Textures', 'Oversized texture files are scaled down using the smaller versions already inside them'], ['Script mods', '.asi, .dll and .cs mods are listed, but they need a rewrite in Lua']], 1);
empty('clothing', 'What you get', [['Item list', 'Every model with its textures, body and slot detected from the file names'], ['Clothing data', 'The .ymt and shop files FiveM needs for new items, for male and female'], ['Big packs', 'Split automatically after 128 items per slot'], ['Heels and hats', 'Set heel height and hair flattening per item']]);
empty('optimize', 'What it checks', [['Scripts', 'Loops that run every frame, endless loops, slow calls and old functions'], ['Security', 'Hidden code, downloaders, leaked webhooks and events that let players choose their own money'], ['Models and textures', 'Files over the 16 MB memory warning, broken files and duplicates'], ['Manifest', 'Old __resource.lua files are updated']], 1);
$('#ex-convert').onclick = async () => { const y = await Core.pedYmt('example', [{ type: 11, textures: 1 }]), t = s => new Blob([s]); $('#c-name').dataset.auto = '';
  take('convert', [['x64/vehicles.rpf/examplecar.yft', y], ['x64/vehicles.rpf/examplecar_hi.yft', y], ['x64/vehicles.rpf/examplecar.ytd', y], ['common/data/vehicles.meta', t('<CVehicleModelInfo__InitDataList></CVehicleModelInfo__InitDataList>')], ['common/data/handling.meta', t('<CHandlingDataMgr></CHandlingDataMgr>')], ['common/data/carvariations.meta', t('<CVehicleModelInfoVariation></CVehicleModelInfoVariation>')], ['trainer.asi', t('MZ')], ['setup2.xml', t('<SSetupData></SSetupData>')]].map(([p, blob]) => ({ path: 'example_car/' + p, blob, size: blob.size }))); };
$('#ex-optimize').onclick = () => take('optimize', [['__resource.lua', "resource_manifest_version '44febabe-d386-4d18-afbe-5e627f4af937'\nclient_script 'client.lua'\nserver_script 'server.lua'\n"], ['client.lua', "Citizen.CreateThread(function()\n    while true do\n        Citizen.Wait(0)\n        local pos = GetEntityCoords(GetPlayerPed(-1))\n        if GetDistanceBetweenCoords(pos.x, pos.y, pos.z, 25.7, -1347.3, 29.4, true) < 2.0 then\n            DrawMarker(1, 25.7, -1347.3, 28.4)\n        end\n    end\nend)\n"], ['server.lua', "RegisterServerEvent('shop:sell')\nRegisterNetEvent('shop:reward', function(amount)\n    local player = ESX.GetPlayerFromId(source)\n    player.addMoney(amount)\nend)\n"], ['Thumbs.db', 'x']].map(([p, s]) => { const blob = new Blob([s]); return { path: 'example_shop/' + p, blob, size: blob.size }; }));

globalThis.FP = { out, saveRow, paintSave, E, size, plural, pool, walk, busy, noteList, native, D, saveZip, saveDir, why, setLink: s => { linkState = s; paintSave(); }, show: t => show(t, 1) };
/* ---- tabs ---- */
let tab = 'convert'; const TABS = $$('#tabs button').map(b => b.dataset.t);
function show(t, push) { tab = TABS.includes(t) ? t : 'convert'; for (const k of TABS) $('#p-' + k).hidden = k !== tab; $$('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab)); if (push) location.hash = tab; dispatchEvent(new CustomEvent('fp-tab', { detail: tab })); }
$('#tabs').onclick = e => e.target.dataset.t && show(e.target.dataset.t, 1); addEventListener('hashchange', () => show(location.hash.slice(1)));
drawScript(); show(location.hash.slice(1));
}
