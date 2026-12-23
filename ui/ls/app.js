// Settings are in config.js. Colours are at the top of style.css.
const S = window.LOADING, DEMO = window.DEMO, $ = id => document.getElementById(id);
const store = { get(k) { try { return DEMO ? null : localStorage.getItem('loading-' + k); } catch { return null; } }, set(k, v) { try { if (!DEMO) localStorage.setItem('loading-' + k, v); } catch { } } };
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ICON = { play: 'M7 4v16l13-8z', pause: 'M6 4h4v16H6zm8 0h4v16h-4z', next: 'M5 4v16l10-8zm11 0h3v16h-3z', prev: 'M19 4v16L9 12zM5 4h3v16H5z', loud: 'M3 9v6h4l5 5V4L7 9zm12-.5v7a4 4 0 0 0 0-7zm0-4.300v2.100a6 6 0 0 1 0 11.400v2.100a8 8 0 0 0 0-15.600z', mute: 'M3 9v6h4l5 5V4L7 9zm18.500.900L20 8.500l-2 2-2-2-1.500 1.400 2.100 2.100-2.100 2.100 1.500 1.400 2-2 2 2 1.500-1.400-2.100-2.100z', mix: 'M17 3v3h-2.500l-9 11H2v2h4.500l9-11H17v3l5-4zM2 6h4.500l2.300 2.800-1.300 1.600L5.500 8H2zm9.200 8.300 1.300-1.600 3 3.300H17v-3l5 4-5 4v-3h-2.500z', left: 'M15 4 7 12l8 8 2-2-6-6 6-6z', right: 'M9 4l8 8-8 8-2-2 6-6-6-6z' };
const icon = (b, name, label) => { b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name]}"/></svg>`; if (label) { b.title = label; b.setAttribute('aria-label', label); } };

/* loading progress, sent by the game */
let done = 0;
function progress(v) {
  done = DEMO ? v : Math.max(done, Math.min(1, v || 0));
  const p = Math.round(done * 100) + '%';
  $('fill').style.width = p;
  if ($('ring')) $('ring').style.setProperty('--p', p);
  if ($('pct')) $('pct').textContent = p;
}
const STAGE = { startInitFunction: 'Starting the game', startDataFileEntries: 'Loading game files', performMapLoadFunction: 'Loading the map' };
addEventListener('message', ({ data: d }) => {
  if (!d) return;
  if (d.eventName === 'loadProgress') progress(d.loadFraction);
  if (STAGE[d.eventName] && $('stage')) $('stage').textContent = STAGE[d.eventName];
  if (d.eventName === 'goodbye') { document.body.classList.add('bye'); fadeMusic(); }
});

/* changing tips, clock, links, greeting */
let tipAt = 0;
const nextTip = () => { if (S.tips.length) $('tip').textContent = S.tips[tipAt++ % S.tips.length]; };
nextTip();
setInterval(nextTip, S.tipSeconds * 1000);
if ($('clock')) { const tick = () => { $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }; tick(); setInterval(tick, 5000); }
for (const b of document.querySelectorAll('[data-url]')) b.onclick = () => { if (window.invokeNative) window.invokeNative('openUrl', b.dataset.url); };
const hand = window.nuiHandoverData || (DEMO ? { name: 'Alex', players: 24, slots: 64 } : {});
if ($('hello') && hand.name) $('hello').textContent = S.hello.replace('{name}', hand.name).replace('{players}', hand.players ?? '').replace('{slots}', hand.slots ?? '');
const tabs = [...document.querySelectorAll('#tabs button')], parts = [...document.querySelectorAll('#info section')];
tabs.forEach((t, i) => { t.onclick = () => { tabs.forEach((x, k) => x.setAttribute('aria-selected', k === i)); parts.forEach((x, k) => { x.hidden = k !== i; }); }; });
if (tabs[0]) tabs[0].click();

/* sound: one volume for music and videos */
let volume = DEMO?.volume ?? parseFloat(store.get('volume') ?? S.volume), muted = DEMO?.muted ?? (store.get('muted') ?? String(S.startMuted)) === 'true';
if (!(volume >= 0 && volume <= 1)) volume = S.volume;
let video = null, track = 0, order = S.tracks.map((_, i) => i), shuffle = S.shuffle, wanted = DEMO ? !!DEMO.playing : S.autoplay;
const audio = new Audio();
const setSound = () => {
  audio.volume = volume; audio.muted = muted;
  if (video) { video.volume = volume; video.muted = muted || S.videoSound === 'off' || (S.videoSound === 'nomusic' && S.tracks.length > 0) || (DEMO && !DEMO.touched); }
  if ($('mute')) { icon($('mute'), muted || !volume ? 'mute' : 'loud', muted ? 'Sound on' : 'Mute'); $('mute').setAttribute('aria-pressed', muted); }
  if ($('volume')) $('volume').value = Math.round(volume * 100);
  if ($('level')) $('level').textContent = (muted ? 0 : Math.round(volume * 100)) + '%';
};
const mute = v => { muted = v; store.set('muted', v); touched(); setSound(); };
const setVolume = v => { volume = Math.max(0, Math.min(1, v)); if (volume) muted = false; store.set('volume', volume); store.set('muted', muted); touched(); setSound(); };
function touched() { if (DEMO) DEMO.touched = true; }

