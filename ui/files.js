/* Texture dictionaries (.ytd), maps (.ymap) and archetypes (.ytyp): read, build and write the game's own binary formats. */
const Files = (() => {
const { te, td, joaat, rscInfo, rscSize, rscHeader, inflate, deflate, packPages, buildMeta } = Core, dv = u => new DataView(u.buffer, u.byteOffset, u.byteLength);
const FMT = { 0x31545844: 'DXT1', 0x33545844: 'DXT3', 0x35545844: 'DXT5', 0x31495441: 'ATI1', 0x32495441: 'ATI2', 0x20374342: 'BC7', 21: 'A8R8G8B8', 32: 'A8B8G8R8', 28: 'A8', 50: 'L8' }, CODE = Object.fromEntries(Object.entries(FMT).map(([k, v]) => [v, +k]));
const c565 = v => [(v >> 11 & 31) * 255 / 31 | 0, (v >> 5 & 63) * 255 / 63 | 0, (v & 31) * 255 / 31 | 0];

function decode(fmt, d, w, h) {
  const o = new Uint8ClampedArray(w * h * 4), bw = Math.max(1, w + 3 >> 2), bh = Math.max(1, h + 3 >> 2);
  if (fmt === 'A8R8G8B8' || fmt === 'A8B8G8R8') { for (let i = 0; i < w * h * 4; i += 4) { const s = fmt[2] === 'R'; o[i] = d[i + (s ? 2 : 0)]; o[i + 1] = d[i + 1]; o[i + 2] = d[i + (s ? 0 : 2)]; o[i + 3] = d[i + 3]; } return o; }
  if (fmt === 'A8' || fmt === 'L8') { for (let i = 0; i < w * h; i++) { const a = fmt === 'A8'; o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = a ? 255 : d[i]; o[i * 4 + 3] = a ? d[i] : 255; } return o; }
  if (!/^(DXT|ATI)/.test(fmt)) return null;
  const alpha = p => { const a0 = d[p], a1 = d[p + 1], t = [a0, a1]; for (let i = 1; i < 7; i++) t.push(a0 > a1 ? ((7 - i) * a0 + i * a1) / 7 : i < 5 ? ((5 - i) * a0 + i * a1) / 5 : i === 5 ? 0 : 255); const r = []; for (let k = 0; k < 2; k++) { const b = d[p + 2 + k * 3] | d[p + 3 + k * 3] << 8 | d[p + 4 + k * 3] << 16; for (let i = 0; i < 8; i++) r.push(t[b >> i * 3 & 7]); } return r; };
  const size = fmt === 'DXT1' || fmt === 'ATI1' ? 8 : 16;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const p = (y * bw + x) * size; let A = null, col = null, G = null;
    if (fmt === 'ATI1') G = alpha(p); else if (fmt === 'ATI2') { A = alpha(p); G = alpha(p + 8); } else { if (fmt === 'DXT5') A = alpha(p); if (fmt === 'DXT3') { A = []; for (let i = 0; i < 16; i++) A.push((d[p + (i >> 1)] >> (i & 1) * 4 & 15) * 17); }
      const q = size === 16 ? p + 8 : p, a = d[q] | d[q + 1] << 8, b = d[q + 2] | d[q + 3] << 8, A0 = c565(a), B0 = c565(b), four = a > b || size === 16; col = [A0, B0, A0.map((v, i) => four ? (2 * v + B0[i]) / 3 : (v + B0[i]) / 2), four ? A0.map((v, i) => (v + 2 * B0[i]) / 3) : null]; col.q = q; }
    for (let i = 0; i < 16; i++) { const px = x * 4 + (i & 3), py = y * 4 + (i >> 2); if (px >= w || py >= h) continue; const k = (py * w + px) * 4;
      if (col) { const c = col[d[col.q + 4 + (i >> 2)] >> (i & 3) * 2 & 3]; if (c) { o[k] = c[0]; o[k + 1] = c[1]; o[k + 2] = c[2]; o[k + 3] = A ? A[i] : 255; } } else if (A) { const nx = A[i] / 127.5 - 1, ny = G[i] / 127.5 - 1; o[k] = A[i]; o[k + 1] = G[i]; o[k + 2] = (Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) + 1) * 127.5; o[k + 3] = 255; } else { o[k] = o[k + 1] = o[k + 2] = G[i]; o[k + 3] = 255; } } }
  return o;
}
function encodeLevel(s, w, h, alpha) {
  const bw = Math.max(1, w + 3 >> 2), bh = Math.max(1, h + 3 >> 2), n = alpha ? 16 : 8, o = new Uint8Array(bw * bh * n), px = new Float32Array(64);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let q = (y * bw + x) * n, m = [0, 0, 0], a0 = 0, a1 = 255;
    for (let i = 0; i < 16; i++) { const k = (Math.min(h - 1, y * 4 + (i >> 2)) * w + Math.min(w - 1, x * 4 + (i & 3))) * 4; for (let c = 0; c < 4; c++) px[i * 4 + c] = s[k + c]; m[0] += s[k]; m[1] += s[k + 1]; m[2] += s[k + 2]; a0 = Math.max(a0, s[k + 3]); a1 = Math.min(a1, s[k + 3]); }
    if (alpha) { o[q] = a0; o[q + 1] = a1; if (a0 > a1) for (let k = 0; k < 2; k++) { let b = 0; for (let i = 0; i < 8; i++) { const t = Math.round((a0 - px[(k * 8 + i) * 4 + 3]) * 7 / (a0 - a1)); b |= (t === 0 ? 0 : t === 7 ? 1 : t + 1) << i * 3; } o[q + 2 + k * 3] = b; o[q + 3 + k * 3] = b >> 8; o[q + 4 + k * 3] = b >> 16; } q += 8; }
    m = m.map(v => v / 16); let cv = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 16; i++) { const r = px[i * 4] - m[0], g = px[i * 4 + 1] - m[1], b = px[i * 4 + 2] - m[2]; cv[0] += r * r; cv[1] += r * g; cv[2] += r * b; cv[3] += g * g; cv[4] += g * b; cv[5] += b * b; }
    let ax = [.9, 1, .7]; for (let i = 0; i < 6; i++) { const r = ax[0] * cv[0] + ax[1] * cv[1] + ax[2] * cv[2], g = ax[0] * cv[1] + ax[1] * cv[3] + ax[2] * cv[4], b = ax[0] * cv[2] + ax[1] * cv[4] + ax[2] * cv[5], l = Math.max(Math.abs(r), Math.abs(g), Math.abs(b)) || 1; ax = [r / l, g / l, b / l]; }
    const L2 = ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2 || 1; let lo = 0, hi = 0; for (let i = 0; i < 16; i++) { const t = ((px[i * 4] - m[0]) * ax[0] + (px[i * 4 + 1] - m[1]) * ax[1] + (px[i * 4 + 2] - m[2]) * ax[2]) / L2; lo = Math.min(lo, t); hi = Math.max(hi, t); }
    const to = t => { const c = m.map((v, i) => Math.max(0, Math.min(255, v + ax[i] * t))); return Math.round(c[0] * 31 / 255) << 11 | Math.round(c[1] * 63 / 255) << 5 | Math.round(c[2] * 31 / 255); }; let a = to(hi), b = to(lo); if (a < b) [a, b] = [b, a];
    o[q] = a; o[q + 1] = a >> 8; o[q + 2] = b; o[q + 3] = b >> 8; if (a === b) continue; const A = c565(a), B = c565(b), P = [A, B, A.map((v, i) => (2 * v + B[i]) / 3), A.map((v, i) => (v + 2 * B[i]) / 3)];
    for (let r = 0; r < 4; r++) { let bits = 0; for (let c = 0; c < 4; c++) { const i = (r * 4 + c) * 4; let best = 0, bd = 1e9; for (let k = 0; k < 4; k++) { const e = (px[i] - P[k][0]) ** 2 + (px[i + 1] - P[k][1]) ** 2 + (px[i + 2] - P[k][2]) ** 2; if (e < bd) { bd = e; best = k; } } bits |= best << c * 2; } o[q + 4 + r] = bits; } }
  return o;
}
const half = (s, w, h) => { const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, a = 0; for (let k = 0; k < 4; k++) { const i = (Math.min(h - 1, y * 2 + (k >> 1)) * w + Math.min(w - 1, x * 2 + (k & 1))) * 4, l = s[i + 3] + .001; r += s[i] * l; g += s[i + 1] * l; b += s[i + 2] * l; a += l; } const k = (y * W + x) * 4; o[k] = r / a; o[k + 1] = g / a; o[k + 2] = b / a; o[k + 3] = a / 4; } return o; };
/* rgba pixels -> texture with every smaller version the game wants */
function makeTexture(name, rgba, w, h) {
  let alpha = false; for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 250) { alpha = true; break; }
  const parts = []; let s = rgba, W = w, H = h, lv = 0; for (;;) { parts.push(encodeLevel(s, W, H, alpha)); lv++; if (Math.min(W, H) <= 4) break; s = half(s, W, H); W >>= 1; H >>= 1; }
  const data = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { data.set(p, o); o += p.length; }
  return { name, w, h, fmt: alpha ? 'DXT5' : 'DXT1', levels: lv, stride: alpha ? w : w / 2, data, usage: 0, unk32: 0, extra: 0 };
}
const total = t => { let n = 0, l = t.stride * t.h; for (let i = 0; i < t.levels; i++) { n += l; l = Math.floor(l / 4); } return n; };
async function readYtd(blob) {
  const r = await rscInfo(blob); if (!r) throw new Error('This is not a valid .ytd file, or it is locked by its author.'); if (r.ver !== 13) throw new Error(r.ver === 5 ? 'This texture file is for GTA V Enhanced. The editor works with Legacy files.' : 'This is not a texture file.');
  const S = rscSize(r.sys), G = rscSize(r.gfx), all = await Core.bytesOf(await inflate(blob.slice(16), S + G)), v = dv(all), ptr = o => v.getUint32(o, true) & 0xfffffff, list = ptr(0x30), n = v.getUint16(0x38, true), out = [];
  for (let i = 0; i < n; i++) { const o = ptr(list + i * 8); let e = ptr(o + 0x28); const s = e; while (e < S && all[e]) e++; const t = { name: td.decode(all.subarray(s, e)), w: v.getUint16(o + 0x50, true), h: v.getUint16(o + 0x52, true), stride: v.getUint16(o + 0x56, true), fmt: FMT[v.getUint32(o + 0x58, true)] || 'unknown', code: v.getUint32(o + 0x58, true), levels: all[o + 0x5d], usage: v.getUint32(o + 0x40, true), unk32: v.getUint16(o + 0x32, true), extra: v.getUint32(o + 0x48, true) }; const d = S + ptr(o + 0x70); t.data = all.slice(d, d + total(t)); out.push(t); }
  return out;
}
async function buildYtd(tex) {
  if (!tex.length) throw new Error('Add at least one texture.'); const T = tex.map(t => ({ ...t, hash: joaat(t.name.toLowerCase()) })).sort((a, b) => a.hash - b.hash); for (let i = 1; i < T.length; i++) if (T[i].hash === T[i - 1].hash) throw new Error(`Two textures are called ${T[i].name}.`);
  const n = T.length, info = 64, hs = info + 16 + 8 * 128, ps = hs + (n * 4 + 15 & ~15), tx = ps + (n * 8 + 15 & ~15), nm = tx + n * 144, names = T.map(t => te.encode(t.name + '\0')), len = nm + names.reduce((a, b) => a + (b.length + 15 & ~15), 0);
  let pg = 8192; while (pg < len) pg *= 2; const pk = packPages(T.map(t => t.data.length), 127); if (!pk) throw new Error('These textures are too large for one file.');
  const u = new Uint8Array(pg + pk.size), v = dv(u), P = 0x50000000; v.setUint32(4, 1, true); v.setUint32(8, P + info, true); v.setUint32(0x18, 1, true); u[info + 8] = 1; u[info + 9] = pk.count;
  v.setUint32(0x20, P + hs, true); v.setUint16(0x28, n, true); v.setUint16(0x2a, n, true); v.setUint32(0x30, P + ps, true); v.setUint16(0x38, n, true); v.setUint16(0x3a, n, true); let no = nm;
  T.forEach((t, i) => { const o = tx + i * 144; v.setUint32(hs + i * 4, t.hash, true); v.setUint32(ps + i * 8, P + o, true); v.setUint32(o + 4, 1, true); v.setUint32(o + 0x28, P + no, true); u.set(names[i], no); no += names[i].length + 15 & ~15; v.setUint16(o + 0x30, 1, true); v.setUint16(o + 0x32, t.unk32, true); v.setUint32(o + 0x40, t.usage, true); v.setUint32(o + 0x48, t.extra, true);
    v.setUint16(o + 0x50, t.w, true); v.setUint16(o + 0x52, t.h, true); v.setUint16(o + 0x54, 1, true); v.setUint16(o + 0x56, t.stride, true); v.setUint32(o + 0x58, t.code || CODE[t.fmt], true); u[o + 0x5d] = t.levels; v.setUint32(o + 0x70, 0x60000000 + pk.off[i], true); u.set(t.data, pg + pk.off[i]); });
  return new Blob([rscHeader(13, (Math.log2(pg / 8192) | 1 << 17) >>> 0, (pk.flags | 0xd0000000) >>> 0), await deflate(new Blob([u]))]);
}
function readDds(u) { const v = dv(u); if (v.getUint32(0, true) !== 0x20534444) throw new Error('not a DDS file'); const h = v.getUint32(12, true), w = v.getUint32(16, true); let c = v.getUint32(84, true), o = 128; if (c === 0x30315844) { const x = v.getUint32(128, true); o = 148; c = { 70: 0x31545844, 71: 0x31545844, 72: 0x31545844, 73: 0x33545844, 74: 0x33545844, 76: 0x35545844, 77: 0x35545844, 78: 0x35545844, 79: 0x31495441, 80: 0x31495441, 82: 0x32495441, 83: 0x32495441, 97: 0x20374342, 98: 0x20374342, 99: 0x20374342 }[x]; } if (!FMT[c] || c < 100) throw new Error('This DDS type is not supported. Use PNG, or DDS with DXT1, DXT5 or BC7.'); const t = { w, h, fmt: FMT[c], code: c, levels: 1, stride: /DXT1|ATI1/.test(FMT[c]) ? w / 2 : w, usage: 0, unk32: 0, extra: 0 }, want = Math.max(1, v.getUint32(28, true)); while (t.levels < want && Math.min(w >> t.levels, h >> t.levels) >= 4) t.levels++; while (t.levels > 1 && o + total(t) > u.length) t.levels--; t.data = u.slice(o, o + total(t)); return t; }

