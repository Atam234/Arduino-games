/* sim.js — Ang "mundo": motor, auger, pakain, init ng mga piyesa, pagkasira, orasan at manukan.
   Ginagamit nito ang PWL table mula sa elec.js para eksaktong ma-integrate ang kuryente ng motor
   (kasama ang bawat PWM pulse), tapos ina-update ang mekanikal, thermal at "damage" na mga estado. */
import { buildNetlist, buildTable, seg, PDEF, MODELS, pinKey, PWM_PINS, pwmFreq } from './elec.js';

export const MOTOR = { R: 4.0, L: 2.5e-3, Ke: 0.0345, Kt: 0.0345, J: 1.5e-5, b: 1.5e-6, tc: 0.004, ts: 0.02, N: 60, eta: 0.75, Rth: 9, tauTh: 150, burn: 130 };
export const WIRE = { thin: { r: 0.03, amp: 1.5, tau: 20, name: 'manipis na jumper wire' }, thick: { r: 0.004, amp: 8, tau: 40, name: 'makapal na wire (AWG 18)' } };
const TH = { // thermal: Rθ (°C/W), τ (s), max
  IRLZ44N: { rth: 62, tau: 25, tmax: 175 }, IRF540N: { rth: 62, tau: 25, tmax: 175 },
  TIP120: { rth: 62, tau: 25, tmax: 150 }, PN2222A: { rth: 200, tau: 6, tmax: 150 },
  diode: { rth: 80, tau: 10, tmax: 150 }, res: { rth: 250, tau: 5, tmax: 260 },
  l298n: { rth: 12, tau: 60, tmax: 150 }, reg: { rth: 60, tau: 30, tmax: 150 }, buzzer: { rth: 100, tau: 10, tmax: 999 }, acs712: { rth: 40, tau: 20, tmax: 999 },
};
const AVAL_LIMIT = { IRLZ44N: 2.5, IRF540N: 2.5, TIP120: 0.3, PN2222A: 0.05 };
export const AUGER = { gPerRev: 30, hopperCap: 12000, troughCap: 4000 };
export const FARM = { hens: 30, gPerHenDay: 115, dayStart: 6 * 3600, dayEnd: 18 * 3600 };
const TAU2 = Math.PI * 2;

let _seed = 12345;
function rnd() { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; }
export function seedRandom(s) { _seed = s >>> 0; }

export class World {
  constructor(opts = {}) {
    this.parts = []; this.wires = [];
    this.env = { usb: true, ambient: 30, load: 'none', brake: 0, ...opts.env };
    this.t = 0;                 // segundo mula simula
    this.clock0 = opts.clock0 ?? 5.5 * 3600; // oras ng araw sa simula (segundo mula hatinggabi)
    this.listeners = {};
    this.scope = { on: false, n: 0, cap: 6000, buf: new Float64Array(6000 * 6), head: 0, pin: 9 };
    this.reset();
  }
  on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
  emit(ev, a) { for (const f of this.listeners[ev] || []) f(a); }

  /* buong reset ng estado (hindi ang mga piyesa) */
  reset() {
    this.t = 0;
    this.m = { i: 0, w: 0, th: 0, stuck: true, T: this.env.ambient };
    this.pins = {}; for (let p = 2; p <= 19; p++) this.pins[p] = { mode: 0, lvl: 0, duty: -1 };
    this.dead = {}; this.deadPins = new Set(); this.unoDead = false; this.blown = new Set(); this.broken = new Set();
    this.usbHeat = 0; this.usbTrip = false; this.regOff = false; this.l298Off = {};
    this.temp = {}; this.wireT = []; this.stress = {}; this.aval = {}; this.fuseHeat = {}; this.pinStress = {};
    this.btn = {}; this.floatVg = {}; this.floatNext = 0;
    this.bat = {}; // id -> {soc}
    this.mcu = { state: 'off', boot: 0, gen: 0 }; // off | boot | on | dead
    this.log = []; this.once = new Set();
    this.lcd = { lines: ['', ''], on: false, bl: false };
    this.feed = { hopper: 8000, trough: 0, waste: 0, dispensed: 0, jam: null, rev: 0, revBack: 0, totalRev: 0 };
    this.farm = { deficit: 0, eaten: 0, needToday: FARM.hens * FARM.gPerHenDay, eatenToday: 0, eggs: 0, eggsTotal: 0, day: 1, wasteToday: 0, hist: [], fedPct: [] };
    this.meters = { i: 0, irms: 0, vm: 0, rpm: 0, v5: 0, vin: 0, ibat: 0, iusb: 0 };
    this.acc = null; this.peak = { i: 0, vds: 0 };
    this.stats = { maxI: 0, maxVspike: 0, energy: 0, cost: 0, resets: 0, spikes: 0, onTime: 0 };
    this.tables = new Map(); this.nlCache = new Map(); this._nl = null; this._kStatic = null; this.agg = null;
    this._lastKey = ''; this.T = null; this._steady = 0;
    this.buzz = 0; this.sonarTrig = -1; this.rtcAdj = 0; this.rtcLost = false;
    this.dirty = true;
  }

  /* -------- mga piyesa at wire -------- */
  setCircuit(parts, wires) {
    this.parts = parts.map(p => ({ ...p })); this.wires = wires.map(w => ({ gauge: 'thin', ...w }));
    for (const p of this.parts) {
      if (p.type === 'bat12' || p.type === 'bat9') this.bat[p.id] = this.bat[p.id] || { soc: p.soc ?? 1 };
      if (this.temp[p.id] === undefined) this.temp[p.id] = this.env.ambient;
    }
    this.wireT = this.wires.map((_, i) => this.wireT[i] ?? this.env.ambient);
    this.rewire();
  }
  rewire() { this.tables.clear(); this.nlCache.clear(); this._nl = null; this.dirty = true; this._lastKey = ''; }
  // kapag may nagbago (pin, power, sira...), kailangang buuin ulit ang "key" ng circuit
  get dirty() { return this._dirty; }
  set dirty(v) { this._dirty = v; if (v) this._kStatic = null; }
  part(id) { return this.parts.find(p => p.id === id); }
  partOfType(t) { return this.parts.find(p => p.type === t); }
  get uno() { if (this._unoP === undefined || this._unoParts !== this.parts) { this._unoParts = this.parts; this._unoP = this.parts.find(p => p.type === 'uno') || null; } return this._unoP; }

  netlist() {
    if (this._nl && this._nlB === this.broken.size) return this._nl;
    const k = [...this.broken].join(',');
    let nl = this.nlCache.get(k);
    if (!nl) { nl = buildNetlist(this.parts, this.wires, this.broken); this.nlCache.set(k, nl); }
    this._nl = nl; this._nlB = this.broken.size;
    return nl;
  }
  // mga pin ng Arduino na may nakakabit (naka-cache sa netlist)
  actPins() {
    const nl = this.netlist(), u = this.uno;
    if (nl._act && nl._actU === u) return nl._act;
    const r = [];
    if (u) for (let p = 2; p <= 19; p++) if (nl.wired.has(u.id + '.' + pinKey(p))) r.push(p);
    nl._act = r; nl._actU = u;
    return r;
  }
  sameNet(a, b) { const nl = this.netlist(); const x = nl.netOf(a), y = nl.netOf(b); return x >= 0 && x === y; }

