/* content.js — Mga misyon ng PatukaBot 3D (Tagalog).
   Bawat aralin: step-by-step na parang tinuturuan ang bata → halimbawa sa totoong buhay → main takeaway.
   Ang bawat misyon ay may circuit, code (C++ at Python), mga layunin, at awtomatikong pagsusuri (test.check). */
import { C, fastForward } from './tester.js';

export const P = (id, type, x = {}) => ({ id, type, ...x });
export const W = (a, b, gauge = 'thin', x = {}) => ({ a, b, gauge, ...x });
const T = 'thick';

/* ---------------- mga karaniwang circuit ---------------- */
export const MOSFET_PARTS = (model = 'IRLZ44N') => [
  P('u', 'uno'), P('b', 'bat12'), P('f', 'fuse', { amps: 3 }), P('m', 'motor'),
  P('q', 'mosfet', { model }), P('d', 'diode', { model: '1N5819' }), P('rg', 'res', { ohms: 220 }), P('rp', 'res', { ohms: 10000 }),
];
export const MOSFET_WIRES = ({ diode = true, pulldown = true, common = true, gate = 'D9' } = {}) => [
  W('b.P', 'f.1', T), W('f.2', 'm.P', T), W('m.N', 'q.D', T), W('q.S', 'b.N', T),
  ...(common ? [W('b.N', 'u.GND')] : []),
  W('u.' + gate, 'rg.1'), W('rg.2', 'q.G'),
  ...(pulldown ? [W('q.G', 'rp.1'), W('rp.2', 'q.S')] : []),
  ...(diode ? [W('d.K', 'm.P'), W('d.A', 'm.N')] : []),
];
export const L298_PARTS = () => [P('u', 'uno'), P('b', 'bat12'), P('f', 'fuse', { amps: 3 }), P('m', 'motor'), P('h', 'l298n', { jumperENA: false })];
export const L298_WIRES = () => [
  W('b.P', 'f.1', T), W('f.2', 'h.VS', T), W('b.N', 'h.GND', T), W('h.GND', 'u.GND'),
  W('u.D9', 'h.ENA'), W('u.D8', 'h.IN1'), W('u.D7', 'h.IN2'), W('h.OUT1', 'm.P', T), W('h.OUT2', 'm.N', T),
];
export const GUARD_PARTS = () => [P('u', 'uno'), P('b', 'bat12'), P('f', 'fuse', { amps: 3 }), P('m', 'motor'), P('h', 'l298n', { jumperENA: false }), P('c', 'acs712'), P('z', 'buzzer')];
export const GUARD_WIRES = () => [
  W('b.P', 'f.1', T), W('f.2', 'h.VS', T), W('b.N', 'h.GND', T), W('h.GND', 'u.GND'),
  W('u.D9', 'h.ENA'), W('u.D8', 'h.IN1'), W('u.D7', 'h.IN2'), W('h.OUT1', 'c.IPP', T), W('c.IPN', 'm.P', T), W('h.OUT2', 'm.N', T),
  W('c.VCC', 'u.V5'), W('c.GND', 'u.GND2'), W('c.OUT', 'u.A0'), W('u.D4', 'z.P'), W('z.N', 'u.GND2'),
];

// Misyon 3: iisang circuit para sa 4 na uri ng switch (MOSFET: G-D-S, transistor: B-C-E)
export function switchCircuit(model) {
  const bjt = model === 'PN2222A' || model === 'TIP120';
  const [g, d, s] = bjt ? ['B', 'C', 'E'] : ['G', 'D', 'S'];
  const parts = [P('u', 'uno'), P('b', 'bat12'), P('f', 'fuse', { amps: 3 }), P('m', 'motor'), P('q', bjt ? 'npn' : 'mosfet', { model }),
    P('d', 'diode', { model: '1N5819' }), P('rg', 'res', { ohms: bjt ? 1000 : 220 }), P('rp', 'res', { ohms: 10000 })];
  const wires = [W('b.P', 'f.1', T), W('f.2', 'm.P', T), W('m.N', 'q.' + d, T), W('q.' + s, 'b.N', T), W('b.N', 'u.GND'),
    W('u.D9', 'rg.1'), W('rg.2', 'q.' + g), W('q.' + g, 'rp.1'), W('rp.2', 'q.' + s), W('d.K', 'm.P'), W('d.A', 'm.N')].map(w => ({ ...w, lock: true }));
  return { parts, wires };
}
// Punan ang mga ____ ayon sa pagkakasunod
export function fillBlanks(code, vals) { let k = 0; return code.replace(/_{4,}/g, m => (k < vals.length ? vals[k++] : m)); }
// Ang buong sagot ng misyon: { parts, wires, c, py }
export function solutionOf(M) {
  const S = M.sol || {};
  const base = S.model ? switchCircuit(S.model) : null;
  const parts = S.parts || (base ? base.parts : [...M.parts, ...(S.addParts || [])]);
  const wires = S.wires || (base ? base.wires : M.wires);
  const code = M.code || {};
  const c = S.c || (S.fill ? fillBlanks(code.c, S.fill.c || S.fill) : code.c);
  const py = S.py || (S.fill ? fillBlanks(code.py, S.fill.py || S.fill) : code.py);
  return { parts, wires, c, py };
}

/* ---------------- mga helper sa pagsusuri ---------------- */
const yes = (cond, why) => (cond ? true : why);
// Sinusundan ba ng motor ang utos ng pin? (tinitingnan lang ang mga sandaling matagal nang hindi nagbabago ang pin)
export function follows(ctx, pin, { settle = 0.6, on = 25, off = 2 } = {}) {
  let last = null, since = 0, nOn = 0, nOff = 0, badOn = 0, badOff = 0;
  for (const s of ctx.tl) {
    const v = s.pins[pin] > 0 ? 1 : 0;
    if (v !== last) { last = v; since = s.t; continue; }
    if (s.t - since < settle) continue;
    if (v) { nOn++; if (s.rpm < on) badOn++; } else { nOff++; if (Math.abs(s.rpm) > off) badOff++; }
  }
  return { nOn, nOff, badOn, badOff, onOK: nOn >= 3 && badOn <= nOn * 0.1, offOK: nOff >= 3 && badOff <= nOff * 0.1 };
}
const damageWhy = ctx => { const d = C.damageText(ctx); return d.length ? 'May nasira: ' + d.join(', ') + '. Basahin ang Talaan para malaman kung bakit.' : true; };
const noDamage = ctx => (C.noDamage(ctx) ? true : damageWhy(ctx));
const diagOK = ctx => { const b = ctx.diag.find(d => d.lvl === 'bad'); return b ? 'May delikadong mali pa sa wiring: ' + b.msg : true; };
const noCode = (ctx, code) => !ctx.diag.some(d => d.code.startsWith(code));
// mga pagpapakain: magkakasunod na "fwd" na pinaghiwalay ng mahigit gap na segundo ng pagtigil
export function feeds(ctx, gap = 1.5) {
  const out = []; let cur = null;
  for (const e of ctx.ev) {
    if (e.type === 'fwd') { if (cur && e.t - cur.end < gap) { cur.end = Infinity; continue; } cur = { t: e.t, tod: e.tod, end: Infinity, d0: e.disp }; out.push(cur); }
    else if (cur && cur.end === Infinity) { cur.end = e.t; cur.d1 = e.disp; }
  }
  for (const f of out) { if (f.end === Infinity) f.end = ctx.w.t; if (f.d1 === undefined) f.d1 = ctx.w.feed.dispensed; }
  return out;
}
const hm = tod => { const h = Math.floor(tod / 3600), m = Math.floor(tod % 3600 / 60); return h + ':' + String(m).padStart(2, '0'); };

/* ---------------- mga kabanata ---------------- */
export const CHAPTERS = [
  { n: 1, title: 'Kilalanin ang Motor', sub: 'Paano umiikot ang DC motor at bakit hindi ito puwede sa pin ng Arduino' },
  { n: 2, title: 'Ang Switch ng Motor', sub: 'Transistor, MOSFET, flyback diode at PWM' },
  { n: 3, title: 'Direksyon at Proteksyon', sub: 'H-bridge (L298N) at bantay-kuryente laban sa bara' },
  { n: 4, title: 'Matalinong Feeder', sub: 'millis(), orasan (RTC), LCD, timbangan at sensor ng laman' },
  { n: 5, title: 'Final: Sa Manukan', sub: 'Ang buong PatukaBot — 2 araw na pagsubok sa totoong manukan' },
];