/* ---- META files ---- */
const pack = async (name, m) => new Blob([rscHeader(2, m.sys, 0x20000000), await deflate(new Blob([m.data]))]);
const ptrs = (v, o, [p, n]) => { v.setUint32(o, p, true); v.setUint16(o + 8, n, true); v.setUint16(o + 10, n, true); }, v3 = (v, o, a) => a.forEach((x, i) => v.setFloat32(o + i * 4, x, true));
/* pitch, roll, yaw in degrees, the order GetEntityRotation(entity, 2) uses; map files store the inverse */
function quat([p, r, y]) { const h = d => d * Math.PI / 360, m = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; const q = m(m([0, 0, Math.sin(h(y)), Math.cos(h(y))], [Math.sin(h(p)), 0, 0, Math.cos(h(p))]), [0, Math.sin(h(r)), 0, Math.cos(h(r))]); return [-q[0], -q[1], -q[2], q[3]]; }
async function buildYmap(name, ents) {          // [{model, pos, rot, lod, frozen}]
  if (!ents.length) throw new Error('Add at least one prop.'); const I = YMAP_INFO.s, hash = m => /^(0x[0-9a-f]+|\d+)$/i.test(m) ? Number(m) >>> 0 : joaat(m.toLowerCase());
  const lo = [0, 1, 2].map(i => Math.min(...ents.map(e => e.pos[i]))), hi = [0, 1, 2].map(i => Math.max(...ents.map(e => e.pos[i]))), L = Math.max(...ents.map(e => e.lod));
  const m = buildMeta(name, add => {
    const p = new Uint8Array(ents.length * 8), pv = dv(p); ents.forEach((e, i) => { const u = new Uint8Array(128), v = dv(u); v.setUint32(8, hash(e.model), true); v.setUint32(12, 32, true); v.setUint32(16, joaat(name + ':' + i), true); v3(v, 32, e.pos); quat(e.rot).forEach((x, k) => v.setFloat32(48 + k * 4, x, true)); v.setFloat32(64, 1, true); v.setFloat32(68, 1, true); v.setInt32(72, -1, true); v.setFloat32(76, e.lod, true); v.setUint32(84, 5, true); v.setUint32(112, 255, true); v.setUint32(116, 255, true); pv.setUint32(i * 8, add(I[5][0], u, 1)[0], true); });
    const list = add(7, p, ents.length), str = s => { const b = te.encode(s + '\0'); return add(16, b, b.length - 1); }, u = new Uint8Array(512), v = dv(u);
    v.setUint32(8, joaat(name), true); v.setUint32(20, 1, true); v3(v, 32, lo.map(x => x - L)); v3(v, 48, hi.map(x => x + L)); v3(v, 64, lo.map(x => x - 20)); v3(v, 80, hi.map(x => x + 20)); ptrs(v, 96, list); ptrs(v, 448, str(name)); ptrs(v, 464, str('FiveM Paradise')); add(I[0][0], u, 1);
  }, YMAP_INFO); return pack(name, m);
}
async function buildYtyp(name, arch) {          // [{name, txd, phys, lod, min, max, centre, radius}]
  const I = YTYP_INFO.s; const m = buildMeta(name, add => { const p = new Uint8Array(arch.length * 8), pv = dv(p); arch.forEach((a, i) => { const u = new Uint8Array(144), v = dv(u), h = joaat(a.name.toLowerCase()); v.setFloat32(8, a.lod, true); v.setUint32(12, a.flags ?? 32, true); v3(v, 32, a.min); v3(v, 48, a.max); v3(v, 64, a.centre); v.setFloat32(80, a.radius, true); v.setFloat32(84, a.lod * .6, true); v.setUint32(88, h, true); if (a.txd) v.setUint32(92, joaat(a.txd.toLowerCase()), true); if (a.phys) v.setUint32(104, h, true); v.setUint32(108, 2, true); v.setUint32(112, h, true); pv.setUint32(i * 8, add(I[1][0], u, 1)[0], true); });
    const list = add(7, p, arch.length), u = new Uint8Array(80), v = dv(u); ptrs(v, 24, list); v.setUint32(40, joaat(name), true); add(I[0][0], u, 1); }, YTYP_INFO); return pack(name, m);
}
async function ydrBounds(blob) { const r = await rscInfo(blob); if (!r) throw new Error('not a valid model'); if (r.ver !== 165) throw new Error(r.ver === 159 ? 'is in GTA V Enhanced format' : 'not a .ydr model'); const u = await Core.bytesOf(await inflate(blob.slice(16), rscSize(r.sys))), v = dv(u), g = o => [0, 4, 8].map(k => v.getFloat32(o + k, true)); return { centre: g(0x20), radius: v.getFloat32(0x2c, true), min: g(0x30), max: g(0x40), bounds: v.getUint32(0xc8, true) !== 0 }; }
return { decode, makeTexture, readYtd, buildYtd, readDds, buildYmap, buildYtyp, ydrBounds, quat };
})();
