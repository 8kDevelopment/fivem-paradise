import { app, BrowserWindow, ipcMain, dialog, session, utilityProcess, Menu, shell } from 'electron';
import fs from 'node:fs'; import fsp from 'node:fs/promises'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'; import link from './link.mjs'; import online from './online.mjs'; import version from './version.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const TEST = process.env.FORGE_TEST_MODELS && !app.isPackaged ? JSON.parse(process.env.FORGE_TEST_MODELS) : null;
const MODELS = TEST || [   // official publishers only. The last value is the file's SHA-256, checked before a model is ever loaded
  ["small", "Qwen2.5-Coder 0.5B", "Alibaba", "Apache 2.0", "Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF", "qwen2.5-coder-0.5b-instruct-q4_k_m.gguf", 491000000, 4, "Fastest. For older PCs, makes more mistakes", "1d9614638d18024d0fbb36575a15f1302a3adf044df10345688ec4f6e1c4ff32"],
  ["standard", "Qwen2.5-Coder 1.5B", "Alibaba", "Apache 2.0", "Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF", "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf", 1120000000, 8, "Good balance of speed and quality for code", "cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046"],
  ["qwen35-4b", "Qwen3.5 4B", "Alibaba", "Apache 2.0", "ggml-org/Qwen3.5-4B-GGUF", "Qwen3.5-4B-Q4_K_M.gguf", 3032091584, 8, "Newer all-round model, strong for its size", "217002fa8008ef4fc6d548353a3aebef055a96e6ff8e0e2c0953ef8254a89c14"],
  ["coder-7b", "Qwen2.5-Coder 7B", "Alibaba", "Apache 2.0", "Qwen/Qwen2.5-Coder-7B-Instruct-GGUF", "qwen2.5-coder-7b-instruct-q4_k_m.gguf", 4683073536, 16, "Better code, noticeably slower", "509287f78cb4d4cf6b3843734733b914b2c158e43e22a7f4bf5e963800894d3c"],
  ["coder-14b", "Qwen2.5-Coder 14B", "Alibaba", "Apache 2.0", "Qwen/Qwen2.5-Coder-14B-Instruct-GGUF", "qwen2.5-coder-14b-instruct-q4_k_m.gguf", 8988110272, 16, "Large code model for strong PCs", "c1e659736d89ac1065fb495330fb824d94001974a4bfa78e7270e43476a8d940"],
  ["qwen3-4b", "Qwen3 4B", "Alibaba", "Apache 2.0", "Qwen/Qwen3-4B-GGUF", "Qwen3-4B-Q4_K_M.gguf", 2497280256, 8, "General questions and explanations", "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5"],
  ["granite-3b", "Granite 4.2 3B", "IBM", "Apache 2.0", "ibm-granite/granite-4.2-3b-GGUF", "granite-4.2-3b-Q4_K_M.gguf", 2244011552, 8, "Small model made for work tasks and code", "e0406663965846ae22a403456eb826ccce5f450840491f71952f18a7cb78e7d5"],
  ["granite-8b", "Granite 4.2 8B", "IBM", "Apache 2.0", "ibm-granite/granite-4.2-8b-GGUF", "granite-4.2-8b-Q4_K_M.gguf", 5347917952, 16, "Larger version of Granite", "16a9369d0805f80b7377d25d87f937a90c05dc04ad79173a52001e42c9aab311"],
  ["ministral-3b", "Ministral 3 3B", "Mistral AI", "Apache 2.0", "mistralai/Ministral-3-3B-Instruct-2512-GGUF", "Ministral-3-3B-Instruct-2512-Q4_K_M.gguf", 2147023008, 8, "Quick, clear writing in many languages", "9ed150d4367e68df0ac8e1540f6ddc65b42d0ee26378329d1ecbca60f93fc5f8"],
  ["ministral-8b", "Ministral 3 8B", "Mistral AI", "Apache 2.0", "mistralai/Ministral-3-8B-Instruct-2512-GGUF", "Ministral-3-8B-Instruct-2512-Q4_K_M.gguf", 5198911904, 16, "Larger version of Ministral", "33e7a72cf5e6e2cfc2f2847075acc013d68bba023e35310cef86b5cf8fdca761"],
  ["smollm3", "SmolLM3 3B", "Hugging Face", "Apache 2.0", "ggml-org/SmolLM3-3B-GGUF", "SmolLM3-Q4_K_M.gguf", 1915305312, 8, "Fully open, training recipe included", "8334b850b7bd46238c16b0c550df2138f0889bf433809008cc17a8b05761863e"],
  ["gemma4", "Gemma 4 E4B", "Google", "Apache 2.0", "ggml-org/gemma-4-E4B-it-GGUF", "gemma-4-E4B-it-Q4_0.gguf", 4590807392, 12, "Good explanations in many languages", "a555b900214b477d8880e7832e0b8925e139b0159640036b09fe472b6f2097f2"],
  ["phi3", "Phi-3 mini", "Microsoft", "MIT", "microsoft/Phi-3-mini-4k-instruct-gguf", "Phi-3-mini-4k-instruct-q4.gguf", 2393231072, 8, "Older, light and steady", "8a83c7fb9049a9b2e92266fa7ad04933bb53aa1e85136b7b30f1b8000ff2edef"],
  ["qwen38-27b", "Qwen3.8 27B", "Alibaba", "Apache 2.0", "ggml-org/Qwen3.8-27B-GGUF", "Qwen3.8-27B-Q4_K_M.gguf", 19403678976, 32, "Strongest coding model here. For powerful PCs", "53c76c79094c8f908c185c12a7b341454be014f18bf43f140c4589890657c8cb"],
  ["qwen3-coder-30b", "Qwen3-Coder 30B", "Alibaba", "Apache 2.0", "ggml-org/Qwen3-Coder-30B-A3B-Instruct-GGUF", "Qwen3-Coder-30B-A3B-Instruct-Q4_K_M.gguf", 17988419552, 32, "Made for code. Uses a small part of itself per word, so it is quick for its size", "f6050b4da22869aa3fb9d94bb3314e9fc5a027d4741c1f97761c387d6b2b2335"],
  ["gemma4-26b", "Gemma 4 26B", "Google", "Apache 2.0", "ggml-org/gemma-4-26B-A4B-it-GGUF", "gemma-4-26B-A4B-it-Q4_0.gguf", 14618145824, 24, "Large but quick, clear explanations", "d208665ab1cd3a69f7a9a4bc59430e8448c8093d9b06334f566ac59d6d504a03"],
  ["devstral", "Devstral Small 24B", "Mistral AI", "Apache 2.0", "mistralai/Devstral-Small-2507_gguf", "Devstral-Small-2507-Q4_K_M.gguf", 14333915904, 24, "Made for working in code projects", "1bcc2b1b7b7ea3168ba2dbe782432c464f2240598bd193930122c41b117c1796"],
  ["qwen3-14b", "Qwen3 14B", "Alibaba", "Apache 2.0", "Qwen/Qwen3-14B-GGUF", "Qwen3-14B-Q4_K_M.gguf", 9001752960, 16, "Careful all-round answers", "500a8806e85ee9c83f3ae08420295592451379b4f8cf2d0f41c15dffeb6b81f0"],
  ["ministral-14b", "Ministral 3 14B", "Mistral AI", "Apache 2.0", "mistralai/Ministral-3-14B-Instruct-2512-GGUF", "Ministral-3-14B-Instruct-2512-Q4_K_M.gguf", 8239593024, 16, "Largest Ministral, many languages", "824e0f3373e69b84f2cae46fdcb9bd1ebc6ab3bfc7acc125d818b7b8178cc613"],
  ["phi4", "Phi-4 14B", "Microsoft", "MIT", "microsoft/phi-4-gguf", "phi-4-Q4_K.gguf", 9053114560, 16, "Good at step-by-step problems", "5652b9be0ea4ae2842130d04fe31bc869fcb99a2b7106c53b4e754a343fd688f"],
  ["nemotron-bolt", "Nemotron 3.5 Bolt E4B", "NVIDIA", "Apache 2.0", "ggml-org/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF", "NVIDIA-Nemotron-3.5-Bolt-E4B-Q8_0.gguf", 8003720576, 16, "High-precision version of a quick model", "0c0a29a1660ce33bb26e41c7967448682776121c6ab149bfc64398a6cb7a972e"],
  ["qwen3-8b", "Qwen3 8B", "Alibaba", "Apache 2.0", "Qwen/Qwen3-8B-GGUF", "Qwen3-8B-Q4_K_M.gguf", 5027783488, 12, "Good middle size for everyday questions", "d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785"],
  ["qwen3-06b", "Qwen3 0.6B", "Alibaba", "Apache 2.0", "ggml-org/Qwen3-0.6B-GGUF", "Qwen3-0.6B-Q8_0.gguf", 804753632, 4, "Tiny. For simple questions on old PCs", "361cc68159042c36ebff7715dc5a2e4612153e88f3e9c9c234820849d6dc9e1d"],
  ["muse-glimmer", "Muse Glimmer 30B", "Meta", "Apache 2.0", "ggml-org/Muse-Glimmer-30B-GGUF", "Muse-Glimmer-30B-Q4_K_M.gguf", 19246215104, 32, "Large general model for powerful PCs", "4d00a51abc32243c6a59253f727d9f6599936367e219f1c9dd5297d63a51b1b0"],
  ["flint", "Flint 1.1", "Recursive", "Apache 2.0", "ggml-org/Flint-v1.1-GGUF", "Flint-v1.1-Q4_K_M.gguf", 23387911136, 48, "Very large general model for powerful PCs", "fc382a81e3be5b848eb2d38e90037ee334ec3f7ffcaaffef2988f858ca09c637"],
  ["gptoss", "gpt-oss 20B", "OpenAI", "Apache 2.0", "ggml-org/gpt-oss-20b-GGUF", "gpt-oss-20b-MXFP4.gguf", 12109566624, 24, "Strong reasoning. Needs a powerful PC", "27cd6c432c7672cb812a92f611cf3ba7bbc35928262bb1e1253ff4ee6ae35901"]
].map(([id, label, maker, licence, repo, file, size, gb, note, sha256]) => ({ id, label, maker, licence, file, size, gb, note, sha256, url: `https://huggingface.co/${repo}/resolve/main/${file}` }));
app.commandLine.appendSwitch('disable-component-update'); app.commandLine.appendSwitch('disable-background-networking');
if (app.isPackaged) app.setPath('userData', path.join(app.getPath('appData'), 'fivem-paradise'));
if (process.platform === 'linux') { const d = path.join(os.homedir(), 'Downloads'); if (app.getPath('downloads') === os.homedir() && fs.existsSync(d)) app.setPath('downloads', d); }   // small desktops do not say where downloads go
if (!app.requestSingleInstanceLock()) app.quit();
let win = null;
const emit = d => { if (win && !win.isDestroyed()) win.webContents.send('ai', d); };
const handle = (ch, f) => ipcMain.handle(ch, (e, ...a) => { if (e.sender !== win?.webContents || e.senderFrame !== win.webContents.mainFrame) throw new Error('blocked'); return f(...a); });
const inside = (root, rel) => { const p = path.resolve(root, String(rel)); if (p !== root && !p.startsWith(root.endsWith(path.sep) ? root : root + path.sep)) throw new Error('path is outside the chosen folder'); return p; };

