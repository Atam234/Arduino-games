/* elec.js — Ang electrical na modelo ng PatukaBot.
   Mga piyesa, netlist, at MNA solver na may piecewise-linear (PWL) na diode, MOSFET, transistor at H-bridge.
   Ang motor ay itinuturing na "current source" habang sinusukat (sampling) ang circuit sa iba't ibang kuryente;
   ang resulta ay PWL na table na ginagamit ng sim.js para sa eksaktong integration ng kuryente ng motor. */

export const PWM_PINS = new Set([3, 5, 6, 9, 10, 11]);
export const pwmFreq = p => (p === 5 || p === 6 ? 980 : 490);
export const pinKey = p => (p >= 14 ? 'A' + (p - 14) : 'D' + p);
export function pinNum(k) { let m = /^D(\d+)$/.exec(k); if (m) return +m[1]; m = /^A(\d)$/.exec(k); return m ? 14 + +m[1] : -1; }

const UNO_TERMS = [];
for (let p = 2; p <= 13; p++) UNO_TERMS.push(['D' + p, (PWM_PINS.has(p) ? '~' : '') + 'D' + p, 'sig']);
for (let a = 0; a < 6; a++) UNO_TERMS.push(['A' + a, 'A' + a + (a === 4 ? ' (SDA)' : a === 5 ? ' (SCL)' : ''), 'sig']);
UNO_TERMS.push(['V5', '5V', 'pos'], ['V33', '3.3V', 'pos'], ['VIN', 'VIN', 'pos'], ['GND', 'GND', 'neg'], ['GND2', 'GND', 'neg']);

/* Mga uri ng piyesa: terminals [key, label, kind]; kind: pos/neg/sig/pw/mot */
export const PDEF = {
  uno: { name: 'Arduino Uno R3', terms: UNO_TERMS, merge: [['GND', 'GND2']] },
  bat12: { name: '12V na Baterya', terms: [['P', '+ (12V)', 'pos'], ['N', '− (negatibo)', 'neg']] },
  bat9: { name: '9V na Baterya', terms: [['P', '+ (9V)', 'pos'], ['N', '− (negatibo)', 'neg']] },
  psu: { name: 'Bench Power Supply', terms: [['P', '+ (pula)', 'pos'], ['N', '− (itim)', 'neg']] },
  fuse: { name: 'Fuse', terms: [['1', 'Dulo 1', 'pw'], ['2', 'Dulo 2', 'pw']] },
  bus: { name: 'Terminal bus', terms: [['T1', 'Butas 1', 'pw'], ['T2', 'Butas 2', 'pw'], ['T3', 'Butas 3', 'pw'], ['T4', 'Butas 4', 'pw']], merge: [['T1', 'T2', 'T3', 'T4']] },
  motor: { name: '12V DC Gear Motor', terms: [['P', 'M+ (pulang tuldok)', 'mot'], ['N', 'M− ', 'mot']] },
  mosfet: { name: 'MOSFET', terms: [['G', 'Gate (G)', 'sig'], ['D', 'Drain (D)', 'mot'], ['S', 'Source (S)', 'neg']] },
  npn: { name: 'Transistor', terms: [['B', 'Base (B)', 'sig'], ['C', 'Collector (C)', 'mot'], ['E', 'Emitter (E)', 'neg']] },
  diode: { name: 'Diode', terms: [['A', 'Anode (A)', 'pw'], ['K', 'Cathode (K, may guhit)', 'pw']] },
  res: { name: 'Resistor', terms: [['1', 'Dulo 1', 'sig'], ['2', 'Dulo 2', 'sig']] },
  capE: { name: 'Electrolytic capacitor', terms: [['P', '+ (mahabang paa)', 'pos'], ['N', '− (may guhit)', 'neg']] },
  capC: { name: 'Ceramic capacitor', terms: [['1', 'Dulo 1', 'pw'], ['2', 'Dulo 2', 'pw']] },
  l298n: { name: 'L298N Motor Driver', terms: [['VS', '+12V', 'pos'], ['GND', 'GND', 'neg'], ['V5', '+5V', 'pos'], ['ENA', 'ENA', 'sig'], ['IN1', 'IN1', 'sig'], ['IN2', 'IN2', 'sig'], ['OUT1', 'OUT1', 'mot'], ['OUT2', 'OUT2', 'mot']] },
  acs712: { name: 'ACS712 Current Sensor', terms: [['IPP', 'IP+', 'pw'], ['IPN', 'IP−', 'pw'], ['VCC', 'VCC', 'pos'], ['OUT', 'OUT', 'sig'], ['GND', 'GND', 'neg']] },
  rtc: { name: 'DS3231 RTC', terms: [['VCC', 'VCC', 'pos'], ['GND', 'GND', 'neg'], ['SDA', 'SDA', 'sig'], ['SCL', 'SCL', 'sig']] },
  lcd: { name: 'LCD 16x2 I2C', terms: [['VCC', 'VCC', 'pos'], ['GND', 'GND', 'neg'], ['SDA', 'SDA', 'sig'], ['SCL', 'SCL', 'sig']] },
  hx711: { name: 'HX711 + Load Cell', terms: [['VCC', 'VCC', 'pos'], ['GND', 'GND', 'neg'], ['DT', 'DT', 'sig'], ['SCK', 'SCK', 'sig']] },
  sonar: { name: 'HC-SR04 Ultrasonic', terms: [['VCC', 'VCC', 'pos'], ['TRIG', 'TRIG', 'sig'], ['ECHO', 'ECHO', 'sig'], ['GND', 'GND', 'neg']] },
  button: { name: 'Push Button', terms: [['1', 'Dulo 1', 'sig'], ['2', 'Dulo 2', 'sig']] },
  buzzer: { name: 'Buzzer', terms: [['P', '+', 'sig'], ['N', '−', 'neg']] },
};