  /* -------- Arduino pins (tinatawag ng mcu.js) -------- */
  pinMode(p, mode) { const c = this.pins[p]; if (!c) return; c.mode = mode; if (mode !== 1) { c.duty = -1; } this.dirty = true; }
  digitalWrite(p, v) {
    const c = this.pins[p]; if (!c) return; c.duty = -1;
    if (c.mode === 1) c.lvl = v ? 1 : 0; else c.mode = v ? 2 : 0; // sa INPUT, ang HIGH ay nag-o-on ng pull-up (totoong ugali ng AVR)
    this.dirty = true;
  }
  analogWrite(p, d) {
    const c = this.pins[p]; if (!c) return; d = Math.max(0, Math.min(255, Math.round(d)));
    c.mode = 1;
    if (!PWM_PINS.has(p)) { c.duty = -1; c.lvl = d >= 128 ? 1 : 0; }
    else if (d === 0) { c.duty = -1; c.lvl = 0; } else if (d === 255) { c.duty = -1; c.lvl = 1; } else c.duty = d;
    this.dirty = true;
  }
  pressButton(id, down) { this.btn[id] = !!down; this.dirty = true; }

  /* -------- PWM -------- */
  pwmPins() { const r = []; for (const p of this.actPins()) { const c = this.pins[p]; if (c.mode === 1 && c.duty > 0) r.push(p); } return r; }
  pinActive(p) { return this.actPins().includes(p); }
  pwmLevel(p, t) { const c = this.pins[p], T = 1 / pwmFreq(p); const ph = (t % T) / T; return ph < c.duty / 255 ? 1 : 0; }
  nextEdge(t, pw) {
    let best = Infinity;
    for (const p of pw) {
      const T = 1 / pwmFreq(p), k = Math.floor(t / T + 1e-9), base = k * T, hi = base + this.pins[p].duty / 255 * T;
      const e = t < hi - 1e-12 ? hi : base + T;
      if (e < best) best = e;
    }
    return best;
  }

  /* -------- state key at table -------- */
  mcuPinsActive() { return this.mcu.state === 'on'; }
  key(t, pw) {
    if (this._kStatic === null || this.t - this._kT > 0.5) { this._kStatic = this.staticKey(pw); this._kT = this.t; }
    let s = this._kStatic;
    for (const p of pw) s += '~' + p + '=' + this.pwmLevel(p, t);
    return s;
  }
  staticKey(pw) {
    let s = '';
    const on = this.mcuPinsActive();
    for (const p of this.actPins()) {
      const c = this.pins[p];
      const mode = on ? c.mode : 0;
      const lvl = mode === 1 ? (c.duty > 0 && pw.includes(p) ? 'P' : c.lvl) : 0;
      s += p + ':' + mode + lvl + ',';
    }
    s += '|u' + (this.env.usb && !this.usbTrip ? 1 : 0) + (this.regOff ? 'R' : '') + (this.unoDead ? 'X' : '') + (on ? '' : 'r');
    for (const id in this.dead) s += '|d' + id + this.dead[id];
    if (this.deadPins.size) s += '|p' + [...this.deadPins].join('.');
    if (this.blown.size) s += '|f' + [...this.blown].join('.');
    for (const id in this.btn) if (this.btn[id]) s += '|b' + id;
    for (const id in this.floatVg) s += '|g' + id + this.floatVg[id];
    for (const id in this.l298Off) if (this.l298Off[id]) s += '|h' + id;
    for (const id in this.bat) s += '|v' + id + this.batV(id).toFixed(2);
    for (const p of this.parts) if (p.type === 'psu') s += '|s' + p.id + (p.on === false ? 'off' : p.volts);
    return s;
  }
  batV(id) { const p = this.part(id), b = this.bat[id]; if (!p) return 12.7; const soc = b ? b.soc : 1; return p.type === 'bat9' ? 7.2 + 2.1 * Math.sqrt(soc) : 11.8 + 0.9 * soc; }
  table(key) {
    let T = this.tables.get(key);
    if (T) return T;
    const on = this.mcuPinsActive(), pins = {};
    const pw = this._pwNow || [];
    for (let p = 2; p <= 19; p++) {
      const c = this.pins[p], mode = on ? c.mode : 0;
      pins[p] = { mode, lvl: mode === 1 ? (c.duty > 0 && pw.includes(p) ? this.pwmLevel(p, this._tKey) : c.lvl) : 0 };
    }
    const batV = {}; for (const id in this.bat) batV[id] = this.batV(id);
    const cfg = { usb: this.env.usb && !this.usbTrip, pins, reset: !on, unoDead: this.unoDead, dead: this.dead, deadPins: this.deadPins, blown: this.blown,
      btn: this.btn, floatVg: this.floatVg, l298Off: this.l298Off, regOff: this.regOff, batV };
    T = buildTable(this.netlist(), cfg);
    prep(T);
    if (this.tables.size > 400) this.tables.clear();
    this.tables.set(key, T);
    return T;
  }
  curTable(t = this.t) {
    const pw = this.pwmPins(); this._pwNow = pw; this._tKey = t;
    const k = this.key(t, pw);
    return this.table(k);
  }

  /* -------- pagbasa ng pin (para sa digitalRead / analogRead) -------- */
  pinVoltage(p) {
    const T = this.curTable();
    if (T.info.floatPins[p]) return null; // lumulutang
    return val(T, 'pv' + p, this.m.i);
  }
  v5() { const T = this.curTable(); return val(T, 'v5', this.m.i); }
  vcc(id) { const T = this.curTable(); return val(T, 'vcc:' + id, this.m.i); }
  quantity(name) { const T = this.curTable(); return val(T, name, this.m.i); }
  // Multimeter: boltahe ng terminal a kaugnay ng terminal b (null kapag lumulutang o hindi nakakabit)
  probe(a, b) {
    const nl = this.netlist(), na = nl.netOf(a), nb = nl.netOf(b);
    if (na < 0 || nb < 0) return null;
    const T = this.curTable(), f = T.info.floatNets || [];
    if (f.includes(na) || f.includes(nb)) return null;
    return val(T, 'n' + na, this.m.i) - val(T, 'n' + nb, this.m.i);
  }

  /* ================= PANGUNAHING HAKBANG ================= */
  advance(dt) {
    let left = dt, guard = 0;
    while (left > 1e-9 && guard++ < 200000) {
      const h = this.step(left);
      left -= h;
    }
    if (left > 0 && left <= 1e-9) this.t += left; // napakaliit na natira (rounding): idagdag na lang
  }