/* ---- settings ---- */
const cfgPath = () => path.join(app.getPath('userData'), 'settings.json'); let cfg = {};
const saveCfg = () => fsp.writeFile(cfgPath(), JSON.stringify(cfg)).catch(() => { });

/* ---- saving output ---- */
const targets = new Map(); let tid = 0;
handle('save:dir', async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose where to save. Your server\'s resources folder works well', properties: ['openDirectory', 'createDirectory'], defaultPath: cfg.lastDir }); if (r.canceled) return null; cfg.lastDir = r.filePaths[0]; saveCfg(); targets.set(++tid, { root: r.filePaths[0] }); return { id: tid, name: r.filePaths[0] }; });
handle('save:file', async name => { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), path.basename(String(name))), filters: [{ name: 'ZIP file', extensions: ['zip'] }] }); if (r.canceled || !r.filePath) return null; targets.set(++tid, { file: r.filePath }); return { id: tid, name: r.filePath }; });
handle('save:write', async (id, rel, chunk, first) => { const t = targets.get(id); if (!t) throw new Error('no folder chosen'); const p = t.file || inside(t.root, rel); if (first && !t.file) await fsp.mkdir(path.dirname(p), { recursive: true }); await (first ? fsp.writeFile : fsp.appendFile)(p, Buffer.from(chunk)); });
handle('save:end', id => { targets.delete(id); });