/* Mga totoong katangian (mula sa datasheet, pinasimple) */
export const MODELS = {
  IRLZ44N: { kind: 'nmos', vth: 1.6, K: 30, rmin: 0.018, vbr: 55, rth: 62, tau: 25, tmax: 175, logic: true },
  IRF540N: { kind: 'nmos', vth: 4.0, K: 2.0, rmin: 0.044, vbr: 100, rth: 62, tau: 25, tmax: 175 },
  TIP120: { kind: 'npn', vbe: 1.4, rbe: 40, beta: 1000, vcesat: 0.75, rsat: 0.45, vceo: 60, rth: 62, tau: 25, tmax: 150, darl: true },
  PN2222A: { kind: 'npn', vbe: 0.7, rbe: 25, beta: 110, vcesat: 0.25, rsat: 0.5, vceo: 40, rth: 200, tau: 6, tmax: 150 },
  '1N5819': { vf: 0.45, ron: 0.06, vbr: 40, imax: 1, isurge: 25 },
  '1N4007': { vf: 0.8, ron: 0.05, vbr: 1000, imax: 1, isurge: 30 },
};
export const BAT = { bat12: { v: 12.7, r: 0.04 }, bat9: { v: 9.3, r: 1.7 } };

const GMIN = 1e-9, GOFF = 1e-9;

/* ---------------- Netlist ---------------- */
export function buildNetlist(parts, wires, broken) {
  const keys = [], idx = new Map();
  const byId = new Map(parts.map(p => [p.id, p]));
  for (const p of parts) for (const [t] of PDEF[p.type].terms) { idx.set(p.id + '.' + t, keys.length); keys.push(p.id + '.' + t); }
  const par = keys.map((_, i) => i);
  const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  for (const p of parts) for (const grp of PDEF[p.type].merge || []) for (let i = 1; i < grp.length; i++) uni(idx.get(p.id + '.' + grp[0]), idx.get(p.id + '.' + grp[i]));
  const wired = new Set(), live = [];
  wires.forEach((w, i) => {
    if (broken && broken.has(i)) return;
    const a = idx.get(w.a), b = idx.get(w.b); if (a === undefined || b === undefined) return;
    uni(a, b); wired.add(w.a); wired.add(w.b); live.push(i);
  });
  const rootNet = new Map(); const net = new Int32Array(keys.length);
  keys.forEach((k, i) => { const r = find(i); if (!rootNet.has(r)) rootNet.set(r, rootNet.size); net[i] = rootNet.get(r); });
  const nNets = rootNet.size;
  const netKeys = Array.from({ length: nNets }, () => []);
  keys.forEach((k, i) => netKeys[net[i]].push(k));
  const netWires = Array.from({ length: nNets }, () => []);
  for (const i of live) netWires[net[idx.get(wires[i].a)]].push(i);
  return { parts, wires, byId, keys, idx, net, nNets, netKeys, netWires, wired, live, netOf: k => { const i = idx.get(k); return i === undefined ? -1 : net[i]; } };
}

