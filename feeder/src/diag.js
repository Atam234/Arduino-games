/* diag.js — "Guro sa Wiring": sinusuri ang pagkakakabit (bago pa paandarin) at
   ipinapaliwanag sa Tagalog kung ano ang mali, bakit delikado, at paano ayusin. */
import { buildNetlist, PDEF, pinKey } from './elec.js';

const NAME = {
  uno: 'Arduino', bat12: 'Baterya 12V', bat9: 'Baterya 9V', psu: 'Power supply', fuse: 'Fuse', bus: 'Terminal bus', motor: 'Motor',
  mosfet: 'MOSFET', npn: 'Transistor', diode: 'Diode', res: 'Resistor', capE: 'Capacitor', capC: 'Capacitor', l298n: 'L298N',
  acs712: 'ACS712', rtc: 'RTC', lcd: 'LCD', hx711: 'HX711', sonar: 'HC-SR04', button: 'Button', buzzer: 'Buzzer',
};
export function partName(p) {
  if (!p) return '';
  if (p.type === 'res') return 'Resistor ' + fmtOhm(p.ohms || 220);
  if (p.type === 'mosfet' || p.type === 'npn') return p.model || NAME[p.type];
  if (p.type === 'diode') return 'Diode ' + (p.model || '1N5819');
  if (p.type === 'fuse') return 'Fuse ' + (p.amps || 3) + 'A';
  return p.label || NAME[p.type] || p.type;
}
export function fmtOhm(o) { return o >= 1000 ? (o / 1000) + 'kΩ' : o + 'Ω'; }
export function termName(parts, key) {
  const [id, t] = key.split('.'); const p = parts.find(x => x.id === id); if (!p) return key;
  const def = PDEF[p.type]; const tt = def && def.terms.find(x => x[0] === t);
  return partName(p) + ' ' + (tt ? tt[1].replace(/ \(.*\)/, '') : t);
}