const send = (ch, d) => { if (win && !win.isDestroyed()) win.webContents.send(ch, d); };
const linked = link({ handle, win: () => win, cfg: new Proxy({}, { get: (_, k) => cfg[k], set: (_, k, v) => { cfg[k] = v; return true; } }), saveCfg, app, here, send, addTarget: root => { targets.set(++tid, { root }); return { id: tid, name: root }; }, TEST: !app.isPackaged && process.env.FORGE_ENGINE });

/* ---- reading code in any language ---- */
const SKIP = new Set(['node_modules', '.git', '.svn', '.vs', '.idea', '.vscode', 'cache', '__pycache__', 'dist', 'bin', 'obj']);
const BIN = /\.(png|jpe?g|gif|webp|bmp|ico|dds|tga|psd|mp3|ogg|wav|mp4|webm|mov|avi|zip|rar|7z|gz|rpf|oiv|exe|dll|pdb|so|lib|class|jar|pdf|docx?|xlsx?|woff2?|ttf|otf|eot|ydr|ydd|ytd|yft|ybn|ymap|ytyp|ycd|yld|ynv|ynd|ymf|ypt|yed|ymt|awc|rel|gfx|gguf|bin|fxap|db|sqlite)$/i;
const MAX = 2e6, roots = new Map(); let rid = 0;
function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return { text: b.toString('utf16le', 2), enc: 'utf16' };
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { text: b.toString('utf8', 3), enc: 'bom' };
  if (b.subarray(0, 8192).includes(0)) return null;
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), enc: 'utf8' }; } catch { return { text: b.toString('latin1'), enc: 'latin1' }; }
}
const encode = (t, e) => e === 'utf16' ? Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(t, 'utf16le')]) : e === 'bom' ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(t)]) : e === 'latin1' && !/[^\x00-\xff]/.test(t) ? Buffer.from(t, 'latin1') : Buffer.from(t);
handle('code:folder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open a code folder', properties: ['openDirectory'], defaultPath: cfg.codeDir }); if (r.canceled) return null;
  const root = r.filePaths[0], files = [], q = ['']; cfg.codeDir = root; saveCfg();
  while (q.length && files.length < 5000) { const d = q.shift(); let es; try { es = await fsp.readdir(path.join(root, d), { withFileTypes: true }); } catch { continue; }
    for (const e of es.sort((a, b) => a.name.localeCompare(b.name))) { const p = d ? d + '/' + e.name : e.name; if (e.isDirectory()) { if (!SKIP.has(e.name.toLowerCase())) q.push(p); } else if (e.isFile() && !BIN.test(e.name)) { const s = (await fsp.stat(path.join(root, p)).catch(() => null))?.size; if (s && s <= MAX) files.push({ path: p, size: s }); } } }
  roots.set(++rid, { root, allow: new Set(files.map(f => f.path)) }); return { id: rid, name: path.basename(root) || root, files, more: files.length >= 5000 };
});
handle('code:files', async () => { const r = await dialog.showOpenDialog(win, { title: 'Open code files', properties: ['openFile', 'multiSelections'], defaultPath: cfg.codeDir }); if (r.canceled) return null; const root = path.dirname(r.filePaths[0]), files = [];
  for (const p of r.filePaths) { const s = (await fsp.stat(p)).size; if (s <= MAX) files.push({ path: path.basename(p), size: s }); } if (!files.length) throw new Error('Files over 2 MB are too large for the helper'); roots.set(++rid, { root, allow: new Set(files.map(f => f.path)) }); return { id: rid, name: path.basename(root) || root, files }; });
