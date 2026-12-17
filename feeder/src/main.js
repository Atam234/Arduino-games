/* main.js — Ang balangkas ng PatukaBot 3D: mga screen (home, mapa, dojo, garahe, panuntunan, workshop),
   pag-save ng progreso, ranggo at XP, at ang router (#home, #mapa, #m1 …). */
import { MISSIONS, CHAPTERS, P, solutionOf } from './content.js';
import { DOJO } from './dojo.js';
import { GARAHE, PANUNTUNAN } from './info.js';
import { openPlay } from './play.js';
import { Bench, partThumbs } from './scene.js';
import { makeWorld } from './tester.js';
import { $, $$, esc, toast, sheet, confirmBox, ICON, sound } from './ui.js';

/* ================= PROGRESO ================= */
const KEY = 'patukabot.v1';
const DEF = { xp: 0, lang: 'c', sound: true, quality: 'auto', theme: 'auto', openAll: false, seen: false, m: {} };
let P0 = {};
try { P0 = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { P0 = {}; }
const PR = { ...DEF, ...P0, m: { ...(P0.m || {}) } };
let saveT = 0;
function save(now) {
  clearTimeout(saveT);
  const go = () => { try { localStorage.setItem(KEY, JSON.stringify(PR)); } catch (e) { /* puno o bawal: hindi ma-save */ } };
  if (now) go(); else saveT = setTimeout(go, 250);
}

const RANKS = [[0, 'Baguhan'], [300, 'Katuwang'], [800, 'Teknisyan'], [1600, 'Inhinyero'], [2600, 'Dalubhasa']];
function rank(xp = PR.xp) {
  let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++;
  const [lo, name] = RANKS[i], hi = RANKS[i + 1] ? RANKS[i + 1][0] : null;
  return { name, i, lo, hi, next: RANKS[i + 1] ? RANKS[i + 1][1] : null, f: hi ? (xp - lo) / (hi - lo) : 1 };
}

/* ================= MGA MISYON ================= */
const WORKSHOP = {
  id: 'workshop', workshop: true, title: 'Malayang Workshop', xp: 0, practice: true,
  task: 'Buuin ang sarili mong feeder mula sa kahon ng mga piyesa. Walang tamang sagot dito: subukan, sukatin, at alamin kung paano hindi masisira ang mga piyesa. Libre ang pagpapalit ng sira.',
  scene: { load: 'auger', usb: true, hopper: 8000, clock0: 5 * 3600 + 59 * 60 },
  controls: ['jam', 'hopper', 'clock', 'button'],
  parts: [P('u', 'uno')], wires: [],
  tray: [
    { id: 'b', type: 'bat12' }, { id: 'f', type: 'fuse', x: { amps: 3 } }, { id: 'm', type: 'motor' },
    { id: 'q', type: 'mosfet', x: { model: 'IRLZ44N' } }, { id: 'd', type: 'diode', x: { model: '1N5819' } },
    { id: 'rg', type: 'res', x: { ohms: 220 } }, { id: 'rp', type: 'res', x: { ohms: 10000 } },
    { id: 'h', type: 'l298n', x: { jumperENA: false } }, { id: 'c', type: 'acs712' }, { id: 'z', type: 'buzzer' },
    { id: 'k', type: 'button' }, { id: 'r', type: 'rtc' }, { id: 'l', type: 'lcd' }, { id: 'x', type: 'hx711' }, { id: 's', type: 'sonar' },
  ],
  code: {
    c: `// Malayang Workshop: isulat dito ang sarili mong code.
// Halimbawa: L298N (ENA = D9, IN1 = D8, IN2 = D7)
const int ENA = 9, IN1 = 8, IN2 = 7;

void setup() {
  pinMode(ENA, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(IN1, HIGH);   // pasulong
  digitalWrite(IN2, LOW);
  analogWrite(ENA, 200);     // bilis (0-255)
  Serial.println("Nagpapakain...");
  delay(5000);
  analogWrite(ENA, 0);       // hinto
  Serial.println("Pahinga.");
  delay(5000);
}
`,
    py: `# Malayang Workshop: isulat dito ang sarili mong code.
# Halimbawa: L298N (ENA = D9, IN1 = D8, IN2 = D7)
ENA = 9
IN1 = 8
IN2 = 7

def setup():
    pinMode(ENA, OUTPUT)
    pinMode(IN1, OUTPUT)
    pinMode(IN2, OUTPUT)
    Serial.begin(9600)

def loop():
    digitalWrite(IN1, HIGH)   # pasulong
    digitalWrite(IN2, LOW)
    analogWrite(ENA, 200)     # bilis (0-255)
    Serial.println("Nagpapakain...")
    delay(5000)
    analogWrite(ENA, 0)       # hinto
    Serial.println("Pahinga.")
    delay(5000)
`,
  },
  goals: [],
};
const ALL = [...MISSIONS, ...DOJO, WORKSHOP];
const byId = id => ALL.find(m => m.id === id) || null;
const DOJO_REQ = { d1: 'm2', d2: 'm4', d3: 'm4', d4: 'm4', d5: 'm5', d6: 'm9', d7: 'm4' };
const ms = id => PR.m[id] || (PR.m[id] = {});
const starsOf = id => (PR.m[id] && PR.m[id].stars) || 0;
function unlocked(id) {
  if (PR.openAll || id === 'workshop') return true;
  const i = MISSIONS.findIndex(m => m.id === id);
  if (i >= 0) return i === 0 || starsOf(MISSIONS[i - 1].id) > 0;
  return DOJO_REQ[id] ? starsOf(DOJO_REQ[id]) > 0 : true;
}
const nextMission = () => MISSIONS.find(m => !starsOf(m.id) && unlocked(m.id)) || null;
const missionName = id => { const m = byId(id); return m ? (m.dojo ? 'Dojo: ' : 'Misyon ' + id.slice(1) + ': ') + m.title : id; };

/* ================= APP (para sa play.js) ================= */
const app = {
  P: PR,
  mstate: id => ms(id),
  msave(id, patch) { Object.assign(ms(id), patch); save(); },
  lowQuality() {
    if (PR.quality === 'low') return true;
    if (PR.quality === 'high') return false;
    const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    return mem <= 2 || cores <= 4 && Math.min(screen.width, screen.height) < 500 && (window.devicePixelRatio || 1) >= 3;
  },
  addXP(n) { PR.xp += n; save(); },
  complete(id, stars, xp) {
    const s = ms(id), first = !s.stars;
    if (first) { PR.xp += xp; s.doneAt = Date.now(); }
    s.stars = Math.max(s.stars || 0, stars);
    save(true);
    if (first) {
      const r0 = rank(PR.xp - xp), r1 = rank();
      if (r1.i > r0.i) setTimeout(() => toast('Bagong ranggo: <b>' + esc(r1.name) + '</b>!', 'ok', 4000), 900);
      const unl = Object.entries(DOJO_REQ).filter(([, req]) => req === id).map(([d]) => byId(d));
      if (unl.length && !PR.openAll) setTimeout(() => toast('Bukas na sa Debug Dojo: ' + unl.map(m => esc(m.title)).join(', '), 'info', 4200), 1800);
    }
    return first;
  },
  nextOf(id) {
    const M = byId(id); if (!M) return null;
    const list = M.dojo ? DOJO : M.workshop ? [] : MISSIONS;
    const i = list.findIndex(m => m.id === id);
    const nx = list[i + 1];
    return nx && unlocked(nx.id) ? nx.id : null;
  },
  go(id) { location.hash = '#' + id; },
  back(M) { location.hash = M.dojo ? '#dojo' : M.workshop ? '#home' : '#mapa'; },
};

/* ================= TEMA ================= */
function applyTheme() {
  const dark = PR.theme === 'dark' || (PR.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const mt = $('meta[name="theme-color"]'); if (mt) mt.content = dark ? '#10231a' : '#1d5b3b';
}
applyTheme();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { /* lumang browser */ }
sound.on = PR.sound !== false;

/* ================= ROUTER ================= */
const root = $('#app');
let cur = null, curName = '';
function route() {
  const name = (location.hash || '#home').slice(1) || 'home';
  if (cur && cur.destroy) cur.destroy();
  cur = null; curName = name;
  sound.silence();
  $$('.sheet-back').forEach(b => b.remove());
  window.scrollTo(0, 0);
  const M = byId(name);
  document.body.classList.toggle('in-play', !!M);
  if (M) {
    if (!unlocked(M.id)) { toast('Sarado pa ito. Tapusin muna ang naunang misyon.', 'info'); location.replace('#mapa'); return; }
    cur = openPlay(root, app, M);
    document.title = M.title + ' · PatukaBot 3D';
    return;
  }
  document.title = 'PatukaBot 3D';
  if (name === 'mapa') cur = screenMap();
  else if (name === 'dojo') cur = screenDojo();
  else if (name === 'garahe') cur = screenGarahe();
  else if (name === 'panuntunan') cur = screenRules();
  else cur = screenHome();
}
window.addEventListener('hashchange', route);

/* ================= MGA BAHAGI ================= */
const topbar = (title, back = '#home') => `<header class="topbar"><a class="ib" href="${back}" aria-label="Bumalik">${ICON.back}</a><h1>${esc(title)}</h1>${xpPill()}</header>`;
function xpPill() { const r = rank(); return `<button class="xp" data-rank title="Ranggo at XP"><span>${esc(r.name)}</span><b>${PR.xp} XP</b></button>`; }
const starRow = n => `<span class="stars">${[0, 1, 2].map(k => (k < n ? ICON.star : ICON.starO)).join('')}</span>`;
function bindCommon(el) {
  $$('[data-rank]', el).forEach(b => b.onclick = showRank);
  $$('[data-settings]', el).forEach(b => b.onclick = showSettings);
}
function showRank() {
  const r = rank();
  const s = sheet(`<div class="sh-h"><div><b>Ranggo: ${esc(r.name)}</b></div><button class="ib sm" data-x aria-label="Isara">${ICON.x}</button></div>
    <div class="rankbar"><i style="width:${Math.round(r.f * 100)}%"></i></div>
    <p class="muted small">${r.next ? `${r.hi - PR.xp} XP pa bago maging <b>${esc(r.next)}</b>.` : 'Naabot mo na ang pinakamataas na ranggo!'}</p>
    <ol class="ranks">${RANKS.map(([x, n], i) => `<li class="${i === r.i ? 'on' : i < r.i ? 'done' : ''}"><b>${esc(n)}</b><span>${x} XP</span></li>`).join('')}</ol>
    <p class="small">Makakakuha ng XP sa bawat natapos na misyon at kaso sa Dojo, at 10 XP sa bawat tamang sagot sa pagsusulit.</p>`, { cls: 'narrow' });
  s.querySelector('[data-x]').onclick = () => s.close();
}
function showSettings() {
  const seg = (k, opts) => `<div class="seg" data-k="${k}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(PR[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const s = sheet(`<div class="sh-h"><div><b>Mga setting</b></div><button class="ib sm" data-x aria-label="Isara">${ICON.x}</button></div>
    <div class="set"><label>Tema</label>${seg('theme', [['auto', 'Awto'], ['light', 'Maliwanag'], ['dark', 'Madilim']])}</div>
    <div class="set"><label>Tunog</label>${seg('sound', [[true, 'Bukas'], [false, 'Patay']])}</div>
    <div class="set"><label>Kalidad ng 3D</label>${seg('quality', [['auto', 'Awto'], ['high', 'Mataas'], ['low', 'Magaan']])}</div>
    <p class="muted small">Gamitin ang "Magaan" kung mabagal o mainit ang cellphone.</p>
    <div class="set"><label>Buksan lahat ng misyon</label>${seg('openAll', [[false, 'Hindi'], [true, 'Oo']])}</div>
    <p class="muted small">Para sa guro o sa gustong tumalon. Mas maganda pa ring sundan ang pagkakasunod.</p>
    <div class="row"><button class="btn warn sm" data-wipe>${ICON.trash}<span>Burahin ang progreso</span></button></div>`, { cls: 'narrow' });
  s.querySelector('[data-x]').onclick = () => s.close();
  $$('.seg', s).forEach(g => g.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = g.dataset.k; let v = b.dataset.v; if (v === 'true') v = true; else if (v === 'false') v = false;
    PR[k] = v; save(true);
    $$('button', g).forEach(x => x.classList.toggle('on', x === b));
    if (k === 'theme') applyTheme();
    if (k === 'sound') { sound.on = v; if (!v) sound.silence(); else sound.click(); }
    if (k === 'quality' || k === 'openAll') { s.close(); route(); }
  });
  s.querySelector('[data-wipe]').onclick = async () => {
    if (!(await confirmBox('Burahin ang lahat ng progreso?', 'Mawawala ang XP, mga bituin, wiring at code mo sa lahat ng misyon.', 'Burahin'))) return;
    const keep = { theme: PR.theme, sound: PR.sound, quality: PR.quality };
    for (const k of Object.keys(PR)) delete PR[k];
    Object.assign(PR, { ...DEF, m: {} }, keep, { seen: true }); save(true); s.close(); route();
    toast('Nabura ang progreso.', 'info');
  };
}

/* ================= HOME ================= */
function screenHome() {
  const r = rank(), nx = nextMission(), done = MISSIONS.filter(m => starsOf(m.id)).length, total = MISSIONS.length;
  const dojoDone = DOJO.filter(m => starsOf(m.id)).length;
  const allStars = [...MISSIONS, ...DOJO].reduce((a, m) => a + starsOf(m.id), 0);
  root.innerHTML = `
  <main class="home">
    <section class="hero">
      <canvas id="heroCv" aria-hidden="true"></canvas>
      <div class="hero-in">
        <div class="brand"><span class="logo">${LOGO}</span><div><h1>PatukaBot 3D</h1><p>Arduino, motor at automatic na pakainan ng manok</p></div></div>
        <div class="hero-act">
          ${nx ? `<a class="btn big pri" href="#${nx.id}">${ICON.play}<span>${done ? 'Ituloy' : 'Simulan'}: ${esc(nx.id === 'm12' ? 'Final' : 'Misyon ' + nx.id.slice(1))}</span></a>` : `<a class="btn big pri" href="#workshop">${ICON.wrench}<span>Malayang Workshop</span></a>`}
          <button class="ib on-dark" data-settings aria-label="Mga setting">${ICON.gear}</button>
        </div>
      </div>
    </section>
    <section class="rankcard">
      <button class="rk" data-rank><small>Ranggo</small><b>${esc(r.name)}</b></button>
      <div class="rkbar"><div class="rankbar"><i style="width:${Math.round(r.f * 100)}%"></i></div><small>${PR.xp} XP${r.next ? ' · ' + (r.hi - PR.xp) + ' pa bago maging ' + esc(r.next) : ''}</small></div>
      <div class="rkst"><b>${done}/${total}</b><small>misyon</small></div>
      <div class="rkst"><b>${allStars}</b><small>bituin</small></div>
    </section>
    ${PR.seen ? '' : `<section class="intro"><h2>Ano ang matututunan mo?</h2>
      <p>Ikaw ang bagong teknisyan ng isang manukan. Gagawa ka ng <b>PatukaBot</b>: Arduino na nagpapaikot ng motor at auger para magpakain ng 30 manok sa tamang oras at tamang dami.</p>
      <ul class="ticks"><li>Paano ikabit ang <b>motor</b> nang tama: transistor, MOSFET, flyback diode at L298N</li><li>Paano kontrolin ang bilis at direksyon gamit ang <b>PWM</b> at code (C++ o Python)</li><li>Paano <b>hindi masisira</b> ang Arduino, ang motor at ang mga wire</li><li>Paano gumawa ng tunay na <b>automation</b>: orasan, timbangan, sensor at alarma</li></ul>
      <button class="btn sm" id="seenBtn">Sige, gets ko!</button></section>`}
    <section class="grid">
      <a class="card big" href="#mapa">${ICON.list}<div><b>Mga Misyon</b><small>${done}/${total} tapos · 5 kabanata, mula sa unang ikot ng motor hanggang sa buong feeder</small></div></a>
      <a class="card" href="#dojo">${ICON.bug}<div><b>Debug Dojo</b><small>${dojoDone}/${DOJO.length} kaso · ayusin ang sirang feeder</small></div></a>
      <a class="card" href="#panuntunan">${ICON.shield}<div><b>Para Hindi Masira</b><small>15 panuntunan sa motor, Arduino at wire</small></div></a>
      <a class="card" href="#garahe">${ICON.box}<div><b>Garahe ng Piyesa</b><small>Ano, para saan, paano ikabit at magkano</small></div></a>
      <a class="card" href="#workshop">${ICON.wrench}<div><b>Malayang Workshop</b><small>Buuin ang sarili mong feeder</small></div></a>
    </section>
    <p class="foot muted small">Simulation ito: gumagamit ng totoong physics ng kuryente (Ohm's Law, init, PWM) para makita mo ang resulta gaya sa totoong buhay, nang walang nasusunog na totoong piyesa.</p>
  </main>`;
  bindCommon(root);
  const sb = $('#seenBtn', root); if (sb) sb.onclick = () => { PR.seen = true; save(); sb.closest('.intro').remove(); };
  const hero = heroDemo($('#heroCv', root));
  return { destroy() { hero.destroy(); } };
}
const LOGO = `<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#f5b82e"/><path d="M15 30c0-7 4-12 10-12 4 0 7 2 8 5l4 1-3 3c0 5-4 8-9 8h-6c-2 0-4-2-4-5z" fill="#fffaf0"/><path d="M24 14c1-3 4-3 5-1-2 0-3 1-3 3z" fill="#e0533c"/><circle cx="29" cy="22" r="1.6" fill="#1d2a22"/><path d="M36 23l4 1-4 2z" fill="#e08a1e"/><circle cx="21" cy="29" r="4" fill="none" stroke="#1d5b3b" stroke-width="2"/><path d="M21 25v-2M21 35v-2M17 29h-2M27 29h-2" stroke="#1d5b3b" stroke-width="2"/></svg>`;

// Ang buhay na 3D sa home: ang buong PatukaBot na nagpapakain (5 s ikot, 5 s pahinga)
function heroDemo(cv) {
  const M = MISSIONS.find(m => m.final);
  let bench = null, w = null, raf = 0, alive = true, last = 0, k = 0, lastRun = null;
  const stop = { destroy() { alive = false; cancelAnimationFrame(raf); if (bench) bench.dispose(); } };
  if (!M || !cv || app.lowQuality() && PR.quality === 'low') return stop;
  try {
    const S = solutionOf(M);
    w = makeWorld(M, S.parts, S.wires, { env: { farm: false, hopper: 9000, clock0: 6 * 3600 } });
    bench = new Bench(cv, { lowQuality: true });
    bench.build(M, S.parts, S.wires, w.env);
    bench.setLabels(false);
    bench.setView('pakain', true);
    const C = bench.controls; C.enabled = false; C.autoRotate = true; C.autoRotateSpeed = -0.35;
    cv.style.touchAction = 'pan-y'; cv.style.pointerEvents = 'none';
  } catch (e) { bench = null; cv.remove(); return stop; }
  const ro = new ResizeObserver(() => bench && bench.resize()); ro.observe(cv.parentElement);
  const frame = ts => {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (ts - (last || ts)) / 1000)); last = ts;
    if (document.hidden) return;
    k += dt;
    if (w.mcu.state === 'on') {
      const run = (k % 10) < 5;
      if (run !== lastRun || w.pins[8].mode !== 1) { w.pinMode(8, 1); w.pinMode(7, 1); w.digitalWrite(8, 1); w.digitalWrite(7, 0); w.analogWrite(9, run ? 210 : 0); lastRun = run; }
      w.lcd.on = true; w.lcd.bl = true;
      const tod = w.timeOfDay(), hh = Math.floor(tod / 3600), mm = Math.floor(tod % 3600 / 60);
      w.lcd.lines = [hh + ':' + String(mm).padStart(2, '0') + '  PatukaBot', run ? 'Nagpapakain...' : 'OK  Busog: ' + Math.min(99, Math.round(w.feed.dispensed / 34.5)) + '%'];
    }
    w.advance(dt);
    w.feed.trough = Math.max(0, w.feed.trough - 22 * dt);
    if (w.feed.hopper < 1500) w.feed.hopper = 9000;
    bench.frame(w, dt);
  };
  raf = requestAnimationFrame(frame);
  return { destroy() { stop.destroy(); ro.disconnect(); } };
}

/* ================= MAPA NG MISYON ================= */
function screenMap() {
  const html = CHAPTERS.map(ch => {
    const list = MISSIONS.filter(m => m.ch === ch.n);
    return `<section class="chap"><header><span class="chn">${ch.n}</span><div><h2>${esc(ch.title)}</h2><p>${esc(ch.sub)}</p></div></header>
      <div class="mlist">${list.map(m => missionCard(m)).join('')}</div></section>`;
  }).join('');
  root.innerHTML = `${topbar('Mga Misyon')}<main class="page">${html}
    <p class="muted small center">Bawat misyon: <b>Aral</b> (step by step) → <b>Gawain</b> (ikabit ang wire sa 3D) → <b>Code</b> → <b>Suriin</b>.</p></main>`;
  bindCommon(root);
  const nx = nextMission(); if (nx) { const el = $(`[href="#${nx.id}"]`, root); if (el) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120); }
  return null;
}
function missionCard(m) {
  const open = unlocked(m.id), s = starsOf(m.id), isNext = nextMission() === m;
  const n = m.final ? 'F' : m.id.slice(1);
  if (!open) return `<div class="mcard lock" aria-disabled="true"><span class="mn">${ICON.lock}</span><div><b>${esc(m.title)}</b><small>Tapusin muna ang naunang misyon</small></div></div>`;
  return `<a class="mcard ${s ? 'done' : ''} ${isNext ? 'next' : ''} ${m.final ? 'final' : ''}" href="#${m.id}"><span class="mn">${n}</span><div><b>${esc(m.title)}</b><small>${esc(m.sub || '')}</small>${s ? starRow(s) : isNext ? '<em>Susunod</em>' : ''}</div><span class="xpv">${m.xp} XP</span></a>`;
}

/* ================= DEBUG DOJO ================= */
function screenDojo() {
  root.innerHTML = `${topbar('Debug Dojo')}<main class="page">
    <div class="box sym"><h3>Ikaw ang teknisyan</h3><p>May mga feeder na sira. Basahin ang reklamo, imbestigahan gamit ang <b>multimeter</b> at <b>Talaan</b>, hanapin ang mali sa wiring o sa code, ayusin, at patunayan sa <b>Suriin</b>. Ganito ang totoong pag-debug.</p></div>
    <div class="mlist">${DOJO.map(m => {
      const open = unlocked(m.id), s = starsOf(m.id);
      if (!open) return `<div class="mcard lock"><span class="mn">${ICON.lock}</span><div><b>${esc(m.title)}</b><small>Bubukas pagkatapos ng ${esc(missionName(DOJO_REQ[m.id]))}</small></div></div>`;
      return `<a class="mcard dojo ${s ? 'done' : ''}" href="#${m.id}"><span class="mn">${ICON.bug}</span><div><b>${esc(m.title)}</b><small>${esc(m.symptom.length > 120 ? m.symptom.slice(0, 117) + '…' : m.symptom)}</small>${s ? starRow(s) : ''}</div><span class="xpv">${m.xp} XP</span></a>`;
    }).join('')}</div></main>`;
  bindCommon(root);
  return null;
}

/* ================= PANUNTUNAN ================= */
function screenRules() {
  root.innerHTML = `${topbar('Para Hindi Masira')}<main class="page">
    <p class="lead">Ang 15 panuntunan ng teknisyan. Bawat isa ay galing sa totoong sira na makikita mo sa mga misyon at sa Dojo.</p>
    <ol class="rules">${PANUNTUNAN.map(r => `<li><details><summary><span class="rn">${r.n}</span><b>${esc(r.t)}</b></summary>
      <div class="rb"><p><b>Bakit:</b> ${esc(r.why)}</p><p><b>Gawin:</b> ${esc(r.fix)}</p>${r.m && byId(r.m) ? (unlocked(r.m) ? `<a class="btn sm" href="#${r.m}">Subukan: ${esc(missionName(r.m))} →</a>` : `<span class="muted small">${ICON.lock} Makikita sa ${esc(missionName(r.m))}</span>`) : ''}</div></details></li>`).join('')}</ol></main>`;
  bindCommon(root);
  return null;
}

/* ================= GARAHE ================= */
let thumbCache = null;
const FINAL_KIT = ['uno', 'motor', 'fuse', 'bat12', 'l298n', 'acs712', 'rtc', 'lcd', 'sonar', 'buzzer', 'button'];
function screenGarahe() {
  const key = g => g.type + (g.model || '');
  root.innerHTML = `${topbar('Garahe ng Piyesa')}<main class="page">
    <p class="lead">Lahat ng piyesa ng PatukaBot. I-tap para makita kung ano ito, para saan, paano ikabit, at paano hindi masisira. Ang presyo ay tantiya sa mga tindahan ng electronics sa Pilipinas.</p>
    <div class="gar">${GARAHE.map((g, i) => `<button class="gcard" data-i="${i}"><span class="th" data-k="${esc(key(g))}">${ICON.box}</span><b>${esc(g.name)}</b><small>${esc(g.tag)}</small><em>₱${g.price.toLocaleString('en-PH')}</em></button>`).join('')}</div>
    <p class="muted small">Kabuuang gastos ng buong PatukaBot (Final): mga ₱${GARAHE.filter(g => FINAL_KIT.includes(g.type)).reduce((a, g) => a + g.price, 0).toLocaleString('en-PH')}, hindi pa kasama ang auger at hopper.</p></main>`;
  bindCommon(root);
  $$('.gcard', root).forEach(b => b.onclick = () => openGar(GARAHE[+b.dataset.i]));
  let alive = true;
  const fill = th => { if (!alive) return; $$('.th', root).forEach(s => { const u = th[s.dataset.k]; if (u) s.innerHTML = `<img src="${u}" alt="">`; }); };
  if (thumbCache) fill(thumbCache);
  else setTimeout(() => {
    if (!alive) return;
    try { thumbCache = partThumbs(GARAHE.map(g => ({ id: 'x', type: g.type, model: g.model, ohms: 220, amps: 3, jumperENA: true })), 220, key); fill(thumbCache); } catch (e) { /* walang WebGL: icon na lang */ }
  }, 60);
  return { destroy() { alive = false; } };
}
function openGar(g) {
  const u = thumbCache && thumbCache[g.type + (g.model || '')];
  const s = sheet(`<div class="sh-h"><div><b>${esc(g.name)}</b><span class="tagp">${esc(g.tag)}</span></div><button class="ib sm" data-x aria-label="Isara">${ICON.x}</button></div>
    ${u ? `<img class="gimg" src="${u}" alt="">` : ''}
    <p><b>Ano ito:</b> ${esc(g.ano)}</p><p><b>Para saan:</b> ${esc(g.gamit)}</p><p><b>Paano ikabit:</b> ${esc(g.kabit)}</p>
    ${g.ingat && g.ingat.length ? `<div class="box safe"><h3>Para hindi masira</h3><ul>${g.ingat.map(x => '<li>' + esc(x) + '</li>').join('')}</ul></div>` : ''}
    <p class="muted small">Tantiyang presyo: ₱${g.price.toLocaleString('en-PH')}</p>`);
  s.querySelector('[data-x]').onclick = () => s.close();
}

/* ================= SIMULA ================= */
// Hot reload / snapshot ng artifact: tandaan kung saang screen
try { window.claude?.hot?.snapshot?.(() => ({ hash: location.hash, play: cur && cur.snapshot ? cur.snapshot() : null })); } catch (e) { /* wala */ }
function start(data) {
  if (data && data.hash && !location.hash) history.replaceState(null, '', data.hash);
  route();
}
try { if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {}); } catch (e) { start({}); }
window.addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
