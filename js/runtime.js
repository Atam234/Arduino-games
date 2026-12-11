/* runtime.js — Ang "virtual Arduino": pinapatakbo ang code, may orasan (millis), at kinakausap ang circuit solver. */
(function (G) {
  'use strict';
  const C = (typeof module !== 'undefined' && module.exports) ? require('./circuit.js') : G.Circuit;
  const STOP = { stop: true };
  const HIGH = 1, LOW = 0, INPUT = 0, OUTPUT = 1, INPUT_PULLUP = 2;
  const MODE = ['INPUT', 'OUTPUT', 'INPUT_PULLUP'];
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function rng(seed) { let s = seed % 2147483647 || 7; return () => (s = s * 16807 % 2147483647) / 2147483647; }

  class Sim {
    constructor(circ, opts = {}) {
      this.circ = circ; this.o = opts; this.nets = C.buildNets(circ);
      this.pins = Array.from({ length: 20 }, () => ({ mode: 'INPUT', duty: 0, pull: false }));
      this.btns = {}; this.pots = {}; this.light = opts.light ?? 0.6; this.temp = opts.temp ?? 22;
      for (const c of circ.comps) { if (c.type === 'button') this.btns[c.id] = { pressed: false, t0: -1e9 }; if (c.type === 'pot') this.pots[c.id] = c.value ?? 0.5; }
      this.burnt = new Set(); this.flags = new Set();
      this.t = 0; this.rand = rng(opts.seed || 12345); this.noise = rng(99);
      this.serial = ''; this.serialOn = false; this.serialNoBegin = false; this.txT = -1e9;
      this.readPins = new Set(); this.writePins = new Set(); this.anaWritePins = new Set();
      this.writes = []; this.events = (opts.events || []).slice().sort((a, b) => a.t - b.t); this.probes = (opts.probes || []).slice().sort((a, b) => a - b);
      this.snaps = []; this.line = 0; this.running = false; this.cache = null; this.halted = null;
      this.robot = opts.robot ? Object.assign({ path: [] }, JSON.parse(JSON.stringify(opts.robot))) : null; this.robotT = 0;
      this.ops = 0; this.loops = 0;
    }
    pinNum(p) { p = Math.trunc(Number(p)); if (!(p >= 0 && p < 20)) throw this.err('Mali ang pin number: ' + p, 'Ang Arduino Uno ay may pin 0–13 at A0–A5 lang.'); return p; }
    err(msg, tl) { const e = new Error(msg); e.tl = tl; e.line = this.line; return e; }
    contact(id) { // may "bounce" ang totoong button sa unang ~1.6ms
      const b = this.btns[id]; if (!b) return false; if (!b.pressed) return false;
      const dt = this.t - b.t0; if (dt < 0.8) return true; if (dt < 1.6) return false; return true;
    }
    key() {
      let k = this.light.toFixed(3) + '|' + this.temp + '|' + this.burnt.size + '|';
      for (const p of this.pins) k += p.mode[5] + (p.pull ? 'u' : '') + p.duty.toFixed(4) + ',';
      for (const id in this.btns) k += this.contact(id) ? 1 : 0; for (const id in this.pots) k += this.pots[id].toFixed(3);
      return k;
    }
    state() {
      const k = this.key(); if (this.cache && this.cache.k === k) return this.cache.an;
      const env = {
        pin: i => { const p = this.pins[i]; return { mode: p.mode === 'INPUT' && p.pull ? 'INPUT_PULLUP' : p.mode, duty: p.duty }; },
        btn: id => this.contact(id), pot: id => this.pots[id], light: this.light, temp: this.temp, burnt: this.burnt
      };
      let res = C.solve(this.circ, this.nets, env); let an = C.analyze(this.circ, this.nets, res);
      // pinsala (damage)
      let again = false;
      for (const id in an.leds) { const L = an.leds[id]; if (!this.burnt.has(id) && (L.pk > 0.06 || L.b * 0.0125 > 0.032)) { this.burnt.add(id); again = true; this.flags.add('burn'); } }
      for (const c of this.circ.comps) if (c.type === 'diode' && !this.burnt.has(c.id) && Math.abs(res.Ipk[c.id] || 0) > 2) { this.burnt.add(c.id); again = true; }
      if (again) { res = C.solve(this.circ, this.nets, env); an = C.analyze(this.circ, this.nets, res); }
      if (an.short && !this.halted) this.halted = 'short';
      this.cache = { k: this.key(), an }; return an;
    }
    diag() {
      return C.diagnose(this.circ, this.nets, this.state(), { burnt: this.burnt, readPins: [...this.readPins], writePins: [...this.writePins], anaWritePins: [...this.anaWritePins], mode: i => this.pins[i].mode });
    }
    // ---- oras at mga event ----
    sync() {
      while (this.events.length && this.events[0].t <= this.t) this.apply(this.events.shift());
      while (this.probes.length && this.probes[0] <= this.t) this.snap(this.probes.shift());
      if (this.robot) this.stepRobot();
      if (this.o.duration && this.t >= this.o.duration) throw STOP;
      if (this.halted) throw STOP;
      if (!this.running) throw STOP;
    }
    apply(e) {
      if (e.act === 'press') { this.btns[e.id].pressed = true; this.btns[e.id].t0 = e.t; }
      if (e.act === 'release') this.btns[e.id].pressed = false;
      if (e.act === 'pot') this.pots[e.id] = e.v;
      if (e.act === 'light') this.light = e.v;
      if (e.act === 'temp') this.temp = e.v;
      if (e.act === 'lightpos' && this.robot) this.robot.light = { x: e.x, y: e.y };
    }
    snap(t) {
      const an = this.state();
      this.snaps.push({ t, an, leds: an.leds, motors: an.motors, pins: this.pins.map(p => ({ ...p })), serial: this.serial.length, robot: this.robot ? { ...this.robot, path: undefined } : null });
    }
    nextTime() { return Math.min(this.events.length ? this.events[0].t : Infinity, this.probes.length ? this.probes[0] : Infinity); }
    async tick() {
      this.sync();
      const n = now();
      if (this.o.realtime) {
        const ahead = this.t / (this.o.speed || 1) - (n - this.t0r);
        if (ahead > 3) await sleep(Math.min(ahead, 50)); else if (n - this.lastY > 30) { this.lastY = n; await sleep(0); }
        this.sync();
      } else if (n - this.lastY > 40) {
        if (n - this.t0r > (this.o.maxWall || 6000)) throw this.err('timeout', 'Masyadong matagal tumakbo ang code — baka may infinite loop na walang delay.');
        this.lastY = n; await sleep(0); this.sync();
      }
    }
    async delay(ms) {
      ms = Number(ms); if (!(ms >= 0)) ms = 0;
      const target = this.t + ms;
      if (this.o.realtime) {
        while (this.t < target) {
          this.t = Math.min(target, this.t + 20); this.sync();
          const ahead = this.t / (this.o.speed || 1) - (now() - this.t0r);
          if (ahead > 1) await sleep(ahead); else if (now() - this.lastY > 30) { this.lastY = now(); await sleep(0); }
          this.sync();
        }
      } else {
        let nt; while ((nt = this.nextTime()) <= target) { this.t = Math.max(this.t, nt); this.sync(); }
        if (this.robot) { while (this.t < target) { this.t = Math.min(target, this.t + 20); this.sync(); } }
        this.t = target; await this.tick();
      }
    }
    vnow() { return this.o.realtime ? (now() - this.t0r) * (this.o.speed || 1) : this.t; }
    // ---- input mula sa UI (realtime) ----
    press(id, on) { const b = this.btns[id]; if (!b) return; if (on && !b.pressed) { b.pressed = true; b.t0 = Math.max(this.t, this.vnow()); } if (!on) b.pressed = false; this.cache = null; }
    // ---- robot (huling hamon) ----
    motorDrive(en, a, b) {
      const E = this.pins[en].mode === 'OUTPUT' ? this.pins[en].duty : 0, A = this.pins[a].duty > 0.5, B = this.pins[b].duty > 0.5;
      return A && !B ? E : B && !A ? -E : 0;
    }
    stepRobot() {
      const R = this.robot;
      while (this.robotT + 10 <= this.t) {
        this.robotT += 10; const dt = 0.01;
        const vr = this.motorDrive(9, 2, 3), vl = this.motorDrive(10, 4, 5);
        const v = (vl + vr) / 2 * 110, w = (vr - vl) / 46 * 110;
        R.h -= w * dt; R.x += Math.cos(R.h) * v * dt; R.y += Math.sin(R.h) * v * dt;
        R.x = Math.max(16, Math.min(R.w - 16, R.x)); R.y = Math.max(16, Math.min(R.hgt - 16, R.y));
        if (this.robotT % 100 === 0) { R.path.push([+R.x.toFixed(1), +R.y.toFixed(1)]); if (R.path.length > 400) R.path.shift(); }
        const d = Math.hypot(R.light.x - R.x, R.light.y - R.y); if (d < 28) R.reached = R.reached || this.robotT;
      }
    }
    robotSensor(side) { // side -1 = kaliwa, +1 = kanan
      const R = this.robot; const ang = R.h + side * 0.55; // y pababa: kaliwa = negatibong anggulo
      const sx = R.x + Math.cos(R.h) * 14, sy = R.y + Math.sin(R.h) * 14;
      const dx = R.light.x - sx, dy = R.light.y - sy, d = Math.hypot(dx, dy);
      const c = (dx * Math.cos(ang) + dy * Math.sin(ang)) / (d || 1);
      const inten = Math.max(0, c) * (1 / (1 + d / 260));
      return Math.round(620 + 520 * inten + (this.noise() - 0.5) * 6);
    }
    // ---- API ng Arduino ----
    makeRT() {
      const S = this, cost = ms => { S.t += ms; S.ops++; };
      const pre = () => { if (S.t >= S._nt) S.sync(); };
      const fmt = (v, base) => {
        if (typeof v === 'boolean') v = v ? 1 : 0;
        if (typeof v === 'number') {
          if (base === 16) return Math.trunc(v).toString(16).toUpperCase(); if (base === 2) return Math.trunc(v).toString(2);
          if (typeof base === 'number' && base < 10 && !Number.isInteger(v)) return v.toFixed(base);
          return Number.isInteger(v) ? String(v) : v.toFixed(2);
        }
        return String(v);
      };
      const out = s => { if (!S.serialOn) { S.serialNoBegin = true; return; } S.serial += s; S.txT = S.t; if (S.serial.length > 20000) S.serial = S.serial.slice(-15000); S.o.onSerial && S.o.onSerial(s); };
      const rt = {
        HIGH, LOW, INPUT, OUTPUT, INPUT_PULLUP, LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, PI: Math.PI, DEC: 10, HEX: 16, BIN: 2, NULL: null,
        pinMode(p, m) { pre(); p = S.pinNum(p); const pm = S.pins[p]; pm.mode = MODE[m] || (m ? 'OUTPUT' : 'INPUT'); if (pm.mode !== 'INPUT') pm.pull = false; cost(0.003); },
        digitalWrite(p, v) {
          pre(); p = S.pinNum(p); const pm = S.pins[p]; S.writePins.add(p); v = v ? 1 : 0;
          if (pm.mode === 'OUTPUT') pm.duty = v; else pm.pull = !!v;
          S.writes.push({ t: S.t, p, v, a: false }); if (S.writes.length > 6000) S.writes.splice(0, 1000); cost(0.004); S.sync();
        },
        digitalRead(p) {
          pre(); p = S.pinNum(p); S.readPins.add(p); cost(0.004); S.sync();
          const pm = S.pins[p]; if (pm.mode === 'OUTPUT') return pm.duty >= 0.5 ? 1 : 0;
          const an = S.state(), k = 'uno.' + C.pinTerm(p);
          if (an.floating(k)) return S.rand() < 0.5 ? 1 : 0;
          const v = an.V(k); return v > 3 ? 1 : v < 1.5 ? 0 : (S.rand() < 0.5 ? 1 : 0);
        },
        analogRead(p) {
          pre(); p = Math.trunc(Number(p)); if (p < 14) p += 14; if (p < 14 || p > 19) throw S.err('Mali ang analog pin', 'Ang analogRead ay para sa A0–A5 lang (o 0–5).');
          S.readPins.add(p); cost(0.11); S.sync();
          if (S.robot && (p === 14 || p === 15)) return S.robotSensor(p === 14 ? -1 : 1);
          const an = S.state(), k = 'uno.' + C.pinTerm(p);
          if (an.floating(k) && S.pins[p].mode !== 'OUTPUT') { S._fl = ((S._fl ?? 400) + (S.rand() - 0.5) * 120 + 1023) % 1023; return Math.round(S._fl); }
          const v = an.V(k); return Math.max(0, Math.min(1023, Math.round(v / 5 * 1023 + (S.noise() - 0.5) * 2.4)));
        },
        analogWrite(p, v) {
          pre(); p = S.pinNum(p); v = Math.trunc(Number(v) || 0); const pm = S.pins[p]; pm.mode = 'OUTPUT'; pm.pull = false; S.anaWritePins.add(p); S.writePins.add(p);
          if (!C.PWM.has(p)) pm.duty = v < 128 ? 0 : 1; else pm.duty = v === 0 ? 0 : v === 255 ? 1 : (v & 255) / 255;
          S.writes.push({ t: S.t, p, v, a: true }); if (S.writes.length > 6000) S.writes.splice(0, 1000); cost(0.005); S.sync();
        },
        delay: ms => S.delay(ms), delayMicroseconds: us => S.delay(Number(us) / 1000),
        millis: () => Math.floor(S.t), micros: () => Math.floor(S.t * 1000),
        map: (x, a, b, c, d) => Math.trunc((x - a) * (d - c) / (b - a) + c),
        constrain: (x, a, b) => x < a ? a : x > b ? b : x,
        min: Math.min, max: Math.max, abs: Math.abs, pow: Math.pow, sqrt: Math.sqrt, sq: x => x * x, sin: Math.sin, cos: Math.cos, tan: Math.tan,
        round: Math.round, floor: Math.floor, ceil: Math.ceil, isnan: isNaN,
        random: (a, b) => { if (b === undefined) { b = a; a = 0; } return Math.floor(a + S.rand() * (b - a)); }, randomSeed: s => { S.rand = rng(Math.trunc(s) || 1); },
        tone() { S.flags.add('tone'); }, noTone() { }, F: x => x,
        bitRead: (x, n) => (x >> n) & 1, bitWrite: (x, n, b) => b ? x | (1 << n) : x & ~(1 << n),
        Serial: { begin() { S.serialOn = true; }, print: (v, b) => out(fmt(v, b)), println: (v, b) => out((v === undefined ? '' : fmt(v, b)) + '\n'), available: () => 0, read: () => -1, write: v => out(String(v)), end() { }, flush() { } },
        __print: (...a) => { const was = S.serialOn; S.serialOn = true; out(a.map(v => typeof v === 'boolean' ? (v ? 'True' : 'False') : fmt(v)).join(' ') + '\n'); S.serialOn = was || S.o.lang === 'py'; },
        __int: x => { x = Number(x); return isFinite(x) ? Math.trunc(x) : 0; },
        __g: async () => { S.t += 0.0006; if (++S.ops % 300 === 0) await S.tick(); else if (S.t >= S._nt) S.sync(); return true; },
        __L: n => { S.line = n; },
        String: v => fmt(v), int: x => Math.trunc(Number(x) || 0), float: x => Number(x), long: x => Math.trunc(Number(x) || 0), byte: x => Math.trunc(x) & 255,
        range: (a, b, s) => { if (b === undefined) { b = a; a = 0; } s = s || 1; const r = []; for (let i = a; s > 0 ? i < b : i > b; i += s) r.push(i); return r; },
        len: x => x.length, str: v => fmt(v), bool: v => !!v
      };
      return rt;
    }
    async run(factory) {
      this.running = true; this.t0r = now(); this.lastY = now(); this.result = null;
      Object.defineProperty(this, '_nt', { get: () => this.nextTime(), configurable: true });
      let prog;
      try {
        prog = factory(this.makeRT());
        if (this.o.lang === 'py') this.serialOn = true;
        await prog.setup(); this.line = 0; this.sync();
        while (true) { await prog.loop(); this.t += 0.01; this.loops++; await this.tick(); }
      } catch (e) {
        if (e === STOP) this.result = { ok: true, halted: this.halted };
        else this.result = { ok: false, error: this.explain(e) };
      }
      this.running = false;
      return this.result;
    }
    stop() { this.running = false; }
    explain(e) {
      const line = e.line || this.line;
      if (e.tl) return { line, msg: e.message, tl: e.tl };
      const m = String(e.message || e);
      if (/Assignment to constant/.test(m)) return { line, msg: 'assignment of read-only variable', tl: 'Sinusubukan mong baguhin ang isang const (hindi nababagong value). Tanggalin ang "const" kung kailangan mo itong baguhin.' };
      if (/is not a function/.test(m)) return { line, msg: m, tl: 'Tinawag mo na parang function ang isang bagay na hindi function. Tingnan ang spelling at ang ( ).' };
      if (/Maximum call stack/.test(m)) return { line, msg: 'stack overflow', tl: 'Paulit-ulit na tinatawag ng function ang sarili niya nang walang katapusan. Naubusan ng memorya ang Arduino.' };
      if (/is not defined/.test(m)) return { line, msg: m.replace(' is not defined', ' was not declared in this scope'), tl: 'May pangalan na hindi kilala. Tingnan ang spelling at kung na-declare ito.' };
      if (/Cannot read prop|undefined/.test(m)) return { line, msg: m, tl: 'May variable o array na walang laman (undefined). Baka lumampas ka sa haba ng array.' };
      return { line, msg: m, tl: 'May error habang tumatakbo ang code.' };
    }
  }

  // Patakbuhin nang mabilis (walang hintay) para sa pagsusuri ng level
  async function runTest(circ, factory, test, lang) {
    const sim = new Sim(circ, { duration: test.duration, events: test.events, probes: test.probes, seed: test.seed || 4242, light: test.light, temp: test.temp, robot: test.robot, lang, maxWall: 8000 });
    const r = await sim.run(factory);
    return { sim, r };
  }

  const api = { Sim, runTest, STOP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.Runtime = api;
})(typeof window !== 'undefined' ? window : globalThis);