/* ---------------- Elements ---------------- */
// Uri: R, VS, D, LIM, REG, NM, QCE, CS, SRC
function mkSys(nl, cfg) {
  const els = [], track = [];
  const N = k => nl.netOf(k);
  const add = e => { e.i = els.length; els.push(e); return e; };
  const sys = { nl, cfg, els, n: nl.nNets, motor: null, uno: null, info: {} };
  for (const p of nl.parts) {
    const id = p.id, t = k => N(id + '.' + k), K = k => id + '.' + k;
    const dead = cfg.dead && cfg.dead[id];
    switch (p.type) {
      case 'uno': {
        sys.uno = p;
        const g = t('GND'), rail = t('V5'), vin = t('VIN');
        sys.unoNets = { g, rail, vin, v33: t('V33') };
        if (cfg.unoDead) { add({ ty: 'R', a: rail, b: g, g: 1 / 6, part: id, ka: K('V5'), kb: K('GND'), tag: 'chip' }); }
        else add({ ty: 'R', a: rail, b: g, g: 1 / 100, part: id, ka: K('V5'), kb: K('GND'), tag: 'mcu' });
        if (cfg.usb && !cfg.usbTrip) add({ ty: 'LIM', a: rail, b: g, v: 5.0, r: 0.55, ilim: 0.95, part: id, ka: K('V5'), kb: K('GND'), tag: 'usb',
          cond: V => V[vin] - V[g] < 6.6 });
        if (!cfg.regOff) add({ ty: 'REG', a: vin, b: rail, c: g, vout: 5.0, vdo: 1.1, r: 0.15, ilim: 1.0, part: id, ka: K('VIN'), kb: K('V5'), tag: 'reg' });
        add({ ty: 'REG', a: rail, b: t('V33'), c: g, vout: 3.3, vdo: 0.3, r: 1, ilim: 0.15, part: id, ka: K('V5'), kb: K('V33'), tag: 'reg33' });
        // reverse polarity sa VIN: diode-like path na sisira sa regulator
        add({ ty: 'D', a: g, b: vin, vf: 0.7, ron: 0.2, part: id, ka: K('GND'), kb: K('VIN'), tag: 'vinrev' });
        for (let pn = 2; pn <= 19; pn++) {
          const key = pinKey(pn); if (!nl.wired.has(id + '.' + key)) continue;
          const nd = t(key), pc = cfg.pins[pn] || { mode: 0, lvl: 0 }, deadPin = cfg.deadPins && cfg.deadPins.has(pn);
          const mode = cfg.reset || cfg.unoDead ? 0 : pc.mode;
          if (!deadPin && mode === 1) add({ ty: 'R', a: nd, b: pc.lvl ? rail : g, g: 1 / 25, part: id, ka: K(key), kb: pc.lvl ? K('V5') : K('GND'), tag: 'pin', pin: pn });
          else if (!deadPin && mode === 2) add({ ty: 'R', a: nd, b: rail, g: 1 / 35000, part: id, ka: K(key), kb: K('V5'), tag: 'pull', pin: pn });
          if (deadPin) add({ ty: 'R', a: nd, b: g, g: 1 / 2000, part: id, ka: K(key), kb: K('GND'), tag: 'deadpin', pin: pn });
          add({ ty: 'D', a: nd, b: rail, vf: 0.55, ron: 15, part: id, ka: K(key), kb: K('V5'), tag: 'clh', pin: pn });
          add({ ty: 'D', a: g, b: nd, vf: 0.55, ron: 15, part: id, ka: K('GND'), kb: K(key), tag: 'cll', pin: pn });
        }
        break;
      }
      case 'bat12': case 'bat9': {
        const b = BAT[p.type], v = (cfg.batV && cfg.batV[id]) ?? b.v;
        add({ ty: 'VS', a: t('P'), b: t('N'), v, r: b.r, part: id, ka: K('P'), kb: K('N'), tag: 'bat' });
        break;
      }
      case 'psu': if (p.on !== false) add({ ty: 'VS', a: t('P'), b: t('N'), v: p.volts ?? 12, r: 0.08, part: id, ka: K('P'), kb: K('N'), tag: 'bat' }); break;
      case 'fuse': if (!(cfg.blown && cfg.blown.has(id))) add({ ty: 'R', a: t('1'), b: t('2'), g: 1 / 0.01, part: id, ka: K('1'), kb: K('2'), tag: 'fuse' }); break;
      case 'motor': if (!dead) sys.motor = add({ ty: 'CS', a: t('P'), b: t('N'), part: id, ka: K('P'), kb: K('N'), tag: 'motor' }); break;
      case 'mosfet': {
        const m = MODELS[p.model || 'IRLZ44N'];
        if (dead === 'short') { add({ ty: 'R', a: t('D'), b: t('S'), g: 1 / 0.05, part: id, ka: K('D'), kb: K('S'), tag: 'dead' }); break; }
        if (dead) break;
        add({ ty: 'NM', a: t('D'), b: t('S'), gn: t('G'), m, part: id, ka: K('D'), kb: K('S'), tag: 'ch' });
        add({ ty: 'D', a: t('S'), b: t('D'), vf: 0.9, ron: 0.03, part: id, ka: K('S'), kb: K('D'), tag: 'body' });
        add({ ty: 'D', a: t('D'), b: t('S'), vf: m.vbr, ron: 0.4, part: id, ka: K('D'), kb: K('S'), tag: 'aval' });
        break;
      }
      case 'npn': {
        const m = MODELS[p.model || 'TIP120'];
        if (dead === 'short') { add({ ty: 'R', a: t('C'), b: t('E'), g: 1 / 0.1, part: id, ka: K('C'), kb: K('E'), tag: 'dead' }); break; }
        if (dead) break;
        const be = add({ ty: 'D', a: t('B'), b: t('E'), vf: m.vbe, ron: m.rbe, part: id, ka: K('B'), kb: K('E'), tag: 'be' });
        add({ ty: 'QCE', a: t('C'), b: t('E'), be: be.i, m, part: id, ka: K('C'), kb: K('E'), tag: 'ce' });
        add({ ty: 'D', a: t('C'), b: t('E'), vf: m.vceo, ron: 2, part: id, ka: K('C'), kb: K('E'), tag: 'bd' });
        if (m.darl) add({ ty: 'D', a: t('E'), b: t('C'), vf: 0.9, ron: 0.05, part: id, ka: K('E'), kb: K('C'), tag: 'adiode' });
        break;
      }
      case 'diode': {
        const m = MODELS[p.model || '1N5819'];
        if (dead === 'short') { add({ ty: 'R', a: t('A'), b: t('K'), g: 1 / 0.05, part: id, ka: K('A'), kb: K('K'), tag: 'dead' }); break; }
        if (dead) break;
        add({ ty: 'D', a: t('A'), b: t('K'), vf: m.vf, ron: m.ron, vbr: m.vbr, rbr: 3, part: id, ka: K('A'), kb: K('K'), tag: 'd' });
        break;
      }
      case 'res': if (!dead) add({ ty: 'R', a: t('1'), b: t('2'), g: 1 / (p.ohms || 220), part: id, ka: K('1'), kb: K('2'), tag: 'r' }); break;
      case 'l298n': {
        const vs = t('VS'), g = t('GND'), v5 = t('V5'), ena = t('ENA'), in1 = t('IN1'), in2 = t('IN2'), o1 = t('OUT1'), o2 = t('OUT2');
        if (dead) { break; }
        add({ ty: 'R', a: vs, b: g, g: 1 / 600, part: id, ka: K('VS'), kb: K('GND'), tag: 'q' });
        if (p.jumper5V !== false) add({ ty: 'REG', a: vs, b: v5, c: g, vout: 5.0, vdo: 2.0, r: 1.0, ilim: 0.5, part: id, ka: K('VS'), kb: K('V5'), tag: 'reg' });
        add({ ty: 'R', a: v5, b: g, g: 1 / 150, part: id, ka: K('V5'), kb: K('GND'), tag: 'logic' });
        if (p.jumperENA) add({ ty: 'R', a: ena, b: v5, g: 1 / 0.05, part: id, ka: K('ENA'), kb: K('V5'), tag: 'jumper' });
        const off = cfg.l298Off && cfg.l298Off[id];
        const L = { id, vs, g, v5, ena, in1, in2 };
        const logic = V => {
          const pw = V[v5] - V[g] > 4.5 && V[vs] - V[g] > 4.6 && !off;
          const hi = n => sys.defined(n, g, id) && V[n] - V[g] > 2.3;
          return { pw, en: hi(ena), i1: hi(in1), i2: hi(in2) };
        };
        L.logic = logic; (sys.l298 = sys.l298 || []).push(L);
        const side = (o, ko, which) => {
          add({ ty: 'D', a: vs, b: o, vf: 1.0, ron: 0.35, part: id, ka: K('VS'), kb: ko, tag: 'hs',
            cond: V => { const s = logic(V); return s.pw && s.en && s[which]; } });
          add({ ty: 'D', a: o, b: g, vf: 0.45, ron: 0.35, part: id, ka: ko, kb: K('GND'), tag: 'ls',
            cond: V => { const s = logic(V); return s.pw && s.en && !s[which]; } });
          add({ ty: 'D', a: g, b: o, vf: 0.45, ron: 0.06, part: id, ka: K('GND'), kb: ko, tag: 'fd' });
          add({ ty: 'D', a: o, b: vs, vf: 0.45, ron: 0.06, part: id, ka: ko, kb: K('VS'), tag: 'fd' });
        };
        side(o1, K('OUT1'), 'i1'); side(o2, K('OUT2'), 'i2');
        break;
      }
      case 'acs712': {
        if (dead) break;
        const sh = add({ ty: 'R', a: t('IPP'), b: t('IPN'), g: 1 / 0.005, part: id, ka: K('IPP'), kb: K('IPN'), tag: 'shunt' });
        const vcc = t('VCC'), g = t('GND');
        add({ ty: 'R', a: vcc, b: g, g: 1 / 500, part: id, ka: K('VCC'), kb: K('GND'), tag: 'load' });
        add({ ty: 'SRC', a: t('OUT'), b: g, r: 100, part: id, ka: K('OUT'), kb: K('GND'), tag: 'out',
          cond: V => V[vcc] - V[g] > 4.0,
          fn: (V, I) => (V[vcc] - V[g]) / 2 + 0.185 * Math.max(-25, Math.min(25, I[sh.i] || 0)) });
        break;
      }
      case 'rtc': if (!dead) add({ ty: 'R', a: t('VCC'), b: t('GND'), g: 1 / 20000, part: id, ka: K('VCC'), kb: K('GND'), tag: 'load' }); break;
      case 'lcd': if (!dead) add({ ty: 'R', a: t('VCC'), b: t('GND'), g: 1 / 180, part: id, ka: K('VCC'), kb: K('GND'), tag: 'load' }); break;
      case 'hx711': if (!dead) add({ ty: 'R', a: t('VCC'), b: t('GND'), g: 1 / 3000, part: id, ka: K('VCC'), kb: K('GND'), tag: 'load' }); break;
      case 'sonar': if (!dead) {
        const vcc = t('VCC'), g = t('GND');
        add({ ty: 'R', a: vcc, b: g, g: 1 / 330, part: id, ka: K('VCC'), kb: K('GND'), tag: 'load' });
        add({ ty: 'SRC', a: t('ECHO'), b: g, r: 150, part: id, ka: K('ECHO'), kb: K('GND'), tag: 'echo', cond: V => V[vcc] - V[g] > 4.0, fn: () => 0 });
      } break;
      case 'button': if (cfg.btn && cfg.btn[id]) add({ ty: 'R', a: t('1'), b: t('2'), g: 1 / 0.05, part: id, ka: K('1'), kb: K('2'), tag: 'sw' }); break;
      case 'buzzer': if (!dead) add({ ty: 'D', a: t('P'), b: t('N'), vf: 1.6, ron: 130, part: id, ka: K('P'), kb: K('N'), tag: 'buz' }); break;
      default: break; // capE, capC, bus: walang DC na daan
    }
  }
  /* Structural na koneksyon (para sa "common ground"): union-find ng lahat ng elementong may daan,
     maliban sa mga elementong kontrolado ng gate/base (channel at CE) at ng motor. */
  const n = sys.n, par = Array.from({ length: n }, (_, i) => i);
  const parEx = {}; // per part na hindi kasama ang sariling elemento
  const fnd = (P, x) => { while (P[x] !== x) { P[x] = P[P[x]]; x = P[x]; } return x; };
  const structural = e => !['NM', 'QCE', 'CS'].includes(e.ty) && !(e.tag === 'aval' || e.tag === 'bd');
  for (const e of els) if (structural(e)) { const a = fnd(par, e.a), b = fnd(par, e.b); if (a !== b) par[a] = b; }
  sys.comp = x => fnd(par, x);
  sys.defined = (node, ref, exceptPart) => {
    let P = parEx[exceptPart];
    if (!P) {
      P = Array.from({ length: n }, (_, i) => i);
      for (const e of els) if (structural(e) && e.part !== exceptPart) { const a = fnd(P, e.a), b = fnd(P, e.b); if (a !== b) P[a] = b; }
      parEx[exceptPart] = P;
    }
    return fnd(P, node) === fnd(P, ref);
  };
  // MOSFET: may common ground ba ang gate at source?
  for (const e of els) if (e.ty === 'NM') {
    const pid = e.part;
    e.noRef = !sys.defined(e.gn, e.b, pid);
  }
  sys.track = track;
  return sys;
}

