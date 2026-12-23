/* Mod converter and clothing builder. Both return a list of output files plus a report. */
const Convert = (() => {
const { ext, base, stem, dirOf, slug, q, xe } = Core;
const STREAM = new Set('ydr ydd ytd yft ybn ymap ytyp ycd yld ynv ynd ymf ypt yed ypdb yfd ywr yvr gfx'.split(' '));
const KNOWN = new Set(`ACTION_TABLE_DEFINITIONS ALTERNATE_VARIATIONS_FILE AMB_PROCEDURAL_BLOOD_FILE AMBIENT_PED_MODEL_SET_FILE AMBIENT_PROP_MODEL_SET_FILE AMBIENT_VEHICLE_MODEL_SET_FILE AUDIO_CURVEDATA AUDIO_DYNAMIXDATA AUDIO_GAMEDATA AUDIO_SOUNDDATA AUDIO_SPEECHDATA AUDIO_SYNTHDATA AUDIO_WAVEPACK CARCOLS_FILE CLIP_SETS_FILE COMBAT_BEHAVIOUR_OVERRIDE_FILE CONDITIONAL_ANIMS_FILE CONTENT_UNLOCKING_META_FILE DLC_ITYP_REQUEST DLC_POP_GROUPS DLC_WEAPON_PICKUPS EVENTS_OVERRIDE_FILE EXPLOSION_INFO_FILE EXPLOSIONFX_FILE EXPRESSION_SETS_FILE GTXD_PARENTING_DATA HANDLING_FILE INTERIOR_PROXY_ORDER_FILE LOADOUTS_FILE MOVE_NETWORK_DEFS NM_TUNING_FILE OVERLAY_INFO_FILE PED_BOUNDS_FILE PED_BRAWLING_STYLE_FILE PED_COMPONENT_SETS_FILE PED_DAMAGE_APPEND_FILE PED_DAMAGE_OVERRIDE_FILE PED_FIRST_PERSON_ALTERNATE_DATA PED_FIRST_PERSON_ASSET_DATA PED_METADATA_FILE PED_OVERLAY_FILE PED_PERCEPTION_FILE PED_PERSONALITY_FILE PED_TASK_DATA_FILE PEDSTREAM_FILE POPSCHED_FILE PTFXASSETINFO_FILE SCALEFORM_DLC_FILE SCENARIO_INFO_FILE SCENARIO_POINTS_FILE SCENARIO_POINTS_OVERRIDE_FILE SCENARIO_POINTS_PSO_FILE SCENARIO_POINTS_OVERRIDE_PSO_FILE SCRIPTFX_FILE SHOP_PED_APPAREL_META_FILE TATTOO_SHOP_DLC_FILE TIMECYCLEMOD_FILE TRAINCONFIGS_FILE TRAINTRACK_FILE VEHICLE_LAYOUTS_FILE VEHICLE_METADATA_FILE VEHICLE_SHOP_DLC_FILE VEHICLE_VARIATION_FILE VEHICLEEXTRAS_FILE VFXVEHICLEINFO_FILE WEAPON_ANIMATIONS_FILE WEAPON_METADATA_FILE WEAPON_SHOP_INFO_METADATA_FILE WEAPONCOMPONENTSINFO_FILE WEAPONINFO_FILE_PATCH WEAPONINFO_FILE ZONEBIND_FILE`.split(' '));
const ROOTS = { CVehicleModelInfo__InitDataList: 'VEHICLE_METADATA_FILE', CHandlingDataMgr: 'HANDLING_FILE', CVehicleModelInfoVariation: 'VEHICLE_VARIATION_FILE', CVehicleModelInfoVarGlobal: 'CARCOLS_FILE', CVehicleMetadataMgr: 'VEHICLE_LAYOUTS_FILE',
  CWeaponInfoBlob: 'WEAPONINFO_FILE', CWeaponComponentInfoBlob: 'WEAPONCOMPONENTSINFO_FILE', CWeaponAnimationsSets: 'WEAPON_ANIMATIONS_FILE', CWeaponModelInfo__InitDataList: 'WEAPON_METADATA_FILE', CPedModelInfo__InitDataList: 'PED_METADATA_FILE', CPedModelInfo__PersonalityDataList: 'PED_PERSONALITY_FILE',
  ShopPedApparel: 'SHOP_PED_APPAREL_META_FILE', SContentUnlocks: 'CONTENT_UNLOCKING_META_FILE', CMapParentTxds: 'GTXD_PARENTING_DATA', CExplosionInfoManager: 'EXPLOSION_INFO_FILE', CPickupDataManager: 'DLC_WEAPON_PICKUPS', CPedInventoryLoadOutManager: 'LOADOUTS_FILE', CPopGroupList: 'DLC_POP_GROUPS',
  FirstPersonAlternateData: 'PED_FIRST_PERSON_ALTERNATE_DATA', PedDecorationCollection: 'PED_OVERLAY_FILE', TattooShopItemArray: 'TATTOO_SHOP_DLC_FILE', CAlternateVariations: 'ALTERNATE_VARIATIONS_FILE', SInteriorOrderData: 'INTERIOR_PROXY_ORDER_FILE', timecycle_modifier_data: 'TIMECYCLEMOD_FILE' };
const ORDER = ['VEHICLE_LAYOUTS_FILE', 'HANDLING_FILE', 'VEHICLE_METADATA_FILE', 'CARCOLS_FILE', 'VEHICLE_VARIATION_FILE', 'WEAPON_ANIMATIONS_FILE', 'WEAPONCOMPONENTSINFO_FILE', 'WEAPONINFO_FILE', 'WEAPON_METADATA_FILE'];
const rank = t => { const i = ORDER.indexOf(t); return i < 0 ? 99 : i; };
const AUDIO = [[/\.dat54\.rel$/, 'AUDIO_SOUNDDATA'], [/\.dat151\.rel$/, 'AUDIO_GAMEDATA'], [/\.dat10\.rel$/, 'AUDIO_SYNTHDATA'], [/\.dat4\.rel$/, 'AUDIO_SPEECHDATA'], [/\.dat15\.rel$/, 'AUDIO_DYNAMIXDATA']];
const GEN9 = { ytd: [5], ydr: [159], ydd: [159], yft: [171] };
const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';

function packOf(f, dev) {
  const s = f.path.split('/'), i = s.map(x => x.toLowerCase()).lastIndexOf('dlc.rpf');
  if (f.dlc && dev.has(f.dlc.path)) return dev.get(f.dlc.path);
  if (i > 0) return slug(s[i - 1].replace(/\.(zip|oiv|rpf)$/i, ''));
  return slug(s.length > 1 ? s[0].replace(/\.(zip|oiv|rpf)$/i, '') : 'mod');
}
const text = async (f, n = Infinity) => Core.td.decode(await Core.readAt(await Core.body(f), 0, Math.min(f.blob.size, n)));

/* Decide what every file is. Sets kind: stream | data | names | visual | water | common | drop */
async function classify(files, notes) {
  const dev = new Map(), types = [];
  for (const f of files) if (base(f.id) === 'setup2.xml' && f.dlc) { const m = /<deviceName>\s*([^<\s]+)/i.exec(await text(f)); if (m) dev.set(f.dlc.path, slug(m[1].replace(/^dlc_?/i, ''))); }
  for (const f of files) if (base(f.id) === 'content.xml') {
    const root = dirOf(f.id), t = await text(f);
    for (const m of t.matchAll(/<Item>(?:(?!<\/Item>)[\s\S])*?<filename>\s*([^<]+?)\s*<\/filename>(?:(?!<\/Item>)[\s\S])*?<fileType>\s*([^<]+?)\s*<\/fileType>/gi))
      if (KNOWN.has(m[2])) types.push([root + '/' + m[1].toLowerCase().replace(/^[^:]*:\/*/, '').replace(/%platform%/g, 'x64').replace(/\\/g, '/'), m[2]]);
  }
  const exact = new Map(types), rel = types.filter(t => /^AUDIO_/.test(t[1]));
  for (const f of files) {
    const x = ext(f.id), b = base(f.id); f.pack = packOf(f, dev); f.kind = 'drop'; f.why = '';
    if (x === 'ymt') { const bl = await Core.body(f), r = await Core.rscInfo(bl), m = Core.td.decode(await Core.readAt(bl, 0, 4)); const t = exact.get(f.id);
      if (t) { f.kind = 'data'; f.type = t; } else if (r || m === 'RBF0') f.kind = 'stream'; else if (/scenario/.test(f.id)) { f.kind = 'data'; f.type = 'SCENARIO_POINTS_OVERRIDE_PSO_FILE'; } else f.why = 'metadata type FiveM has no loader for'; }
    else if (STREAM.has(x)) f.kind = 'stream';
    else if (x === 'awc') { f.kind = 'data'; f.type = 'AUDIO_WAVEPACK'; }
    else if (x === 'rel' || x === 'nametable') { f.kind = 'data'; const a = AUDIO.find(a => a[0].test(b)), t = rel.find(t => f.id.startsWith(t[0]) && /^\d*\.rel$/.test(f.id.slice(t[0].length))); f.type = t ? t[1] : a ? a[1] : ''; if (!f.type && x === 'rel') { f.kind = 'drop'; f.why = 'unknown audio data type'; } }
    else if (x === 'gxt2') f.kind = 'names';
    else if (b === 'visualsettings.dat') f.kind = 'visual';
    else if (b === 'popcycle.dat') { f.kind = 'data'; f.type = 'POPSCHED_FILE'; }
    else if (b === 'setup2.xml' || b === 'content.xml' || b === 'assembly.xml' || b === 'dlclist.xml' || b === 'extratitleupdatedata.meta') f.why = 'single-player installer file, not needed in FiveM';
    else if (b === 'gameconfig.xml') f.why = 'FiveM manages its own game config';
    else if (x === 'meta' || x === 'xml' || x === 'dat') {
      const head = await text(f, 6000), r = /<(?![?!])\s*([A-Za-z_][\w:]*)/.exec(head)?.[1]?.replace(/::/g, '__');
      f.type = exact.get(f.id) || (/<\?xml|</.test(head) ? ROOTS[r] : '');
      if (r === 'WaterData') { f.kind = 'water'; f.type = ''; }
      else if (f.type) f.kind = 'data';
      else if (r === 'CExtraTextMetaFile') f.why = 'names are taken from the text files instead';
      else if (/(^|\/)(common(\.rpf)?|update\.rpf\/common)\/data\//.test('/' + f.id)) { f.kind = 'common'; f.why = 'only loads from a player\'s own game, so choose the player mod pack output for it'; }
      else f.why = 'no FiveM data type matches this file';
    }
    else if (/^(asi|dll|cs|vb|pdb)$/.test(x)) { f.why = 'ScriptHookV code cannot run in FiveM'; f.script = true; }
    else if (x === 'ysc') { f.why = 'compiled Rockstar script, FiveM does not load it'; f.script = true; }
    else if (x === 'lua') { f.why = 'single-player Lua script, needs a manual port'; f.script = true; }
    else if (/^(licen[sc]e|copying|credits?|readme)/i.test(b) && /^(txt|md|)$/.test(x)) { f.kind = 'doc'; }
    else f.why = 'not a game file';
    f.auto = f.kind;
  }
  const code = files.filter(f => f.script); if (code.length) notes.push({ level: 'warn', file: code.slice(0, 3).map(f => base(f.path)).join(', ') + (code.length > 3 ? ` and ${code.length - 3} more` : ''), text: 'is script code. Models, maps and data convert, script logic has to be rewritten as client/server Lua' });
  return files;
}

async function scan(inputs, tick) {
  const r = await Core.expand(inputs, tick); await classify(r.files, r.notes); return r;
}

const myName = () => { try { return (localStorage.getItem('fp-author') || '').trim(); } catch { return ''; } };
const manifest = ({ name, author, version = '1.0.0', desc, map, files = [], data = [], shared = [], client = [], server = [], extra = [] }) => {
  if (author === undefined || author === 'FiveM Paradise') author = myName() || author; // an empty author stays unknown, so mods from others never get the user's name
  const list = (k, a) => a.length ? `\n${k} {\n${a.map(x => `    ${q(x)},`).join('\n')}\n}\n` : '';
  return `fx_version 'cerulean'\ngame 'gta5'\n\nname ${q(name)}\nauthor ${q(author || 'unknown')}\ndescription ${q(desc || name)}\nversion ${q(version)}\n${map ? "\nthis_is_a_map 'yes'\n" : ''}${extra.map(x => x + '\n').join('')}${list('files', files)}${data.length ? '\n' + data.map(([t, f]) => `data_file ${q(t)} ${q(f)}`).join('\n') + '\n' : ''}${list('shared_scripts', shared)}${list('client_scripts', client)}${list('server_scripts', server)}`;
};
const T = s => new Blob([s]);
const luaStr = s => '"' + s.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n').replace(/[\r\x00-\x08\x0b-\x1f]/g, '') + '"';

/* run: async (jobs, fn) pool runner */
async function toServer(files, notes, opt, run, tick) {
  const stats = { dup: 0, dupBytes: 0, texBefore: 0, texAfter: 0, texFiles: 0 }, groups = new Map();
  for (const f of files) if (f.kind !== 'drop' && f.kind !== 'common') { const k = opt.split ? f.pack : ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  const all = [...groups.values()].flat(); let done = 0; const seenRes = new Set();
  await run(all, async (f, job) => { const b = await Core.body(f); f.done = await job('processFile', { blob: b, name: base(f.path), maxTex: f.kind === 'stream' ? opt.maxTex : 0 }); f.out = f.done.blob || b; if (f.done.tex) { stats.texFiles++; stats.texBefore += f.done.tex.before; stats.texAfter += f.done.tex.after; } if (f.done.warn) notes.push({ level: 'warn', file: base(f.path), text: f.done.warn }); tick(++done, all.length); });
  const out = [], resources = [];
  for (const [k, list] of groups) {
    let name = opt.split && groups.size > 1 ? slug(k) : slug(opt.name); while (seenRes.has(name)) name += '_2'; seenRes.add(name);
    const packs = new Set(list.map(f => f.pack)), multi = packs.size > 1, streamN = new Map(), files_ = [], data = [], client = [], textLines = new Map(), dataN = new Map(); let map = false, nStream = 0, bytes = 0;
    const put = (p, blob, crc) => { out.push({ path: name + '/' + p, blob, crc }); bytes += blob.size; };
    const texts = list.filter(f => f.kind === 'names'), eng = texts.filter(f => /american/.test(f.id));
    for (const f of eng.length ? eng : texts) for (const [h, s] of await Core.readGxt2(f.blob)) textLines.set(h, s);
    const visuals = [];
    for (const f of list) {
      let b = base(f.path); const x = ext(b);
      if (f.kind === 'stream') {
        if (x === 'ymf' && multi || b.toLowerCase() === '_manifest.ymf') b = `${f.pack}_${stem(b).replace(/^_/, '')}.ymf`;
        const g9 = GEN9[x]?.includes(f.done.rsc?.ver), folder = g9 ? 'stream_enhanced' : 'stream', key = folder + b.toLowerCase(), prev = streamN.get(key);
        if (prev) { if (prev.done.crc === f.done.crc && prev.out.size === f.out.size) { stats.dup++; stats.dupBytes += f.out.size; } else notes.push({ level: 'warn', file: b, text: `exists twice with different content. Kept ${prev.path}, skipped ${f.path}` }); continue; }
        streamN.set(key, f); f.final = b; nStream++;
        const r = f.done.rsc;
        if (!r && x !== 'ymt' && x !== 'ymf' && x !== 'gfx') notes.push({ level: 'error', file: b, text: 'is not a valid game resource (damaged, encrypted or locked by its author)' });
        if (r && GEN9[x]?.includes(r.ver)) notes.push({ level: 'warn', file: b, text: 'is in GTA V Enhanced format. It was put in stream_enhanced, which only loads on FiveM for GTAV Enhanced. Regular FiveM needs the Legacy version of this mod' });
        if (r) for (const [n, w] of [[Core.rscSize(r.gfx), 'graphics'], [Core.rscSize(r.sys), 'system']]) if (n > 16777216) notes.push({ level: n > 50331648 ? 'error' : 'warn', file: b, text: `needs ${mb(n)} of ${w} memory. ${n > 50331648 ? 'This size causes missing models and textures' : 'FiveM warns above 16 MB'}` });
        put(`${folder}/${opt.split || !multi ? '' : f.pack + '/'}${b}`, f.out, f.done.crc);
        if (x === 'ymap' || x === 'ybn' || x === 'ytyp') map = true;
        if (x === 'ytyp') { const p = `${folder}/${opt.split || !multi ? '' : f.pack + '/'}${b}`; files_.push(p); data.push(['DLC_ITYP_REQUEST', p]); }
      } else if (f.kind === 'data') {
        let p;
        if (f.type === 'AUDIO_WAVEPACK') { const d = slug(base(dirOf(f.path)).replace(/\.rpf$/i, ''), 'sfx'); p = `audio/sfx/${d}/${b.toLowerCase()}`; if (!data.some(e => e[1] === 'audio/sfx/' + d)) data.push(['AUDIO_WAVEPACK', 'audio/sfx/' + d]); }
        else if (x === 'rel' || x === 'nametable') { p = `audio/${b.toLowerCase()}`; }
        else p = `data/${multi ? f.pack + '/' : ''}${b.toLowerCase()}`;
        const prev = dataN.get(p); if (prev) { if (prev.done.crc === f.done.crc) { stats.dup++; stats.dupBytes += f.out.size; continue; } const n = p.lastIndexOf('.'); let i = 2; while (dataN.has(p.slice(0, n) + '_' + i + p.slice(n))) i++; if (f.type === 'AUDIO_WAVEPACK' || x === 'rel') { notes.push({ level: 'warn', file: b, text: 'audio file exists twice with different content, kept the first' }); continue; } p = p.slice(0, n) + '_' + i + p.slice(n); }
        dataN.set(p, f); put(p, f.out, f.done.crc); files_.push(p);
        if (x === 'rel') data.push([f.type, p.replace(/\d+\.rel$/, '')]); else if (x !== 'nametable' && f.type !== 'AUDIO_WAVEPACK') data.push([f.type, p]);
      } else if (f.kind === 'visual') { if (visuals.length) continue; visuals.push(1); put('data/visualsettings.dat', f.out, f.done.crc); files_.push('data/visualsettings.dat'); }
      else if (f.kind === 'water') { if (dataN.has('water')) continue; dataN.set('water', f); put('data/water.xml', f.out, f.done.crc); files_.push('data/water.xml'); }
      else if (f.kind === 'doc') { const p = `docs/${multi ? f.pack + '_' : ''}${b}`; if (!dataN.has(p)) { dataN.set(p, f); put(p, f.out, f.done.crc); } }
    }
    let lua = '';
    if (textLines.size) lua += `-- display names\nfor hash, label in pairs({\n${[...textLines].map(([h, s]) => `    [0x${h.toString(16).toUpperCase().padStart(8, '0')}] = ${luaStr(s)},`).join('\n')}\n}) do\n    AddTextEntryByHash(hash, label)\nend\n`;
    if (visuals.length) lua += `\n-- visualsettings.dat, applied once at start\ndo\n    local raw = LoadResourceFile(GetCurrentResourceName(), 'data/visualsettings.dat') or ''\n    for line in raw:gmatch('[^\\r\\n]+') do\n        local key, value = line:match('^%s*([%w_%.]+)%s+(%-?[%d%.]+)')\n        value = tonumber(value)\n        if key and value then SetVisualSettingFloat(key, value + 0.0) end\n    end\nend\n`;
    if (dataN.has('water')) lua += `\n-- custom water\nLoadWaterFromPath(GetCurrentResourceName(), 'data/water.xml')\nAddEventHandler('onClientResourceStop', function(name)\n    if name == GetCurrentResourceName() then ResetWater() end\nend)\n`;
    if (lua) { put('client.lua', T(lua)); client.push('client.lua'); }
    if (!nStream && !data.length && !lua) { for (let i = out.length; i--;) if (out[i].path.startsWith(name + '/')) out.splice(i, 1); continue; }
    data.sort((a, b) => rank(a[0]) - rank(b[0]));
    put('fxmanifest.lua', T(manifest({ name, author: opt.author, desc: 'Converted for FiveM', map, files: files_, data, client })));
    resources.push({ name, stream: nStream, data: data.length, bytes });
  }
  for (const f of files) if (f.kind === 'common') notes.push({ level: 'info', file: base(f.path), text: f.why });
  return { files: out, resources, stats, notes };
}

/* A .rpf for the player's own FiveM "mods" folder. */
async function toClient(files, archives, notes, opt, run, tick) {
  const stats = { dup: 0, dupBytes: 0, texBefore: 0, texAfter: 0, texFiles: 0 }, name = slug(opt.name), inner = [], adds = [], seen = new Map();
  const dlcs = archives.filter(a => a.dlc && !archives.some(b => b.dlc && b !== a && a.path.startsWith(b.path + '/')) && files.some(f => f.dlc === a && f.kind !== 'drop'));
  const X = p => xe(p.replace(/\//g, '\\'));
  dlcs.forEach((a, i) => { const n = files.find(f => f.dlc === a).pack; inner.push({ path: `content/dlc${i}/dlc.rpf`, blob: a.blob }); adds.push(`    <add source="${X(`dlc${i}/dlc.rpf`)}">${X(`update/x64/dlcpacks/${n}/dlc.rpf`)}</add>`); });
  const loose = files.filter(f => !f.dlc && f.kind !== 'drop' && f.kind !== 'doc'); let done = 0;
  await run(loose, async (f, job) => { const b = await Core.body(f); f.done = await job('processFile', { blob: b, name: base(f.path), maxTex: f.kind === 'stream' ? opt.maxTex : 0 }); f.out = f.done.blob || b; if (f.done.tex) { stats.texFiles++; stats.texBefore += f.done.tex.before; stats.texAfter += f.done.tex.after; } tick(++done, loose.length); });
  const st = []; let common = 0;
  for (const f of loose) {
    let b = base(f.path).toLowerCase();
    if (f.kind === 'stream') {
      if (b === '_manifest.ymf') b = `${f.pack}_manifest.ymf`;
      const p = seen.get(b); if (p) { if (p.done.crc === f.done.crc) { stats.dup++; stats.dupBytes += f.out.size; } else notes.push({ level: 'warn', file: b, text: `exists twice with different content. Kept ${p.path}` }); continue; }
      if (f.done.rsc && f.out.size >= 0xffffff) { notes.push({ level: 'error', file: b, text: 'is over 16 MB compressed, which FiveM cannot read from a mods pack. Lower the texture limit or use a server resource' }); continue; }
      if (GEN9[ext(b)]?.includes(f.done.rsc?.ver)) notes.push({ level: 'error', file: b, text: 'is in GTA V Enhanced format. Regular FiveM needs the Legacy version of this mod' });
      seen.set(b, f); st.push({ path: b, blob: f.out, rsc: f.done.rsc });
    } else {
      const m = /(?:^|\/)common(?:\.rpf)?\/(data\/.+)$/.exec(f.id), p = m ? m[1] : { visual: 'data/visualsettings.dat', water: 'data/levels/gta5/water.xml' }[f.kind];
      if (!p) { notes.push({ level: 'warn', file: b, text: 'its place in the game is unknown because it was not inside a common/data folder, so it was left out' }); continue; }
      if (/^data\/(gameconfig\.xml|ai\/(scenarios|conditionalanims)\.meta)$/.test(p) || inner.some(i => i.path === 'content/common/' + p)) continue;
      inner.push({ path: 'content/common/' + p, blob: f.out }); common++;
      adds.push(`    <archive path="common.rpf" createIfNotExist="False" type="RPF7">\n      <add source="${X('common/' + p)}">${X(p)}</add>\n    </archive>`);
    }
  }
  let cur = [], nb = 0, sz = 0, idx = 0; const flush = () => { if (!cur.length) return; const n = `stream${idx++}.rpf`; inner.push({ path: 'content/' + n, blob: Core.writeRpf(cur) }); adds.push(`    <archive path="update\\update.rpf" createIfNotExist="False" type="RPF7">\n      <add source="${n}">x64\\${name}_${n}</add>\n    </archive>`); cur = []; nb = sz = 0; };
  for (const s of st) { if (nb + s.path.length > 60000 || sz + s.blob.size > 1.9e9) flush(); cur.push(s); nb += s.path.length + 1; sz += s.blob.size + 512; } flush();
  if (!adds.length) return { files: [], resources: [], stats, notes };
  const g = [...'0123456789abcdef0123456789abcdef'].map((_, i) => (Core.joaat(name + ':' + i) & 15).toString(16)).join('').toUpperCase().replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
  const esc = s => xe(s) || 'unknown';
  inner.push({ path: 'assembly.xml', blob: T(`<?xml version="1.0" encoding="UTF-8"?>\n<package version="2.1" id="{${g}}" target="Five">\n  <metadata>\n    <name>${esc(opt.name)}</name>\n    <version>\n      <major>1</major>\n      <minor>0</minor>\n    </version>\n    <author>\n      <displayName>${esc(opt.author)}</displayName>\n    </author>\n    <description>${esc(opt.name)}</description>\n  </metadata>\n  <content>\n${adds.join('\n')}\n  </content>\n</package>\n`) });
  const rpf = Core.writeRpf(inner), crc = await Core.crcBlob(rpf);
  const names = files.filter(f => f.kind === 'names' && !f.dlc).length; if (names) notes.push({ level: 'info', file: 'text files', text: 'display names are only added in server resources' });
  return { files: [{ path: `${name}.rpf`, blob: rpf, crc }], resources: [{ name: `${name}.rpf`, stream: st.length, data: common + dlcs.length, bytes: rpf.size }], stats, notes };
}

/* ---------- clothing ---------- */
const COMP = ['head', 'berd', 'hair', 'uppr', 'lowr', 'hand', 'feet', 'teef', 'accs', 'task', 'decl', 'jbib'];
const COMP_LABEL = ['Head', 'Mask', 'Hair', 'Arms and gloves', 'Legs', 'Bags and parachutes', 'Shoes', 'Accessories', 'Undershirt', 'Body armour', 'Decals', 'Tops'];
const PROP = ['p_head', 'p_eyes', 'p_ears', 'p_mouth', 'p_lhand', 'p_rhand', 'p_lwrist', 'p_rwrist', 'p_hip', 'p_lfoot', 'p_rfoot', 'p_ph_l_hand', 'p_ph_r_hand'];
const PROP_LABEL = ['Hats', 'Glasses', 'Ears', 'Mouth', 'Left hand', 'Right hand', 'Watches', 'Bracelets', 'Hip', 'Left foot', 'Right foot', 'Left held item', 'Right held item'];
const NAMES = [...COMP, ...PROP], RACES = 'uni|whi|bla|chi|lat|ara|bal|jam|kor|ita|pak';
const reY = new RegExp(`^(?:.*\\^)?(${NAMES.join('|')})_(\\d{1,3})(?:_([ur]))?(_1)?$`), reT = new RegExp(`^(?:.*\\^)?(${NAMES.join('|')})_diff_(\\d{1,3})_([a-z])(?:_(${RACES}))?$`);
function findClothes(files) {
  const items = [], tex = [], loose = [], by = new Map();
  for (const f of files) {
    const x = ext(f.id); if (x !== 'ydd' && x !== 'ytd' && x !== 'yld') continue;
    const n = stem(f.id), g = /mp_f_|female|(^|[\/_ -])(women|woman|girl)/.test(f.id) ? 'f' : 'm', scope = dirOf(f.id) + '|' + (n.includes('^') ? n.split('^')[0].replace(/_p(?=_|$)/, '') : '') + '|' + g;
    if (x === 'ytd') { const m = reT.exec(n); m ? tex.push({ f, scope, g, t: NAMES.indexOf(m[1]), n: +m[2], l: m[3], race: m[4] && m[4] !== 'uni' }) : loose.push(f); continue; }
    const m = reY.exec(n), key = m && scope + m[1] + +m[2];
    if (x === 'yld') { if (m && by.has(key)) by.get(key).cloth = f; else loose.push(f); continue; }
    if (m && m[4] && by.has(key)) { by.get(key).alt = f; continue; }
    const t = m ? NAMES.indexOf(m[1]) : 11, it = { ydd: f, g, t, num: m ? +m[2] : 0, race: m?.[3] === 'r', tex: [], scope, named: !!m, heels: 0, hair: 0, on: true, label: stem(f.path) };
    items.push(it); if (m) by.set(key, it);
  }
  for (const f of loose.filter(f => ext(f.id) === 'yld')) { const m = reY.exec(stem(f.id)); if (m) { const it = items.find(i => i.t === NAMES.indexOf(m[1]) && i.num === +m[2] && dirOf(i.ydd.id) === dirOf(f.id)); if (it) it.cloth = f; } }
  for (const t of tex.sort((a, b) => a.l < b.l ? -1 : 1)) {
    const it = by.get(t.scope + NAMES[t.t] + t.n) || items.find(i => i.named && i.t === t.t && i.num === t.n && i.g === t.g);
    if (!it) loose.push(t.f); else { if (it.race && it.tex.some(e => e.l === t.l)) continue; it.tex.push(t); if (t.race) it.race = true; }
  }
  for (const f of loose.filter(f => ext(f.id) === 'ytd')) {
    const same = items.filter(i => dirOf(i.ydd.id) === dirOf(f.id)), s = stem(f.id), it = same.filter(i => s.startsWith(stem(i.ydd.id))).sort((a, b) => b.ydd.id.length - a.ydd.id.length)[0] || (same.length === 1 ? same[0] : null);
    if (it) it.tex.push({ f, l: '' });
  }
  const rk = i => (i.g === 'm' ? 0 : 1) * 1e6 + i.t * 1e4 + i.num; items.sort((a, b) => rk(a) - rk(b));
  return items;
}
const L = i => String.fromCharCode(97 + i), N3 = n => String(n).padStart(3, '0');
async function buildClothes(items, opt, run, tick) {
  const notes = [], out = [], files_ = [], data = [], fp = [], pack0 = slug(opt.name), stats = { dup: 0, dupBytes: 0, texBefore: 0, texAfter: 0, texFiles: 0 }, jobs = [], summary = [];
  const put = (path, blob, crc) => out.push({ path: pack0 + '/' + path, blob, crc }), job = (f, path) => jobs.push({ f, path });
  items = items.filter(i => i.on);
  for (const i of items) { if (!i.tex.length) notes.push({ level: 'error', file: i.label, text: 'has no texture, so it was skipped. Name textures like jbib_diff_000_a_uni.ytd or put them beside the model' }); if (i.tex.length > 26) notes.push({ level: 'warn', file: i.label, text: 'has more than 26 textures, only the first 26 are used' }); }
  items = items.filter(i => i.tex.length);
  for (const g of ['m', 'f']) {
    const ped = `mp_${g}_freemode_01`, mine = items.filter(i => i.g === g); if (!mine.length) continue;
    if (opt.mode === 'replace') {
      const used = new Set();
      for (const i of mine) { const k = i.t + ':' + i.num; if (used.has(k)) { notes.push({ level: 'warn', file: i.label, text: `two items use ${NAMES[i.t]} slot ${i.num}, kept the first` }); continue; } used.add(k);
        const pr = i.t > 11, pre = `stream/${ped}${pr ? '_p' : ''}^${NAMES[i.t]}_`; job(i.ydd, `${pre}${N3(i.num)}${pr ? '' : i.race ? '_r' : '_u'}.ydd`);
        i.tex.slice(0, 26).forEach((t, n) => job(t.f, `${pre}diff_${N3(i.num)}_${L(n)}${pr ? '' : i.race ? '_whi' : '_uni'}.ytd`)); if (i.cloth) job(i.cloth, `${pre}${N3(i.num)}${i.race ? '_r' : '_u'}.yld`);
        summary.push([ped, NAMES[i.t], i.num, i.tex.length, i.label]); }
      continue;
    }
    const per = new Map(), packs = []; for (const i of mine) { const n = per.get(i.t) || 0; per.set(i.t, n + 1); const p = n >> 7; (packs[p] ||= []).push(Object.assign(i, { no: n & 127 })); }
    for (let p = 0; p < packs.length; p++) {
      const pack = pack0 + (p ? '_' + (p + 1) : ''), list = packs[p], full = `${ped}_${pack}`;
      const desc = list.map(i => ({ prop: i.t > 11, type: i.t > 11 ? i.t - 12 : i.t, textures: Math.min(26, i.tex.length), race: i.race, heels: i.heels, hairScale: i.hair, alt: !!i.alt, cloth: !!i.cloth }));
      put(`stream/${full}.ymt`, await Core.pedYmt(pack, desc));
      const heels = list.filter(i => i.t === 6 && i.heels), hats = list.filter(i => i.t === 12 && i.hair), cm = `mp_creaturemetadata_${g}_${pack}`;
      if (heels.length || hats.length) put(`stream/${cm}.ymt`, Core.creatureMeta(heels.map(i => i.no), hats.map(i => i.no)));
      put(`${full}.meta`, T(`<?xml version="1.0" encoding="UTF-8"?>\n<ShopPedApparel>\n  <pedName>${ped}</pedName>\n  <dlcName>${pack}</dlcName>\n  <fullDlcName>${full}</fullDlcName>\n  <eCharacter>${g === 'm' ? 'SCR_CHAR_MULTIPLAYER' : 'SCR_CHAR_MULTIPLAYER_F'}</eCharacter>\n  <creatureMetaData>${heels.length || hats.length ? cm : ''}</creatureMetaData>\n  <pedOutfits>\n  </pedOutfits>\n  <pedComponents>\n  </pedComponents>\n  <pedProps>\n  </pedProps>\n</ShopPedApparel>\n`));
      files_.push(`${full}.meta`); data.push(['SHOP_PED_APPAREL_META_FILE', `${full}.meta`]);
      for (const i of list) { const pr = i.t > 11, tag = `${ped}${pr ? '_p' : ''}_${pack}`, pre = `stream/${tag}^${NAMES[i.t]}_`, nm = `${N3(i.no)}${pr ? '' : i.race ? '_r' : '_u'}`;
        job(i.ydd, `${pre}${nm}.ydd`); if (i.cloth) job(i.cloth, `${pre}${nm}.yld`); if (i.alt) { job(i.alt, `${pre}${nm}_1.ydd`); fp.push(`${tag}/${NAMES[i.t]}_${nm}`); }
        i.tex.slice(0, 26).forEach((t, n) => job(t.f, `${pre}diff_${N3(i.no)}_${L(n)}${pr ? '' : i.race ? '_whi' : '_uni'}.ytd`));
        summary.push([full, NAMES[i.t], i.no, Math.min(26, i.tex.length), i.label]); }
    }
  }
  if (!jobs.length) return { files: [], resources: [], stats, notes };
  let done = 0;
  await run(jobs, async (j, call) => { const b = await Core.body(j.f), r = await call('processFile', { blob: b, name: j.path, maxTex: opt.maxTex }); if (r.tex) { stats.texFiles++; stats.texBefore += r.tex.before; stats.texAfter += r.tex.after; }
    const n = base(j.f.path); if (!r.rsc) notes.push({ level: 'error', file: n, text: 'is not a valid game resource (damaged, encrypted or locked by its author)' }); else { if (GEN9[ext(j.path)]?.includes(r.rsc.ver)) notes.push({ level: 'error', file: n, text: 'is in GTA V Enhanced format. Regular FiveM needs the Legacy version' }); const s = Core.rscSize(r.rsc.gfx); if (s > 16777216) notes.push({ level: 'warn', file: n, text: `needs ${mb(s)} of graphics memory` }); }
    put(j.path, r.blob || b, r.crc); tick(++done, jobs.length); });
  if (fp.length) { put('first_person_alternates.meta', T(`<?xml version="1.0" encoding="UTF-8"?>\n<FirstPersonAlternateData>\n  <alternates>\n${fp.map(a => `    <Item>\n      <assetName>${a}</assetName>\n      <alternate value="1" />\n    </Item>\n`).join('')}  </alternates>\n</FirstPersonAlternateData>\n`)); files_.push('first_person_alternates.meta'); data.push(['PED_FIRST_PERSON_ALTERNATE_DATA', 'first_person_alternates.meta']); }
  put('fxmanifest.lua', T(manifest({ name: pack0, author: opt.author, desc: 'Clothing pack', files: files_, data })));
  put('docs/clothing_list.csv', T('pack,slot,number,textures,source file\n' + summary.map(r => r.map(c => /[",\n]/.test(c) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(',')).join('\n') + '\n'));
  out.sort((a, b) => a.path < b.path ? -1 : 1);
  return { files: out, resources: [{ name: pack0, stream: jobs.length, data: data.length, bytes: out.reduce((a, f) => a + f.blob.size, 0) }], stats, notes };
}
async function seal(files) { for (const f of files) if (f.crc === undefined) f.crc = await Core.crcBlob(f.blob); return files; }
const myLink = () => { try { return (localStorage.getItem('fp-link') || '').trim(); } catch { return ''; } };
return { myName, myLink, STREAM, scan, toServer, toClient, manifest, findClothes, buildClothes, seal, COMP, COMP_LABEL, PROP, PROP_LABEL, NAMES, GEN9, mb, T };
})();