  step(maxH) {
    this.powerCheck();
    if (this.dirty) { this.dirty = false; this._steady = 0; }
    const pw = this.pwmPins();
    const M = MOTOR;
    const moving = !this.m.stuck || Math.abs(this.m.i) > 2e-3;
    let h, Tp = 0;
    if (pw.length) {
      Tp = 1 / Math.min(...pw.map(pwmFreq));
      h = this._steady > 3 ? Math.min(maxH, Tp * 8) : Math.min(maxH, Tp);
    } else if (moving) h = Math.min(maxH, this._steady > 3 ? 0.01 : 0.002);
    else h = Math.min(maxH, this.idleStep());
    // SHORT CIRCUIT sa fuse? Maliliit na hakbang at agarang pagsusuri (sa totoo, pumuputok ang fuse sa loob ng ~1 ms)
    const Tc = this.curTable();
    for (const nm of Tc.fuseN) {
      const id = nm.slice(3), r = (this.part(id) || {}).amps || 3;
      if (!this.blown.has(id) && Math.abs(val(Tc, nm, this.m.i)) > 2 * r) { h = Math.min(h, 0.001); this._urgent = true; break; }
    }
    if (this.mcu.state === 'boot') { this.mcu.boot -= h; if (this.mcu.boot <= 1e-9) this.setMcu('on'); }
    if (this.dirty) { this.dirty = false; this._steady = 0; }
    // electrical (naiipon sa this.agg hanggang sa susunod na "mabagal" na update)
    const acc = this.agg || (this.agg = newAcc());
    const Q0 = acc.Q, I20 = acc.I2; acc.iStep = 0;
    const w0 = this.m.w, i0 = this.m.i;
    const E = M.Ke * this.m.w;
    const scope = this.scope.on ? this : null;
    let t = this.t, i = this.m.i;
    const tEnd = this.t + h;
    // steady na PWM: kalkulahin nang eksakto ang ISANG period; kung paulit-ulit na (periodic), ulitin na lang ang resulta
    if (pw.length === 1 && this._steady > 3 && !scope && h >= 2 * Tp - 1e-12) {
      const nper = Math.floor(h / Tp + 1e-9);
      const a1 = newAcc();
      const i1 = this.integSpan(t, t + Tp, i, E, pw, a1, null);
      const per = Math.abs(i1 - i) <= 0.003 + 0.01 * Math.abs(i);
      mergeAcc(acc, a1, per ? nper : 1);
      i = i1; t += (per ? nper : 1) * Tp;
    }
    if (t < tEnd - 1e-12) i = this.integSpan(t, tEnd, i, E, pw, acc, scope);
    this.m.i = i;
    // mekanikal
    const iAvg = (acc.Q - Q0) / h;
    this.mech(h, iAvg);
    this.t += h; acc.h += h;
    // thermal at damage
    this.afterStep(h, acc, iAvg, (acc.I2 - I20) / h);
    // steady?
    const dw = Math.abs(this.m.w - w0), di = Math.abs(i - i0);
    if (dw < 1e-3 * Math.max(1, Math.abs(this.m.w)) && (pw.length ? true : di < 1e-4)) this._steady++; else this._steady = 0;
    return h;
  }
  integSpan(t, tEnd, i, E, pw, acc, scope) {
    let guard = 0;
    while (t < tEnd - 1e-12 && guard++ < 5000) {
      const tn = pw.length ? Math.min(tEnd, this.nextEdge(t + 1e-10, pw)) : tEnd;
      const tm = (t + tn) / 2;
      this._pwNow = pw; this._tKey = tm;
      const T = this.table(this.key(tm, pw));
      i = integ(T, i, E, tn - t, acc, scope, t);
      t = tn;
    }
    return i;
  }

  idleStep() {
    // gaano kalaki ang ligtas na hakbang kapag walang gumagalaw
    let h = 0.25;
    if (this.mcu.state === 'boot') h = Math.min(h, Math.max(1e-4, this.mcu.boot));
    if (Object.keys(this.floatVg).length || this.floatAny) h = Math.min(h, 0.05);
    const hot = this.m.T > this.env.ambient + 1 || this.wireT.some(x => x > this.env.ambient + 1) || Object.values(this.temp).some(x => x > this.env.ambient + 1);
    if (!hot && this.mcu.state !== 'boot') h = 1;
    return h;
  }

  mech(h, iAvg) {
    const M = MOTOR, F = this.feed;
    const tauM = M.Kt * iAvg;
    // load sa output shaft
    let loadOut = 0, jamFwd = false;
    if (this.env.load === 'auger') {
        const fill = Math.max(0, Math.min(1, F.hopper / 600));
      loadOut = 0.35 + 0.55 * fill;
      if (F.jam) jamFwd = true;
    } else if (this.env.load === 'brake') loadOut = this.env.brake || 0;
    const motorDead = !!this.dead[this.partOfType('motor')?.id];
    const loadM = loadOut / (M.N * M.eta);
    const w = this.m.w;
    if (this.m.stuck) {
      // static friction: kailangan ng sapat na torque para magsimula
      const need = M.ts + loadM + (jamFwd && tauM > 0 ? 6 / (M.N * M.eta) : 0);
      if (!motorDead && Math.abs(tauM) > need) {
        this.m.stuck = false;
        const net = tauM - Math.sign(tauM) * (M.tc + loadM + (jamFwd && tauM > 0 ? 6 / (M.N * M.eta) : 0));
        this.m.w = net / M.J * h * 0.5;
      } else this.m.w = 0;
    } else {
      const dir = Math.sign(w) || Math.sign(tauM);
      const jam = jamFwd && dir > 0 ? 6 / (M.N * M.eta) : 0;
      const fr = M.tc + loadM + jam;
      let wn = w + h * (tauM - M.b * w - dir * fr) / M.J;
      if (Math.sign(wn) !== Math.sign(w) && w !== 0) { wn = 0; }
      if (Math.abs(wn) < 0.5 && Math.abs(tauM) < M.ts + loadM + jam) { wn = 0; this.m.stuck = true; }
      this.m.w = wn;
    }
    const dRev = (this.m.w + w) / 2 * h / (M.N * TAU2);
    this.m.th += dRev;
    // pakain (auger)
    if (this.env.load === 'auger' && dRev !== 0) {
      F.totalRev += Math.abs(dRev);
      if (dRev > 0) {
        const fill = Math.max(0, Math.min(1, F.hopper / 600));
        const g = Math.min(F.hopper, AUGER.gPerRev * fill * dRev);
        F.hopper -= g; F.trough += g; F.dispensed += g; F.rev += dRev;
        if (F.trough > AUGER.troughCap) { const o = F.trough - AUGER.troughCap; F.trough = AUGER.troughCap; F.waste += o; this.farm.wasteToday += o; this.note('overflow', 'warn', 'Umaapaw na ang labangan! Nasasayang ang pakain sa sahig.'); }
        if (F.hopper <= 1 && !this.once.has('empty')) { this.once.add('empty'); this.note('empty', 'warn', 'Ubos na ang laman ng hopper! Umiikot ang auger pero walang lumalabas na pakain.'); }
        if (F.jamChance && !F.jam && rnd() < F.jamChance * dRev) this.injectJam('clump');
      } else {
        const back = Math.min(F.trough, AUGER.gPerRev * 0.3 * -dRev);
        F.trough -= back; F.hopper += back;
        if (F.jam) { F.revBack += -dRev; if (F.jam.type === 'clump' && F.revBack >= 0.25) { F.jam = null; this.note('unjam', 'ok', 'Natanggal ang bara! Nadurog ang buo-buong pakain nang umatras ang auger.'); this.emit('unjam'); } }
      }
    }
  }

