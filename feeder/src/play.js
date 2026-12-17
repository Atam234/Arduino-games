/* play.js — Ang mismong laro: 3D na mesa, pagkakabit ng wire, code, live na simulation, metro at pagsusuri. */
import { Bench } from './scene.js';
import { seedRandom, WIRE, FARM } from './sim.js';
import { MCU } from './mcu.js';
import { Recorder, runCheck, makeWorld, instrument } from './tester.js';
import { diagnose, partName, termName } from './diag.js';
import { PDEF } from './elec.js';
import { compile } from './lang.js';
import { P as mkP, W as mkW } from './content.js';
import { GARAHE } from './info.js';
import { makeEditor } from './editor.js';
import { $, $$, esc, h, toast, sheet, confirmBox, ICON, sound, lineChart, fmtT, macroYield } from './ui.js';

const clone = x => JSON.parse(JSON.stringify(x));
const KIND_COLOR = { pos: '#e5533d', neg: '#2b2f33', sig: '#118a8a', pw: '#8a6d1f', mot: '#e08a1e' };
const KIND_NAME = { pos: '+ power', neg: 'GND / −', sig: 'signal', pw: 'daanan ng power', mot: 'motor' };
const hm = tod => { const h2 = Math.floor(tod / 3600) % 24, m = Math.floor(tod % 3600 / 60); return h2 + ':' + String(m).padStart(2, '0'); };