/* music */
const time = s => Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
const showPlay = () => { if ($('play')) icon($('play'), audio.paused ? 'play' : 'pause', audio.paused ? 'Play' : 'Pause'); };
let bad = 0;
function start() { wanted = true; audio.play().then(() => { bad = 0; }, showPlay); }
function load(at, go) {
  if (!S.tracks.length) return;
  track = (at + S.tracks.length) % S.tracks.length;
  const t = S.tracks[order[track]];
  audio.src = t.file;
  if ($('song')) { $('song').textContent = t.title; $('artist').textContent = t.artist; $('artist').hidden = !t.artist; }
  if (go) start(); else showPlay();
}
const mixUp = keep => { const now = order[track]; order = shuffle ? mix(order) : S.tracks.map((_, i) => i); if (keep) { if (shuffle) order = [now, ...order.filter(i => i !== now)]; track = order.indexOf(now); } if ($('shuffle')) $('shuffle').setAttribute('aria-pressed', shuffle); };
const nextSong = () => { const last = track === order.length - 1; if (last && shuffle) order = mix(order); load(track + 1, true); };
audio.onplay = audio.onpause = showPlay;
audio.onended = () => { if (S.repeat === 'one') { audio.currentTime = 0; start(); } else if (S.repeat === 'off' && track === order.length - 1) showPlay(); else nextSong(); };
audio.onerror = () => { if (++bad < S.tracks.length) load(track + 1, wanted); };
audio.ontimeupdate = () => { if (!$('seek')) return; if (!seeking) $('seek').value = audio.duration ? audio.currentTime / audio.duration * 1000 : 0; $('now').textContent = time(audio.currentTime); $('len').textContent = time(audio.duration); };
let seeking = false;
const toggle = () => { touched(); if (audio.paused) start(); else { wanted = false; audio.pause(); } };
if (S.tracks.length) {
  mixUp(false);
  if (DEMO?.song !== undefined && order.includes(DEMO.song)) track = order.indexOf(DEMO.song);
  load(track, wanted);
  if (DEMO?.time) audio.currentTime = DEMO.time;
  // when the first try to play is refused, the first click or key starts it
  const first = () => { if (wanted && audio.paused) start(); };
  addEventListener('pointerdown', e => { if (!e.target.closest('#player')) first(); }, { once: true });
}
const on = (id, name, label, f) => { const b = $(id); if (b) { icon(b, name, label); b.onclick = f; } };
on('play', 'play', 'Play', toggle);
on('nextsong', 'next', 'Next song', () => { touched(); nextSong(); });
on('prevsong', 'prev', 'Previous song', () => { touched(); if (audio.currentTime > 4) audio.currentTime = 0; else load(track - 1, true); });
on('shuffle', 'mix', 'Mix the songs', () => { shuffle = !shuffle; mixUp(true); });
on('mute', 'loud', 'Mute', () => mute(!muted));
if ($('shuffle')) $('shuffle').setAttribute('aria-pressed', shuffle);
if ($('volume')) $('volume').oninput = e => setVolume(e.target.value / 100);
if ($('seek')) { $('seek').oninput = e => { seeking = true; $('now').textContent = time(audio.duration * e.target.value / 1000); }; $('seek').onchange = e => { if (audio.duration) audio.currentTime = audio.duration * e.target.value / 1000; seeking = false; }; }
function fadeMusic() { let n = 10; const from = audio.volume, t = setInterval(() => { audio.volume = Math.max(0, from * --n / 10); if (video) video.volume = audio.volume; if (n <= 0) clearInterval(t); }, 100); }

