/* Resource Forge engine. Runs the same in a page, a Web Worker and Node.
   Files are handled as Blobs and Blob slices, so a multi-GB archive is never read into memory. */
const Core = (() => {
const te = new TextEncoder(), td = new TextDecoder();
const RSC7 = 0x37435352, OPEN = 0x4E45504F, RPF7 = 0x52504637;
const base = p => p.slice(p.lastIndexOf('/') + 1);
const ext = p => { const b = base(p), i = b.lastIndexOf('.'); return i < 0 ? '' : b.slice(i + 1).toLowerCase(); };
const stem = p => { const b = base(p), i = b.lastIndexOf('.'); return i < 0 ? b : b.slice(0, i); };
const dirOf = p => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); };
const slug = (s, d = 'resource') => (s || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || d;
const safePath = p => p.replace(/\\/g, '/').split('/').filter(s => s && s !== '.' && s !== '..').map(s => s.replace(/[<>:"|?*\x00-\x1f]/g, '_')).join('/');
const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]+/g, ' ') + "'";
const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const readAt = async (b, o, n) => new Uint8Array(await b.slice(o, o + n).arrayBuffer());
const bytesOf = async b => new Uint8Array(await b.arrayBuffer());
const dv = u => new DataView(u.buffer, u.byteOffset, u.byteLength);

function joaat(s) {
  let h = 0; const b = te.encode(s);
  for (let i = 0; i < b.length; i++) { h = (h + b[i]) | 0; h = (h + (h << 10)) | 0; h ^= h >>> 6; }
  h = (h + (h << 3)) | 0; h ^= h >>> 11; h = (h + (h << 15)) | 0;
  return h >>> 0;
}

/* CRC32, eight bytes per step */
const T = (() => { const t = new Uint32Array(2048);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c; }
  for (let i = 0; i < 256; i++) for (let k = 1; k < 8; k++) t[k * 256 + i] = t[t[(k - 1) * 256 + i] & 255] ^ (t[(k - 1) * 256 + i] >>> 8);
  return t; })();
function crc32(u, c = 0) {
  c = ~c; let i = 0; const n = u.length;
  while (i < n && (u.byteOffset + i) & 3) c = T[(c ^ u[i++]) & 255] ^ (c >>> 8);
  const w = new Uint32Array(u.buffer, u.byteOffset + i, (n - i) >> 3 << 1);
  for (let k = 0; k < w.length; k += 2) { const a = w[k] ^ c, b = w[k + 1];
    c = T[1792 + (a & 255)] ^ T[1536 + (a >>> 8 & 255)] ^ T[1280 + (a >>> 16 & 255)] ^ T[1024 + (a >>> 24)] ^ T[768 + (b & 255)] ^ T[512 + (b >>> 8 & 255)] ^ T[256 + (b >>> 16 & 255)] ^ T[b >>> 24]; }
  for (i += w.length * 4; i < n; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
async function crcBlob(b) { let c = 0; for (let o = 0; o < b.size; o += 8388608) c = crc32(await readAt(b, o, 8388608), c); return c; }

async function pump(stream, blob, want) {
  const r = blob.stream().pipeThrough(stream).getReader(), parts = []; let n = 0;
  try { for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; } }
  catch (e) { if (!(want >= 0 && n >= want)) throw new Error('compressed data is damaged'); }   // some tools pad the end of the stream
  return new Blob(parts);
}
const inflate = (b, want = -1) => pump(new DecompressionStream('deflate-raw'), b, want);
const deflate = b => pump(new CompressionStream('deflate-raw'), b);

/* ---------- RSC7 page flags ---------- */
function rscSize(f) {
  const n = (f >>> 27 & 1) + (f >>> 26 & 1) * 2 + (f >>> 25 & 1) * 4 + (f >>> 24 & 1) * 8 + (f >>> 17 & 127) * 16 + (f >>> 11 & 63) * 32 + (f >>> 7 & 15) * 64 + (f >>> 5 & 3) * 128 + (f >>> 4 & 1) * 256;
  return 512 * 2 ** (f & 15) * n;
}
const rscPages = f => (f >>> 27 & 1) + (f >>> 26 & 1) + (f >>> 25 & 1) + (f >>> 24 & 1) + (f >>> 17 & 127) + (f >>> 11 & 63) + (f >>> 7 & 15) + (f >>> 5 & 3) + (f >>> 4 & 1);
async function rscInfo(b) {
  if (b.size < 16) return null;
  const v = dv(await readAt(b, 0, 16));
  if (v.getUint32(0, true) !== RSC7) return null;
  return { ver: v.getUint32(4, true), sys: v.getUint32(8, true), gfx: v.getUint32(12, true) };
}
function rscHeader(ver, sys, gfx) { const h = new Uint8Array(16), v = dv(h); v.setUint32(0, RSC7, true); v.setUint32(4, ver, true); v.setUint32(8, sys, true); v.setUint32(12, gfx, true); return h; }

/* ---------- RPF7 reader ---------- */
async function readRpf(blob, path) {
  const h = await readAt(blob, 0, 16); if (h.length < 16) throw new Error('not an RPF archive');
  const v = dv(h); if (v.getUint32(0, true) !== RPF7) throw new Error('not a GTA V (RPF7) archive');
  const count = v.getUint32(4, true), nlen = v.getUint32(8, true), enc = v.getUint32(12, true);
  if (enc === 0x50584643) throw new Error('is a signed FiveM pack already. Put it in the FiveM mods folder as it is');
  if (enc !== OPEN && enc !== 0) throw new Error('is encrypted with the game\'s own keys. Open it in OpenIV, export the files to a folder, then drop that folder here');
  if (16 + count * 16 + nlen > blob.size) throw new Error('archive index is damaged');
  const toc = await readAt(blob, 16, count * 16 + nlen), t = dv(toc), names = toc.subarray(count * 16);
  const nameAt = o => { let e = o; while (e < names.length && names[e]) e++; return td.decode(names.subarray(o, e)); };
  const out = [], seen = new Uint8Array(count), stack = [[0, path]];
  while (stack.length) {
    const [i, p] = stack.pop(), first = t.getUint32(i * 16 + 8, true), n = t.getUint32(i * 16 + 12, true);
    for (let k = first; k < first + n && k < count; k++) {
      if (seen[k]) continue; seen[k] = 1;
      const o = k * 16, b = t.getUint32(o + 4, true);
      if (b === 0x7fffff00) { stack.push([k, p + '/' + safePath(nameAt(t.getUint32(o, true)))]); continue; }
      const name = p + '/' + safePath(nameAt(t.getUint16(o, true)));
      let size = toc[o + 2] | toc[o + 3] << 8 | toc[o + 4] << 16;
      const off = ((toc[o + 5] | toc[o + 6] << 8 | toc[o + 7] << 16) & 0x7fffff) * 512;
      if (b & 0x80000000) {
        const sys = t.getUint32(o + 8, true), gfx = t.getUint32(o + 12, true), ver = (sys >>> 28) << 4 | gfx >>> 28;
        if (size === 0xffffff) { const x = await readAt(blob, off, 16); size = (x[7] | x[14] << 8 | x[5] << 16 | x[2] << 24) >>> 0; }
        out.push({ path: name, size, rsc: { ver, sys, gfx }, blob: new Blob([rscHeader(ver, sys, gfx), blob.slice(off + 16, off + size)]) });
      } else {
        const usize = t.getUint32(o + 8, true);
        if (t.getUint32(o + 12, true)) { out.push({ path: name, size: usize, locked: true }); continue; }
        const raw = blob.slice(off, off + (size || usize));
        out.push(size ? { path: name, size: usize, get: () => inflate(raw, usize) } : { path: name, size: usize, blob: raw });
      }
    }
  }
  return out;
}

/* ---------- RPF7 writer (unencrypted, nothing recompressed) ---------- */
function writeRpf(files) {                                  // [{path, blob, rsc}]
  const root = { n: '', d: new Map(), f: [] };
  for (const f of files) { const s = f.path.split('/'), n = s.pop(); let c = root;
    for (const x of s) { if (!c.d.has(x)) c.d.set(x, { n: x, d: new Map(), f: [] }); c = c.d.get(x); } c.f.push({ n, file: f }); }
  const list = [root], cmp = (a, b) => a.n < b.n ? -1 : a.n > b.n ? 1 : 0;
  for (let i = 0; i < list.length; i++) { const e = list[i]; if (e.file) continue;
    const kids = [...e.d.values(), ...e.f].sort(cmp); e.first = list.length; e.count = kids.length; list.push(...kids); }
  const off = new Map(); let nl = 0; const nb = [];
  for (const e of list) if (!off.has(e.n)) { const b = te.encode(e.n + '\0'); off.set(e.n, nl); nb.push(b); nl += b.length; }
  if (nl > 65535) throw new Error('too many files for one archive');
  const pad = -nl & 15; if (pad) { nb.push(new Uint8Array(pad)); nl += pad; }
  const head = new Uint8Array(16 + list.length * 16), v = dv(head);
  v.setUint32(0, RPF7, true); v.setUint32(4, list.length, true); v.setUint32(8, nl, true); v.setUint32(12, OPEN, true);
  let pos = 16 + list.length * 16 + nl; const parts = [head, ...nb], align = () => { const p = -pos & 511; if (p) { parts.push(new Uint8Array(p)); pos += p; } };
  list.forEach((e, i) => { const o = 16 + i * 16;
    if (!e.file) { v.setUint32(o, off.get(e.n), true); v.setUint32(o + 4, 0x7fffff00, true); v.setUint32(o + 8, e.first, true); v.setUint32(o + 12, e.count, true); return; }
    align(); const { blob, rsc } = e.file, s = blob.size, at = pos / 512; if (at > 0x7fffff) throw new Error('archive is larger than 4 GB');
    v.setUint16(o, off.get(e.n), true);
    if (rsc && s >= 0xffffff) throw new Error(e.n + ' is over 16 MB');
    if (rsc) { head[o + 2] = s; head[o + 3] = s >> 8; head[o + 4] = s >> 16; }
    head[o + 5] = at; head[o + 6] = at >> 8; head[o + 7] = at >> 16 | (rsc ? 128 : 0);
    v.setUint32(o + 8, rsc ? rsc.sys : s, true); v.setUint32(o + 12, rsc ? rsc.gfx : 0, true);
    parts.push(blob); pos += s; });
  align();
  return new Blob(parts);
}

/* ---------- ZIP reader / writer ---------- */
async function readZip(blob, path) {
  const n = Math.min(blob.size, 65557 + 20), tail = await readAt(blob, blob.size - n, n), t = dv(tail);
  let e = tail.length - 22; while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a readable ZIP file');
  let cnt = t.getUint16(e + 10, true), len = t.getUint32(e + 12, true), at = t.getUint32(e + 16, true);
  if ((cnt === 0xffff || at === 0xffffffff || len === 0xffffffff) && e >= 20 && t.getUint32(e - 20, true) === 0x07064b50) {
    const z = dv(await readAt(blob, Number(t.getBigUint64(e - 12, true)), 56));
    cnt = Number(z.getBigUint64(32, true)); len = Number(z.getBigUint64(40, true)); at = Number(z.getBigUint64(48, true)); }
  const cd = await readAt(blob, at, len), c = dv(cd), out = [];
  for (let i = 0, o = 0; i < cnt && o + 46 <= cd.length; i++) {
    const flag = c.getUint16(o + 8, true), m = c.getUint16(o + 10, true), nl = c.getUint16(o + 28, true), xl = c.getUint16(o + 30, true), cl = c.getUint16(o + 32, true);
    let cs = c.getUint32(o + 20, true), us = c.getUint32(o + 24, true), lo = c.getUint32(o + 42, true);
    const name = td.decode(cd.subarray(o + 46, o + 46 + nl)), xe = o + 46 + nl + xl;
    for (let x = o + 46 + nl; x + 4 <= xe;) { const id = c.getUint16(x, true), sz = c.getUint16(x + 2, true);
      if (id === 1) { let y = x + 4; if (us === 0xffffffff) { us = Number(c.getBigUint64(y, true)); y += 8; } if (cs === 0xffffffff) { cs = Number(c.getBigUint64(y, true)); y += 8; } if (lo === 0xffffffff) lo = Number(c.getBigUint64(y, true)); }
      x += 4 + sz; }
    o = xe + cl; if (/[\\/]$/.test(name)) continue;
    const p = path + '/' + safePath(name);
    if (flag & 1) { out.push({ path: p, size: us, locked: true }); continue; }
    out.push({ path: p, size: us, get: async () => { const l = dv(await readAt(blob, lo, 30)), s = lo + 30 + l.getUint16(26, true) + l.getUint16(28, true), raw = blob.slice(s, s + cs);
      if (m === 0) return raw; if (m === 8) return inflate(raw, us); throw new Error('uses a ZIP compression type the browser cannot read'); } });
  }
  return out;
}
function writeZip(files, limit = 0xffffffff) {              // [{path, blob, crc}]
  const parts = [], cd = []; let pos = 0, cl = 0; const d = new Date(), tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
  for (const f of files) {
    const n = te.encode(f.path), s = f.blob.size; if (s >= 0xffffffff) throw new Error(f.path + ' is over 4 GB');
    const h = new Uint8Array(30 + n.length), v = dv(h), big = pos >= limit;
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(10, tm, true); v.setUint16(12, dt, true); v.setUint32(14, f.crc, true); v.setUint32(18, s, true); v.setUint32(22, s, true); v.setUint16(26, n.length, true); h.set(n, 30);
    const c = new Uint8Array(46 + n.length + (big ? 12 : 0)), w = dv(c);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 45, true); w.setUint16(6, big ? 45 : 20, true); c.set(h.subarray(6, 30), 8); w.setUint16(30, big ? 12 : 0, true); w.setUint32(42, big ? 0xffffffff : pos, true); c.set(n, 46);
    if (big) { w.setUint16(46 + n.length, 1, true); w.setUint16(48 + n.length, 8, true); w.setBigUint64(50 + n.length, BigInt(pos), true); }
    parts.push(h, f.blob); cd.push(c); pos += h.length + s; cl += c.length;
  }
  const n = files.length, at = pos, end = new Uint8Array(22), v = dv(end); parts.push(...cd);
  if (at >= limit || n >= 0xffff || cl >= 0xffffffff) { const z = new Uint8Array(76), w = dv(z);
    w.setUint32(0, 0x06064b50, true); w.setBigUint64(4, 44n, true); w.setUint16(12, 45, true); w.setUint16(14, 45, true); w.setBigUint64(24, BigInt(n), true); w.setBigUint64(32, BigInt(n), true); w.setBigUint64(40, BigInt(cl), true); w.setBigUint64(48, BigInt(at), true);
    w.setUint32(56, 0x07064b50, true); w.setBigUint64(64, BigInt(at + cl), true); w.setUint32(72, 1, true); parts.push(z); }
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, Math.min(n, 0xffff), true); v.setUint16(10, Math.min(n, 0xffff), true); v.setUint32(12, Math.min(cl, 0xffffffff), true); v.setUint32(16, at >= limit ? 0xffffffff : at, true); parts.push(end);
  return new Blob(parts, { type: 'application/zip' });
}