/* ---------------- Solver ---------------- */
function gauss(A, b, n) {
  for (let c = 0; c < n; c++) {
    let p = c, mx = Math.abs(A[c * n + c]);
    for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r * n + c]); if (v > mx) { mx = v; p = r; } }
    if (mx < 1e-30) continue;
    if (p !== c) { for (let k = c; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; }
    const d = A[c * n + c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r * n + c] / d; if (f === 0) continue;
      for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k];
      b[r] -= f * b[c];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r * n + k] * x[k]; const d = A[r * n + r]; x[r] = Math.abs(d) < 1e-30 ? 0 : s / d; }
  return x;
}

function regDrop(e, V) { return Math.max(e.vdo, V[e.a] - V[e.c] - e.vout); }
function nmVov(e, V) {
  if (e.noRef) return -1;
  const vgs = e.vgForce !== undefined ? e.vgForce : V[e.gn] - V[e.b];
  return vgs - e.m.vth;
}

// kasalukuyang dumadaloy mula a papuntang b sa elemento
function elemI(e, s, dis, V, Im) {
  const vab = V[e.a] - V[e.b];
  if (dis) return e.ty === 'CS' ? Im : GOFF * vab;
  switch (e.ty) {
    case 'R': return e.g * vab;
    case 'VS': return (vab - e.v) / e.r;
    case 'D': if (s === 1) return (vab - e.vf) / e.ron; if (s === 2) return (vab + e.vbr) / e.rbr; return GOFF * vab;
    case 'LIM': if (s === 0) return (vab - e.v) / e.r; if (s === 1) return -e.ilim; return GOFF * vab;
    case 'REG': if (s === 1) return (vab - e._vd) / e.r; if (s === 2) return e.ilim; return GOFF * vab;
    case 'NM': if (s === 1) return nmLin(e, V); if (s === 2) return nmSat(e, V) + 1e-4 * vab; return GOFF * vab;
    case 'QCE': if (s === 1) return qIc(e, V) + 1e-6 * vab; if (s === 2) return (vab - e.m.vcesat) / e.m.rsat; return GOFF * vab;
    case 'CS': return Im;
    case 'SRC': return (vab - e._v) / e.r;
  }
  return 0;
}