  injectJam(type) {
    this.feed.jam = { type, t: this.t }; this.feed.revBack = 0;
    this.note('jam-' + type + this.t.toFixed(0), 'bad', type === 'stone'
      ? 'May BATO na sumabit sa auger! Hindi na ito kayang ikutin ng motor (naka-stall).'
      : 'Nagbara ang auger dahil sa buo-buong pakain (basa). Naka-stall ang motor!');
    this.emit('jam', type);
  }
  removeStone() {
    if (!this.feed.jam) return 'walang bara';
    if (Math.abs(this.m.i) > 0.05 || this.motorPowered()) return 'delikado';
    this.feed.jam = null; this.note('stone-out', 'ok', 'Inalis mo ang bara habang patay ang power. Tama! Laging patayin muna ang power bago ipasok ang kamay.');
    return 'ok';
  }
  motorPowered() { const T = this.curTable(); return Math.abs(val(T, 'vm', 0)) > 1 && !T.info.motorOpen; }

  /* -------- power ng Arduino -------- */
  powerCheck() {
    const u = this.uno; if (!u) { this.mcu.state = 'off'; return; }
    if (this.unoDead) { this.setMcu('dead'); return; }
    // tantiyahin ang 5V gamit ang kasalukuyang table
    const T = this.curTable();
    const v5 = val(T, 'v5', this.m.i);
    this.meters.v5 = Math.max(0, v5);
    if (v5 < 3.8) {
      if (this.mcu.state === 'on' || this.mcu.state === 'boot') {
        if (v5 > 1.5) { this.stats.resets++; this.note('brownout' + Math.floor(this.t * 2), 'bad', 'Bumaba ang 5V sa ' + v5.toFixed(2) + 'V — nag-RESET ang Arduino (brownout)!'); }
      }
      this.setMcu(v5 > 1.5 ? 'brown' : 'off');
      return;
    }
    if (this.resetHeld) { if (this.mcu.state !== 'off') this.setMcu('off'); return; } // naka-hold ang RESET (hal. habang nag-a-upload)
    if (this.mcu.state === 'off' || this.mcu.state === 'brown') { this.mcu.boot = 0.6; this.setMcu('boot'); }
  }
  // "Palitan ang sira": ibalik sa ayos ang lahat ng nasira (ang gastos ay naitala na sa stats.cost)
  repair() {
    const amb = this.env.ambient;
    this.dead = {}; this.deadPins = new Set(); this.unoDead = false; this.blown = new Set(); this.broken = new Set();
    this.fuseHeat = {}; this.aval = {}; this.pinStress = {}; this.l298Off = {}; this.regOff = false; this.usbTrip = false; this.usbHeat = 0;
    for (const id in this.temp) this.temp[id] = amb;
    this.wireT = this.wireT.map(() => amb); this.m.T = amb;
    this.once = new Set(); this.mcu.state = 'off'; this.agg = null;
    this.rewire();
  }
  damageList() {
    const out = [];
    for (const id in this.dead) { const p = this.part(id); out.push({ what: 'part', id, name: p ? (p.model || PDEF[p.type].name) : id }); }
    for (const p of this.deadPins) out.push({ what: 'pin', id: p, name: 'pin ' + pinKey(p) + ' ng Arduino' });
    if (this.unoDead) out.push({ what: 'uno', name: 'Arduino Uno' });
    for (const id of this.blown) out.push({ what: 'fuse', id, name: 'fuse' });
    for (const k of this.broken) out.push({ what: 'wire', id: k, name: 'wire #' + (k + 1) });
    return out;
  }
  setMcu(s) {
    if (this.mcu.state === s) return;
    const prev = this.mcu.state; this.mcu.state = s; this.dirty = true;
    if (s !== 'on') { for (let p = 2; p <= 19; p++) this.pins[p] = { mode: 0, lvl: 0, duty: -1 }; }
    if (s === 'boot' || s === 'off' || s === 'brown' || s === 'dead') { this.lcd.on = false; }
    this.emit('mcu', { s, prev });
  }