export function diagnose(parts, wires, opt = {}) {
  const out = [];
  const add = (lvl, code, msg, fix, ids = []) => { if (!out.some(o => o.code === code)) out.push({ lvl, code, msg, fix, ids }); };
  const nl = buildNetlist(parts, wires);
  const N = k => nl.netOf(k);
  const same = (a, b) => { const x = N(a), y = N(b); return x >= 0 && x === y; };
  const netHas = (net, pred) => nl.netKeys[net] ? nl.netKeys[net].some(k => pred(k, parts.find(p => p.id === k.split('.')[0]))) : false;
  const wiredTo = k => nl.wired.has(k);
  const uno = parts.find(p => p.type === 'uno');
  const bats = parts.filter(p => p.type === 'bat12' || p.type === 'bat9' || p.type === 'psu');
  const isPin = (k, p) => p && p.type === 'uno' && /^(D\d+|A\d)$/.test(k.split('.')[1]);
  const pinOfNet = net => { const k = (nl.netKeys[net] || []).find(k => { const p = parts.find(x => x.id === k.split('.')[0]); return isPin(k, p); }); return k ? k.split('.')[1] : null; };
  const isUnoGnd = net => uno && (N(uno.id + '.GND') === net);
  const isBatNeg = net => bats.some(b => N(b.id + '.N') === net);
  const posNets = new Set(bats.map(b => N(b.id + '.P')));
  for (let k = 0; k < 4; k++) for (const p of parts) {
    const pairs = p.type === 'fuse' ? [['1', '2']] : p.type === 'acs712' ? [['IPP', 'IPN']] : [];
    for (const [x, y] of pairs) { const a = N(p.id + '.' + x), b = N(p.id + '.' + y); if (posNets.has(a)) posNets.add(b); if (posNets.has(b)) posNets.add(a); }
  }
  const isBatPos = net => posNets.has(net);
  const is5V = net => uno && N(uno.id + '.V5') === net;
  const is33 = net => uno && N(uno.id + '.V33') === net;
  const resBetween = (na, nb) => parts.some(r => r.type === 'res' && ((N(r.id + '.1') === na && N(r.id + '.2') === nb) || (N(r.id + '.2') === na && N(r.id + '.1') === nb)));
  const resOn = na => parts.filter(r => r.type === 'res' && (N(r.id + '.1') === na || N(r.id + '.2') === na));
  const otherEnd = (r, na) => N(r.id + '.1') === na ? N(r.id + '.2') : N(r.id + '.1');
  const fuseNets = new Set(); parts.filter(p => p.type === 'fuse').forEach(f => { fuseNets.add(N(f.id + '.1')); fuseNets.add(N(f.id + '.2')); });
  const groundish = net => isUnoGnd(net) || isBatNeg(net);

  // ---- Baterya / power ----
  for (const b of bats) {
    const P = N(b.id + '.P'), Nn = N(b.id + '.N');
    if (!wiredTo(b.id + '.P') && !wiredTo(b.id + '.N')) continue;
    if (P === Nn) add('bad', 'short-' + b.id, 'SHORT CIRCUIT! Direktang magkadikit ang + at − ng ' + partName(b) + '. Napakalaking kuryente ang dadaloy: matutunaw ang wire at puwedeng mag-apoy.', 'Tanggalin ang wire na nagdudugtong sa + at − nang walang load sa gitna.', [b.id]);
    if (uno && [...posNets].some(is5V) && b.type !== 'psu') add('bad', '12v-5v', 'Nakakabit ang + ng ' + partName(b) + ' sa 5V pin ng Arduino! Masusunog ang Arduino — 5V lang ang kaya ng pin na iyan.', 'Kung gusto mong paganahin ang Arduino sa baterya, ikabit ang + sa VIN (hindi sa 5V) at ang − sa GND.', [b.id, uno.id]);
    if (uno && N(uno.id + '.VIN') === Nn && isUnoGnd(P)) add('bad', 'vin-rev', 'BALIKTAD ang polarity: ang − ng baterya ay nasa VIN at ang + ay nasa GND ng Arduino!', 'Ang + (pula) ay sa VIN, ang − (itim) ay sa GND.', [b.id, uno.id]);
    if (uno && is33(P)) add('bad', 'bat-33', 'Nakakabit ang baterya sa 3.3V pin ng Arduino — masisira ito.', 'Gamitin ang VIN para sa baterya.', [b.id]);
    // fuse
    const motorOnBat = parts.some(m => m.type === 'motor' || m.type === 'l298n');
    if (motorOnBat && b.type === 'bat12' && wiredTo(b.id + '.P') && !parts.some(f => f.type === 'fuse' && (N(f.id + '.1') === P || N(f.id + '.2') === P)))
      add('warn', 'nofuse', 'Walang FUSE sa + ng baterya. Kapag nagka-short, walang puputol sa kuryente — puwedeng masunog ang wire o mag-apoy.', 'Maglagay ng 3A fuse malapit sa + ng baterya, bago ang lahat ng iba.', [b.id]);
  }
  // ---- Motor ----
  for (const m of parts.filter(p => p.type === 'motor')) {
    const a = N(m.id + '.P'), b = N(m.id + '.N');
    if (!wiredTo(m.id + '.P') || !wiredTo(m.id + '.N')) { add('info', 'motor-open', 'Hindi pa kumpleto ang koneksyon ng motor (kailangan ng dalawang wire: M+ at M−).', '', [m.id]); continue; }
    if (a === b) add('warn', 'motor-short', 'Magkadugtong ang dalawang dulo ng motor — hindi ito iikot.', 'Ikabit ang bawat dulo sa magkaibang lugar.', [m.id]);
    const pa = pinOfNet(a), pb = pinOfNet(b);
    if (pa || pb) add('bad', 'motor-pin', 'Ang motor ay direktang nakakabit sa pin ' + (pa || pb) + ' ng Arduino! Ang pin ay hanggang 40mA lang, pero ang motor ay humihigop ng 700mA hanggang 3A. Masisira ang pin.', 'Gumamit ng "switch" na kaya ang malaking kuryente: MOSFET (IRLZ44N) o motor driver (L298N). Ang pin ay para lang sa SIGNAL.', [m.id, uno && uno.id]);
    if ((is5V(a) || is5V(b)) && !isBatPos(a) && !isBatPos(b)) add('bad', 'motor-5v', 'Ang motor ay kumukuha ng kuryente sa 5V pin ng Arduino. Kapag umandar ito, babagsak ang 5V → magre-reset ang Arduino, at puwedeng mag-trip ang USB.', 'Bigyan ang motor ng sariling power (12V na baterya) at i-switch ito gamit ang MOSFET.', [m.id]);
    // flyback diode
    const switchLow = parts.find(q => (q.type === 'mosfet' && (N(q.id + '.D') === a || N(q.id + '.D') === b)) || (q.type === 'npn' && (N(q.id + '.C') === a || N(q.id + '.C') === b)));
    const diodes = parts.filter(d => d.type === 'diode');
    const across = diodes.filter(d => { const A = N(d.id + '.A'), K = N(d.id + '.K'); return (A === a && K === b) || (A === b && K === a); });
    const posSide = isBatPos(a) || fuseNets.has(a) ? a : isBatPos(b) || fuseNets.has(b) ? b : null;
    if (switchLow) {
      if (!across.length) add('bad', 'noflyback', 'Walang FLYBACK DIODE sa motor! Ang motor ay may coil: kapag pinatay mo ito, naglalabas ito ng biglang mataas na boltahe (spike) na sisira sa MOSFET o transistor.', 'Maglagay ng diode (1N5819) sa magkabilang dulo ng motor: ang may GUHIT (cathode) ay sa +12V na side, ang walang guhit (anode) ay sa side ng MOSFET (Drain).', [m.id]);
      for (const d of across) {
        const K = N(d.id + '.K');
        if (posSide !== null && K !== posSide) add('bad', 'diode-rev', 'BALIKTAD ang flyback diode! Kapag naka-ON ang MOSFET, magiging short circuit ang diode: pupunta ang malaking kuryente sa diode at puputok ang fuse (o masisira ang diode).', 'Ikutin ang diode: ang may GUHIT (cathode) ay dapat nakakabit sa +12V na side ng motor.', [d.id]);
      }
    }
  }
  // ---- MOSFET ----
  for (const q of parts.filter(p => p.type === 'mosfet')) {
    const G = N(q.id + '.G'), D = N(q.id + '.D'), S = N(q.id + '.S');
    if (!wiredTo(q.id + '.G') && !wiredTo(q.id + '.D') && !wiredTo(q.id + '.S')) continue;
    const motorNets = parts.filter(m => m.type === 'motor').flatMap(m => [N(m.id + '.P'), N(m.id + '.N')]);
    if (motorNets.includes(S) && groundish(D)) add('bad', 'ds-swap', 'Baliktad ang DRAIN at SOURCE ng MOSFET! May "body diode" sa loob nito kaya tuloy-tuloy na dadaloy ang kuryente — hindi na mapapatay ang motor.', 'Ang SOURCE (kanang paa ng IRLZ44N kapag nakaharap sa iyo ang sulat) ay sa GND. Ang DRAIN (gitna) ay sa motor.', [q.id]);
    if (isBatPos(D) && motorNets.includes(S)) add('warn', 'highside', 'Nasa "high side" ang N-MOSFET (nasa pagitan ng +12V at motor). Hindi ito lubos na bubukas dahil kailangan ng gate na mas mataas pa sa 12V — mahina ang motor at iinit ang MOSFET.', 'Ilagay ang N-MOSFET sa "low side": motor sa pagitan ng +12V at Drain, Source sa GND.', [q.id]);
    const gpin = pinOfNet(G);
    const gres = resOn(G);
    let viaRes = null;
    for (const r of gres) { const o = otherEnd(r, G); if (pinOfNet(o)) viaRes = { r, pin: pinOfNet(o) }; }
    if (!gpin && !viaRes && wiredTo(q.id + '.G')) add('info', 'gate-nopin', 'Ang gate ng MOSFET ay hindi nakakabit sa kahit anong pin ng Arduino — walang magko-kontrol dito.', 'Ikabit ang gate sa isang PWM pin (hal. ~D9) sa pamamagitan ng 220Ω na resistor.', [q.id]);
    if (gpin && !viaRes) add('info', 'gate-nores', 'Direktang nakakabit ang gate sa pin ' + gpin + '. Gagana ito, pero mas ligtas kung may 100–220Ω na resistor: nililimitahan nito ang biglang kuryente tuwing nagpapalit ang PWM.', 'Maglagay ng 220Ω sa pagitan ng pin at Gate.', [q.id]);
    const pull = gres.some(r => { const o = otherEnd(r, G); return (o === S || groundish(o)) && (r.ohms || 0) >= 4700; });
    if ((gpin || viaRes) && !pull) add('warn', 'nopulldown', 'Walang PULLDOWN resistor sa gate. Habang nagbo-boot o nag-a-upload ang Arduino, "lumulutang" ang pin — puwedeng kusang umandar ang motor at magbuhos ng pakain!', 'Maglagay ng 10kΩ mula sa Gate papuntang GND (Source).', [q.id]);
    const commonG = uno && (same(q.id + '.S', uno.id + '.GND') || bats.some(b => same(b.id + '.N', uno.id + '.GND')));
    if (uno && (gpin || viaRes) && wiredTo(q.id + '.S') && !commonG) add('bad', 'nocommon', 'Walang COMMON GROUND! Ang GND ng Arduino ay hindi nakadugtong sa GND ng baterya/MOSFET. Ang boltahe ay laging "kumpara sa GND" — kung magkaiba ang GND, walang saysay ang signal ng Arduino.', 'Magkabit ng wire mula sa GND ng Arduino papunta sa − ng baterya (o sa Source ng MOSFET).', [q.id, uno.id]);
    if (q.model === 'IRF540N') add('warn', 'notlogic', 'Ang IRF540N ay HINDI "logic-level" MOSFET: kailangan nito ng ~10V sa gate para lubos na bumukas. Sa 5V ng Arduino, kalahating bukas lang ito — iinit nang husto.', 'Gumamit ng logic-level MOSFET gaya ng IRLZ44N (may "L" sa pangalan).', [q.id]);
  }
  // ---- NPN ----
  for (const q of parts.filter(p => p.type === 'npn')) {
    const B = N(q.id + '.B');
    const bpin = pinOfNet(B);
    if (bpin) add('bad', 'base-nores', 'Direktang nakakabit ang Base ng transistor sa pin ' + bpin + ' — walang resistor! Napakalaki ng kuryenteng huhugutin sa pin: masisira ang pin at ang transistor.', 'Laging maglagay ng resistor (hal. 1kΩ) sa pagitan ng pin at Base.', [q.id]);
    if (uno && wiredTo(q.id + '.E') && !same(q.id + '.E', uno.id + '.GND')) add('bad', 'nocommon', 'Walang COMMON GROUND sa pagitan ng Arduino at ng transistor/baterya.', 'Ikabit ang GND ng Arduino sa Emitter / − ng baterya.', [q.id]);
  }
  // ---- L298N ----
  for (const h of parts.filter(p => p.type === 'l298n')) {
    if (h.jumperENA && pinOfNet(N(h.id + '.ENA'))) add('bad', 'ena-jumper', 'Nakalagay pa ang JUMPER sa ENA ng L298N habang nakakabit din dito ang pin ' + pinOfNet(N(h.id + '.ENA')) + '! Naglalaban ang pin at ang 5V ng module — sobrang kuryente sa pin.', 'Tanggalin muna ang itim na jumper sa ENA bago ikabit ang PWM pin.', [h.id]);
    if (uno && (pinOfNet(N(h.id + '.IN1')) || pinOfNet(N(h.id + '.IN2'))) && !same(h.id + '.GND', uno.id + '.GND')) add('bad', 'nocommon', 'Walang COMMON GROUND sa pagitan ng Arduino at ng L298N. Hindi "maiintindihan" ng L298N ang HIGH/LOW ng Arduino.', 'Magkabit ng wire mula GND ng Arduino papunta sa GND ng L298N.', [h.id]);
    if (wiredTo(h.id + '.IN1') || wiredTo(h.id + '.ENA')) {
      if (!bats.some(b => same(b.id + '.P', h.id + '.VS') || parts.some(f => f.type === 'fuse' && same(f.id + '.2', h.id + '.VS') && same(f.id + '.1', b.id + '.P')) || parts.some(c => c.type === 'acs712' && same(c.id + '.IPN', h.id + '.VS'))))
        add('info', 'l298-nopower', 'Walang 12V na pumapasok sa +12V (VS) ng L298N.', 'Ikabit ang + ng baterya (dumaan sa fuse) sa +12V ng L298N.', [h.id]);
    }
  }
  // ---- Capacitor ----
  for (const c of parts.filter(p => p.type === 'capE')) {
    const P = N(c.id + '.P'), Nn = N(c.id + '.N');
    if ((groundish(P) && (isBatPos(Nn) || is5V(Nn)))) add('bad', 'cap-rev-' + c.id, 'BALIKTAD ang electrolytic capacitor! Puputok ito. Ang may guhit (−) ay dapat sa GND.', 'Ikutin ang capacitor: mahabang paa (+) sa positibo, may guhit (−) sa GND.', [c.id]);
  }
  // ---- Mga module (5V devices) ----
  for (const d of parts.filter(p => ['rtc', 'lcd', 'hx711', 'sonar', 'acs712'].includes(p.type))) {
    const V = N(d.id + '.VCC'), G = N(d.id + '.GND');
    if (!wiredTo(d.id + '.VCC') && !wiredTo(d.id + '.GND')) { if (opt.needAll) add('info', 'nc-' + d.id, 'Hindi pa nakakabit ang ' + partName(d) + '.', '', [d.id]); continue; }
    if (isBatPos(V)) add('bad', 'mod12-' + d.id, 'Nakakabit sa 12V ang VCC ng ' + partName(d) + '! 5V lang ang kaya nito — masusunog.', 'Ikabit ang VCC sa 5V ng Arduino.', [d.id]);
    if (uno && is5V(G) && isUnoGnd(V)) add('bad', 'modrev-' + d.id, 'Baliktad ang VCC at GND ng ' + partName(d) + '!', 'VCC → 5V, GND → GND.', [d.id]);
    if (uno && !is5V(V) && !isBatPos(V) && wiredTo(d.id + '.VCC') && !(d.type === 'acs712' && false)) add('warn', 'modnov-' + d.id, 'Ang VCC ng ' + partName(d) + ' ay hindi nakakabit sa 5V.', 'Ikabit ang VCC sa 5V ng Arduino.', [d.id]);
    if (uno && !isUnoGnd(G) && wiredTo(d.id + '.GND') && !isBatNeg(G)) add('warn', 'modnog-' + d.id, 'Ang GND ng ' + partName(d) + ' ay hindi nakakabit sa GND.', 'Ikabit ang GND sa GND ng Arduino.', [d.id]);
    if (uno && (d.type === 'rtc' || d.type === 'lcd')) {
      if (same(d.id + '.SDA', uno.id + '.A5') && same(d.id + '.SCL', uno.id + '.A4')) add('bad', 'i2cswap-' + d.id, 'Baliktad ang SDA at SCL ng ' + partName(d) + '. Sa Arduino Uno: SDA = A4, SCL = A5.', 'Ilipat: SDA → A4, SCL → A5.', [d.id]);
      else {
        if (wiredTo(d.id + '.SDA') && !same(d.id + '.SDA', uno.id + '.A4')) add('warn', 'sda-' + d.id, 'Ang SDA ng ' + partName(d) + ' ay hindi nasa A4. Sa Uno, ang I2C ay laging A4 (SDA) at A5 (SCL).', '', [d.id]);
        if (wiredTo(d.id + '.SCL') && !same(d.id + '.SCL', uno.id + '.A5')) add('warn', 'scl-' + d.id, 'Ang SCL ng ' + partName(d) + ' ay hindi nasa A5.', '', [d.id]);
      }
    }
  }
  // ---- Mga wire na manipis sa daanan ng motor ----
  const PWR = { motor: ['P', 'N'], bat12: ['P', 'N'], fuse: ['1', '2'], mosfet: ['D', 'S'], npn: ['C', 'E'], l298n: ['VS', 'OUT1', 'OUT2', 'GND'], acs712: ['IPP', 'IPN'], bus: ['T1', 'T2', 'T3', 'T4'] };
  const isPwr = k => { const [id, t] = k.split('.'); const p = parts.find(x => x.id === id); return !!(p && PWR[p.type] && PWR[p.type].includes(t)); };
  wires.forEach((w, i) => {
    if (w.gauge === 'thick') return;
    if (isPwr(w.a) && isPwr(w.b) && parts.some(p => p.type === 'motor'))
      add('warn', 'thin-' + i, 'Manipis na jumper wire ang gamit sa daanan ng malaking kuryente ng motor (' + termName(parts, w.a) + ' → ' + termName(parts, w.b) + '). Hanggang ~1.5A lang ito; iinit at matutunaw kapag nag-stall ang motor.', 'Gawing "Makapal" ang wire na ito (AWG 18).', []);
  });
  // ---- Buod ----
  if (!out.some(o => o.lvl === 'bad')) {
    if (parts.some(p => p.type === 'motor') && out.length === 0) add('ok', 'good', 'Mukhang tama at ligtas ang pagkakakabit!', '', []);
  }
  const order = { bad: 0, warn: 1, info: 2, ok: 3 };
  return out.sort((a, b) => order[a.lvl] - order[b.lvl]);
}
