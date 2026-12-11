/* circuit.js — Mga parte, pagguhit (SVG), at electrical solver (nodal analysis) ng simulator. */
(function (G) {
  'use strict';

  /* ===== Arduino Uno (patayo) ===== */
  const RP = ['GNDT', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'];
  const RY = [92, 118, 144, 170, 196, 222, 248, 286, 312, 338, 364, 390, 416, 442, 468];
  const LP = ['3V3', '5V', 'GND', 'GND2', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  const LY = [178, 204, 230, 256, 282, 328, 354, 380, 406, 432, 458];
  const RLAB = ['GND', '13', '12', '~11', '~10', '~9', '8', '7', '~6', '~5', '4', '~3', '2', 'TX 1', 'RX 0'];
  const LLAB = ['3.3V', '5V', 'GND', 'GND', 'Vin', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  const BOARD_T = {};
  RP.forEach((p, i) => BOARD_T[p] = { x: 184, y: RY[i], label: RLAB[i] });
  LP.forEach((p, i) => BOARD_T[p] = { x: 26, y: LY[i], label: LLAB[i] });
  const PWM = new Set([3, 5, 6, 9, 10, 11]);
  const pinTerm = n => n >= 14 ? 'A' + (n - 14) : 'D' + n;
  const PIN_NICE = t => t === 'GNDT' || t === 'GND2' ? 'GND' : t === '3V3' ? '3.3V' : t.startsWith('D') ? 'pin ' + t.slice(1) : t;

  /* ===== Mga parte ===== */
  const PARTS = {
    led: { name: 'LED', terms: { A: [-10, 34, '+'], K: [10, 34, '−'] } },
    resistor: { name: 'Resistor', terms: { 1: [-38, 0, ''], 2: [38, 0, ''] } },
    button: { name: 'Pushbutton', terms: { 1: [-26, 16, ''], 2: [26, 16, ''] } },
    pot: { name: 'Potentiometer', terms: { 1: [-26, 34, '1'], W: [0, 34, 'W'], 2: [26, 34, '2'] } },
    ldr: { name: 'Photoresistor', terms: { 1: [-13, 32, ''], 2: [13, 32, ''] } },
    tmp36: { name: 'TMP36', terms: { VS: [-24, 34, '+V'], OUT: [0, 34, 'OUT'], GND: [24, 34, 'GND'] } },
    rgb: { name: 'RGB LED', terms: { R: [-36, 38, 'R'], COM: [-12, 38, '+'], G: [12, 38, 'G'], B: [36, 38, 'B'] } },
    npn: { name: 'NPN Transistor', terms: { E: [-24, 34, 'E'], B: [0, 34, 'B'], C: [24, 34, 'C'] } },
    diode: { name: 'Diode', terms: { A: [-38, 0, 'A'], K: [38, 0, 'K'] } },
    motor: { name: 'DC Motor', terms: { 1: [-17, 40, '1'], 2: [17, 40, '2'] } },
    battery: { name: '9V Battery', terms: { P: [-14, -44, '+'], N: [14, -44, '−'] } },
    hbridge: { name: 'H-Bridge', terms: { EN: [-39, -40, 'EN'], IN1: [-13, -40, 'IN1'], IN2: [13, -40, 'IN2'], VCC1: [39, -40, 'V1'],
      OUT1: [-39, 40, 'OUT1'], OUT2: [-13, 40, 'OUT2'], GND: [13, 40, 'GND'], VCC2: [39, 40, 'V2'] } }
  };
  const LED_COL = { red: ['#e53935', 1.9, 'pula'], green: ['#2ecc40', 2.1, 'berde'], blue: ['#2f7bff', 3.0, 'asul'], yellow: ['#ffd400', 2.0, 'dilaw'], white: ['#f4f8ff', 3.0, 'puti'] };
  const ohmTxt = r => r >= 1000 ? (r / 1000) + 'kΩ' : r + 'Ω';
  function partLabel(c) {
    if (c.type === 'resistor') return ohmTxt(c.ohms || 220);
    if (c.type === 'led') return 'LED ' + LED_COL[c.color || 'red'][2];
    return PARTS[c.type].name;
  }
  function termPos(circ, key) {
    const [cid, t] = key.split('.');
    if (cid === 'uno') { const b = BOARD_T[t]; return b ? { x: b.x, y: b.y } : null; }
    const c = circ.comps.find(c => c.id === cid); if (!c) return null;
    const d = PARTS[c.type].terms[t]; if (!d) return null;
    return { x: c.x + d[0], y: c.y + d[1] };
  }
  function termName(circ, key) {
    const [cid, t] = key.split('.');
    if (cid === 'uno') return 'Arduino ' + (BOARD_T[t] ? BOARD_T[t].label.replace('~', '') : t);
    const c = circ.comps.find(c => c.id === cid); if (!c) return key;
    const d = PARTS[c.type].terms[t]; const nm = { A: 'anode +', K: 'cathode −', W: 'gitna/wiper', P: '+', N: '−', COM: 'common +' }[t] || (d && d[2]) || t;
    return partLabel(c) + ' (' + nm + ')';
  }
  function allTerms(circ) {
    const list = Object.keys(BOARD_T).map(t => ({ key: 'uno.' + t, ...BOARD_T[t] }));
    for (const c of circ.comps) for (const t in PARTS[c.type].terms) { const p = PARTS[c.type].terms[t]; list.push({ key: c.id + '.' + t, x: c.x + p[0], y: c.y + p[1] }); }
    return list;
  }

  /* ===== Nets ===== */
  function buildNets(circ) {
    const parent = new Map();
    const find = k => { if (!parent.has(k)) parent.set(k, k); let r = k; while (parent.get(r) !== r) r = parent.get(r); parent.set(k, r); return r; };
    const union = (a, b) => { const x = find(a), y = find(b); if (x !== y) parent.set(x, y); };
    for (const t in BOARD_T) find('uno.' + t);
    for (const c of circ.comps) for (const t in PARTS[c.type].terms) find(c.id + '.' + t);
    union('uno.GND', 'uno.GND2'); union('uno.GND', 'uno.GNDT');
    for (const w of circ.wires) if (parent.has(w.a) && parent.has(w.b)) union(w.a, w.b);
    const idx = new Map(); const members = [];
    const g = find('uno.GND'); idx.set(g, 0); members.push([]);
    for (const k of parent.keys()) { const r = find(k); if (!idx.has(r)) { idx.set(r, members.length); members.push([]); } members[idx.get(r)].push(k); }
    const netOf = k => idx.get(find(k));
    const has = (net, key) => members[net].includes(key);
    return { netOf, members, count: members.length, has, wired: k => circ.wires.some(w => w.a === k || w.b === k) };
  }

  /* ===== Solver ===== */
  function gauss(A, b) {
    const n = b.length;
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-18) continue;
      [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; if (!f) continue; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]; x[r] = Math.abs(A[r][r]) < 1e-18 ? 0 : s / A[r][r]; }
    return x;
  }
  const ldrOhms = light => Math.pow(10, Math.log10(200000) - light * (Math.log10(200000) - Math.log10(1000)));

  // env: { pin(i) -> {mode:'OUTPUT'|'INPUT'|'INPUT_PULLUP', duty:0..1}, btn(id)->bool, pot(id)->0..1, light, temp, burnt:Set }
  function solve(circ, nets, env) {
    const N = nets.count; const net = k => nets.netOf(k);
    const comps = circ.comps;
    // structural flags
    const isG = n => n === 0;
    const hasSupply = (n) => ['uno.5V', 'uno.3V3', 'uno.VIN'].some(k => nets.netOf(k) === n);
    // PWM segments
    const pins = []; for (let i = 0; i < 20; i++) pins.push(env.pin(i));
    const duties = [...new Set(pins.filter(p => p.mode === 'OUTPUT' && p.duty > 0 && p.duty < 1).map(p => p.duty))].sort((a, b) => a - b);
    const bps = [0, ...duties, 1];
    const segs = []; for (let i = 0; i < bps.length - 1; i++) if (bps[i + 1] - bps[i] > 1e-9) segs.push({ s: bps[i], w: bps[i + 1] - bps[i] });
    if (!segs.length) segs.push({ s: 0, w: 1 });
    const acc = { V: new Array(N).fill(0), I: {}, Ipk: {}, extra: {} };
    let prevState = null;
    for (const seg of segs) {
      const r = solveOne(seg.s);
      for (let n = 0; n < N; n++) acc.V[n] += r.V[n] * seg.w;
      for (const k in r.I) { acc.I[k] = (acc.I[k] || 0) + r.I[k] * seg.w; acc.Ipk[k] = Math.max(acc.Ipk[k] || 0, Math.abs(r.I[k])); }
      for (const k in r.extra) acc.extra[k] = r.extra[k];
      prevState = r.st;
    }
    acc.segs = segs.length;
    return acc;

    function solveOne(phase) {
      const st = Object.assign({}, prevState || {});
      let V = new Array(N).fill(0); let elems;
      for (let it = 0; it < 40; it++) {
        elems = [];
        const R = (id, a, b, ohm) => elems.push({ id, a, b, g: 1 / Math.max(ohm, 1e-3), vs: 0 });
        const S = (id, a, b, v, r) => elems.push({ id, a, b, g: 1 / r, vs: v, src: true });
        const D = (id, a, b, vf, ron) => { const on = st[id] === undefined ? (V[a] - V[b] > vf) : st[id]; elems.push({ id, a, b, g: on ? 1 / ron : 1e-9, vs: on ? vf : 0, diode: vf, on }); };
        // board power
        S('sup5', net('uno.5V'), 0, 5, 0.05); S('sup33', net('uno.3V3'), 0, 3.3, 0.5); S('supVin', net('uno.VIN'), 0, 4.5, 1);
        for (let i = 0; i < 20; i++) {
          const p = pins[i], n = net('uno.' + pinTerm(i)); if (n === undefined) continue;
          if (p.mode === 'OUTPUT') S('pin' + i, n, 0, phase < p.duty ? 5 : 0, 25);
          else if (p.mode === 'INPUT_PULLUP') S('pin' + i, n, 0, 5, 35000);
        }
        for (const c of comps) {
          const t = k => net(c.id + '.' + k);
          switch (c.type) {
            case 'resistor': R(c.id, t(1), t(2), c.ohms || 220); break;
            case 'led': if (!env.burnt.has(c.id)) D(c.id, t('A'), t('K'), LED_COL[c.color || 'red'][1], 15); break;
            case 'rgb': if (!env.burnt.has(c.id)) { D(c.id + ':R', t('COM'), t('R'), 1.9, 15); D(c.id + ':G', t('COM'), t('G'), 2.8, 15); D(c.id + ':B', t('COM'), t('B'), 2.9, 15); } break;
            case 'button': if (env.btn(c.id)) R(c.id, t(1), t(2), 0.05); break;
            case 'pot': { const p = Math.min(1, Math.max(0, env.pot(c.id))), Rt = c.ohms || 10000; R(c.id + ':a', t(1), t('W'), Math.max(1, (1 - p) * Rt)); R(c.id + ':b', t('W'), t(2), Math.max(1, p * Rt)); break; }
            case 'ldr': R(c.id, t(1), t(2), ldrOhms(env.light)); break;
            case 'motor': R(c.id, t(1), t(2), 15); break;
            case 'battery': S(c.id, t('P'), t('N'), 9, 1); break;
            case 'diode': if (!env.burnt.has(c.id)) D(c.id, t('A'), t('K'), 0.7, 0.1); break;
            case 'tmp36': {
              const vs = t('VS'), gn = t('GND');
              if (hasSupply(vs) && isG(gn)) S(c.id, t('OUT'), gn, Math.min(1.75, Math.max(0.1, (env.temp + 50) / 100)), 200);
              break;
            }
            case 'npn': {
              D(c.id + ':be', t('B'), t('E'), 0.65, 20);
              const ib = st[c.id + ':ib'] || 0; const s = Math.min(1, Math.max(0, ib / 0.002));
              elems.push({ id: c.id + ':ce', a: t('C'), b: t('E'), g: 1e-9 + 8 * s, vs: 0 }); break;
            }
            case 'hbridge': {
              const gnd = t('GND'), v = n => V[n] - V[gnd];
              const powered = v(t('VCC1')) > 4 || (st[c.id + ':p'] === undefined && hasSupply(t('VCC1')) && isG(gnd));
              const en = v(t('EN')) > 2.3, v2 = Math.max(0, v(t('VCC2')));
              if (powered && en) {
                S(c.id + ':o1', t('OUT1'), gnd, v(t('IN1')) > 2.3 ? v2 : 0, 1.5);
                S(c.id + ':o2', t('OUT2'), gnd, v(t('IN2')) > 2.3 ? v2 : 0, 1.5);
              }
              if (v2 > 0.1) R(c.id + ':q', t('VCC2'), gnd, 2000);
              st[c.id + ':p'] = powered;
              break;
            }
          }
        }
        // solve
        const n = N - 1; const A = Array.from({ length: n }, () => new Array(n).fill(0)); const b = new Array(n).fill(0);
        const sg = (a, bb, g) => { if (a) A[a - 1][a - 1] += g; if (bb) A[bb - 1][bb - 1] += g; if (a && bb) { A[a - 1][bb - 1] -= g; A[bb - 1][a - 1] -= g; } };
        const sj = (a, bb, i) => { if (a) b[a - 1] += i; if (bb) b[bb - 1] -= i; };
        for (let k = 0; k < n; k++) A[k][k] += 1e-12;
        for (const e of elems) { if (e.a === e.b) continue; sg(e.a, e.b, e.g); if (e.vs) sj(e.a, e.b, e.g * e.vs); }
        const x = gauss(A, b); const nv = [0, ...x];
        // update nonlinear states
        let changed = false;
        for (const e of elems) {
          if (e.diode !== undefined) {
            const vd = nv[e.a] - nv[e.b];
            const on = e.on ? vd > e.diode - 1e-4 : vd > e.diode + 1e-4;
            if (on !== e.on) { st[e.id] = on; changed = true; } else st[e.id] = on;
          }
        }
        for (const c of comps) if (c.type === 'npn') {
          const be = elems.find(e => e.id === c.id + ':be');
          const ib = be ? Math.max(0, be.g * (nv[be.a] - nv[be.b] - be.vs)) : 0;
          if (Math.abs(ib - (st[c.id + ':ib'] || 0)) > 1e-5) { st[c.id + ':ib'] = (st[c.id + ':ib'] || 0) * 0.3 + ib * 0.7; changed = true; }
        }
        const maxdv = Math.max(...nv.map((vv, i) => Math.abs(vv - V[i])));
        V = nv;
        if (!changed && maxdv < 1e-3 && it > 0) break;
      }
      const I = {}, extra = {};
      for (const e of elems) I[e.id] = (I[e.id] || 0) + e.g * (V[e.a] - V[e.b] - e.vs);
      for (const c of comps) if (c.type === 'npn') extra[c.id + ':ib'] = st[c.id + ':ib'] || 0;
      // floating detection: BFS mula sa mga source sa conductive elements
      const adj = Array.from({ length: N }, () => []);
      for (const e of elems) if (e.g > 1e-6 && e.a !== e.b) { adj[e.a].push(e.b); adj[e.b].push(e.a); }
      const seen = new Array(N).fill(false); const q = [0]; seen[0] = true;
      for (const e of elems) if (e.src && !seen[e.a]) { seen[e.a] = true; q.push(e.a); }
      while (q.length) { const u = q.pop(); for (const v of adj[u]) if (!seen[v]) { seen[v] = true; q.push(v); } }
      extra.floating = seen.map(s => !s);
      return { V, I, extra, st };
    }
  }

  /* ===== Pagsusuri ng resulta (para sa display at diagnostics) ===== */
  function analyze(circ, nets, res) {
    const out = { leds: {}, motors: {}, pinI: {}, short: false, V: k => res.V[nets.netOf(k)], floating: k => !!res.extra.floating && res.extra.floating[nets.netOf(k)] };
    for (const c of circ.comps) {
      if (c.type === 'led') { const i = res.I[c.id] || 0; out.leds[c.id] = { b: Math.max(0, i) / 0.0125, i, pk: res.Ipk[c.id] || 0 }; }
      if (c.type === 'rgb') {
        const ch = ['R', 'G', 'B'].map(k => Math.max(0, res.I[c.id + ':' + k] || 0) / 0.0125);
        out.leds[c.id] = { rgb: ch, b: Math.max(...ch), pk: Math.max(...['R', 'G', 'B'].map(k => res.Ipk[c.id + ':' + k] || 0)) };
      }
      if (c.type === 'motor') out.motors[c.id] = Math.max(-1, Math.min(1, (res.I[c.id] || 0) / 0.5));
    }
    for (let i = 0; i < 20; i++) if (res.I['pin' + i] !== undefined) out.pinI[i] = { avg: Math.abs(res.I['pin' + i]), pk: res.Ipk['pin' + i] };
    out.supply = Math.abs(res.I.sup5 || 0) + Math.abs(res.I.sup33 || 0);
    out.short = (res.Ipk.sup5 || 0) > 1.5 || (res.Ipk.sup33 || 0) > 1;
    out.I = res.I; out.Ipk = res.Ipk; out.extra = res.extra;
    return out;
  }

  /* Diagnostics: mga paliwanag sa Tagalog kung ano ang mali sa circuit */
  function diagnose(circ, nets, an, ctx) {
    const msgs = []; const add = (lvl, id, msg) => { if (!msgs.some(m => m.id === id)) msgs.push({ lvl, id, msg }); };
    const N = k => nets.netOf(k); const G0 = k => N(k) === 0;
    const supplyNet = n => ['uno.5V', 'uno.3V3', 'uno.VIN'].some(k => N(k) === n);
    const pinsInNet = n => { const r = []; for (let i = 0; i < 20; i++) if (N('uno.' + pinTerm(i)) === n) r.push(i); return r; };
    const lonely = k => nets.members[N(k)].length === 1;
    if (an.short) add('err', 'short', 'SHORT CIRCUIT! Direktang nakakonekta ang 5V (o 3.3V) sa GND. Sa totoong buhay, iinit ang board at puwedeng masira ang USB port mo. Tanggalin ang wire na nagdudugtong sa kanila.');
    for (const c of circ.comps) {
      const nm = partLabel(c); const t = k => c.id + '.' + k;
      if (c.type === 'led' || c.type === 'rgb') {
        if (ctx.burnt.has(c.id)) { add('err', 'burn' + c.id, 'Nasunog ang ' + nm + '! Walang resistor (o masyadong maliit) kaya sobrang lakas ng kuryente ang dumaan. Laging maglagay ng 220Ω resistor sa LED.'); continue; }
      }
      if (c.type === 'led') {
        const a = an.V(t('A')), k = an.V(t('K')), L = an.leds[c.id];
        if (lonely(t('A')) && lonely(t('K'))) continue;
        if (lonely(t('A')) || lonely(t('K'))) add('warn', 'open' + c.id, 'Ang ' + nm + ' ay may paa na walang koneksyon (' + (lonely(t('A')) ? 'ang mahabang paa, +' : 'ang maikling paa, −') + '). Kailangan ng buong "bilog" (circuit): mula sa pin → LED → pabalik sa GND.');
        else if (k - a > 0.8) add('err', 'rev' + c.id, 'Baliktad ang ' + nm + '! Ang mahabang paa (+, anode) ay dapat nakaharap sa pin/5V, at ang maikling paa (−, cathode) sa GND. Ang LED ay parang one-way na kalsada.');
        else if (L && L.b < 0.05 && L.b > 0.001) add('warn', 'dim' + c.id, 'Sobrang lamlam ng ' + nm + '. Baka masyadong malaki ang resistor (hal. 10kΩ). Subukan ang 220Ω.');
        if (L && L.pk > 0.025 && !ctx.burnt.has(c.id)) add('warn', 'hot' + c.id, 'Mainit ang ' + nm + ' — malapit nang masunog (' + Math.round(L.pk * 1000) + ' mA). Gumamit ng mas malaking resistor.');
      }
      if (c.type === 'motor') {
        for (const k of ['1', '2']) { const ps = pinsInNet(N(t(k))); if (ps.length) add('err', 'motorpin' + c.id, 'Nakakabit ang motor DIREKTA sa pin ' + ps[0] + '. Ang motor ay kumukuha ng daan-daang mA, pero hanggang 40 mA lang ang kaya ng isang pin! Gumamit ng transistor bilang "switch".'); }
        const npn = circ.comps.find(q => q.type === 'npn' && (N(q.id + '.C') === N(t('1')) || N(q.id + '.C') === N(t('2'))));
        if (npn) {
          const hasD = circ.comps.some(d => d.type === 'diode' && ((N(d.id + '.A') === N(t('1')) && N(d.id + '.K') === N(t('2'))) || (N(d.id + '.A') === N(t('2')) && N(d.id + '.K') === N(t('1')))));
          if (!hasD) add('warn', 'flyback' + c.id, 'Walang protection (flyback) diode sa motor. Kapag pinatay ang motor, may biglang "spike" ng boltahe na puwedeng sumira sa transistor. Ikabit ang diode: guhit (K) sa + ng battery, A sa collector.');
        }
      }
      if (c.type === 'diode' && ctx.burnt.has(c.id)) add('err', 'dburn' + c.id, 'Nasunog ang diode! Baliktad ang pagkakakabit kaya nag-short ito sa battery. Ang guhit (K) ay dapat nakaharap sa + ng battery.');
      if (c.type === 'battery') {
        if (!lonely(t('P')) && !G0(t('N'))) add('warn', 'cg' + c.id, 'Hindi nakakabit ang − ng battery sa GND ng Arduino. Kailangan ng "common ground" para iisa ang batayan (0V) ng lahat.');
        if (N(t('P')) === N(t('N'))) add('err', 'bshort', 'Naka-short ang battery (+ at − magkadugtong)! Mabilis itong iinit at mauubos.');
        if (pinsInNet(N(t('P'))).length || N(t('P')) === N('uno.5V')) add('err', 'b9v', 'Nakakabit ang 9V ng battery sa pin o 5V ng Arduino! Masisira ang Arduino — 5V lang ang kaya ng mga pin.');
      }
      if (c.type === 'npn') {
        const ib = an.extra[c.id + ':ib'] || 0;
        if (ib > 0.02) add('err', 'base' + c.id, 'Walang resistor sa Base ng transistor! Sobrang kuryente mula sa pin (' + Math.round(ib * 1000) + ' mA). Maglagay ng 1kΩ resistor sa pagitan ng pin at Base.');
        if (!lonely(t('E')) && !G0(t('E'))) add('warn', 'emit' + c.id, 'Ang Emitter (E) ng NPN transistor ay dapat nakakabit sa GND.');
      }
      if (c.type === 'tmp36') {
        if (G0(t('VS')) && supplyNet(N(t('GND')))) add('err', 'tmprev', 'Baliktad ang TMP36! Sa totoong buhay, iinit ito nang sobra at mapapaso ka. Ang +V ay sa 5V, ang GND ay sa GND (tingnan ang patag na mukha).');
        else if (!lonely(t('OUT')) && (!supplyNet(N(t('VS'))) || !G0(t('GND')))) add('warn', 'tmppow', 'Walang kuryente ang TMP36. Ikabit ang +V sa 5V at GND sa GND.');
      }
      if (c.type === 'hbridge') {
        if (!lonely(t('OUT1')) && !supplyNet(N(t('VCC1')))) add('warn', 'hbv1', 'Ang V1 (VCC1) ng H-bridge ay kailangang nakakabit sa 5V — ito ang kuryente ng "utak" ng chip.');
        if (!lonely(t('OUT1')) && !G0(t('GND'))) add('warn', 'hbg', 'Ang GND ng H-bridge ay kailangang nakakabit sa GND.');
        if (!lonely(t('OUT1')) && !circ.comps.some(b => b.type === 'battery' && N(b.id + '.P') === N(t('VCC2')))) add('warn', 'hbv2', 'Ang V2 (VCC2) ng H-bridge ay para sa motor — ikabit ito sa + ng 9V battery.');
      }
    }
    for (let i = 0; i < 20; i++) {
      const pi = an.pinI[i]; if (pi && pi.pk > 0.045) add('err', 'pinI' + i, 'Sobra ang kuryente sa pin ' + (i >= 14 ? 'A' + (i - 14) : i) + ' (' + Math.round(pi.pk * 1000) + ' mA)! Hanggang 40 mA lang ang kaya. Baka may short o kulang ng resistor.');
    }
    // floating inputs na binabasa ng code
    for (const i of ctx.readPins || []) {
      const k = 'uno.' + pinTerm(i); const mode = ctx.mode(i);
      if (mode === 'OUTPUT' || mode === 'INPUT_PULLUP') continue;
      if (an.floating(k)) add('warn', 'float' + i, 'Ang pin ' + (i >= 14 ? 'A' + (i - 14) : i) + ' ay "floating" (lumulutang) — hindi siguradong HIGH o LOW kaya random ang nababasa. Kailangan ng pull-down resistor (10kΩ papuntang GND).');
    }
    for (const i of ctx.writePins || []) {
      if (ctx.mode(i) === 'OUTPUT') continue;
      if (!nets.wired('uno.' + pinTerm(i)) && i !== 13) continue;
      add('warn', 'pm' + i, 'Gumamit ka ng digitalWrite sa pin ' + i + ' pero walang pinMode(' + i + ', OUTPUT) sa setup(). Kaya mahina/malamlam lang ang output (pull-up lang ang naka-on).');
    }
    for (const i of ctx.anaWritePins || []) if (!PWM.has(i)) add('warn', 'pwm' + i, 'Ang pin ' + i + ' ay walang ~ kaya hindi ito PWM. Ang analogWrite dito ay ON o OFF lang (walang dimming). Gamitin ang 3, 5, 6, 9, 10, o 11.');
    return msgs;
  }

  /* ===== Pagguhit ===== */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function boardSVG(hot) {
    let s = '<g id="uno">';
    s += '<rect x="22" y="14" width="42" height="44" rx="4" fill="#1d1d1f"/><rect x="30" y="20" width="26" height="30" rx="13" fill="#38383c"/>';
    s += '<rect x="12" y="28" width="186" height="472" rx="14" fill="var(--pcb)" stroke="var(--pcb-edge)" stroke-width="2"/>';
    s += '<rect x="110" y="12" width="60" height="52" rx="3" fill="url(#metal)" stroke="#8a9196"/>';
    s += '<circle cx="86" cy="52" r="9" fill="#d9d9d9" stroke="#888"/><circle cx="86" cy="52" r="5" fill="#b33"/>';
    s += '<rect x="40" y="76" width="22" height="22" fill="#1b1b1b" rx="2"/>';
    s += '<rect x="86" y="246" width="14" height="30" rx="7" fill="url(#metal)" stroke="#777"/>';
    s += '<rect x="78" y="300" width="56" height="168" rx="3" fill="#202124"/><text x="106" y="384" class="chip" transform="rotate(-90 106 384)">ATMEGA328P</text>';
    for (let i = 0; i < 14; i++) { s += '<rect x="72" y="' + (304 + i * 11.6) + '" width="6" height="5" fill="#c0c4c8"/><rect x="134" y="' + (304 + i * 11.6) + '" width="6" height="5" fill="#c0c4c8"/>'; }
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) s += '<circle cx="' + (118 + c * 10) + '" cy="' + (474 + r * 9) + '" r="2.6" fill="#d4af37"/>';
    s += '<text x="106" y="204" class="logo" transform="rotate(-90 106 204)">UNO</text><text x="134" y="204" class="logo2" transform="rotate(-90 134 204)">ARDUINO</text>';
    s += '<rect x="168" y="80" width="26" height="174" rx="3" fill="#151515"/><rect x="168" y="274" width="26" height="206" rx="3" fill="#151515"/>';
    s += '<rect x="16" y="166" width="26" height="128" rx="3" fill="#151515"/><rect x="16" y="316" width="26" height="154" rx="3" fill="#151515"/>';
    for (const k in BOARD_T) {
      const b = BOARD_T[k], right = b.x > 100;
      s += '<rect x="' + (b.x - 7) + '" y="' + (b.y - 7) + '" width="14" height="14" rx="2" fill="#000"/><circle cx="' + b.x + '" cy="' + b.y + '" r="3.2" fill="#555"/>';
      s += '<text x="' + (right ? b.x - 18 : b.x + 18) + '" y="' + (b.y + 4) + '" class="pl" text-anchor="' + (right ? 'end' : 'start') + '">' + b.label + '</text>';
    }
    s += '<text x="166" y="75" class="grp">DIGITAL ~PWM</text><text x="29" y="161" class="grp">POWER</text><text x="29" y="311" class="grp">ANALOG</text>';
    s += '<g id="bled"><circle id="ledL" cx="76" cy="114" r="4.5" fill="#5a3b00"/><text x="76" y="129" class="tiny" text-anchor="middle">L</text>';
    s += '<circle id="ledTX" cx="96" cy="114" r="4" fill="#3d3a00"/><text x="96" y="129" class="tiny" text-anchor="middle">TX</text>';
    s += '<circle id="ledRX" cx="116" cy="114" r="4" fill="#3d3a00"/><text x="116" y="129" class="tiny" text-anchor="middle">RX</text>';
    s += '<circle id="ledON" cx="136" cy="114" r="4" fill="#2ecc40"/><text x="136" y="129" class="tiny" text-anchor="middle">ON</text></g>';
    if (hot) s += hot;
    return s + '</g>';
  }

  function compSVG(c, sel) {
    const P = PARTS[c.type]; let s = '<g class="comp" data-id="' + c.id + '" transform="translate(' + c.x + ' ' + c.y + ')">';
    for (const k in P.terms) { const [x, y] = P.terms[k]; s += '<line x1="' + x * 0.6 + '" y1="' + (Math.abs(y) < 5 ? 0 : y * 0.35) + '" x2="' + x + '" y2="' + y + '" class="leg"/>'; }
    switch (c.type) {
      case 'led': { const col = LED_COL[c.color || 'red'][0];
        s += '<circle class="glow" cx="0" cy="-2" r="30" fill="' + col + '" opacity="0" filter="url(#blur)"/>';
        s += '<path d="M-14 12 L-14 -4 A14 14 0 0 1 14 -4 L14 12 Z" fill="' + col + '" fill-opacity=".45" stroke="' + col + '" class="body"/><rect x="-17" y="10" width="34" height="5" rx="2" fill="' + col + '" fill-opacity=".6"/>';
        s += '<path class="burnt" d="M-14 12 L-14 -4 A14 14 0 0 1 14 -4 L14 12 Z" fill="#222" opacity="0"/>'; break; }
      case 'resistor': {
        const bands = { 220: ['#d32f2f', '#d32f2f', '#5d4037'], 1000: ['#5d4037', '#111', '#d32f2f'], 10000: ['#5d4037', '#111', '#ff8f00'] }[c.ohms || 220] || ['#777', '#777', '#777'];
        s += '<rect x="-22" y="-8" width="44" height="16" rx="7" fill="#e9cf9f" stroke="#b39463" class="body"/>';
        bands.forEach((b, i) => s += '<rect x="' + (-14 + i * 8) + '" y="-8" width="4" height="16" fill="' + b + '"/>');
        s += '<rect x="12" y="-8" width="4" height="16" fill="#c9a227"/>'; break; }
      case 'button':
        s += '<rect x="-22" y="-20" width="44" height="34" rx="4" fill="#2d2f33" class="body"/><circle class="cap" cx="0" cy="-3" r="11" fill="#e0e0e0" stroke="#999"/>'; break;
      case 'pot': { s += '<circle cx="0" cy="0" r="22" fill="#2a6fdb" class="body"/><circle cx="0" cy="0" r="13" fill="#e8eef7" stroke="#94a3b8"/>';
        s += '<line class="knob" x1="0" y1="0" x2="0" y2="-12" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>'; break; }
      case 'ldr': s += '<circle cx="0" cy="0" r="14" fill="#f4e3c1" stroke="#a88a52" class="body"/><path d="M-8 -6 h16 M-8 -2 h16 M-8 2 h16 M-8 6 h16" stroke="#c0392b" stroke-width="1.6"/>'; break;
      case 'tmp36': case 'npn':
        s += '<path d="M-20 14 L-20 -6 A20 20 0 0 1 20 -6 L20 14 Z" fill="#1f1f1f" class="body"/><text x="0" y="8" class="cl" fill="#ddd">' + (c.type === 'npn' ? 'NPN' : 'TMP36') + '</text>'; break;
      case 'rgb':
        s += '<circle class="glow" cx="0" cy="-2" r="32" fill="#fff" opacity="0" filter="url(#blur)"/>';
        s += '<path d="M-17 14 L-17 -4 A17 17 0 0 1 17 -4 L17 14 Z" fill="#f2f2f2" fill-opacity=".55" stroke="#bbb" class="body"/><path class="burnt" d="M-17 14 L-17 -4 A17 17 0 0 1 17 -4 L17 14 Z" fill="#222" opacity="0"/>'; break;
      case 'diode': s += '<rect x="-20" y="-7" width="40" height="14" rx="3" fill="#1c1c1c" class="body"/><rect x="11" y="-7" width="5" height="14" fill="#d8d8d8"/>'; break;
      case 'motor':
        s += '<circle cx="0" cy="0" r="28" fill="url(#metal)" stroke="#6b7280" class="body"/><circle cx="0" cy="0" r="9" fill="#374151"/>';
        s += '<g class="rotor"><rect x="-2" y="-24" width="4" height="20" rx="2" fill="#f59e0b"/><rect x="-2" y="4" width="4" height="20" rx="2" fill="#f59e0b"/></g>'; break;
      case 'battery':
        s += '<rect x="-26" y="-36" width="52" height="74" rx="5" fill="#1f2937" class="body"/><rect x="-26" y="2" width="52" height="36" rx="5" fill="#f59e0b"/><text x="0" y="26" class="cl" fill="#1f2937">9V</text>';
        s += '<circle cx="-14" cy="-40" r="5" fill="#cbd5e1"/><rect x="9" y="-45" width="10" height="9" fill="#cbd5e1"/>'; break;
      case 'hbridge':
        s += '<rect x="-54" y="-24" width="108" height="48" rx="4" fill="#1f1f1f" class="body"/><circle cx="-46" cy="0" r="4" fill="#333"/><text x="0" y="5" class="cl" fill="#ddd">L293D</text>'; break;
    }
    for (const k in P.terms) { const [x, y, lab] = P.terms[k]; if (lab) s += '<text x="' + x + '" y="' + (y + (y < 0 ? -10 : 17)) + '" class="tl">' + lab + '</text>'; }
    const ly = { battery: 54, hbridge: -54, pot: -30, motor: -36, rgb: -28, led: -24, resistor: -14, button: -26, ldr: -20, tmp36: -14, npn: -14, diode: -12 }[c.type];
    if (c.type !== 'hbridge') s += '<text x="0" y="' + ly + '" class="cname">' + esc(c.label || partLabel(c)) + '</text>';
    if (sel) s += '<rect x="-44" y="-44" width="88" height="96" rx="10" class="selbox"/>';
    return s + '</g>';
  }

  function wirePath(p, q) {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); const sag = Math.min(60, 14 + d * 0.18);
    return 'M' + p.x + ' ' + p.y + ' C' + (p.x + dx * 0.25) + ' ' + (p.y + dy * 0.25 + sag) + ' ' + (q.x - dx * 0.25) + ' ' + (q.y - dy * 0.25 + sag) + ' ' + q.x + ' ' + q.y;
  }
  const WCOL = ['#1e88e5', '#fdd835', '#43a047', '#fb8c00', '#8e24aa', '#00acc1', '#e91e63'];
  function wireColor(w, i) {
    const k = w.a + ' ' + w.b;
    if (/uno\.(5V|3V3|VIN)|\.P\b|\.VS\b|\.VCC/.test(k)) return '#e53935';
    if (/uno\.GND|\.N\b|\.GND\b|\.E\b/.test(k)) return '#263238';
    return WCOL[i % WCOL.length];
  }

  function render(circ, ui) {
    let s = '<defs><linearGradient id="metal" x1="0" x2="1"><stop offset="0" stop-color="#e5e7eb"/><stop offset=".5" stop-color="#9ca3af"/><stop offset="1" stop-color="#d1d5db"/></linearGradient>';
    s += '<filter id="blur" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="7"/></filter></defs>';
    s += boardSVG(ui.hot || '');
    for (const c of circ.comps) s += compSVG(c, ui.selComp === c.id);
    s += '<g id="wires">';
    circ.wires.forEach((w, i) => {
      const p = termPos(circ, w.a), q = termPos(circ, w.b); if (!p || !q) return;
      const col = w.color || wireColor(w, i), d = wirePath(p, q);
      s += '<path d="' + d + '" class="wire-hit" data-w="' + i + '"/>';
      s += '<path d="' + d + '" class="wire' + (ui.selWire === i ? ' sel' : '') + (w.locked ? ' locked' : '') + '" stroke="' + col + '" data-w="' + i + '"/>';
      s += '<circle cx="' + p.x + '" cy="' + p.y + '" r="4" fill="' + col + '"/><circle cx="' + q.x + '" cy="' + q.y + '" r="4" fill="' + col + '"/>';
    });
    s += '</g><g id="terms">';
    if (!ui.noTerms) for (const t of allTerms(circ)) s += '<circle class="term' + (ui.selTerm === t.key ? ' on' : '') + '" cx="' + t.x + '" cy="' + t.y + '" r="' + (ui.selTerm === t.key ? 9 : 6) + '" data-t="' + t.key + '"/>';
    s += '</g>';
    if (ui.selTerm) { const p = termPos(circ, ui.selTerm); if (p) s += '<circle cx="' + p.x + '" cy="' + p.y + '" r="15" class="pulse"/>'; }
    return s;
  }

  function updateDynamic(svg, circ, st) {
    for (const c of circ.comps) {
      const g = svg.querySelector('.comp[data-id="' + c.id + '"]'); if (!g) continue;
      const burnt = st.burnt && st.burnt.has(c.id);
      if (c.type === 'led') {
        const L = st.an && st.an.leds[c.id]; const b = L ? Math.min(1, L.b) : 0;
        g.querySelector('.glow').setAttribute('opacity', burnt ? 0 : (Math.sqrt(b) * 0.95).toFixed(3));
        g.querySelector('.body').setAttribute('fill-opacity', (0.45 + 0.55 * Math.sqrt(b)).toFixed(3));
        g.querySelector('.burnt').setAttribute('opacity', burnt ? 0.85 : 0);
      } else if (c.type === 'rgb') {
        const L = st.an && st.an.leds[c.id]; const ch = L ? L.rgb.map(v => Math.min(1, v)) : [0, 0, 0];
        const col = 'rgb(' + ch.map(v => Math.round(255 * Math.sqrt(v))).join(',') + ')';
        const gl = g.querySelector('.glow'); gl.setAttribute('fill', col); gl.setAttribute('opacity', burnt ? 0 : (Math.sqrt(Math.max(...ch)) * 0.95).toFixed(3));
        g.querySelector('.body').setAttribute('fill', Math.max(...ch) > 0.02 ? col : '#f2f2f2');
        g.querySelector('.burnt').setAttribute('opacity', burnt ? 0.85 : 0);
      } else if (c.type === 'motor') {
        const sp = st.an ? st.an.motors[c.id] || 0 : 0; c._ang = ((c._ang || 0) + sp * 24) % 360;
        g.querySelector('.rotor').setAttribute('transform', 'rotate(' + c._ang.toFixed(1) + ')');
      } else if (c.type === 'button') {
        const on = st.btn && st.btn(c.id); const cap = g.querySelector('.cap');
        cap.setAttribute('r', on ? 9 : 11); cap.setAttribute('fill', on ? '#9e9e9e' : '#e0e0e0');
      } else if (c.type === 'pot') {
        const v = st.pot ? st.pot(c.id) : 0.5; g.querySelector('.knob').setAttribute('transform', 'rotate(' + (-135 + 270 * v) + ')');
      }
    }
    const L = svg.querySelector('#ledL'); if (L) L.setAttribute('fill', st.d13 ? '#ffb300' : '#5a3b00');
    const tx = svg.querySelector('#ledTX'); if (tx) tx.setAttribute('fill', st.tx ? '#ffeb3b' : '#3d3a00');
    const rx = svg.querySelector('#ledRX'); if (rx) rx.setAttribute('fill', st.rx ? '#ffeb3b' : '#3d3a00');
    const on = svg.querySelector('#ledON'); if (on) on.setAttribute('fill', st.off ? '#123' : '#2ecc40');
  }

  const api = { compSVG, boardSVG, PARTS, BOARD_T, PWM, LED_COL, pinTerm, PIN_NICE, termPos, termName, allTerms, buildNets, solve, analyze, diagnose, render, updateDynamic, partLabel, ohmTxt, ldrOhms };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.Circuit = api;
})(typeof window !== 'undefined' ? window : globalThis);