/* ================================================================== */
export const MISSIONS = [
/* ---------------------------- M1 ---------------------------- */
{
  id: 'm1', ch: 1, title: 'Paano Umiikot ang DC Motor?', sub: 'Volts, direksyon at "stall"', xp: 100,
  lesson: {
    topic: 'ang DC motor',
    bata: [
      'Sa loob ng motor ay may mga magnet at may coil — tansong wire na paikot-ikot na binalot.',
      'Kapag dinaanan ng kuryente ang coil, nagiging magnet din ito. Tinutulak at hinihila ito ng mga magnet sa paligid, kaya umiikot ito.',
      'Mas mataas na volts = mas mabilis na ikot. Ang 12V na motor natin ay mga 56 rpm (ikot bawat minuto) kapag walang kargada.',
      'Kapag binaliktad mo ang + at −, babaliktad din ang ikot. Iyan ang sikreto ng "paatras".',
      'Kapag pinigilan mo ang motor (STALL), lumalaki nang husto ang kuryente — halos 3A! Dito nag-iinit at nasusunog ang motor.',
      'May GEARBOX ang motor natin (1:60): pinababagal nito ang ikot pero pinalalakas ang pihit (torque). Kailangan ito para maitulak ang pakain.',
    ],
    buhay: 'Ang electric fan ninyo ay may motor din. Kapag naipit ng kurtina ang elisi at umuugong lang ito, iyon ang "stall" — umiinit ang motor at puwedeng masunog. Ganoon din ang motor ng PatukaBot kapag nabara ang pakain sa auger.',
    takeaway: 'Ang volts ang nagtatakda ng BILIS, ang polarity (+/−) ang nagtatakda ng DIREKSYON, at ang STALL (bara) ang pinakamabilis na pumapatay sa motor.',
    safety: ['Huwag hayaang naka-stall ang motor nang matagal — nasusunog ang windings sa loob.', 'Patayin muna ang power bago hawakan ang umiikot na bahagi.', 'Makapal na wire ang gamitin sa motor: halos 3A ang dumadaan kapag naka-stall.'],
  },
  scene: { load: 'brake', brake: 0, usb: false },
  controls: ['psu', 'brake'],
  parts: [P('ps', 'psu', { volts: 12, on: true }), P('m', 'motor')],
  wires: [],
  task: 'Ikabit ang power supply sa motor (gamitin ang MAKAPAL na wire), tapos laruin ang VOLTS at ang PRENO. Panoorin ang rpm at ang ammeter.',
  goals: [
    { id: 'g1', t: 'Ikabit: pula (+) ng power supply → M+, itim (−) → M−. Umikot ang motor.', live: w => w.meters.rpm > 5 },
    { id: 'g2', t: 'Sa 12V, umabot sa 50 rpm o higit pa.', live: (w, S) => S.psuV >= 11.5 && w.meters.rpm >= 50 },
    { id: 'g3', t: 'Ibaba sa 6V: pansinin na mga kalahati lang ang bilis (15–35 rpm).', live: (w, S) => S.psuV >= 5.5 && S.psuV <= 6.5 && w.meters.rpm >= 15 && w.meters.rpm <= 35 && Math.abs(w.meters.i) < 1 },
    { id: 'g4', t: 'Sa 12V, lagyan ng preno hanggang tumigil (STALL). Tingnan ang ammeter: lampas 2A!', live: (w, S) => S.psuV >= 11 && Math.abs(w.meters.rpm) < 1 && Math.abs(w.meters.i) > 2 },
    { id: 'g5', t: 'Bitawan ang preno at baliktarin ang dalawang wire: umikot nang PAATRAS.', live: w => w.meters.rpm <= -20 },
  ],
  hints: [
    'I-tap ang power supply, piliin ang "+ (pula)", tapos i-tap ang motor at piliin ang "M+". Ulitin para sa − at M−.',
    'Gamitin ang slider ng VOLTS sa ibaba ng 3D view. Ang PRENO ay nasa tabi nito.',
    'Para sa stall: itaas ang PRENO hanggang 0 rpm. Huwag itong patagalin — masusunog ang motor pagkalipas ng mga 50 segundo!',
    'Para sa paatras: burahin ang dalawang wire at ikabit nang baliktad (+ → M−, − → M+).',
  ],
  quiz: [
    { q: 'Ano ang mangyayari kapag binaliktad ang + at − ng DC motor?', o: ['Hihinto ito', 'Iikot ito nang pabaliktad', 'Masusunog agad', 'Bibilis ito'], a: 1, why: 'Kapag binaliktad ang kuryente sa coil, bumabaliktad din ang pagtulak ng magnet — kaya pabaliktad ang ikot.' },
    { q: 'Bakit delikado ang STALL (naipit na motor)?', o: ['Bumababa ang kuryente', 'Lumalaki nang husto ang kuryente at umiinit ang coil', 'Nauubos ang magnet', 'Ligtas ito, walang problema'], a: 1, why: 'Kapag hindi umiikot, walang "back-EMF" na lumalaban sa kuryente — kaya halos 3A ang dumadaan at mabilis uminit ang coil.' },
    { q: 'Para saan ang gearbox ng motor ng feeder?', o: ['Pampabilis', 'Pampalakas ng pihit (torque) kapalit ng bilis', 'Pampatahimik', 'Pang-ilaw'], a: 1, why: 'Pinababagal ng gearbox ang ikot (1:60) pero pinalalakas nang husto ang pihit — kailangan ito para itulak ang pakain.' },
  ],
},
/* ---------------------------- M2 ---------------------------- */
{
  id: 'm2', ch: 1, title: 'Bakit Hindi Puwede sa Arduino Pin?', sub: 'Ang pinakamadalas na dahilan ng sirang Arduino', xp: 100,
  lesson: {
    topic: 'kung bakit hindi puwedeng ikabit nang direkta ang motor sa Arduino',
    bata: [
      'Ang bawat pin ng Arduino ay nakapagbibigay lang ng 20 mA nang ligtas (40 mA ang pinakamataas — lampas diyan, nasisira).',
      'Ang motor natin ay humihigop ng 130 mA kahit walang kargada, at halos 3,000 mA kapag naipit — mahigit 100 beses na mas malaki!',
      'Kapag direktang ikinabit ang motor sa pin, pinipilit ang pin na magbigay ng sobrang kuryente — nag-iinit at nasisira ang loob ng chip.',
      'Kapag sa 5V pin naman ikinabit, hinihigop ng motor ang kuryente ng buong board: bumababa ang 5V → nagre-RESET ang Arduino (brownout). Puwede ring mag-trip ang USB fuse.',
      'May isa pang panganib: ang motor ay gumagawa ng "electrical noise" at voltage spike na puwedeng pumasok sa Arduino.',
      'Kaya: ang Arduino ay UTAK lang — nagbibigay ng utos. Ang "kalamnan" (transistor, MOSFET o motor driver) ang magdadala ng malaking kuryente mula sa HIWALAY na baterya.',
    ],
    buhay: 'Parang ilaw sa bahay: pinipindot lang ng daliri mo ang switch, at ang switch ang nagbubukas sa malaking kuryente ng ilaw. Hindi dumadaan sa katawan mo ang kuryente. Ganoon ang Arduino: siya ang daliri, hindi ang wire.',
    takeaway: 'HUWAG ikabit ang motor nang direkta sa pin o sa 5V ng Arduino. Utak lang ang Arduino; kailangan ng driver (MOSFET o L298N) at hiwalay na power para sa motor.',
    safety: ['20 mA bawat pin ang ligtas; 200 mA ang kabuuan ng lahat ng pin.', 'Ang USB ng computer ay hanggang 500 mA lang.', 'Walang motor, relay o solenoid na direktang ikinakabit sa pin.'],
  },
  scene: { load: 'auger', usb: true },
  controls: [],
  practice: true,
  parts: [P('u', 'uno'), P('m', 'motor')],
  wires: [W('u.D9', 'm.P'), W('m.N', 'u.GND')],
  task: 'EKSPERIMENTO ito sa practice lab — walang totoong masisira! (1) Pindutin ang ▶ I-upload at tingnan ang nangyari sa pin D9. (2) Ilipat ang wire ng M+ mula D9 papuntang 5V at i-upload ulit. Ano ang nangyari sa Arduino?',
  goals: [
    { id: 'g1', t: 'Subukan: motor sa pin D9. Ano ang nangyari sa pin?', live: w => w.once.has('pin9') || w.deadPins.has(9) },
    { id: 'g2', t: 'Subukan: motor sa 5V pin. Ano ang nangyari sa Arduino?', live: w => w.stats.resets > 0 || w.usbTrip },
  ],
  code: {
    c: `// EKSPERIMENTO: motor na direktang nakakabit sa Arduino
void setup() {
  pinMode(9, OUTPUT);
  digitalWrite(9, HIGH);   // "Paandarin" ang motor... ligtas ba ito?
}

void loop() {
}
`,
    py: `# EKSPERIMENTO: motor na direktang nakakabit sa Arduino
def setup():
    pinMode(9, OUTPUT)
    digitalWrite(9, HIGH)   # "Paandarin" ang motor... ligtas ba ito?

def loop():
    pass
`,
  },
  hints: [
    'Pindutin lang ang ▶ I-upload. Panoorin ang Arduino sa 3D at ang Talaan (log).',
    'Para sa ikalawa: burahin ang wire na D9 → M+, tapos gumawa ng bagong wire: 5V → M+.',
    'Kapag nasira na ang pin sa practice, pindutin ang "Palitan ang sira" para magpatuloy.',
  ],
  quiz: [
    { q: 'Ilang mA ang LIGTAS na kayang ibigay ng isang Arduino pin?', o: ['2 A (2000 mA)', '500 mA', '20 mA', '5 A'], a: 2, why: '20 mA ang ligtas at 40 mA ang pinakamataas. Ang motor ay kailangan ng daan-daang mA hanggang 3A.' },
    { q: 'Ano ang "brownout"?', o: ['Kapag nasunog ang LED', 'Kapag bumaba ang boltahe kaya nag-reset ang Arduino', 'Kapag mainit ang motor', 'Kapag walang code'], a: 1, why: 'Kapag bumaba ang 5V (hal. dahil sa motor), hindi na gumagana nang tama ang chip kaya nagre-reset ito.' },
    { q: 'Ano ang tamang papel ng Arduino sa isang motor project?', o: ['Siya ang nagbibigay ng kuryente sa motor', 'Siya ang utak na nag-uutos sa driver', 'Siya ang baterya', 'Wala siyang papel'], a: 1, why: 'Utak lang ang Arduino. Ang driver (MOSFET/L298N) at ang baterya ang bahala sa malaking kuryente.' },
  ],
},
/* ---------------------------- M3 ---------------------------- */
{
  id: 'm3', ch: 2, title: 'Piliin ang Tamang "Switch"', sub: 'PN2222A, TIP120, IRF540N o IRLZ44N?', xp: 120,
  lesson: {
    topic: 'ang transistor at MOSFET bilang electronic switch',
    bata: [
      'Ang transistor ay parang GRIPO na binubuksan ng kuryente. Maliit na signal mula sa Arduino → bumubukas ang daan ng malaking kuryente ng motor.',
      'Sa MOSFET: ang GATE (G) ang "hawakan" ng gripo, ang DRAIN (D) ay papunta sa motor, at ang SOURCE (S) ay papunta sa GND.',
      'Sa karaniwang transistor (PN2222A, TIP120): BASE (B), COLLECTOR (C) at EMITTER (E). Kuryente sa Base ang nagbubukas.',
      'Walang perpektong gripo: may natitirang resistance kahit bukas. Ang nasasayang na enerhiya ay nagiging INIT. Formula: P = I × I × R.',
      'Ang IRF540N ay kailangan ng 10V sa Gate para lubos na bumukas. Sa 5V ng Arduino, kalahati lang ang bukas → sobrang init!',
      'Ang IRLZ44N ay "LOGIC-LEVEL": bukas na bukas na sa 5V. Halos walang init kahit 3A pa. Ito ang bagay sa Arduino.',
    ],
    buhay: 'Parang gripo sa bahay: kung luma at matigas na (hindi logic-level), kahit pihitin mo nang buong lakas ng kamay mo, kalahati lang ang bukas — mahina ang daloy at nasasayang ang pagod mo. Ang bagong gripo (logic-level) ay bukas na bukas sa kaunting pihit lang.',
    takeaway: 'Para sa Arduino (5V), gumamit ng LOGIC-LEVEL na MOSFET tulad ng IRLZ44N: bukas na bukas sa 5V kaya halos walang init. Tingnan lagi ang datasheet: Vgs(th) at Rds(on).',
    safety: ['Hawakan ang transistor sa gilid lang (at patay ang power) — puwede itong umabot ng 100°C pataas.', 'Ang maliliit na transistor (PN2222A) ay hanggang 0.6A lang — hindi para sa motor.', 'Laging may resistor sa Gate/Base at pulldown na 10kΩ.'],
  },
  scene: { load: 'brake', brake: 1.2, usb: true },
  controls: ['model'],
  models: ['PN2222A', 'TIP120', 'IRF540N', 'IRLZ44N'],
  parts: switchCircuit('PN2222A').parts,
  wires: switchCircuit('PN2222A').wires,
  variant: switchCircuit,
  lockCode: true,
  task: 'Ang motor ay may preno na 1.2 N·m (parang punong hopper). Subukan ang bawat "switch" gamit ang pagpili sa itaas, pindutin ang SURIIN (40 segundong takbo), at hanapin ang kayang magpaikot nang 35 rpm pataas nang hindi lalampas sa 50°C.',
  goals: [
    { id: 'g0', t: 'Subukan (SURIIN) ang hindi bababa sa 3 iba\'t ibang switch.', live: (w, S) => S.tried && S.tried.size >= 3, how: 'Pumili ng ibang switch sa "Switch" (sa ilalim ng 3D), tapos pindutin ulit ang Suriin.' },
    { id: 'g1', t: 'Umikot ang motor nang 35 rpm o higit pa (pagkalipas ng 40 s).' },
    { id: 'g2', t: 'Hindi lumampas sa 50°C ang switch.' },
    { id: 'g3', t: 'Walang nasira.' },
  ],
  code: {
    c: `// Buksan ang switch at paikutin ang motor
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
  delay(500);
  digitalWrite(MOTOR, HIGH);   // bukas ang switch
}

void loop() {
}
`,
    py: `# Buksan ang switch at paikutin ang motor
MOTOR = 9

def setup():
    pinMode(MOTOR, OUTPUT)
    delay(500)
    digitalWrite(MOTOR, HIGH)   # bukas ang switch

def loop():
    pass
`,
  },
  sol: { model: 'IRLZ44N' },
  test: {
    secs: 40,
    check: ctx => {
      const end = C.at(ctx, 39.9), q = ctx.parts.find(p => p.type === 'mosfet' || p.type === 'npn');
      return {
        g1: yes(end.rpm >= 35, 'Mabagal: ' + end.rpm.toFixed(1) + ' rpm lang sa dulo. ' + (q.model === 'TIP120' ? 'Ang TIP120 ay may mga 1V na "nawawala" (Vce sat), kaya kulang ang boltahe sa motor.' : q.model === 'IRF540N' ? 'Kalahati lang ang bukas ng IRF540N sa 5V.' : 'Hindi kaya ng switch na ito ang kuryente ng motor.')),
        g2: yes(C.maxOf(ctx, 'qT') <= 50, 'Umabot sa ' + C.maxOf(ctx, 'qT').toFixed(0) + '°C ang ' + q.model + '. Masyadong mainit — sayang ang enerhiya at mabilis masira.'),
        g3: noDamage(ctx),
      };
    },
  },
  hints: [
    'Tingnan ang 3 bagay sa resulta: rpm, temperatura ng switch, at kung may nasira.',
    'Ang PN2222A ay maliit (0.6A lang). Ang TIP120 ay malakas pero may "voltage drop" at init.',
    'Ang sagot ay ang logic-level na MOSFET: IRLZ44N.',
  ],
  quiz: [
    { q: 'Bakit umiinit ang IRF540N kapag 5V lang ang nasa Gate?', o: ['Dahil sira ito', 'Dahil kalahati lang ang bukas nito sa 5V kaya mataas ang resistance', 'Dahil masyadong malamig ang paligid', 'Dahil walang code'], a: 1, why: 'Ang IRF540N ay "standard" MOSFET: kailangan ng mga 10V sa Gate para lubos na bumukas.' },
    { q: 'Ano ang ibig sabihin ng "logic-level" na MOSFET?', o: ['Bumubukas nang lubos sa 5V (o 3.3V) na Gate', 'Gumagana lang sa 12V', 'May sariling Arduino sa loob', 'Pang-ilaw lang'], a: 0, why: 'Ang logic-level ay dinisenyo para sa boltahe ng microcontroller.' },
    { q: 'Kung 0.7A ang dumadaan sa switch na may 0.45Ω na resistance, ilang watts ang nagiging init? (P = I × I × R)', o: ['0.22 W', '0.45 W', '3.2 W', '22 W'], a: 0, why: '0.7 × 0.7 × 0.45 = 0.22 W.' },
  ],
},
/* ---------------------------- M4 ---------------------------- */
{
  id: 'm4', ch: 2, title: 'Ikabit ang MOSFET Circuit', sub: 'Ang ligtas na paraan ng pagkakabit ng motor', xp: 200,
  lesson: {
    topic: 'ang tamang pagkakabit ng motor gamit ang MOSFET',
    bata: [
      'POWER: + ng baterya → FUSE (3A) → M+ ng motor. Ang fuse ang "bantay": puputok ito kapag sobra ang kuryente, bago pa masunog ang wire.',
      'SWITCH: M− ng motor → DRAIN (D) ng MOSFET. SOURCE (S) → − ng baterya. Nasa "ilalim" ng motor ang MOSFET kaya tinatawag itong low-side switch.',
      'UTOS: pin D9 → 220Ω → GATE (G). Pinoprotektahan ng 220Ω ang pin sa biglang kuryente kapag bumubukas ang MOSFET.',
      'PULLDOWN: 10kΩ mula Gate papuntang GND. Habang nagbo-boot ang Arduino (wala pang utos), hinihila nito pababa ang Gate kaya siguradong PATAY ang motor.',
      'FLYBACK DIODE sa magkabilang dulo ng motor: ang may GUHIT (cathode) sa M+, ang walang guhit (anode) sa M−.',
      'COMMON GROUND: ikabit ang GND ng Arduino sa − ng baterya. Kung wala ito, walang "zero" na batayan ang 5V ng Gate — hindi bubukas ang MOSFET.',
      'MAKAPAL na wire (AWG 18) sa daanan ng motor: baterya, fuse, motor, Drain at Source. Manipis na jumper wire para lang sa signal.',
    ],
    buhay: 'Parang tubo ng tubig sa bahay: malaking tubo (makapal na wire) mula sa tangke papunta sa gripo ng motor, maliit na hose (jumper) para lang sa senyales. Ang fuse ang parang "safety valve" sa tangke, at ang diode ang parang tagasalo ng kalabog ng tubig.',
    takeaway: 'Ligtas na motor circuit = hiwalay na baterya + FUSE + MOSFET (low-side) + 220Ω + 10kΩ pulldown + FLYBACK DIODE + COMMON GROUND + makapal na wire.',
    safety: ['Ikabit ang lahat habang PATAY ang power. Huling ikabit ang baterya.', 'Ilagay ang fuse malapit sa + ng baterya.', 'I-double-check ang polarity ng baterya at ng diode bago i-on.'],
  },
  scene: { load: 'auger', usb: true },
  controls: [],
  parts: MOSFET_PARTS('IRLZ44N'),
  wires: [],
  task: 'Ikaw na ang magkakabit ng buong circuit! Sundin ang aralin: power, switch, utos, pulldown, diode at common ground. Tapos pindutin ang SURIIN — paaandarin ng code ang motor nang 2 s at papatayin nang 2 s.',
  goals: [
    { id: 'g1', t: 'Umiikot ang motor kapag HIGH ang D9.' },
    { id: 'g2', t: 'Humihinto ang motor kapag LOW ang D9.' },
    { id: 'g3', t: 'May flyback diode at 10kΩ pulldown.' },
    { id: 'g4', t: 'May fuse, at makapal ang wire sa daanan ng motor.' },
    { id: 'g5', t: 'Walang delikadong mali at walang nasira.' },
  ],
  code: {
    c: `// PatukaBot: subukan ang motor (2 s ON, 2 s OFF)
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
}

void loop() {
  digitalWrite(MOTOR, HIGH);   // ON: bubukas ang MOSFET
  delay(2000);
  digitalWrite(MOTOR, LOW);    // OFF
  delay(2000);
}
`,
    py: `# PatukaBot: subukan ang motor (2 s ON, 2 s OFF)
MOTOR = 9

def setup():
    pinMode(MOTOR, OUTPUT)

def loop():
    digitalWrite(MOTOR, HIGH)   # ON: bubukas ang MOSFET
    delay(2000)
    digitalWrite(MOTOR, LOW)    # OFF
    delay(2000)
`,
  },
  sol: { wires: MOSFET_WIRES() },
  test: {
    secs: 9,
    check: ctx => {
      const f = follows(ctx, 9);
      return {
        g1: yes(f.onOK, 'Hindi umiikot ang motor kahit HIGH ang D9. ' + (noCode(ctx, 'nocommon') ? 'Sundan ang daan: + → fuse → M+ ... M− → D, S → −, at D9 → 220Ω → G.' : 'Walang common ground: ikabit ang GND ng Arduino sa − ng baterya.')),
        g2: yes(f.offOK, 'Hindi humihinto ang motor kapag LOW ang D9. Baka baliktad ang D at S ng MOSFET, o nasira na ito.'),
        g3: yes(noCode(ctx, 'noflyback') && noCode(ctx, 'diode-rev') && noCode(ctx, 'nopulldown'), noCode(ctx, 'noflyback') ? (noCode(ctx, 'diode-rev') ? 'Kulang ang 10kΩ pulldown mula Gate papuntang GND.' : 'Baliktad ang diode: ang may guhit (K) ay dapat sa M+.') : 'Walang flyback diode sa motor.'),
        g4: yes(noCode(ctx, 'nofuse') && noCode(ctx, 'thin-'), noCode(ctx, 'nofuse') ? 'May manipis na wire pa sa daanan ng motor. I-tap ang wire sa listahan at gawing "Makapal".' : 'Walang fuse sa pagitan ng + ng baterya at ng motor.'),
        g5: [diagOK(ctx), noDamage(ctx)].find(x => x !== true) || true,
      };
    },
  },
  hints: [
    'Simulan sa POWER: + ng baterya → Fuse dulo 1; Fuse dulo 2 → M+. Piliin ang "Makapal" bago magkabit.',
    'SWITCH: M− → Drain (D); Source (S) → − ng baterya. Makapal din ang mga ito.',
    'UTOS: D9 → 220Ω (dulo 1); 220Ω (dulo 2) → Gate. PULLDOWN: Gate → 10kΩ → Source (o GND).',
    'DIODE: Cathode (K, may guhit) → M+; Anode (A) → M−. At huwag kalimutan: GND ng Arduino → − ng baterya!',
  ],
  quiz: [
    { q: 'Saan dapat nakakabit ang cathode (may guhit) ng flyback diode?', o: ['Sa M− / Drain', 'Sa + / M+ ng motor', 'Sa Gate', 'Sa pin D9'], a: 1, why: 'Ang cathode ay sa + na side. Sa ganoon, hindi dumadaan ang kuryente sa diode habang normal, pero sinasalo nito ang spike pag-off.' },
    { q: 'Para saan ang 10kΩ pulldown resistor sa Gate?', o: ['Pampabilis ng motor', 'Para siguradong OFF ang MOSFET kapag walang utos (hal. habang nagbo-boot)', 'Pampainit', 'Para sa LCD'], a: 1, why: 'Habang nagbo-boot o nagre-reset, "lumulutang" ang pin. Hinihila ito ng pulldown sa 0V.' },
    { q: 'Bakit kailangang pagdugtungin ang GND ng Arduino at − ng baterya?', o: ['Para pareho ang "zero" na batayan ng dalawang circuit', 'Para mag-charge ang baterya', 'Hindi ito kailangan', 'Para lumakas ang Wi-Fi'], a: 0, why: 'Ang 5V sa Gate ay sinusukat laban sa Source. Kung hindi magkadugtong ang GND, walang saysay ang 5V.' },
  ],
},
/* ---------------------------- M5 ---------------------------- */
{
  id: 'm5', ch: 2, title: 'Ang Flyback Diode', sub: 'Tagasalo ng mapanganib na spike', xp: 150,
  lesson: {
    topic: 'ang flyback diode at ang "inductive kickback"',
    bata: [
      'Ang coil ng motor ay parang mabigat na kariton na tumatakbo: hindi ito basta-basta napapahinto.',
      'Kapag biglang pinatay ng MOSFET ang kuryente, "ayaw" tumigil ng kuryente sa coil — gumagawa ito ng napakataas na boltahe (SPIKE) para may madaanan.',
      'Ang spike ay puwedeng umabot ng 50V pataas — lampas sa kaya ng MOSFET! Sa PWM, may spike sa BAWAT pulse: 490 beses bawat segundo!',
      'Ang FLYBACK DIODE ay nagbibigay ng ligtas na daan: umiikot lang pabalik sa motor ang kuryente hanggang humina ito. Mga 12.5V lang ang pinakamataas.',
      'Ang 1N5819 (Schottky) ay mabilis at maliit ang voltage drop — bagay sa PWM.',
      'Tandaan ang direksyon: GUHIT (cathode) sa +. Kapag baliktad: SHORT CIRCUIT — puputok ang diode o ang fuse!',
    ],
    buhay: 'Parang "water hammer" sa tubo: kapag biglang isinara ang gripo, kumakalabog ang tubo dahil biglang hinarang ang tumatakbong tubig. Ang tagasalo (air chamber) ang sumasalo sa kalabog — iyan ang flyback diode sa kuryente.',
    takeaway: 'Lahat ng may coil (motor, relay, solenoid, valve) ay kailangan ng flyback diode — guhit papunta sa +. Kung wala, unti-unting papatayin ng spike ang MOSFET.',
    safety: ['Bago i-on: i-check na ang guhit ng diode ay nasa + na side ng motor.', 'Kapag nasira ang MOSFET dahil sa spike, kadalasan ay "short" ito — tuloy-tuloy nang aandar ang motor!'],
  },
  scene: { load: 'auger', usb: true },
  controls: ['scope'],
  parts: MOSFET_PARTS('IRLZ44N').filter(p => p.id !== 'd'),
  wires: MOSFET_WIRES({ diode: false }).map(w => ({ ...w, lock: true })),
  tray: [{ type: 'diode', x: { model: '1N5819' }, id: 'd' }],
  task: 'Walang flyback diode ang circuit na ito! (1) Patakbuhin (▶) at tingnan ang Oscilloscope sa METRO — makikita mo ang spike sa Drain. (2) Kunin ang diode sa tray at ikabit nang tama. (3) Kung nasira ang MOSFET, palitan ito. (4) SURIIN.',
  goals: [
    { id: 'g0', t: 'Makita ang spike (patakbuhin muna nang walang diode).', live: w => w.stats.spikes > 0, how: 'Patakbuhin muna nang WALANG diode (▶ I-upload o Suriin), tapos tingnan ang Metro → Oscilloscope.' },
    { id: 'g1', t: 'Ang pinakamataas na boltahe sa Drain ay mas mababa sa 20V.' },
    { id: 'g2', t: 'Gumagana pa rin ang PWM (umiikot ang motor).' },
    { id: 'g3', t: 'Walang nasira.' },
  ],
  code: {
    c: `// PWM: mabilis na ON-OFF-ON-OFF (490 beses bawat segundo)
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
}

void loop() {
  analogWrite(MOTOR, 180);   // mga 70% na bilis
  delay(3000);
  analogWrite(MOTOR, 0);
  delay(1000);
}
`,
    py: `# PWM: mabilis na ON-OFF-ON-OFF (490 beses bawat segundo)
MOTOR = 9

def setup():
    pinMode(MOTOR, OUTPUT)

def loop():
    analogWrite(MOTOR, 180)   # mga 70% na bilis
    delay(3000)
    analogWrite(MOTOR, 0)
    delay(1000)
`,
  },
  sol: { addParts: [P('d', 'diode', { model: '1N5819' })], wires: MOSFET_WIRES() },
  test: {
    secs: 8,
    check: ctx => {
      const vpk = C.maxOf(ctx, 'vds');
      return {
        g1: yes(vpk < 20, 'Umabot pa rin sa ' + vpk.toFixed(0) + 'V ang spike sa Drain. ' + (ctx.parts.some(p => p.type === 'diode') ? 'Tingnan ang direksyon ng diode: K (guhit) sa M+, A sa M−.' : 'Ikabit ang diode sa magkabilang dulo ng motor.')),
        g2: yes(C.maxOf(ctx, 'rpm') > 20, 'Hindi umikot ang motor.'),
        g3: noDamage(ctx),
      };
    },
  },
  hints: [
    'Sa METRO, piliin ang Oscilloscope. Ang dilaw na linya ay ang boltahe sa Drain.',
    'Kunin ang diode sa tray. Ikabit: Cathode (K, may guhit) → M+; Anode (A) → M−.',
    'Kung "NASIRA ANG MOSFET", pindutin ang "Palitan ang sira" — may gastos ito sa totoong buhay!',
  ],
  quiz: [
    { q: 'Bakit may spike kapag biglang pinatay ang kuryente ng motor?', o: ['Dahil may baterya', 'Dahil ayaw biglang tumigil ng kuryente sa coil (inductance)', 'Dahil sa code', 'Dahil malamig'], a: 1, why: 'Ang coil ay "nag-iimbak" ng enerhiya sa magnetic field. Kapag biglang pinutol, ilalabas nito iyon bilang mataas na boltahe.' },
    { q: 'Alin ang kailangan ng flyback diode?', o: ['LED', 'Motor, relay at solenoid (may coil)', 'Resistor', 'LCD'], a: 1, why: 'Lahat ng may coil (inductive load) ay gumagawa ng spike kapag pinatay.' },
    { q: 'Ano ang mangyayari kung BALIKTAD ang flyback diode?', o: ['Wala', 'Mas bibilis ang motor', 'Magiging short circuit: puputok ang diode o fuse', 'Mas tahimik ang motor'], a: 2, why: 'Kapag baliktad, direktang dumadaloy ang kuryente ng baterya sa diode — short circuit!' },
  ],
},
/* ---------------------------- M6 ---------------------------- */
{
  id: 'm6', ch: 2, title: 'PWM at Soft Start', sub: 'Eksaktong 100 g na pakain, walang biglang kuryente', xp: 180,
  lesson: {
    topic: 'ang PWM at ang "soft start"',
    bata: [
      'Hindi kayang magbigay ng Arduino ng "kalahating" boltahe. Ang ginagawa nito: napakabilis na ON-OFF. Iyan ang PWM (490 beses bawat segundo).',
      'analogWrite(9, 0) = laging OFF. analogWrite(9, 255) = laging ON. analogWrite(9, 128) = kalahati ng oras ay ON → mga kalahating bilis.',
      'May MINIMUM: kapag masyadong mababa (hal. 60–100), hindi kaya ng motor na itulak ang pakain — naka-stall lang ito at umiinit! Sa feeder natin, kailangan ng mga 110 pataas.',
      'Pagsisimula mula sa hinto, napakalaki ng kuryente (INRUSH) dahil hindi pa umiikot ang motor: kapag biglang 220, mga 3A ang tuktok at 1.7A ang karaniwan sa unang 20 ms.',
      'SOFT START: unti-unting itaas ang PWM (hal. 90 → 220 sa loob ng 1–1.5 s). Bumababa sa mga 1.2A ang karaniwan — mas mahaba ang buhay ng gearbox, fuse at baterya.',
      'KALIBRASYON: sa PWM 220, mga 18.8 gramo bawat segundo ang lumalabas. Kaya para sa 100 g: mga 5.3 segundo sa kabuuan.',
    ],
    buhay: 'Parang pagpapaandar ng jeep: hindi mo agad inaapakan nang buo ang silinyador mula sa hinto. Dahan-dahan para hindi mapuwersa ang makina at hindi matumba ang mga pasahero.',
    takeaway: 'Ang PWM ang "volume knob" ng motor. Gumamit ng soft start, iwasan ang masyadong mababang PWM (stall), at sukatin ang gramo bawat segundo para eksakto ang pakain.',
    safety: ['Huwag iwanang mababa ang PWM na hindi umiikot ang motor — stall iyan at umiinit.', 'Ang inrush current ang madalas magpaputok ng fuse at magpa-reset ng Arduino.'],
  },
  scene: { load: 'auger', usb: true },
  controls: ['scope'],
  parts: MOSFET_PARTS('IRLZ44N'),
  wires: MOSFET_WIRES().map(w => ({ ...w, lock: true })),
  task: 'Punan ang mga patlang (____) sa code: soft start mula 90 hanggang 220, tapos hayaang umikot hanggang lumabas ang mga 100 g, tapos patayin. Kalibrasyon: mga 18.8 g bawat segundo sa PWM 220.',
  goals: [
    { id: 'g1', t: 'Lumabas ang 100 g ± 12 g na pakain.' },
    { id: 'g2', t: 'Soft start: ang karaniwang kuryente (bawat 20 ms) sa pagsisimula ay hindi lumampas sa 1.4 A.' },
    { id: 'g3', t: 'Huminto ang motor sa dulo.' },
    { id: 'g4', t: 'Walang nasira at walang stall.' },
  ],
  code: {
    c: `// Eksaktong pakain na may SOFT START
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);

  // 1) SOFT START: dahan-dahang itaas ang bilis mula 90 hanggang 220
  for (int pwm = 90; pwm <= 220; pwm += ____) {
    analogWrite(MOTOR, pwm);
    delay(____);
  }

  // 2) Hayaang umikot hanggang lumabas ang mga 100 g (mga 18.8 g bawat segundo)
  delay(____);

  // 3) Patayin ang motor
  analogWrite(MOTOR, ____);
}

void loop() {
}
`,
    py: `# Eksaktong pakain na may SOFT START
MOTOR = 9

def setup():
    pinMode(MOTOR, OUTPUT)

    # 1) SOFT START: dahan-dahang itaas ang bilis mula 90 hanggang 220
    for pwm in range(90, 221, ____):
        analogWrite(MOTOR, pwm)
        delay(____)

    # 2) Hayaang umikot hanggang lumabas ang mga 100 g (mga 18.8 g bawat segundo)
    delay(____)

    # 3) Patayin ang motor
    analogWrite(MOTOR, ____)

def loop():
    pass
`,
  },
  sol: {
    c: `// Eksaktong pakain na may SOFT START
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);

  // 1) SOFT START: dahan-dahang itaas ang bilis mula 90 hanggang 220
  for (int pwm = 90; pwm <= 220; pwm += 10) {
    analogWrite(MOTOR, pwm);
    delay(100);
  }

  // 2) Hayaang umikot hanggang lumabas ang mga 100 g (mga 18.8 g bawat segundo)
  delay(4600);

  // 3) Patayin ang motor
  analogWrite(MOTOR, 0);
}

void loop() {
}
`,
    py: `# Eksaktong pakain na may SOFT START
MOTOR = 9

def setup():
    pinMode(MOTOR, OUTPUT)

    # 1) SOFT START: dahan-dahang itaas ang bilis mula 90 hanggang 220
    for pwm in range(90, 221, 10):
        analogWrite(MOTOR, pwm)
        delay(100)

    # 2) Hayaang umikot hanggang lumabas ang mga 100 g (mga 18.8 g bawat segundo)
    delay(4600)

    # 3) Patayin ang motor
    analogWrite(MOTOR, 0)

def loop():
    pass
`,
  },
  test: {
    secs: 11,
    check: ctx => {
      const g = ctx.w.feed.dispensed, end = ctx.tl[ctx.tl.length - 1];
      const stall = ctx.tl.some((s, k) => k > 4 && s.pins[9] > 0 && Math.abs(s.rpm) < 1 && ctx.tl.slice(Math.max(0, k - 10), k).every(x => x.pins[9] > 0 && Math.abs(x.rpm) < 1));
      return {
        g1: yes(g >= 88 && g <= 112, (g < 88 ? 'Kulang: ' : 'Sobra: ') + g.toFixed(1) + ' g ang lumabas. ' + (g < 88 ? 'Pahabain ang delay.' : 'Paikliin ang delay.') + ' (Tandaan: may lumalabas na rin habang nag-soft start.)'),
        g2: yes(C.maxOf(ctx, 'ia') <= 1.4, 'Umabot sa ' + C.maxOf(ctx, 'ia').toFixed(2) + ' A ang kuryente sa pagsisimula. Gawing mas dahan-dahan ang pagtaas (mas maliit na hakbang o mas mahabang delay).'),
        g3: yes(Math.abs(end.rpm) < 2 && end.pins[9] <= 0, 'Umaandar pa ang motor sa dulo. Patayin ito gamit ang analogWrite(MOTOR, 0).'),
        g4: stall ? 'May bahagi na naka-STALL ang motor (may PWM pero 0 rpm). Huwag magsimula sa masyadong mababang PWM nang matagal.' : noDamage(ctx),
      };
    },
  },
  hints: [
    'Hakbang: pwm += 10 at delay(100) → 14 na hakbang × 0.1 s = 1.4 s na soft start.',
    'May mga 12 g na lumalabas habang nag-soft start. Kaya mga 88 g pa: 88 ÷ 18.8 ≈ 4.7 s → delay(4600) hanggang delay(4700).',
    'Huling patlang: 0 (patay).',
  ],
  quiz: [
    { q: 'Ano ang ibig sabihin ng analogWrite(9, 128)?', o: ['9 volts', 'Naka-ON ang pin nang mga kalahati ng oras', '128 rpm', '128 gramo'], a: 1, why: '128 ÷ 255 ≈ 50% duty cycle.' },
    { q: 'Bakit kailangan ng soft start?', o: ['Para mas maraming kuryente', 'Para hindi biglang lumaki ang kuryente at hindi mapuwersa ang gearbox', 'Para gumana ang LCD', 'Walang dahilan'], a: 1, why: 'Sa soft start, unti-unting bumibilis ang motor kaya hindi biglang humihigop ng malaking kuryente.' },
    { q: 'Kung 18.8 g bawat segundo sa PWM 220, ilang segundo para sa 150 g?', o: ['Mga 3 s', 'Mga 8 s', 'Mga 15 s', 'Mga 1 s'], a: 1, why: '150 ÷ 18.8 ≈ 8 segundo.' },
  ],
},
/* ---------------------------- M7 ---------------------------- */
{
  id: 'm7', ch: 3, title: 'L298N: Pasulong at Paatras', sub: 'Ang H-bridge na motor driver', xp: 180,
  lesson: {
    topic: 'ang H-bridge (L298N)',
    bata: [
      'Para umatras ang motor, kailangang baliktarin ang + at −. Ang H-BRIDGE ay may 4 na switch na nakaayos na parang letrang H — kaya kayang baliktarin ng Arduino ang direksyon nang hindi ginagalaw ang wire.',
      'IN1 = HIGH at IN2 = LOW → PASULONG. IN1 = LOW at IN2 = HIGH → PAATRAS. Parehong LOW → HINTO.',
      'Ang ENA ang BILIS: analogWrite(ENA, 0 hanggang 255).',
      'May JUMPER (takip) sa ENA. Kapag nakakabit ito, laging buong bilis. TANGGALIN ito para ang Arduino ang magkontrol — kung hindi, mag-aaway ang 5V ng jumper at ang pin ng Arduino!',
      'Ang L298N ay may "voltage drop" na mga 2V at umiinit — kaya may heat sink (aluminyong palikpik) ito.',
      'Laging HUMINTO muna (0.3–0.5 s) bago umatras. Kapag biglang binaliktad habang umiikot, halos doble ang kuryente!',
      'Common ground pa rin: GND ng L298N → GND ng Arduino.',
    ],
    buhay: 'Parang kotse: hindi ka nagre-reverse habang tumatakbo pa nang pasulong — hihinto ka muna. Kung hindi, masisira ang transmission. Ganoon din ang gearbox ng motor.',
    takeaway: 'Sa L298N: IN1/IN2 = direksyon, ENA = bilis (tanggalin ang jumper). Huminto muna bago umatras.',
    safety: ['Tanggalin ang ENA jumper kapag ikakabit ang ENA sa pin ng Arduino.', 'Huwag hawakan ang heat sink habang gumagana — mainit ito.', 'Huwag ikabit ang 12V sa 5V terminal ng L298N.'],
  },
  scene: { load: 'auger', usb: true },
  controls: ['jumper'],
  parts: [P('u', 'uno'), P('b', 'bat12'), P('f', 'fuse', { amps: 3 }), P('m', 'motor'), P('h', 'l298n', { jumperENA: true })],
  wires: [W('b.P', 'f.1', T)],
  task: 'Ikabit ang L298N: + (pagkatapos ng fuse) → +12V, − → GND (at GND → GND ng Arduino), OUT1/OUT2 → motor, ENA → D9, IN1 → D8, IN2 → D7. Tanggalin ang ENA jumper. Tapos punan ang code para umatras.',
  goals: [
    { id: 'g1', t: 'Umiikot nang pasulong.' },
    { id: 'g2', t: 'Umiikot nang paatras.' },
    { id: 'g3', t: 'Huminto muna bago umatras (walang biglang pagbaliktad).' },
    { id: 'g4', t: 'Tinanggal ang ENA jumper at walang delikadong mali.' },
    { id: 'g5', t: 'Walang nasira.' },
  ],
  code: {
    c: `// L298N: pasulong, hinto, paatras
const int ENA = 9, IN1 = 8, IN2 = 7;

void pasulong(int bilis) {
  digitalWrite(IN1, HIGH);
  digitalWrite(IN2, LOW);
  analogWrite(ENA, bilis);
}

void paatras(int bilis) {
  digitalWrite(IN1, ____);
  digitalWrite(IN2, ____);
  analogWrite(ENA, bilis);
}

void hinto() {
  analogWrite(ENA, 0);
}

void setup() {
  pinMode(ENA, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
}

void loop() {
  pasulong(220);  delay(3000);
  hinto();        delay(500);
  paatras(180);   delay(1000);
  hinto();        delay(500);
}
`,
    py: `# L298N: pasulong, hinto, paatras
ENA = 9
IN1 = 8
IN2 = 7

def pasulong(bilis):
    digitalWrite(IN1, HIGH)
    digitalWrite(IN2, LOW)
    analogWrite(ENA, bilis)

def paatras(bilis):
    digitalWrite(IN1, ____)
    digitalWrite(IN2, ____)
    analogWrite(ENA, bilis)

def hinto():
    analogWrite(ENA, 0)

def setup():
    pinMode(ENA, OUTPUT)
    pinMode(IN1, OUTPUT)
    pinMode(IN2, OUTPUT)

def loop():
    pasulong(220)
    delay(3000)
    hinto()
    delay(500)
    paatras(180)
    delay(1000)
    hinto()
    delay(500)
`,
  },
  sol: { parts: L298_PARTS(), wires: L298_WIRES(), fill: ['LOW', 'HIGH'] },
  test: {
    secs: 10,
    check: ctx => {
      const ev = ctx.ev; let sudden = false;
      for (let k = 1; k < ev.length; k++) {
        if (ev[k].type === 'rev' || (ev[k].type === 'fwd' && ev.slice(0, k).some(e => e.type === 'rev'))) {
          const prev = ev[k - 1];
          if (prev.type !== 'stop' || ev[k].t - prev.t < 0.2) sudden = true;
        }
      }
      return {
        g1: yes(C.maxOf(ctx, 'rpm') > 25, 'Hindi umikot nang pasulong. Tingnan ang +12V, GND, OUT1/OUT2 at ENA.'),
        g2: yes(C.minOf(ctx, 'rpm') < -15, 'Hindi umatras ang motor. Sa paatras(): IN1 = LOW at IN2 = HIGH.'),
        g3: yes(!sudden, 'Biglang binaliktad ang motor habang umiikot pa! Maglagay ng hinto() at delay(300 o higit) bago magpalit ng direksyon.'),
        g4: yes(noCode(ctx, 'ena-jumper') && C.noBad(ctx), noCode(ctx, 'ena-jumper') ? diagOK(ctx) : 'Nakakabit pa ang ENA jumper habang naka-wire ang ENA sa D9. Tanggalin ang jumper.'),
        g5: noDamage(ctx),
      };
    },
  },
  hints: [
    'I-tap ang L298N at pindutin ang "ENA jumper: TANGGALIN".',
    'Power: Fuse dulo 2 → L298N +12V (makapal); − ng baterya → L298N GND (makapal); L298N GND → GND ng Arduino (manipis).',
    'Motor: OUT1 → M+, OUT2 → M− (makapal). Signal: D9 → ENA, D8 → IN1, D7 → IN2.',
    'Code: sa paatras(), IN1 = LOW at IN2 = HIGH.',
  ],
  quiz: [
    { q: 'Kung pasulong ang IN1=HIGH, IN2=LOW, ano ang para sa PAATRAS?', o: ['HIGH, HIGH', 'LOW, HIGH', 'HIGH, LOW', 'LOW, LOW'], a: 1, why: 'Binabaliktad lang ang dalawa: IN1 = LOW, IN2 = HIGH.' },
    { q: 'Bakit kailangang tanggalin ang ENA jumper kung ang Arduino ang kokontrol ng bilis?', o: ['Para gumanda', 'Dahil nakakabit ang ENA sa 5V ng jumper — mag-aaway ito at ang pin ng Arduino', 'Para lumamig', 'Hindi ito kailangan'], a: 1, why: 'Kapag LOW ang pin pero 5V ang jumper, malaking kuryente ang dadaan sa pin — puwedeng masira.' },
    { q: 'Ano ang dapat gawin bago baliktarin ang direksyon ng motor?', o: ['Bilisan pa', 'Huminto muna sandali', 'Tanggalin ang baterya', 'Wala'], a: 1, why: 'Ang biglang pagbaliktad ay nagdudulot ng malaking kuryente at puwersa sa gearbox.' },
  ],
},
/* ---------------------------- M8 ---------------------------- */
{
  id: 'm8', ch: 3, title: 'Anti-Bara: Bantay-Kuryente', sub: 'ACS712 current sensor laban sa jam', xp: 220,
  lesson: {
    topic: 'ang pagsukat ng kuryente para malaman kung nabara ang motor',
    bata: [
      'Kapag nabara ang auger, hindi na makaikot ang motor — pero tuloy ang kuryente, at lumalaki pa ito (stall current).',
      'Ang ACS712 ay "metro ng kuryente" na nababasa ng Arduino. Nakakabit ito sa pagitan ng L298N at ng motor: 2.5V kapag 0A, at nadadagdagan ng 0.185V bawat 1A (bumababa kapag pabaliktad ang kuryente, kaya gumamit ng abs()).',
      'Formula: volts = analogRead(A0) × 5.0 ÷ 1023, tapos amps = (volts − 2.5) ÷ 0.185.',
      'Normal na takbo: mga 0.7A. Kapag bara: mga 1.7A pataas (may "voltage drop" ang L298N kaya hindi umaabot sa 3A). Kaya ang LIMIT natin: 1.3A — may palugit sa magkabilang panig.',
      'Kapag bara: HINTO → UMATRAS nang sandali (para madurog ang buo-buong pakain) → HINTO → PASULONG ulit.',
      'Kapag 3 beses nang sinubukan at bara pa rin (baka BATO!), HUMINTO na at mag-ALARMA para tawagin ang tao. Huwag pilitin ang motor.',
      'Kumuha ng maraming sample at i-average (hal. 20) para hindi malito sa ingay ng PWM.',
    ],
    buhay: 'Parang ikaw kapag nagbubuhat at biglang may sumabit: hindi mo pipilitin hanggang mapunit ang braso mo. Titigil ka, aatras nang kaunti, susubukan ulit — at kung hindi talaga kaya, hihingi ka ng tulong.',
    takeaway: 'Sukatin ang kuryente para malaman kung nabara ang motor: huminto, umatras, subukan ulit — at kung hindi pa rin, alarma at humingi ng tulong. Ito ang nagliligtas sa motor at gearbox.',
    safety: ['Huwag kailanman ipasok ang kamay sa auger habang may power — patayin muna!', 'Ang 5A na ACS712 ay hanggang 5A lang.', 'Ang motor na naka-stall nang matagal ay masusunog.'],
  },
  scene: { load: 'auger', usb: true },
  controls: ['jam'],
  parts: GUARD_PARTS(),
  wires: GUARD_WIRES().map(w => ({ ...w, lock: true })),
  task: 'Tuloy-tuloy na umaandar ang auger. Sa ika-4 na segundo, mababara ito ng buo-buong pakain; sa ika-14, ng BATO. Isulat ang code: kapag lampas sa LIMIT ang kuryente → hinto, atras, hinto, pasulong. Kapag 3 subok na → hinto at BUZZER.',
  goals: [
    { id: 'g1', t: 'Naalis ang unang bara at tuloy ang pakain.' },
    { id: 'g2', t: 'Sa bato: huminto ang motor at tumunog ang alarma.' },
    { id: 'g3', t: 'Hindi lumampas sa 70°C ang motor.' },
    { id: 'g4', t: 'Walang nasira.' },
  ],
  code: {
    c: `// Anti-bara gamit ang ACS712
const int ENA = 9, IN1 = 8, IN2 = 7, BUZZER = 4;
const float LIMIT = 1.3;   // amps: lampas dito = bara
int subok = 0;             // ilang beses nang sinubukang alisin ang bara

float basaAmps() {
  long total = 0;
  for (int k = 0; k < 20; k++) total += analogRead(A0);
  float volts = total / 20.0 * 5.0 / 1023.0;
  return abs((volts - 2.5) / 0.185);   // abs: pareho ang pasulong at paatras
}
void pasulong(int b) { digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW); analogWrite(ENA, b); }
void paatras(int b)  { digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH); analogWrite(ENA, b); }
void hinto()         { analogWrite(ENA, 0); }

void setup() {
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT); pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
  pasulong(220);
}

void loop() {
  float a = basaAmps();
  Serial.println(a, 2);
  if (a > LIMIT) {
    // TODO 1: hinto(), delay(300), paatras(200), delay(800), hinto(), delay(300)
    // TODO 2: subok++ ... kapag subok >= 3: buzzer HIGH at huwag nang umandar
    // TODO 3: kung hindi pa 3: pasulong(220)
  }
  delay(100);
}
`,
    py: `# Anti-bara gamit ang ACS712
ENA = 9
IN1 = 8
IN2 = 7
BUZZER = 4
LIMIT = 1.3    # amps: lampas dito = bara
subok = 0      # ilang beses nang sinubukang alisin ang bara

def basaAmps():
    total = 0
    for k in range(20):
        total += analogRead(A0)
    volts = total / 20.0 * 5.0 / 1023.0
    return abs((volts - 2.5) / 0.185)   # abs: pareho ang pasulong at paatras

def pasulong(b):
    digitalWrite(IN1, HIGH)
    digitalWrite(IN2, LOW)
    analogWrite(ENA, b)

def paatras(b):
    digitalWrite(IN1, LOW)
    digitalWrite(IN2, HIGH)
    analogWrite(ENA, b)

def hinto():
    analogWrite(ENA, 0)

def setup():
    pinMode(ENA, OUTPUT)
    pinMode(IN1, OUTPUT)
    pinMode(IN2, OUTPUT)
    pinMode(BUZZER, OUTPUT)
    pasulong(220)

def loop():
    global subok
    a = basaAmps()
    print(a)
    if a > LIMIT:
        pass
        # TODO 1: hinto(), delay(300), paatras(200), delay(800), hinto(), delay(300)
        # TODO 2: subok += 1 ... kapag subok >= 3: buzzer HIGH at huwag nang umandar
        # TODO 3: kung hindi pa 3: pasulong(220)
    delay(100)
`,
  },
  sol: {
    c: `// Anti-bara gamit ang ACS712
const int ENA = 9, IN1 = 8, IN2 = 7, BUZZER = 4;
const float LIMIT = 1.3;   // amps: lampas dito = bara
int subok = 0;             // ilang beses nang sinubukang alisin ang bara

float basaAmps() {
  long total = 0;
  for (int k = 0; k < 20; k++) total += analogRead(A0);
  float volts = total / 20.0 * 5.0 / 1023.0;
  return abs((volts - 2.5) / 0.185);   // abs: pareho ang pasulong at paatras
}
void pasulong(int b) { digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW); analogWrite(ENA, b); }
void paatras(int b)  { digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH); analogWrite(ENA, b); }
void hinto()         { analogWrite(ENA, 0); }

void setup() {
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT); pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
  pasulong(220);
}

void loop() {
  float a = basaAmps();
  Serial.println(a, 2);
  if (a > LIMIT) {
    Serial.println("BARA!");
    hinto();       delay(300);
    paatras(200);  delay(800);
    hinto();       delay(300);
    subok++;
    if (subok >= 3) {
      Serial.println("Hindi maalis. Tumawag ng tao!");
      digitalWrite(BUZZER, HIGH);
      while (true) { delay(1000); }   // tumigil na; hintayin ang tao
    }
    pasulong(220);
  }
  delay(100);
}
`,
    py: `# Anti-bara gamit ang ACS712
ENA = 9
IN1 = 8
IN2 = 7
BUZZER = 4
LIMIT = 1.3    # amps: lampas dito = bara
subok = 0      # ilang beses nang sinubukang alisin ang bara

def basaAmps():
    total = 0
    for k in range(20):
        total += analogRead(A0)
    volts = total / 20.0 * 5.0 / 1023.0
    return abs((volts - 2.5) / 0.185)   # abs: pareho ang pasulong at paatras

def pasulong(b):
    digitalWrite(IN1, HIGH)
    digitalWrite(IN2, LOW)
    analogWrite(ENA, b)

def paatras(b):
    digitalWrite(IN1, LOW)
    digitalWrite(IN2, HIGH)
    analogWrite(ENA, b)

def hinto():
    analogWrite(ENA, 0)

def setup():
    pinMode(ENA, OUTPUT)
    pinMode(IN1, OUTPUT)
    pinMode(IN2, OUTPUT)
    pinMode(BUZZER, OUTPUT)
    pasulong(220)

def loop():
    global subok
    a = basaAmps()
    print(a)
    if a > LIMIT:
        print("BARA!")
        hinto()
        delay(300)
        paatras(200)
        delay(800)
        hinto()
        delay(300)
        subok += 1
        if subok >= 3:
            print("Hindi maalis. Tumawag ng tao!")
            digitalWrite(BUZZER, HIGH)
            while True:
                delay(1000)
        pasulong(220)
    delay(100)
`,
  },
  test: {
    secs: 26, events: [{ t: 4, do: 'jam', kind: 'clump' }, { t: 14, do: 'jam', kind: 'stone' }],
    check: ctx => {
      const mid = ctx.tl.filter(s => s.t >= 9 && s.t <= 13.5);
      const cleared = mid.length && mid.some(s => !s.jam) && mid.some(s => s.rpm > 20);
      const tail = ctx.tl.filter(s => s.t >= 24);
      return {
        g1: yes(cleared, 'Hindi naalis ang unang bara. Kapag lampas sa LIMIT: hinto → paatras(200) nang 800 ms → hinto → pasulong.'),
        g2: yes(tail.length && tail.every(s => Math.abs(s.rpm) < 1 && s.pins[9] <= 0) && tail.every(s => s.buzz), tail.every(s => s.buzz) ? 'Hindi tuluyang huminto ang motor (ENA dapat 0).' : 'Walang alarma! Kapag 3 subok na: digitalWrite(BUZZER, HIGH) at tumigil.'),
        g3: yes(C.maxOf(ctx, 'mT') < 70, 'Umabot sa ' + C.maxOf(ctx, 'mT').toFixed(0) + '°C ang motor — masyadong matagal itong naka-stall.'),
        g4: noDamage(ctx),
      };
    },
  },
  hints: [
    'TODO 1 ay eksaktong 6 na utos: hinto(); delay(300); paatras(200); delay(800); hinto(); delay(300);',
    'TODO 2: subok++; if (subok >= 3) { digitalWrite(BUZZER, HIGH); while (true) { delay(1000); } }',
    'TODO 3: pagkatapos ng if, ilagay ang pasulong(220); para umandar ulit.',
  ],
  quiz: [
    { q: 'Ano ang output ng ACS712 (5A) kapag 0A ang dumadaan?', o: ['0 V', '2.5 V', '5 V', '12 V'], a: 1, why: 'Nasa gitna (2.5V) ang zero para masukat din ang pabaliktad na kuryente.' },
    { q: 'Kung 3.0V ang basa mula sa ACS712, ilang amps?', o: ['0.5 A', '2.7 A', '1.6 A', '5 A'], a: 1, why: '(3.0 − 2.5) ÷ 0.185 = 2.7 A — bara iyan!' },
    { q: 'Ano ang tamang gawin kapag bara pa rin pagkatapos ng ilang subok?', o: ['Pilitin hanggang umikot', 'Huminto at mag-alarma para tumawag ng tao', 'Itaas ang PWM sa 255', 'Tanggalin ang fuse'], a: 1, why: 'Ang pagpilit ay susunog sa motor o babasag sa gearbox. Mas mura ang tumawag ng tao.' },
  ],
},
/* ---------------------------- M9 ---------------------------- */
{
  id: 'm9', ch: 4, title: 'millis(): Huwag Patulugin ang Arduino', sub: 'Sabay na pakain sa iskedyul at button', xp: 200,
  lesson: {
    topic: 'ang millis() at ang paggawa ng maraming bagay nang sabay',
    bata: [
      'Ang delay(20000) ay parang pagtulog nang 20 segundo: habang tulog, hindi napapansin ng Arduino kahit pindutin mo ang button.',
      'Ang millis() ay parang relo: sinasabi nito kung ilang millisecond na mula nang buksan ang Arduino.',
      'Sa halip na matulog, paulit-ulit na sumisilip sa relo ang Arduino: "Oras na ba?" Kung hindi pa, gagawa muna ng iba — tulad ng pagbasa ng button.',
      'Pattern: if (millis() − huli >= 20000) { huli = millis(); magpakain(); }',
      'Gamitin ang "unsigned long" para sa oras mula sa millis().',
      'Ganito rin sa pagpatay ng motor: tandaan kung KAILAN nagsimula, at patayin kapag lumipas na ang 3 segundo — nang hindi humihinto ang loop.',
    ],
    buhay: 'Kapag nagsasaing ka, hindi ka nakatitig sa kaldero nang 20 minuto. Sumisilip ka lang sa orasan paminsan-minsan habang naghuhugas ng plato o sumasagot sa tawag. Iyan ang millis().',
    takeaway: 'Iwasan ang mahabang delay() sa automation. Gumamit ng millis() para sabay-sabay na magawa ang maraming trabaho — at laging handa ang Arduino sa button o sensor.',
    safety: ['Sa totoong feeder, laging may "emergency stop" na button — dapat agad itong napapansin ng code (bawal ang mahabang delay).'],
  },
  scene: { load: 'auger', usb: true },
  controls: ['button'],
  parts: [...MOSFET_PARTS('IRLZ44N'), P('k', 'button')],
  wires: [...MOSFET_WIRES(), W('k.1', 'u.D6'), W('k.2', 'u.GND2')].map(w => ({ ...w, lock: true })),
  task: 'Ang code ay may delay(20000) kaya "bingi" ito sa button. Isulat ulit gamit ang millis(): (1) pakain nang 3 s tuwing 20 s, at (2) kapag pinindot ang button, agad na pakain nang 3 s. Pipindutin ng pagsusuri ang button sa ika-8 at ika-30 segundo.',
  goals: [
    { id: 'g1', t: 'Sumagot ang motor sa button sa loob ng 0.3 s.' },
    { id: 'g2', t: 'May pakain tuwing 20 s (mga ika-20 at ika-40 segundo).' },
    { id: 'g3', t: 'Bawat pakain ay mga 3 segundo lang.' },
    { id: 'g4', t: 'Walang nasira.' },
  ],
  code: {
    c: `// Pakain tuwing 20 s + button (may problema: "bingi" sa button!)
const int MOTOR = 9, BUTTON = 6;

void magpakain() {
  analogWrite(MOTOR, 220);
  delay(3000);
  analogWrite(MOTOR, 0);
}

void setup() {
  pinMode(MOTOR, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);   // LOW kapag pinindot
}

void loop() {
  delay(20000);                    // maghintay ng 20 s ... habang tulog, bingi sa button!
  magpakain();                     // nakatakdang pakain
  if (digitalRead(BUTTON) == LOW) {
    magpakain();                   // manual na pakain
  }
}
`,
    py: `# Pakain tuwing 20 s + button (may problema: "bingi" sa button!)
MOTOR = 9
BUTTON = 6

def magpakain():
    analogWrite(MOTOR, 220)
    delay(3000)
    analogWrite(MOTOR, 0)

def setup():
    pinMode(MOTOR, OUTPUT)
    pinMode(BUTTON, INPUT_PULLUP)   # LOW kapag pinindot

def loop():
    delay(20000)                    # maghintay ng 20 s ... habang tulog, bingi sa button!
    magpakain()                     # nakatakdang pakain
    if digitalRead(BUTTON) == LOW:
        magpakain()                 # manual na pakain
`,
  },
  sol: {
    c: `// Pakain tuwing 20 s + button gamit ang millis()
const int MOTOR = 9, BUTTON = 6;
const unsigned long PAGITAN = 20000;   // 20 s sa pagitan ng pakain
const unsigned long TAGAL = 3000;      // 3 s bawat pakain
unsigned long huliPakain = 0;
unsigned long simulaMotor = 0;
bool umaandar = false;

void simulan() {
  analogWrite(MOTOR, 220);
  simulaMotor = millis();
  umaandar = true;
}

void setup() {
  pinMode(MOTOR, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
}

void loop() {
  unsigned long ngayon = millis();
  if (ngayon - huliPakain >= PAGITAN) {         // oras na ba?
    huliPakain = ngayon;
    simulan();
  }
  if (digitalRead(BUTTON) == LOW && !umaandar) { // pinindot ang button
    simulan();
  }
  if (umaandar && ngayon - simulaMotor >= TAGAL) { // 3 s na ba?
    analogWrite(MOTOR, 0);
    umaandar = false;
  }
}
`,
    py: `# Pakain tuwing 20 s + button gamit ang millis()
MOTOR = 9
BUTTON = 6
PAGITAN = 20000   # 20 s sa pagitan ng pakain
TAGAL = 3000      # 3 s bawat pakain
huliPakain = 0
simulaMotor = 0
umaandar = False

def simulan():
    global simulaMotor, umaandar
    analogWrite(MOTOR, 220)
    simulaMotor = millis()
    umaandar = True

def setup():
    pinMode(MOTOR, OUTPUT)
    pinMode(BUTTON, INPUT_PULLUP)

def loop():
    global huliPakain, umaandar
    ngayon = millis()
    if ngayon - huliPakain >= PAGITAN:
        huliPakain = ngayon
        simulan()
    if digitalRead(BUTTON) == LOW and not umaandar:
        simulan()
    if umaandar and ngayon - simulaMotor >= TAGAL:
        analogWrite(MOTOR, 0)
        umaandar = False
`,
  },
  test: {
    secs: 46,
    events: [{ t: 8, do: 'press', id: 'k' }, { t: 8.4, do: 'release', id: 'k' }, { t: 30.5, do: 'press', id: 'k' }, { t: 30.9, do: 'release', id: 'k' }],
    check: ctx => {
      const F = feeds(ctx, 0.8);
      const near = (a, b) => F.find(f => f.t >= a && f.t <= b);
      const b1 = near(8, 8.3), b2 = near(30.5, 30.8);
      const s1 = near(19.6, 21.6), s2 = near(39.6, 41.6);
      const long = F.find(f => f.end - f.t > 3.8 || f.end - f.t < 2.3);
      return {
        g1: yes(b1 && b2, 'Hindi agad sumagot sa button (pinindot sa ' + (b1 ? '30.5' : '8.0') + ' s). Huwag gumamit ng mahabang delay(); basahin ang button sa bawat ikot ng loop.'),
        g2: yes(s1 && s2, 'Walang pakain sa mga ika-20 at ika-40 segundo. Gamitin ang: if (millis() − huliPakain >= 20000).'),
        g3: yes(!long, long ? 'May pakain na ' + (long.end - long.t).toFixed(1) + ' s ang haba. Dapat mga 3 s lang.' : true),
        g4: noDamage(ctx),
      };
    },
  },
  hints: [
    'Gumawa ng mga variable: unsigned long huliPakain = 0, simulaMotor = 0; bool umaandar = false;',
    'Sa loop: kung (millis() − huliPakain >= 20000) → huliPakain = millis() at simulan ang motor.',
    'Kung pinindot ang button (LOW) at hindi umaandar → simulan. Kung umaandar at millis() − simulaMotor >= 3000 → patayin.',
  ],
  quiz: [
    { q: 'Ano ang problema sa delay(20000) sa loob ng loop()?', o: ['Wala', 'Hindi napapansin ng Arduino ang button habang naghihintay', 'Nasusunog ang Arduino', 'Bumibilis ang motor'], a: 1, why: 'Habang nasa delay, walang ibang ginagawa ang Arduino.' },
    { q: 'Ano ang ibinibigay ng millis()?', o: ['Ang temperatura', 'Ilang millisecond na mula nang buksan ang Arduino', 'Ang oras ng araw (6:00)', 'Ang bilis ng motor'], a: 1, why: 'Parang relo na nagsimula sa 0 nang buksan ang Arduino.' },
    { q: 'Anong uri ng variable ang tamang lalagyan ng millis()?', o: ['int', 'unsigned long', 'bool', 'char'], a: 1, why: 'Napakalaki ng numero (umaabot ng bilyon) kaya unsigned long.' },
  ],
},
/* ---------------------------- M10 ---------------------------- */
{
  id: 'm10', ch: 4, title: 'RTC at LCD: Pakain sa Tamang Oras', sub: 'I2C, orasan na may baterya, at ang bug ng paulit-ulit na pakain', xp: 220,
  lesson: {
    topic: 'ang RTC (real-time clock), LCD at I2C',
    bata: [
      'Ang millis() ay bumabalik sa 0 kapag nawalan ng kuryente. Ang RTC (DS3231) ay totoong orasan na may sariling maliit na baterya — hindi nawawala ang oras.',
      'Ang RTC at LCD ay gumagamit ng I2C: 2 wire lang para sa data — SDA (data) at SCL (clock). Sa Arduino Uno: SDA = A4, SCL = A5.',
      'Puwedeng magsalo ang maraming module sa iisang SDA at SCL — bawat isa ay may sariling "address" (ang LCD ay 0x27).',
      'Sa code: rtc.now() ang kasalukuyang oras; ngayon.hour() at ngayon.minute() ang oras at minuto.',
      'ANG BUG: kung "if (hour == 6 && minute == 0) magpakain();" lang, tatakbo ito nang PAULIT-ULIT sa buong isang minuto ng 6:00 — umaapaw ang labangan!',
      'ANG LUNAS: tandaan kung anong oras ka huling nagpakain (huliOras). Magpakain lang kung iba ang oras ngayon sa huliOras.',
    ],
    buhay: 'Parang pag-inom ng gamot tuwing 6 ng umaga: kapag tumingin ka sa relo nang 6:00 at uminom ka, tapos tumingin ulit nang 6:00 pa rin (30 segundo lang ang lumipas)... hindi ka iinom ulit, di ba? Kasi TANDA mo na uminom ka na.',
    takeaway: 'Gumamit ng RTC para sa oras ng pakain, at laging magtabi ng "huliOras" (o flag) para isang beses lang tumakbo ang bawat iskedyul.',
    safety: ['Ang I2C module ay 5V — huwag ikabit sa 12V.', 'SDA sa SDA, SCL sa SCL: kapag nagpalit, walang sagot ang module.'],
  },
  scene: { load: 'auger', usb: true, clock0: 5 * 3600 + 58 * 60 },
  controls: ['clock'],
  parts: [...MOSFET_PARTS('IRLZ44N'), P('r', 'rtc'), P('l', 'lcd')],
  wires: MOSFET_WIRES().map(w => ({ ...w, lock: true })),
  task: 'Ikabit ang RTC at LCD sa I2C (VCC → 5V, GND → GND, SDA → A4, SCL → A5 — puwedeng idugtong ang LCD sa mga terminal ng RTC). Tapos ayusin ang bug: dapat EKSAKTONG 3 pakain (6:00, 12:00, 17:00). Lalaktawan ng pagsusuri ang orasan papunta sa bawat iskedyul.',
  goals: [
    { id: 'g1', t: 'Gumagana ang RTC at LCD (tamang I2C).' },
    { id: 'g2', t: 'Ipinapakita ng LCD ang oras.' },
    { id: 'g3', t: 'Eksaktong 3 pakain: 6:00, 12:00 at 17:00.' },
    { id: 'g4', t: 'Walang nasira at walang umapaw.' },
  ],
  code: {
    c: `// Pakain sa tamang oras gamit ang RTC (may BUG!)
#include <Wire.h>
#include <RTClib.h>
#include <LiquidCrystal_I2C.h>

RTC_DS3231 rtc;
LiquidCrystal_I2C lcd(0x27, 16, 2);
const int MOTOR = 9;

void magpakain() {
  analogWrite(MOTOR, 220);
  delay(5000);
  analogWrite(MOTOR, 0);
}

void ipakitaOras(DateTime t) {
  lcd.setCursor(0, 0);
  lcd.print("Oras: ");
  lcd.print(t.hour());
  lcd.print(":");
  if (t.minute() < 10) lcd.print("0");
  lcd.print(t.minute());
  lcd.print("   ");
}

void setup() {
  Wire.begin();
  rtc.begin();
  lcd.init();
  lcd.backlight();
  pinMode(MOTOR, OUTPUT);
}

void loop() {
  DateTime ngayon = rtc.now();
  ipakitaOras(ngayon);
  int oras = ngayon.hour();
  // BUG: paulit-ulit itong magpapakain sa buong 1 minuto!
  if ((oras == 6 || oras == 12 || oras == 17) && ngayon.minute() == 0) {
    magpakain();
  }
  delay(1000);
}
`,
    py: `# Pakain sa tamang oras gamit ang RTC (may BUG!)
rtc = RTC_DS3231()
lcd = LiquidCrystal_I2C(0x27, 16, 2)
MOTOR = 9

def magpakain():
    analogWrite(MOTOR, 220)
    delay(5000)
    analogWrite(MOTOR, 0)

def ipakitaOras(t):
    lcd.setCursor(0, 0)
    lcd.print("Oras: ")
    lcd.print(t.hour())
    lcd.print(":")
    if t.minute() < 10:
        lcd.print("0")
    lcd.print(t.minute())
    lcd.print("   ")

def setup():
    Wire.begin()
    rtc.begin()
    lcd.init()
    lcd.backlight()
    pinMode(MOTOR, OUTPUT)

def loop():
    ngayon = rtc.now()
    ipakitaOras(ngayon)
    oras = ngayon.hour()
    # BUG: paulit-ulit itong magpapakain sa buong 1 minuto!
    if (oras == 6 or oras == 12 or oras == 17) and ngayon.minute() == 0:
        magpakain()
    delay(1000)
`,
  },
  sol: {
    wires: [...MOSFET_WIRES(), W('r.VCC', 'u.V5'), W('r.GND', 'u.GND2'), W('r.SDA', 'u.A4'), W('r.SCL', 'u.A5'), W('l.VCC', 'r.VCC'), W('l.GND', 'r.GND'), W('l.SDA', 'r.SDA'), W('l.SCL', 'r.SCL')],
    c: `// Pakain sa tamang oras gamit ang RTC (ayos na)
#include <Wire.h>
#include <RTClib.h>
#include <LiquidCrystal_I2C.h>

RTC_DS3231 rtc;
LiquidCrystal_I2C lcd(0x27, 16, 2);
const int MOTOR = 9;
int huliOras = -1;   // anong oras ang huling pakain

void magpakain() {
  analogWrite(MOTOR, 220);
  delay(5000);
  analogWrite(MOTOR, 0);
}

void ipakitaOras(DateTime t) {
  lcd.setCursor(0, 0);
  lcd.print("Oras: ");
  lcd.print(t.hour());
  lcd.print(":");
  if (t.minute() < 10) lcd.print("0");
  lcd.print(t.minute());
  lcd.print("   ");
}

void setup() {
  Wire.begin();
  rtc.begin();
  lcd.init();
  lcd.backlight();
  pinMode(MOTOR, OUTPUT);
}

void loop() {
  DateTime ngayon = rtc.now();
  ipakitaOras(ngayon);
  int oras = ngayon.hour();
  if ((oras == 6 || oras == 12 || oras == 17) && ngayon.minute() == 0 && oras != huliOras) {
    huliOras = oras;    // tandaan: tapos na ang pakain sa oras na ito
    magpakain();
  }
  delay(1000);
}
`,
    py: `# Pakain sa tamang oras gamit ang RTC (ayos na)
rtc = RTC_DS3231()
lcd = LiquidCrystal_I2C(0x27, 16, 2)
MOTOR = 9
huliOras = -1   # anong oras ang huling pakain

def magpakain():
    analogWrite(MOTOR, 220)
    delay(5000)
    analogWrite(MOTOR, 0)

def ipakitaOras(t):
    lcd.setCursor(0, 0)
    lcd.print("Oras: ")
    lcd.print(t.hour())
    lcd.print(":")
    if t.minute() < 10:
        lcd.print("0")
    lcd.print(t.minute())
    lcd.print("   ")

def setup():
    Wire.begin()
    rtc.begin()
    lcd.init()
    lcd.backlight()
    pinMode(MOTOR, OUTPUT)

def loop():
    global huliOras
    ngayon = rtc.now()
    ipakitaOras(ngayon)
    oras = ngayon.hour()
    if (oras == 6 or oras == 12 or oras == 17) and ngayon.minute() == 0 and oras != huliOras:
        huliOras = oras    # tandaan: tapos na ang pakain sa oras na ito
        magpakain()
    delay(1000)
`,
  },
  test: {
    secs: 240,
    events: [{ t: 3, do: 'clock', tod: 5 * 3600 + 59 * 60 + 50 }, { t: 80, do: 'clock', tod: 11 * 3600 + 59 * 60 + 50 }, { t: 160, do: 'clock', tod: 16 * 3600 + 59 * 60 + 50 }],
    check: ctx => {
      const F = feeds(ctx, 0.8), m = ctx.m;
      const ok3 = F.length === 3 && F.every((f, k) => Math.floor(f.tod / 3600) === [6, 12, 17][k] && Math.floor(f.tod % 3600 / 60) === 0);
      const lcdT = ctx.tl.some(s => s.lcd && s.t > 5 && new RegExp('\\b' + Math.floor(s.tod / 3600) + ':[0-5]\\d').test(s.lcd.join(' ')));
      const i2c = m.i2cOK('rtc') && m.i2cOK('lcd');
      return {
        g1: yes(i2c, m.i2cOK('rtc') ? 'Walang sagot ang LCD: ' + m.i2cWhy('lcd') : 'Walang sagot ang RTC: ' + m.i2cWhy('rtc')),
        g2: yes(lcdT, 'Hindi lumabas ang oras sa LCD.'),
        g3: yes(ok3, F.length > 3 ? F.length + ' beses nagpakain! Paulit-ulit sa loob ng iisang minuto — gumamit ng huliOras.' : F.length < 3 ? F.length + ' lang ang pakain. Dapat sa 6:00, 12:00 at 17:00.' : 'Mali ang oras ng mga pakain: ' + F.map(f => hm(f.tod)).join(', ')),
        g4: yes(C.noDamage(ctx) && ctx.w.feed.waste < 1, C.noDamage(ctx) ? 'Umapaw ang labangan — sobrang pakain.' : damageWhy(ctx)),
      };
    },
  },
  hints: [
    'RTC: VCC → 5V, GND → GND, SDA → A4, SCL → A5. LCD: idugtong sa VCC, GND, SDA at SCL ng RTC.',
    'Magdagdag ng  int huliOras = -1;  sa itaas (bago ang setup).',
    'Sa if, idagdag ang  && oras != huliOras  at sa loob: huliOras = oras;  bago ang magpakain().',
  ],
  quiz: [
    { q: 'Anong pin ng Arduino Uno ang SDA at SCL?', o: ['D2 at D3', 'A4 at A5', 'D9 at D10', '5V at GND'], a: 1, why: 'Sa Uno, A4 = SDA at A5 = SCL.' },
    { q: 'Bakit RTC at hindi millis() ang gamit para sa oras ng araw?', o: ['Mas mura', 'May sariling baterya ang RTC kaya hindi nawawala ang oras kapag nag-brownout', 'Mas mabilis', 'Wala'], a: 1, why: 'Bumabalik sa 0 ang millis() tuwing nagre-reset ang Arduino.' },
    { q: 'Paano iiwasan ang paulit-ulit na pakain sa iisang minuto?', o: ['Dagdagan ang delay', 'Tandaan ang huling oras ng pakain (huliOras) at huwag ulitin', 'Tanggalin ang RTC', 'Gumamit ng mas malakas na motor'], a: 1, why: 'Ang "flag" o huliOras ang nagsasabing tapos na ang pakain sa oras na iyon.' },
  ],
},
/* ---------------------------- M11 ---------------------------- */
{
  id: 'm11', ch: 4, title: 'Timbangan at Sensor ng Laman', sub: 'HX711 load cell at HC-SR04 ultrasonic', xp: 220,
  lesson: {
    topic: 'ang pagsukat ng pakain gamit ang timbangan at ultrasonic sensor',
    bata: [
      'Ang pakain ayon sa ORAS (segundo) ay hula lang: kapag basa o kaunti na ang laman, nag-iiba ang lumalabas. Mas eksakto kung TITIMBANGIN.',
      'Ang LOAD CELL ay metal na bahagyang bumabaluktot sa bigat. Napakaliit ng signal nito, kaya may HX711 na nagpapalaki at nagbabasa nito.',
      'Sa code: timbangan.tare() — gawing 0 ang timbang ngayon. timbangan.get_units() — ilang gramo na ang nadagdag.',
      'CLOSED LOOP: paandarin ang motor HABANG kulang pa sa target ang timbang — huminto kapag naabot. May TIMEOUT (hal. 60 s) para hindi umikot nang walang hanggan kapag ubos na ang laman.',
      'Ang HC-SR04 ay nagpapadala ng tunog (ultrasonic) at sinusukat kung gaano katagal bumalik: layo (cm) = microseconds ÷ 58.',
      'Nakakabit ito sa takip ng hopper: kapag MALAYO ang laman (lampas 30 cm), ibig sabihin ay MABABA na — mag-alarma para punuin.',
    ],
    buhay: 'Parang pagbili ng bigas: mas sigurado ka kapag tinimbang (1 kilo) kaysa "isang sandok" lang. At parang pagsilip sa sako ng bigas: kapag malalim na ang tingin mo, malapit nang maubos — bibili ka na.',
    takeaway: 'Sukatin, huwag hulaan: timbangan para sa eksaktong pakain (may timeout), at sensor ng laman para sa babala bago maubos.',
    safety: ['Ang HX711 at HC-SR04 ay 5V lang.', 'Laging may timeout ang motor loop — kapag sira ang sensor, hindi dapat umikot nang walang katapusan ang motor.'],
  },
  scene: { load: 'auger', usb: true, hopper: 6000, clock0: 4 * 3600 },
  controls: ['hopper'],
  parts: [...MOSFET_PARTS('IRLZ44N'), P('x', 'hx711'), P('s', 'sonar'), P('z', 'buzzer')],
  wires: [...MOSFET_WIRES(), W('x.VCC', 'u.V5'), W('x.GND', 'u.GND2'), W('x.DT', 'u.D3'), W('x.SCK', 'u.D2')].map(w => ({ ...w, lock: true })),
  task: 'Ikabit ang HC-SR04 (VCC → 5V, GND → GND, TRIG → D11, ECHO → D12) at ang buzzer (+ → D4, − → GND). Punan ang code: magpakain hanggang 500 g ayon sa timbangan, at mag-alarma kapag mababa na ang hopper (lampas 30 cm).',
  goals: [
    { id: 'g1', t: 'Lumabas ang 500 g ± 40 g ayon sa timbangan.' },
    { id: 'g2', t: 'Tahimik ang alarma habang marami pa ang laman.' },
    { id: 'g3', t: 'Tumunog ang alarma nang bumaba ang laman ng hopper.' },
    { id: 'g4', t: 'Walang nasira.' },
  ],
  code: {
    c: `// Pakain ayon sa TIMBANG + babala kapag mababa ang hopper
#include <HX711.h>
HX711 timbangan;
const int MOTOR = 9, TRIG = 11, ECHO = 12, BUZZER = 4;
const float TARGET = 500;   // gramo
bool tapos = false;

long layoCm() {             // layo ng laman mula sa sensor (cm)
  digitalWrite(TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 30000);
  return us / 58;
}

void setup() {
  Serial.begin(9600);
  timbangan.begin(3, 2);       // DT = D3, SCK = D2
  timbangan.set_scale(420.0);  // kalibrasyon: 420 bawat gramo
  timbangan.tare();            // gawing 0 ang timbang ngayon
  pinMode(MOTOR, OUTPUT); pinMode(TRIG, OUTPUT); pinMode(BUZZER, OUTPUT);
}

void loop() {
  // 1) Pakain hanggang TARGET (may 60 s na timeout)
  if (!tapos) {
    analogWrite(MOTOR, 220);
    unsigned long t0 = millis();
    while (timbangan.get_units(1) < ____ && millis() - t0 < 60000) { }
    analogWrite(MOTOR, 0);
    tapos = true;
  }
  // 2) Antas ng hopper: lampas 30 cm = mababa → alarma
  long cm = layoCm();
  Serial.println(cm);
  if (cm > ____) digitalWrite(BUZZER, HIGH);
  else digitalWrite(BUZZER, LOW);
  delay(500);
}
`,
    py: `# Pakain ayon sa TIMBANG + babala kapag mababa ang hopper
timbangan = HX711()
MOTOR = 9
TRIG = 11
ECHO = 12
BUZZER = 4
TARGET = 500   # gramo
tapos = False

def layoCm():   # layo ng laman mula sa sensor (cm)
    digitalWrite(TRIG, LOW)
    delayMicroseconds(2)
    digitalWrite(TRIG, HIGH)
    delayMicroseconds(10)
    digitalWrite(TRIG, LOW)
    us = pulseIn(ECHO, HIGH, 30000)
    return us // 58

def setup():
    timbangan.begin(3, 2)        # DT = D3, SCK = D2
    timbangan.set_scale(420.0)   # kalibrasyon: 420 bawat gramo
    timbangan.tare()             # gawing 0 ang timbang ngayon
    pinMode(MOTOR, OUTPUT)
    pinMode(TRIG, OUTPUT)
    pinMode(BUZZER, OUTPUT)

def loop():
    global tapos
    # 1) Pakain hanggang TARGET (may 60 s na timeout)
    if not tapos:
        analogWrite(MOTOR, 220)
        t0 = millis()
        while timbangan.get_units(1) < ____ and millis() - t0 < 60000:
            pass
        analogWrite(MOTOR, 0)
        tapos = True
    # 2) Antas ng hopper: lampas 30 cm = mababa → alarma
    cm = layoCm()
    print(cm)
    if cm > ____:
        digitalWrite(BUZZER, HIGH)
    else:
        digitalWrite(BUZZER, LOW)
    delay(500)
`,
  },
  sol: {
    wires: [...MOSFET_WIRES(), W('x.VCC', 'u.V5'), W('x.GND', 'u.GND2'), W('x.DT', 'u.D3'), W('x.SCK', 'u.D2'),
      W('s.VCC', 'x.VCC'), W('s.GND', 'x.GND'), W('s.TRIG', 'u.D11'), W('s.ECHO', 'u.D12'), W('u.D4', 'z.P'), W('z.N', 'u.GND2')],
    fill: ['TARGET', '30'],
  },
  test: {
    secs: 52, events: [{ t: 40, do: 'hopper', g: 1500 }],
    check: ctx => {
      const tr = C.at(ctx, 38).trough;
      const quiet = ctx.tl.filter(s => s.t > 6 && s.t < 39.5), loud = ctx.tl.filter(s => s.t > 42.5);
      return {
        g1: yes(tr >= 460 && tr <= 540, (tr < 460 ? 'Kulang' : 'Sobra') + ': ' + tr.toFixed(0) + ' g ang nasa labangan. ' + (tr < 50 ? 'Gumagana ba ang HX711 at ang motor?' : 'Ihambing ang get_units() sa TARGET.')),
        g2: yes(quiet.length && quiet.every(s => !s.buzz), 'Tumunog ang alarma kahit marami pa ang laman. Tingnan ang hangganan (30 cm) at ang wiring ng HC-SR04.'),
        g3: yes(loud.length && loud.some(s => s.buzz), 'Hindi tumunog ang alarma nang bumaba ang laman. Tingnan ang HC-SR04 (TRIG D11, ECHO D12) at ang buzzer (D4).'),
        g4: noDamage(ctx),
      };
    },
  },
  hints: [
    'HC-SR04: VCC → 5V (o sa VCC ng HX711), GND → GND, TRIG → D11, ECHO → D12. Buzzer: + → D4, − → GND.',
    'Unang patlang: TARGET (ihambing ang timbang sa 500 g).',
    'Ikalawang patlang: 30 (cm). Mas malayo ang laman = mas mababa.',
  ],
  quiz: [
    { q: 'Para saan ang timbangan.tare()?', o: ['Para patayin ang motor', 'Para gawing 0 ang kasalukuyang timbang (hal. ang labangan)', 'Para magpakain', 'Para sa LCD'], a: 1, why: 'Ang tare ang "zero" — para ang masusukat lang ay ang pakaing idadagdag.' },
    { q: 'Kung 1740 microseconds ang balik ng HC-SR04, ilang cm ang layo?', o: ['3 cm', '30 cm', '58 cm', '174 cm'], a: 1, why: '1740 ÷ 58 = 30 cm.' },
    { q: 'Bakit kailangan ng timeout sa loop ng motor?', o: ['Para bumilis', 'Para hindi umikot nang walang katapusan kapag ubos na ang laman o sira ang sensor', 'Para sa ilaw', 'Hindi kailangan'], a: 1, why: 'Kapag hindi tumataas ang timbang (ubos o sira), dapat huminto pa rin ang motor.' },
  ],
},
];