function nmSat(e, V) { // linearized (Newton) na saturation current
  if (e._vov <= 0) return 0;
  if (e.vgForce !== undefined) return e._is;
  const vgs = V[e.gn] - V[e.b];
  return e._is + e._gm * (vgs - (e._vov + e.m.vth));
}
function nmLin(e, V) { // linearized (Newton) na triode: I = vds*g(vov)
  if (e._vov <= 0) return 0;
  const vds = V[e.a] - V[e.b];
  if (e.vgForce !== undefined) return vds / e._rl;
  const vgs = V[e.gn] - V[e.b];
  return vds / e._rl + e._vds0 * e._gp * (vgs - (e._vov + e.m.vth));
}
function qIc(e, V) { const be = e._beEl; if (!be || e._beS !== 1) return 0; return e.m.beta * (V[be.a] - V[be.b] - be.vf) / be.ron; }

/* Mga "tuloy-tuloy" na parameter na nakadepende sa boltahe (gate, base, regulator, sensor output) */
function params(els, V, I, first) {
  let ch = 0;
  for (const e of els) {
    switch (e.ty) {
      case 'NM': {
        const vov = Math.max(-2, Math.min(15, nmVov(e, V)));
        if (first || Math.abs(vov - e._vov) > 1e-9) { ch = Math.max(ch, first ? 0 : Math.abs(vov - e._vov)); e._vov = vov; }
        if (vov > 0) {
          e._rl = e.m.rmin + 1 / (e.m.K * vov); e._is = 0.5 * e.m.K * vov * vov; e._gm = e.m.K * vov;
          const dd = 1 + e.m.K * e.m.rmin * vov; e._gp = e.m.K / (dd * dd); e._vds0 = V[e.a] - V[e.b];
        } else { e._rl = 1e9; e._is = 0; e._gm = 0; e._gp = 0; e._vds0 = 0; }
        break;
      }
      case 'REG': { const vd = regDrop(e, V); ch = Math.max(ch, first ? 0 : Math.abs(vd - (e._vd ?? vd))); e._vd = vd; break; }
      case 'SRC': { const v = e.fn(V, I); ch = Math.max(ch, first ? 0 : Math.abs(v - (e._v ?? v))); e._v = v; break; }
    }
  }
  return ch;
}

/* Ano dapat ang state ng elemento ayon sa solusyon; ibinabalik ang [bagong state, laki ng mali] */
function desired(e, s, V, I) {
  const vab = V[e.a] - V[e.b], i = I[e.i];
  switch (e.ty) {
    case 'D':
      if (s === 1) return i < -1e-9 ? [vab > -(e.vbr || 1e9) ? 0 : 2, -i * e.ron] : [1, 0];
      if (s === 2) return vab > -e.vbr + 1e-9 ? [vab > e.vf ? 1 : 0, vab + e.vbr] : [2, 0];
      if (vab > e.vf + 1e-7) return [1, vab - e.vf];
      if (e.vbr && vab < -e.vbr - 1e-7) return [2, -e.vbr - vab];
      return [0, 0];
    case 'LIM': {
      const out = -i;
      if (s === 0) return out > e.ilim ? [1, (out - e.ilim) * e.r] : out < -1e-9 ? [2, -out * e.r] : [0, 0];
      if (s === 1) return vab > e.v - e.ilim * e.r + 1e-6 ? [0, vab - (e.v - e.ilim * e.r)] : [1, 0];
      return vab < e.v - 1e-6 ? [0, e.v - vab] : [2, 0];
    }
    case 'REG':
      if (s === 1) return i < -1e-9 ? [0, -i * e.r] : i > e.ilim ? [2, (i - e.ilim) * e.r] : [1, 0];
      if (s === 2) return vab - e._vd < e.ilim * e.r - 1e-6 ? [1, e.ilim * e.r - (vab - e._vd)] : [2, 0];
      return vab > e._vd + 1e-6 ? [1, vab - e._vd] : [0, 0];
    case 'NM': {
      if (e._vov <= 0) return [0, s ? 1 : 0];
      if (s === 0) return [1, 1];
      const isat = e._is;
      if (s === 1) return i > isat ? [2, (i - isat) * e._rl] : [1, 0];
      return vab < 0.95 * isat * e._rl ? [1, (isat * e._rl - vab)] : [2, 0];
    }
    case 'QCE': {
      const ib = e._beS === 1 ? Math.max(0, I[e.be]) : 0;
      if (ib < 1e-7) return [0, s ? 1 : 0];
      if (s === 0) return [1, 1];
      if (s === 2) return i > e.m.beta * ib ? [1, (i - e.m.beta * ib) * e.m.rsat] : [2, 0];
      return vab < e.m.vcesat ? [2, e.m.vcesat - vab] : [1, 0];
    }
  }
  return [s, 0];
}