  /* -------- thermal, damage at iba pa -------- */
  // mabilis na bahagi (bawat hakbang): mga metro ng kuryente ng motor
  afterStep(h, acc, iA, i2) {
    const M = MOTOR, mt = this.meters;
    this.iwin = (this.iwin || 0) + (iA - (this.iwin || 0)) * (1 - Math.exp(-h / 0.02));
    mt.i = iA; mt.irms = Math.sqrt(Math.max(0, i2)); mt.ipk = acc.iStep; mt.iavg = this.iwin; mt.rpm = this.m.w / (M.N * TAU2) * 60;
    mt.iavgPk = Math.max(mt.iavgPk || 0, Math.abs(this.iwin));
    mt.ipkMax = Math.max(mt.ipkMax || 0, acc.iStep);
    if (acc.iStep > this.stats.maxI) this.stats.maxI = acc.iStep;
    if (Math.abs(iA) > 0.05) this.stats.onTime += h;
    if (this.scope.on) this.scopePush(this.t, this.m.i, this.curTable());
    if (acc.h < 0.02 && !this._urgent) return; // ipunin muna ang maliliit na hakbang
    this._urgent = false; this.agg = null;
    finalize(acc);
    this.slowStep(acc.h, acc);
  }
  // mabagal na bahagi (bawat ~20 ms): init, pagkasira, baterya, manukan
  slowStep(h, acc) {
    const amb = this.env.ambient, M = MOTOR;
    const avg = n => (acc.S[n] || 0) / h, rms = n => Math.sqrt((acc.S2[n] || 0) / h), mx = n => acc.MX[n] ?? 0, mn = n => acc.MN[n] ?? 0;
    const T = this.T = this.curTable();
    this.meters.vm = avg('vm'); this.meters.vin = avg('vin'); this.meters.iusb = avg('iusb');
    for (const k in acc.MX) if (k.startsWith('vds:') || k.startsWith('vce:')) this.meters.vdsPk = Math.max(this.meters.vdsPk || 0, acc.MX[k]);
    for (const k in acc.S) if (k.startsWith('ib:')) { this.meters.ibat = avg(k); const id = k.slice(3), b = this.bat[id]; if (b && !this.env.charger) { const cap = this.part(id).type === 'bat9' ? 0.5 * 3600 : 7 * 3600; b.soc = Math.max(0, b.soc - avg(k) * h / cap); this.stats.energy += avg(k) * this.batV(id) * h; } }
    // motor thermal
    const mot = this.partOfType('motor');
    if (mot && !this.dead[mot.id]) {
      const P = acc.I2 / h * M.R;
      this.m.T = relax(this.m.T, amb + P * M.Rth, M.tauTh, h);
      if (this.m.T > 100) this.note('mhot', 'warn', 'Napakainit na ng motor (' + this.m.T.toFixed(0) + '°C)! Kapag tuloy-tuloy na naka-stall, masusunog ito.');
      if (this.m.T > M.burn) this.kill(mot.id, 'open', 'NASUNOG ANG MOTOR! Masyadong matagal na mataas ang kuryente (stall/bara). Amoy sunog na barnis ang windings.', 380);
    }
    // mga piyesa
    for (const p of this.parts) {
      if (this.dead[p.id]) continue;
      const th = p.type === 'mosfet' || p.type === 'npn' ? TH[p.model] : TH[p.type];
      const P = avg('P:' + p.id);
      if (th) {
        const tp = this.temp[p.id] = relax(this.temp[p.id] ?? amb, amb + P * th.rth, th.tau, h);
        if (p.type === 'mosfet' || p.type === 'npn') {
          if (tp > 100) this.note('hot' + p.id, 'warn', 'Umiinit ang ' + (p.model || p.type) + ' (' + tp.toFixed(0) + '°C). ' + (p.model === 'IRF540N' ? 'Hindi ito "logic-level": hindi ito lubos na bumubukas sa 5V na gate.' : 'Sobra ang nasasayang na power dito.'));
          if (tp > th.tmax) this.kill(p.id, 'short', 'NASIRA ANG ' + (p.model || p.type) + ' sa sobrang init (' + tp.toFixed(0) + '°C)! Kapag nasira ang transistor, kadalasan "short" ito — kaya tuloy-tuloy nang umaandar ang motor.', p.model === 'PN2222A' ? 5 : 45);
          const vbr = p.type === 'mosfet' ? MODELS[p.model].vbr : MODELS[p.model].vceo;
          const vpk = Math.max(mx('vds:' + p.id), mx('vce:' + p.id));
          const ea = vpk > 0.85 * vbr ? (acc.S['aval:' + p.id] || 0) : 0;
          if (ea > 1e-6) {
            this.aval[p.id] = (this.aval[p.id] || 0) + ea;
            this.stats.spikes++;
            this.note('spike' + p.id, 'bad', 'May ' + Math.round(vpk) + 'V na SPIKE sa ' + (p.model || p.type) + ' tuwing pinapatay ang motor! Walang flyback diode na sasalo sa kuryente ng coil.');
            if (this.aval[p.id] > (AVAL_LIMIT[p.model] || 1)) this.kill(p.id, 'short', 'NASIRA ANG ' + (p.model || p.type) + ' dahil sa paulit-ulit na voltage spike (avalanche). Kaya laging may flyback diode sa motor!', 45);
          }
        } else if (p.type === 'res') {
          if (tp > 150) this.note('rhot' + p.id, 'warn', 'Umiinit ang resistor na ' + p.ohms + 'Ω (' + avg('P:' + p.id).toFixed(2) + 'W). 0.25W lang ang kaya nito.');
          if (tp > th.tmax) this.kill(p.id, 'open', 'NASUNOG ANG RESISTOR (' + p.ohms + 'Ω)! Sobra ang kuryenteng dumaan.', 1);
        } else if (p.type === 'diode') {
          const ipk = Math.max(Math.abs(mx('id:' + p.id)), Math.abs(mn('id:' + p.id)));
          const m = MODELS[p.model || '1N5819'];
          if (ipk > m.isurge) this.kill(p.id, 'short', 'SUMABOG ANG DIODE (' + (p.model || '1N5819') + ')! ' + Math.round(ipk) + 'A ang dumaan — baliktad ba ang pagkakakabit? Ang may guhit (cathode) ay dapat nasa +12V na side ng motor.', 5);
          else if (tp > th.tmax) this.kill(p.id, 'short', 'Nasira ang diode sa sobrang init.', 5);
        } else if (p.type === 'l298n') {
          if (tp > th.tmax && !this.l298Off[p.id]) { this.l298Off[p.id] = true; this.dirty = true; this.note('l298off', 'bad', 'Nag-THERMAL SHUTDOWN ang L298N (' + tp.toFixed(0) + '°C)! Pinatay muna nito ang output para hindi masira.'); }
          if (this.l298Off[p.id] && tp < 120) { this.l298Off[p.id] = false; this.dirty = true; this.note('l298on' + Math.floor(this.t), 'info', 'Lumamig na ang L298N; gumagana na ulit.'); }
          const v5h = mx('v5:' + p.id);
        }
      }
      if (p.type === 'fuse') {
        const I = rms('if:' + p.id), r = p.amps || 3, pk = Math.max(Math.abs(mx('if:' + p.id)), Math.abs(mn('if:' + p.id)));
        let fh = this.fuseHeat[p.id] || 0;
        fh += Math.max(0, I * I - 1.21 * r * r) * h; fh = Math.max(0, fh - 0.3 * r * r * h);
        if (pk > 25 * r) fh += Math.min(pk * pk * 0.002, acc.S2['if:' + p.id] || 0);
        this.fuseHeat[p.id] = fh;
        if (fh > r * r && !this.blown.has(p.id)) { this.blown.add(p.id); this.dirty = true; this.note('fuse' + p.id, 'bad', 'PUMUTOK ANG FUSE (' + r + 'A)! Iyan ang trabaho nito: putulin ang kuryente bago masunog ang wire o ang baterya. Hanapin ang dahilan bago palitan.'); this.stats.cost += 10; this.emit('fuse', p.id); }
      }
      if (p.type === 'capE' || p.type === 'capC') {
        const vmin = mn('vc:' + p.id), vmax = mx('vc:' + p.id);
        if (p.type === 'capE' && vmin < -1.5) this.kill(p.id, 'open', 'PUMUTOK ANG ELECTROLYTIC CAPACITOR! Baliktad ang pagkakakabit: ang may guhit (−) ay dapat sa GND.', 8);
        if (Math.max(vmax, -vmin) > (p.vmax || 25)) this.kill(p.id, 'open', 'Pumutok ang capacitor: lampas sa ' + (p.vmax || 25) + 'V na kaya nito.', 8);
      }
      if (p.type === 'acs712') { const pk = Math.max(Math.abs(mx('ish:' + p.id)), Math.abs(mn('ish:' + p.id))); if (pk > 30) this.kill(p.id, 'open', 'Nasira ang ACS712: ' + Math.round(pk) + 'A ang dumaan (5A lang ito).', 120); }
      if (p.type === 'buzzer') this.buzz = Math.abs(avg('buz:' + p.id)) > 0.004 ? 1 : 0;
      if (['rtc', 'lcd', 'hx711', 'sonar'].includes(p.type)) { const v = mx('vcc:' + p.id); if (v > 6.2) this.kill(p.id, 'open', 'Nasira ang ' + PDEF[p.type].name + ': ' + v.toFixed(1) + 'V ang pumasok sa VCC (5V lang ito)!', 100); if (mn('vcc:' + p.id) < -0.7) this.kill(p.id, 'open', 'Nasira ang ' + PDEF[p.type].name + ': baliktad ang VCC at GND!', 100); }
    }
    // mga wire
    for (let k = 0; k < this.wires.length; k++) {
      if (this.broken.has(k)) continue;
      const w = this.wires[k], spec = WIRE[w.gauge] || WIRE.thin, I = rms('iw' + k);
      const target = amb + 35 * (I / spec.amp) ** 2;
      const pk = Math.max(Math.abs(mx('iw' + k)), Math.abs(mn('iw' + k)));
      let tw = this.wireT[k] = relax(this.wireT[k] ?? amb, target, spec.tau, h);
      if (pk > 40) tw = this.wireT[k] = Math.max(tw, amb + 35 / (spec.amp * spec.amp) * Math.min(pk * pk, (acc.S2['iw' + k] || 0) * 4 / spec.tau)); // biglang init mula sa ∫I²dt ng maikling short
      if (tw > 70) this.note('wwarm' + k, 'warn', 'Umiinit ang ' + spec.name + ' (' + tw.toFixed(0) + '°C) — ' + I.toFixed(1) + 'A ang dumadaan, ' + spec.amp + 'A lang ang kaya nito.');
      if (tw > 105) this.note('wsmoke' + k, 'bad', 'UMUUSOK ANG WIRE! (' + tw.toFixed(0) + '°C) Natutunaw na ang balot nito.');
      if (tw > 150) { this.broken.add(k); this.dirty = true; this.rewireSoft(); this.note('wmelt' + k, 'bad', 'NATUNAW AT NAPUTOL ANG WIRE! Masyadong manipis para sa ' + I.toFixed(1) + 'A. Gumamit ng mas makapal na wire para sa motor at baterya.'); this.stats.cost += 2; this.emit('melt', k); }
    }
    // Arduino
    const u = this.uno;
    if (u && !this.unoDead) {
      const v5mx = mx('v5');
      if (v5mx > 6.0 && this.mcu.state !== 'off') this.killUno('NASIRA ANG ARDUINO! ' + v5mx.toFixed(1) + 'V ang pumasok sa 5V pin (hanggang 5.5V lang ang kaya ng chip). Huwag ikabit ang 12V sa 5V pin — sa VIN o barrel jack lang.');
      if (rms('irev') > 0.5) this.killUno('NASIRA ANG ARDUINO! Baliktad ang polarity sa VIN — dumaloy ang malaking kuryente sa loob ng board.');
      for (let p = 2; p <= 19; p++) {
        const ip = mx('pi' + p), ic = mx('pc' + p);
        if (ip > 0.04 || ic > 0.01) {
          const s = (this.pinStress[p] || 0) + (Math.max(0, ip / 0.04 - 1) + Math.max(0, ic / 0.01 - 1) * 0.5) * h;
          this.pinStress[p] = s;
          this.note('pin' + p, 'bad', 'SOBRANG KURYENTE sa pin ' + pinKey(p) + ': ' + (Math.max(ip, ic) * 1000).toFixed(0) + 'mA! 20mA ang ligtas at 40mA ang pinakamataas na kaya ng isang Arduino pin.');
          if (s > 0.5 && !this.deadPins.has(p)) { this.deadPins.add(p); this.dirty = true; this.stats.cost += 150; this.note('pindead' + p, 'bad', 'NASIRA ANG PIN ' + pinKey(p) + ' ng Arduino! Hindi na ito gagana nang tama. (Sa totoong buhay, papalitan ang ATmega328 chip o ang buong board.)'); this.emit('pindead', p); }
        }
      }
      // USB polyfuse
      const iu = rms('iusb');
      if (this.env.usb && !this.usbTrip) {
        this.usbHeat = Math.max(0, this.usbHeat + (iu * iu - 0.25) * h);
        if (iu > 0.55) this.note('usbhot', 'warn', 'Humihigop ng ' + (iu * 1000).toFixed(0) + 'mA sa USB! Ang USB ng computer ay hanggang 500mA lang.');
        if (this.usbHeat > 1.0) { this.usbTrip = true; this.dirty = true; this.note('usbtrip' + Math.floor(this.t), 'bad', 'Nag-TRIP ang USB polyfuse ng Arduino! Pinutol nito ang kuryente mula sa USB para maprotektahan ang computer mo. Kusang babalik pagkalamig.'); }
      } else if (this.usbTrip) { this.usbHeat = Math.max(0, this.usbHeat - 0.08 * h); if (this.usbHeat <= 0) { this.usbTrip = false; this.dirty = true; } }
      // regulator
      const pr = avg('preg');
      this.temp.reg = relax(this.temp.reg ?? amb, amb + pr * TH.reg.rth, TH.reg.tau, h);
      if (this.temp.reg > TH.reg.tmax && !this.regOff) { this.regOff = true; this.dirty = true; this.note('regoff', 'bad', 'Nag-thermal shutdown ang 5V regulator ng Arduino (' + this.temp.reg.toFixed(0) + '°C)! Sobrang dami ng kinukuha sa 5V pin habang 12V ang VIN.'); }
      if (this.regOff && this.temp.reg < 120) { this.regOff = false; this.dirty = true; }
    }
    // lumulutang na gate (ingay)
    const fg = T.info.floatGates;
    this.floatAny = fg.length > 0;
    if (fg.length && this.t >= this.floatNext) {
      this.floatNext = this.t + 0.12 + rnd() * 0.35;
      for (const id of fg) { const r = rnd(); this.floatVg[id] = r < 0.55 ? 0 : r < 0.8 ? 1 : r < 0.92 ? 2.2 : 3.4; }
      this.dirty = true;
      this.note('float', 'warn', 'Lumulutang (floating) ang gate ng MOSFET — walang humihila dito pababa. Kaya kusang kumikislot ang motor! Lagyan ng 10kΩ pulldown resistor mula Gate papuntang GND.');
    }
    if (!fg.length && Object.keys(this.floatVg).length) { this.floatVg = {}; this.dirty = true; }
    // feed at manukan
    this.farmStep(h);
  }
  rewireSoft() { this.tables.clear(); }
  kill(id, mode, msg, cost) {
    if (this.dead[id]) return;
    this.dead[id] = mode; this.dirty = true; this.stats.cost += cost || 0;
    this.note('dead' + id, 'bad', msg);
    this.emit('dead', id);
  }
  killUno(msg) { if (this.unoDead) return; this.unoDead = true; this.dirty = true; this.stats.cost += 450; this.note('unodead', 'bad', msg); this.setMcu('dead'); this.emit('dead', this.uno.id); }
  note(code, lvl, msg) {
    if (this.once.has(code)) return;
    this.once.add(code);
    const e = { t: this.t, tod: this.timeOfDay(), lvl, code, msg };
    this.log.push(e); if (this.log.length > 300) this.log.shift();
    this.emit('log', e);
  }