const known = (id, rel) => { const r = roots.get(id); if (!r || !r.allow.has(rel)) throw new Error('file was not opened'); return inside(r.root, rel); };
handle('code:read', async (id, rel) => { const r = decode(await fsp.readFile(known(id, rel))); if (!r) return { error: 'This is not a text file.' }; if (r.text.startsWith('FXAP')) return { error: 'This file is locked by its author.' }; return r; });
handle('code:replace', async (id, rel, text) => { const p = known(id, rel), old = await fsp.readFile(p), enc = decode(old)?.enc || 'utf8'; let b = p + '.bak', n = 1; while (fs.existsSync(b)) b = `${p}.bak${++n}`; await fsp.writeFile(b, old, { flag: 'wx' }); await fsp.writeFile(p, encode(String(text), enc)); return path.basename(b); });
handle('code:saveAs', async (name, text) => { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(cfg.codeDir || app.getPath('documents'), path.basename(String(name))) }); if (r.canceled || !r.filePath) return null; await fsp.writeFile(r.filePath, String(text)); return path.basename(r.filePath); });

/* ---- offline reference lists ---- */
handle('data', async n => { if (!/^[a-z]+$/.test(n)) throw new Error('unknown list'); return JSON.parse(await fsp.readFile(path.join(here, 'data', n + '.json'), 'utf8')); });

