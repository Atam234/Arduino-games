/* tester.js — Pinapatakbo ang isang mission nang mabilis (walang hintay) at nire-record ang nangyari,
   para masuri ng mission kung pasado ang circuit at code ng estudyante. Ginagamit din sa live mode. */
import { World, seedRandom } from './sim.js';
import { MCU } from './mcu.js';
import { diagnose } from './diag.js';

export class Recorder {
  constructor(w, dt = 0.05) {
    this.w = w; this.dt = dt; this.tl = []; this.ev = []; this.next = 0; this.win = { q: 0, n: 0, t0: w.t };
    this.running = false; this.dir = 0; this.lastStart = -1; this.hooks = [];
  }
  tick() {
    const w = this.w, rpm = w.meters.rpm;
    for (const h of this.hooks) h(w, this);
    // simula/hinto ng motor
    const d = rpm > 3 ? 1 : rpm < -3 ? -1 : 0;
    if (d !== this.dir) {
      if (d !== 0) this.ev.push({ t: w.t, type: d > 0 ? 'fwd' : 'rev', tod: w.timeOfDay(), disp: w.feed.dispensed });
      else this.ev.push({ t: w.t, type: 'stop', tod: w.timeOfDay(), disp: w.feed.dispensed });
      this.dir = d;
    }
    if (w.t + 1e-9 < this.next) return;
    this.next = w.t + this.dt;
    const pins = {}; for (const p of [3, 5, 6, 9, 10, 11, 7, 8, 4]) { const c = w.pins[p]; pins[p] = c.mode === 1 ? (c.duty > 0 ? c.duty : c.lvl ? 255 : 0) : -1; }
    const q = w.parts.find(p => p.type === 'mosfet' || p.type === 'npn');
    const vdsPk = w.meters.vdsPk || 0, iavgPk = w.meters.iavgPk || 0, ipkMax = w.meters.ipkMax || 0; w.meters.vdsPk = 0; w.meters.iavgPk = 0; w.meters.ipkMax = 0;
    this.tl.push({
      t: w.t, rpm, i: w.meters.i, vds: vdsPk, ia: iavgPk, irms: w.meters.irms, ipk: ipkMax, mT: w.m.T, qT: q ? (w.temp[q.id] ?? 0) : 0, v5: w.meters.v5,
      disp: w.feed.dispensed, trough: w.feed.trough, hopper: w.feed.hopper, buzz: w.buzz, mcu: w.mcu.state, pins, jam: !!w.feed.jam,
      tod: w.timeOfDay(), lcd: w.lcd.on ? w.lcd.lines.slice() : null, wireMax: Math.max(w.env.ambient, ...w.wireT),
    });
    if (this.tl.length > 40000) this.tl.splice(0, 10000);
  }
}

// Gumawa ng World mula sa mission + mga ginawa ng estudyante
export function makeWorld(M, parts, wires, extra = {}) {
  const env = { ...(M.scene || {}), ...(extra.env || {}) };
  const w = new World({ env, clock0: env.clock0 });
  w.setCircuit(parts, wires);
  if (env.hopper !== undefined) w.feed.hopper = env.hopper;
  if (env.trough !== undefined) w.feed.trough = env.trough;
  if (env.jamChance) w.feed.jamChance = env.jamChance;
  return w;
}

// Patakbuhin ang pagsusuri (mabilis). Ibinabalik ang ctx para sa mission.check
export async function runCheck(M, parts, wires, code, lang, opts = {}) {
  seedRandom(opts.seed || 2024);
  const T = M.test || { secs: 10 };
  const w = makeWorld(M, parts, wires, { env: T.env });
  const rec = new Recorder(w, T.sample || 0.05);
  const evs = (T.events || []).slice().sort((a, b) => a.t - b.t);
  let ei = 0;
  const applyEvents = () => {
    while (ei < evs.length && w.t >= evs[ei].t) { applyEvent(w, evs[ei], rec); ei++; }
  };
  let m = null;
  const orig = w.advance.bind(w);
  w.advance = dt => {
    // hatiin para tumama sa oras ng mga event at sa recorder
    let left = dt;
    while (left > 1e-12) {
      const nextE = ei < evs.length ? evs[ei].t - w.t : Infinity;
      const h = Math.min(left, Math.max(1e-6, nextE), rec.dt);
      orig(h); left -= h; applyEvents(); rec.tick();
      if (rec.stop && m) { m.o.until = w.t; break; }
      if (opts.onProgress && (rec.tl.length % 50 === 0)) opts.onProgress(T.progress ? T.progress(w) : w.t / T.secs);
    }
  };
  m = new MCU(w, { fast: true, until: T.secs, maxWall: opts.maxWall || 45000, minLoop: T.minLoop, yield: opts.yield });
  let comp = { errors: [], warnings: [] };
  if (code !== null && code !== undefined) {
    comp = m.load(code, lang);
    if (comp.errors.length) return { compileErrors: comp.errors, w, m, rec };
  }
  let res;
  if (m.factory) res = await m.run();
  else { let ly = Date.now(); while (w.t < T.secs && !rec.stop) { w.advance(Math.min(0.25, T.secs - w.t)); if (Date.now() - ly > 25) { ly = Date.now(); if (opts.yield) await opts.yield(); else await null; } } res = { ok: true }; }
  const ctx = { w, m, rec, tl: rec.tl, ev: rec.ev, res, parts, wires, diag: diagnose(parts, wires), log: w.log.slice(), serial: m.serial, warnings: comp.warnings };
  return ctx;
}