/* Open every archive inside the input, however deep. */
async function expand(inputs, tick = () => {}) {
  const files = [], notes = [], archives = [], q0 = inputs.map(f => ({ ...f, path: safePath(f.path), depth: 0 }));
  while (q0.length) {
    const f = q0.shift(), x = ext(f.path);
    if (f.locked) { notes.push({ level: 'error', file: f.path, text: 'is encrypted or password protected, so it was left out' }); continue; }
    if (/^(rar|7z|tar|gz)$/.test(x)) { notes.push({ level: 'error', file: f.path, text: 'cannot be opened here. Extract it first, then drop the folder' }); continue; }
    if (/^(rpf|zip|oiv)$/.test(x) && f.depth < 8) {
      try { const b = f.blob || await f.get(), inner = await (x === 'rpf' ? readRpf : readZip)(b, f.path);
        const a = { path: f.path, blob: b, dlc: x === 'rpf' && inner.some(i => i.path.toLowerCase() === f.path.toLowerCase() + '/setup2.xml') }; archives.push(a);
        for (const i of inner) q0.push({ ...i, depth: f.depth + 1, dlc: f.dlc || (a.dlc ? a : null) });
        tick(files.length, f.path);
      } catch (e) { notes.push({ level: 'error', file: f.path, text: e.message }); }
      continue;
    }
    files.push(f); if (!(files.length & 255)) tick(files.length, f.path);
  }
  for (const f of files) f.id = f.path.toLowerCase();
  return { files, notes, archives };
}
const body = async f => f.blob || (f.blob = await f.get());