export function solveSys(sys, Im, st0, V0) {
  const n = sys.n, els = sys.els, m = els.length;
  const st = st0 ? Int8Array.from(st0) : new Int8Array(m);
  const dis = new Uint8Array(m);
  let V = V0 ? Float64Array.from(V0) : new Float64Array(n);
  const I = new Float64Array(m);
  for (const e of els) if (e.cond) dis[e.i] = e.cond(V) ? 0 : 1;
  const A = new Float64Array(n * n), b = new Float64Array(n);
  let it = 0, ok = false;
  params(els, V, I, true);
  for (; it < 220; it++) {
    A.fill(0); b.fill(0);
    for (let k = 0; k < n; k++) A[k * n + k] = GMIN;
    const sg = (a, c, g) => { if (a === c) return; A[a * n + a] += g; A[c * n + c] += g; A[a * n + c] -= g; A[c * n + a] -= g; };
    const si = (a, c, i) => { if (a === c) return; b[a] += i; b[c] -= i; }; // i papasok sa a, lalabas sa c
    const vccs = (a, c, cp, cn, gm, k) => { // kuryente mula a papuntang c = gm*(V[cp]-V[cn]) + k
      if (a === c) return;
      A[a * n + cp] += gm; A[a * n + cn] -= gm; A[c * n + cp] -= gm; A[c * n + cn] += gm; b[a] -= k; b[c] += k;
    };
    for (const e of els) if (e.ty === 'QCE') { e._beEl = els[e.be]; e._beS = st[e.be]; }
    for (const e of els) {
      const s = st[e.i];
      if (dis[e.i]) { if (e.ty === 'CS') si(e.b, e.a, Im); else sg(e.a, e.b, GOFF); continue; }
      switch (e.ty) {
        case 'R': sg(e.a, e.b, e.g); break;
        case 'VS': { const g = 1 / e.r; sg(e.a, e.b, g); si(e.a, e.b, g * e.v); break; }
        case 'D':
          if (s === 0) sg(e.a, e.b, GOFF);
          else if (s === 1) { const g = 1 / e.ron; sg(e.a, e.b, g); si(e.a, e.b, g * e.vf); }
          else { const g = 1 / e.rbr; sg(e.a, e.b, g); si(e.a, e.b, -g * e.vbr); }
          break;
        case 'LIM':
          if (s === 2) sg(e.a, e.b, GOFF);
          else if (s === 0) { const g = 1 / e.r; sg(e.a, e.b, g); si(e.a, e.b, g * e.v); }
          else { sg(e.a, e.b, GOFF); si(e.a, e.b, e.ilim); }
          break;
        case 'REG':
          if (s === 0) sg(e.a, e.b, GOFF);
          else if (s === 1) { const g = 1 / e.r; sg(e.a, e.b, g); si(e.a, e.b, g * e._vd); }
          else { sg(e.a, e.b, GOFF); si(e.b, e.a, e.ilim); }
          break;
        case 'NM':
          if (s === 0 || e._vov <= 0) sg(e.a, e.b, GOFF);
          else if (s === 1) {
            sg(e.a, e.b, 1 / e._rl);
            if (e.vgForce === undefined) { const gm = e._vds0 * e._gp; vccs(e.a, e.b, e.gn, e.b, gm, -gm * (e._vov + e.m.vth)); }
          } else {
            sg(e.a, e.b, 1e-4);
            if (e.vgForce !== undefined) si(e.b, e.a, e._is);
            else vccs(e.a, e.b, e.gn, e.b, e._gm, e._is - e._gm * (e._vov + e.m.vth));
          }
          break;
        case 'QCE': {
          const be = e._beEl;
          if (s === 0 || st[be.i] !== 1 || dis[be.i]) sg(e.a, e.b, GOFF);
          else if (s === 1) { sg(e.a, e.b, 1e-6); const gm = e.m.beta / be.ron; vccs(e.a, e.b, be.a, be.b, gm, -gm * be.vf); }
          else { const g = 1 / e.m.rsat; sg(e.a, e.b, g); si(e.a, e.b, g * e.m.vcesat); }
          break;
        }
        case 'CS': si(e.b, e.a, Im); break; // kinukuha ng motor ang Im mula sa a, ibinabalik sa b
        case 'SRC': { const g = 1 / e.r; sg(e.a, e.b, g); si(e.a, e.b, g * e._v); break; }
      }
    }
    const x = gauss(A, b, n);
    for (const e of els) I[e.i] = elemI(e, st[e.i], dis[e.i], x, Im);
    // mga paglabag
    let viol = 0, best = -1, bestMag = -1, bestS = 0, bestD = 0;
    const all = it < 18;
    for (const e of els) {
      if (e.cond) {
        const d = e.cond(x) ? 0 : 1;
        if (d !== dis[e.i]) { viol++; if (all) dis[e.i] = d; else if (2 > bestMag) { bestMag = 2; best = e.i; bestD = 1; bestS = d; } }
        if (dis[e.i] && all) continue;
      }
      if (dis[e.i]) continue;
      const s = st[e.i]; const [ns, mag] = desired(e, s, x, I);
      if (ns !== s) { viol++; if (all) st[e.i] = ns; else if (mag > bestMag) { bestMag = mag; best = e.i; bestS = ns; bestD = 0; } }
    }
    if (!all && best >= 0) { if (bestD) dis[best] = bestS; else st[best] = bestS; }
    let dv = 0; for (const e of els) { const d = Math.abs((x[e.a] - x[e.b]) - (V[e.a] - V[e.b])); if (d > dv) dv = d; }
    V = x;
    const pc = params(els, V, I, false);
    if (viol === 0 && dv < 1e-4 && pc < 1e-4) { ok = true; break; }
  }
  for (const e of els) I[e.i] = elemI(e, st[e.i], dis[e.i], V, Im);
  return { V, I, st, dis, it, ok };
}

/* ---------------- Sampling: ang PWL table ng isang state ---------------- */
export const SAMPLES = [-4, -2.5, -1.2, -0.5, -0.15, -0.02, 0, 0.02, 0.15, 0.5, 1.2, 2.5, 4];

function wireCurrents(nl, els, I, out) {
  // KCL sa bawat net na may mga wire: kuryenteng ipinapasok ng mga elemento sa bawat terminal
  const inj = new Map();
  for (const e of els) {
    const i = I[e.i]; if (!i) continue;
    if (e.ka) inj.set(e.ka, (inj.get(e.ka) || 0) - i);
    if (e.kb) inj.set(e.kb, (inj.get(e.kb) || 0) + i);
  }
  for (let ni = 0; ni < nl.nNets; ni++) {
    const ws = nl.netWires[ni]; if (!ws.length) continue;
    const terms = [...new Set(ws.flatMap(wi => [nl.wires[wi].a, nl.wires[wi].b]))];
    // panloob na koneksyon ng piyesa (hal. bus) ay itinuturing na ideal: pagsamahin bilang iisang node
    const grp = new Map(); terms.forEach(k => { const pid = k.split('.')[0], p = nl.byId.get(pid); const g = p && p.type === 'bus' ? pid + '#bus' : (p && p.type === 'uno' && /^GND/.test(k.split('.')[1]) ? pid + '#gnd' : k); grp.set(k, g); });
    const nodes = [...new Set(grp.values())], m = nodes.length, ix = new Map(nodes.map((k, i) => [k, i]));
    const J = new Float64Array(m); for (const k of terms) J[ix.get(grp.get(k))] += inj.get(k) || 0;
    if (m === 1) { for (const wi of ws) out[wi] = 0; continue; }
    if (ws.length === 1) { const w = nl.wires[ws[0]]; out[ws[0]] = J[ix.get(grp.get(w.a))]; continue; }
    // Laplacian
    const L = new Float64Array(m * m);
    for (const wi of ws) { const w = nl.wires[wi], a = ix.get(grp.get(w.a)), b = ix.get(grp.get(w.b)); if (a === b) continue; const g = w.gauge === 'thick' ? 250 : 33; L[a * m + a] += g; L[b * m + b] += g; L[a * m + b] -= g; L[b * m + a] -= g; }
    for (let k = 0; k < m; k++) L[k * m + k] += 1e-9;
    L[0] += 1e3; // ground ang node 0
    const phi = gauss(L, Float64Array.from(J), m);
    for (const wi of ws) { const w = nl.wires[wi], a = ix.get(grp.get(w.a)), b = ix.get(grp.get(w.b)); out[wi] = a === b ? 0 : (w.gauge === 'thick' ? 250 : 33) * (phi[a] - phi[b]); }
  }
}