  /* -------- orasan at manukan -------- */
  clock() { return this.clock0 + this.t; }
  timeOfDay() { return this.clock() % 86400; }
  farmStep(h) {
    const F = this.feed, R = this.farm;
    const tod0 = (this.clock() - h) % 86400, tod = this.clock() % 86400, tm = (this.clock() - h / 2) % 86400;
    const day = Math.floor(this.clock() / 86400) + 1;
    const daylight = tm >= FARM.dayStart && tm < FARM.dayEnd;
    const needRate = FARM.hens * FARM.gPerHenDay / (FARM.dayEnd - FARM.dayStart);
    if (daylight) R.deficit += needRate * h;
    if (R.deficit > 0 && F.trough > 0) {
      const maxRate = FARM.hens * 8 / 60; // g/s kapag gutom
      const eat = Math.min(F.trough, R.deficit, maxRate * h);
      F.trough -= eat; R.deficit -= eat; R.eaten += eat; R.eatenToday += eat;
    }
    if (day !== R.day) {
      // bagong araw (hatinggabi)
      const fed = Math.min(1, R.eatenToday / R.needToday);
      R.fedPct.push(fed);
      const spoil = F.trough * 0.2; F.trough -= spoil; F.waste += spoil; R.wasteToday += spoil;
      R.hist.push({ day: R.day, eaten: R.eatenToday, need: R.needToday, waste: R.wasteToday, fed });
      R.eggsPending = Math.round(FARM.hens * 0.85 * fed * fed);
      R.day = day; R.eatenToday = 0; R.wasteToday = 0; R.deficit = Math.min(R.deficit, 400);
      this.emit('day', day);
    }
    if (R.eggsPending && tod >= FARM.dayStart && tod0 < FARM.dayStart) { R.eggs = R.eggsPending; R.eggsTotal += R.eggsPending; R.eggsPending = 0; this.emit('eggs', R.eggs); }
  }
  hunger() { return Math.min(1, this.farm.deficit / 600); }
  /* Lumaktaw ng d segundo sa orasan (fast-forward) habang walang nangyayari: kumakain pa rin ang mga manok
     at lumalamig ang mga piyesa, pero hindi tumatakbo ang code (parang pinabilis na video). */
  skip(d) {
    if (!(d > 0)) return;
    const amb = this.env.ambient;
    let left = d;
    while (left > 1e-6) {
      const tod = this.timeOfDay();
      let h = left;
      for (const b of [FARM.dayStart, FARM.dayEnd, 86400]) { let x = b - tod; if (x <= 1e-6) x += 86400; if (x < h) h = x; }
      this.clock0 += h; this.farmStep(h); left -= h;
    }
    this.m.T = relax(this.m.T, amb, MOTOR.tauTh, d);
    for (const id in this.temp) this.temp[id] = relax(this.temp[id], amb, 30, d);
    this.wireT = this.wireT.map(x => relax(x, amb, 40, d));
    for (const id in this.fuseHeat) this.fuseHeat[id] = 0;
    this.usbHeat = 0;
    this.stats.skipped = (this.stats.skipped || 0) + d;
    this.emit('skip', d);
  }

