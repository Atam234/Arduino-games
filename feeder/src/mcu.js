/* mcu.js — Ang "virtual Arduino Uno": pinapatakbo ang code ng estudyante sa ibabaw ng World (sim.js).
   May tunay na epekto ang reset/brownout: babalik sa setup() ang program, gaya sa totoong board. */
import { compile } from './lang.js';
import { PWM_PINS, pinKey } from './elec.js';

export const STOP = { stop: true };
const RESET = { reset: true };
const HIGH = 1, LOW = 0, INPUT = 0, OUTPUT = 1, INPUT_PULLUP = 2;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const sleep = ms => new Promise(r => setTimeout(r, ms));
function rng(seed) { let s = seed % 2147483647 || 7; return () => (s = s * 16807 % 2147483647) / 2147483647; }
const DOW = ['Linggo', 'Lunes', 'Martes', 'Miyerkules', 'Huwebes', 'Biyernes', 'Sabado'];

export class MCU {
  constructor(world, opts = {}) {
    this.w = world; this.o = opts;
    this.serial = ''; this.line = 0; this.running = false; this.error = null;
    this.pend = 0; this.ops = 0; this.loops = 0; this.speed = opts.speed || 1;
    this.rand = rng(opts.seed || 777); this.noise = rng(4242);
    this.resetFlag = false; this.bootT = 0; this.factory = null; this.lang = 'c';
    this.i2c = false; this.trigT = -1; this.lcdAddr = null; this.rtcOff = null;
    this.hx = null; this.reads = new Set(); this.writes = []; this.calls = {};
    world.on('mcu', ({ s }) => { if (s !== 'on') this.resetFlag = true; });
  }
  load(src, lang) {
    this.lang = lang;
    const r = compile(src, lang);
    this.factory = r.errors && r.errors.length ? null : r.factory;
    return r;
  }
  err(msg, tl) { const e = new Error(msg); e.tl = tl; e.line = this.line; return e; }
  pinNum(p) { p = Math.trunc(Number(p)); if (!(p >= 0 && p < 20)) throw this.err('Mali ang pin number: ' + p, 'Ang Arduino Uno ay may pin 0–13 at A0–A5 lang.'); if (p < 2) throw this.err('pin ' + p, 'Ang pin 0 at 1 ay para sa Serial (USB). Gumamit ng pin 2 hanggang 13.'); return p; }

  /* ---- oras ---- */
  vt() { return this.w.t + this.pend; }
  cost(s) { this.pend += s; if (this.pend > 0.002) this.flush(); }
  flush() { if (this.pend > 0) { const p = this.pend; this.pend = 0; this.w.advance(p); } this.check(); }
  check() { if (this.resetFlag) throw RESET; if (!this.running) throw STOP; if (this.o.until && this.w.t >= this.o.until) throw STOP; }
  async pace() {
    if (this.o.fast) { if (now() - this.lastY > 25) { this.lastY = now(); if (this.o.yield) await this.o.yield(); else await null; if (now() - this.t0r > (this.o.maxWall || 20000)) throw this.err('timeout', 'Masyadong matagal ang simulation.'); } return; }
    const ahead = (this.w.t - this.t0v) / this.speed - (now() - this.t0r) / 1000;
    if (ahead > 0.004) await sleep(Math.min(ahead * 1000, 60));
    else if (now() - this.lastY > 30) { this.lastY = now(); await sleep(0); }
    if (ahead < -0.25) { this.t0r = now(); this.t0v = this.w.t; } // hindi makahabol: i-reset ang pacing
  }
  setSpeed(s) { this.speed = s; this.t0r = now(); this.t0v = this.w.t; }
  async wait(sec) {
    this.flush();
    const target = this.w.t + sec;
    while (this.w.t < target - 1e-9) {
      const chunk = this.o.fast ? Math.min(target - this.w.t, 0.25) : Math.min(target - this.w.t, Math.max(0.01, this.speed * 0.02));
      this.w.advance(chunk); this.check();
      await this.pace(); this.check();
    }
  }
  async idle(sec) { // habang naka-reset o walang power
    const target = this.w.t + sec;
    while (this.w.t < target - 1e-9) { this.w.advance(Math.min(0.01 * Math.max(1, this.speed), target - this.w.t)); if (!this.running) throw STOP; if (this.o.until && this.w.t >= this.o.until) throw STOP; await this.pace(); }
  }

