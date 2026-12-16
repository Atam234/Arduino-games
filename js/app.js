/* app.js — Ang interface ng laro: mapa ng level, aralin, workbench, code editor, pagsusuri at pagsusulit. */
{
  const { LEVELS, CHAPTERS, PARTS_INFO, solution } = Content;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const app = $('#app');

  /* ===================== progreso ===================== */
  const KEY = 'arduinoLaroAral.v1';
  const DEF = () => ({ xp: 0, stars: {}, done: {}, lang: 'c', codes: {}, wires: {}, pos: {}, attempts: {}, mute: false, all: false, sandbox: null });
  let P = DEF();
  function load(extra) {
    try { const s = localStorage.getItem(KEY); if (s) P = Object.assign(DEF(), JSON.parse(s)); } catch (e) { }
    if (extra && extra.xp !== undefined) P = Object.assign(DEF(), extra);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { } }
  const RANKS = [[0, 'Baguhan'], [100, 'Tagakabit'], [250, 'Tagacode'], [450, 'Inhinyero'], [700, 'Maestro ng Arduino']];
  const rank = () => { let r = RANKS[0]; for (const x of RANKS) if (P.xp >= x[0]) r = x; const nx = RANKS.find(x => x[0] > P.xp); return { name: r[1], from: r[0], to: nx ? nx[0] : r[0] + 300 }; };
  const mainOrder = LEVELS.filter(l => l.ch < 5), dojo = LEVELS.filter(l => l.ch === 5);
  function unlocked(lv) {
    if (P.all) return true;
    const arr = lv.ch === 5 ? dojo : mainOrder, i = arr.indexOf(lv);
    if (lv.ch === 5 && !P.done.button) return false;
    return i === 0 || !!P.done[arr[i - 1].id];
  }
  const nextLevel = lv => { const arr = lv.ch === 5 ? dojo : mainOrder; return arr[arr.indexOf(lv) + 1] || (lv.ch < 5 ? dojo[0] : null); };

  /* ===================== tunog ===================== */
  let AC = null;
  function beep(kind) {
    if (P.mute) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      const seq = { click: [[880, .05]], ok: [[660, .08], [880, .08], [1320, .16]], bad: [[220, .12], [180, .2]], star: [[1046, .08], [1318, .08], [1568, .2]], wire: [[520, .04], [780, .05]] }[kind] || [[600, .05]];
      let t = AC.currentTime;
      for (const [f, d] of seq) { const o = AC.createOscillator(), g = AC.createGain(); o.type = kind === 'bad' ? 'sawtooth' : 'square'; o.frequency.value = f; g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d); t += d * .9; }
    } catch (e) { }
  }

  /* ===================== maliliit na helper ===================== */
  const KIKO = (mood = 'smile') => '<svg viewBox="0 0 120 130" class="kiko" aria-hidden="true"><line x1="60" y1="8" x2="60" y2="28" stroke="#9aa3a8" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="10" r="9" fill="#ffb703" stroke="#7a4b00" stroke-width="2"/>' +
    '<rect x="14" y="26" width="92" height="78" rx="20" fill="#00979c" stroke="#005c61" stroke-width="4"/><rect x="24" y="38" width="72" height="44" rx="12" fill="#063236"/>' +
    '<circle cx="44" cy="58" r="9" fill="' + (mood === 'sad' ? '#ff8a8d' : '#7ff0c9') + '"/><circle cx="76" cy="58" r="9" fill="' + (mood === 'sad' ? '#ff8a8d' : '#7ff0c9') + '"/>' +
    (mood === 'sad' ? '<path d="M46 78 Q60 70 74 78" stroke="#7ff0c9" stroke-width="4" fill="none" stroke-linecap="round"/>' : '<path d="M46 72 Q60 82 74 72" stroke="#7ff0c9" stroke-width="4" fill="none" stroke-linecap="round"/>') +
    '<rect x="4" y="52" width="12" height="26" rx="5" fill="#005c61"/><rect x="104" y="52" width="12" height="26" rx="5" fill="#005c61"/><rect x="34" y="104" width="52" height="18" rx="6" fill="#005c61"/>' +
    '<circle cx="46" cy="113" r="3" fill="#d4af37"/><circle cx="60" cy="113" r="3" fill="#d4af37"/><circle cx="74" cy="113" r="3" fill="#d4af37"/></svg>';
  function toast(msg, ms = 2200) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
  function modal(html, onClose) {
    closeModal(); const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = '<div class="mbox" role="dialog" aria-modal="true">' + html + '</div>';
    m.addEventListener('click', e => { if (e.target === m && onClose !== false) closeModal(); }); document.body.appendChild(m);
    const f = m.querySelector('button'); if (f) f.focus(); return m.firstChild;
  }
  function closeModal() { $$('.modal').forEach(m => m.remove()); }
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cols = ['#ffb703', '#00979c', '#12b886', '#ff5a5f', '#7a5ce0'];
    for (let i = 0; i < 60; i++) { const c = document.createElement('i'); c.className = 'conf'; c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % 5]; c.style.animationDelay = Math.random() * .6 + 's'; document.body.appendChild(c); setTimeout(() => c.remove(), 2600); }
  }
  const say = (txt, mood) => '<div class="say">' + KIKO(mood) + '<div class="bub">' + txt + '</div></div>';
  const starsTxt = n => '★'.repeat(n) + '☆'.repeat(3 - n);

  /* ===================== router ===================== */
  let LV = null;
  function route() {
    stopRun(); closeModal();
    const h = location.hash.slice(1);
    if (h.startsWith('lvl-')) { const lv = LEVELS.find(l => l.id === h.slice(4)); if (lv && unlocked(lv)) return openLevel(lv); }
    if (h === 'mga-parte') return partsView();
    if (h === 'sandbox') return openLevel(sandboxLevel());
    homeView();
  }
  window.addEventListener('hashchange', route);

  /* ===================== HOME ===================== */
  function homeView() {
    LV = null; document.title = 'Arduino Laro-Aral';
    const r = rank(), pct = Math.min(100, (P.xp - r.from) / (r.to - r.from) * 100);
    const totalStars = Object.values(P.stars).reduce((a, b) => a + b, 0);
    const cont = mainOrder.find(l => !P.done[l.id] && unlocked(l)) || dojo.find(l => !P.done[l.id] && unlocked(l));
    let s = '<header class="hero"><div class="hero-in"><div><h1>Arduino Laro-Aral</h1><p>Matuto ng Arduino habang naglalaro: magkabit ng circuit, mag-code sa C++ o Python, at tingnan kung gagana — parang totoong workbench, pero walang masusunog na piyesa!</p>' +
      '<div class="stats"><span class="pill">' + esc(r.name) + '</span><div class="xpbar" title="XP"><i style="width:' + pct.toFixed(0) + '%"></i></div><span class="pill">' + P.xp + ' XP</span><span class="pill" style="color:#ffd166">★ ' + totalStars + '</span></div>' +
      '<div class="hero-actions">' + (cont ? '<a class="btn pri" href="#lvl-' + cont.id + '">▶ ' + (Object.keys(P.done).length ? 'Ituloy: ' : 'Simulan: ') + esc(cont.title) + '</a>' : '<span class="pill">Natapos mo lahat! Maestro ka na!</span>') +
      '<a class="btn" href="#mga-parte">Mga Parte at Gamit</a><a class="btn" href="#sandbox">Sandbox (Malayang Laro)</a></div></div>' + KIKO() + '</div></header><main class="wrap">';
    for (const ch of CHAPTERS) {
      s += '<section class="chap"><h2>' + esc(ch.title) + '</h2><p class="csub">' + esc(ch.sub) + (ch.n === 5 && !P.done.button && !P.all ? ' — magbubukas pagkatapos ng level na "Button"' : '') + '</p><div class="track">';
      LEVELS.filter(l => l.ch === ch.n).forEach((l, i) => {
        const ok = unlocked(l), d = P.done[l.id];
        s += '<button class="pad' + (d ? ' done' : '') + (ok ? '' : ' lock') + (l.ch === 5 ? ' dbg' : '') + '" data-id="' + l.id + '"' + (ok ? '' : ' aria-disabled="true"') + '><span class="num">' + (ok ? (l.ch === 5 ? 'D' + (i + 1) : (mainOrder.indexOf(l) + 1)) : '🔒') + '</span><b>' + esc(l.title) + '</b><small>' + esc(l.sub) + '</small><div class="st">' + (d ? starsTxt(P.stars[l.id] || 1) : ok ? '' : 'Naka-lock') + '</div></button>';
      });
      s += '</div></section>';
    }
    s += '<div class="settings"><span class="small">Default na wika ng code:</span><div class="seg" id="langSeg"><button data-l="c" class="' + (P.lang === 'c' ? 'on' : '') + '">Arduino C++</button><button data-l="py" class="' + (P.lang === 'py' ? 'on' : '') + '">Python</button></div>' +
      '<button class="btn sm" id="muteB">' + (P.mute ? 'Tunog: patay' : 'Tunog: bukas') + '</button><button class="btn sm" id="allB">' + (P.all ? 'Lahat ay bukas (guro)' : 'Buksan lahat (para sa guro)') + '</button><button class="btn sm" id="resetB">I-reset ang progreso</button></div>';
    s += '<p class="foot">Batay sa "Exploring Arduino" ni Jeremy Blum (Kabanata 1–4), na may dagdag na mga paliwanag, debug practice, at Python mode. Ang simulator ay gumagamit ng totoong batas ng kuryente (Ohm\'s Law) para makita mo ang resulta na parang sa totoong buhay. Naka-save ang progreso sa browser na ito lang.</p></main>';
    app.innerHTML = s;
    $$('.pad').forEach(b => b.onclick = () => { const l = LEVELS.find(x => x.id === b.dataset.id); if (!unlocked(l)) { toast('Tapusin muna ang naunang level para mabuksan ito.'); beep('bad'); return; } beep('click'); location.hash = 'lvl-' + l.id; });
    $$('#langSeg button').forEach(b => b.onclick = () => { P.lang = b.dataset.l; save(); homeView(); });
    $('#muteB').onclick = () => { P.mute = !P.mute; save(); homeView(); };
    $('#allB').onclick = () => { P.all = !P.all; save(); homeView(); };
    $('#resetB').onclick = () => {
      const b = modal('<h2>I-reset ang progreso?</h2><p>Mabubura ang lahat ng XP, bituin, code, at wiring na naka-save sa browser na ito.</p><div class="mrow"><button class="btn" data-x>Huwag</button><button class="btn warn" data-y>Oo, burahin</button></div>');
      b.querySelector('[data-x]').onclick = closeModal; b.querySelector('[data-y]').onclick = () => { P = DEF(); save(); closeModal(); homeView(); };
    };
    window.scrollTo(0, 0);
  }

  /* ===================== LEVEL ===================== */
  function sandboxLevel() {
    const sb = P.sandbox || { comps: [{ id: 's1', type: 'resistor', ohms: 220, x: 300, y: 222 }, { id: 's2', type: 'led', color: 'red', x: 370, y: 290 }, { id: 's3', type: 'button', x: 300, y: 430 }] };
    return { id: 'sandbox', ch: 0, type: 'build', sandbox: true, title: 'Sandbox: Malayang Laro', sub: 'Gumawa ng sariling proyekto', comps: sb.comps, pre: [],
      lesson: [{ h: 'Malayang laboratoryo', bata: ['Magdagdag ng parte gamit ang mga button sa ilalim ng circuit.', 'Pindutin ang parte para piliin: puwede mo itong tanggalin, o palitan ang value/kulay.', 'I-drag ang parte para ilipat.', 'Isulat ang sarili mong code at i-Upload!'], buhay: 'Ganito nagsisimula ang mga imbentor: subok, mali, ayos, ulit.', take: 'Walang maling sagot dito — mag-eksperimento! Ang simulator ang magsasabi kung may masusunog o magsho-short.' }],
      code: { c: Content.LEVELS[1].code.c, py: Content.LEVELS[1].code.py } };
  }

  function openLevel(lv) {
    stopRun();
    const saved = P.pos[lv.id] || {};
    const comps = JSON.parse(JSON.stringify(lv.comps || [])).map(c => saved[c.id] ? Object.assign(c, { x: saved[c.id][0], y: saved[c.id][1] }) : c);
    const wires = (P.wires[lv.id] || lv.pre || []).map(w => Object.assign({}, w));
    LV = { lv, circ: { comps, wires }, ui: {}, lang: P.lang, tab: 'lesson', sim: null, hint: 0, inputs: { pot: {}, light: 0.6, temp: 22 }, lastDiag: [], serial: '', light: lv.robotStart ? Object.assign({}, lv.robotStart.light) : null };
    for (const c of comps) if (c.type === 'pot') LV.inputs.pot[c.id] = c.value ?? 0.5;
    document.title = lv.title + ' · Arduino Laro-Aral';
    const isBuild = lv.type === 'build';
    app.innerHTML = '<div class="lv' + (isBuild ? '' : ' nocode') + '"><header class="top"><a class="btn sm" href="#home" aria-label="Bumalik sa mapa">←</a><h1>' + esc(lv.title) + '<small>' + esc(lv.sub) + '</small></h1>' +
      (lv.sandbox ? '' : '<span class="pill" style="color:#ffd166">' + (P.done[lv.id] ? starsTxt(P.stars[lv.id] || 1) : '☆☆☆') + '</span>') + '</header>' +
      '<nav class="tabs"><button class="tb-lesson on" data-t="lesson">Aral</button><button class="tb-bench" data-t="bench">' + (isBuild ? 'Circuit' : 'Gawain') + '</button><button class="tb-code" data-t="code">Code</button></nav>' +
      '<div class="panes"><section class="pane lesson show" id="pLesson"></section><section class="pane bench" id="pBench"></section><section class="pane code" id="pCode"></section></div>' +
      '<div class="actbar" id="act"></div></div>';
    $$('.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.t));
    renderLesson();
    if (isBuild) { renderBench(); renderCode(); }
    else if (lv.type === 'tour') tourBench();
    else if (lv.type === 'breadboard') bbBench();
    else if (lv.type === 'adc') adcBench();
    renderAct();
    if (innerWidth < 760 && P.done[lv.id] && isBuild) setTab('code');
  }
  function setTab(t) {
    LV.tab = t; $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $$('.pane').forEach(p => p.classList.remove('show'));
    ({ lesson: $('#pLesson'), bench: $('#pBench'), code: $('#pCode') })[t].classList.add('show');
    if (innerWidth >= 760 && t === 'bench') $('#pLesson').classList.add('show');
  }

  function lessonCard(c) {
    return '<article class="card"><h3>' + esc(c.h) + '</h3><div class="lab">Hakbang-hakbang (parang tinuturuan ang bata)</div><ol class="steps">' + c.bata.map(b => '<li>' + esc(b) + '</li>').join('') + '</ol>' +
      '<div class="lab">Halimbawa sa totoong buhay</div><div class="life">' + esc(c.buhay) + '</div><div class="lab">Main takeaway</div><div class="take">' + esc(c.take) + '</div>' +
      (c.py ? '<div class="lab">Kung sa Python</div><pre class="pyc">' + esc(c.py) + '</pre>' : '') + '</article>';
  }
  function renderLesson() {
    const lv = LV.lv; let s = '';
    if (lv.task) {
      s += '<article class="card task"><h3>Gawain</h3><p style="margin:0">' + esc(lv.task) + '</p>' + (lv.goals ? '<ul class="goals" id="goals">' + lv.goals.map(g => '<li>' + esc(g) + '</li>').join('') + '</ul>' : '') +
        (lv.guide ? '<details class="guide"><summary>Gabay sa Wiring (silipin kung nahihirapan)</summary><ol>' + lv.guide.map(g => '<li>' + esc(g) + '</li>').join('') + '</ol></details>' : '') +
        (lv.hints ? '<div class="mrow" style="justify-content:flex-start"><button class="btn sm" id="hintB">Pahiwatig (hint)</button>' + (innerWidth < 760 ? '<button class="btn sm pri" id="goBench">Pumunta sa ' + (lv.type === 'build' ? 'Circuit' : 'Gawain') + ' →</button>' : '') + '</div><div id="hintOut"></div>' : '') + '</article>';
    }
    lv.lesson.forEach((c, i) => { s += lessonCard(c); if (lv.widget === 'pwm' && i === 0) s += pwmWidget(); });
    if (!lv.task && innerWidth < 760) s += '<button class="btn pri" id="goBench" style="width:100%">Simulan ang Gawain →</button>';
    $('#pLesson').innerHTML = s;
    if ($('#hintB')) $('#hintB').onclick = showHint;
    if ($('#goBench')) $('#goBench').onclick = () => setTab('bench');
    if (lv.widget === 'pwm') bindPwm();
  }
  function showHint() {
    const h = LV.lv.hints || []; if (!h.length) return;
    const i = Math.min(LV.hint, h.length - 1); LV.hint++;
    $('#hintOut').innerHTML = say(esc(h[i]) + (LV.hint >= h.length ? '<br><small>(Iyan na ang huling pahiwatig.)</small>' : ''));
  }

  function renderAct() {
    const lv = LV.lv, a = $('#act');
    if (lv.type === 'build') {
      a.innerHTML = '<button class="btn pri" id="runB">▶ I-upload</button>' + (lv.sandbox ? '' : '<button class="btn go" id="chkB">✓ Suriin</button>');
      $('#runB').onclick = () => LV.sim ? stopRun() : startRun();
      if ($('#chkB')) $('#chkB').onclick = checkLevel;
    } else {
      a.innerHTML = '<button class="btn go" id="quizB"' + (LV.ready || P.done[lv.id] ? '' : ' disabled') + '>Sagutin ang Pagsusulit →</button>';
      $('#quizB').onclick = () => startQuiz(LV.actScore || 1);
    }
  }
  function setRunning(on) {
    const b = $('#runB'); if (!b) return;
    b.textContent = on ? '■ Ihinto' : '▶ I-upload'; b.classList.toggle('warn', on); b.classList.toggle('pri', !on);
  }

  /* ===================== CODE EDITOR ===================== */
  const C_KW = new Set('void int long float double boolean bool byte char String unsigned const static if else for while do switch case default break continue return true false word'.split(' '));
  const PY_KW = new Set('def if elif else while for in return global pass and or not True False None break continue import from'.split(' '));
  const API = new Set('pinMode digitalWrite digitalRead analogRead analogWrite delay delayMicroseconds millis micros map constrain min max abs random Serial begin print println setup loop range len int str float tone noTone pow sqrt'.split(' '));
  const CONSTS = new Set('HIGH LOW INPUT OUTPUT INPUT_PULLUP LED_BUILTIN A0 A1 A2 A3 A4 A5 PI'.split(' '));
  function highlight(code, lang) {
    const re = lang === 'py' ? /(#.*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(_{3,})|\b(\d+(?:\.\d+)?)\b|([A-Za-z_]\w*)/g
      : /(\/\/.*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(_{3,})|\b(\d+(?:\.\d+)?)\b|([A-Za-z_]\w*)/g;
    const kw = lang === 'py' ? PY_KW : C_KW; let out = '', last = 0, m;
    const span = (cls, t) => t.split('\n').map(x => x ? '<span class="' + cls + '">' + esc(x) + '</span>' : '').join('\n');
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index)); last = m.index + m[0].length;
      if (m[1]) out += span('c', m[1]); else if (m[2]) out += span('s', m[2]); else if (m[3]) out += '<span class="blank" style="background:#ffb70366;border-radius:3px">' + m[3] + '</span>';
      else if (m[4]) out += span('n', m[4]); else { const w = m[5]; out += kw.has(w) ? span('k', w) : API.has(w) ? span('f', w) : CONSTS.has(w) ? span('p', w) : esc(w); }
    }
    out += esc(code.slice(last));
    return out.split('\n').map((l, i) => '<span class="lnx" data-n="' + (i + 1) + '">' + l + '</span>').join('\n') + '\n';
  }
  function makeEditor(host, value, lang, onChange) {
    host.innerHTML = '<div class="ed"><div class="in"><div class="gut"></div><div class="area"><pre aria-hidden="true"></pre><textarea id="codeTA" aria-label="Code editor" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"></textarea></div></div></div>';
    const ta = $('textarea', host), pre = $('pre', host), gut = $('.gut', host);
    let L = lang, errs = [], cur = 0;
    const paint = () => {
      pre.innerHTML = highlight(ta.value, L);
      const n = ta.value.split('\n').length; gut.innerHTML = Array.from({ length: n }, (_, i) => '<div>' + (i + 1) + '</div>').join('');
      errs.forEach(e => { const el = pre.querySelector('[data-n="' + e + '"]'); if (el) el.classList.add('err'); });
    };
    ta.value = value; paint();
    ta.addEventListener('input', () => { errs = []; paint(); onChange(ta.value); });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Tab') { e.preventDefault(); ins(L === 'py' ? '    ' : '  '); }
      else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        const before = ta.value.slice(0, ta.selectionStart), line = before.slice(before.lastIndexOf('\n') + 1);
        let ind = line.match(/^\s*/)[0]; if (/[{:]\s*$/.test(line)) ind += L === 'py' ? '    ' : '  ';
        e.preventDefault(); ins('\n' + ind);
      }
    });
    function ins(t) { ta.focus(); let ok = false; try { ok = document.execCommand('insertText', false, t); } catch (e) { } if (!ok) { ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } }
    return {
      get: () => ta.value, set(v) { ta.value = v; errs = []; paint(); onChange(v); }, setLang(l) { L = l; paint(); }, ins,
      markErr(lines) { errs = lines.filter(Boolean); paint(); const first = pre.querySelector('.lnx.err'); if (first) first.scrollIntoView({ block: 'nearest' }); },
      markCur(n) { if (n === cur) return; const o = pre.querySelector('.lnx.cur'); if (o) o.classList.remove('cur'); cur = n; if (n) { const el = pre.querySelector('[data-n="' + n + '"]'); if (el) el.classList.add('cur'); } }
    };
  }
  function renderCode() {
    const lv = LV.lv, id = lv.id; P.codes[id] = P.codes[id] || {};
    const code = () => P.codes[id][LV.lang] ?? lv.code[LV.lang];
    $('#pCode').innerHTML = '<div class="codehead"><div class="seg" id="lseg"><button data-l="c">Arduino C++</button><button data-l="py">Python</button></div><span class="sp"></span><button class="btn sm" id="resetCode">I-reset ang code</button></div>' +
      '<div id="edHost"></div><div class="keys" id="keys"></div>' +
      '<div class="term-box" id="cons"><header><span id="consT">Output ng compiler</span></header><pre id="consP"><span class="t">Pindutin ang ▶ I-upload para i-compile at patakbuhin ang code mo.</span></pre></div>' +
      '<p class="small" id="langNote"></p>';
    LV.ed = makeEditor($('#edHost'), code(), LV.lang, v => { P.codes[id][LV.lang] = v; save(); });
    const syncLang = () => {
      $$('#lseg button').forEach(b => b.classList.toggle('on', b.dataset.l === LV.lang));
      const keys = LV.lang === 'py' ? [':', '(', ')', '=', '==', '"', '    ', 'HIGH', 'LOW', 'True', 'False', 'delay(', 'digitalWrite(', 'print(', '#'] : [';', '{', '}', '(', ')', '=', '==', '"', '<', '>', '++', 'HIGH', 'LOW', 'delay(', 'digitalWrite(', '//'];
      $('#keys').innerHTML = keys.map(k => '<button data-k="' + esc(k) + '">' + (k === '    ' ? 'Tab' : esc(k)) + '</button>').join('');
      $$('#keys button').forEach(b => b.onclick = () => LV.ed.ins(b.dataset.k));
      $('#langNote').textContent = LV.lang === 'py' ? 'Python mode: pareho ang pangalan ng mga utos (pinMode, digitalWrite, delay) para madaling ikumpara. Paalala: ang totoong Arduino Uno ay gumagamit ng C++; ang Python (MicroPython/CircuitPython) ay para sa ibang boards tulad ng ESP32 at Raspberry Pi Pico.' : 'Arduino C++: ito ang wikang ginagamit sa totoong Arduino IDE.';
    };
    syncLang();
    $$('#lseg button').forEach(b => b.onclick = () => { stopRun(); LV.lang = b.dataset.l; LV.ed.setLang(LV.lang); LV.ed.set(code()); syncLang(); });
    $('#resetCode').onclick = () => {
      const m = modal('<h2>I-reset ang code?</h2><p>Babalik sa orihinal na code ng level na ito (' + (LV.lang === 'py' ? 'Python' : 'C++') + ').</p><div class="mrow"><button class="btn" data-x>Huwag</button><button class="btn warn" data-y>I-reset</button></div>');
      m.querySelector('[data-x]').onclick = closeModal; m.querySelector('[data-y]').onclick = () => { delete P.codes[id][LV.lang]; LV.ed.set(lv.code[LV.lang]); closeModal(); };
    };
  }
  function consLog(html, reset) { const p = $('#consP'); if (!p) return; if (reset) p.innerHTML = ''; p.innerHTML += html + '\n'; p.scrollTop = p.scrollHeight; }
  function compileNow() {
    const lang = LV.lang, file = lang === 'py' ? 'main.py' : 'sketch.ino';
    consLog('<span class="t">Kino-compile ang ' + file + '…</span>', true);
    const r = Lang.compile(LV.ed.get(), lang);
    for (const w of r.warnings || []) consLog('<span class="w">' + file + ':' + w.line + ': warning: ' + esc(w.msg) + '</span>\n<span class="t">  → ' + esc(w.tl) + '</span>');
    if (r.errors.length) {
      for (const e of r.errors) consLog('<span class="e">' + file + ':' + e.line + ': error: ' + esc(e.msg) + '</span>\n<span class="t">  → ' + esc(e.tl) + '</span>');
      consLog('<span class="e">May ' + r.errors.length + ' error. Ayusin muna bago i-upload.</span>');
      LV.ed.markErr(r.errors.map(e => e.line)); beep('bad');
      if (innerWidth < 1200) setTab('code');
      return null;
    }
    LV.ed.markErr((r.warnings || []).map(w => w.line));
    consLog('<span class="g">Tapos mag-compile ✓</span>');
    return r;
  }

  /* ===================== WORKBENCH (circuit) ===================== */
  function renderBench() {
    const lv = LV.lv;
    let s = '';
    if (lv.robot) s += '<div class="svgwrap"><svg id="arena" viewBox="0 0 400 300"></svg></div><div class="wbar"><span class="msg">Pindutin kahit saan sa arena para ilipat ang ilaw. Ang robot ay may sensor sa A0 (kaliwa) at A1 (kanan).</span><button class="btn sm" id="rReset">I-reset ang robot</button></div>';
    else s += '<div class="svgwrap" id="sw"><svg id="cv" viewBox="0 0 420 780"><g id="root"></g></svg></div>' +
      '<div class="wbar"><span class="msg" id="wmsg">Pindutin ang isang bilog na dulo (terminal), tapos ang kabila, para magkabit ng wire.</span><button class="btn sm warn" id="delW" hidden>Tanggalin</button><button class="btn sm" id="zoomB">Zoom +</button><button class="btn sm" id="resetW">I-reset ang wiring</button></div>' +
      (lv.sandbox ? '<div class="tray" id="tray"></div><div class="tray" id="selTools"></div>' : '');
    s += '<div class="inputs" id="inputs"></div><div class="diag" id="diag"></div>' +
      '<div class="term-box"><header><span>Serial Monitor · 9600 baud</span><button class="btn" id="clrS">Linisin</button></header><pre id="serial"></pre></div>';
    $('#pBench').innerHTML = s;
    $('#clrS').onclick = () => { LV.serial = ''; $('#serial').textContent = ''; };
    if (lv.robot) { drawArena(); $('#arena').onclick = e => { const p = svgPt($('#arena'), e); LV.light = { x: Math.round(p.x), y: Math.round(p.y) }; if (LV.sim && LV.sim.robot) LV.sim.robot.light = LV.light; drawArena(); }; $('#rReset').onclick = () => { if (LV.sim) startRun(); else drawArena(); }; }
    else { bindCanvas(); drawCircuit(); }
    renderInputs();
    if (lv.sandbox) renderTray();
  }
  function svgPt(svg, e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
  function drawCircuit() {
    const svg = $('#cv'); if (!svg) return;
    const maxY = Math.max(520, ...LV.circ.comps.map(c => c.y + 80)); svg.setAttribute('viewBox', '0 0 420 ' + Math.ceil(maxY));
    $('#root').innerHTML = Circuit.render(LV.circ, LV.ui);
    paintDynamic();
    const dw = $('#delW'); if (dw) dw.hidden = !((LV.ui.selWire != null && !(LV.circ.wires[LV.ui.selWire] || {}).locked) || (LV.ui.selComp && LV.lv.sandbox));
    if (LV.lv.sandbox) renderSelTools();
  }
  function paintDynamic() {
    const svg = $('#cv'); if (!svg) return; const sim = LV.sim;
    Circuit.updateDynamic(svg, LV.circ, sim ? { an: sim.state(), burnt: sim.burnt, btn: id => sim.contact(id) || (sim.btns[id] && sim.btns[id].pressed), pot: id => sim.pots[id], d13: sim.pins[13].mode === 'OUTPUT' && sim.pins[13].duty > 0.5, tx: sim.t - sim.txT < 80, rx: LV.uploading, off: sim.halted }
      : { an: null, burnt: LV.lastBurnt || new Set(), btn: () => false, pot: id => LV.inputs.pot[id] ?? 0.5, rx: LV.uploading, tx: LV.uploading });
  }
  function bindCanvas() {
    const svg = $('#cv'); let drag = null;
    const nearest = (p, r) => { let best = null, bd = r; for (const t of Circuit.allTerms(LV.circ)) { const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < bd) { bd = d; best = t.key; } } return best; };
    const wrap = $('#sw');
    const scroller = () => { let el = wrap.parentElement; while (el && el !== document.body) { const o = getComputedStyle(el).overflowY; if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight) return el; el = el.parentElement; } return document.scrollingElement; };
    svg.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      const p = svgPt(svg, e), term = nearest(p, 15);
      const wEl = e.target.closest('[data-w]'), cEl = e.target.closest('.comp');
      drag = { p, term, w: wEl ? +wEl.dataset.w : null, comp: cEl ? cEl.dataset.id : null, moved: false, cx: e.clientX, cy: e.clientY };
      if (drag.comp && !term) {
        const c = LV.circ.comps.find(c => c.id === drag.comp);
        // Habang tumatakbo ang simulation, ang pagpindot sa button ay "pagpindot" talaga.
        // Kapag hindi tumatakbo, puwede itong piliin, ilipat o tanggalin gaya ng ibang parte.
        if (c.type === 'button' && LV.sim) { drag.press = true; pressBtn(c.id, true); }
        else drag.off = { x: p.x - c.x, y: p.y - c.y };
      }
      if (!drag.off && !drag.press) { // terminal, wire o bakanteng lugar: tap = piliin, swipe = gumalaw (scroll)
        const sc = scroller();
        drag.pan = { sl: wrap.scrollLeft, st: wrap.scrollTop, sc, ps: sc.scrollTop };
      }
      try { svg.setPointerCapture(e.pointerId); } catch (er) { }
    });
    svg.addEventListener('pointermove', e => {
      if (!drag) return;
      if (drag.pan) {
        const dx = e.clientX - drag.cx, dy = e.clientY - drag.cy;
        if (!drag.moved && Math.hypot(dx, dy) < 8) return;
        drag.moved = true; wrap.classList.add('panning');
        const P0 = drag.pan; wrap.scrollLeft = P0.sl - dx;
        const want = P0.st - dy; wrap.scrollTop = want; P0.sc.scrollTop = P0.ps + (want - wrap.scrollTop);
        return;
      }
      if (!drag.off || drag.term) return;
      const p = svgPt(svg, e); if (!drag.moved && Math.hypot(p.x - drag.p.x, p.y - drag.p.y) < 6) return;
      drag.moved = true; const c = LV.circ.comps.find(c => c.id === drag.comp);
      c.x = Math.round(Math.max(30, Math.min(400, p.x - drag.off.x))); c.y = Math.round(Math.max(40, Math.min(900, p.y - drag.off.y)));
      $('#root').innerHTML = Circuit.render(LV.circ, LV.ui); paintDynamic();
    });
    const up = () => {
      if (!drag) return; const d = drag; drag = null; wrap.classList.remove('panning');
      if (d.press) { pressBtn(d.comp, false); return; }
      if (d.pan && d.moved) return;
      if (d.moved) { const c = LV.circ.comps.find(c => c.id === d.comp); (P.pos[LV.lv.id] = P.pos[LV.lv.id] || {})[c.id] = [c.x, c.y]; if (LV.lv.sandbox) saveSandbox(); save(); drawCircuit(); return; }
      if (d.term) tapTerm(d.term);
      else if (d.w != null) { LV.ui.selWire = d.w; LV.ui.selTerm = null; LV.ui.selComp = null; const w = LV.circ.wires[d.w]; wmsg('Wire: ' + Circuit.termName(LV.circ, w.a) + ' ↔ ' + Circuit.termName(LV.circ, w.b) + (w.locked ? ' — naka-lock (bahagi ng handang circuit)' : ' — pindutin ang Tanggalin para alisin.')); drawCircuit(); }
      else if (d.comp && LV.lv.sandbox) { LV.ui.selComp = d.comp; LV.ui.selWire = null; LV.ui.selTerm = null; const c = LV.circ.comps.find(c => c.id === d.comp); wmsg('Napili: ' + Circuit.partLabel(c) + '. Pindutin ang Tanggalin para alisin, o i-drag para ilipat.'); drawCircuit(); }
      else if (d.comp) { const c = LV.circ.comps.find(c => c.id === d.comp); wmsg(c.type === 'button' ? 'Pindutin ang ▶ I-upload muna, tapos pindutin ang button para gamitin ito.' : 'I-drag ang parte para ilipat. Para magkabit ng wire, pindutin ang bilog na dulo nito.'); }
      else { const had = LV.ui.selWire != null || LV.ui.selTerm || LV.ui.selComp; LV.ui.selWire = null; LV.ui.selTerm = null; LV.ui.selComp = null; if (had) wmsg('Pindutin ang isang bilog na dulo (terminal), tapos ang kabila, para magkabit ng wire.'); drawCircuit(); }
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', () => { if (drag && drag.press) pressBtn(drag.comp, false); drag = null; wrap.classList.remove('panning'); });
    $('#delW').onclick = () => {
      const i = LV.ui.selWire;
      if (i != null) { LV.circ.wires.splice(i, 1); LV.ui.selWire = null; wiresChanged(); wmsg('Natanggal ang wire.'); return; }
      if (LV.ui.selComp && LV.lv.sandbox) removeComp(LV.ui.selComp);
    };
    $('#zoomB').onclick = () => {
      const z = wrap.classList.toggle('zoom'); $('#zoomB').textContent = z ? 'Zoom −' : 'Zoom +';
      if (z) { const t = LV.ui.selTerm && Circuit.allTerms(LV.circ).find(t => t.key === LV.ui.selTerm); const vb = svg.viewBox.baseVal, k = svg.clientWidth / vb.width;
        if (t) { wrap.scrollLeft = t.x * k - wrap.clientWidth / 2; wrap.scrollTop = t.y * k - wrap.clientHeight / 2; } }
      wmsg(z ? 'Naka-zoom: i-swipe ang board para gumalaw. Pindutin ang Zoom − para bumalik.' : 'Pindutin ang isang bilog na dulo (terminal), tapos ang kabila, para magkabit ng wire.');
    };
    $('#resetW').onclick = () => {
      const m = modal('<h2>I-reset ang wiring?</h2><p>Babalik ang circuit sa simula ng level (mabubura ang mga wire na ginawa mo).</p><div class="mrow"><button class="btn" data-x>Huwag</button><button class="btn warn" data-y>I-reset</button></div>');
      m.querySelector('[data-x]').onclick = closeModal; m.querySelector('[data-y]').onclick = () => { LV.circ.wires = (LV.lv.pre || []).map(w => Object.assign({}, w)); delete P.pos[LV.lv.id]; closeModal(); wiresChanged(); };
    };
  }
  const wmsg = t => { const m = $('#wmsg'); if (m) m.textContent = t; };
  function tapTerm(k) {
    const ui = LV.ui; ui.selWire = null;
    if (!ui.selTerm) { ui.selTerm = k; beep('click'); wmsg('Napili: ' + Circuit.termName(LV.circ, k) + '. Ngayon pindutin ang kabilang dulo.'); }
    else if (ui.selTerm === k) { ui.selTerm = null; wmsg('Kinansela.'); }
    else {
      const a = ui.selTerm; ui.selTerm = null;
      if (LV.circ.wires.some(w => (w.a === a && w.b === k) || (w.a === k && w.b === a))) wmsg('May wire na diyan.');
      else { LV.circ.wires.push({ a, b: k }); beep('wire'); wmsg('Naikabit: ' + Circuit.termName(LV.circ, a) + ' ↔ ' + Circuit.termName(LV.circ, k)); wiresChanged(true); return; }
    }
    drawCircuit();
  }
  function wiresChanged() {
    P.wires[LV.lv.id] = LV.circ.wires; save();
    if (LV.sim) { LV.sim.circ = LV.circ; LV.sim.nets = Circuit.buildNets(LV.circ); LV.sim.cache = null; }
    drawCircuit();
  }
  function pressBtn(id, on) {
    if (LV.sim) LV.sim.press(id, on);
    const hb = $('[data-hold="' + id + '"]'); if (hb) hb.classList.toggle('on', on);
    paintDynamic();
  }
  function renderInputs() {
    const box = $('#inputs'); if (!box) return; let s = '';
    const cs = LV.circ.comps;
    for (const c of cs) if (c.type === 'button') s += '<div class="inp"><label>Button (' + esc(c.id) + ')</label><button class="hold" data-hold="' + c.id + '">Pindutin at hawakan</button></div>';
    for (const c of cs) if (c.type === 'pot') s += '<div class="inp"><label for="pot_' + c.id + '">Potentiometer <output id="po_' + c.id + '">' + Math.round((LV.inputs.pot[c.id] ?? .5) * 100) + '%</output></label><input type="range" id="pot_' + c.id + '" min="0" max="100" value="' + Math.round((LV.inputs.pot[c.id] ?? .5) * 100) + '"></div>';
    if (cs.some(c => c.type === 'ldr')) s += '<div class="inp"><label for="lightR">Liwanag sa paligid <output id="lo">' + Math.round(LV.inputs.light * 100) + '%</output></label><input type="range" id="lightR" min="0" max="100" value="' + Math.round(LV.inputs.light * 100) + '"></div>';
    if (cs.some(c => c.type === 'tmp36')) s += '<div class="inp"><label for="tempR">Temperatura <output id="to">' + LV.inputs.temp + '°C</output></label><input type="range" id="tempR" min="0" max="40" value="' + LV.inputs.temp + '"></div>';
    box.innerHTML = s;
    $$('[data-hold]', box).forEach(b => {
      const id = b.dataset.hold;
      b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (er) { } pressBtn(id, true); });
      ['pointerup', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => pressBtn(id, false)));
      b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pressBtn(id, true); } });
      b.addEventListener('keyup', () => pressBtn(id, false));
    });
    for (const c of cs) if (c.type === 'pot') $('#pot_' + c.id).oninput = e => { const v = e.target.value / 100; LV.inputs.pot[c.id] = v; $('#po_' + c.id).textContent = e.target.value + '%'; if (LV.sim) { LV.sim.pots[c.id] = v; LV.sim.cache = null; } paintDynamic(); };
    if ($('#lightR')) $('#lightR').oninput = e => { LV.inputs.light = e.target.value / 100; $('#lo').textContent = e.target.value + '%'; if (LV.sim) { LV.sim.light = LV.inputs.light; LV.sim.cache = null; } };
    if ($('#tempR')) $('#tempR').oninput = e => { LV.inputs.temp = +e.target.value; $('#to').textContent = e.target.value + '°C'; if (LV.sim) { LV.sim.temp = LV.inputs.temp; LV.sim.cache = null; } };
  }
  function renderDiag(list, extra) {
    const d = $('#diag'); if (!d) return;
    d.innerHTML = (extra || '') + list.map(m => '<div class="dg ' + (m.lvl === 'err' ? 'err' : 'warn') + '">' + esc(m.msg) + '</div>').join('');
  }

  /* ---- robot arena ---- */
  function drawArena() {
    const svg = $('#arena'); if (!svg) return;
    const R = LV.sim && LV.sim.robot ? LV.sim.robot : Object.assign({}, LV.lv.robotStart, { light: LV.light, path: [] });
    const L = R.light;
    let s = '<defs><radialGradient id="lg"><stop offset="0" stop-color="#fff6c2"/><stop offset=".35" stop-color="#ffd166" stop-opacity=".8"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient></defs>';
    s += '<rect width="400" height="300" fill="var(--code-bg)"/>';
    for (let x = 0; x <= 400; x += 25) s += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="300" stroke="var(--line)" stroke-width="1"/>';
    for (let y = 0; y <= 300; y += 25) s += '<line x1="0" y1="' + y + '" x2="400" y2="' + y + '" stroke="var(--line)" stroke-width="1"/>';
    s += '<circle cx="' + L.x + '" cy="' + L.y + '" r="90" fill="url(#lg)"/><circle cx="' + L.x + '" cy="' + L.y + '" r="12" fill="#ffd166" stroke="#b07800" stroke-width="3"/>';
    if (R.path && R.path.length > 1) s += '<polyline points="' + R.path.map(p => p.join(',')).join(' ') + '" fill="none" stroke="#00979c" stroke-width="2" stroke-dasharray="4 4"/>';
    const deg = R.h * 180 / Math.PI;
    s += '<g transform="translate(' + R.x.toFixed(1) + ' ' + R.y.toFixed(1) + ') rotate(' + deg.toFixed(1) + ')"><rect x="-18" y="-20" width="12" height="40" rx="4" fill="#263238" transform="translate(0 -4) scale(1 .2)"/>' +
      '<rect x="-14" y="-26" width="28" height="8" rx="3" fill="#263238"/><rect x="-14" y="18" width="28" height="8" rx="3" fill="#263238"/>' +
      '<rect x="-20" y="-18" width="40" height="36" rx="9" fill="#00979c" stroke="#005c61" stroke-width="3"/><rect x="-10" y="-10" width="16" height="20" rx="2" fill="#0b3c40"/>' +
      '<circle cx="18" cy="-9" r="4" fill="#f4e3c1" stroke="#a88a52"/><circle cx="18" cy="9" r="4" fill="#f4e3c1" stroke="#a88a52"/></g>';
    if (R.reached) s += '<text x="200" y="28" text-anchor="middle" style="font:800 20px \'Baloo 2\';fill:var(--ok)">Nakarating sa ilaw!</text>';
    svg.innerHTML = s;
  }

  /* ---- sandbox ---- */
  const SB_PARTS = [['led', 'LED', { color: 'red' }], ['resistor', 'Resistor', { ohms: 220 }], ['button', 'Button', {}], ['pot', 'Pot', { value: 0.5 }], ['ldr', 'Photoresistor', {}], ['tmp36', 'TMP36', {}], ['rgb', 'RGB LED', {}], ['npn', 'Transistor', {}], ['diode', 'Diode', {}], ['motor', 'Motor', {}], ['battery', '9V Battery', {}], ['hbridge', 'H-Bridge', {}]];
  function saveSandbox() { P.sandbox = { comps: LV.circ.comps }; P.wires.sandbox = LV.circ.wires; save(); }
  function renderTray() {
    $('#tray').innerHTML = '<span class="small" style="align-self:center;flex:none">Magdagdag:</span>' + SB_PARTS.map(p => '<button class="btn sm" data-add="' + p[0] + '">+ ' + p[1] + '</button>').join('');
    $$('[data-add]').forEach(b => b.onclick = () => {
      const def = SB_PARTS.find(p => p[0] === b.dataset.add); let n = 1; while (LV.circ.comps.some(c => c.id === 's' + n)) n++;
      const slots = [[300, 140], [300, 260], [300, 380], [100, 590], [230, 590], [350, 590], [100, 700], [230, 700], [350, 700], [300, 470]];
      const free = slots.find(([x, y]) => !LV.circ.comps.some(c => Math.hypot(c.x - x, c.y - y) < 60)) || [220, 820];
      LV.circ.comps.push(Object.assign({ id: 's' + n, type: def[0], x: free[0], y: free[1] }, def[2])); saveSandbox(); stopRun(); drawCircuit(); renderInputs();
      wmsg('Nadagdag ang ' + def[1] + '. I-drag para ilipat.');
    });
  }
  function removeComp(id) {
    const c = LV.circ.comps.find(x => x.id === id); if (!c) return;
    stopRun(); LV.circ.comps = LV.circ.comps.filter(x => x !== c); LV.circ.wires = LV.circ.wires.filter(w => !w.a.startsWith(c.id + '.') && !w.b.startsWith(c.id + '.'));
    LV.ui.selComp = null; saveSandbox(); drawCircuit(); renderInputs(); wmsg('Natanggal ang ' + Circuit.partLabel(c) + '.'); beep('click');
  }
  function renderSelTools() {
    const box = $('#selTools'); if (!box) return; const c = LV.circ.comps.find(c => c.id === LV.ui.selComp);
    if (!c) { box.innerHTML = ''; return; }
    if (c.type !== 'resistor' && c.type !== 'led') { box.innerHTML = ''; return; }
    box.innerHTML = '<span class="small" style="align-self:center;flex:none">' + esc(Circuit.partLabel(c)) + ':</span>' +
      (c.type === 'resistor' ? '<button class="btn sm" id="cyC">Palitan ang value (' + (c.ohms >= 1000 ? c.ohms / 1000 + 'kΩ' : c.ohms + 'Ω') + ')</button>' : '<button class="btn sm" id="cyC">Palitan ang kulay</button>');
    if ($('#cyC')) $('#cyC').onclick = () => {
      if (c.type === 'resistor') { const v = [220, 1000, 10000]; c.ohms = v[(v.indexOf(c.ohms) + 1) % 3]; }
      else { const k = Object.keys(Circuit.LED_COL); c.color = k[(k.indexOf(c.color) + 1) % k.length]; }
      saveSandbox(); if (LV.sim) LV.sim.cache = null; drawCircuit();
    };
  }

  /* ===================== PAGPAPATAKBO ===================== */
  let raf = 0, diagT = 0;
  function stopRun() {
    if (LV && LV.sim) { LV.lastBurnt = LV.sim.burnt; LV.sim.stop(); LV.sim = null; }
    cancelAnimationFrame(raf); LV && (LV.uploading = false);
    if (LV) { setRunning(false); if (LV.ed) LV.ed.markCur(0); paintDynamic(); }
  }
  async function startRun() {
    stopRun();
    const comp = compileNow(); if (!comp) return;
    const lang = LV.lang, file = lang === 'py' ? 'main.py' : 'sketch.ino';
    consLog('<span class="t">Ina-upload sa Arduino Uno…</span>');
    LV.uploading = true; paintDynamic(); setRunning(true);
    const me = LV; await sleep(550); if (LV !== me) return;
    LV.uploading = false; consLog('<span class="g">Tapos mag-upload. Tumatakbo na ang ' + file + '!</span>');
    if (innerWidth < 760) setTab('bench');
    LV.serial = ''; $('#serial').textContent = '';
    const opts = { realtime: true, speed: 1, lang, light: LV.inputs.light, temp: LV.inputs.temp, onSerial: s => { LV.serial += s; if (LV.serial.length > 9000) LV.serial = LV.serial.slice(-7000); LV.serDirty = true; } };
    if (LV.lv.robot) opts.robot = Object.assign({}, LV.lv.robotStart, { light: LV.light || LV.lv.robotStart.light });
    const sim = new Runtime.Sim(LV.circ, opts); LV.sim = sim;
    for (const id in LV.inputs.pot) sim.pots[id] = LV.inputs.pot[id];
    $$('.hold.on').forEach(b => sim.press(b.dataset.hold, true));
    beep('click'); loopFrame();
    const r = await sim.run(comp.factory);
    if (LV !== me || LV.sim !== sim) return;
    LV.lastBurnt = sim.burnt; LV.sim = null; setRunning(false); cancelAnimationFrame(raf); LV.ed.markCur(0);
    if (!r.ok) { const e = r.error; consLog('<span class="e">' + file + ':' + e.line + ': runtime error: ' + esc(e.msg) + '</span>\n<span class="t">  → ' + esc(e.tl) + '</span>'); LV.ed.markErr([e.line]); beep('bad'); toast('Huminto ang code dahil sa error. Tingnan ang Code tab.'); }
    if (r.halted === 'short') { renderDiag(sim.diag()); consLog('<span class="e">Nag-shutdown ang Arduino: SHORT CIRCUIT!</span>'); beep('bad'); toast('SHORT CIRCUIT! Nag-shutdown ang Arduino.'); }
    paintDynamic();
  }
  function loopFrame() {
    const sim = LV && LV.sim; if (!sim) return;
    if (LV.lv.robot) drawArena(); else paintDynamic();
    LV.ed.markCur(sim.line);
    if (LV.serDirty) { const p = $('#serial'); p.textContent = LV.serial; p.scrollTop = p.scrollHeight; LV.serDirty = false; }
    const n = performance.now();
    if (n - diagT > 300) {
      diagT = n; const dg = sim.diag(); LV.lastDiag = dg;
      renderDiag(dg, sim.serialNoBegin ? '<div class="dg warn">Gumamit ka ng Serial.print pero walang Serial.begin(9600) sa setup() — kaya walang lumalabas sa Serial Monitor.</div>' : '');
      if (sim.burnt.size && !LV.burnToast) { LV.burnToast = true; beep('bad'); toast('May nasunog na piyesa! Basahin ang babala sa ilalim ng circuit.'); }
    }
    raf = requestAnimationFrame(loopFrame);
  }

  /* ===================== PAGSUSURI ===================== */
  async function checkLevel() {
    const lv = LV.lv; if (!lv.test) return;
    stopRun();
    const comp = compileNow(); if (!comp) return;
    consLog('<span class="t">Sinusuri ang proyekto mo (simulation ng ' + (lv.test.duration / 1000) + ' segundo)…</span>');
    $('#chkB').disabled = true;
    const circ = JSON.parse(JSON.stringify(LV.circ));
    const test = Object.assign({}, lv.test, lv.robot ? { robot: lv.test.robot } : {});
    const { sim, r } = await Runtime.runTest(circ, comp.factory, test, LV.lang);
    $('#chkB').disabled = false;
    const rec = { snaps: sim.snaps, writes: sim.writes, serial: sim.serial, sim, diag: sim.diag() };
    let res; try { res = lv.test.check(rec); } catch (e) { res = [{ ok: false, msg: 'Hindi masuri: ' + e.message }]; }
    if (!r.ok) res.unshift({ ok: false, msg: 'Huminto ang code: ' + r.error.tl + ' (linya ' + r.error.line + ')' });
    const pass = r.ok && res.every(x => x.ok);
    P.attempts[lv.id] = (P.attempts[lv.id] || 0) + 1; save();
    res.forEach((x, i) => { const li = $$('#goals li')[i]; if (li) li.classList.toggle('ok', x.ok); });
    const list = '<div class="diag">' + res.map(x => '<div class="dg ' + (x.ok ? 'okk' : 'err') + '">' + esc(x.msg) + '</div>').join('') + '</div>';
    if (pass) {
      beep('ok'); confetti();
      const m = modal('<h2>Pasado! Gumagana!</h2>' + say(['Ang galing mo! Parang totoong inhinyero!', 'Wow! Tama ang circuit at code mo!', 'Ayos! Gumana sa unang subok ng simulator!'][Math.floor(Math.random() * 3)]) + list + '<div class="mrow"><button class="btn" data-x>Manatili muna</button><button class="btn go" data-q>Sagutin ang Pagsusulit →</button></div>');
      m.querySelector('[data-x]').onclick = closeModal; m.querySelector('[data-q]').onclick = () => startQuiz(P.attempts[lv.id] <= 2 ? 2 : 1);
    } else {
      beep('bad');
      const dg = rec.diag.filter(d => d.lvl === 'err' || d.lvl === 'warn');
      const extra = sim.serialNoBegin ? [{ msg: 'Gumamit ka ng Serial.print pero walang Serial.begin(9600) sa setup().' }] : [];
      const why = dg.concat(extra);
      const m = modal('<h2>Hindi pa tama — ayos lang!</h2>' + say('Bawat mali ay aral. Tingnan natin kung saan nagkamali:', 'sad') + list +
        (why.length ? '<h3 style="margin:12px 0 6px">Bakit? (ang nakita ng simulator)</h3><div class="diag">' + why.map(d => '<div class="dg warn">' + esc(d.msg) + '</div>').join('') + '</div>' : '<p class="small">Tip: I-upload (▶) para mapanood ang nangyayari, at tingnan ang Serial Monitor.</p>') +
        '<div class="mrow"><button class="btn" data-h>Pahiwatig</button>' + (P.attempts[lv.id] >= 3 ? '<button class="btn" data-s>Ipakita ang sagot</button>' : '') + '<button class="btn pri" data-x>Subukan ulit</button></div><div id="mh"></div>');
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-h]').onclick = () => { const h = lv.hints || []; const i = Math.min(LV.hint, h.length - 1); LV.hint++; $('#mh').innerHTML = say(esc(h[i] || 'Basahin muli ang Gawain at ang Gabay sa Wiring.')); };
      if (m.querySelector('[data-s]')) m.querySelector('[data-s]').onclick = showSolution;
    }
  }
  function showSolution() {
    const lv = LV.lv, s = solution(lv, LV.lang);
    const m = modal('<h2>Ipakita ang sagot?</h2>' + say('Puwede kong ipakita ang tamang code at wiring. Pero 1 bituin na lang ang makukuha mo sa level na ito. Pag-aralan mo itong mabuti!') + '<div class="mrow"><button class="btn" data-x>Susubukan ko pa</button><button class="btn warn" data-y>Ipakita</button></div>');
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('[data-y]').onclick = () => {
      LV.usedSol = true; P.codes[lv.id] = P.codes[lv.id] || {}; LV.ed.set(s.code);
      if (!lv.robot) { LV.circ.wires = s.wires; wiresChanged(); }
      closeModal(); toast('Nailagay ang sagot. Basahin ang code, tapos pindutin ang ✓ Suriin.', 3500);
    };
  }

  /* ===================== PAGSUSULIT ===================== */
  function startQuiz(actScore) {
    const lv = LV.lv, qs = lv.quiz || []; let i = 0, perfect = true;
    const show = () => {
      if (i >= qs.length) return finish();
      const q = qs[i];
      const m = modal('<h2>Pagsusulit ' + (i + 1) + '/' + qs.length + '</h2><p style="font-weight:800;font-size:18px">' + esc(q.q) + '</p><div class="opts">' + q.opts.map((o, k) => '<button class="opt" data-k="' + k + '">' + esc(o) + '</button>').join('') + '</div><div id="qwhy"></div><div class="mrow"><button class="btn pri" id="qn" hidden>Susunod →</button></div>', false);
      let answered = false;
      $$('.opt', m).forEach(b => b.onclick = () => {
        if (answered) return; const k = +b.dataset.k;
        if (k === q.a) { answered = true; b.classList.add('right'); beep('ok'); $('#qwhy').innerHTML = say('Tama! ' + esc(q.why)); $('#qn').hidden = false; $('#qn').focus(); }
        else { perfect = false; b.classList.add('wrong'); beep('bad'); $('#qwhy').innerHTML = say('Hindi iyan. Subukan ulit! Pahiwatig: ' + esc(q.why.split('.')[0]) + '.', 'sad'); }
      });
      $('#qn').onclick = () => { i++; show(); };
    };
    const finish = () => {
      let stars = 1 + (actScore >= 2 ? 1 : 0) + (perfect ? 1 : 0); if (LV.usedSol) stars = 1;
      const prev = P.stars[lv.id] || 0, first = !P.done[lv.id];
      const gain = Math.max(0, stars - prev) * 10 + (first ? 20 : 0);
      P.stars[lv.id] = Math.max(prev, stars); P.done[lv.id] = true; P.xp += gain; save();
      beep('star'); confetti();
      const nx = nextLevel(lv);
      const m = modal('<h2>Tapos ang level!</h2><div class="bigstars">' + '★'.repeat(stars) + '<span class="off">' + '★'.repeat(3 - stars) + '</span></div>' +
        say((gain ? '+' + gain + ' XP! ' : '') + (stars === 3 ? 'Perpekto! Tatlong bituin!' : 'Magaling! ' + (LV.usedSol ? 'Subukan ulit nang walang sagot para sa 3 bituin.' : 'Subukan ulit para sa mas maraming bituin.'))) +
        '<div class="mrow"><a class="btn" href="#home">Mapa</a>' + (nx ? '<a class="btn go" href="#lvl-' + nx.id + '">Susunod: ' + esc(nx.title) + ' →</a>' : '') + '</div>', false);
      $$('a', m).forEach(a => a.addEventListener('click', closeModal));
    };
    show();
  }

  /* ===================== TOUR ===================== */
  function tourBench() {
    const lv = LV.lv; const found = new Set(); let mode = 'explore', target = null, mistakes = 0;
    const hot = lv.hotspots.map(h => '<rect class="hot" data-h="' + h.id + '" x="' + h.x + '" y="' + h.y + '" width="' + h.w + '" height="' + h.h + '" rx="6"/>').join('');
    $('#pBench').innerHTML = '<div class="codehead"><div class="seg" id="tseg"><button data-m="explore" class="on">Galugarin</button><button data-m="game">Laro: Hanapin!</button></div></div><div id="tinfo" class="card stick" style="margin:0 0 12px;min-height:96px" aria-live="polite"></div><div class="svgwrap fit"><svg id="tv" viewBox="0 0 210 512"><g>' + Circuit.render({ comps: [], wires: [] }, { hot, noTerms: true }) + '</g></svg></div>';
    const info = (html) => $('#tinfo').innerHTML = html;
    const explore = () => info(say('Pindutin ang kahit anong bahagi ng Arduino para malaman kung ano ito! Kapag handa ka na, subukan ang "Laro: Hanapin!"'));
    const ask = () => {
      const left = lv.hotspots.filter(h => !found.has(h.id));
      if (found.size >= 6 || !left.length) { LV.ready = true; LV.actScore = mistakes <= 2 ? 2 : 1; renderAct(); beep('star'); info(say('Nahanap mo lahat! ' + (mistakes ? mistakes + ' mali lang.' : 'Walang mali!') + ' Ngayon, sagutin ang pagsusulit.')); return; }
      target = left[Math.floor(Math.random() * left.length)];
      info('<h3>Hanapin: ' + esc(target.name) + '</h3><p class="small">Nahanap: ' + found.size + '/6 · Mali: ' + mistakes + '</p>');
    };
    $$('#tseg button').forEach(b => b.onclick = () => { mode = b.dataset.m; $$('#tseg button').forEach(x => x.classList.toggle('on', x === b)); $$('.hot').forEach(x => x.classList.remove('on', 'good')); found.clear(); mistakes = 0; mode === 'game' ? ask() : explore(); });
    $('#tv').addEventListener('click', e => {
      const r = e.target.closest('.hot'); if (!r) return; const h = lv.hotspots.find(x => x.id === r.dataset.h);
      if (mode === 'explore') { $$('.hot').forEach(x => x.classList.toggle('on', x === r)); beep('click'); info('<h3>' + esc(h.name) + '</h3><p style="margin:0">' + esc(h.info) + '</p>'); LV.ready = true; LV.actScore = LV.actScore || 1; renderAct(); }
      else if (target) {
        if (h.id === target.id) { found.add(h.id); r.classList.add('good'); beep('ok'); toast('Tama! ' + h.name); ask(); }
        else { mistakes++; beep('bad'); info('<h3>Hanapin: ' + esc(target.name) + '</h3><p>Hindi iyan — iyan ang <b>' + esc(h.name) + '</b>: ' + esc(h.info) + '</p><p class="small">Nahanap: ' + found.size + '/6 · Mali: ' + mistakes + '</p>'); }
      }
    });
    explore();
  }

  /* ===================== BREADBOARD ===================== */
  function bbBench() {
    const cols = 12, sp = 24, x0 = 40, rows = 'abcdefghij';
    const Y = { tp: 30, tn: 54, bn: 410, bp: 434 }; const rowY = r => { const i = rows.indexOf(r); return 100 + i * sp + (i >= 5 ? 22 : 0); };
    const group = id => /^(tp|tn|bp|bn)/.test(id) ? id.slice(0, 2) : id.slice(1) + (rows.indexOf(id[0]) < 5 ? 'L' : 'R');
    const holes = [];
    for (const r of ['tp', 'tn', 'bn', 'bp']) for (let c = 1; c <= cols; c++) holes.push({ id: r + c, x: x0 + (c - 1) * sp, y: Y[r] });
    for (const r of rows) for (let c = 1; c <= cols; c++) holes.push({ id: r + c, x: x0 + (c - 1) * sp, y: rowY(r) });
    let s = '<rect x="10" y="10" width="' + (cols * sp + 36) + '" height="446" rx="12" fill="#f4f1e8" stroke="#d8d2c0" stroke-width="2"/>';
    s += '<rect x="20" y="225" width="' + (cols * sp + 16) + '" height="14" rx="4" fill="#e3dcc8"/>';
    for (const [k, col] of [['tp', '#e53935'], ['tn', '#1e88e5'], ['bn', '#1e88e5'], ['bp', '#e53935']]) s += '<line x1="26" y1="' + (Y[k] + (k.endsWith('p') ? -12 : 12) * (k[0] === 't' ? 1 : -1)) + '" x2="' + (x0 + cols * sp - 10) + '" y2="' + (Y[k] + (k.endsWith('p') ? -12 : 12) * (k[0] === 't' ? 1 : -1)) + '" stroke="' + col + '" stroke-width="2"/><text x="18" y="' + (Y[k] + 4) + '" style="font:800 12px Nunito;fill:' + col + '">' + (k.endsWith('p') ? '+' : '−') + '</text>';
    for (const r of rows) s += '<text x="22" y="' + (rowY(r) + 4) + '" style="font:700 11px Nunito;fill:#8a826b">' + r + '</text>';
    for (let c = 1; c <= cols; c++) s += '<text x="' + (x0 + (c - 1) * sp) + '" y="86" text-anchor="middle" style="font:700 10px Nunito;fill:#8a826b">' + c + '</text>';
    for (const h of holes) s += '<rect class="bb-hole" data-id="' + h.id + '" x="' + (h.x - 6) + '" y="' + (h.y - 6) + '" width="12" height="12" rx="2" fill="#3b3a36"/>';
    $('#pBench').innerHTML = '<div class="codehead"><div class="seg" id="bseg"><button data-m="explore" class="on">Galugarin</button><button data-m="game">Laro: Konektado ba?</button></div></div><div id="binfo" class="card stick" style="margin:0 0 12px;min-height:96px" aria-live="polite"></div><div class="svgwrap fit"><svg id="bbv" viewBox="0 0 ' + (cols * sp + 56) + ' 466">' + s + '<g id="bbhl"></g></svg></div>';
    const info = html => $('#binfo').innerHTML = html;
    const hl = (ids, col) => $('#bbhl').innerHTML = holes.filter(h => ids.includes(h.id)).map(h => '<rect x="' + (h.x - 8) + '" y="' + (h.y - 8) + '" width="16" height="16" rx="4" fill="none" stroke="' + col + '" stroke-width="3"/>').join('');
    const groupName = g => ({ tp: 'ang buong + na linya sa itaas', tn: 'ang buong − na linya sa itaas', bp: 'ang buong + na linya sa ibaba', bn: 'ang buong − na linya sa ibaba' }[g] || ('hanay ' + parseInt(g) + ', ' + (g.endsWith('L') ? 'a–e' : 'f–j')));
    let mode = 'explore', round = 0, score = 0, pair = null;
    const explore = () => info(say('Pindutin ang kahit anong butas. Makikita mo kung aling mga butas ang magkadugtong sa ilalim!'));
    const newPair = () => {
      if (round >= 6) { LV.ready = true; LV.actScore = score >= 5 ? 2 : 1; renderAct(); beep('star'); info(say('Tapos! ' + score + '/6 ang tama. Sagutin na ang pagsusulit.')); hl([], ''); return; }
      const a = holes[Math.floor(Math.random() * holes.length)]; const same = Math.random() < 0.5;
      const pool = holes.filter(h => h.id !== a.id && (group(h.id) === group(a.id)) === same && (same || Math.abs(h.x - a.x) + Math.abs(h.y - a.y) < 110));
      const b = pool[Math.floor(Math.random() * pool.length)] || holes.find(h => h.id !== a.id && group(h.id) === group(a.id));
      pair = [a, b]; hl([a.id, b.id], '#ff5a5f');
      info('<h3>Round ' + (round + 1) + '/6: Konektado ba ang dalawang butas na may pulang kahon?</h3><div class="mrow" style="justify-content:flex-start"><button class="btn go" data-a="1">Oo, konektado</button><button class="btn" data-a="0">Hindi</button></div><p class="small">Iskor: ' + score + '</p>');
      $$('[data-a]').forEach(b => b.onclick = () => {
        const yes = b.dataset.a === '1', truth = group(pair[0].id) === group(pair[1].id); round++;
        if (yes === truth) { score++; beep('ok'); } else beep('bad');
        const ids = holes.filter(h => group(h.id) === group(pair[0].id)).map(h => h.id); hl(ids, '#12b886');
        info(say((yes === truth ? 'Tama! ' : 'Mali. ') + 'Ang ' + pair[0].id + ' ay bahagi ng ' + groupName(group(pair[0].id)) + (truth ? ', kasama ang ' + pair[1].id + '.' : '; ang ' + pair[1].id + ' ay nasa ' + groupName(group(pair[1].id)) + '.'), yes === truth ? 'smile' : 'sad') + '<div class="mrow"><button class="btn pri" id="bnext">Susunod →</button></div>');
        $('#bnext').onclick = newPair;
      });
    };
    $$('#bseg button').forEach(b => b.onclick = () => { mode = b.dataset.m; $$('#bseg button').forEach(x => x.classList.toggle('on', x === b)); round = 0; score = 0; hl([], ''); mode === 'game' ? newPair() : explore(); });
    $('#bbv').addEventListener('click', e => {
      const r = e.target.closest('.bb-hole'); if (!r || mode !== 'explore') return;
      const g = group(r.dataset.id); hl(holes.filter(h => group(h.id) === g).map(h => h.id), '#00979c'); beep('click');
      info('<h3>Butas ' + r.dataset.id + '</h3><p style="margin:0">Magkadugtong: ' + esc(groupName(g)) + '.</p>'); LV.ready = true; LV.actScore = LV.actScore || 1; renderAct();
    });
    explore();
  }

  /* ===================== ADC ===================== */
  function adcBench() {
    $('#pBench').innerHTML = '<div class="card"><h3>Subukan ang ADC</h3><div class="inp"><label for="vR">Boltahe sa A0 <output id="vO">2.50 V</output></label><input type="range" id="vR" min="0" max="500" value="250"></div>' +
      '<div class="inputs" style="margin-top:12px"><div class="inp"><label>10-bit (Arduino)</label><div style="font:800 40px \'Baloo 2\'" id="v10">511</div><div class="small">0 hanggang 1023</div></div><div class="inp"><label>3-bit (halimbawa)</label><div style="font:800 40px \'Baloo 2\'" id="v3">3</div><div class="small">0 hanggang 7 lang!</div></div></div>' +
      '<p class="small" id="vF"></p></div><div class="card"><h3>Analog na alon vs 3-bit na "hagdan"</h3><div class="svgwrap" style="background-image:none"><svg id="qsvg" viewBox="0 0 400 220"></svg></div><p class="small">Ang makinis na linya ay ang totoong (analog) signal. Ang hagdan ay ang 3-bit na sukat — magaspang. Ang 10-bit ng Arduino ay may 1024 na baitang, kaya halos kasing-kinis ng totoo.</p></div>';
    const draw = v => {
      const v10 = Math.round(v / 5 * 1023), v3 = Math.min(7, Math.floor(v / 5 * 8));
      $('#vO').textContent = v.toFixed(2) + ' V'; $('#v10').textContent = v10; $('#v3').textContent = v3;
      $('#vF').textContent = 'Pormula: ' + v.toFixed(2) + ' V ÷ 5 V × 1023 = ' + v10 + '.  Pabalik: ' + v10 + ' × 5 ÷ 1023 = ' + (v10 * 5 / 1023).toFixed(2) + ' V';
      let s = '', a = '', q = '';
      for (let k = 0; k <= 8; k++) s += '<line x1="30" x2="390" y1="' + (200 - k * 22.5) + '" y2="' + (200 - k * 22.5) + '" stroke="var(--line)"/><text x="22" y="' + (204 - k * 22.5) + '" text-anchor="end" style="font:700 10px Nunito;fill:var(--muted)">' + (k < 8 ? k : '') + '</text>';
      for (let i = 0; i <= 180; i++) { const x = 30 + i * 2, val = 2.5 + 2.4 * Math.sin(i / 180 * Math.PI * 2); const y = 200 - val / 5 * 180; a += (i ? 'L' : 'M') + x + ' ' + y.toFixed(1); const qq = Math.min(7, Math.floor(val / 5 * 8)); q += (i ? 'L' : 'M') + x + ' ' + (200 - qq * 22.5); }
      s += '<path d="' + q + '" fill="none" stroke="#ff5a5f" stroke-width="3"/><path d="' + a + '" fill="none" stroke="#00979c" stroke-width="3"/>';
      s += '<line x1="30" x2="390" y1="' + (200 - v / 5 * 180) + '" y2="' + (200 - v / 5 * 180) + '" stroke="#ffb703" stroke-width="2" stroke-dasharray="6 4"/>';
      $('#qsvg').innerHTML = s;
    };
    $('#vR').oninput = e => { draw(e.target.value / 100); LV.ready = true; LV.actScore = 2; renderAct(); };
    draw(2.5);
  }

  /* ===================== PWM widget ===================== */
  const pwmWidget = () => '<article class="card"><h3>Laruin ang PWM</h3><div class="inp"><label for="pwR">analogWrite(9, <output id="pwO">64</output>)</label><input type="range" id="pwR" min="0" max="255" value="64"></div><div class="svgwrap" style="background-image:none;margin-top:10px"><svg id="pwS" viewBox="0 0 400 120"></svg></div><p class="small" id="pwT"></p></article>';
  function bindPwm() {
    const draw = v => {
      const d = v / 255; let p = 'M10 100'; for (let k = 0; k < 4; k++) { const x = 10 + k * 70, on = d * 70; p += ' L' + x + ' ' + (d > 0 ? 30 : 100) + ' L' + (x + on) + ' ' + (d > 0 ? 30 : 100) + ' L' + (x + on) + ' 100 L' + (x + 70) + ' 100'; }
      $('#pwS').innerHTML = '<line x1="10" x2="290" y1="100" y2="100" stroke="var(--line)"/><path d="' + p + '" fill="none" stroke="#00979c" stroke-width="3"/><text x="12" y="22" style="font:700 11px Nunito;fill:var(--muted)">5V</text>' +
        '<circle cx="345" cy="62" r="44" fill="#e53935" opacity="' + (Math.sqrt(d) * .7).toFixed(2) + '" filter="blur(6px)"/><path d="M327 82 L327 54 A18 18 0 0 1 363 54 L363 82 Z" fill="#e53935" fill-opacity="' + (.35 + .65 * Math.sqrt(d)).toFixed(2) + '" stroke="#e53935"/>';
      $('#pwO').textContent = v; $('#pwT').textContent = 'Duty cycle: ' + Math.round(d * 100) + '% — bukas ang pin nang ' + Math.round(d * 100) + '% ng oras. Average na boltahe ≈ ' + (5 * d).toFixed(2) + ' V.';
    };
    $('#pwR').oninput = e => draw(+e.target.value); draw(64);
  }

  /* ===================== MGA PARTE ===================== */
  function partsView() {
    LV = null; document.title = 'Mga Parte · Arduino Laro-Aral';
    const icon = t => {
      if (t === 'uno') return '<svg viewBox="0 0 210 512"><g>' + Circuit.boardSVG('') + '</g></svg>';
      if (t === 'breadboard') { let s = '<rect x="6" y="14" width="88" height="72" rx="6" fill="#f4f1e8" stroke="#d8d2c0"/>'; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) s += '<rect x="' + (14 + c * 11) + '" y="' + (24 + r * 10 + (r > 2 ? 6 : 0)) + '" width="5" height="5" fill="#3b3a36"/>'; return '<svg viewBox="0 0 100 100">' + s + '</svg>'; }
      const c = { id: 'x', type: t, x: 0, y: 0, ohms: 220, color: 'red', value: 0.5 };
      return '<svg viewBox="-60 -62 120 120">' + Circuit.compSVG(c, false) + '</svg>';
    };
    let s = '<div class="lv" style="height:auto"><header class="top"><a class="btn sm" href="#home" aria-label="Bumalik">←</a><h1>Mga Parte at Gamit<small>Ano ito, para saan, at paano ikonekta</small></h1></header><main class="wrap"><div class="pgrid">';
    for (const p of PARTS_INFO) {
      s += '<article class="pcard">' + icon(p.type) + '<div><h3>' + esc(p.name) + '</h3><p>' + esc(p.what) + '</p></div><div class="full"><p><b>Para saan:</b> ' + esc(p.use) + '</p><p><b>Paano ikonekta:</b> ' + esc(p.connect) + '</p><p><b>Tip:</b> ' + esc(p.tip) + '</p>' +
        (p.ohm ? '<div class="calc"><div><label for="cv1">Supply (V)</label><input id="cv1" type="number" value="5" step="0.1"></div><div><label for="cv2">LED Vf (V)</label><input id="cv2" type="number" value="2" step="0.1"></div><div><label for="cv3">Kuryente (mA)</label><input id="cv3" type="number" value="15"></div><output id="cvo"></output></div>' : '') + '</div></article>';
    }
    s += '</div></main></div>';
    app.innerHTML = s;
    const calc = () => {
      const V = +$('#cv1').value, f = +$('#cv2').value, I = +$('#cv3').value / 1000; const R = (V - f) / I;
      const std = [100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 10000]; const pick = std.find(x => x >= R) || 10000;
      $('#cvo').textContent = isFinite(R) && R > 0 ? 'Ohm\'s Law: R = (' + V + ' − ' + f + ') ÷ ' + I.toFixed(3) + ' A = ' + Math.round(R) + ' Ω → gamitin ang ' + Circuit.ohmTxt(pick) : 'Lagyan ng tamang numero (ang supply ay dapat mas mataas sa Vf).';
    };
    $$('.calc input').forEach(i => i.oninput = calc); calc();
    window.scrollTo(0, 0);
  }

  /* ===================== boot ===================== */
  function start(data) {
    load(data);
    try { window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => P); } catch (e) { }
    route();
  }
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start); else start(window.claude && window.claude.hot ? window.claude.hot.data : null);
}