/* ---------------------------- M12: FINAL ---------------------------- */
const FINAL_C = `// PATUKABOT — ang buong feeder (30 manok)
#include <Wire.h>
#include <RTClib.h>
#include <LiquidCrystal_I2C.h>

RTC_DS3231 rtc;
LiquidCrystal_I2C lcd(0x27, 16, 2);
const int ENA = 9, IN1 = 8, IN2 = 7, BUZZER = 4, BUTTON = 6, TRIG = 11, ECHO = 12;
const float GPS = 13.9;      // gramo bawat segundo sa PWM 220 (sinukat sa L298N)
const float LIMIT = 1.3;     // amps: bara
int huliOras = -1;
float kulang = 0;            // gramo na hindi pa naibibigay
bool alarma = false;

float basaAmps() {
  long total = 0;
  for (int k = 0; k < 20; k++) total += analogRead(A0);
  return abs((total / 20.0 * 5.0 / 1023.0 - 2.5) / 0.185);
}
long layoCm() {
  digitalWrite(TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 30000) / 58;
}
void pasulong(int b) { digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW); analogWrite(ENA, b); }
void paatras(int b)  { digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH); analogWrite(ENA, b); }
void hinto()         { analogWrite(ENA, 0); }

// Magpakain ng "gramo". Ibinabalik kung ilang gramo ang HINDI naibigay (0 = tapos).
float magpakain(float gramo) {
  // TODO: soft start, tapos umikot nang (gramo / GPS) segundo.
  //       Bawat 100 ms, basahin ang kuryente; kapag bara → hinto/atras/hinto/pasulong.
  //       Kapag 3 subok na → hinto() at ibalik ang natitirang gramo.
  return gramo;
}

void ipakita(DateTime t) {
  lcd.setCursor(0, 0);
  lcd.print(t.hour()); lcd.print(":");
  if (t.minute() < 10) lcd.print("0");
  lcd.print(t.minute());
  lcd.print(alarma ? " TULONG! " : " OK      ");
}

void setup() {
  Wire.begin(); rtc.begin();
  lcd.init(); lcd.backlight();
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(BUZZER, OUTPUT); pinMode(TRIG, OUTPUT); pinMode(BUTTON, INPUT_PULLUP);
}

void loop() {
  DateTime t = rtc.now();
  ipakita(t);
  // TODO 1: kapag alarma: BUZZER HIGH, at kapag pinindot ng tagapag-alaga ang BUTTON → alarma = false, BUZZER LOW.
  // TODO 2: kapag mababa ang hopper (layoCm() > 30) → alarma = true.
  // TODO 3: iskedyul (6, 10, 14): kapag oras na at hindi pa nagpapakain sa oras na ito → kulang += 1150.
  // TODO 4: kapag may kulang at walang alarma → kulang = magpakain(kulang); kapag may natira pa → alarma = true.
  delay(1000);
}
`;
const FINAL_SOL_C = `// PATUKABOT — ang buong feeder (30 manok)
#include <Wire.h>
#include <RTClib.h>
#include <LiquidCrystal_I2C.h>

RTC_DS3231 rtc;
LiquidCrystal_I2C lcd(0x27, 16, 2);
const int ENA = 9, IN1 = 8, IN2 = 7, BUZZER = 4, BUTTON = 6, TRIG = 11, ECHO = 12;
const float GPS = 13.9;      // gramo bawat segundo sa PWM 220 (sinukat sa L298N)
const float LIMIT = 1.3;     // amps: bara
int huliOras = -1;
float kulang = 0;            // gramo na hindi pa naibibigay
bool alarma = false;

float basaAmps() {
  long total = 0;
  for (int k = 0; k < 20; k++) total += analogRead(A0);
  return abs((total / 20.0 * 5.0 / 1023.0 - 2.5) / 0.185);
}
long layoCm() {
  digitalWrite(TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 30000) / 58;
}
void pasulong(int b) { digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW); analogWrite(ENA, b); }
void paatras(int b)  { digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH); analogWrite(ENA, b); }
void hinto()         { analogWrite(ENA, 0); }

// Magpakain ng "gramo". Ibinabalik kung ilang gramo ang HINDI naibigay (0 = tapos).
float magpakain(float gramo) {
  for (int p = 90; p <= 220; p += 10) { pasulong(p); delay(50); }   // soft start
  float natira = gramo;
  int subok = 0;
  while (natira > 0) {
    delay(100);
    natira -= GPS * 0.1;
    if (basaAmps() > LIMIT) {                  // BARA!
      hinto(); delay(300); paatras(200); delay(800); hinto(); delay(300);
      subok++;
      if (subok >= 3) { hinto(); return natira; }
      pasulong(220);
    }
  }
  hinto();
  return 0;
}

void ipakita(DateTime t) {
  lcd.setCursor(0, 0);
  lcd.print(t.hour()); lcd.print(":");
  if (t.minute() < 10) lcd.print("0");
  lcd.print(t.minute());
  lcd.print(alarma ? " TULONG! " : " OK      ");
}

void setup() {
  Wire.begin(); rtc.begin();
  lcd.init(); lcd.backlight();
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(BUZZER, OUTPUT); pinMode(TRIG, OUTPUT); pinMode(BUTTON, INPUT_PULLUP);
}

void loop() {
  DateTime t = rtc.now();
  ipakita(t);
  if (alarma) {                                   // 1) naghihintay ng tao
    digitalWrite(BUZZER, HIGH);
    if (digitalRead(BUTTON) == LOW) { alarma = false; digitalWrite(BUZZER, LOW); }
    delay(200);
    return;
  }
  if (layoCm() > 30) { alarma = true; return; }  // 2) mababa ang hopper
  int h = t.hour();                               // 3) iskedyul
  if ((h == 6 || h == 10 || h == 14) && h != huliOras) {
    huliOras = h;
    kulang += 1150;
  }
  if (kulang > 0) {                               // 4) magpakain
    kulang = magpakain(kulang);
    if (kulang > 0) alarma = true;
  }
  delay(1000);
}
`;
const FINAL_PY = `# PATUKABOT — ang buong feeder (30 manok)
rtc = RTC_DS3231()
lcd = LiquidCrystal_I2C(0x27, 16, 2)
ENA = 9
IN1 = 8
IN2 = 7
BUZZER = 4
BUTTON = 6
TRIG = 11
ECHO = 12
GPS = 13.9      # gramo bawat segundo sa PWM 220 (sinukat sa L298N)
LIMIT = 1.3     # amps: bara
huliOras = -1
kulang = 0      # gramo na hindi pa naibibigay
alarma = False

def basaAmps():
    total = 0
    for k in range(20):
        total += analogRead(A0)
    return abs((total / 20.0 * 5.0 / 1023.0 - 2.5) / 0.185)

def layoCm():
    digitalWrite(TRIG, LOW)
    delayMicroseconds(2)
    digitalWrite(TRIG, HIGH)
    delayMicroseconds(10)
    digitalWrite(TRIG, LOW)
    return pulseIn(ECHO, HIGH, 30000) // 58

def pasulong(b):
    digitalWrite(IN1, HIGH)
    digitalWrite(IN2, LOW)
    analogWrite(ENA, b)

def paatras(b):
    digitalWrite(IN1, LOW)
    digitalWrite(IN2, HIGH)
    analogWrite(ENA, b)

def hinto():
    analogWrite(ENA, 0)

# Magpakain ng "gramo". Ibinabalik kung ilang gramo ang HINDI naibigay (0 = tapos).
def magpakain(gramo):
    # TODO: soft start, tapos umikot nang (gramo / GPS) segundo.
    #       Bawat 100 ms, basahin ang kuryente; kapag bara: hinto/atras/hinto/pasulong.
    #       Kapag 3 subok na: hinto() at ibalik ang natitirang gramo.
    return gramo

def ipakita(t):
    lcd.setCursor(0, 0)
    lcd.print(t.hour())
    lcd.print(":")
    if t.minute() < 10:
        lcd.print("0")
    lcd.print(t.minute())
    if alarma:
        lcd.print(" TULONG! ")
    else:
        lcd.print(" OK      ")

def setup():
    Wire.begin()
    rtc.begin()
    lcd.init()
    lcd.backlight()
    pinMode(ENA, OUTPUT)
    pinMode(IN1, OUTPUT)
    pinMode(IN2, OUTPUT)
    pinMode(BUZZER, OUTPUT)
    pinMode(TRIG, OUTPUT)
    pinMode(BUTTON, INPUT_PULLUP)

def loop():
    global huliOras, kulang, alarma
    t = rtc.now()
    ipakita(t)
    # TODO 1: kapag alarma: BUZZER HIGH; kapag pinindot ang BUTTON: alarma = False, BUZZER LOW.
    # TODO 2: kapag mababa ang hopper (layoCm() > 30): alarma = True.
    # TODO 3: iskedyul (6, 10, 14): kapag oras na at hindi pa nagpapakain sa oras na ito: kulang += 1150.
    # TODO 4: kapag may kulang at walang alarma: kulang = magpakain(kulang); kapag may natira pa: alarma = True.
    delay(1000)
`;
const FINAL_SOL_PY = `# PATUKABOT — ang buong feeder (30 manok)
rtc = RTC_DS3231()
lcd = LiquidCrystal_I2C(0x27, 16, 2)
ENA = 9
IN1 = 8
IN2 = 7
BUZZER = 4
BUTTON = 6
TRIG = 11
ECHO = 12
GPS = 13.9      # gramo bawat segundo sa PWM 220 (sinukat sa L298N)
LIMIT = 1.3     # amps: bara
huliOras = -1
kulang = 0      # gramo na hindi pa naibibigay
alarma = False

def basaAmps():
    total = 0
    for k in range(20):
        total += analogRead(A0)
    return abs((total / 20.0 * 5.0 / 1023.0 - 2.5) / 0.185)

def layoCm():
    digitalWrite(TRIG, LOW)
    delayMicroseconds(2)
    digitalWrite(TRIG, HIGH)
    delayMicroseconds(10)
    digitalWrite(TRIG, LOW)
    return pulseIn(ECHO, HIGH, 30000) // 58

def pasulong(b):
    digitalWrite(IN1, HIGH)
    digitalWrite(IN2, LOW)
    analogWrite(ENA, b)

def paatras(b):
    digitalWrite(IN1, LOW)
    digitalWrite(IN2, HIGH)
    analogWrite(ENA, b)

def hinto():
    analogWrite(ENA, 0)

# Magpakain ng "gramo". Ibinabalik kung ilang gramo ang HINDI naibigay (0 = tapos).
def magpakain(gramo):
    for p in range(90, 221, 10):     # soft start
        pasulong(p)
        delay(50)
    natira = gramo
    subok = 0
    while natira > 0:
        delay(100)
        natira -= GPS * 0.1
        if basaAmps() > LIMIT:       # BARA!
            hinto()
            delay(300)
            paatras(200)
            delay(800)
            hinto()
            delay(300)
            subok += 1
            if subok >= 3:
                hinto()
                return natira
            pasulong(220)
    hinto()
    return 0

def ipakita(t):
    lcd.setCursor(0, 0)
    lcd.print(t.hour())
    lcd.print(":")
    if t.minute() < 10:
        lcd.print("0")
    lcd.print(t.minute())
    if alarma:
        lcd.print(" TULONG! ")
    else:
        lcd.print(" OK      ")

def setup():
    Wire.begin()
    rtc.begin()
    lcd.init()
    lcd.backlight()
    pinMode(ENA, OUTPUT)
    pinMode(IN1, OUTPUT)
    pinMode(IN2, OUTPUT)
    pinMode(BUZZER, OUTPUT)
    pinMode(TRIG, OUTPUT)
    pinMode(BUTTON, INPUT_PULLUP)

def loop():
    global huliOras, kulang, alarma
    t = rtc.now()
    ipakita(t)
    if alarma:                        # 1) naghihintay ng tao
        digitalWrite(BUZZER, HIGH)
        if digitalRead(BUTTON) == LOW:
            alarma = False
            digitalWrite(BUZZER, LOW)
        delay(200)
        return
    if layoCm() > 30:                 # 2) mababa ang hopper
        alarma = True
        return
    h = t.hour()                      # 3) iskedyul
    if (h == 6 or h == 10 or h == 14) and h != huliOras:
        huliOras = h
        kulang += 1150
    if kulang > 0:                    # 4) magpakain
        kulang = magpakain(kulang)
        if kulang > 0:
            alarma = True
    delay(1000)
`;

