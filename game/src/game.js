// FORGERY — spot the difference at the auction house.
//
// You are the appraiser. Each lot hangs beside its archive plate; the forger
// has repainted a handful of details on the suspect canvas. Circle every
// slip on either painting before the gavel falls. Three cases, one evening
// sale, one appraisal title at the end.
//
// Dev hooks (used for screenshots and scripted playthroughs, harmless in play):
//   ?case=2     start on a later case
//   ?shot       pre-circle three slips
//   ?debug=all  apply the whole slip pool and outline every slip
//   window.__forgery exposes state plus markFound/endCase/loadCase/useHint.
(() => {
  'use strict';
  const { W: IW, H: IH } = window.Forge;
  const CASES = window.CASES;
  const $ = sel => document.querySelector(sel);
  const params = new URLSearchParams(location.search);
  const DEBUG = params.get('debug');
  const SHOT = params.has('shot');

  // ---------- DOM handles ----------
  const cvA = $('#cvA'), cvB = $('#cvB');
  const svgA = $('#mkA'), svgB = $('#mkB');
  const panels = [$('#pA'), $('#pB')];
  const loupes = [$('#lpA'), $('#lpB')];
  const ghosts = [$('#ghA'), $('#ghB')];
  const ctxA = cvA.getContext('2d');
  const ctxB = cvB.getContext('2d', { willReadFrequently: true });
  [cvA, cvB].forEach(c => { c.width = IW; c.height = IH; });
  loupes.forEach(l => { l.width = l.height = 360; });

  // ---------- state ----------
  const S = {
    caseIdx: 0, slips: [], found: new Set(),
    misses: 0, hints: 2, hintsUsed: 0,
    timeLeft: 0, running: false, started: false, ended: false,
    score: 0, caseScore: 0, combo: 0, lastFind: -99,
    lockUntil: 0, recentMiss: [], loupe: false,
    totals: [], hintTarget: null,
  };

  const paintingCache = {};
  function loadPainting(src) {
    if (!paintingCache[src]) {
      paintingCache[src] = new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = src;
      });
    }
    return paintingCache[src];
  }

  // ---------- layout: fit both framed canvases between topbar and dock ----------
  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const head = $('.topbar').offsetHeight, dock = $('.dock').offsetHeight;
    const short = vh < 520;
    const gap = vw < 700 ? 10 : 26;
    const side = vw < 700 ? 8 : 28;
    const availW = vw - side * 2 - gap;
    const availH = vh - head - dock - (short ? 20 : vw < 700 ? 34 : 64);
    const stack = vw < 700 && vh > vw * 1.15;
    document.body.classList.toggle('stack', stack);
    let pw = stack
      ? Math.min(vw - 20, (availH - 30) / 2 * IW / IH)
      : Math.min(availW / 2, availH * IW / IH);
    pw = Math.max(140, Math.floor(pw));
    document.documentElement.style.setProperty('--pw', pw + 'px');
    document.documentElement.style.setProperty('--gap', gap + 'px');
  }
  window.addEventListener('resize', layout);

  // ---------- case loading ----------
  function shuffled(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  async function loadCase(idx) {
    const C = CASES[idx];
    S.caseIdx = idx;
    S.found = new Set();
    S.misses = 0; S.hints = 2; S.hintsUsed = 0;
    S.timeLeft = C.time;
    S.running = false; S.started = false; S.ended = false;
    S.caseScore = 0; S.combo = 0; S.lastFind = -99;
    S.recentMiss = []; S.hintTarget = null;

    const pool = DEBUG ? C.slips.slice() : shuffled(C.slips).slice(0, C.pick);
    S.slips = pool.map((slip, i) => Object.assign({ n: i + 1 }, slip));

    $('#caseNum').textContent = 'Case ' + C.id;
    $('#caseTitle').textContent = C.title;
    $('#caseMeta').textContent = C.lot + ' · ' + C.school;
    $('#plA').innerHTML = '<b>Archive plate</b> · authenticated original';
    $('#plB').innerHTML = '<b>' + C.lot + '</b> · consigned anonymously';
    document.querySelectorAll('.step').forEach((el, i) => {
      el.classList.toggle('on', i === idx);
      el.classList.toggle('done', i < idx);
    });
    svgA.innerHTML = ''; svgB.innerHTML = '';
    clearHint(); setLoupe(false);

    panels.forEach(p => p.classList.add('loading'));
    const painting = await loadPainting(C.img);
    ctxA.drawImage(painting, 0, 0, IW, IH);
    ctxB.drawImage(painting, 0, 0, IW, IH);
    // forge the suspect: slips read from a pristine copy, blend into another
    const pristine = ctxB.getImageData(0, 0, IW, IH);
    const suspect = ctxB.getImageData(0, 0, IW, IH);
    S.slips.forEach(slip => window.Forge.applySlip(suspect, pristine, slip));
    ctxB.putImageData(suspect, 0, 0);
    panels.forEach(p => p.classList.remove('loading'));

    buildLedger();
    updateHUD();

    if (DEBUG) {
      S.slips.forEach(slip => [svgA, svgB].forEach(sv => sv.insertAdjacentHTML('beforeend',
        `<ellipse cx="${slip.x}" cy="${slip.y}" rx="${slip.rx}" ry="${slip.ry}" fill="none" stroke="#0ff" stroke-width="3"/>` +
        `<text x="${slip.x}" y="${slip.y - slip.ry - 4}" fill="#0ff" font-size="22" text-anchor="middle">${slip.n}</text>`)));
    }

    if (idx === 0 && !DEBUG) {
      // the curator pre-circles the largest slip so the rules read at a glance;
      // the clock waits for the player's first click
      const first = S.slips.slice().sort((a, b) => (b.rx * b.ry) - (a.rx * a.ry))[0];
      markFound(first, true);
      showTip('The curator has circled the first slip. Click any difference on <b>either</b> painting — the clock starts on your first click.');
    }
    if (SHOT) {
      S.slips.slice(0, 3).forEach(slip => { if (!S.found.has(slip.n)) markFound(slip, true); });
    }
    if (idx > 0) {
      showTip(C.blurb);
      startClock();
    }
  }

  // ---------- HUD ----------
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const roman = n => ROMAN[n] || String(n);

  function buildLedger() {
    const ledger = $('#ledger');
    ledger.innerHTML = '';
    S.slips.forEach(slip => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.id = 'slot' + slip.n;
      slot.innerHTML = `<span class="num">${roman(slip.n)}</span><span class="txt">Undiscovered</span>`;
      ledger.appendChild(slot);
    });
  }

  function clockText(t) {
    t = Math.max(0, Math.ceil(t));
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  }

  function updateClock() {
    const C = CASES[S.caseIdx];
    $('#clock').textContent = clockText(S.timeLeft);
    $('#clockBar').style.transform = `scaleX(${Math.max(0, S.timeLeft / C.time)})`;
    $('.timer').classList.toggle('urgent', S.timeLeft <= 15 && S.running);
  }

  function updateHUD() {
    const left = S.slips.length - S.found.size;
    const counter = $('#remain');
    if (counter.textContent !== String(left)) {
      counter.textContent = left;
      counter.classList.remove('bump');
      void counter.offsetWidth;
      counter.classList.add('bump');
    }
    $('#remainLbl').textContent = left === 1 ? 'slip left' : 'slips left';
    $('#pips').innerHTML = S.slips
      .map((slip, i) => `<i class="${i < S.found.size ? 'f' : ''}"></i>`).join('');
    $('#foundOf').textContent = S.found.size + ' / ' + S.slips.length + ' found';
    updateClock();
    $('#score').textContent = (S.score + S.caseScore).toLocaleString('en-US');
    $('#uvCount').textContent = S.hints;
    $('#btnUV').disabled = S.hints <= 0 || S.ended;
    $('#best').textContent = (+localStorage.getItem('forgery.best') || 0).toLocaleString('en-US');
  }

  let tipTimer;
  function showTip(html) {
    const tip = $('#tip');
    tip.innerHTML = html;
    tip.classList.add('show');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => tip.classList.remove('show'), 6500);
  }

  // ---------- the gavel clock ----------
  let lastFrameTs = 0, lastTickSecond = 99;
  function startClock() {
    if (S.running || S.ended) return;
    S.running = true;
    S.started = true;
    lastFrameTs = performance.now();
  }
  function frame(ts) {
    if (S.running) {
      const dt = Math.min(.1, (ts - lastFrameTs) / 1000);
      lastFrameTs = ts;
      S.timeLeft -= dt;
      const second = Math.ceil(S.timeLeft);
      if (second <= 10 && second > 0 && second !== lastTickSecond) {
        window.Sfx.tick();
        lastTickSecond = second;
      }
      if (S.timeLeft <= 0) {
        S.timeLeft = 0;
        endCase(false);
      }
      updateClock();
    } else {
      lastFrameTs = ts;
    }
    requestAnimationFrame(frame);
  }

  // ---------- red-pencil marks ----------
  // A hand-drawn loop: starts at a random angle, wobbles, and overshoots its
  // own start by 12% of a turn, the way an appraiser circles in a hurry.
  function pencilLoop(cx, cy, rx, ry) {
    const turns = 1.12, steps = 64;
    const startAngle = -Math.PI * (.6 + Math.random() * .3);
    const seed = Math.random() * 10;
    let d = '';
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = startAngle + t * turns * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 3 + seed) * .035 + (t - .5) * .08;
      const x = cx + Math.cos(a) * rx * wobble;
      const y = cy + Math.sin(a) * ry * wobble;
      d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1);
    }
    return d;
  }

  function markFound(slip, silent) {
    S.found.add(slip.n);
    const order = S.found.size;
    const rx = Math.max(slip.rx * 1.18 + 8, 26);
    const ry = Math.max(slip.ry * 1.18 + 8, 26);
    const path = pencilLoop(slip.x, slip.y, rx, ry);
    const tagX = Math.min(IW - 24, Math.max(24, slip.x + rx * .72));
    const tagY = Math.min(IH - 24, Math.max(24, slip.y - ry * .72));
    [svgA, svgB].forEach(sv => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'mark' + (silent ? ' quiet' : ''));
      g.innerHTML =
        `<path class="halo" d="${path}"/><path class="ink" d="${path}" pathLength="100"/>` +
        `<g class="tag" transform="translate(${tagX},${tagY})"><circle r="17"/><text y="6">${roman(order)}</text></g>`;
      sv.appendChild(g);
    });
    const slot = $('#slot' + order);
    if (slot) {
      slot.classList.add('found');
      slot.querySelector('.txt').textContent = slip.note;
    }
    if (S.hintTarget === slip.n) clearHint();
    updateHUD();
  }

  function sparkle(panel, ix, iy) {
    const wrap = panel.querySelector('.canvas-wrap');
    const rect = wrap.getBoundingClientRect();
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      s.className = 'spark';
      const angle = Math.random() * Math.PI * 2;
      const dist = 30 + Math.random() * 50;
      s.style.left = (ix / IW * rect.width) + 'px';
      s.style.top = (iy / IH * rect.height) + 'px';
      s.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      wrap.appendChild(s);
      setTimeout(() => s.remove(), 900);
    }
  }

  function floatText(panel, ix, iy, html, cls) {
    const wrap = panel.querySelector('.canvas-wrap');
    const rect = wrap.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'float ' + (cls || '');
    el.style.left = (ix / IW * rect.width) + 'px';
    el.style.top = (iy / IH * rect.height) + 'px';
    el.innerHTML = html;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  function missMark(ix, iy) {
    [svgA, svgB].forEach(sv => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'miss');
      g.setAttribute('transform', `translate(${ix},${iy})`);
      g.innerHTML = '<path d="M-13,-13L13,13M13,-13L-13,13"/>';
      sv.appendChild(g);
      setTimeout(() => g.remove(), 1100);
    });
  }

  // ---------- input ----------
  // Pointer position in painting pixels, plus how many painting pixels one
  // screen pixel covers (for click tolerance on small panels).
  function toPainting(panel, e) {
    const rect = panel.querySelector('canvas').getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * IW,
      y: (e.clientY - rect.top) / rect.height * IH,
      scale: IW / rect.width,
    };
  }

  // Ellipse-normalised distance from a point to a slip; <=1 is inside.
  function slipDistance(slip, p, tol) {
    const rx = Math.max(slip.rx, 20) + tol;
    const ry = Math.max(slip.ry, 20) + tol;
    return Math.hypot((p.x - slip.x) / rx, (p.y - slip.y) / ry);
  }

  function onPaintingClick(panel, e) {
    if (S.ended || DEBUG) return;
    window.Sfx.unlock();
    const now = performance.now();
    if (now < S.lockUntil) {
      const p = toPainting(panel, e);
      floatText(panel, p.x, p.y, 'Steady your hand…', 'warn');
      return;
    }
    const p = toPainting(panel, e);
    startClock();
    const tol = Math.max(10, 14 * p.scale);

    let hit = null, bestDist = 9;
    for (const slip of S.slips) {
      if (S.found.has(slip.n)) continue;
      const d = slipDistance(slip, p, tol);
      if (d <= 1 && d < bestDist) { bestDist = d; hit = slip; }
    }

    if (hit) {
      // finds chained within 7 seconds raise the combo multiplier
      const t = S.timeLeft;
      S.combo = (S.lastFind - t) <= 7 && S.lastFind > 0 ? Math.min(3, S.combo + 1) : 0;
      S.lastFind = t;
      const mult = 1 + S.combo * .5;
      const points = Math.round(100 * mult);
      S.caseScore += points;
      markFound(hit);
      panels.forEach(pn => sparkle(pn, hit.x, hit.y));
      floatText(panel, hit.x, hit.y - Math.max(hit.ry, 20) - 18,
        `+${points}` + (S.combo ? ` <small>Sharp eye ×${mult}</small>` : ''), 'good');
      window.Sfx.find(S.combo);
      if (S.found.size === S.slips.length) setTimeout(() => endCase(true), 900);
      return;
    }

    // clicking an already-circled slip is a gentle no-op, not a miss
    for (const slip of S.slips) {
      if (S.found.has(slip.n) && slipDistance(slip, p, tol) <= 1) {
        floatText(panel, p.x, p.y, 'Already logged', 'warn');
        return;
      }
    }

    S.misses++;
    S.combo = 0;
    S.timeLeft = Math.max(0, S.timeLeft - 4);
    S.caseScore = Math.max(0, S.caseScore - 25);
    missMark(p.x, p.y);
    floatText(panel, p.x, p.y - 26, '−4s', 'bad');
    window.Sfx.miss();
    panel.classList.remove('shake');
    void panel.offsetWidth;
    panel.classList.add('shake');

    // three wild guesses in quick succession: the auctioneer steadies your hand
    S.recentMiss = S.recentMiss.filter(t => now - t < 2500);
    S.recentMiss.push(now);
    if (S.recentMiss.length >= 3) {
      S.lockUntil = now + 1600;
      S.recentMiss = [];
      showTip('Three wild guesses — the auctioneer is watching. Your hand is steadied for a moment.');
      document.body.classList.add('locked');
      setTimeout(() => document.body.classList.remove('locked'), 1600);
    }
    updateHUD();
  }

  function onPaintingMove(index, e) {
    const panel = panels[index];
    const p = toPainting(panel, e);
    const inside = p.x >= 0 && p.y >= 0 && p.x <= IW && p.y <= IH;
    const ghost = ghosts[1 - index];
    ghost.style.opacity = inside ? 1 : 0;
    ghost.style.left = (p.x / IW * 100) + '%';
    ghost.style.top = (p.y / IH * 100) + '%';
    ghosts[index].style.opacity = 0;
    if (S.loupe && inside) drawLoupes(p.x, p.y);
    else loupes.forEach(l => { l.style.opacity = 0; });
  }

  function drawLoupes(ix, iy) {
    const zoom = 2.6;
    loupes.forEach((loupe, k) => {
      const c = loupe.getContext('2d');
      const size = loupe.width;
      const source = k ? cvB : cvA;
      const wrapW = panels[k].querySelector('canvas').getBoundingClientRect().width;
      const srcSize = (loupe.offsetWidth / zoom) * (IW / wrapW);
      c.clearRect(0, 0, size, size);
      c.save();
      c.beginPath();
      c.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = '#111';
      c.fillRect(0, 0, size, size);
      c.drawImage(source, ix - srcSize / 2, iy - srcSize / 2, srcSize, srcSize, 0, 0, size, size);
      c.restore();
      loupe.style.left = (ix / IW * 100) + '%';
      loupe.style.top = (iy / IH * 100) + '%';
      loupe.style.opacity = 1;
    });
  }

  panels.forEach((panel, i) => {
    const wrap = panel.querySelector('.canvas-wrap');
    wrap.addEventListener('pointerdown', e => { if (e.button === 0) onPaintingClick(panel, e); });
    wrap.addEventListener('pointermove', e => onPaintingMove(i, e));
    wrap.addEventListener('pointerleave', () => {
      ghosts.forEach(g => { g.style.opacity = 0; });
      loupes.forEach(l => { l.style.opacity = 0; });
    });
    wrap.addEventListener('contextmenu', e => e.preventDefault());
  });

  function setLoupe(on) {
    S.loupe = on;
    $('#btnLoupe').classList.toggle('on', on);
    document.body.classList.toggle('loupe-on', on);
    if (!on) loupes.forEach(l => { l.style.opacity = 0; });
  }
  $('#btnLoupe').addEventListener('click', () => { window.Sfx.unlock(); setLoupe(!S.loupe); });

  // ---------- UV lamp hint ----------
  function clearHint() {
    S.hintTarget = null;
    document.querySelectorAll('.uvring').forEach(el => el.remove());
  }

  function useHint() {
    if (S.hints <= 0 || S.ended) return;
    const left = S.slips.filter(s => !S.found.has(s.n));
    if (!left.length) return;
    window.Sfx.unlock();
    window.Sfx.uv();
    startClock();
    S.hints--;
    S.hintsUsed++;
    S.caseScore = Math.max(0, S.caseScore - 60);
    clearHint();
    const target = left[Math.floor(Math.random() * left.length)];
    S.hintTarget = target.n;
    // the violet ring centres near the slip, never exactly on it
    const R = 110;
    const angle = Math.random() * Math.PI * 2;
    const offset = Math.random() * 45;
    const cx = Math.min(IW - R * .6, Math.max(R * .6, target.x + Math.cos(angle) * offset));
    const cy = Math.min(IH - R * .6, Math.max(R * .6, target.y + Math.sin(angle) * offset));
    panels.forEach(panel => {
      const wrap = panel.querySelector('.canvas-wrap');
      const sweep = document.createElement('div');
      sweep.className = 'uvsweep';
      wrap.appendChild(sweep);
      setTimeout(() => sweep.remove(), 1200);
      const ring = document.createElement('div');
      ring.className = 'uvring';
      ring.style.left = (cx / IW * 100) + '%';
      ring.style.top = (cy / IH * 100) + '%';
      const px = wrap.getBoundingClientRect().width * R * 2 / IW;
      ring.style.width = ring.style.height = px + 'px';
      wrap.appendChild(ring);
    });
    showTip('Ultraviolet reveals fresh varnish somewhere inside the violet glow.');
    updateHUD();
  }
  $('#btnUV').addEventListener('click', useHint);

  const muteBtn = $('#btnMute');
  muteBtn.addEventListener('click', () => {
    const muted = window.Sfx.toggle();
    muteBtn.classList.toggle('off', muted);
    muteBtn.setAttribute('aria-pressed', muted);
  });
  muteBtn.classList.toggle('off', window.Sfx.muted);

  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === 'l' || key === 'z') setLoupe(!S.loupe);
    else if (key === 'h' || key === 'u') useHint();
    else if (key === 'm') muteBtn.click();
    else if (key === 'enter') {
      const primary = document.querySelector('.modal.show .primary');
      if (primary) primary.click();
    }
  });

  // ---------- case verdict + closing dossier ----------
  function showModal(m) { m.classList.add('show'); }
  function hideModal(m) { m.classList.remove('show'); }

  function endCase(won) {
    if (S.ended) return;
    S.ended = true;
    S.running = false;
    clearHint();
    setLoupe(false);
    const C = CASES[S.caseIdx];
    const timeBonus = won ? Math.round(S.timeLeft * 8) : 0;
    const accuracy = S.found.size / Math.max(1, S.found.size + S.misses);
    const precisionBonus = won ? Math.round(accuracy * 300) : 0;
    const caseTotal = S.caseScore + timeBonus + precisionBonus;
    let stars = 0;
    if (won) {
      stars = 1;
      if (accuracy >= .8) stars++;
      if (S.timeLeft >= C.time * .35 && S.hintsUsed === 0) stars++;
    }
    S.score += caseTotal;
    S.totals[S.caseIdx] = {
      won, found: S.found.size, of: S.slips.length,
      stars, total: caseTotal, acc: accuracy, time: S.timeLeft,
    };
    updateHUD();

    if (!won) {
      window.Sfx.gavel();
      setTimeout(() => window.Sfx.lose(), 250);
      // what you missed, pencilled in grey dashes
      S.slips.filter(s => !S.found.has(s.n)).forEach(slip => {
        const rx = Math.max(slip.rx * 1.18 + 8, 26);
        const ry = Math.max(slip.ry * 1.18 + 8, 26);
        const path = pencilLoop(slip.x, slip.y, rx, ry);
        [svgA, svgB].forEach(sv => sv.insertAdjacentHTML('beforeend',
          `<g class="mark missed"><path class="ink" pathLength="100" d="${path}"/></g>`));
      });
    } else {
      window.Sfx.stamp();
      setTimeout(() => window.Sfx.win(), 300);
    }

    const isLast = S.caseIdx === CASES.length - 1;
    const modal = $('#caseModal');
    const stamp = modal.querySelector('.stamp');
    stamp.textContent = won ? 'Forgery proven' : 'Sold to the forger';
    stamp.className = 'stamp ' + (won ? 'ok' : 'no');
    modal.querySelector('.kicker').textContent = `Case ${C.id} · ${C.title}`;
    modal.querySelector('.stars').innerHTML = [0, 1, 2]
      .map(i => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
    modal.querySelector('.rows').innerHTML =
      `<div><span>Slips found</span><b>${S.found.size} / ${S.slips.length}</b></div>` +
      `<div><span>Accuracy</span><b>${Math.round(accuracy * 100)}%</b></div>` +
      `<div><span>Find score</span><b>${S.caseScore}</b></div>` +
      `<div><span>Time bonus</span><b>${timeBonus}</b></div>` +
      `<div><span>Precision bonus</span><b>${precisionBonus}</b></div>` +
      `<div class="tot"><span>Case total</span><b>${caseTotal}</b></div>`;
    modal.querySelector('.msg').textContent = won
      ? (stars === 3 ? 'Flawless. The auction house will want you back.'
        : stars === 2 ? 'Clean work. A sharper eye earns the third star.'
        : 'Proven — but the gavel nearly fell.')
      : 'The gavel fell before you could prove it. Unfound slips are pencilled in grey.';

    const nextBtn = modal.querySelector('.primary');
    const retryBtn = modal.querySelector('.ghostbtn');
    nextBtn.textContent = isLast ? 'Open the dossier →' : 'Next case →';
    nextBtn.onclick = () => {
      hideModal(modal);
      if (isLast) finalDossier();
      else loadCase(S.caseIdx + 1);
    };
    retryBtn.onclick = () => {
      hideModal(modal);
      S.score -= caseTotal;
      loadCase(S.caseIdx);
    };
    retryBtn.style.display = won ? 'none' : '';
    setTimeout(() => showModal(modal), won ? 1100 : 1800);
  }

  function finalDossier() {
    const total = S.score;
    const stars = S.totals.reduce((sum, t) => sum + (t ? t.stars : 0), 0);
    const ranks = [
      [0, 'Junior Clerk'],
      [2200, 'Gallery Assistant'],
      [3800, 'Provenance Researcher'],
      [5000, 'Senior Appraiser'],
      [6200, 'Master Authenticator'],
    ];
    let title = ranks[0][1];
    ranks.forEach(([floor, name]) => { if (total >= floor) title = name; });
    if (stars === 9) title = 'The Unforgeable Eye';
    const previousBest = +localStorage.getItem('forgery.best') || 0;
    const isBest = total > previousBest;
    if (isBest) localStorage.setItem('forgery.best', total);

    const modal = $('#finalModal');
    modal.querySelector('.rank').textContent = title;
    modal.querySelector('.big').textContent = total.toLocaleString('en-US');
    modal.querySelector('.newbest').style.display = isBest ? '' : 'none';
    modal.querySelector('.cases').innerHTML = S.totals.map((t, i) =>
      `<div><span>Case ${CASES[i].id} · ${CASES[i].title}</span>` +
      `<em>${'★'.repeat(t.stars)}${'☆'.repeat(3 - t.stars)}</em>` +
      `<b>${t.found}/${t.of}</b><b>${t.total}</b></div>`).join('');
    modal.querySelector('.primary').onclick = () => {
      hideModal(modal);
      S.score = 0;
      S.totals = [];
      loadCase(0);
    };
    window.Sfx.stamp();
    setTimeout(() => window.Sfx.win(), 250);
    showModal(modal);
    updateHUD();
  }

  // ---------- boot ----------
  layout();
  requestAnimationFrame(layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  const startIdx = Math.min(CASES.length - 1, Math.max(0, (+params.get('case') || 1) - 1));
  loadCase(startIdx).then(() => document.body.classList.add('ready'));
  requestAnimationFrame(frame);

  window.__forgery = { S, CASES, endCase, markFound, loadCase, useHint, setLoupe, drawLoupes, updateHUD };
})();