export function buildTable(nl, cfg) {
  const sys = mkSys(nl, cfg);
  const els = sys.els, n = sys.n;
  let r0 = solveSys(sys, 0);
  if (!r0.ok) { const r1 = solveSys(sys, 0, new Int8Array(els.length), new Float64Array(n)); if (r1.ok) r0 = r1; }
  const floatGates = [];
  const reach = r => {
    const adj = Array.from({ length: n }, () => []);
    for (const e of els) if (conductive(e, r.st[e.i], r.dis[e.i]) && e.a !== e.b) { adj[e.a].push(e.b); adj[e.b].push(e.a); }
    const seen = new Uint8Array(n), q = [];
    for (const e of els) if (!r.dis[e.i] && (e.ty === 'VS' || e.ty === 'LIM' || e.ty === 'SRC')) for (const x of [e.a, e.b]) if (!seen[x]) { seen[x] = 1; q.push(x); }
    while (q.length) { const u = q.pop(); for (const v of adj[u]) if (!seen[v]) { seen[v] = 1; q.push(v); } }
    return seen;
  };
  let seen = reach(r0);
  // lumulutang na gate: walang tiyak na boltahe — ang sim.js ang magbibigay ng "random" na boltahe (ingay)
  for (const e of els) if (e.ty === 'NM' && !e.noRef && !seen[e.gn]) floatGates.push(e.part);
  if (floatGates.length) {
    for (const e of els) if (e.ty === 'NM' && floatGates.includes(e.part)) e.vgForce = (cfg.floatVg && cfg.floatVg[e.part]) || 0;
    r0 = solveSys(sys, 0, new Int8Array(els.length), new Float64Array(n)); seen = reach(r0);
  }
  sys.floatNet = x => !seen[x];
  const info = { floatGates, noRefGates: els.filter(e => e.ty === 'NM' && e.noRef).map(e => e.part), l298: [], bad: 0, floatPins: {} };
  if (sys.uno) for (let pn = 2; pn <= 19; pn++) { const nd = nl.netOf(sys.uno.id + '.' + pinKey(pn)); if (!nl.wired.has(sys.uno.id + '.' + pinKey(pn)) || !seen[nd]) info.floatPins[pn] = true; }
  for (const L of sys.l298 || []) {
    const fl = []; for (const k of ['ena', 'in1', 'in2']) { const nd = L[k]; if (!sys.defined(nd, L.g, L.id) || !seen[nd]) fl.push(k.toUpperCase()); }
    const s = L.logic(r0.V);
    info.l298.push({ id: L.id, float: fl, pw: s.pw, en: s.en, i1: s.i1, i2: s.i2 });
  }
  const mot = sys.motor;
  let base = [0];
  if (mot) {
    const P = Array.from({ length: n }, (_, i) => i), f = x => { while (P[x] !== x) { P[x] = P[P[x]]; x = P[x]; } return x; };
    for (const e of els) if (e !== mot) { const a = f(e.a), b = f(e.b); if (a !== b) P[a] = b; }
    if (f(mot.a) === f(mot.b) && mot.a !== mot.b) base = SAMPLES; else info.motorOpen = true;
  }
  // sampling na may adaptive refinement: hinahanap ang mga "kink" (pagbabago ng state)
  const pts = new Map();
  pts.set(0, r0);
  const i0b = base.indexOf(0);
  let prev = r0;
  for (let k = i0b + 1; k < base.length; k++) { const r = solveSys(sys, base[k], prev.st, prev.V); pts.set(base[k], r); prev = r; if (!r.ok) { info.bad++; (info.badX = info.badX || []).push(base[k]); } }
  prev = r0;
  for (let k = i0b - 1; k >= 0; k--) { const r = solveSys(sys, base[k], prev.st, prev.V); pts.set(base[k], r); prev = r; if (!r.ok) { info.bad++; (info.badX = info.badX || []).push(base[k]); } }
  const same = (a, b) => { for (let k = 0; k < a.st.length; k++) if (a.st[k] !== b.st[k] || a.dis[k] !== b.dis[k]) return false; return true; };
  let budget = 70;
  const refine = (x0, x1, depth) => {
    const a = pts.get(x0), b = pts.get(x1);
    if (budget <= 0 || same(a, b) || x1 - x0 < Math.max(0.003, 0.01 * Math.min(Math.abs(x0), Math.abs(x1)))) return;
    const xm = (x0 + x1) / 2; budget--;
    const r = solveSys(sys, xm, a.st, a.V); if (!r.ok) { info.bad++; (info.badX = info.badX || []).push(xm); }
    pts.set(xm, r);
    refine(x0, xm, depth + 1); refine(xm, x1, depth + 1);
  };
  for (let k = 0; k + 1 < base.length; k++) refine(base[k], base[k + 1], 0);
  const xs = [...pts.keys()].sort((a, b) => a - b);
  const res = xs.map(x => pts.get(x));
  const i0 = xs.indexOf(0);
  // mga sinusubaybayang dami
  const q = {}, put = (name, k, v) => { (q[name] = q[name] || new Float64Array(xs.length))[k] = v; };
  const un = sys.unoNets;
  const ref = (() => { const b = nl.parts.find(p => p.type === 'bat12' || p.type === 'bat9'); if (b) return nl.netOf(b.id + '.N'); return un ? un.g : 0; })();
  const nw = nl.wires.length, wbuf = new Float64Array(nw);
  for (let k = 0; k < xs.length; k++) {
    const { V, I } = res[k];
    if (mot) { put('vm', k, V[mot.a] - V[mot.b]); put('vp', k, V[mot.a] - V[ref]); put('vn', k, V[mot.b] - V[ref]); }
    if (un) { put('v5', k, V[un.rail] - V[un.g]); put('vin', k, V[un.vin] - V[un.g]); }
    const partP = {}, pinI = {}, pinC = {};
    for (const e of els) {
      const i = I[e.i], p = i * (V[e.a] - V[e.b]);
      if (e.ty !== 'VS' && e.ty !== 'LIM' && e.ty !== 'CS' && e.ty !== 'SRC' && e.tag !== 'reg' && e.tag !== 'reg33') partP[e.part] = (partP[e.part] || 0) + Math.max(0, p);
      if (e.tag === 'pin' || e.tag === 'pull' || e.tag === 'deadpin') pinI[e.pin] = (pinI[e.pin] || 0) + Math.abs(i);
      if (e.tag === 'clh' || e.tag === 'cll') pinC[e.pin] = (pinC[e.pin] || 0) + Math.abs(i);
      if (e.tag === 'bat') put('ib:' + e.part, k, -i);
      if (e.tag === 'usb') put('iusb', k, -i);
      if (e.tag === 'reg' && un && e.part === sys.uno.id) { put('ireg', k, i); put('preg', k, Math.max(0, p)); }
      if (e.tag === 'reg' && !(un && e.part === sys.uno.id)) put('preg:' + e.part, k, Math.max(0, p));
      if (e.tag === 'vinrev') put('irev', k, i);
      if (e.tag === 'fuse') put('if:' + e.part, k, i);
      if (e.tag === 'shunt') put('ish:' + e.part, k, i);
      if (e.tag === 'buz') put('buz:' + e.part, k, i);
      if (e.tag === 'd' || (e.tag === 'dead' && e.ka.endsWith('.A'))) put('id:' + e.part, k, i);
      if (e.tag === 'aval' || e.tag === 'bd') put('aval:' + e.part, k, Math.max(0, p));
    }
    for (const p of nl.parts) {
      const t = x => nl.netOf(p.id + '.' + x);
      if (['mosfet', 'npn', 'diode', 'res', 'l298n', 'buzzer', 'acs712'].includes(p.type)) put('P:' + p.id, k, partP[p.id] || 0);
      if (p.type === 'mosfet') { const ch = els.find(e => e.part === p.id && e.ty === 'NM'); put('vgs:' + p.id, k, ch && ch.vgForce !== undefined ? ch.vgForce : V[t('G')] - V[t('S')]); put('vds:' + p.id, k, V[t('D')] - V[t('S')]); }
      if (p.type === 'npn') put('vce:' + p.id, k, V[t('C')] - V[t('E')]);
      if (p.type === 'capE') put('vc:' + p.id, k, V[t('P')] - V[t('N')]);
      if (p.type === 'capC') put('vc:' + p.id, k, V[t('1')] - V[t('2')]);
      if (['rtc', 'lcd', 'hx711', 'sonar', 'acs712'].includes(p.type)) put('vcc:' + p.id, k, V[t('VCC')] - V[t('GND')]);
      if (p.type === 'l298n') { put('vs:' + p.id, k, V[t('VS')] - V[t('GND')]); put('v5:' + p.id, k, V[t('V5')] - V[t('GND')]); }
      if (p.type === 'res') put('ir:' + p.id, k, Math.abs((V[t('1')] - V[t('2')]) / (p.ohms || 220)));
    }
    if (un) for (let pn = 2; pn <= 19; pn++) {
      const key = sys.uno.id + '.' + pinKey(pn); if (!nl.wired.has(key)) continue;
      put('pv' + pn, k, V[nl.netOf(key)] - V[un.g]); put('pi' + pn, k, pinI[pn] || 0); put('pc' + pn, k, pinC[pn] || 0);
    }
    wireCurrents(nl, els, I, wbuf);
    for (const wi of nl.live) put('iw' + wi, k, wbuf[wi]);
    for (let x = 0; x < nl.nNets; x++) put('n' + x, k, V[x] - V[ref]); // para sa multimeter
  }
  info.floatNets = []; for (let x = 0; x < nl.nNets; x++) if (!seen[x]) info.floatNets.push(x);
  if (q.vm) for (let k = 1; k < xs.length; k++) if (q.vm[k] > q.vm[k - 1]) q.vm[k] = q.vm[k - 1];
  info.short = Object.keys(q).some(k => k.startsWith('ib:') && Math.abs(q[k][i0]) > 15);
  return { xs: Float64Array.from(xs), q, info, sys, n: xs.length, i0, r0 };
}

function conductive(e, s, dis) {
  if (dis) return false;
  switch (e.ty) {
    case 'R': return e.g > 1e-6;
    case 'VS': case 'LIM': case 'SRC': return true;
    case 'D': case 'REG': case 'NM': case 'QCE': return s !== 0;
  }
  return false;
}

/* ---------------- PWL helpers ---------------- */
export function seg(xs, x) { // index k na ang x ay nasa [xs[k], xs[k+1]] (may extrapolation)
  const n = xs.length; if (n < 2) return 0;
  if (x <= xs[1]) return 0; if (x >= xs[n - 2]) return n - 2;
  let lo = 1, hi = n - 2; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  return lo;
}
export function at(T, name, i) {
  const y = T.q[name]; if (!y) return 0; if (T.n < 2) return y[0];
  const k = seg(T.xs, i), x0 = T.xs[k], x1 = T.xs[k + 1];
  return y[k] + (y[k + 1] - y[k]) * (i - x0) / (x1 - x0);
}