  /* ---- I2C at mga sensor ---- */
  dev(type) { return this.w.parts.find(p => p.type === type); }
  devPowered(d) { if (!d || this.w.dead[d.id]) return false; const v = this.w.vcc(d.id); return v > 4.0 && v < 6.0; }
  i2cOK(type) {
    const d = this.dev(type), u = this.w.uno; if (!d || !u || !this.i2c) return false;
    if (!this.devPowered(d)) return false;
    return this.w.sameNet(d.id + '.SDA', u.id + '.A4') && this.w.sameNet(d.id + '.SCL', u.id + '.A5');
  }
  i2cWhy(type) {
    const d = this.dev(type), u = this.w.uno;
    if (!d) return 'walang ' + type;
    if (!this.i2c) return 'Hindi tinawag ang Wire.begin().';
    if (this.w.dead[d.id]) return 'sira na ang module';
    if (!this.devPowered(d)) return 'walang 5V/GND ang module';
    if (this.w.sameNet(d.id + '.SDA', u.id + '.A5') && this.w.sameNet(d.id + '.SCL', u.id + '.A4')) return 'baliktad ang SDA at SCL';
    if (!this.w.sameNet(d.id + '.SDA', u.id + '.A4')) return 'hindi nakakabit ang SDA sa A4';
    if (!this.w.sameNet(d.id + '.SCL', u.id + '.A5')) return 'hindi nakakabit ang SCL sa A5';
    return '';
  }
  rtcTime() { return this.w.clock() + (this.w.rtcAdj || 0); }

