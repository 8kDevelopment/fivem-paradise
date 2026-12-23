/* Database design: reads .sql files, writes create and change scripts, and makes Lua functions for each table */
const SqlTool = (() => {
  const TYPES = ['INT', 'BIGINT', 'TINYINT', 'SMALLINT', 'DECIMAL', 'FLOAT', 'DOUBLE', 'BOOLEAN', 'VARCHAR', 'CHAR', 'TEXT', 'MEDIUMTEXT', 'LONGTEXT', 'JSON', 'DATE', 'DATETIME', 'TIMESTAMP', 'TIME', 'ENUM'], LEN = { VARCHAR: '50', CHAR: '10', DECIMAL: '10,2', ENUM: "'a','b'" }, NUM = /^(INT|BIGINT|TINYINT|SMALLINT|DECIMAL|FLOAT|DOUBLE|BOOLEAN|MEDIUMINT)$/;
  const id = s => '`' + String(s).replace(/`/g, '') + '`', str = v => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? '1' : '0') : "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\0/g, '') + "'";
  const col = (name, type, o = {}) => ({ name, type, len: '', unsigned: false, nul: false, def: '', ai: false, pk: false, uniq: false, idx: false, fk: '', del: 'CASCADE', ...o });
  function lex(s) { const T = []; let i = 0; while (i < s.length) { const c = s[i]; if (/\s/.test(c)) { i++; continue; } if (c === '#' || s.startsWith('-- ', i) || s.startsWith('--\n', i) || s.startsWith('--\r', i)) { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e; continue; } if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i); i = e < 0 ? s.length : e + 2; continue; }
      if (c === '`') { const e = s.indexOf('`', i + 1); if (e < 0) throw new Error('A name is missing its closing `.'); T.push({ k: 'id', v: s.slice(i + 1, e) }); i = e + 1; continue; } if (c === "'" || c === '"') { let v = '', j = i + 1; for (; ;) { if (j >= s.length) throw new Error('A text in the SQL file is never closed.'); if (s[j] === '\\') { v += { n: '\n', r: '\r', t: '\t', 0: '\0' }[s[j + 1]] ?? s[j + 1]; j += 2; continue; } if (s[j] === c) { if (s[j + 1] === c) { v += c; j += 2; continue; } break; } v += s[j++]; } T.push({ k: 'str', v }); i = j + 1; continue; }
      const bit = /^b'[01]*'/i.exec(s.slice(i, i + 80)); if (bit) { T.push({ k: 'w', v: bit[0] }); i += bit[0].length; continue; }
      const m = /^(-?\d+(?:\.\d+)?(?![\w])|[A-Za-z_@$][\w$@]*|[^\s])/.exec(s.slice(i, i + 200)); T.push({ k: /^-?\d/.test(m[0]) ? 'num' : /^[A-Za-z_@$]/.test(m[0]) ? 'w' : m[0], v: m[0] }); i += m[0].length; } return T; }
  function parse(sql) { const T = lex(sql), tables = [], skipped = []; let p = 0, cn = ''; const up = (o = 0) => T[p + o]?.k === 'w' ? T[p + o].v.toUpperCase() : T[p + o]?.k, name = () => { let n = T[p++]?.v; if (T[p]?.k === '.') { p++; n = T[p++].v; } return n; }, find = n => tables.find(t => t.name.toLowerCase() === String(n).toLowerCase()), names = () => { const o = []; if (T[p]?.k !== '(') return o; p++; while (T[p] && T[p].k !== ')') { if (T[p].k === 'id' || T[p].k === 'w') { const v = T[p]; if (!(v.k === 'w' && /^(ASC|DESC)$/i.test(v.v))) o.push(v.v); } if (T[p].k === '(') while (T[p] && T[p].k !== ')') p++; p++; } p++; return o; }, end = () => { while (T[p] && T[p].k !== ';') p++; p++; };
    const key = (t, c, cons) => { const k = up(); if (k === 'PRIMARY') { p += 2; if (T[p]?.k === 'w' && /USING/i.test(T[p].v)) p += 2; const n = names(); for (const x of t.cols) if (n.includes(x.name)) { x.pk = true; x.nul = false; } } else if (k === 'UNIQUE' || k === 'KEY' || k === 'INDEX' || k === 'FULLTEXT' || k === 'SPATIAL') { p++; while (/^(KEY|INDEX)$/.test(up())) p++; let nm = ''; if (T[p]?.k !== '(' ) nm = T[p++].v; if (/USING/i.test(T[p]?.v)) p += 2; const n = names(); if (/USING/i.test(T[p]?.v)) p += 2; if (n.length === 1) { const x = t.cols.find(c => c.name === n[0]); if (x) x[k === 'UNIQUE' ? 'uniq' : 'idx'] = true; } else (t.keys ||= []).push({ name: nm, uniq: k === 'UNIQUE', cols: n }); } else if (k === 'FOREIGN') { p += 2; if (T[p]?.k !== '(') p++; const n = names(); p++; const ref = name(), rc = names(); let del = 'RESTRICT'; while (/^ON$/.test(up())) { p++; const w = up(); p++; let a = up(); p++; if (a === 'SET' || a === 'NO') { a += ' ' + up(); p++; } if (w === 'DELETE') del = a; } const x = t.cols.find(c => c.name === n[0]); if (x && n.length === 1) { x.fk = ref + '.' + rc[0]; x.del = del; x.fkn = cn; } } else return false; return true; };
    const column = () => { const c = col(T[p++].v, ''); let ty = up(); p++; if (ty === 'INTEGER') ty = 'INT'; if (ty === 'BOOL') ty = 'BOOLEAN'; c.type = ty; if (T[p]?.k === '(') { p++; const a = []; while (T[p] && T[p].k !== ')') { a.push(T[p].k === 'str' ? str(T[p].v) : T[p].v); p++; } p++; c.len = a.join(''); if (/INT$/.test(ty)) c.len = ty === 'TINYINT' && c.len === '1' ? '1' : ''; } c.nul = true;
      while (T[p] && T[p].k !== ',' && T[p].k !== ')' && T[p].k !== ';') { const w = up(); if (w === 'UNSIGNED') c.unsigned = true; else if (w === 'NOT' && up(1) === 'NULL') { c.nul = false; p++; } else if (w === 'AUTO_INCREMENT') { c.ai = true; } else if (w === 'PRIMARY') { c.pk = true; c.nul = false; p++; } else if (w === 'UNIQUE') { c.uniq = true; if (up(1) === 'KEY') p++; } else if (w === 'DEFAULT') { p++; const v = T[p]; if (v.k === 'str') c.def = v.v === '' ? "''" : v.v; else if (v.k === '(') { let d = 0, o = ''; do { if (T[p].k === '(') d++; if (T[p].k === ')') d--; o += T[p].k === 'str' ? str(T[p].v) : T[p].v; p++; } while (d && T[p]); p--; c.def = o; } else if (/^null$/i.test(v.v)) c.def = ''; else { c.def = v.v; if (T[p + 1]?.k === '(') { p += 2; if (!/^(current_timestamp|now)$/i.test(c.def)) c.def += '()'; } } } else if (w === 'ON' && up(1) === 'UPDATE') { p += 2; c.upd = true; if (T[p + 1]?.k === '(') p += 2; } else if (w === 'COMMENT') { p++; c.note = T[p].v; } else if (w === 'GENERATED' || w === 'AS') { while (T[p] && T[p].k !== '(') p++; let d = 0, o = ''; do { if (T[p].k === '(') d++; if (T[p].k === ')') d--; o += T[p].k === 'str' ? str(T[p].v) : T[p].k === 'id' ? id(T[p].v) : T[p].v + (T[p].k === 'w' && T[p + 1]?.k === 'w' ? ' ' : ''); p++; } while (d && T[p]); c.gen = o + (up() === 'VIRTUAL' ? ' VIRTUAL' : ' STORED'); if (!/^(STORED|VIRTUAL|PERSISTENT)$/.test(up())) p--; } else if (w === 'CHARACTER') p += 2; else if (w === 'COLLATE' || w === 'CHARSET') p++; else if (w === 'REFERENCES') { p++; const r = name(), k = names(); c.fk = r + '.' + k[0]; p--; } else if (w === 'CHECK' && T[p + 1]?.k === '(') { let d = 0; p++; do { if (T[p].k === '(') d++; if (T[p].k === ')') d--; p++; } while (d && T[p]); p--; } p++; } return c; };
    while (p < T.length) { const w = up(); if (w === 'CREATE' && (up(1) === 'TABLE' || up(2) === 'TABLE')) { while (up() !== 'TABLE') p++; p++; if (up() === 'IF') p += 3; const t = { name: name(), cols: [], rows: [] }; if (T[p]?.k !== '(') { end(); continue; } p++; while (T[p] && T[p].k !== ')') { cn = ''; if (up() === 'CONSTRAINT') { p++; if (!/^(PRIMARY|UNIQUE|FOREIGN|CHECK)$/.test(up())) cn = T[p++].v; } if (T[p].k === 'w' && key(t)) { } else if (up() === 'CHECK') { let d = 0; p++; do { if (T[p].k === '(') d++; if (T[p].k === ')') d--; p++; } while (d && T[p]); } else t.cols.push(column()); while (T[p] && T[p].k !== ',' && T[p].k !== ')') p++; if (T[p]?.k === ',') p++; } end(); const old = tables.findIndex(x => x.name === t.name); if (old >= 0) tables[old] = t; else tables.push(t); }
      else if (w === 'ALTER' && up(1) === 'TABLE') { p += 2; if (up() === 'IF') p += 2; const t = find(name()); while (T[p] && T[p].k !== ';') { const a = up(); if (t && a === 'ADD') { p++; cn = ''; if (up() === 'CONSTRAINT') { p++; if (!/^(PRIMARY|UNIQUE|FOREIGN)$/.test(up())) cn = T[p++].v; } if (!key(t)) { if (up() === 'COLUMN') p++; if (up() === 'IF') p += 3; if (T[p].k === 'id' || T[p].k === 'w') { const c = column(); if (!t.cols.some(x => x.name === c.name)) t.cols.push(c); } } } else if (t && (a === 'MODIFY' || a === 'CHANGE')) { p++; if (up() === 'COLUMN') p++; let from = T[p].v; if (a === 'CHANGE') p++; const c = column(), i = t.cols.findIndex(x => x.name === from); if (i >= 0) t.cols[i] = { ...t.cols[i], ...c, pk: t.cols[i].pk || c.pk, uniq: t.cols[i].uniq || c.uniq, idx: t.cols[i].idx, fk: t.cols[i].fk, del: t.cols[i].del }; } else { let d = 0; while (T[p] && T[p].k !== ';' && (d || T[p].k !== ',')) { if (T[p].k === '(') d++; if (T[p].k === ')') d--; p++; } } if (T[p]?.k === ',') p++; } p++; }
      else if ((w === 'INSERT' || w === 'REPLACE')) { p++; while (/^(IGNORE|INTO)$/.test(up())) p++; const nm = name(), t = find(nm); let cs = names(); if (!cs.length && t) cs = t.cols.map(c => c.name); if (!/^(VALUES|VALUE)$/.test(up())) { end(); skipped.push('INSERT into ' + nm); continue; } p++; while (T[p]?.k === '(') { p++; const r = []; while (T[p] && T[p].k !== ')') { const v = T[p]; if (v.k === ',') { p++; continue; } if (v.k === 'str') r.push(v.v); else if (v.k === 'num') r.push(Number.isSafeInteger(+v.v) || v.v.includes('.') ? +v.v : v.v); else if (/^null$/i.test(v.v)) r.push(null); else if (/^(true|false)$/i.test(v.v)) r.push(/true/i.test(v.v) ? 1 : 0); else { let d = 0, o = ''; do { if (T[p].k === '(') d++; if (T[p].k === ')') { if (!d) break; d--; } o += T[p].v; p++; } while (T[p] && (d || (T[p].k !== ',' && T[p].k !== ')'))); r.push(o); continue; } p++; } p++; if (t) t.rows.push(Object.fromEntries(cs.map((c, i) => [c, r[i]]))); if (T[p]?.k === ',') p++; } end(); }
      else if (w === 'CREATE' && /^(UNIQUE|INDEX|FULLTEXT)$/.test(up(1))) { const u = up(1) === 'UNIQUE'; while (up() !== 'INDEX') p++; p++; if (up() === 'IF') p += 3; const nm = T[p++].v; while (up() !== 'ON') p++; p++; const t = find(name()), n = names(); if (t) { if (n.length === 1) { const x = t.cols.find(c => c.name === n[0]); if (x) x[u ? 'uniq' : 'idx'] = true; } else (t.keys ||= []).push({ name: nm, uniq: u, cols: n }); } end(); }
      else { if (w && !/^(SET|START|COMMIT|USE|DROP|LOCK|UNLOCK|BEGIN|DELIMITER|;)$/.test(w) && w !== ';') skipped.push(w + ' ' + (up(1) || '')); end(); } }
    return { tables, skipped }; }
  const typeOf = c => c.type + (c.len && !/^(TEXT|JSON|DATE|FLOAT|DOUBLE|BOOLEAN)/.test(c.type) ? `(${c.len})` : LEN[c.type] ? `(${LEN[c.type]})` : '') + (c.unsigned && NUM.test(c.type) ? ' UNSIGNED' : ''), defOf = c => { const d = String(c.def ?? '').trim(); if (d === '' || c.ai) return ''; if (d === "''") return " DEFAULT ''"; if (/^(current_timestamp|now)(\(\))?$/i.test(d)) return ' DEFAULT CURRENT_TIMESTAMP'; if (/^\(.*\)$/.test(d)) return ' DEFAULT ' + d; if (/^b'[01]*'$/i.test(d)) return ' DEFAULT ' + d; if (/^\w+\(\)$/.test(d)) return ` DEFAULT (${d})`; if (NUM.test(c.type) && !isNaN(d)) return ' DEFAULT ' + d; if (c.type === 'BOOLEAN') return ' DEFAULT ' + (/^(1|true|yes)$/i.test(d) ? 1 : 0); if (/^(TEXT|MEDIUMTEXT|LONGTEXT|JSON)$/.test(c.type)) return ` DEFAULT (${str(d)})`; return ' DEFAULT ' + str(d.replace(/^'(.*)'$/, '$1')); };
  const colSql = c => c.gen ? `${id(c.name)} ${typeOf(c)} GENERATED ALWAYS AS ${c.gen}` : `${id(c.name)} ${typeOf(c)}${c.nul && !c.pk ? ' NULL' : ' NOT NULL'}${defOf(c)}${c.upd ? ' ON UPDATE CURRENT_TIMESTAMP' : ''}${c.ai ? ' AUTO_INCREMENT' : ''}${c.note ? ' COMMENT ' + str(c.note) : ''}`, fkName = (t, c) => c.fkn || `fk_${t.name}_${c.name}`.slice(0, 60), fkSql = (t, c) => { const [a, b] = c.fk.split('.'); return `CONSTRAINT ${id(fkName(t, c))} FOREIGN KEY (${id(c.name)}) REFERENCES ${id(a)} (${id(b)}) ON DELETE ${c.del || 'CASCADE'} ON UPDATE CASCADE`; };
  const keySql = t => { const pk = t.cols.filter(c => c.pk), o = []; if (pk.length) o.push(`PRIMARY KEY (${pk.map(c => id(c.name)).join(', ')})`); for (const c of t.cols) { if (c.uniq && !(c.pk && pk.length === 1)) o.push(`UNIQUE KEY ${id('u_' + c.name)} (${id(c.name)})`); else if (c.idx && !(c.pk && pk[0] === c)) o.push(`KEY ${id('i_' + c.name)} (${id(c.name)})`); } for (const k of t.keys || []) o.push(`${k.uniq ? 'UNIQUE ' : ''}KEY ${id(k.name || 'k_' + k.cols.join('_'))} (${k.cols.map(id).join(', ')})`); return o; };
  const order = ts => { const out = [], seen = new Set(), go = (t, trail) => { if (seen.has(t) || trail.has(t)) return; trail.add(t); for (const c of t.cols) if (c.fk) { const r = ts.find(x => x.name === c.fk.split('.')[0]); if (r && r !== t) go(r, trail); } if (!seen.has(t)) { seen.add(t); out.push(t); } }; ts.forEach(t => go(t, new Set())); return out; };
  const tableSql = (t, fk = true) => `CREATE TABLE IF NOT EXISTS ${id(t.name)} (\n${[...t.cols.map(colSql), ...keySql(t), ...(fk ? t.cols.filter(c => c.fk).map(c => fkSql(t, c)) : [])].map(l => '    ' + l).join(',\n')}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;
  const rowsSql = t => { if (!t.rows?.length) return ''; const cs = t.cols.filter(c => !c.gen && t.rows.some(r => r[c.name] !== undefined)); let o = ''; for (let i = 0; i < t.rows.length; i += 200) o += `INSERT IGNORE INTO ${id(t.name)} (${cs.map(c => id(c.name)).join(', ')}) VALUES\n${t.rows.slice(i, i + 200).map(r => `    (${cs.map(c => r[c.name] === undefined ? 'DEFAULT' : /^\(?(current_timestamp|now)\(?\)?\)?$/i.test(r[c.name]) ? 'CURRENT_TIMESTAMP' : str(r[c.name])).join(', ')})`).join(',\n')};\n`; return o; };
  const schema = ts => order(ts).map(t => tableSql(t) + '\n' + (t.rows?.length ? '\n' + rowsSql(t) : '')).join('\n');
  /* what must change so an existing database matches the new design */
  function changes(old, now) { const o = [], drop = []; for (const t of order(now)) { const b = old.find(x => x.name === (t.was || t.name)); if (!b) { o.push(tableSql(t)); continue; } if (b.name !== t.name) o.push(`RENAME TABLE ${id(b.name)} TO ${id(t.name)};`); const L = [], T = id(t.name), kOld = keySql(b).join('|'), kNew = keySql(t).join('|'); for (const c of b.cols) if (c.fk && !t.cols.some(x => (x.was || x.name) === c.name && x.fk === c.fk && x.del === c.del)) o.push(`ALTER TABLE ${T} DROP FOREIGN KEY ${id(fkName(b, c))};`); let prev = null; for (const c of t.cols) { const q = b.cols.find(x => x.name === (c.was || c.name)), at = prev ? ` AFTER ${id(prev.name)}` : ' FIRST'; if (!q) L.push(`ADD COLUMN ${colSql({ ...c, ai: false })}${at}`); else if (q.name !== c.name) L.push(`CHANGE COLUMN ${id(q.name)} ${colSql(c)}`); else if (colSql(q) !== colSql(c)) L.push(`MODIFY COLUMN ${colSql(c)}`); if (c.uniq && !(q?.uniq)) L.push(`ADD UNIQUE KEY ${id('u_' + c.name)} (${id(c.name)})`); else if (c.idx && !q?.idx && !c.uniq) L.push(`ADD KEY ${id('i_' + c.name)} (${id(c.name)})`); if (c.fk && !(q && q.fk === c.fk && q.del === c.del)) L.push('ADD ' + fkSql(t, c)); prev = c; } const pa = b.cols.filter(c => c.pk).map(c => c.name).join(), pb = t.cols.filter(c => c.pk).map(c => c.was || c.name).join(); if (pa !== pb) L.push(...(pa ? ['DROP PRIMARY KEY'] : []), ...(pb ? [`ADD PRIMARY KEY (${t.cols.filter(c => c.pk).map(c => id(c.name)).join(', ')})`] : [])); if (L.length) o.push(`ALTER TABLE ${T}\n${L.map(l => '    ' + l).join(',\n')};`); for (const c of b.cols) if (!t.cols.some(x => (x.was || x.name) === c.name)) drop.push(`-- ALTER TABLE ${T} DROP COLUMN ${id(c.name)};`); } for (const t of old) if (!now.some(x => (x.was || x.name) === t.name)) drop.push(`-- DROP TABLE ${id(t.name)};`); return (o.join('\n\n') || '-- Nothing changed.') + (drop.length ? `\n\n-- These lines delete data for good, so they are switched off. Remove the "-- " only if you are sure.\n${drop.join('\n')}` : '') + '\n'; }
  function check(ts) { const o = [], add = (t, m, bad = 1) => o.push({ t, m, bad }); const seen = new Set(); for (const t of ts) { const n = t.name.toLowerCase(); if (!/^[\w$]{1,64}$/.test(t.name)) add(t.name || '(no name)', 'Table names can only have letters, numbers and _.'); if (seen.has(n)) add(t.name, 'Two tables have this name.'); seen.add(n); if (!t.cols.length) add(t.name, 'This table has no columns.'); if (t.cols.length && !t.cols.some(c => c.pk)) add(t.name, 'There is no main key, so single rows cannot be found quickly.', 0); const cs = new Set(); for (const c of t.cols) { if (!/^[\w$]{1,64}$/.test(c.name)) add(t.name, `Column "${c.name}" can only have letters, numbers and _.`); if (cs.has(c.name.toLowerCase())) add(t.name, `Two columns are called ${c.name}.`); cs.add(c.name.toLowerCase()); if (c.ai && !/INT$/.test(c.type)) add(t.name, `${c.name} counts up by itself, so its type must be a whole number.`); if (c.ai && !c.pk && !c.uniq && !c.idx) add(t.name, `${c.name} counts up by itself, so it must be the main key.`); if (/^(TEXT|MEDIUMTEXT|LONGTEXT|JSON)$/.test(c.type) && (c.pk || c.uniq || c.idx)) add(t.name, `${c.name} is a long text and cannot be a key. Use VARCHAR.`); if (c.type === 'VARCHAR' && +c.len > 768 && (c.pk || c.uniq || c.idx)) add(t.name, `${c.name} is too long for a key.`); if (c.fk) { const [a, b] = c.fk.split('.'), r = ts.find(x => x.name === a), rc = r?.cols.find(x => x.name === b); if (!rc) add(t.name, `${c.name} points to ${c.fk}, which does not exist.`); else { if (typeOf(rc) !== typeOf(c)) add(t.name, `${c.name} is ${typeOf(c)} but ${c.fk} is ${typeOf(rc)}. They must be the same.`); if (!rc.pk && !rc.uniq && !rc.idx) add(t.name, `${c.fk} must be a main key or unique, because ${c.name} points to it.`); if (c.del === 'SET NULL' && !c.nul) add(t.name, `${c.name} must be allowed to be empty for "set empty".`); } } } if (t.cols.filter(c => c.ai).length > 1) add(t.name, 'Only one column can count up by itself.'); } return o; }
  /* oxmysql functions. Column names are fixed in the code and values are always passed separately */
  function luaCode(ts, res) { const P = s => s.replace(/(^|_)([a-z])/g, (_, a, b) => b.toUpperCase()).replace(/\W/g, ''), q = s => "'" + s.replace(/'/g, "\\'") + "'"; return `-- Ready-made functions for every table. Values are always sent separately from the SQL, so players cannot inject code.
-- Use them in server scripts of this resource, or from other resources: exports.${/^[a-z_]\w*$/i.test(res) ? res : `['${res}']`}:NAME(...)
Database = {}
local installed = false

local TABLES = {
${order(ts).map(t => `    { name = ${q(t.name)}, sql = [==[${tableSql(t).slice(0, -1)}]==]${t.rows?.length ? `, rows = {\n${rowsSql(t).split(/;\n(?=INSERT|$)/).filter(Boolean).map(r => `        [==[${r}]==],`).join('\n')}\n    }` : ''} },`).join('\n')}
}

-- makes missing tables. First rows are only added when the table is new
MySQL.ready(function()
    local new = {}
    for i = 1, #TABLES do
        local t = TABLES[i]
        if not MySQL.scalar.await('SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { t.name }) then
            MySQL.query.await(t.sql)
            new[#new + 1] = t
        end
    end
    for i = 1, #new do
        for j = 1, #(new[i].rows or {}) do MySQL.query.await(new[i].rows[j]) end
    end
    installed = true
    if #new > 0 then print(('Database ready, %d new tables.'):format(#new)) end
end)

local function ready()
    while not installed do Wait(50) end
end

-- keeps only real columns of the table
local function pick(row, columns)
    local names, values = {}, {}
    for i = 1, #columns do
        local value = row[columns[i]]
        if value ~= nil then
            names[#names + 1] = columns[i]
            values[#values + 1] = type(value) == 'table' and json.encode(value) or value
        end
    end
    return names, values
end
${ts.map(t => { const N = P(t.name), pk = t.cols.filter(c => c.pk), cs = `${N}Columns`, args = pk.map(c => c.name.replace(/\W/g, '')), where = pk.map(c => `${id(c.name)} = ?`).join(' AND '), js = t.cols.filter(c => c.type === 'JSON').map(c => c.name); const dec = v => js.length ? js.map(j => `\n    if ${v} and ${v}.${j} then ${v}.${j} = json.decode(${v}.${j}) end`).join('') : ''; return `
-- ${t.name} ${'-'.repeat(Math.max(3, 60 - t.name.length))}
local ${cs} = { ${t.cols.filter(c => !c.gen && !(c.pk && pk.length === 1 && c.ai)).map(c => q(c.name)).join(', ')} }

function Database.Add${N}(row)
    ready()
    local names, values = pick(row, ${cs})
    if #names == 0 then return nil end
    return MySQL.insert.await(('INSERT INTO ${id(t.name)} (\`%s\`) VALUES (%s)'):format(table.concat(names, '\`, \`'), ('?, '):rep(#names - 1) .. '?'), values)
end
${pk.length ? `
function Database.Get${N}(${args.join(', ')})
    ready()
    local row = MySQL.single.await('SELECT * FROM ${id(t.name)} WHERE ${where}', { ${args.join(', ')} })${dec('row')}
    return row
end

function Database.Change${N}(${args.join(', ')}, row)
    ready()
    local names, values = pick(row, ${cs})
    if #names == 0 then return false end
${args.map(a => `    values[#values + 1] = ${a}`).join('\n')}
    return MySQL.update.await(('UPDATE ${id(t.name)} SET \`%s\` = ? WHERE ${where}'):format(table.concat(names, '\` = ?, \`')), values) > 0
end

function Database.Delete${N}(${args.join(', ')})
    ready()
    return MySQL.update.await('DELETE FROM ${id(t.name)} WHERE ${where}', { ${args.join(', ')} }) > 0
end
` : ''}${t.cols.filter(c => (c.idx || c.fk || c.uniq) && !(c.pk && pk.length === 1)).map(c => `
function Database.List${N}By${P(c.name)}(value)
    ready()
    return MySQL.query.await('SELECT * FROM ${id(t.name)} WHERE ${id(c.name)} = ?', { value })
end
`).join('')}`; }).join('')}
for name, handler in pairs(Database) do exports(name, handler) end
`; }
  return { TYPES, LEN, NUM, col, parse, schema, changes, check, luaCode, tableSql, typeOf, order, str, id };
})();