export function openPlay(root, app, M) {
  const saved = app.mstate(M.id);
  const st = {
    parts: clone(saved.parts || M.parts || []), wires: clone(saved.wires || M.wires || []),
    lang: M.cOnly ? 'c' : (saved.lang || app.P.lang || 'c'),
    codes: { c: saved.codes?.c ?? M.code?.c ?? '', py: saved.codes?.py ?? M.code?.py ?? '' },
    speed: 1, running: false, mcu: null, w: null, rec: null, unInst: null,
    S: { psuV: 0, tried: new Set(saved.tried || []) },
    liveDone: new Set(saved.liveDone || []), lastCheck: saved.lastCheck || null,
    hints: saved.hints || 0, pend: null, gauge: 'thin', selWire: -1, tab: saved.tab || (M.lesson || M.symptom ? 'aral' : 'gawain'),
    serial: '', stage: 'm', alive: true, frameT: 0, uiT: 0, mm: { a: null, b: null, v: null }, scope: false, quizDone: saved.quiz || {},
  };
  if (st.parts.some(p => p.type === 'psu')) st.S.psuV = (st.parts.find(p => p.type === 'psu').volts) ?? 12;
  const hasCode = !!M.code, hasTest = !!M.test, farm = !!(M.scene && M.scene.farm);
  const label = M.dojo ? 'Debug Dojo' : M.workshop ? 'Workshop' : 'Misyon ' + M.id.slice(1);

  /* ================= LAYOUT ================= */
  root.innerHTML = `
  <section class="play" id="play">
    <header class="pbar">
      <button class="ib" id="pBack" aria-label="Bumalik">${ICON.back}</button>
      <div class="pt"><small>${esc(label)}</small><b>${esc(M.title)}</b></div>
      <div class="pstars" id="pStars"></div>
    </header>
    <div class="pmain">
      <div class="stagecol">
        <div class="stage s-m" id="stage">
          <canvas id="cv" aria-label="3D na mesa ng circuit. I-tap ang piyesa para magkabit ng wire."></canvas>
          <div class="hud tl" id="views">
            ${[['lahat', 'Lahat'], ['elec', 'Circuit'], ...(M.scene?.load === 'auger' ? [['pakain', 'Feeder']] : []), ['motor', 'Motor'], ['taas', 'Itaas']].map(([k, t]) => `<button data-v="${k}">${t}</button>`).join('')}
          </div>
          <div class="hud tr"><button class="ib sm" id="lblBtn" aria-label="Mga label">${ICON.tag}</button><button class="ib sm" id="sizeBtn" aria-label="Laki ng 3D">${ICON.eye}</button></div>
          <div class="hud bl" id="hudM"></div>
          <div class="hud br" id="hudS"></div>
          <div class="pend" id="pend" hidden></div>
          <div class="wbar" id="wbar" hidden></div>
          <div class="loading" id="loading">Inihahanda ang 3D…</div>
        </div>
        <div class="ctl" id="ctl"></div>
      </div>
      <div class="panel">
        <nav class="tabs" role="tablist">
          ${[['aral', 'Aral', ICON.book], ['gawain', 'Gawain', ICON.list], ...(hasCode ? [['code', 'Code', ICON.code]] : []), ['metro', 'Metro', ICON.gauge]].map(([k, t, ic]) => `<button role="tab" data-t="${k}">${ic}<span>${t}</span></button>`).join('')}
        </nav>
        <div class="tabc" id="tabc">
          <div class="tp" data-p="aral"></div><div class="tp" data-p="gawain"></div>${hasCode ? '<div class="tp" data-p="code"></div>' : ''}<div class="tp" data-p="metro"></div>
        </div>
        <footer class="act" id="act"></footer>
      </div>
    </div>
  </section>`;
  const play = $('#play', root), stage = $('#stage', root), cv = $('#cv', root);

  /* ================= 3D ================= */
  let bench = null;
  try {
    bench = new Bench(cv, { lowQuality: app.lowQuality() });
  } catch (e) {
    $('#loading', root).textContent = 'Hindi gumana ang 3D (WebGL) sa device na ito. Puwede ka pa ring magkabit at mag-code gamit ang mga listahan sa Gawain.';
  }
  const rebuildBench = () => { if (!bench) return; bench.view = null; bench.build(M, st.parts, st.wires, st.w ? st.w.env : M.scene || {}); bench.setView(M.view || (M.scene?.load === 'brake' ? 'motor' : 'lahat'), true); markView(); };

  /* ================= WORLD ================= */
  function newWorld() {
    if (st.unInst) st.unInst();
    seedRandom((Date.now() & 0xffff) + 1);
    const w = makeWorld(M, st.parts, st.wires);
    const rec = new Recorder(w, 0.05);
    if (M.hooks) rec.hooks.push(...M.hooks());
    st.unInst = instrument(w, rec);
    w.on('log', onLog);
    for (const ev of ['dead', 'fuse', 'melt', 'pindead']) w.on(ev, a => { bench && bench.onWorldEvent(ev, a); sound.pop(); });
    w.on('jam', k => toast(k === 'stone' ? 'May BATO sa auger!' : 'Nagbara ang auger!', 'bad'));
    w.on('day', d => toast('Araw ' + d + ' na. Busog kahapon: ' + Math.round((w.farm.fedPct[w.farm.fedPct.length - 1] || 0) * 100) + '%', 'info'));
    w.on('eggs', n => toast(n + ' itlog ngayong umaga!', 'ok'));
    w.on('skip', d => toast('Lumaktaw ng ' + (d / 3600).toFixed(1) + ' oras (walang nangyayari)', 'info', 1800));
    w.on('mcu', ({ s }) => { if (s === 'brown') sound.bad(); });
    st.w = w; st.rec = rec;
    return w;
  }
  function onLog(e) {
    if (e.lvl === 'bad') { toast(esc(e.msg), 'bad', 4200); sound.bad(); }
    else if (e.lvl === 'ok') toast(esc(e.msg), 'ok', 3000);
    if (st.tab === 'metro') renderLog();
    logDirty = true;
  }
  let logDirty = true;
  const W = () => st.w;
  const part = id => st.parts.find(p => p.id === id);
  const applyCircuit = (full = false) => {
    W().setCircuit(st.parts, st.wires);
    if (bench) { if (full) rebuildBench(); else bench.setWires(st.parts, st.wires); }
    app.msave(M.id, { parts: st.parts, wires: st.wires });
    if (st.tab === 'gawain') renderGawain();
    if (st.tab === 'metro') renderMetro(true);
  };

  /* ================= MCU (live) ================= */
  async function upload() {
    sound.init();
    if (!hasCode) return;
    stopRun(true);
    const code = ed ? ed.get() : st.codes[st.lang];
    const r = compile(code, st.lang);
    showCompile(r);
    if (r.errors.length) { sound.bad(); setTab('code'); toast('May error ang code. Tingnan ang Code tab.', 'bad'); return; }
    const w = W();
    const m = new MCU(w, { speed: st.speed, minLoop: M.test?.minLoop ?? 0.001, onSerial: s => { st.serial += s; if (st.serial.length > 8000) st.serial = st.serial.slice(-6000); serialDirty = true; } });
    m.load(code, st.lang);
    st.serial = ''; serialDirty = true;
    w.resetHeld = false; w.setMcu('off'); // parang pag-upload: magre-reset ang Arduino
    st.mcu = m; st.running = true; renderAct();
    const d = diagnose(st.parts, st.wires).filter(x => x.lvl === 'bad');
    if (d.length && !M.dojo) w.note('diag-' + d[0].code, 'warn', 'Paalala bago umandar: ' + d[0].msg);
    consLog('<span class="g">Na-upload! Tumatakbo na ang code sa virtual Arduino.</span>');
    const res = await m.run();
    if (st.mcu !== m) return;
    st.running = false; st.mcu = null; renderAct();
    if (res && !res.ok && res.error) {
      consLog('<span class="e">Runtime error' + (res.error.line ? ' (linya ' + res.error.line + ')' : '') + ': ' + esc(res.error.msg) + '</span>\n<span class="t">  → ' + esc(res.error.tl) + '</span>');
      if (ed && res.error.line) ed.markErr([res.error.line]);
      toast('Huminto ang code: ' + esc(res.error.tl), 'bad', 5000); sound.bad();
    }
  }
  function stopRun(quiet) {
    if (st.mcu) { st.mcu.stop(); st.mcu = null; }
    if (st.running && !quiet) { W().resetHeld = true; toast('Itinigil: naka-hold sa RESET ang Arduino (lahat ng pin ay INPUT).', 'info'); }
    st.running = false; renderAct(); if (ed) ed.markCur(0);
  }

  /* ================= RENDER LOOP ================= */
  let raf = 0, lastTs = 0, serialDirty = false;
  function frame(ts) {
    if (!st.alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (ts - (lastTs || ts)) / 1000)); lastTs = ts;
    const w = W();
    if (!st.running && !st.paused) w.advance(Math.min(dt * st.speed, 2));
    // mga live na layunin
    const ps = st.parts.find(p => p.type === 'psu'); st.S.psuV = ps ? (ps.on === false ? 0 : ps.volts ?? 12) : 0;
    for (const g of M.goals || []) if (g.live && !st.liveDone.has(g.id)) { let ok = false; try { ok = g.live(w, st.S); } catch (e) { ok = false; } if (ok) liveGoal(g); }
    if (st.checking) return; // habang sinusuri: huwag mag-render (para mabilis ang pagsusuri)
    if (bench && !document.hidden) bench.frame(w, dt);
    sound.hum(w.meters.rpm, w.meters.i); sound.buzzer(!!w.buzz);
    st.uiT += dt;
    if (st.uiT > 0.12) {
      st.uiT = 0; renderHud();
      if (st.tab === 'metro') renderMetro(false);
      if (st.tab === 'code') { if (serialDirty) { serialDirty = false; const p = $('#serial', root); if (p) { p.textContent = st.serial || '(walang output — gamitin ang Serial.begin(9600) at Serial.println)'; p.scrollTop = p.scrollHeight; } } if (st.running && st.mcu && ed) ed.markCur(st.mcu.line); }
      if (logDirty && st.tab === 'metro') renderLog();
    }
  }
  function liveGoal(g) {
    st.liveDone.add(g.id); app.msave(M.id, { liveDone: [...st.liveDone] });
    toast('Nagawa: ' + esc(g.t), 'ok', 3200); sound.ok();
    if (st.tab === 'gawain') renderGawain();
    checkComplete();
  }

  /* ================= HUD ================= */
  function renderHud() {
    const w = W(), m = w.meters;
    const hot = Math.max(...Object.entries(w.temp).filter(([id]) => part(id)).map(([, T]) => T), w.env.ambient);
    $('#hudM', root).innerHTML = `<span>${(Math.abs(m.vm) || 0).toFixed(1)}<i>V</i></span><span>${Math.abs(m.i).toFixed(2)}<i>A</i></span><span>${m.rpm.toFixed(0)}<i>rpm</i></span><span class="${w.m.T > 70 ? 'hot' : ''}">${w.m.T.toFixed(0)}<i>°C motor</i></span>` + (hot > 60 ? `<span class="hot">${hot.toFixed(0)}<i>°C piyesa</i></span>` : '');
    const ms = w.mcu.state, run = st.running;
    const mtxt = { off: w.resetHeld ? 'Arduino: naka-RESET' : 'Arduino: walang power', boot: 'Arduino: nagbo-boot…', on: run ? 'Tumatakbo ang code' : 'Arduino: naka-on', brown: 'BROWNOUT!', dead: 'SIRA ang Arduino' }[ms] || ms;
    let s = part('u') || st.parts.some(p => p.type === 'uno') ? `<span class="chip ${ms === 'on' ? 'ok' : ms === 'dead' || ms === 'brown' ? 'bad' : ''}">${mtxt}</span>` : '';
    if (farm || M.scene?.clock0 !== undefined) s += `<span class="chip">${hm(w.timeOfDay())} · Araw ${w.farm.day}</span>`;
    if (M.scene?.load === 'auger') s += `<span class="chip">Hopper ${(w.feed.hopper / 1000).toFixed(1)} kg · Labangan ${Math.round(w.feed.trough)} g</span>`;
    if (w.buzz) s += '<span class="chip bad">ALARMA!</span>';
    if (w.feed.jam) s += `<span class="chip bad">${w.feed.jam.type === 'stone' ? 'BATO!' : 'BARA!'}</span>`;
    $('#hudS', root).innerHTML = s;
  }
  function markView() { $$('#views button', root).forEach(b => b.classList.toggle('on', bench && b.dataset.v === bench.view)); }
  $('#views', root).addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !bench) return; bench.setView(b.dataset.v); markView(); sound.click(); });
  $('#lblBtn', root).onclick = () => { if (bench) bench.setLabels(!bench.labelsOn); };
  $('#sizeBtn', root).onclick = () => { const order = ['m', 'l', 's']; st.stage = order[(order.indexOf(st.stage) + 1) % 3]; stage.className = 'stage s-' + st.stage; setTimeout(() => bench && bench.resize(), 30); };

  /* ================= WIRING ================= */
  let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; sound.init(); });
  cv.addEventListener('pointerup', e => {
    if (!down || !bench) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dur = performance.now() - down.t; down = null;
    if (moved > 8 || dur > 650) return;
    const hit = bench.pick(e.clientX, e.clientY);
    if (hit && hit.part) openPartSheet(hit.part);
    else if (hit && hit.wire !== undefined) selectWire(hit.wire);
    else { selectWire(-1); if (!st.pend) bench.select(null); }
  });
  function connections(key) {
    return st.wires.map((w, i) => ({ w, i })).filter(({ w }) => w.a === key || w.b === key).map(({ w, i }) => ({ i, other: w.a === key ? w.b : w.a, gauge: w.gauge }));
  }
  function infoOf(p) { return GARAHE.find(g => g.type === p.type && g.model && g.model === p.model) || GARAHE.find(g => g.type === p.type); }
  function openPartSheet(id) {
    const p = part(id); if (!p) return;
    sound.click();
    bench.select(id, null, st.pend);
    const def = PDEF[p.type], inf = infoOf(p);
    const fromTray = (M.tray || []).some(t => t.id === id) || M.workshop && id !== 'u';
    const terms = def.terms.map(([k, lab, kind]) => {
      const key = id + '.' + k, cons = connections(key);
      const isPend = st.pend === key;
      return `<button class="term${isPend ? ' pend' : ''}" data-k="${esc(key)}"><i style="background:${KIND_COLOR[kind]}"></i><b>${esc(lab)}</b>` +
        `<small>${cons.length ? cons.map(c => '→ ' + esc(termName(st.parts, c.other))).join('<br>') : esc(KIND_NAME[kind])}</small></button>`;
    }).join('');
    const s = sheet(`
      <div class="sh-h"><div><b>${esc(partName(p))}</b>${inf ? `<span class="tagp">${esc(inf.tag)}</span>` : ''}</div><button class="ib sm" data-x aria-label="Isara">${ICON.x}</button></div>
      ${inf ? `<p class="muted small">${esc(inf.gamit)}</p>` : ''}
      <p class="pmsg">${st.pend ? `Ikabit ang <b>${esc(termName(st.parts, st.pend))}</b> sa:` : 'Pumili ng terminal para magsimula ng wire:'}</p>
      <div class="terms ${def.terms.length > 10 ? 'many' : ''}">${terms}</div>
      ${inf && inf.ingat ? `<details class="ingat"><summary>Para hindi masira</summary><ul>${inf.ingat.map(x => '<li>' + esc(x) + '</li>').join('')}</ul></details>` : ''}
      ${fromTray ? '<div class="row"><button class="btn warn sm" data-rm>Alisin ang piyesa</button></div>' : ''}
    `, { onClose: () => { if (!st.pend && bench) bench.select(null); } });
    s.querySelector('[data-x]').onclick = () => s.close();
    if (fromTray) s.querySelector('[data-rm]').onclick = () => { s.close(); removePart(id); };
    s.querySelectorAll('.term').forEach(b => b.onclick = () => {
      const key = b.dataset.k;
      if (!st.pend) { st.pend = key; s.close(); showPend(); bench.select(id, null, key); sound.click(); return; }
      if (st.pend === key) { st.pend = null; s.close(); showPend(); bench.select(null); return; }
      const a = st.pend; st.pend = null; s.close(); showPend(); addWire(a, key);
    });
  }
  function showPend() {
    const el = $('#pend', root);
    if (!st.pend) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<span>${ICON.plug} <b>${esc(termName(st.parts, st.pend))}</b> → i-tap ang kabilang piyesa</span>
      <div class="seg sm" id="gseg"><button data-g="thin" class="${st.gauge === 'thin' ? 'on' : ''}">Manipis</button><button data-g="thick" class="${st.gauge === 'thick' ? 'on' : ''}">Makapal</button></div>
      <button class="ib sm" id="pendX" aria-label="Kanselahin">${ICON.x}</button>`;
    $('#gseg', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; st.gauge = b.dataset.g; showPend(); };
    $('#pendX', root).onclick = () => { st.pend = null; showPend(); bench && bench.select(null); };
  }
  function addWire(a, b) {
    const [pa] = a.split('.'), [pb] = b.split('.');
    if (a === b) return;
    if (st.wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) { toast('May wire na diyan.', 'info'); return; }
    st.wires.push(mkW(a, b, st.gauge));
    applyCircuit();
    sound.wire();
    toast('Naikabit: ' + esc(termName(st.parts, a)) + ' → ' + esc(termName(st.parts, b)) + ' (' + (st.gauge === 'thick' ? 'makapal' : 'manipis') + ')', 'ok', 2200);
    if (bench) bench.select(null);
    if (pa === pb) toast('Paalala: magkadugtong na ngayon ang dalawang terminal ng iisang piyesa.', 'warn');
  }
  function removeWire(i) {
    const w = W(), wire = st.wires[i]; if (!wire) return;
    if (wire.lock) { toast('Nakakandado ang wire na ito sa misyong ito.', 'info'); return; }
    st.wires.splice(i, 1);
    w.wireT.splice(i, 1);
    w.broken = new Set([...w.broken].filter(k => k !== i).map(k => (k > i ? k - 1 : k)));
    selectWire(-1); applyCircuit(); sound.click();
  }
  function toggleGauge(i) {
    const wire = st.wires[i]; if (!wire) return;
    if (wire.lock) { toast('Nakakandado ang wire na ito.', 'info'); return; }
    wire.gauge = wire.gauge === 'thick' ? 'thin' : 'thick'; applyCircuit(); selectWire(i);
  }
  function selectWire(i) {
    st.selWire = i; if (bench) bench.selectWire(i);
    const el = $('#wbar', root);
    if (i < 0 || !st.wires[i]) { el.hidden = true; return; }
    const w = st.wires[i], T = W().wireT[i] ?? 30, br = W().broken.has(i);
    el.hidden = false;
    el.innerHTML = `<span><b>${esc(termName(st.parts, w.a))}</b> → <b>${esc(termName(st.parts, w.b))}</b><small>${w.gauge === 'thick' ? 'makapal (8A)' : 'manipis (1.5A)'} · ${br ? 'NAPUTOL' : T.toFixed(0) + '°C'}${w.lock ? ' · nakakandado' : ''}</small></span>
      ${w.lock ? '' : `<button class="btn sm" id="wg">${w.gauge === 'thick' ? 'Gawing manipis' : 'Gawing makapal'}</button><button class="btn sm warn" id="wd">${ICON.trash}<span>Tanggalin</span></button>`}
      <button class="ib sm" id="wx" aria-label="Isara">${ICON.x}</button>`;
    if (!w.lock) { $('#wg', root).onclick = () => toggleGauge(i); $('#wd', root).onclick = () => removeWire(i); }
    $('#wx', root).onclick = () => selectWire(-1);
  }
  function addPart(t) {
    if (part(t.id)) { toast('Nasa mesa na ito.', 'info'); return; }
    st.parts.push(mkP(t.id, t.type, clone(t.x || {})));
    applyCircuit(true); renderCtl(); sound.wire();
    toast('Naidagdag: ' + esc(partName(part(t.id))) + '. I-tap ito sa 3D para ikabit.', 'ok');
  }
  function removePart(id) {
    const keep = [];
    st.wires.forEach((w, i) => { if (w.a.split('.')[0] !== id && w.b.split('.')[0] !== id) keep.push(i); });
    const w = W();
    st.wires = keep.map(i => st.wires[i]); w.wireT = keep.map(i => w.wireT[i]); w.broken = new Set(keep.map((i, k) => (w.broken.has(i) ? k : -1)).filter(k => k >= 0));
    st.parts = st.parts.filter(p => p.id !== id);
    applyCircuit(true); renderCtl();
  }

  /* ================= KONTROL ================= */
  function renderCtl() {
    const c = $('#ctl', root), out = [];
    const ctl = M.controls || [];
    if (ctl.includes('psu')) {
      const p = st.parts.find(x => x.type === 'psu');
      if (p) out.push(`<div class="cg"><label>Power supply</label><button class="tog ${p.on !== false ? 'on' : ''}" id="psuOn">${p.on !== false ? 'ON' : 'OFF'}</button><input type="range" id="psuV" min="0" max="15" step="0.5" value="${p.volts ?? 12}" aria-label="Volts"><output id="psuVo">${(p.volts ?? 12).toFixed(1)} V</output></div>`);
    }
    if (ctl.includes('brake')) out.push(`<div class="cg"><label>Preno</label><input type="range" id="brk" min="0" max="5" step="0.1" value="${W().env.brake || 0}" aria-label="Preno"><output id="brko">${(W().env.brake || 0).toFixed(1)} N·m</output></div>`);
    if (ctl.includes('model')) {
      const cur = (st.parts.find(p => p.type === 'mosfet' || p.type === 'npn') || {}).model;
      out.push(`<div class="cg"><label>Switch</label><div class="seg sm" id="mdl">${(M.models || []).map(m => `<button data-m="${m}" class="${m === cur ? 'on' : ''}">${m}${st.S.tried.has(m) ? ' ✓' : ''}</button>`).join('')}</div></div>`);
    }
    if (ctl.includes('jumper')) { const hp = st.parts.find(p => p.type === 'l298n'); if (hp) out.push(`<div class="cg"><label>ENA jumper</label><button class="tog ${hp.jumperENA ? 'on' : ''}" id="jmp">${hp.jumperENA ? 'Nakakabit' : 'Tinanggal'}</button></div>`); }
    if (ctl.includes('button') && st.parts.some(p => p.type === 'button')) out.push(`<div class="cg"><label>Button</label><button class="btn sm" id="pbtn">Pindutin (hawakan)</button></div>`);
    if (ctl.includes('jam')) out.push(`<div class="cg"><label>Gumawa ng problema</label><button class="btn sm" id="jamC">Basang pakain (bara)</button><button class="btn sm" id="jamS">Bato</button><button class="btn sm" id="jamR">Alisin ang bato</button></div>`);
    if (ctl.includes('hopper')) out.push(`<div class="cg"><label>Hopper</label><button class="btn sm" id="hopF">Punuin (11 kg)</button><button class="btn sm" id="hopE">Halos ubos (0.8 kg)</button></div>`);
    if (ctl.includes('clock') || farm) out.push(`<div class="cg"><label>Orasan</label>${[[5, 59, 45], [9, 59, 45], [13, 59, 45], [17, 59, 45]].map(([a, b, c2]) => `<button class="btn sm" data-clk="${a * 3600 + b * 60 + c2}">${a}:${b}</button>`).join('')}${farm ? `<button class="btn sm" id="ffBtn">${ICON.ff}<span>Laktawan</span></button>` : ''}</div>`);
    c.innerHTML = out.join('');
    c.hidden = !out.length;
    const on = (sel, ev, fn) => { const el = $(sel, c); if (el) el.addEventListener(ev, fn); };
    on('#psuOn', 'click', () => { const p = st.parts.find(x => x.type === 'psu'); p.on = p.on === false; setPart(p.id, { on: p.on }); renderCtl(); });
    on('#psuV', 'input', e => { const p = st.parts.find(x => x.type === 'psu'); p.volts = +e.target.value; setPart(p.id, { volts: p.volts }); $('#psuVo', c).textContent = p.volts.toFixed(1) + ' V'; });
    on('#brk', 'input', e => { W().env.brake = +e.target.value; $('#brko', c).textContent = (+e.target.value).toFixed(1) + ' N·m'; });
    on('#mdl', 'click', e => { const b = e.target.closest('button'); if (!b) return; setModel(b.dataset.m); });
    on('#jmp', 'click', () => { const hp = st.parts.find(p => p.type === 'l298n'); hp.jumperENA = !hp.jumperENA; applyCircuit(true); renderCtl(); });
    const pb = $('#pbtn', c);
    if (pb) { const dn = e => { e.preventDefault(); pb.classList.add('on'); W().pressButton('k', true); }, up = () => { pb.classList.remove('on'); W().pressButton('k', false); }; pb.addEventListener('pointerdown', dn); pb.addEventListener('pointerup', up); pb.addEventListener('pointerleave', up); pb.addEventListener('pointercancel', up); }
    on('#jamC', 'click', () => W().injectJam('clump'));
    on('#jamS', 'click', () => W().injectJam('stone'));
    on('#jamR', 'click', () => { const r = W().removeStone(); toast(r === 'ok' ? 'Naalis ang bara.' : r === 'delikado' ? 'DELIKADO: umaandar pa ang motor! Patayin muna ang power.' : 'Walang bara.', r === 'ok' ? 'ok' : r === 'delikado' ? 'bad' : 'info'); });
    on('#hopF', 'click', () => { W().feed.hopper = 11000; W().once.delete('empty'); toast('Pinuno ang hopper: 11 kg.', 'ok'); });
    on('#hopE', 'click', () => { W().feed.hopper = 800; toast('Halos ubos na ang hopper: 0.8 kg.', 'info'); });
    $$('[data-clk]', c).forEach(b => b.onclick = () => { const w = W(), tod = w.timeOfDay(); let d = +b.dataset.clk - tod; if (d < 0) d += 86400; if (farm) w.skip(d); else w.clock0 += d; });
    on('#ffBtn', 'click', () => fastForward());
  }
  function setPart(id, patch) { const wp = W().part(id); if (wp) Object.assign(wp, patch); W().dirty = true; app.msave(M.id, { parts: st.parts }); }
  function setModel(model) {
    if (!M.variant) return;
    const v = M.variant(model); st.parts = v.parts; st.wires = v.wires;
    newWorld(); applyCircuit(true); renderCtl(); toast('Switch: ' + model + '. Pindutin ang SURIIN para subukan.', 'info');
  }
  function fastForward() {
    const w = W();
    if (Math.abs(w.meters.rpm) > 0.5 || w.buzz) { toast('Hindi puwedeng lumaktaw habang may ginagawa ang feeder.', 'info'); return; }
    const tod = w.timeOfDay(); let best = Infinity;
    for (const x of [6 * 3600, 10 * 3600, 14 * 3600, 0]) { let d = x - 20 - tod; while (d <= 0) d += 86400; best = Math.min(best, d); }
    w.skip(best);
  }

  /* ================= ACTION BAR ================= */
  function renderAct() {
    const a = $('#act', root);
    const speeds = farm ? [1, 10, 60, 300] : [1, 5, 20];
    a.innerHTML = (hasCode ? (st.running ? `<button class="btn big" id="bStop">${ICON.stop}<span>Itigil</span></button>` : `<button class="btn big pri" id="bUp">${ICON.play}<span>I-upload</span></button>`) : '') +
      (hasTest ? `<button class="btn big ok" id="bChk">${ICON.check}<span>Suriin</span></button>` : '') +
      (matchMedia('(max-width: 479px)').matches
        ? `<button class="btn spdc" id="spdC" aria-label="Bilis ng oras (pindutin para palitan)">${ICON.ff}<span>×${st.speed}</span></button>`
        : `<div class="seg spd" id="spd" aria-label="Bilis ng oras">${speeds.map(s => `<button data-s="${s}" class="${st.speed === s ? 'on' : ''}">×${s}</button>`).join('')}</div>`);
    const u = $('#bUp', a); if (u) u.onclick = upload;
    const s = $('#bStop', a); if (s) s.onclick = () => stopRun(false);
    const c = $('#bChk', a); if (c) c.onclick = suriin;
    const setSpeed = v => { st.speed = v; if (st.mcu) st.mcu.setSpeed(st.speed); st.rec.dt = 0.05 * Math.max(1, st.speed / 5); renderAct(); };
    const sg = $('#spd', a); if (sg) sg.onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.s); };
    const sc = $('#spdC', a); if (sc) sc.onclick = () => { const v = speeds[(speeds.indexOf(st.speed) + 1) % speeds.length]; setSpeed(v); toast('Bilis ng oras: ×' + v + (v > 1 ? ' (mas mabilis kaysa totoong buhay)' : ' (totoong bilis)'), 'info', 1600); };
  }

  /* ================= TABS ================= */
  function setTab(t) {
    st.tab = t; app.msave(M.id, { tab: t });
    $$('.tabs button', root).forEach(b => { b.classList.toggle('on', b.dataset.t === t); b.setAttribute('aria-selected', b.dataset.t === t); });
    $$('.tp', root).forEach(p => p.hidden = p.dataset.p !== t);
    if (t === 'aral') renderAral(); if (t === 'gawain') renderGawain(); if (t === 'code') renderCode(); if (t === 'metro') renderMetro(true);
    W().scope.on = t === 'metro' && st.scope;
    $('#tabc', root).scrollTop = 0;
  }
  $('.tabs', root).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { setTab(b.dataset.t); sound.click(); } });

  /* ---------- ARAL ---------- */
  function renderAral() {
    const p = $('[data-p="aral"]', root), L = M.lesson;
    let html = '';
    if (M.dojo) {
      const solved = app.mstate(M.id).stars > 0;
      html += `<div class="box sym"><h3>Ang reklamo</h3><p>${esc(M.symptom)}</p></div>
        <p>Ikaw ang teknisyan. Hanapin ang mali sa <b>wiring</b> o sa <b>code</b>, ayusin, tapos pindutin ang <b>Suriin</b>. Gamitin ang <b>Metro</b> (multimeter at Talaan) para mag-imbestiga, gaya sa totoong pag-debug.</p>
        ${solved ? `<div class="box take"><h3>Ang dahilan</h3><p>${esc(M.cause)}</p></div><div class="box safe"><h3>Aral</h3><p>${esc(M.aral)}</p></div>` : '<p class="muted">Lalabas ang tunay na dahilan at ang aral kapag naayos mo na.</p>'}`;
    } else if (M.workshop) {
      html += `<h2>Malayang Workshop</h2><p>${esc(M.task)}</p><ul class="steps"><li>Idagdag ang mga piyesa mula sa <b>Gawain → Mga piyesa</b>.</li><li>I-tap ang piyesa sa 3D para magkabit ng wire.</li><li>Isulat ang code at pindutin ang <b>I-upload</b>.</li><li>Bantayan ang <b>Metro</b>: kuryente, init at Talaan.</li></ul>`;
    } else if (L) {
      html += `<h2>Ipaliwanag: ${esc(L.topic)}</h2><p class="lead">Step by step, na parang tinuturuan ang isang bata:</p>
        <ol class="steps">${L.bata.map(x => '<li>' + esc(x) + '</li>').join('')}</ol>
        <div class="box buhay"><h3>Halimbawa sa totoong buhay</h3><p>${esc(L.buhay)}</p></div>
        <div class="box take"><h3>Main takeaway</h3><p>${esc(L.takeaway)}</p></div>
        ${L.safety ? `<div class="box safe"><h3>Para hindi masira</h3><ul>${L.safety.map(x => '<li>' + esc(x) + '</li>').join('')}</ul></div>` : ''}`;
    }
    html += `<div class="row"><button class="btn pri" id="goTask">Simulan ang gawain →</button></div>`;
    if (M.quiz && M.quiz.length) html += `<h3 class="qh">Pagsusulit</h3><div id="quiz">${M.quiz.map((q, i) => quizItem(q, i)).join('')}</div>`;
    p.innerHTML = html;
    $('#goTask', p).onclick = () => setTab('gawain');
    $$('.qopt', p).forEach(b => b.onclick = () => answer(+b.dataset.q, +b.dataset.o));
  }
  function quizItem(q, i) {
    const a = st.quizDone[i];
    return `<div class="quiz" data-q="${i}"><p><b>${i + 1}.</b> ${esc(q.q)}</p><div class="qo">${q.o.map((o, k) => `<button class="qopt ${a !== undefined ? (k === q.a ? 'right' : k === a ? 'wrong' : '') : ''}" data-q="${i}" data-o="${k}" ${a !== undefined ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>${a !== undefined ? `<p class="why ${a === q.a ? 'ok' : 'no'}">${a === q.a ? 'Tama!' : 'Hindi.'} ${esc(q.why)}</p>` : ''}</div>`;
  }
  function answer(i, k) {
    if (st.quizDone[i] !== undefined) return;
    st.quizDone[i] = k; app.msave(M.id, { quiz: st.quizDone });
    const q = M.quiz[i];
    if (k === q.a) { sound.ok(); app.addXP(10); } else sound.bad();
    const el = $(`.quiz[data-q="${i}"]`, root); el.outerHTML = quizItem(q, i);
    $$(`.quiz[data-q="${i}"] .qopt`, root).forEach(b => b.onclick = () => answer(+b.dataset.q, +b.dataset.o));
  }

  /* ---------- GAWAIN ---------- */
  function goalState(g) {
    if (g.live) return st.liveDone.has(g.id) ? true : null;
    if (!st.lastCheck) return null;
    return st.lastCheck[g.id];
  }
  function renderGawain() {
    const p = $('[data-p="gawain"]', root); if (!p || st.tab !== 'gawain') return;
    const goals = (M.goals || []).map(g => { const s = goalState(g); return `<li class="${s === true ? 'ok' : s ? 'no' : ''}"><span class="gi">${s === true ? ICON.check : s ? ICON.x : ''}</span><div>${esc(g.t)}${g.bonus ? ' <span class="tagp">bonus</span>' : ''}${g.live ? ' <span class="tagp live">live</span>' : ''}${s && s !== true ? `<small>${esc(s)}</small>` : ''}</div></li>`; }).join('');
    const hints = (M.hints || []).slice(0, st.hints).map((x, i) => `<li><b>Pahiwatig ${i + 1}:</b> ${esc(x)}</li>`).join('');
    const w = W(), dmg = w.damageList();
    const wires = st.wires.map((x, i) => `<li class="${i === st.selWire ? 'sel' : ''}"><button class="wl" data-w="${i}"><i class="${x.gauge}"></i><span>${esc(termName(st.parts, x.a))} → ${esc(termName(st.parts, x.b))}</span>${w.broken.has(i) ? '<em class="bad">naputol</em>' : ''}${x.lock ? ICON.lock : ''}</button></li>`).join('');
    const tray = (M.tray || []).map(t => `<button class="btn sm" data-add="${esc(t.id)}" ${part(t.id) ? 'disabled' : ''}>${ICON.plus}<span>${esc(partName(mkP(t.id, t.type, t.x || {})))}</span></button>`).join('');
    p.innerHTML = `
      ${M.task ? `<p class="task">${esc(M.task)}</p>` : ''}
      ${goals ? `<h3>Mga layunin</h3><ul class="goals">${goals}</ul>` : ''}
      ${(M.hints || []).length ? `<div class="row"><button class="btn sm" id="hintBtn" ${st.hints >= M.hints.length ? 'disabled' : ''}>${ICON.hint}<span>Pahiwatig (${st.hints}/${M.hints.length})</span></button></div><ul class="hints">${hints}</ul>` : ''}
      ${tray ? `<h3>Mga piyesa sa kahon</h3><div class="row wrap">${tray}</div>` : ''}
      <h3>Mga wire (${st.wires.length})</h3>
      ${st.wires.length ? `<ul class="wlist">${wires}</ul>` : '<p class="muted">Wala pang wire. I-tap ang isang piyesa sa 3D para magsimula.</p>'}
      <p class="muted small">Makapal (AWG 18, 8A) para sa daanan ng motor at baterya; manipis (jumper, 1.5A) para sa signal at sensor.</p>
      <h3>Mga piyesa</h3><div class="row wrap">${st.parts.map(x => `<button class="chipb" data-part="${esc(x.id)}">${esc(partName(x))}${w.dead[x.id] ? ' <em class="bad">sira</em>' : ''}</button>`).join('')}</div>
      <div class="row wrap">
        <button class="btn sm ${dmg.length ? 'warn' : ''}" id="fixBtn" ${dmg.length ? '' : 'disabled'}>${ICON.wrench}<span>Palitan ang sira${dmg.length ? ' (' + dmg.length + ')' : ''}</span></button>
        <button class="btn sm" id="resetLab">${ICON.refresh}<span>I-reset ang lab</span></button>
        ${M.workshop ? '' : `<button class="btn sm" id="resetWire">Ibalik ang orihinal na wiring</button>`}
      </div>
      <p class="muted small">Gastos sa nasira ngayong session: <b>₱${w.stats.cost}</b>${M.practice ? ' (practice lab: libre)' : ''}</p>
      ${app.mstate(M.id).stars > 0 && M.sol ? `<details class="sol"><summary>Tingnan ang isang tamang sagot</summary><div id="solBody"></div></details>` : ''}`;
    const hb = $('#hintBtn', p); if (hb) hb.onclick = () => { st.hints++; app.msave(M.id, { hints: st.hints }); renderGawain(); sound.click(); };
    $$('[data-add]', p).forEach(b => b.onclick = () => addPart((M.tray || []).find(t => t.id === b.dataset.add)));
    $$('.wl', p).forEach(b => b.onclick = () => selectWire(+b.dataset.w));
    $$('[data-part]', p).forEach(b => b.onclick = () => openPartSheet(b.dataset.part));
    $('#fixBtn', p).onclick = repair;
    $('#resetLab', p).onclick = async () => { if (await confirmBox('I-reset ang lab?', 'Babalik sa simula ang oras, pakain at init. Mananatili ang wiring at code mo.', 'I-reset')) { stopRun(true); newWorld(); applyCircuit(true); } };
    const rw = $('#resetWire', p); if (rw) rw.onclick = async () => { if (await confirmBox('Ibalik ang orihinal na wiring?', 'Mabubura ang mga wire na idinagdag o binago mo.', 'Ibalik')) { st.parts = clone(M.parts); st.wires = clone(M.wires); newWorld(); applyCircuit(true); } };
    const sb = $('#solBody', p);
    if (sb) { const sol = solutionOf(M); sb.innerHTML = `<p class="small">Mga wire:</p><ul class="small">${sol.wires.map(x => `<li>${esc(termName(sol.parts, x.a))} → ${esc(termName(sol.parts, x.b))}${x.gauge === 'thick' ? ' (makapal)' : ''}</li>`).join('')}</ul>${sol[st.lang] ? `<pre class="code">${esc(sol[st.lang])}</pre>` : ''}`; }
  }
  async function repair() {
    const w = W(), d = w.damageList(); if (!d.length) return;
    const ok = await confirmBox('Palitan ang mga nasira?', 'Papalitan: ' + d.map(x => esc(x.name)).join(', ') + '.' + (M.practice ? ' (Libre sa practice lab.)' : ' Ang gastos ay naitala na. Ayusin muna ang sanhi para hindi maulit!'), 'Palitan');
    if (!ok) return;
    stopRun(true); w.repair(); applyCircuit(true); toast('Napalitan ang mga sira. Ayusin ang sanhi bago mag-upload ulit!', 'ok');
  }

  /* ---------- CODE ---------- */
  let ed = null, typingT = 0;
  function renderCode() {
    const p = $('[data-p="code"]', root); if (!p) return;
    if (p.dataset.ready) { if (ed) ed.setLang(st.lang); return; }
    p.dataset.ready = '1';
    p.innerHTML = `<div class="codehead"><div class="seg" id="lseg"><button data-l="c">Arduino C++</button>${M.cOnly ? '' : '<button data-l="py">Python</button>'}</div>
        <span class="sp"></span>${M.lockCode ? '<span class="muted small">Hindi kailangang baguhin ang code dito</span>' : `<button class="btn sm" id="blank">Punan ang ____</button><button class="btn sm" id="resetCode">I-reset</button>`}</div>
      <div id="edHost"></div><div class="keys" id="keys"></div>
      <div class="term-box"><header>Output ng compiler</header><pre id="cons"><span class="t">Pindutin ang ▶ I-upload para i-compile at patakbuhin ang code.</span></pre></div>
      <div class="term-box"><header>Serial Monitor (9600 baud)</header><pre id="serial">(walang output)</pre></div>
      <p class="small muted" id="langNote"></p>`;
    ed = makeEditor($('#edHost', p), st.codes[st.lang], st.lang, v => { st.codes[st.lang] = v; app.msave(M.id, { codes: st.codes }); }, { readOnly: !!M.lockCode, onFocus: f => {
      clearTimeout(typingT);
      if (f) play.classList.toggle('typing', matchMedia('(max-width: 899px)').matches);
      else typingT = setTimeout(() => { if (!ed || document.activeElement !== ed.el) play.classList.remove('typing'); }, 220);
    } });
    const sync = () => {
      $$('#lseg button', p).forEach(b => b.classList.toggle('on', b.dataset.l === st.lang));
      const keys = st.lang === 'py' ? [':', '(', ')', '=', '==', '"', '    ', 'HIGH', 'LOW', 'True', 'False', 'delay(', 'analogWrite(', 'digitalWrite(', 'millis()', 'print(', '#'] : [';', '{', '}', '(', ')', '=', '==', '"', '<', '>', '&&', '||', '++', 'HIGH', 'LOW', 'delay(', 'analogWrite(', 'digitalWrite(', 'millis()', '//'];
      $('#keys', p).innerHTML = M.lockCode ? '' : keys.map(k => '<button data-k="' + esc(k) + '">' + (k === '    ' ? 'Tab' : esc(k)) + '</button>').join('');
      $$('#keys button', p).forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => ed.ins(b.dataset.k); });
      $('#langNote', p).textContent = st.lang === 'py' ? 'Python mode: pareho ang pangalan ng mga utos (pinMode, analogWrite, delay) para madaling ikumpara sa C++. Paalala: ang totoong Arduino Uno ay C++ ang gamit; ang Python (MicroPython) ay para sa ibang board gaya ng ESP32 at Raspberry Pi Pico.' : 'Arduino C++: ang wikang ginagamit sa totoong Arduino IDE. Tandaan: sa Arduino Uno, ang int ay 16-bit lang (−32,768 hanggang 32,767).';
    };
    sync();
    $('#lseg', p).onclick = e => { const b = e.target.closest('button'); if (!b) return; stopRun(true); st.lang = b.dataset.l; app.P.lang = st.lang; app.msave(M.id, { lang: st.lang }); ed.setLang(st.lang); ed.set(st.codes[st.lang] || M.code[st.lang] || ''); sync(); };
    const rc = $('#resetCode', p); if (rc) rc.onclick = async () => { if (await confirmBox('I-reset ang code?', 'Babalik sa orihinal na code ng misyon (' + (st.lang === 'py' ? 'Python' : 'C++') + ').', 'I-reset')) { st.codes[st.lang] = M.code[st.lang]; ed.set(M.code[st.lang]); } };
    const bl = $('#blank', p); if (bl) bl.onclick = () => { if (!ed.nextBlank()) toast('Wala nang ____ na kailangang punan.', 'info'); };
    serialDirty = true;
  }
  function consLog(html, reset) { const p = $('#cons', root); if (!p) return; if (reset) p.innerHTML = ''; p.innerHTML += html + '\n'; p.scrollTop = p.scrollHeight; }
  function showCompile(r) {
    if (st.tab === 'code' || r.errors.length) { if (!$('#cons', root)) { setTab('code'); } }
    const file = st.lang === 'py' ? 'main.py' : 'sketch.ino';
    consLog('<span class="t">Kino-compile ang ' + file + '…</span>', true);
    for (const w of r.warnings || []) consLog('<span class="w">' + file + ':' + w.line + ': babala: ' + esc(w.msg) + '</span>\n<span class="t">  → ' + esc(w.tl) + '</span>');
    for (const e of r.errors) consLog('<span class="e">' + file + ':' + e.line + ': error: ' + esc(e.msg) + '</span>\n<span class="t">  → ' + esc(e.tl) + '</span>');
    if (ed) ed.markErr(r.errors.map(e => e.line));
    if (!r.errors.length) consLog('<span class="g">Tapos ang compile. Walang error.</span>');
  }

  /* ---------- METRO ---------- */
  function termOptions(sel) {
    return st.parts.map(p => `<optgroup label="${esc(partName(p))}">${PDEF[p.type].terms.map(([k, lab]) => { const key = p.id + '.' + k; return `<option value="${esc(key)}" ${key === sel ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</optgroup>`).join('');
  }
  function defaultProbe() {
    const q = st.parts.find(p => p.type === 'mosfet'), m = st.parts.find(p => p.type === 'motor'), u = st.parts.find(p => p.type === 'uno');
    if (q) return [q.id + '.G', q.id + '.S'];
    if (m) return [m.id + '.P', m.id + '.N'];
    if (u) return [u.id + '.V5', u.id + '.GND'];
    return [null, null];
  }
  function renderMetro(full) {
    const p = $('[data-p="metro"]', root); if (!p || st.tab !== 'metro') return;
    const w = W(), m = w.meters;
    if (full || !p.dataset.ready) {
      p.dataset.ready = '1';
      if (!st.mm.a || !part(st.mm.a.split('.')[0]) || !part((st.mm.b || '').split('.')[0])) [st.mm.a, st.mm.b] = defaultProbe();
      p.innerHTML = `<div class="tiles" id="tiles"></div>
        <h3>Multimeter</h3>
        <div class="mm"><label><span class="dot red"></span>Pula (+)<select id="mmA">${termOptions(st.mm.a)}</select></label><label><span class="dot blk"></span>Itim (COM)<select id="mmB">${termOptions(st.mm.b)}</select></label><output id="mmV">—</output></div>
        <p class="muted small">Gaya ng totoong multimeter: ilagay ang pulang probe sa isang terminal at ang itim sa isa pa. Hal. Gate at Source = Vgs ng MOSFET (dapat mga 5V kapag ON).</p>
        <h3>Kuryente at bilis (huling 20 segundo)</h3><canvas id="strip" class="strip"></canvas>
        <h3>Oscilloscope <button class="btn sm" id="scopeBtn">${st.scope ? 'Patayin' : 'Buksan'}</button></h3>
        ${st.scope ? '<canvas id="scope" class="strip tall"></canvas><p class="muted small">Dilaw: boltahe sa M− (Drain/OUT); asul: kuryente ng motor; rosas: pin ng PWM. Makikita rito ang PWM at ang SPIKE kapag walang flyback diode.</p>' : '<p class="muted small">Ipakita ang hugis ng boltahe at kuryente sa loob ng ilang millisecond (PWM, spike). Medyo bumabagal ang simulation habang bukas.</p>'}
        ${st.parts.some(x => x.type === 'lcd') ? '<h3>LCD</h3><div class="lcd" id="lcd"></div>' : ''}
        <h3>Talaan (log)</h3><ul class="log" id="log"></ul>`;
      $('#mmA', p).onchange = e => { st.mm.a = e.target.value; };
      $('#mmB', p).onchange = e => { st.mm.b = e.target.value; };
      $('#scopeBtn', p).onclick = () => { st.scope = !st.scope; W().scope.on = st.scope; renderMetro(true); };
      renderLog();
    }
    const hottest = Object.entries(w.temp).filter(([id]) => part(id)).sort((a, b) => b[1] - a[1])[0];
    const wmax = w.wireT.length ? Math.max(...w.wireT) : w.env.ambient;
    const tiles = [
      ['Boltahe ng motor', (Math.abs(m.vm) || 0).toFixed(1), 'V', ''],
      ['Kuryente ng motor', Math.abs(m.i).toFixed(2), 'A', Math.abs(m.i) > 2 ? 'bad' : ''],
      ['Bilis ng auger', m.rpm.toFixed(0), 'rpm', ''],
      ['Init ng motor', w.m.T.toFixed(0), '°C', w.m.T > 70 ? 'bad' : w.m.T > 50 ? 'warn' : ''],
      ['5V ng Arduino', (m.v5 || 0).toFixed(2), 'V', m.v5 && m.v5 < 4.5 ? 'bad' : ''],
      ['Pinakamainit na piyesa', hottest ? hottest[1].toFixed(0) : '—', hottest ? '°C ' + esc(partName(part(hottest[0]))) : '', hottest && hottest[1] > 90 ? 'bad' : ''],
      ['Pinakamainit na wire', wmax.toFixed(0), '°C', wmax > 70 ? 'bad' : ''],
    ];
    $('#tiles', p).innerHTML = tiles.map(([k, v, u, c]) => `<div class="tile ${c}"><small>${k}</small><b>${v}<i>${u}</i></b></div>`).join('');
    // multimeter (pinapakinis: parang tunay na DMM na nag-a-average)
    const v = st.mm.a && st.mm.b ? w.probe(st.mm.a, st.mm.b) : null;
    st.mm.v = v === null ? null : st.mm.v === null || st.mm.v === undefined ? v : st.mm.v + (v - st.mm.v) * 0.35;
    $('#mmV', p).textContent = st.mm.v === null ? 'OL (lumulutang)' : st.mm.v.toFixed(2) + ' V';
    drawStrip($('#strip', p));
    if (st.scope) drawScope($('#scope', p));
    const lcd = $('#lcd', p); if (lcd) lcd.innerHTML = w.lcd.on ? w.lcd.lines.map(l => '<div>' + esc((l || '').padEnd(16).slice(0, 16)).replace(/ /g, '&nbsp;') + '</div>').join('') : '<div class="off">(walang power)</div>';
  }
  function renderLog() {
    const el = $('#log', root); if (!el) return; logDirty = false;
    const w = W();
    el.innerHTML = w.log.slice(-60).reverse().map(e => `<li class="${e.lvl}"><time>${farm || M.scene?.clock0 !== undefined ? hm(e.tod ?? (w.clock0 + e.t) % 86400) : 't=' + e.t.toFixed(1) + 's'}</time>${esc(e.msg)}</li>`).join('') || '<li class="muted">Wala pang nangyayari.</li>';
  }
  function canvasCtx(c) {
    const r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W2 = Math.max(10, Math.round(r.width * dpr)), H2 = Math.max(10, Math.round(r.height * dpr));
    if (c.width !== W2 || c.height !== H2) { c.width = W2; c.height = H2; }
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); return { x, w: W2, h: H2, dpr };
  }
  function drawStrip(c) {
    if (!c) return; const { x, w: Wd, h: Hd, dpr } = canvasCtx(c);
    const css = getComputedStyle(play);
    x.fillStyle = css.getPropertyValue('--card2') || '#fff'; x.fillRect(0, 0, Wd, Hd);
    const tl = st.rec.tl, tEnd = W().t, span = 20 * Math.max(1, st.speed / 5);
    const pts = []; for (let k = tl.length - 1; k >= 0 && tl[k].t >= tEnd - span; k--) pts.push(tl[k]); pts.reverse();
    x.strokeStyle = 'rgba(128,128,128,0.35)'; x.lineWidth = 1; for (let g = 1; g < 4; g++) { x.beginPath(); x.moveTo(0, Hd * g / 4); x.lineTo(Wd, Hd * g / 4); x.stroke(); }
    const plot = (get, max, color) => { x.strokeStyle = color; x.lineWidth = 2 * dpr; x.beginPath(); pts.forEach((s, k) => { const px = (s.t - (tEnd - span)) / span * Wd, py = Hd - 6 * dpr - Math.max(-0.1, Math.min(1.05, get(s) / max)) * (Hd - 12 * dpr); k ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
    const imax = Math.max(1, ...pts.map(s => Math.abs(s.i))), rmax = Math.max(60, ...pts.map(s => Math.abs(s.rpm)));
    plot(s => Math.abs(s.rpm), rmax, '#2f8f4e'); plot(s => Math.abs(s.i), imax, '#e5533d');
    x.font = `${12 * dpr}px system-ui, sans-serif`; x.fillStyle = '#2f8f4e'; x.fillText('rpm (max ' + rmax.toFixed(0) + ')', 6 * dpr, 14 * dpr); x.fillStyle = '#e5533d'; x.fillText('A (max ' + imax.toFixed(2) + ')', 6 * dpr, 30 * dpr);
  }
  function drawScope(c) {
    if (!c) return; const { x, w: Wd, h: Hd, dpr } = canvasCtx(c);
    x.fillStyle = '#0d1a14'; x.fillRect(0, 0, Wd, Hd);
    x.strokeStyle = 'rgba(120,200,150,0.18)'; x.lineWidth = 1;
    for (let g = 1; g < 10; g++) { x.beginPath(); x.moveTo(Wd * g / 10, 0); x.lineTo(Wd * g / 10, Hd); x.stroke(); }
    for (let g = 1; g < 6; g++) { x.beginPath(); x.moveTo(0, Hd * g / 6); x.lineTo(Wd, Hd * g / 6); x.stroke(); }
    const w = W(), span = 0.01, d = w.scopeRead(span); if (d.length < 2) return;
    const t0 = w.t - span, vmax = Math.max(15, ...d.map(r => Math.abs(r[3]))), imax = Math.max(1, ...d.map(r => Math.abs(r[1])));
    const plot = (k, max, color) => { x.strokeStyle = color; x.lineWidth = 1.6 * dpr; x.beginPath(); d.forEach((r, n) => { const px = (r[0] - t0) / span * Wd, py = Hd * 0.92 - (r[k] / max) * Hd * 0.84; n ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
    plot(3, vmax, '#f2c12e'); plot(1, imax, '#5cc8ff'); plot(4, vmax, '#ff6fb1');
    x.font = `${11 * dpr}px ui-monospace, monospace`; x.fillStyle = '#f2c12e'; x.fillText('V(M−) max ' + Math.max(...d.map(r => r[3])).toFixed(1) + 'V', 6 * dpr, 14 * dpr);
    x.fillStyle = '#5cc8ff'; x.fillText('I ' + imax.toFixed(2) + 'A', 6 * dpr, 28 * dpr); x.fillStyle = '#cfe'; x.fillText('1 ms/hati', Wd - 80 * dpr, Hd - 6 * dpr);
  }

  /* ================= SURIIN ================= */
  async function suriin() {
    sound.init();
    if (!hasTest) return;
    const code = hasCode ? (ed ? ed.get() : st.codes[st.lang]) : null;
    if (hasCode) { const r = compile(code, st.lang); showCompile(r); if (r.errors.length) { sound.bad(); setTab('code'); toast('May error ang code. Ayusin muna bago suriin.', 'bad'); return; } }
    stopRun(true); st.paused = true; st.checking = true; sound.silence();
    const s = sheet(`<h2>Sinusuri…</h2><p class="muted">Pinapatakbo ang circuit at code mo nang mabilis${M.final ? ' (2 araw sa manukan, nilalaktawan ang mga oras na walang nangyayari)' : ''}.</p><div class="bar"><i id="pbar"></i></div><p class="small muted" id="ptxt">0%</p>`, { modal: true, cls: 'narrow' });
    const pbar = s.querySelector('#pbar'), ptxt = s.querySelector('#ptxt');
    let ctx;
    try {
      ctx = await runCheck(M, st.parts, st.wires, code, st.lang, {
        maxWall: 150000, yield: macroYield,
        onProgress: f => { const pc = Math.round(Math.max(0, Math.min(1, f)) * 100); pbar.style.width = pc + '%'; ptxt.textContent = pc + '%'; },
      });
    } catch (e) { s.close(); st.paused = false; st.checking = false; toast('Nagka-problema sa pagsusuri: ' + esc(e.message || e), 'bad'); return; }
    s.close(); st.paused = false; st.checking = false;
    if (ctx.compileErrors) { toast('May error ang code.', 'bad'); return; }
    let res; try { res = M.test.check(ctx); } catch (e) { res = { err: 'Hindi masuri: ' + (e.message || e) }; }
    if (M.models) { const q = st.parts.find(p => p.type === 'mosfet' || p.type === 'npn'); if (q) { st.S.tried.add(q.model); app.msave(M.id, { tried: [...st.S.tried] }); renderCtl(); } }
    st.lastCheck = res; app.msave(M.id, { lastCheck: res });
    for (const g of M.goals || []) if (g.live && !st.liveDone.has(g.id)) { try { if (g.live(ctx.w, st.S)) liveGoal(g); } catch (e) { /* wala */ } }
    showResults(ctx, res);
    if (st.tab === 'gawain') renderGawain();
  }
  function stars(res, ctx) {
    const ok = id => st.liveDone.has(id) || (res && res[id] === true);
    const req = (M.goals || []).filter(g => !g.bonus), bon = (M.goals || []).filter(g => g.bonus);
    if (!req.every(g => ok(g.id))) return 0;
    let s = 1;
    if (bon.every(g => ok(g.id)) && (M.practice || !ctx || ctx.w.stats.cost === 0)) s++;
    if (st.hints === 0) s++;
    return s;
  }
  function checkComplete(ctx = null) {
    const s = stars(st.lastCheck, ctx);
    if (s > 0) { const first = app.complete(M.id, s, M.xp || 100); renderStars(); return { s, first }; }
    return { s: 0 };
  }
  function renderStars() { const s = app.mstate(M.id).stars || 0; $('#pStars', root).innerHTML = [0, 1, 2].map(k => (k < s ? ICON.star : ICON.starO)).join(''); }
  function showResults(ctx, res) {
    const rerr = ctx.res && !ctx.res.ok && ctx.res.error ? ctx.res.error : null;
    const goals = (rerr ? `<li class="no"><span class="gi">${ICON.x}</span><div>${rerr.msg === 'timeout' || /matagal/.test(rerr.tl || '') ? 'Hindi natapos ang pagsusuri: ' + esc(rerr.tl || rerr.msg) + ' Baka may walang katapusang loop (hal. while na hindi lumalabas) sa code.' : 'Huminto ang code' + (rerr.line ? ' sa linya ' + rerr.line : '') + ': ' + esc(rerr.tl || rerr.msg)}</div></li>` : '') + (M.goals || []).map(g => { const v = g.live ? (st.liveDone.has(g.id) || null) : res[g.id]; return `<li class="${v === true ? 'ok' : v ? 'no' : ''}"><span class="gi">${v === true ? ICON.check : v ? ICON.x : ''}</span><div>${esc(g.t)}${g.bonus ? ' <span class="tagp">bonus</span>' : ''}${v && v !== true ? `<small>${esc(v)}</small>` : g.live && v !== true ? '<small>' + esc(g.how || 'Gawin ito habang live (▶ I-upload).') + '</small>' : ''}</div></li>`; }).join('') + (res.err ? `<li class="no"><div>${esc(res.err)}</div></li>` : '');
    const { s, first } = checkComplete(ctx);
    const passed = s > 0;
    if (passed) sound.ok(); else sound.bad();
    // ano ang nangyari: mahahalagang talaan
    const seen = new Set(), evs = ctx.log.filter(e => (e.lvl === 'bad' || e.lvl === 'warn' || e.lvl === 'ok') && !seen.has(e.msg.slice(0, 40)) && seen.add(e.msg.slice(0, 40))).slice(0, 8);
    const diag = ctx.diag.filter(d => d.lvl === 'bad' || d.lvl === 'warn').slice(0, 5);
    const tl = ctx.tl, chart = tl.length > 3 ? lineChart(tl.map(x => x.t), [{ v: tl.map(x => x.rpm), color: '#2f8f4e', label: 'Bilis', unit: 'rpm' }, { v: tl.map(x => Math.abs(x.i)), color: '#e5533d', label: 'Kuryente', unit: 'A' }], { marks: ctx.log.filter(e => e.lvl === 'bad').slice(0, 12).map(e => ({ t: e.t, color: '#e5533d' })) }) : '';
    const R = ctx.report;
    const rep = R && R.fed ? `<div class="tiles">${R.fed.map((f, k) => `<div class="tile ${f >= 0.9 ? 'okt' : 'bad'}"><small>Busog, Araw ${k + 1}</small><b>${Math.round(f * 100)}<i>%</i></b></div>`).join('')}<div class="tile"><small>Itlog</small><b>${R.eggs}</b></div><div class="tile"><small>Sayang na pakain</small><b>${Math.round(R.waste)}<i>g</i></b></div><div class="tile"><small>Pinakamainit na motor</small><b>${R.maxT.toFixed(0)}<i>°C</i></b></div><div class="tile ${R.cost ? 'bad' : ''}"><small>Gastos sa sira</small><b>₱${R.cost}</b></div></div>${R.farmer.length ? `<p class="small">Mga tawag kay Mang Ambo: ${R.farmer.map(v => hm(v.tod) + ' (' + (v.did.join(', ') || 'pinindot lang ang button') + ')').join('; ')}</p>` : ''}` : '';
    const nx = app.nextOf(M.id);
    const sh = sheet(`
      <div class="res-h ${passed ? 'pass' : 'fail'}"><h2>${passed ? (M.dojo ? 'Naayos mo!' : 'PASADO!') : 'Hindi pa pasado'}</h2><div class="bigstars">${[0, 1, 2].map(k => (k < s ? ICON.star : ICON.starO)).join('')}</div>${passed && first ? `<p>+${M.xp || 100} XP</p>` : ''}</div>
      <ul class="goals">${goals}</ul>
      ${rep}
      ${M.dojo && passed ? `<div class="box take"><h3>Ang dahilan</h3><p>${esc(M.cause)}</p></div><div class="box safe"><h3>Aral</h3><p>${esc(M.aral)}</p></div>` : ''}
      ${evs.length ? `<h3>Ano ang nangyari</h3><ul class="log">${evs.map(e => `<li class="${e.lvl}"><time>${R && R.fed ? hm(e.tod ?? (ctx.w.clock0 + e.t) % 86400) : 't=' + e.t.toFixed(1) + 's'}</time>${esc(e.msg)}</li>`).join('')}</ul>` : ''}
      ${!passed && diag.length ? `<h3>Inspektor ng wiring</h3><ul class="log">${diag.map(d => `<li class="${d.lvl}">${esc(d.msg)}</li>`).join('')}</ul>` : ''}
      ${chart ? `<h3>Graph ng pagsusuri</h3>${chart}` : ''}
      <div class="row end">
        <button class="btn" data-close>Isara</button>
        ${passed && nx ? `<button class="btn pri" data-next>Susunod →</button>` : ''}
      </div>`, { modal: true, cls: 'wide' });
    sh.querySelector('[data-close]').onclick = () => sh.close();
    const nb = sh.querySelector('[data-next]'); if (nb) nb.onclick = () => { sh.close(); app.go(nx); };
    renderStars();
  }

  /* ================= SIMULA ================= */
  newWorld();
  if (bench) { rebuildBench(); $('#loading', root).remove(); }
  renderCtl(); renderAct(); renderStars(); showPend();
  setTab(st.tab === 'code' && !hasCode ? 'gawain' : st.tab);
  let narrowNow = matchMedia('(max-width: 479px)').matches;
  const onResize = () => { if (bench) bench.resize(); const n = matchMedia('(max-width: 479px)').matches; if (n !== narrowNow) { narrowNow = n; renderAct(); } };
  window.addEventListener('resize', onResize);
  const ro = new ResizeObserver(onResize); ro.observe(stage);
  $('#pBack', root).onclick = () => app.back(M);
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      st.alive = false; cancelAnimationFrame(raf); stopRun(true); sound.silence();
      window.removeEventListener('resize', onResize); ro.disconnect();
      if (st.unInst) st.unInst();
      if (bench) bench.dispose();
    },
    snapshot: () => ({ tab: st.tab }),
  };
}

import { solutionOf } from './content.js';