  /* ---- API ---- */
  makeRT() {
    const S = this, W = this.w;
    const fmt = (v, base) => {
      if (typeof v === 'boolean') v = v ? 1 : 0;
      if (v && typeof v === 'object' && v.__dt) return v.toString();
      if (typeof v === 'number') {
        if (base === -16) return Math.trunc(v).toString(16).toUpperCase(); if (base === -2) return Math.trunc(v).toString(2); if (base === -8) return Math.trunc(v).toString(8);
        if (base === -10) return String(Math.trunc(v));
        if (typeof base === 'number' && base >= 0 && base < 10) return v.toFixed(base);
        return Number.isInteger(v) ? String(v) : v.toFixed(2);
      }
      return String(v);
    };
    const out = s => { if (!S.serialOn && S.lang !== 'py') { S.serialNoBegin = true; return; } S.serial += s; if (S.serial.length > 30000) S.serial = S.serial.slice(-20000); S.o.onSerial && S.o.onSerial(s); };
    const mark = n => { S.calls[n] = (S.calls[n] || 0) + 1; };
    const DateTimeF = (...a) => {
      let ts;
      if (a.length === 1 && typeof a[0] === 'number') ts = a[0];
      else if (typeof a[0] === 'string') { // DateTime(__DATE__, __TIME__)
        const d = new Date(a[0] + ' ' + (a[1] || '00:00:00') + ' UTC'); ts = isNaN(d) ? 0 : d.getTime() / 1000;
      } else { const [y = 2000, mo = 1, d = 1, h = 0, mi = 0, s = 0] = a; ts = Date.UTC(y, mo - 1, d, h, mi, s) / 1000; }
      return mkDT(ts);
    };
    const mkDT = (ts, bad) => {
      const d = new Date(ts * 1000);
      const g = bad ? { hour: 165, minute: 165, second: 85, day: 165, month: 165, year: 2165, dow: 0 } :
        { hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(), day: d.getUTCDate(), month: d.getUTCMonth() + 1, year: d.getUTCFullYear(), dow: d.getUTCDay() };
      return { __dt: true, ts, hour: () => g.hour, minute: () => g.minute, second: () => g.second, day: () => g.day, month: () => g.month, year: () => g.year,
        dayOfTheWeek: () => g.dow, unixtime: () => Math.floor(ts), toString: () => `${g.year}/${g.month}/${g.day} ${g.hour}:${String(g.minute).padStart(2, '0')}:${String(g.second).padStart(2, '0')}` };
    };
    const rt = {
      HIGH, LOW, INPUT, OUTPUT, INPUT_PULLUP, LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, PI: Math.PI, DEC: -10, HEX: -16, BIN: -2, OCT: -8, NULL: null,
      __DATE__: 'Jan 1 2027', __TIME__: '05:30:00',
      pinMode(p, m) { p = S.pinNum(p); S.flush(); W.pinMode(p, m === 1 ? 1 : m === 2 ? 2 : 0); mark('pinMode'); S.cost(3e-6); },
      digitalWrite(p, v) {
        p = S.pinNum(p); S.flush(); v = v ? 1 : 0;
        const c = W.pins[p];
        if (c.mode === 1 && c.lvl === 1 && v === 0 && S.sonarPin('TRIG', p)) S.trigT = W.t;
        W.digitalWrite(p, v); S.writes.push({ t: W.t, p, v }); if (S.writes.length > 4000) S.writes.splice(0, 1000);
        mark('digitalWrite'); S.cost(4e-6);
      },
      digitalRead(p) {
        p = S.pinNum(p); S.flush(); S.reads.add(p); mark('digitalRead'); S.cost(4e-6);
        const c = W.pins[p]; if (c.mode === 1) return c.lvl;
        const v = W.pinVoltage(p);
        if (v === null) return S.rand() < 0.5 ? 1 : 0;
        return v > 3 ? 1 : v < 1.5 ? 0 : (S.rand() < 0.5 ? 1 : 0);
      },
      analogRead(p) {
        p = Math.trunc(Number(p)); if (p < 14) p += 14; if (p < 14 || p > 19) throw S.err('Mali ang analog pin', 'Ang analogRead ay para sa A0–A5 lang.');
        S.flush(); S.reads.add(p); mark('analogRead'); S.cost(112e-6);
        const v = W.pinVoltage(p), vref = Math.max(0.5, W.v5());
        if (v === null) { S._fl = ((S._fl ?? 400) + (S.rand() - 0.5) * 140 + 1023) % 1023; return Math.round(S._fl); }
        return Math.max(0, Math.min(1023, Math.round(v / vref * 1023 + (S.noise() - 0.5) * 2.2)));
      },
      analogWrite(p, v) {
        p = S.pinNum(p); S.flush(); v = Math.trunc(Number(v) || 0);
        if (v < 0 || v > 255) { S.warn('aw' + p, 'Ang analogWrite ay 0 hanggang 255 lang. Ang ' + v + ' ay "lumalampas" — sa totoong Arduino, ' + (v & 255) + ' ang lalabas!'); v = v & 255; }
        if (!PWM_PINS.has(p)) S.warn('pwm' + p, 'Ang pin ' + p + ' ay walang PWM (~). On/off lang ito: ang analogWrite dito ay HIGH kapag ≥128. Gumamit ng ~3, ~5, ~6, ~9, ~10 o ~11.');
        W.analogWrite(p, v); S.writes.push({ t: W.t, p, v, a: true }); mark('analogWrite'); S.cost(5e-6);
      },
      delay: ms => {
        mark('delay'); ms = Math.trunc(Number(ms) || 0);
        // Sa Arduino, unsigned long ang delay: ang negatibo ay nagiging napakalaking numero (mga 49 araw!)
        if (ms < 0 && S.lang === 'c') { S.warn('negdelay', 'delay(' + ms + ') — NEGATIBO! Sa Arduino, ang delay ay "unsigned long", kaya ang ' + ms + ' ay nagiging ' + (ms >>> 0) + ' ms (mga 49 araw). Baka lumampas sa 32767 ang isang int?'); ms = ms >>> 0; }
        return S.wait(Math.max(0, ms) / 1000);
      },
      delayMicroseconds: us => S.wait(Math.max(0, Number(us) || 0) / 1e6),
      millis: () => { S.cost(1e-6); return Math.floor((S.vt() - S.bootT) * 1000); },
      micros: () => { S.cost(1e-6); return Math.floor((S.vt() - S.bootT) * 1e6); },
      map: (x, a, b, c, d) => Math.trunc((x - a) * (d - c) / (b - a) + c),
      constrain: (x, a, b) => x < a ? a : x > b ? b : x,
      min: Math.min, max: Math.max, abs: Math.abs, pow: Math.pow, sqrt: Math.sqrt, sq: x => x * x, sin: Math.sin, cos: Math.cos, tan: Math.tan,
      round: Math.round, floor: Math.floor, ceil: Math.ceil, isnan: isNaN,
      random: (a, b) => { if (b === undefined) { b = a; a = 0; } return Math.floor(a + S.rand() * (b - a)); }, randomSeed: s => { S.rand = rng(Math.trunc(s) || 1); },
      tone(p) { rt.digitalWrite(p, 1); }, noTone(p) { rt.digitalWrite(p, 0); }, F: x => x,
      bitRead: (x, n) => (x >> n) & 1, bitWrite: (x, n, b) => b ? x | (1 << n) : x & ~(1 << n),
      async pulseIn(p, state, timeout) {
        p = S.pinNum(p); S.flush(); mark('pulseIn');
        timeout = timeout === undefined ? 1e6 : Number(timeout);
        const son = S.dev('sonar');
        if (son && S.sonarPin('ECHO', p) && S.devPowered(son) && W.t - S.trigT < 0.002 && (state === undefined || state === 1)) {
          const cm = 5 + 35 * (1 - W.feed.hopper / 12000);
          const us = cm * 58.3 * (1 + (S.noise() - 0.5) * 0.01);
          if (us < timeout) { await S.wait((us + 450) / 1e6); return Math.round(us); }
        }
        await S.wait(timeout / 1e6);
        if (son && !S.warned.has('sonar')) S.warn('sonar', 'Walang sagot ang HC-SR04 (pulseIn = 0). ' + S.sonarWhy(p));
        return 0;
      },
      Serial: { begin() { S.serialOn = true; }, print: (v, b) => out(fmt(v, b)), println: (v, b) => out((v === undefined ? '' : fmt(v, b)) + '\n'), available: () => 0, read: () => -1, write: v => out(String(v)), end() { }, flush() { } },
      Wire: { begin() { S.i2c = true; }, beginTransmission() { }, endTransmission() { return 0; }, write() { }, requestFrom() { return 0; }, read() { return 0; }, available() { return 0; }, setClock() { } },
      DateTime: DateTimeF,
      RTC_DS3231() {
        return {
          begin() { S.cost(2e-4); S.flush(); const ok = S.i2cOK('rtc'); if (!ok) S.warn('rtc', 'Hindi makita ang RTC (DS3231): ' + S.i2cWhy('rtc')); return ok; },
          now() { S.cost(2e-4); S.flush(); mark('rtc.now'); if (!S.i2cOK('rtc')) return mkDT(0, true); return mkDT(S.rtcTime() + 1798761600); },
          adjust(dt) { S.flush(); if (S.i2cOK('rtc') && dt && dt.__dt) { W.rtcAdj = dt.ts - 1798761600 - W.clock(); W.rtcLost = false; } },
          lostPower() { S.flush(); return S.i2cOK('rtc') ? !!W.rtcLost : true; },
          getTemperature() { return W.env.ambient; },
        };
      },
      LiquidCrystal_I2C(addr, cols = 16, rows = 2) {
        const L = W.lcd; let cx = 0, cy = 0, inited = false;
        const ok = () => S.i2cOK('lcd') && addr === 0x27;
        const put = s => { if (!inited || !ok()) return; const line = (L.lines[cy] || '').padEnd(16, ' ').split(''); for (const ch of String(s)) { if (cx < 16) line[cx] = ch; cx++; } L.lines[cy] = line.join(''); L.t = W.t; };
        return {
          init() { S.flush(); inited = true; if (ok()) { L.on = true; L.lines = ['', '']; } else { L.on = false; S.warn('lcd', 'Walang lumalabas sa LCD: ' + (addr !== 0x27 ? 'mali ang address (0x' + Number(addr).toString(16).toUpperCase() + '). 0x27 ang address ng LCD na ito.' : S.i2cWhy('lcd'))); } },
          begin() { this.init(); },
          backlight() { if (ok()) L.bl = true; }, noBacklight() { L.bl = false; },
          clear() { S.cost(1.6e-3); if (ok() && inited) { L.lines = ['', '']; cx = cy = 0; } },
          home() { cx = cy = 0; },
          setCursor(c, r) { cx = Math.max(0, c | 0); cy = Math.max(0, Math.min(1, r | 0)); },
          print(v, d) { S.cost(4e-4); put(fmt(v, d)); },
          display() { }, noDisplay() { },
        };
      },
      HX711() {
        const H = { dt: -1, sck: -1, scale: 1, offset: 0, on: true };
        const raw = () => 84213 + (W.feed.trough + 650) * 420 + (S.noise() - 0.5) * 300;
        const ready = () => { const d = S.dev('hx711'), u = W.uno; return d && u && H.dt >= 0 && S.devPowered(d) && W.sameNet(d.id + '.DT', u.id + '.' + pinKey(H.dt)) && W.sameNet(d.id + '.SCK', u.id + '.' + pinKey(H.sck)); };
        const one = async () => {
          if (!ready()) { await S.wait(1.0); throw S.err('HX711 not ready', 'Naka-hang ang program sa pagbasa ng HX711 — walang sagot ang module. Tingnan ang DT at SCK (tama ba ang pin sa scale.begin(DT, SCK)?) at ang VCC/GND.'); }
          await S.wait(0.1); return raw();
        };
        const avg = async n => { n = Math.max(1, n | 0); let s = 0; for (let k = 0; k < n; k++) s += await one(); return s / n; };
        return {
          begin(dt, sck) { H.dt = S.pinNum(dt); H.sck = S.pinNum(sck); },
          is_ready: () => ready(),
          set_scale(f = 1) { H.scale = Number(f) || 1; }, set_offset(o) { H.offset = Number(o) || 0; },
          async tare(n = 10) { H.offset = await avg(n); },
          async read() { return Math.round(await one()); },
          async read_average(n = 10) { return Math.round(await avg(n)); },
          async get_value(n = 1) { return (await avg(n)) - H.offset; },
          async get_units(n = 1) { mark('get_units'); return ((await avg(n)) - H.offset) / H.scale; },
          power_down() { }, power_up() { },
        };
      },
      __print: (...a) => { out(a.map(v => typeof v === 'boolean' ? (v ? 'True' : 'False') : fmt(v)).join(' ') + '\n'); },
      __int: x => { x = Number(x); return isFinite(x) ? Math.trunc(x) : 0; },
      // Totoong lapad ng integer sa Arduino Uno: int = 16-bit (−32768 hanggang 32767), long = 32-bit, byte = 8-bit
      __i16: x => { x = Number(x); if (!isFinite(x)) return 0; x = Math.trunc(x) & 0xFFFF; return x >= 0x8000 ? x - 0x10000 : x; },
      __u16: x => { x = Number(x); return isFinite(x) ? Math.trunc(x) & 0xFFFF : 0; },
      __u8: x => { x = Number(x); return isFinite(x) ? Math.trunc(x) & 0xFF : 0; },
      __i32: x => { x = Number(x); return isFinite(x) ? Math.trunc(x) | 0 : 0; },
      __u32: x => { x = Number(x); return isFinite(x) ? Math.trunc(x) >>> 0 : 0; },
      __g: async () => { S.cost(6e-7); if (++S.ops % 400 === 0) { S.flush(); await S.pace(); S.check(); } return true; },
      __L: n => { S.line = n; },
      String: (v, d) => fmt(v, d), int: x => Math.trunc(Number(x) || 0), float: x => Number(x), long: x => Math.trunc(Number(x) || 0), byte: x => Math.trunc(x) & 255,
      range: (a, b, s) => { if (b === undefined) { b = a; a = 0; } s = s || 1; const r = []; for (let i = a; s > 0 ? i < b : i > b; i += s) r.push(i); return r; },
      len: x => x.length, str: v => fmt(v), bool: v => !!v,
    };
    rt.dayName = i => DOW[i] || '';
    return rt;
  }
  sonarPin(which, p) { const s = this.dev('sonar'), u = this.w.uno; return s && u && this.w.sameNet(s.id + '.' + which, u.id + '.' + pinKey(p)); }
  sonarWhy(p) {
    const s = this.dev('sonar');
    if (!this.devPowered(s)) return 'Walang 5V/GND ang sensor.';
    if (!this.sonarPin('ECHO', p)) return 'Ang pin ' + p + ' ay hindi nakakabit sa ECHO.';
    return 'Siguraduhing may 10µs na HIGH pulse sa TRIG bago ang pulseIn.';
  }
  warn(code, msg) { if (this.warned.has(code)) return; this.warned.add(code); this.w.note('mcu-' + code, 'warn', msg); }