/* ---------- texture dictionary downsizing ---------- */
const BLOCK = { 0x31545844: 1, 0x33545844: 1, 0x35545844: 1, 0x31495441: 1, 0x32495441: 1, 0x20374342: 1 };
function packPages(sizes, maxPages) {                      // page layout rules of the game's resource allocator
  const max = Math.max(...sizes), min = Math.min(...sizes); let sh = 0;
  while ((8192 * 2 ** sh < min || 131072 * 2 ** sh < max) && sh < 15) sh++;
  const order = sizes.map((s, i) => i).sort((a, b) => sizes[b] - sizes[a]);
  for (; sh < 16; sh++) {
    const bs = 8192 * 2 ** sh; if (bs * 16 < max) continue;
    let top = 0; while (bs * 2 ** top < max) top++;
    const pages = [[], [], [], [], []], where = [];
    for (const i of order) { const s = sizes[i]; let k = 0; while (s > bs * 2 ** k) k++; let ok = false;
      for (let j = k; j <= top && !ok; j++) for (let p = 0; p < pages[j].length; p++) { const o = pages[j][p] + 15 & ~15; if (o + s <= bs * 2 ** j) { pages[j][p] = o + s; where[i] = [j, p, o]; ok = true; break; } }
      if (!ok) { where[i] = [k, pages[k].length, 0]; pages[k].push(s); } }
    const c = pages.map(p => p.length); if (c.reduce((a, b) => a + b) > maxPages || c[0] > 127 || c[1] > 63 || c[2] > 15 || c[3] > 3 || c[4] > 1) continue;
    const start = []; let o = 0; for (let j = 4; j >= 0; j--) { start[j] = o; o += bs * 2 ** j * c[j]; }
    return { flags: (sh | c[4] << 4 | c[3] << 5 | c[2] << 7 | c[1] << 11 | c[0] << 17) >>> 0, count: c.reduce((a, b) => a + b), size: o, off: where.map(([j, p, x]) => start[j] + bs * 2 ** j * p + x) };
  }
  return null;
}
async function shrinkYtd(blob, max) {
  const r = await rscInfo(blob); if (!r || r.ver !== 13) return null;
  const S = rscSize(r.sys), G = rscSize(r.gfx); if (!G || G < 262144) return null;
  const all = await bytesOf(await inflate(blob.slice(16), S + G)); if (all.length < S + G) return null;
  const sys = all.slice(0, S), gfx = all.subarray(S, S + G), v = dv(sys), ptr = o => v.getUint32(o, true) & 0x0fffffff;
  const list = ptr(0x30), n = v.getUint16(0x38, true); if (list + n * 8 > S) return null;
  const tex = []; let cut = 0;
  for (let i = 0; i < n; i++) {
    const o = ptr(list + i * 8); if (o + 144 > S) return null;
    let w = v.getUint16(o + 0x50, true), h = v.getUint16(o + 0x52, true), st = v.getUint16(o + 0x56, true), lv = sys[o + 0x5d], d = ptr(o + 0x70);
    if (v.getUint32(o + 0x70, true) >>> 28 !== 6) return null;
    const full = (l, x) => { let t = 0; for (let k = 0; k < l; k++) { t += x; x = Math.floor(x / 4); } return t; };
    let len = st * h, total = full(lv, len); if (d + total > G) return null;
    const block = BLOCK[v.getUint32(o + 0x58, true)];
    if (block) while (Math.max(w, h) > max && lv > 1 && w % 8 === 0 && h % 8 === 0 && Math.min(w, h) > 8) { d += len; len /= 4; w /= 2; h /= 2; st /= 2; lv--; cut++; }
    tex.push({ o, w, h, st, lv, d, len: full(lv, len) });
  }
  if (!cut) return null;
  const uniq = new Map(); for (const t of tex) { const k = t.d + ':' + t.len; if (!uniq.has(k)) uniq.set(k, { i: uniq.size, t }); }
  const U = [...uniq.values()], info = ptr(8), old = sys[info + 9], pk = packPages(U.map(u => u.t.len), Math.min(old || 128 - rscPages(r.sys), 128 - rscPages(r.sys)));
  if (!pk || pk.size >= G) return null;
  const out = new Uint8Array(S + pk.size); out.set(sys); const w = dv(out);
  for (const u of U) out.set(gfx.subarray(u.t.d, u.t.d + u.t.len), S + pk.off[u.i]);
  for (const t of tex) { w.setUint16(t.o + 0x50, t.w, true); w.setUint16(t.o + 0x52, t.h, true); w.setUint16(t.o + 0x56, t.st, true); out[t.o + 0x5d] = t.lv; w.setUint32(t.o + 0x70, 0x60000000 + pk.off[uniq.get(t.d + ':' + t.len).i], true); }
  out[info + 9] = pk.count;
  const g = (pk.flags | (r.gfx & 0xf0000000)) >>> 0;
  return { blob: new Blob([rscHeader(13, r.sys, g), await deflate(new Blob([out]))]), before: G, after: pk.size, cut };
}