/* ---- server status: only runs when the user presses Check ---- */
const getJson = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'FiveM Paradise/' + app.getVersion(), Accept: 'application/json' } }); if (!r.ok) throw Object.assign(new Error('answered with error ' + r.status), { status: r.status }); const t = []; let n = 0; for await (const c of r.body) { n += c.length; if (n > 8e6) throw new Error('sent too much data'); t.push(c); } return JSON.parse(Buffer.concat(t).toString('utf8')); };
handle('net:server', async a => {
  a = String(a).trim().replace(/^(https?:\/\/)?(cfx\.re\/join\/)/i, '');
  if (/^[a-z0-9]{6,8}$/i.test(a)) { for (const b of ['https://frontend.cfx-services.net/api/servers/single/', 'https://servers-frontend.fivem.net/api/servers/single/']) { try { const d = (await getJson(b + a.toLowerCase())).Data; if (!d) continue; return { name: d.hostname, players: d.clients, max: d.sv_maxclients, resources: d.resources?.length ?? 0, build: d.vars?.sv_enforceGameBuild, version: d.server, names: (d.players || []).map(p => p.name) }; } catch (e) { if (e.status === 404) return { error: 'No server uses this join code right now. It may be offline.' }; } } return { offline: true, error: 'The Cfx.re server list did not answer. Try the IP address and port instead.' }; }
  const m = /^(?:https?:\/\/)?([a-z0-9.-]+|\[[0-9a-f:]+\])(?::(\d{1,5}))?\/?$/i.exec(a); if (!m || +m[2] > 65535) return { error: 'Type an address like 127.0.0.1:30120, or a join code.' };
  const base = `http://${m[1]}:${m[2] || 30120}/`, t = Date.now();
  try { const d = await getJson(base + 'dynamic.json'), ms = Date.now() - t, [i, p] = await Promise.all([getJson(base + 'info.json').catch(() => ({})), getJson(base + 'players.json').catch(() => [])]); return { name: d.hostname, players: d.clients, max: d.sv_maxclients, resources: i.resources?.length ?? 'hidden', build: i.vars?.sv_enforceGameBuild, version: i.server, names: Array.isArray(p) ? p.map(x => x.name) : [], ms }; }
  catch { return { offline: true, error: `Nothing answered at ${m[1]}:${m[2] || 30120}. The server may be off, the port may be closed, or the address may be wrong.` }; }
});

