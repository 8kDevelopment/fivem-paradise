/* Script checker and optimizer. Fixes only what keeps behaviour identical; everything else is reported. */
const Lint = (() => {
/* Replace strings and comments with spaces of the same length, so patterns only ever match code. */
function mask(s, js) {
  const o = [...Array(s.length)], sp = (a, b) => { for (let i = a; i < b; i++) o[i] = s[i] === '\n' ? '\n' : ' '; }; let i = 0; const n = s.length, strs = [];
  while (i < n) {
    const c = s[i], d = s[i + 1]; let e = 0;
    if (!js && c === '-' && d === '-') { const m = /^--\[(=*)\[/.exec(s.slice(i, i + 40)); if (m) { e = s.indexOf(']' + m[1] + ']', i); e = e < 0 ? n : e + 2 + m[1].length; } else { e = s.indexOf('\n', i); if (e < 0) e = n; } sp(i, e); i = e; continue; }
    if (js && c === '/' && d === '/') { e = s.indexOf('\n', i); if (e < 0) e = n; sp(i, e); i = e; continue; }
    if (c === '/' && d === '*') { e = s.indexOf('*/', i + 2); e = e < 0 ? n : e + 2; sp(i, e); i = e; continue; }
    if (!js && c === '[') { const m = /^\[(=*)\[/.exec(s.slice(i, i + 40)); if (m) { e = s.indexOf(']' + m[1] + ']', i); e = e < 0 ? n : e + 2 + m[1].length; strs.push([i, e]); sp(i, e); i = e; continue; } }
    if (c === '"' || c === "'" || c === '`') { e = i + 1; while (e < n && s[e] !== c && (c === '`' && js || s[e] !== '\n')) e += s[e] === '\\' ? 2 : 1; e = Math.min(n, e + 1); strs.push([i, e]); o[i] = c; sp(i + 1, e); if (e - 1 > i) o[e - 1] = s[e - 1] === c ? c : ' '; i = e; continue; }
    o[i] = c; i++;
  }
  return { code: o.join(''), strs };
}
function lineIndex(s) { const a = [0]; for (let i = s.indexOf('\n'); i >= 0; i = s.indexOf('\n', i + 1)) a.push(i + 1); return p => { let l = 0, h = a.length; while (h - l > 1) { const m = l + h >> 1; a[m] <= p ? l = m : h = m; } return l + 1; }; }
/* loops with their full body, nested blocks matched */
function loops(code) {
  const out = [], st = [], re = /\b(function|if|do|while|for|repeat|until|end)\b/g; let m;
  while (m = re.exec(code)) { const w = m[1];
    if (w === 'while' || w === 'for') st.push({ w, at: m.index, head: true });
    else if (w === 'do') { const t = st[st.length - 1]; if (t && t.head) { t.head = false; t.body = m.index + 2; } else st.push({ w: 'do', at: m.index }); }
    else if (w === 'end' || w === 'until') { const t = st.pop(); if (t && (t.w === 'while' || t.w === 'repeat')) out.push({ at: t.at, cond: t.w === 'while' ? code.slice(t.at + 5, (t.body || t.at + 5) - 2).trim() : 'repeat', body: code.slice(t.body || t.at + 6, m.index), depth: st.length }); }
    else st.push({ w, at: m.index }); }
  return out;
}
const split = s => { const a = []; let d = 0, c = ''; for (const x of s) { if ('([{'.includes(x)) d++; if (')]}'.includes(x)) d--; if (x === ',' && !d) { a.push(c.trim()); c = ''; } else c += x; } a.push(c.trim()); return a; };
function callAt(code, i) { let d = 0; for (let k = i; k < code.length; k++) { if (code[k] === '(') d++; else if (code[k] === ')' && !--d) return k; } return -1; }

function lua(src, side) {
  const { code, strs } = mask(src, false), line = lineIndex(src), found = [], edits = [], add = (level, at, text, fixed) => found.push({ level, line: line(at), text, fixed });
  const swap = (re, to, text) => { let n = 0, first = 0; for (const m of code.matchAll(re)) { if (/[.:\w]/.test(code[m.index - 1] || '')) continue; if (!n++) first = m.index; edits.push([m.index, m.index + m[0].length, to(m)]); } if (n) add('fix', first, text + (n > 1 ? ` (${n} places)` : ''), true); };
  if (!/\bfunction\s+PlayerPedId\b|\bGetPlayerPed\s*=/.test(code) && side !== 'server') swap(/\bGetPlayerPed\(\s*-1\s*\)/g, () => 'PlayerPedId()', 'GetPlayerPed(-1) became PlayerPedId()');
  swap(/\bCitizen\s*\.\s*(Wait|CreateThread|SetTimeout|Trace)\b(?=\s*\()/g, m => m[1], 'Shorter built-in names used for Citizen.* calls');
  if (/\blocal\s+(function\s+)?(Wait|CreateThread|SetTimeout)\b|\bfunction\s+(Wait|CreateThread|SetTimeout)\b|^\s*(Wait|CreateThread|SetTimeout)\s*=/m.test(code)) { const i = found.findIndex(f => /Citizen/.test(f.text)); if (i >= 0) { found.splice(i, 1); for (let k = edits.length; k--;) if (/^Citizen/.test(code.slice(edits[k][0], edits[k][1]))) edits.splice(k, 1); } }
  swap(/\bRegisterServerEvent\b(?=\s*\()/g, () => 'RegisterNetEvent', 'RegisterServerEvent became RegisterNetEvent');
  let nd = 0, fd = 0; for (const m of code.matchAll(/\bGetDistanceBetweenCoords\s*\(/g)) {
    const s = m.index + m[0].length - 1, e = callAt(code, s); if (e < 0) continue; const a = split(src.slice(s + 1, e)), c = split(code.slice(s + 1, e));
    if (a.length === 7 && c.length === 7 && /^(true|1)$/.test(a[6]) && !edits.some(x => x[0] < e && x[1] > m.index)) { if (!nd++) fd = m.index; edits.push([m.index, e + 1, `#(vector3(${a.slice(0, 3).join(', ')}) - vector3(${a.slice(3, 6).join(', ')}))`]); }
    else add('perf', m.index, 'GetDistanceBetweenCoords is slow. Use #(a - b) on two vector3 values'); }
  if (nd) add('fix', fd, `GetDistanceBetweenCoords became vector maths${nd > 1 ? ` (${nd} places)` : ''}`, true);
  const ls = loops(code);
  for (const l of ls) {
    const forever = /^(\(\s*)?(true|1)(\s*\))?$/.test(l.cond), waits = [...l.body.matchAll(/\bWait\s*\(\s*([^)]*)\)/g)].map(w => w[1].trim());
    if (forever && !waits.length && !/\b(break|return|Await|coroutine|error|goto)\b/.test(l.body)) add('error', l.at, 'Endless loop without Wait. This freezes the ' + (side === 'server' ? 'server' : 'game'));
    else if (forever && waits.length && waits.every(w => /^\d+$/.test(w) && +w < 10)) {
      if (side === 'server') add('perf', l.at, 'Server loop runs every tick. Use a longer Wait or an event');
      else add('perf', l.at, /\b(if|while|for)\b/.test(l.body) ? 'Loop runs every frame, all the time. Give it a longer Wait when the player is not near or not busy' : 'Loop runs every frame, all the time. Stop it or wait longer when it is not needed');
      const c = (l.body.match(/\b(PlayerPedId|GetPlayerPed)\s*\(/g) || []).length; if (c > 2) add('perf', l.at, `PlayerPedId is called ${c} times in one frame loop. Store it once per pass`);
      if (/\b(TriggerServerEvent|TriggerClientEvent)\s*\(/.test(l.body) && !/\bif\b/.test(l.body)) add('error', l.at, 'Sends a network event every frame');
    }
    if (/^not\s+Has(Model|AnimDict|NamedPtfxAsset|StreamedTextureDict)Loaded/.test(l.cond) && !waits.length) add('error', l.at, 'Loading loop without Wait. This freezes the game');
  }
  for (const m of code.matchAll(/\bGetHashKey\s*\(\s*(['"])/g)) { add('perf', m.index, 'GetHashKey runs on a fixed name. A `name` in backticks is worked out once, when the script loads'); break; }
  if (side !== 'server') { for (const m of code.matchAll(/\b(MySQL|exports\.oxmysql)\b/g)) { add('error', m.index, 'Database call in a client or shared file. It cannot work there and shows your tables to players'); break; } }
  for (const [a, b] of strs) if (/discord(app)?\.com\/api\/webhooks\/\d+/.test(src.slice(a, b)) && side !== 'server') { add('error', a, 'Discord webhook in a file that players download. Delete that webhook and move it to the server'); break; }
  if (side === 'server') { for (const m of code.matchAll(/\bRegisterNetEvent\s*\(/g)) { const e = callAt(code, m.index + m[0].length - 1), b = code.slice(m.index, e); const p = /function\s*\(([^)]*)\)/.exec(b)?.[1]; if (!p) continue;
      const names = p.split(',').map(s => s.trim()).filter(Boolean), mm = /\b(addMoney|AddMoney|addAccountMoney|addInventoryItem|AddItem)\s*\(([^)]*)\)/.exec(b); if (mm && names.some(x => new RegExp('\\b' + x.replace(/\W/g, '') + '\\b').test(mm[2]))) add('error', m.index, `Players can pick the amount or item in ${mm[1]}. Work it out on the server instead`); }
    for (const m of code.matchAll(/\bMySQL\s*\.\s*Sync\b/g)) { add('perf', m.index, 'MySQL.Sync is the old blocking style. Use oxmysql with MySQL.query.await'); break; } }
  for (const m of code.matchAll(/\b(load|loadstring|assert\s*\(\s*load)\s*\(/g)) { const near = code.slice(Math.max(0, m.index - 400), m.index + 400); if (/PerformHttpRequest/.test(near)) { add('danger', m.index, 'Downloads code from the internet and runs it. This is how backdoors work. Do not start this resource until you trust it'); break; } }
  const hexes = strs.filter(([a, b]) => (src.slice(a, b).match(/\\x[0-9a-f]{2}|\\\d{2,3}/gi) || []).length > 12); if (hexes.length) add('danger', hexes[0][0], 'Contains hidden text (escaped characters). Check what it says before you use this resource');
  if (/\bPerformHttpRequest\s*\(\s*(?!['"\w(])/.test(code)) add('warn', code.search(/PerformHttpRequest/), 'Sends a web request to an address that is worked out while running');
  let out = src; edits.sort((a, b) => b[0] - a[0]); for (const [a, b, t] of edits) out = out.slice(0, a) + t + out.slice(b);
  return { out, found };
}
/* which side does each file run on, according to the manifest */
function sides(man) {
  const { strs } = mask(man, false), code = mask(man, false).code, map = [];
  for (const m of code.matchAll(/\b(client|server|shared)_scripts?\b\s*[({]*/g)) { const s = m.index + m[0].length, br = /\{/.test(m[0]); const e = br ? code.indexOf('}', s) : code.indexOf('\n', s); for (const [a, b] of strs) if (a >= s - 1 && b <= (e < 0 ? code.length : e + 1)) map.push([man.slice(a + 1, b - 1), m[1]]); }
  const rx = g => new RegExp('^' + g.replace(/^\.\//, '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*') + '$');
  const r = map.map(([g, s]) => [rx(g), s]);
  return p => { const hit = new Set(r.filter(x => x[0].test(p)).map(x => x[1])); return hit.has('client') || hit.has('shared') ? (hit.has('client') ? 'client' : 'shared') : hit.has('server') ? 'server' : null; };
}
function manifestFix(src, old) {
  const { code } = mask(src, false), notes = []; let out = src;
  const has = k => new RegExp('^\\s*' + k + '\\b', 'm').test(code);
  if (/^\s*resource_manifest_version\b/m.test(code)) { out = out.replace(/^[ \t]*resource_manifest_version\b.*\r?\n?/m, ''); notes.push('Removed the old resource_manifest_version'); }
  const add = []; if (!has('fx_version')) { add.push("fx_version 'cerulean'"); notes.push('Added fx_version'); } if (!has('games?')) { add.push("game 'gta5'"); notes.push('Added game'); }
  if (add.length) out = add.join('\n') + '\n\n' + out; if (old) notes.push('__resource.lua became fxmanifest.lua');
  if (has('lua54')) { out = out.replace(/^[ \t]*lua54\s*\(?\s*['"]\w+['"]\s*\)?[ \t]*\r?\n?/m, ''); if (out !== src) notes.push("Removed lua54 'yes', FiveM always uses Lua 5.4 now"); }
  return { out, notes };
}
const JUNK = /(^|\/)(\.git|\.github|\.vscode|\.idea|__macosx)(\/|$)|(^|\/)(thumbs\.db|\.ds_store|desktop\.ini|\.gitignore|\.gitattributes)$|\.(psd|blend1?|bak|tmp|max|zmodeler|z3d)$/i;

async function run(files, notes, opt, pool, tick) {
  const report = [], out = [], stats = { dup: 0, dupBytes: 0, texBefore: 0, texAfter: 0, texFiles: 0, fixes: 0, junk: 0, junkBytes: 0 }, say = (level, file, text, line, fixed) => { report.push({ level, file, text, line, fixed }); if (fixed) stats.fixes++; };
  const mans = files.filter(f => /(^|\/)(fxmanifest|__resource)\.lua$/.test(f.id)), roots = new Map();
  for (const m of mans) { const d = Core.dirOf(m.path); if (!roots.has(d) || /fxmanifest/.test(m.id)) roots.set(d, m); }
  const rootOf = p => { let d = Core.dirOf(p); for (;;) { if (roots.has(d)) return d; if (!d) return null; d = Core.dirOf(d); } };
  if (!mans.length) say('warn', '', 'No fxmanifest.lua found. Every file was checked, but client and server files could only be told apart by name');
  const side = new Map(), dupes = new Map(); for (const [d, m] of roots) side.set(d, sides(await (await Core.body(m)).text()));
  let done = 0;
  await pool(files, async (f, job) => {
    const x = Core.ext(f.id), root = rootOf(f.path), rel = root ? f.path.slice(root.length + 1) : f.path; let b = await Core.body(f), path = f.path;
    if (JUNK.test(f.id)) { stats.junk++; stats.junkBytes += b.size; tick(++done, files.length); return; }
    if (x === 'lua' && b.size < 4e6) {
      const src = await b.text(), man = /(^|\/)(fxmanifest|__resource)\.lua$/.test(f.id);
      if (src.startsWith('FXAP')) say('info', f.path, 'Locked by its author (asset escrow). Left untouched');
      else if (man) { if (roots.get(Core.dirOf(f.path)) !== f) { tick(++done, files.length); return; } const r = manifestFix(src, /__resource/.test(f.id)); r.notes.forEach(t => say('fix', f.path, t, 1, true)); path = path.replace(/__resource\.lua$/i, 'fxmanifest.lua'); if (r.out !== src) b = new Blob([r.out]); }
      else { const s = side.get(root)?.(rel) || (/(^|[\/_])(sv|server)[\/_.]/.test(f.id) ? 'server' : /(^|[\/_])(cl|client)[\/_.]/.test(f.id) ? 'client' : 'shared'), r = lua(src, s); r.found.forEach(n => say(n.level, f.path, n.text, n.line, n.fixed)); if (r.out !== src && opt.fix) b = new Blob([r.out]); }
      out.push({ path, blob: b, crc: await Core.crcBlob(b) }); tick(++done, files.length); return;
    }
    const st = Convert.STREAM.has(x), r = await job('processFile', { blob: b, name: Core.base(f.path), maxTex: st ? opt.maxTex : 0 }), o = r.blob || b;
    if (r.tex) { stats.texFiles++; stats.texBefore += r.tex.before; stats.texAfter += r.tex.after; }
    if (st) { const n = Core.base(f.id), p = dupes.get(n);
      if (!r.rsc && x !== 'ymf' && x !== 'gfx') { const h = Core.td.decode(await Core.readAt(b, 0, 4)); say(h === 'FXAP' ? 'info' : 'error', f.path, h === 'FXAP' ? 'Locked by its author (asset escrow). Left untouched' : 'Not a valid game resource (damaged or encrypted)'); }
      if (Convert.GEN9[x]?.includes(r.rsc?.ver)) say('error', f.path, 'In GTA V Enhanced format. Regular FiveM needs the Legacy version. For FiveM for GTAV Enhanced, put it in stream_enhanced');
      if (r.rsc) for (const [s, w] of [[Core.rscSize(r.rsc.gfx), 'graphics'], [Core.rscSize(r.rsc.sys), 'system']]) if (s > 16777216) say(s > 50331648 ? 'error' : 'perf', f.path, `Needs ${Convert.mb(s)} of ${w} memory. FiveM warns above 16 MB`);
      if (p) say('warn', f.path, (p.crc === r.crc ? 'Same file as ' : 'Same name as ') + p.path + '. Only one of them can load'); else dupes.set(n, { path: f.path, crc: r.crc }); }
    out.push({ path, blob: o, crc: r.crc }); tick(++done, files.length);
  });
  const o = { danger: 0, error: 1, warn: 2, perf: 3, fix: 4, info: 5 }; report.sort((a, b) => o[a.level] - o[b.level] || (a.file < b.file ? -1 : a.file > b.file ? 1 : (a.line || 0) - (b.line || 0)));
  out.sort((a, b) => a.path < b.path ? -1 : 1);
  return { files: out, report, stats, resources: [...roots.keys()].map(d => ({ name: Core.base(d) || 'resource' })), notes };
}
return { lua, mask, sides, manifestFix, run };
})();