  /* -------- scope -------- */
  scopePush(t, i, T) {
    const S = this.scope, k = S.head * 6;
    S.buf[k] = t; S.buf[k + 1] = i;
    const vm = val(T, 'vm', i), steep = isOpen(T, i);
    const E = MOTOR.Ke * this.m.w;
    const vmR = steep ? E + MOTOR.R * i : vm;
    S.buf[k + 2] = vmR;
    S.buf[k + 3] = steep ? val(T, 'vp', i) - vmR : val(T, 'vn', i);
    S.buf[k + 4] = T.q['pv' + S.pin] ? val(T, 'pv' + S.pin, i) : 0;
    S.buf[k + 5] = T.q.v5 ? val(T, 'v5', i) : 0;
    S.head = (S.head + 1) % S.cap; S.n = Math.min(S.cap, S.n + 1);
  }
  scopeRead(span) {
    const S = this.scope, out = [];
    const tEnd = this.t, t0 = tEnd - span;
    for (let n = 0; n < S.n; n++) {
      const k = ((S.head - 1 - n + S.cap) % S.cap) * 6;
      if (S.buf[k] < t0) break;
      out.push([S.buf[k], S.buf[k + 1], S.buf[k + 2], S.buf[k + 3], S.buf[k + 4], S.buf[k + 5]]);
    }
    return out.reverse();
  }

  snapshot() {
    return { t: this.t, m: { ...this.m }, meters: { ...this.meters }, feed: { ...this.feed }, farm: { ...this.farm }, dead: { ...this.dead }, mcu: this.mcu.state };
  }
}

/* ================= integration ng kuryente ================= */
const NEEDED = /^(vm|vin|iusb|v5|irev|preg)$|^(vds|vce|ib|P|aval|id|if|vc|ish|buz|vcc):|^(iw|pi|pc)\d+$/;
function newAcc() { return { h: 0, Q: 0, I2: 0, iMax: 0, iStep: 0, tabs: new Map(), S: {}, S2: {}, MX: {}, MN: {} }; }
function relax(x, target, tau, h) { return target + (x - target) * Math.exp(-h / tau); }

// ihanda ang table: slopes, at hatiin ang mga dami: CONST (hindi nagbabago sa kuryente ng motor),
// LINEAR (a + b·i, hal. kuryente ng wire na daanan ng motor) at PWL (iba pa) — para mabilis ang integration
function prep(T) {
  const n = T.n, xs = T.xs;
  T.names = Object.keys(T.q).filter(k => NEEDED.test(k)); // ang mga dami lang na ginagamit ng slowStep
  T.vm = T.q.vm || new Float64Array(n);
  T.open = new Uint8Array(Math.max(1, n - 1));
  for (let k = 0; k + 1 < n; k++) { const s = (T.vm[k + 1] - T.vm[k]) / (xs[k + 1] - xs[k]); if (s < -500) T.open[k] = 1; }
  T.cN = []; T.cV = []; T.lN = []; T.lA = []; T.lB = []; T.pN = [];
  T.fuseN = T.names.filter(k => k.startsWith('if:'));
  const xmax = n ? Math.max(Math.abs(xs[0]), Math.abs(xs[n - 1])) : 0;
  for (const name of T.names) {
    const y = T.q[name];
    if (n < 2) { T.cN.push(name); T.cV.push(y[0]); continue; }
    const b = (y[n - 1] - y[0]) / (xs[n - 1] - xs[0]), a = y[0] - b * xs[0];
    let ymax = 0; for (let k = 0; k < n; k++) { const v = Math.abs(y[k]); if (v > ymax) ymax = v; }
    const tol = 1e-6 * (ymax + Math.abs(b) * xmax) + 1e-7; // 0.0001% o 0.1 µ(A/V): walang epekto sa init at pagkasira
    let lin = true;
    for (let k = 1; k < n - 1; k++) if (Math.abs(a + b * xs[k] - y[k]) > tol) { lin = false; break; }
    if (!lin) T.pN.push(name);
    else if (Math.abs(b) * xmax <= tol) { T.cN.push(name); T.cV.push(y[0]); }
    else { T.lN.push(name); T.lA.push(a); T.lB.push(b); }
  }
}
// ipunin ang resulta ng isang acc (na inulit nang n beses) sa isa pa
function mergeAcc(acc, a, n) {
  acc.Q += a.Q * n; acc.I2 += a.I2 * n;
  if (a.iMax > acc.iMax) acc.iMax = a.iMax;
  if (a.iStep > acc.iStep) acc.iStep = a.iStep;
  for (const [T, s] of a.tabs) {
    let ts = acc.tabs.get(T);
    if (!ts) { ts = { dt: 0, Q: 0, I2: 0, hi: -Infinity, lo: Infinity }; acc.tabs.set(T, ts); }
    ts.dt += s.dt * n; ts.Q += s.Q * n; ts.I2 += s.I2 * n;
    if (s.hi > ts.hi) ts.hi = s.hi; if (s.lo < ts.lo) ts.lo = s.lo;
  }
  for (const nm in a.S) {
    acc.S[nm] = (acc.S[nm] || 0) + a.S[nm] * n; acc.S2[nm] = (acc.S2[nm] || 0) + a.S2[nm] * n;
    if (acc.MX[nm] === undefined || a.MX[nm] > acc.MX[nm]) acc.MX[nm] = a.MX[nm];
    if (acc.MN[nm] === undefined || a.MN[nm] < acc.MN[nm]) acc.MN[nm] = a.MN[nm];
  }
}
// kumpletuhin ang S, S2, MX, MN ng mga CONST at LINEAR na dami mula sa naipong ∫dt, ∫i, ∫i², min/max ng bawat table
function finalize(acc) {
  const S = acc.S, S2 = acc.S2, MX = acc.MX, MN = acc.MN;
  for (const [T, ts] of acc.tabs) {
    const dt = ts.dt; if (!(dt > 0)) continue;
    for (let j = 0; j < T.cN.length; j++) {
      const nm = T.cN[j], c = T.cV[j];
      S[nm] = (S[nm] || 0) + c * dt; S2[nm] = (S2[nm] || 0) + c * c * dt;
      if (MX[nm] === undefined || c > MX[nm]) MX[nm] = c;
      if (MN[nm] === undefined || c < MN[nm]) MN[nm] = c;
    }
    for (let j = 0; j < T.lN.length; j++) {
      const nm = T.lN[j], a = T.lA[j], b = T.lB[j];
      S[nm] = (S[nm] || 0) + a * dt + b * ts.Q;
      S2[nm] = (S2[nm] || 0) + a * a * dt + 2 * a * b * ts.Q + b * b * ts.I2;
      const v1 = a + b * ts.hi, v2 = a + b * ts.lo, hi = v1 > v2 ? v1 : v2, lo = v1 < v2 ? v1 : v2;
      if (MX[nm] === undefined || hi > MX[nm]) MX[nm] = hi;
      if (MN[nm] === undefined || lo < MN[nm]) MN[nm] = lo;
    }
  }
}
export function val(T, name, i) {
  const y = T.q[name]; if (!y) return 0; if (T.n < 2) return y[0];
  const k = seg(T.xs, i), x0 = T.xs[k], x1 = T.xs[k + 1];
  return y[k] + (y[k + 1] - y[k]) * (i - x0) / (x1 - x0);
}
function isOpen(T, i) { if (T.n < 2) return true; const k = seg(T.xs, i); return T.open[k] === 1 && Math.abs(i) < 0.05; }