/* ---- local AI ---- */
const dir = () => path.join(app.getPath('userData'), 'models'), fileOf = m => path.join(dir(), m.file); let dl = null, ai = null, idle = null, running = false;
const every = () => [...MODELS, ...(cfg.added || [])];
const status = () => { const ram = os.totalmem(), models = every().map(m => ({ id: m.id, label: m.label, size: m.size, gb: m.gb, maker: m.maker, licence: m.licence, note: m.note, added: !!m.added, fits: m.size * 1.15 + 1.2e9 < ram, installed: fs.existsSync(fileOf(m)) })); if (cfg.custom && fs.existsSync(cfg.custom)) models.push({ id: 'custom', label: path.basename(cfg.custom), size: fs.statSync(cfg.custom).size, installed: true, custom: true });
  const active = models.find(m => m.id === cfg.model && m.installed) || models.find(m => m.installed); const o = net.active(); if (o) models.push(o); return { online: net.status(), gpu: cfg.gpu !== false, models, active: o ? o.id : active?.id || null, best: ram > 7.2e9 ? 'standard' : 'small', ram, downloading: dl?.id || null }; };
const net = online({ handle, cfg: () => cfg, saveCfg, app, emit, getJson, status: () => status(), busy: () => running, setBusy: v => { running = v; }, TEST: !app.isPackaged && process.env.FORGE_TEST_NET });
version({ handle, win: () => win, cfg: new Proxy({}, { get: (_, k) => cfg[k], set: (_, k, v) => { cfg[k] = v; return true; } }), saveCfg, app, getJson, emit, busy: () => running || !!dl, TEST: !app.isPackaged && !!process.env.FORGE_TEST_DL });
handle('ai:status', status);
handle('ai:gpu', on => { cfg.gpu = !!on; saveCfg(); kill(); return status(); });
async function download(m) {
  await fsp.mkdir(dir(), { recursive: true }); const part = fileOf(m) + '.part'; let have = (await fsp.stat(part).catch(() => null))?.size || 0;
  const free = await fsp.statfs(dir()).then(s => s.bavail * s.bsize, () => Infinity); if (free < m.size - have + 2e8) throw new Error('Not enough free disk space');
  const ctl = new AbortController(); dl = { id: m.id, ctl };
  try {
    { const h = await fetch(m.url, { method: 'HEAD', redirect: 'manual', signal: ctl.signal }), now = (h.headers.get('x-linked-etag') || '').replace(/^(W\/)?"|"$/g, ''); if (/^[0-9a-f]{64}$/.test(now) && now !== m.sha256) throw new Error('The publisher has changed this file since it was checked, so it was not downloaded. Choose another model'); }
    let r = await fetch(m.url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal: ctl.signal });
    if (r.status === 416) { await fsp.rm(part); have = 0; r = await fetch(m.url, { signal: ctl.signal }); }
    if (!r.ok) throw new Error('The download server answered with error ' + r.status); if (r.status !== 206) have = 0;
    const total = have + (+r.headers.get('content-length') || m.size - have), hash = crypto.createHash('sha256'); if (have) for await (const c of fs.createReadStream(part)) hash.update(c);
    const out = await fsp.open(part, have ? 'a' : 'w'); let last = 0, idleT; const bump = () => { clearTimeout(idleT); idleT = setTimeout(() => ctl.abort(new Error('The connection stopped')), 60000); }; bump();
    try { for await (const c of r.body) { bump(); await out.writeFile(c); hash.update(c); have += c.length; if (Date.now() - last > 200) { last = Date.now(); emit({ type: 'download', id: m.id, have, total }); } } } finally { clearTimeout(idleT); await out.close(); }
    if (hash.digest('hex') !== m.sha256) { await fsp.rm(part, { force: true }); throw new Error('The downloaded file was damaged and has been removed. Please try again'); }
    await fsp.rename(part, fileOf(m)); net.off(); cfg.model = m.id; saveCfg(); return { ok: true };
  } finally { dl = null; }
}
handle('ai:download', async id => { const m = every().find(m => m.id === id); if (!m || dl) return { error: 'A download is already running' }; try { return await download(m); } catch (e) { return e.name === 'AbortError' ? { cancelled: true } : { error: /fetch failed|ENOTFOUND|ECONN/.test(e.message) ? 'No connection to the download server. Check your internet and try again' : e.message }; } });
handle('ai:cancel', () => { dl?.ctl.abort(); });
handle('ai:remove', async id => { kill(); if (id === 'custom') delete cfg.custom; else { if (cfg.added) { const a = cfg.added.find(x => x.id === id); if (a) { await fsp.rm(fileOf(a), { force: true }); await fsp.rm(fileOf(a) + '.part', { force: true }); cfg.added = cfg.added.filter(x => x !== a); } } const m = every().find(m => m.id === id); if (m) { await fsp.rm(fileOf(m), { force: true }); await fsp.rm(fileOf(m) + '.part', { force: true }); } } saveCfg(); return status(); });
/* Other models by Hugging Face link: GGUF only, open licence only, never a file Hugging Face marks as unsafe. */
const OPEN = new Set(['apache-2.0', 'mit', 'bsd-2-clause', 'bsd-3-clause', 'isc', 'cc0-1.0', 'cc-by-4.0', 'cc-by-sa-4.0', 'mpl-2.0', 'unlicense', 'gpl-3.0', 'agpl-3.0', 'lgpl-3.0']);
let found = null;
handle('ai:find', async link => {
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:huggingface\.co|hf\.co)\/([\w.-]+)\/([\w.-]+)(?:\/(?:blob|resolve|tree)\/[^/]+(?:\/(.+?))?)?(?:[?#].*)?$/i.exec(String(link).trim()) || /^([\w.-]+)\/([\w.-]+)()$/.exec(String(link).trim()); if (!m) return { error: 'Paste a Hugging Face model link, for example https://huggingface.co/Qwen/Qwen3-4B-GGUF' };
  const repo = m[1] + '/' + m[2], base = TEST ? process.env.FORGE_TEST_HF : 'https://huggingface.co';
  try {
    const i = await getJson(`${base}/api/models/${repo}`), licence = String(i.cardData?.license || (i.tags || []).find(t => t.startsWith('license:'))?.slice(8) || 'none').toLowerCase();
    if (i.gated) return { error: 'This model needs an account and approval, so the app cannot download it.' }; if (!OPEN.has(licence)) return { error: `This model's licence is "${licence}", which is not an open source licence the app accepts.` };
    const all = (await getJson(`${base}/api/models/${repo}/tree/main?recursive=true&expand=true`)).filter(f => /\.gguf$/i.test(f.path) && f.lfs?.oid), bad = all.filter(f => f.securityFileStatus && /unsafe|suspicious|malicious/i.test(JSON.stringify(f.securityFileStatus.status ?? f.securityFileStatus)));
    const files = all.filter(f => !bad.includes(f) && !/-\d{5}-of-\d{5}|mmproj|^(.*\/)?mtp-|imatrix/i.test(f.path) && /^[0-9a-f]{64}$/.test(f.lfs.oid) && (!m[3] || f.path === decodeURIComponent(m[3]))).map(f => ({ path: f.path, size: f.lfs.size || f.size, sha256: f.lfs.oid })).sort((a, b) => a.size - b.size);
    if (!files.length) return { error: bad.length ? 'Hugging Face marked these files as unsafe, so they were blocked.' : 'No usable GGUF model file found here. Look for a page with GGUF in its name.' };
    const ram = os.totalmem(); found = { repo, licence, files, base }; return { repo, licence, downloads: i.downloads || 0, files: files.slice(0, 40).map(f => ({ path: f.path, size: f.size, fits: f.size * 1.15 + 1.2e9 < ram })) };
  } catch (e) { return { error: e.status === 404 || e.status === 401 ? 'No public model exists at this link.' : 'Hugging Face did not answer. Check your internet and try again.' }; }
});
handle('ai:add', p => { const f = found?.files.find(f => f.path === p); if (!f) return { error: 'Search for the model again' }; const id = 'hf-' + f.sha256.slice(0, 12); if (!every().some(m => m.id === id)) (cfg.added ||= []).push({ id, added: true, label: path.posix.basename(p).replace(/\.gguf$/i, '').slice(0, 70), maker: found.repo.split('/')[0], licence: found.licence, file: id + '.gguf', size: f.size, gb: Math.ceil(f.size * 1.15 / 1e9 + 2), note: 'Added by you from ' + found.repo, sha256: f.sha256, url: `${found.base}/${found.repo}/resolve/main/${p.split('/').map(encodeURIComponent).join('/')}` }); saveCfg(); return { id }; });
handle('ai:use', id => { net.off(); cfg.model = id; saveCfg(); return status(); });
handle('ai:pick', async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose a GGUF model', filters: [{ name: 'GGUF model', extensions: ['gguf'] }], properties: ['openFile'] }); if (!r.canceled) { const f = await fsp.open(r.filePaths[0]), b = Buffer.alloc(4); await f.read(b, 0, 4, 0); await f.close(); if (b.toString() !== 'GGUF') throw new Error('That is not a GGUF model file'); net.off(); cfg.custom = r.filePaths[0]; cfg.model = 'custom'; saveCfg(); } return status(); });
const kill = () => { clearTimeout(idle); if (ai) { ai.kill(); ai = null; } running = false; };
const rest = () => { clearTimeout(idle); idle = setTimeout(() => { if (!running) kill(); }, 600000); };   // free the memory after 10 quiet minutes
let lastQ = null;
handle('ai:ask', q => {
  if (running) return { error: 'Still answering' }; if (net.active()) return net.ask(q); lastQ = q; return askLocal(q);
});
function askLocal(q) {
  const s = status(), m = every().find(m => m.id === s.active), p = m ? fileOf(m) : s.active === 'custom' ? cfg.custom : null; if (!p) return { error: 'Download a model first' };
  if (!ai) { const w = utilityProcess.fork(path.join(here, 'ai.mjs'), [], { serviceName: 'Local AI', stdio: 'ignore' }); ai = w;
    w.on('message', d => { if (d.type === 'done' || d.type === 'error') { running = false; rest(); } if (d.type === 'text') w.said = true; if (d.type === 'gpu') w.gpu = d.name; emit(d); });
    w.on('exit', code => { if (ai === w) { ai = null; if (running) { running = false; if (cfg.gpu !== false && !w.said) { cfg.gpu = false; saveCfg(); emit({ type: 'note', message: 'Your graphics card could not run this model, so the processor is used instead.' }); askLocal(lastQ); return; } emit({ type: 'error', message: 'The AI stopped (code ' + code + '). Your PC may be out of free memory. Close other programs or choose a smaller model' }); } } }); }
  running = true; clearTimeout(idle);
  ai.postMessage({ type: 'ask', model: p, context: os.totalmem() > 7.2e9 ? 8192 : 4096, threads: Math.max(1, Math.min(8, Math.floor(os.cpus().length / 2))), system: String(q.system), prompt: String(q.prompt), history: q.history, maxTokens: Math.min(2048, q.maxTokens || 1024), gpu: cfg.gpu !== false }); return { ok: true };
}
handle('ai:stop', () => { net.stop(); ai?.postMessage({ type: 'stop' }); });

/* ---- window ---- */
function open() {
  win = new BrowserWindow({ width: 1280, height: 840, minWidth: 760, minHeight: 540, show: false, title: 'FiveM Paradise', backgroundColor: '#191718', icon: path.join(here, 'icon.png'), titleBarStyle: 'hidden', titleBarOverlay: { color: '#0c2b31', symbolColor: '#ffffff', height: 38 },
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged } });
  win.once('ready-to-show', () => win.show()); win.on('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\/(github\.com\/(8kDevelopment|esx-framework|qbcore-fivem|streetkings-fivem|TomGrobbe|FiveM-RTS-WarfareTactics|citizenfx|Qbox-project|overextended|ND-Framework|imnotquasar|aicore8|vRP-framework|ImagicTheCat)|huggingface\.co|docs\.fivem\.net|openrouter\.ai|platform\.claude\.com)\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault()); win.loadFile(path.join(here, 'index.html'));
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { kill(); linked.stop(); app.quit(); });
app.whenReady().then(() => {
  try { cfg = JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch { cfg = {}; }
  Menu.setApplicationMenu(process.platform === 'darwin' ? undefined : null);
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_, cb) => cb({ cancel: true }));   // the window itself has no internet access
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setPermissionRequestHandler((_, p, cb) => cb(p === 'clipboard-sanitized-write'));
  open();
});