/* Si Mang Ambo, ang tagapag-alaga: kapag tumunog ang alarma nang 3 s, darating siya pagkalipas ng 5 minuto.
   Inaalis niya ang bato (kung PATAY ang motor), pinupuno ang hopper kung mababa, at pinipindot ang button. */
export function farmerHook() {
  let since = -1, due = -1, pressT = -1;
  return (w, rec) => {
    rec.farmer = rec.farmer || [];
    if (pressT >= 0 && w.t >= pressT) { w.pressButton('k', false); pressT = -1; }
    if (due >= 0) {
      if (w.t >= due) {
        due = -1; since = -1;
        const v = { t: w.t, tod: w.timeOfDay(), did: [] };
        if (w.feed.jam && w.feed.jam.type === 'stone') {
          if (w.removeStone() === 'ok') v.did.push('stone'); else { v.did.push('danger'); w.note('farmer-danger' + Math.floor(w.t), 'bad', 'Si Mang Ambo: "Umaandar pa ang motor! Hindi ko maaalis ang bato — delikado sa kamay!" Patayin muna ang motor bago mag-alarma.'); }
        }
        if (w.feed.hopper < 5000) { w.feed.hopper = 11000; w.once.delete('empty'); v.did.push('refill'); }
        w.note('farmer' + Math.floor(w.t), 'info', 'Dumating si Mang Ambo (tagapag-alaga)' + (v.did.includes('stone') ? ', inalis ang bato' : '') + (v.did.includes('refill') ? ', pinuno ang hopper' : '') + ', at pinindot ang button.');
        w.pressButton('k', true); pressT = w.t + 1.0;
        rec.farmer.push(v);
      }
      return;
    }
    if (w.buzz) { if (since < 0) since = w.t; if (w.t - since >= 3) due = w.t + 300; } else since = -1;
  };
}
// Bara sa ika-n na pakain ng araw (n mula 1), pagkalipas ng "after" na segundo ng pag-ikot
export function jamOnFeed(day, n, after, kind) {
  let count = 0, runStart = -1, lastStop = -1e9, done = false, curDay = -1;
  return (w, rec) => {
    if (done) return;
    const d = w.farm.day;
    if (d !== curDay) { curDay = d; count = 0; }
    const run = w.meters.rpm > 3;
    if (run && runStart < 0) { runStart = w.t; if (w.t - lastStop > 60) count++; }
    if (!run && runStart >= 0) { runStart = -1; lastStop = w.t; }
    if (run && d === day && count === n && w.t - runStart >= after) { w.injectJam(kind); done = true; }
  };
}