/* One job per file: check it, shrink it if asked, checksum it. Runs in the worker pool. */
async function processFile({ blob, name, maxTex }) {
  let tex = null, rsc = await rscInfo(blob), warn = null;
  if (maxTex && rsc && ext(name) === 'ytd') { try { tex = await shrinkYtd(blob, maxTex); } catch (e) { warn = 'texture was kept at full size: ' + e.message; } if (tex) { blob = tex.blob; rsc = await rscInfo(blob); } }
  return { crc: await crcBlob(blob), blob: tex ? blob : null, rsc, warn, tex: tex && { before: tex.before, after: tex.after, cut: tex.cut } };
}

/* ---------- ped variation metadata (.ymt) ---------- */
function buildMeta(name, build, INFO = META_INFO) {
  const blocks = [], bt = { byte: 17 };
  const block = h => { let i = blocks.findIndex(b => b.h === h && b.len < 0x4000); if (i < 0) { i = blocks.length; blocks.push({ h, len: 0, parts: [] }); } return i; };
  const add = (h, data) => { const i = block(h), b = blocks[i], o = b.len, p = new Uint8Array(data.length + 15 & ~15); p.set(data); b.parts.push(p); b.len += p.length; return (i + 1) | o << 12; };
  block(INFO.s[0][0]);
  build((h, data, n) => n ? [add(h, data), n] : [0, 0], bt);
  const bl = [], push = (len, write) => { const b = { len, write, at: 0 }; bl.push(b); return b; };
  const pages = { n: 1 }, A = b => 0x50000000 + b.at, S = INFO.s, E = INFO.e;
  const root = push(112, (v, o) => { v.setUint32(o, 0x405bc808, true); v.setUint32(o + 4, 1, true); v.setUint32(o + 8, A(info), true); v.setUint32(o + 16, 0x50524430, true); v.setUint16(o + 20, 0x79, true); v.setUint32(o + 28, 1, true);
    v.setUint32(o + 32, A(si), true); v.setUint32(o + 40, A(ei), true); v.setUint32(o + 48, A(db), true); v.setUint32(o + 56, A(nm), true); v.setUint16(o + 72, S.length, true); v.setUint16(o + 74, E.length, true); v.setUint16(o + 76, blocks.length, true); });
  const info = push(16 + 8 * 128, (v, o) => { v.setUint8(o + 8, pages.n); });
  const se = S.map(s => push(16 * s[4].length, (v, o) => s[4].forEach((e, i) => { const p = o + i * 16; v.setUint32(p, e[0], true); v.setUint32(p + 4, e[1], true); v.setUint8(p + 8, e[2]); v.setUint8(p + 9, e[3]); v.setUint16(p + 10, e[4], true); v.setUint32(p + 12, e[5], true); })));
  const si = push(32 * S.length, (v, o) => S.forEach((s, i) => { const p = o + i * 32; v.setUint32(p, s[0], true); v.setUint32(p + 4, s[1], true); v.setUint32(p + 8, s[2], true); v.setUint32(p + 16, A(se[i]), true); v.setUint32(p + 24, s[3], true); v.setUint16(p + 30, s[4].length, true); }));
  const ee = E.map(s => push(8 * s[2].length, (v, o) => s[2].forEach((e, i) => { v.setUint32(o + i * 8, e[0], true); v.setInt32(o + i * 8 + 4, e[1], true); })));
  const ei = push(24 * E.length, (v, o) => E.forEach((s, i) => { const p = o + i * 24; v.setUint32(p, s[0], true); v.setUint32(p + 4, s[1], true); v.setUint32(p + 8, A(ee[i]), true); v.setUint32(p + 16, s[2].length, true); }));
  const da = blocks.map(b => push(b.len, (v, o, u) => { for (const p of b.parts) { u.set(p, o); o += p.length; } }));
  const db = push(16 * blocks.length, (v, o) => blocks.forEach((b, i) => { v.setUint32(o + i * 16, b.h, true); v.setUint32(o + i * 16 + 4, b.len, true); v.setUint32(o + i * 16 + 8, A(da[i]), true); }));
  const nb = te.encode(name + '\0'), nm = push(nb.length, (v, o, u) => u.set(nb, o));
  let ps = 8192; const big = Math.max(...bl.map(b => b.len)); while (ps < big + 64) ps *= 2;
  for (;; ps *= 2) { let pc = 0, pos = 0; for (const b of bl) { if (pc * ps - pos < b.len) { pc++; pos = ps * (pc - 1); } b.at = pos; pos = pos + b.len + 15 & ~15; } if (pc < 128) { pages.n = pc; break; } }
  const out = new Uint8Array(ps * pages.n), v = dv(out); for (const b of bl) b.write(v, b.at, out);
  return { data: out, sys: (Math.log2(ps / 8192) | pages.n << 17) >>> 0 };
}
/* items: [{prop, type, textures, race, heels, hairScale, alt, cloth}] in final order */
async function pedYmt(pack, items) {
  const H = Object.fromEntries(['CPedVariationInfo', 'CPedPropInfo', 'CPedPropTexData', 'CAnchorProps', 'CComponentInfo', 'CPVComponentData', 'CPVDrawblData', '', 'CPVTextureData', 'CPedPropMetaData'].map((n, i) => [n, META_INFO.s[i][0]]));
  const none = joaat('none');
  const m = buildMeta(pack, (add) => {
    const rec = (n, sz, f) => { const u = new Uint8Array(n * sz), v = dv(u); for (let i = 0; i < n; i++) f(v, i * sz, i); return u; };
    const arr = (v, o, [p, n]) => { v.setUint32(o, p, true); v.setUint16(o + 8, n, true); v.setUint16(o + 10, n, true); };
    const comps = [...Array(12)].map((_, t) => items.filter(d => !d.prop && d.type === t)), used = comps.map((c, t) => t).filter(t => comps[t].length);
    const props = [...Array(13)].map((_, t) => items.filter(d => d.prop && d.type === t)), anchors = props.map((c, t) => t).filter(t => props[t].length), ap = props.flat();
    const cd = used.map(t => { const c = comps[t], tx = c.map(d => add(H.CPVTextureData, rec(d.textures, 3, (v, o) => { v.setUint8(o, d.race ? 1 : 0); v.setUint8(o + 1, 255); }), d.textures));
      return add(H.CPVDrawblData, rec(c.length, 48, (v, o, i) => { v.setUint8(o, c[i].race ? 17 : 1); v.setUint8(o + 1, c[i].alt ? 1 : 0); arr(v, o + 8, tx[i]); v.setUint8(o + 24, c[i].cloth ? 1 : 0); }), c.length); });
    const comp = add(H.CPVComponentData, rec(used.length, 24, (v, o, i) => { v.setUint8(o, comps[used[i]].reduce((a, d) => a + d.textures, 0)); arr(v, o + 8, cd[i]); }), used.length);
    const ci = used.flatMap(t => comps[t].map((d, i) => [t, i, d])), cinfo = add(H.CComponentInfo, rec(ci.length, 48, (v, o, i) => { const [t, n, d] = ci[i]; v.setUint32(o, none, true); v.setUint32(o + 4, none, true); v.setFloat32(o + 24, d.heels || 0, true); v.setUint8(o + 44, t); v.setUint8(o + 45, n); }), ci.length);
    const pt = ap.map(d => add(H.CPedPropTexData, rec(d.textures, 12, (v, o, i) => { v.setUint8(o + 8, i); v.setUint8(o + 11, 255); }), d.textures));
    const pm = add(H.CPedPropMetaData, rec(ap.length, 56, (v, o, i) => { const d = ap[i]; v.setUint32(o, none, true); v.setFloat32(o + 4, d.hairScale ? -d.hairScale : 0, true); arr(v, o + 24, pt[i]); v.setUint8(o + 50, d.type); v.setUint8(o + 51, props[d.type].indexOf(d)); }), ap.length);
    const an = anchors.map(t => add(17, Uint8Array.from(props[t], d => d.textures), props[t].length));
    const ac = add(H.CAnchorProps, rec(anchors.length, 24, (v, o, i) => { arr(v, o, an[i]); v.setUint32(o + 16, anchors[i], true); }), anchors.length);
    add(H.CPedVariationInfo, rec(1, 112, (v, o) => { v.setUint8(o, 1); v.setUint8(o + 1, 1); for (let t = 0; t < 12; t++) v.setUint8(o + 4 + t, comps[t].length ? used.indexOf(t) : 255);
      arr(v, o + 16, comp); arr(v, o + 48, cinfo); v.setUint8(o + 64, ap.length); arr(v, o + 72, pm); arr(v, o + 88, ac); v.setUint32(o + 104, joaat(pack), true); }), 1);
  });
  return new Blob([rscHeader(2, m.sys, 0x20000000), await deflate(new Blob([m.data]))]);
}