// I-integrate ang L di/dt = Vm(i) − R i − E nang eksakto sa bawat PWL na piraso
function integ(T, i, E, h, acc, scope, t0) {
  const M = MOTOR, xs = T.xs, n = T.n, vm = T.vm;
  if (n < 2) { // walang daan ang motor: zero na kuryente
    accum(T, acc, 0, 0, 0, 0, h, 1);
    if (scope) scope.scopePush(t0 + h, 0, T);
    return 0;
  }
  let k = seg(xs, i), left = h, guard = 0, t = t0;
  while (left > 1e-12 && guard++ < 60) {
    const x0 = xs[k], x1 = xs[k + 1];
    const s = (vm[k + 1] - vm[k]) / (x1 - x0), a = vm[k] - s * x0;
    const Rp = M.R - s, tau = M.L / Rp, iInf = (a - E) / Rp;
    let dt = left, iEnd, nk = k;
    if (iInf > x1 && k < n - 2) { // aakyat lampas sa x1
      const r = (i - iInf) / (x1 - iInf);
      const tb = r > 1 ? tau * Math.log(r) : 0;
      if (tb < left) { dt = tb; iEnd = x1; nk = k + 1; }
    } else if (iInf < x0 && k > 0) {
      const r = (i - iInf) / (x0 - iInf);
      const tb = r > 1 ? tau * Math.log(r) : 0;
      if (tb < left) { dt = tb; iEnd = x0; nk = k - 1; }
    }
    const e1 = Math.exp(-dt / tau);
    if (iEnd === undefined) iEnd = iInf + (i - iInf) * e1;
    accum(T, acc, k, iInf, i - iInf, tau, dt, e1);
    if (scope && dt > 0) {
      if (dt > tau * 0.3) { const tm = dt * 0.35; scope.scopePush(t + tm, iInf + (i - iInf) * Math.exp(-tm / tau), T); }
      scope.scopePush(t + dt, iEnd, T);
    }
    t += dt; left -= dt; i = iEnd; k = nk;
  }
  return i;
}

// idagdag sa accumulators ang ∫q, ∫q², min at max para sa piraso: i(t) = iInf + B e^{-t/τ}
function accum(T, acc, k, iInf, B, tau, dt, e1) {
  if (dt <= 0) return;
  const one = tau > 0 ? tau * (1 - e1) : 0, two = tau > 0 ? tau / 2 * (1 - e1 * e1) : 0;
  // kuryente ng motor
  const q = iInf * dt + B * one, q2 = iInf * iInf * dt + 2 * iInf * B * one + B * B * two;
  acc.Q += q; acc.I2 += q2;
  const va = iInf + B, vb = iInf + B * e1, ia = Math.abs(va), ib = Math.abs(vb);
  if (ia > acc.iMax) acc.iMax = ia; if (ib > acc.iMax) acc.iMax = ib;
  if (ia > acc.iStep) acc.iStep = ia; if (ib > acc.iStep) acc.iStep = ib;
  // bawat table: ∫dt, ∫i, ∫i², min/max ng i (para sa CONST at LINEAR na dami)
  let ts = acc.tabs.get(T);
  if (!ts) { ts = { dt: 0, Q: 0, I2: 0, hi: -Infinity, lo: Infinity }; acc.tabs.set(T, ts); }
  ts.dt += dt; ts.Q += q; ts.I2 += q2;
  if (va > ts.hi) ts.hi = va; if (vb > ts.hi) ts.hi = vb; if (va < ts.lo) ts.lo = va; if (vb < ts.lo) ts.lo = vb;
  // PWL na dami: eksakto bawat piraso
  const pN = T.pN; if (!pN.length) return;
  const xs = T.xs, S = acc.S, S2 = acc.S2, MX = acc.MX, MN = acc.MN;
  for (let j = 0; j < pN.length; j++) {
    const name = pN[j], y = T.q[name];
    const s = (y[k + 1] - y[k]) / (xs[k + 1] - xs[k]), qa = y[k] + s * (iInf - xs[k]), qb = s * B;
    S[name] = (S[name] || 0) + qa * dt + qb * one;
    S2[name] = (S2[name] || 0) + qa * qa * dt + 2 * qa * qb * one + qb * qb * two;
    const v0 = qa + qb, v1 = qa + qb * e1;
    const hi = v0 > v1 ? v0 : v1, lo = v0 < v1 ? v0 : v1;
    if (MX[name] === undefined || hi > MX[name]) MX[name] = hi;
    if (MN[name] === undefined || lo < MN[name]) MN[name] = lo;
  }
}