const t0 = 5 * 3600 + 59 * 60;  // simula: 5:59 ng umaga, Araw 1
// Fast-forward: kapag tahimik ang feeder nang 3 minuto, lumaktaw sa 20 s bago ang 6:00, 10:00, 14:00 o hatinggabi.
// Tapos na ang pagsubok kapag nabilang na ang 2 araw.
const FINAL_FF = [[6 * 3600, 10 * 3600, 14 * 3600, { tod: 0, lead: -5 }], { quiet: 180, lead: 20, done: w => w.farm.fedPct.length >= 2 }];
MISSIONS.push({
  id: 'm12', ch: 5, title: 'Final: PatukaBot sa Manukan', sub: '30 manok, 2 araw, bara, bato at paubos na pakain', xp: 400, final: true,
  lesson: {
    topic: 'ang buong automatic chicken feeder',
    bata: [
      'Ang 30 manok ay kumakain ng mga 115 g bawat isa sa isang araw: 30 × 115 = 3,450 g bawat araw.',
      'Hatiin sa 3 pakain (6:00, 10:00, 14:00): mga 1,150 g bawat isa. Sa L298N, mga 13.9 g bawat segundo sa PWM 220, kaya mga 83 segundo ng pag-ikot.',
      'Bakit mas mabagal kaysa sa MOSFET (18.8 g/s)? Ang L298N ay kumakain ng mga 2V sa loob nito (mainit ang heatsink!). Kaya laging SUKATIN ang totoong bilis ng sarili mong makina — iyan ang tinatawag na kalibrasyon.',
      'Ang orasan (RTC) ang nagsasabi kung kailan. Ang "huliOras" ang pumipigil sa paulit-ulit na pakain.',
      'Ang bantay-kuryente (ACS712) ang nakakaalam kung may bara. Atras-abante para sa buo-buong pakain; alarma kapag bato.',
      'Ang sensor ng laman (HC-SR04) ang nagbababala bago maubos ang pakain.',
      'Kapag may alarma: PATAYIN ang motor, tumunog, at hintayin si Mang Ambo (tagapag-alaga). Kapag pinindot niya ang button, ituloy ang naiwang pakain.',
      'Ang LCD ang "mukha" ng feeder: oras at kalagayan (OK o TULONG).',
    ],
    buhay: 'Ganito ang totoong automatic feeder sa mga manukan sa probinsya: nakakabit sa 12V na baterya na may solar panel, nagpapakain sa oras, at tumatawag (buzzer, ilaw o text) kapag may problema — para makatulog nang mahimbing ang may-ari.',
    takeaway: 'Ang mahusay na automation ay hindi lang "umiikot ang motor": nasa tamang oras, tamang dami, may proteksyon laban sa bara at init, at humihingi ng tulong kapag kailangan.',
    safety: ['Laging patay ang motor bago mag-alarma — ligtas na makakalapit ang tao.', 'May fuse at makapal na wire sa baterya.', 'Hindi lalampas sa 70°C ang motor.'],
  },
  scene: { load: 'auger', usb: false, charger: true, hopper: 6000, trough: 0, clock0: t0, farm: true },
  ff: FINAL_FF,
  controls: ['speed', 'jam', 'hopper'],
  parts: [...GUARD_PARTS(), P('r', 'rtc'), P('l', 'lcd'), P('s', 'sonar'), P('k', 'button')],
  wires: [...GUARD_WIRES(), W('f.2', 'u.VIN'),
    W('r.VCC', 'u.V5'), W('r.GND', 'u.GND2'), W('r.SDA', 'u.A4'), W('r.SCL', 'u.A5'),
    W('l.VCC', 'r.VCC'), W('l.GND', 'r.GND'), W('l.SDA', 'r.SDA'), W('l.SCL', 'r.SCL'),
    W('s.VCC', 'c.VCC'), W('s.GND', 'c.GND'), W('s.TRIG', 'u.D11'), W('s.ECHO', 'u.D12'), W('k.1', 'u.D6'), W('k.2', 'z.N')].map(w => ({ ...w, lock: true })),
  hooks: () => [farmerHook()],
  task: 'Kumpletuhin ang code ng PatukaBot. Susubukin ito nang 2 araw (pinabilis: nilalaktawan ang mga oras na tahimik ang feeder): pakain sa 6:00, 10:00 at 14:00, may buo-buong pakain na babara sa Araw 1, BATO sa Araw 2, at mauubos ang hopper. Si Mang Ambo ay darating 5 minuto pagkatapos tumunog ang alarma.',
  goals: [
    { id: 'g1', t: 'Busog ang mga manok: 90% pataas ng kailangan bawat araw.' },
    { id: 'g2', t: 'Walang nasira, at hindi lumampas sa 70°C ang motor.' },
    { id: 'g3', t: 'Naalis ang bara at nag-alarma sa bato at sa paubos na hopper.', bonus: true },
    { id: 'g4', t: 'Kaunting sayang na pakain (300 g pababa).', bonus: true },
    { id: 'g5', t: 'Ipinapakita ng LCD ang oras.', bonus: true },
  ],
  code: { c: FINAL_C, py: FINAL_PY },
  sol: { c: FINAL_SOL_C, py: FINAL_SOL_PY },
  test: {
    secs: 12000, sample: 2, minLoop: 0.05,
    progress: w => Math.min(1, ((w.farm.day - 1) + Math.max(0, Math.min(1, (w.timeOfDay() - 5.9 * 3600) / (8.6 * 3600)))) / 2),
    events: [
      { t: 0, do: 'fn', fn: (w, rec) => { rec.hooks.push(farmerHook(), jamOnFeed(1, 2, 20, 'clump'), jamOnFeed(2, 1, 12, 'stone'), fastForward(...FINAL_FF)); } },
    ],
    check: ctx => {
      const R = ctx.w.farm, fed = R.fedPct.slice(0, 2), farmer = ctx.rec ? (ctx.rec.farmer || []) : [];
      const minFed = fed.length ? Math.min(...fed) : 0;
      const stoneOK = farmer.some(v => v.did.includes('stone')), refill = farmer.some(v => v.did.includes('refill'));
      const lcdT = ctx.tl.some(s => s.lcd && new RegExp('\\b' + Math.floor(s.tod / 3600) + ':[0-5]\\d').test(s.lcd.join(' ')));
      ctx.report = { fed, eggs: R.eggsTotal + (R.eggsPending || 0), waste: ctx.w.feed.waste, cost: ctx.w.stats.cost, farmer, maxT: C.maxOf(ctx, 'mT') };
      return {
        g1: yes(fed.length >= 2 && minFed >= 0.9, 'Gutom ang mga manok: ' + fed.map((f, k) => 'Araw ' + (k + 1) + ' = ' + Math.round(f * 100) + '%').join(', ') + '. Dapat 3 pakain na tig-1150 g, at ituloy ang naiwang pakain pagkatapos ng alarma.'),
        g2: yes(C.noDamage(ctx) && C.maxOf(ctx, 'mT') < 70, C.noDamage(ctx) ? 'Umabot sa ' + C.maxOf(ctx, 'mT').toFixed(0) + '°C ang motor.' : damageWhy(ctx)),
        g3: yes(stoneOK && refill, !stoneOK ? 'Hindi naalis ang bato: dapat PATAY ang motor at tumutunog ang alarma para makalapit si Mang Ambo.' : 'Hindi nag-alarma nang paubos na ang hopper (layoCm() > 30).'),
        g4: yes(ctx.w.feed.waste <= 300, Math.round(ctx.w.feed.waste) + ' g ang nasayang (umapaw o nabulok sa labangan).'),
        g5: yes(lcdT, 'Hindi lumabas ang oras sa LCD.'),
      };
    },
  },
  hints: [
    'Simulan sa magpakain(): kopyahin ang soft start at ang anti-bara mula sa Misyon 6 at 8. Bawasan ang "natira" ng GPS × 0.1 bawat 100 ms.',
    'TODO 1: if (alarma) { digitalWrite(BUZZER, HIGH); if (digitalRead(BUTTON) == LOW) { alarma = false; digitalWrite(BUZZER, LOW); } delay(200); return; }',
    'TODO 3: int h = t.hour(); if ((h == 6 || h == 10 || h == 14) && h != huliOras) { huliOras = h; kulang += 1150; }',
    'TODO 4: if (kulang > 0) { kulang = magpakain(kulang); if (kulang > 0) alarma = true; }',
  ],
  quiz: [
    { q: 'Ilang gramo bawat araw ang kailangan ng 30 manok kung 115 g bawat isa?', o: ['345 g', '1,150 g', '3,450 g', '11,500 g'], a: 2, why: '30 × 115 = 3,450 g.' },
    { q: 'Bakit dapat PATAY ang motor bago tumawag ng tao?', o: ['Para makatipid', 'Para ligtas na maipasok ng tao ang kamay sa auger', 'Para tumahimik', 'Hindi kailangan'], a: 1, why: 'Ang auger ay puwedeng makasugat. Laging patay ang power bago ayusin.' },
    { q: 'Ano ang pinakamahalagang aral sa PatukaBot?', o: ['Laging buong bilis ang motor', 'Hindi lang dapat umandar ang motor — dapat may proteksyon, tamang oras at tamang dami', 'Hindi kailangan ng fuse', 'Puwede ang motor sa pin ng Arduino'], a: 1, why: 'Ligtas, tama sa oras, tama sa dami, at may babala — iyan ang mahusay na automation.' },
  ],
});

export function missionById(id) { return MISSIONS.find(m => m.id === id) || null; }