/* pictures and videos */
const slides = S.mixSlides ? mix(S.slides) : S.slides, box = $('slides');
let at = 0, timer = 0, moving = S.slideshow, failed = 0;
const later = s => { clearTimeout(timer); if (moving && slides.length > 1) timer = setTimeout(() => show(at + 1), s * 1000); };
function show(i) {
  if (!slides.length) return;
  at = (i + slides.length) % slides.length;
  const s = slides[at], isVideo = s.type === 'video', el = document.createElement(isVideo ? 'video' : 'img');
  clearTimeout(timer); video = null;
  const reveal = () => {
    if (el.shown || !el.isConnected) return;
    el.shown = true; failed = 0;
    for (const old of box.children) if (old !== el) { old.classList.remove('on'); old.classList.add('out'); setTimeout(() => { if (old.pause) { old.pause(); old.removeAttribute('src'); old.load(); } old.remove(); }, 1300); }
    void el.offsetWidth; el.classList.add('on');
    if (!isVideo) later(s.seconds);
    const n = slides[(at + 1) % slides.length]; if (n.type === 'image') new Image().src = n.file;
  };
  el.className = 'in';
  el.onerror = () => { el.remove(); if (slides[at] === s && ++failed < slides.length) show(at + 1); };
  if (isVideo) {
    video = el; el.playsInline = true; el.autoplay = true; el.loop = slides.length === 1 || !moving;
    el.oncanplay = reveal; el.onended = () => { if (moving) show(at + 1); };
    setSound(); el.src = s.file; box.append(el);
    el.play().catch(() => { el.muted = true; el.play().catch(() => { }); });
  } else { el.alt = ''; el.onload = reveal; el.src = s.file; box.append(el); }
  if ($('where')) $('where').textContent = `${at + 1} / ${slides.length}`;
}
const moves = () => { if ($('hold')) icon($('hold'), moving ? 'pause' : 'play', moving ? 'Stop changing' : 'Change by itself'); if (video) video.loop = slides.length === 1 || !moving; };
on('nextpic', 'right', 'Next picture or video', () => show(at + 1));
on('prevpic', 'left', 'Previous picture or video', () => show(at - 1));
on('hold', 'pause', 'Stop changing', () => { moving = !moving; moves(); if (moving && !video) later(2); else clearTimeout(timer); });
moves(); setSound(); show(DEMO?.slide || 0);

/* keys */
if (S.keys) addEventListener('keydown', e => {
  if (/^(BUTTON|INPUT)$/.test(e.target.tagName) && e.key !== 'm' && e.key !== 'M') return;
  const k = e.key.toLowerCase();
  if (k === ' ' && S.tracks.length) { e.preventDefault(); toggle(); } else if (k === 'm') mute(!muted); else if (k === 'n' && S.tracks.length) nextSong();
  else if (k === 'arrowright') show(at + 1); else if (k === 'arrowleft') show(at - 1); else if (k === 'arrowup') setVolume(volume + .05); else if (k === 'arrowdown') setVolume(volume - .05);
});

/* moving effects */
if (S.effect !== 'none' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const c = $('fx'), g = c.getContext('2d'), N = { snow: 140, rain: 220, dust: 70, sparks: 80, stars: 160 }[S.effect] * S.effectAmount / 100, r = Math.random;
  const size = () => { c.width = innerWidth; c.height = innerHeight; }; size(); addEventListener('resize', size);
  const P = Array.from({ length: N }, () => ({ x: r(), y: r(), s: r(), t: r() * 7 })); let last = 0;
  const draw = now => {
    requestAnimationFrame(draw); if (now - last < 32) return; const d = Math.min(.1, (now - last) / 1000); last = now;
    const W = c.width, H = c.height, k = H / 900; g.clearRect(0, 0, W, H); g.fillStyle = g.strokeStyle = S.effectColour;
    for (const p of P) {
      p.t += d; g.globalAlpha = .3 + p.s * .6;
      if (S.effect === 'rain') { p.y += d * (1.1 + p.s); g.lineWidth = k * 1.3; g.beginPath(); g.moveTo(p.x * W, p.y * H); g.lineTo(p.x * W - 2 * k, p.y * H + (14 + 16 * p.s) * k); g.stroke(); }
      else { let q = (1 + p.s * 2.4) * k;
        if (S.effect === 'snow') { p.y += d * (.05 + p.s * .09); p.x += Math.sin(p.t) * d * .015; q *= 1.3; }
        if (S.effect === 'dust') { p.y -= d * .015 * p.s; p.x += Math.sin(p.t * .5) * d * .02; g.globalAlpha *= .5 + .5 * Math.sin(p.t); }
        if (S.effect === 'sparks') { p.y -= d * (.08 + p.s * .16); p.x += Math.sin(p.t * 2) * d * .03; g.globalAlpha *= p.y; }
        if (S.effect === 'stars') g.globalAlpha *= .5 + .5 * Math.sin(p.t * (1 + p.s));
        g.beginPath(); g.arc(p.x * W, p.y * H, Math.max(.6, q), 0, 7); g.fill(); }
      if (p.y > 1.05) { p.y = -.05; p.x = r(); } if (p.y < -.05) { p.y = 1.05; p.x = r(); } if (p.x > 1.05) p.x = -.05; if (p.x < -.05) p.x = 1.05;
    }
  }; requestAnimationFrame(draw);
}
progress(0);