  /* ---- pagpapatakbo ---- */
  async run() {
    if (!this.factory) return { ok: false, error: { msg: 'walang code', tl: 'I-compile muna ang code.' } };
    this.running = true; this.t0r = now(); this.t0v = this.w.t; this.lastY = now(); this.error = null; this.warned = new Set();
    let result = null;
    try {
      while (this.running) {
        while (this.w.mcu.state !== 'on') await this.idle(0.05);
        this.resetFlag = false; this.bootT = this.w.t; this.i2c = false; this.serialOn = false; this.pend = 0;
        this.boots = (this.boots || 0) + 1;
        let prog;
        try {
          prog = this.factory(this.makeRT());
          await prog.setup(); this.line = 0; this.flush();
          // Paalala: sa simulation, bawat ikot ng loop() ay hindi bababa sa minLoop (default 1 ms) para kayanin ng cellphone.
          const minLoop = this.o.minLoop ?? 0.001;
          while (true) { const lt = this.vt(); await prog.loop(); this.loops++; this.cost(Math.max(1e-5, minLoop - (this.vt() - lt))); this.flush(); await this.pace(); this.check(); }
        } catch (e) {
          if (e === RESET) continue;
          throw e;
        }
      }
    } catch (e) {
      if (e === STOP) result = { ok: true };
      else { this.error = this.explain(e); result = { ok: false, error: this.error }; }
    }
    this.running = false;
    return result || { ok: true };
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