// Para sa live mode: bawat pag-usad ng World ay dumadaan sa Recorder (mga hook, talaan, chart)
export function instrument(w, rec, onTick) {
  const orig = w.advance.bind(w);
  w.advance = dt => {
    let left = dt;
    while (left > 1e-12) { const h = Math.min(left, rec.dt); orig(h); left -= h; rec.tick(); if (onTick) onTick(); }
  };
  return () => { w.advance = orig; };
}

export function applyEvent(w, e, rec) {
  switch (e.do) {
    case 'jam': w.injectJam(e.kind || 'clump'); break;
    case 'press': w.pressButton(e.id || 'k', true); break;
    case 'release': w.pressButton(e.id || 'k', false); break;
    case 'hopper': w.feed.hopper = e.g; w.once.delete('empty'); break;
    case 'trough': w.feed.trough = e.g; break;
    case 'clock': { const tod = w.timeOfDay(); let d = e.tod - tod; if (d < 0) d += 86400; w.clock0 += d; break; }
    case 'skip': { const tod = w.timeOfDay(); let d = e.tod - tod; if (d < 0) d += 86400; w.skip(d); break; }
    case 'brake': w.env.brake = e.v; break;
    case 'farmer': w._farmer = true; break;
    case 'fn': e.fn(w, rec); break;
  }
}

/* Fast-forward: kapag tahimik na ang feeder nang "quiet" na segundo (patay ang motor, walang alarma),
   lumaktaw sa "lead" segundo bago ang susunod na mahalagang oras (hal. 6:00, 10:00, 14:00, hatinggabi).
   Tumitigil ang pagsubok kapag done(w) ay totoo. */
export function fastForward(times, { quiet = 180, lead = 20, done = null } = {}) {
  let since = -1;
  return (w, rec) => {
    if (done && done(w)) { rec.stop = true; return; }
    const busy = Math.abs(w.meters.rpm) > 0.5 || w.buzz || Math.abs(w.meters.i) > 0.05 || w.mcu.state !== 'on';
    if (busy) { since = -1; return; }
    if (since < 0) { since = w.t; return; }
    if (w.t - since < quiet) return;
    const tod = w.timeOfDay();
    let best = Infinity;
    for (const x of times) { const l = x.lead ?? lead; let d = (x.tod ?? x) - l - tod; while (d <= 0) d += 86400; if (d < best) best = d; }
    if (best > 30) { w.skip(best); since = w.t; if (rec.skips) rec.skips.push({ t: w.t, d: best }); else rec.skips = [{ t: w.t, d: best }]; }
  };
}

/* Mga karaniwang pagsusuri */
export const C = {
  noDamage: ctx => Object.keys(ctx.w.dead).length === 0 && ctx.w.deadPins.size === 0 && !ctx.w.unoDead && ctx.w.blown.size === 0 && ctx.w.broken.size === 0,
  noBad: ctx => !ctx.diag.some(d => d.lvl === 'bad'),
  noResets: ctx => ctx.w.stats.resets === 0,
  maxOf: (ctx, k, from = 0, to = Infinity) => ctx.tl.filter(s => s.t >= from && s.t <= to).reduce((m, s) => Math.max(m, s[k]), -Infinity),
  minOf: (ctx, k, from = 0, to = Infinity) => ctx.tl.filter(s => s.t >= from && s.t <= to).reduce((m, s) => Math.min(m, s[k]), Infinity),
  at: (ctx, t) => ctx.tl.reduce((b, s) => Math.abs(s.t - t) < Math.abs(b.t - t) ? s : b, ctx.tl[0] || {}),
  starts: (ctx, type = 'fwd') => ctx.ev.filter(e => e.type === type),
  damageText: ctx => {
    const w = ctx.w, out = [];
    for (const id in w.dead) out.push(id);
    if (w.deadPins.size) out.push('pin ' + [...w.deadPins].join(', '));
    if (w.unoDead) out.push('Arduino');
    if (w.blown.size) out.push('fuse');
    if (w.broken.size) out.push('wire');
    return out;
  },
};
