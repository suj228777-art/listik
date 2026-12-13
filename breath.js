/* Листик: дыхательная практика. Без библиотек и без сети. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const view = $('#breathView');
  if (!view) return;

  /* ---------- настройки ---------- */
  const KEY = 'listik-breath-v1';
  const cfg = { h: 0, m: 5, s: 0, bpm: 6 };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {} };

  const IH = 32; // высота строки колеса — такая же, как в CSS
  const range = (a, b, step = 1) => { const r = []; for (let x = a; x <= b + 1e-9; x += step) r.push(Math.round(x * 10) / 10); return r; };
  const fmtBpm = (v) => String(v).replace('.', ',');

  /* ---------- колесо выбора ---------- */
  function makeWheel(host, values, label, get, set) {
    host.setAttribute('role', 'listbox');
    const items = values.map((v, i) => {
      const d = document.createElement('div');
      d.className = 'wheel-item'; d.textContent = label(v);
      d.addEventListener('click', () => host.scrollTo({ top: i * IH, behavior: 'smooth' }));
      host.append(d); return d;
    });
    let cur = -1, raf = 0;
    const mark = () => {
      raf = 0;
      const i = Math.max(0, Math.min(values.length - 1, Math.round(host.scrollTop / IH)));
      if (i === cur) return;
      if (cur >= 0) items[cur].classList.remove('sel');
      items[i].classList.add('sel'); cur = i; set(values[i]);
    };
    host.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(mark); }, { passive: true });
    return { sync() { host.scrollTop = Math.max(0, values.indexOf(get())) * IH; cur = -1; mark(); } };
  }

  const onTimer = () => { saveCfg(); refreshButtons(); };
  const wheels = [
    makeWheel($('#wheelH'), range(0, 23), String, () => cfg.h, (v) => { cfg.h = v; onTimer(); }),
    makeWheel($('#wheelM'), range(0, 59), String, () => cfg.m, (v) => { cfg.m = v; onTimer(); }),
    makeWheel($('#wheelS'), range(0, 59), String, () => cfg.s, (v) => { cfg.s = v; onTimer(); }),
    makeWheel($('#wheelB'), range(3, 12, 0.5), fmtBpm, () => cfg.bpm, (v) => { cfg.bpm = v; saveCfg(); }),
  ];
  const syncWheels = () => wheels.forEach((w) => w.sync());

  /* ---------- куст ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rings = [];
  let glow;
  (function buildBush() {
    const root = $('#bushRoot'), rnd = rng(11);
    const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
    glow = mk('circle', { r: 125, fill: 'url(#bushGlow)' }, root);
    const defs = [
      { n: 17, d: 34, rx: 13, ry: 31, fill: .13, k: .5, amp: 3, w: .00045 },
      { n: 13, d: 22, rx: 12, ry: 27, fill: .17, k: .35, amp: 4, w: .00062 },
      { n: 9, d: 12, rx: 10, ry: 22, fill: .23, k: .2, amp: 5, w: .00080 },
      { n: 6, d: 4, rx: 8, ry: 15, fill: .30, k: .1, amp: 6, w: .00100 },
    ];
    defs.forEach((df, ri) => {
      const g = mk('g', {}, root);
      for (let i = 0; i < df.n; i++) {
        const a = (360 / df.n) * i + (rnd() - .5) * 18, s = .85 + rnd() * .35, d = df.d + (rnd() - .5) * 8;
        const rx = df.rx * s, ry = df.ry * s;
        mk('path', {
          d: `M0 0C${rx * 1.25} ${-ry * .35} ${rx} ${-ry * 1.5} 0 ${-ry * 2}C${-rx} ${-ry * 1.5} ${-rx * 1.25} ${-ry * .35} 0 0Z`,
          transform: `rotate(${a.toFixed(1)}) translate(0 ${-d.toFixed(1)})`,
          fill: '#bfe08c', 'fill-opacity': df.fill, stroke: '#d6eeb0', 'stroke-opacity': .38, 'stroke-width': 1,
        }, g);
        if (ri < 2 && rnd() < .4) { // светлячки-ягоды между листьями
          const bx = Math.sin(a * Math.PI / 180) * (d + ry * 1.7), by = -Math.cos(a * Math.PI / 180) * (d + ry * 1.7);
          mk('circle', { cx: bx.toFixed(1), cy: by.toFixed(1), r: 1.6 + rnd() * 1.6, fill: '#f0f7d0', 'fill-opacity': .55 }, g);
        }
      }
      rings.push({ g, ...df, ph: rnd() * 6.28 });
    });
  })();

  let curLvl = .55, rotT = 0;
  function setLevel(lvl, t) {
    curLvl = lvl; rotT = t;
    const base = .64 + .36 * lvl;
    rings.forEach((r) => {
      const sc = base * (1 + r.k * (lvl - .5));
      r.g.setAttribute('transform', `rotate(${(Math.sin(t * r.w * 6.28 + r.ph) * r.amp).toFixed(2)}) scale(${sc.toFixed(3)})`);
    });
    glow.setAttribute('transform', `scale(${(.55 + .6 * lvl).toFixed(3)})`);
    glow.setAttribute('opacity', (.45 + .55 * lvl).toFixed(2));
  }
  const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;
  const settle = () => {
    const from = curLvl, t0 = performance.now();
    (function f(n) { const x = Math.min(1, (n - t0) / 800); setLevel(from + (.55 - from) * ease(x), rotT); if (x < 1 && !run) requestAnimationFrame(f); })(t0);
  };
  setLevel(.55, 0);

  /* ---------- сессия ---------- */
  const panel = $('#breathPanel'), stage = $('#bushStage'), word = $('#bushWord');
  const countdown = $('#countdown'), rateNote = $('#rateNote'), mainBtn = $('#breathMain'), stopBtn = $('#breathStop');
  const INHALE = .4; // доля цикла на вдох; выдох длиннее — он успокаивает
  let run = null, rafId = 0, finishTimer = 0, lastWord = '', lastSec = -1;

  const totalMs = () => ((cfg.h * 60 + cfg.m) * 60 + cfg.s) * 1000;
  const pluralBreath = (v) => { if (v % 1) return 'вдоха'; const m = v % 10, mm = v % 100; return mm >= 11 && mm <= 14 ? 'вдохов' : m === 1 ? 'вдох' : m >= 2 && m <= 4 ? 'вдоха' : 'вдохов'; };
  const fmtTime = (ms) => {
    const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60, p = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
  };
  const say = (w) => { if (w !== lastWord) { word.textContent = w; lastWord = w; } };

  function refreshButtons() {
    const active = !!run;
    panel.classList.toggle('running', active);
    stage.classList.toggle('running', !!run && run.state === 'run');
    stopBtn.hidden = !active;
    mainBtn.textContent = !run ? 'Начать' : run.state === 'run' ? 'Пауза' : 'Продолжить';
    mainBtn.disabled = !run && totalMs() === 0;
    if (run) rateNote.textContent = `${fmtBpm(cfg.bpm)} ${pluralBreath(cfg.bpm)} в минуту`;
  }

  // звук и экран
  let ac = null, wake = null;
  const audio = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.resume) ac.resume(); } catch {} };
  const lock = async () => { try { wake = await navigator.wakeLock.request('screen'); } catch {} };
  const unlock = () => { try { wake && wake.release(); } catch {} wake = null; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && run && run.state === 'run') lock(); });
  function chime() {
    try { navigator.vibrate && navigator.vibrate([200, 120, 200]); } catch {}
    if (!ac) return;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .35;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.12, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + 2.2);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 2.3);
    });
  }

  function paint(elapsed, rem) {
    const cyc = 60000 / cfg.bpm, p = (elapsed % cyc) / cyc;
    let lvl;
    if (p < INHALE) { lvl = ease(p / INHALE); say('вдох'); } else { lvl = 1 - ease((p - INHALE) / (1 - INHALE)); say('выдох'); }
    setLevel(lvl, elapsed);
    const sec = Math.ceil(rem / 1000);
    if (sec !== lastSec) { lastSec = sec; countdown.textContent = fmtTime(rem); }
  }

  function tick(now) {
    if (!run || run.state !== 'run') return;
    const rem = run.remaining - (now - run.t0);
    if (rem <= 0) { finish(); return; }
    paint(run.total - rem, rem);
    rafId = requestAnimationFrame(tick);
  }
  function arm() {
    run.state = 'run'; run.t0 = performance.now(); lastSec = -1;
    clearTimeout(finishTimer); finishTimer = setTimeout(() => { if (run && run.state === 'run') finish(); }, run.remaining + 60);
    cancelAnimationFrame(rafId); rafId = requestAnimationFrame(tick);
    lock(); refreshButtons();
  }
  function start() {
    const total = totalMs(); if (!total) return;
    audio(); run = { total, remaining: total }; countdown.textContent = fmtTime(total); arm();
  }
  function pause() {
    if (!run || run.state !== 'run') return;
    run.remaining -= performance.now() - run.t0; run.state = 'pause';
    clearTimeout(finishTimer); cancelAnimationFrame(rafId); unlock(); say('пауза'); refreshButtons();
  }
  function end(msg) {
    clearTimeout(finishTimer); cancelAnimationFrame(rafId); unlock();
    run = null; say(msg); refreshButtons(); syncWheels(); settle();
  }
  function finish() {
    if (!run) return;
    chime();
    // Награда выдаётся только после естественного завершения таймера.
    document.dispatchEvent(new CustomEvent('listik:breath-completed', { detail: { durationMs: run.total } }));
    end('спасибо');
  }

  mainBtn.addEventListener('click', () => { if (!run) start(); else if (run.state === 'run') pause(); else arm(); });
  stopBtn.addEventListener('click', () => end('дыши'));

  /* ---------- вкладка ---------- */
  const meta = document.querySelector('meta[name="theme-color"]'), metaOrig = meta && meta.content;
  document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => {
    const on = b.dataset.view === 'breathView';
    document.body.classList.toggle('breath-mode', on);
    if (meta) meta.content = on ? '#0d2616' : metaOrig;
    if (on) { if (!run) syncWheels(); refreshButtons(); } else pause();
  }));

  say('дыши');
  refreshButtons();
})();