/* Creature metadata: tells the game which shoes raise the heel and which hats flatten hair. */
function creatureMeta(heels, hats) {
  const out = [], ids = new Map(), u16 = n => out.push(n & 255, n >> 8 & 255), u32 = n => { u16(n & 65535); u16(n >>> 16); };
  const rec = (name, type) => { let i = ids.get(name); const fresh = i === undefined; if (fresh) ids.set(name, i = ids.size); out.push(i, type); if (fresh) { u16(name.length); out.push(...te.encode(name)); } };
  const str = (n, s) => { rec(n, 0x60); u16(s.length); out.push(...te.encode(s)); }, num = (n, x) => { rec(n, 0x10); u32(x >>> 0); };
  const open = (n, a = 0) => { rec(n, 0); u32(0); u16(a); }, close = () => out.push(255, 255);
  const arr = (n, t, d) => { open(n, 1); str('content', t); out.push(253, 255); u32(d.length); out.push(...d); close(); };
  const item = (p, id, idx, ex, bone) => { open('Item'); num(p + 'ID', id); num(p + 'VarIndex', idx); num(p + 'ExpressionIndex', ex); arr('tracks', 'char_array', [33]); arr('ids', 'short_array', [bone & 255, bone >> 8]); arr('types', 'char_array', [2]); arr('components', 'char_array', [1]); close(); };
  u32(0x30464252); open('CCreatureMetaData'); open('pedCompExpressions'); heels.forEach(i => item('pedComp', 6, i, 4, 28462)); close();
  open('pedPropExpressions'); if (hats.length) { item('pedProp', 0, -1, -1, 13201); hats.forEach(i => item('pedProp', 0, i, 0, 13201)); } close(); close();
  return new Blob([Uint8Array.from(out)]);
}

async function readGxt2(blob) {
  const u = await bytesOf(blob), v = dv(u); if (u.length < 16 || v.getUint32(0, true) !== 1196971058) return [];
  const n = v.getUint32(4, true), out = [];
  for (let i = 0; i < n && 16 + i * 8 <= u.length; i++) { const o = v.getUint32(12 + i * 8, true); let e = o; while (e < u.length && u[e]) e++; out.push([v.getUint32(8 + i * 8, true), td.decode(u.subarray(o, e))]); }
  return out;
}
return { te, td, base, ext, stem, dirOf, slug, safePath, q, xe, readAt, bytesOf, joaat, crc32, crcBlob, inflate, deflate, rscSize, rscInfo, readRpf, writeRpf, readZip, writeZip, expand, body, shrinkYtd, processFile, packPages, rscHeader, buildMeta, pedYmt, creatureMeta, readGxt2 };
})();
