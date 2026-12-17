/* dojo.js — Debug Dojo: mga sirang feeder mula sa "totoong buhay". Hanapin ang mali, ayusin, at patunayan. */
import { C } from './tester.js';
import { P, W, MOSFET_PARTS, MOSFET_WIRES, follows } from './content.js';

const T = 'thick';
const yes = (cond, why) => (cond ? true : why);
const noDamage = ctx => (C.noDamage(ctx) ? true : 'May nasira: ' + C.damageText(ctx).join(', ') + '. Basahin ang Talaan.');
const diagOK = ctx => { const b = ctx.diag.find(d => d.lvl === 'bad'); return b ? 'May delikadong mali pa: ' + b.msg : true; };
const lock = ws => ws.map(w => ({ ...w }));

const BLINK = {
  c: `// Subok ng motor: 2 s ON, 2 s OFF
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
}

void loop() {
  digitalWrite(MOTOR, HIGH);
  delay(2000);
  digitalWrite(MOTOR, LOW);
  delay(2000);
}
`,
  py: `# Subok ng motor: 2 s ON, 2 s OFF
MOTOR = 9

def setup():
    pinMode(MOTOR, OUTPUT)

def loop():
    digitalWrite(MOTOR, HIGH)
    delay(2000)
    digitalWrite(MOTOR, LOW)
    delay(2000)
`,
};
const worksCheck = (extra = {}) => ({
  secs: 9,
  check: ctx => {
    const f = follows(ctx, 9);
    return {
      g1: yes(f.onOK, 'Hindi pa rin umiikot nang maayos ang motor kapag HIGH ang D9.'),
      g2: yes(f.offOK, 'Hindi humihinto ang motor kapag LOW ang D9.'),
      g3: [diagOK(ctx), noDamage(ctx)].find(x => x !== true) || true,
      ...Object.fromEntries(Object.entries(extra).map(([k, fn]) => [k, fn(ctx)])),
    };
  },
});
const G3 = [
  { id: 'g1', t: 'Umiikot ang motor kapag HIGH.' },
  { id: 'g2', t: 'Humihinto ang motor kapag LOW.' },
  { id: 'g3', t: 'Walang delikadong mali at walang nasira.' },
];

export const DOJO = [
{
  id: 'd1', dojo: true, title: 'Nagre-reset Tuwing Aandar', xp: 120,
  symptom: 'Sabi ni Ka Berto: "Tuwing aandar ang motor, kumukurap ang ilaw ng Arduino at nagsisimula ulit ang program. Minsan hindi na nakakonekta ang USB sa laptop ko!"',
  cause: 'Ang motor ay kumukuha ng kuryente sa 5V pin ng Arduino imbes na sa 12V na baterya. Mahigit 1A ang hinihigop nito sa pagsisimula — bumabagsak ang 5V (brownout) kaya nagre-reset ang Arduino, at nagti-trip ang USB polyfuse.',
  aral: 'Laging hiwalay na power supply (baterya) para sa motor, may fuse. Ang 5V ng Arduino ay para lang sa maliliit na sensor.',
  scene: { load: 'auger', usb: true },
  parts: MOSFET_PARTS(),
  wires: lock([W('b.P', 'f.1', T), W('u.V5', 'm.P'), W('m.N', 'q.D', T), W('q.S', 'b.N', T), W('b.N', 'u.GND'),
    W('u.D9', 'rg.1'), W('rg.2', 'q.G'), W('q.G', 'rp.1'), W('rp.2', 'q.S'), W('d.K', 'm.P'), W('d.A', 'm.N')]),
  goals: [...G3, { id: 'g4', t: 'Hindi na nagre-reset ang Arduino.' }],
  code: BLINK,
  sol: { wires: MOSFET_WIRES() },
  test: worksCheck({ g4: ctx => yes(ctx.w.stats.resets === 0, 'Nag-reset pa rin ang Arduino nang ' + ctx.w.stats.resets + ' beses.') }),
  hints: ['Saan kumukuha ng kuryente ang M+ ng motor? Sundan ang wire.', 'Burahin ang wire na 5V → M+. Ikabit ang M+ sa dulo 2 ng fuse (makapal na wire).'],
},
{
  id: 'd2', dojo: true, title: 'Ayaw Umandar ang Motor', xp: 120,
  symptom: 'Sabi ni Aling Nena: "Tama raw ang code, umiilaw ang Arduino, may 5V sa pin D9 — pero hindi gumagalaw ang motor. Bago naman ang MOSFET!"',
  cause: 'Walang COMMON GROUND: hindi nakadugtong ang GND ng Arduino sa − ng baterya. Ang 5V sa Gate ay walang "batayan" kaugnay ng Source, kaya hindi bumubukas ang MOSFET.',
  aral: 'Kapag dalawa ang power supply (USB at baterya), laging pagdugtungin ang kanilang GND.',
  scene: { load: 'auger', usb: true },
  parts: MOSFET_PARTS(),
  wires: lock(MOSFET_WIRES({ common: false })),
  goals: G3,
  code: BLINK,
  sol: { wires: MOSFET_WIRES() },
  test: worksCheck(),
  hints: ['Sukatin ang Vgs ng MOSFET sa METRO. Ano ang "zero" ng 5V ng Arduino?', 'Magdagdag ng wire: GND ng Arduino → − ng baterya (o Source ng MOSFET).'],
},
{
  id: 'd3', dojo: true, title: 'Kusang Kumikislot ang Motor', xp: 150,
  symptom: 'Sabi ni Mang Isko: "Hindi sumusunod ang motor sa iskedyul. Minsan umiikot nang kusa nang ilang segundo, tapos hihinto. Para bang may multo!"',
  cause: 'Dalawa ang mali: (1) pin 10 ang nasa code pero sa D9 nakakabit ang Gate, kaya walang nag-uutos sa Gate; (2) walang 10kΩ pulldown, kaya "lumulutang" ang Gate at kumukuha ito ng ingay — kusang bumubukas-sara ang MOSFET.',
  aral: 'Siguraduhing tugma ang pin sa code at sa wiring, at laging may pulldown na 10kΩ sa Gate.',
  scene: { load: 'auger', usb: true },
  parts: MOSFET_PARTS().filter(p => p.id !== 'rp'),
  wires: lock(MOSFET_WIRES({ pulldown: false })),
  tray: [{ type: 'res', x: { ohms: 10000 }, id: 'rp' }],
  goals: [
    { id: 'g1', t: 'Sumusunod ang motor sa utos ng code (ON at OFF).' },
    { id: 'g2', t: 'May pulldown — hindi na lumulutang ang Gate.' },
    { id: 'g3', t: 'Walang nasira.' },
  ],
  code: {
    c: BLINK.c.replace('const int MOTOR = 9;', 'const int MOTOR = 10;'),
    py: BLINK.py.replace('MOTOR = 9', 'MOTOR = 10'),
  },
  sol: { addParts: [P('rp', 'res', { ohms: 10000 })], wires: MOSFET_WIRES(), c: BLINK.c, py: BLINK.py },
  test: {
    secs: 9,
    check: ctx => {
      const ok = [9, 10].some(p => { const f = follows(ctx, p); return f.onOK && f.offOK; });
      const floating = ctx.log.some(e => e.code === 'float') || ctx.diag.some(d => d.code === 'nopulldown');
      return {
        g1: yes(ok, 'Hindi pa rin sumusunod ang motor. Tugma ba ang pin sa code (const int MOTOR) at ang pin na nakakabit sa 220Ω?'),
        g2: yes(!floating, 'Lumulutang pa rin ang Gate. Ikabit ang 10kΩ mula Gate papuntang Source/GND.'),
        g3: noDamage(ctx),
      };
    },
  },
  hints: ['Tingnan ang code: anong pin ang MOTOR? Tingnan ang wiring: saang pin nakakabit ang 220Ω?', 'Kunin ang 10kΩ sa tray: isang dulo sa Gate, isang dulo sa Source.'],
},
{
  id: 'd4', dojo: true, title: 'Laging Umaandar Kahit LOW', xp: 150,
  symptom: 'Sabi ni Kuya Jun: "Pagkakabit ko ng baterya, umandar agad ang motor at hindi na tumigil — kahit tanggalin ko pa ang USB ng Arduino!"',
  cause: 'Baliktad ang DRAIN at SOURCE ng MOSFET. May "body diode" sa loob ng bawat MOSFET (mula Source papuntang Drain). Kapag baliktad, dumadaan ang kuryente sa diode na ito — walang kontrol ang Gate.',
  aral: 'Tingnan ang pinout sa datasheet: sa IRLZ44N (nakaharap ang sulat), G-D-S mula kaliwa. Drain sa motor, Source sa GND.',
  scene: { load: 'auger', usb: true },
  parts: MOSFET_PARTS(),
  wires: lock([W('b.P', 'f.1', T), W('f.2', 'm.P', T), W('m.N', 'q.S', T), W('q.D', 'b.N', T), W('b.N', 'u.GND'),
    W('u.D9', 'rg.1'), W('rg.2', 'q.G'), W('q.G', 'rp.1'), W('rp.2', 'q.S'), W('d.K', 'm.P'), W('d.A', 'm.N')]),
  goals: G3,
  code: BLINK,
  sol: { wires: MOSFET_WIRES() },
  test: worksCheck(),
  hints: ['Saang terminal ng MOSFET nakakabit ang M−? At ang − ng baterya?', 'M− → Drain (D). Source (S) → − ng baterya. Ang pulldown ay Gate → Source.'],
},
{
  id: 'd5', dojo: true, title: 'Pumuputok ang Fuse', xp: 150,
  symptom: 'Sabi ni Ate Liza: "Tatlong fuse na ang pumutok ngayong linggo! Tuwing aandar ang motor — PAK! May amoy pang sunog."',
  cause: 'BALIKTAD ang flyback diode. Kapag bumukas ang MOSFET, nagiging direktang daan (short) ang diode mula + papuntang GND. Malaking kuryente — puputok ang fuse (o ang diode).',
  aral: 'Ang guhit (cathode) ng flyback diode ay laging sa + na side ng motor. Salamat sa fuse — kung wala ito, puwedeng masunog ang wire o ang baterya!',
  scene: { load: 'auger', usb: true },
  parts: MOSFET_PARTS(),
  wires: lock([...MOSFET_WIRES({ diode: false }), W('d.A', 'm.P'), W('d.K', 'm.N')]),
  goals: G3,
  code: BLINK,
  sol: { wires: MOSFET_WIRES() },
  test: worksCheck(),
  hints: ['Tingnan ang guhit ng diode. Saan ito nakaharap?', 'Cathode (K, may guhit) → M+. Anode (A) → M−. Kung pumutok na ang fuse, palitan ito.'],
},
{
  id: 'd6', dojo: true, title: 'Hindi Tumitigil ang Pakain', xp: 180, cOnly: true,
  symptom: 'Sabi ni Lolo Ben: "Pinalitan ng apo ko ang tagal ng pakain para maging 40 segundo (750 g). Ngayon hindi na tumitigil ang motor — umaapaw ang labangan!"',
  cause: 'Sa Arduino Uno, ang "int" ay 16-bit lang: −32,768 hanggang 32,767. Ang 40000 ay hindi kasya kaya naging −25,536! At ang delay() ay gumagamit ng "unsigned long", kaya ang negatibo ay naging 4,294,941,760 ms — mga 49 araw na tuloy-tuloy na pakain.',
  aral: 'Gumamit ng "unsigned long" para sa oras at mahahabang bilang (millis, delay). Sa Python, walang ganitong limit — pero sa Arduino C++, mayroon!',
  scene: { load: 'auger', usb: true },
  parts: MOSFET_PARTS(),
  wires: lock(MOSFET_WIRES()),
  goals: [
    { id: 'g1', t: 'Huminto ang motor pagkatapos ng mga 40 segundo.' },
    { id: 'g2', t: 'Lumabas ang 750 g ± 60 g.' },
    { id: 'g3', t: 'Walang nasira at walang umapaw.' },
  ],
  code: {
    c: `// Isang pakain na 750 g (40 segundo sa PWM 220)
const int MOTOR = 9;
int tagalPakain = 40000;   // 40 segundo

void setup() {
  pinMode(MOTOR, OUTPUT);
  Serial.begin(9600);
  Serial.print("Tagal: ");
  Serial.println(tagalPakain);
  analogWrite(MOTOR, 220);
  delay(tagalPakain);
  analogWrite(MOTOR, 0);
  Serial.println("Tapos!");
}

void loop() {
}
`,
    py: null,
  },
  sol: { c: `// Isang pakain na 750 g (40 segundo sa PWM 220)
const int MOTOR = 9;
unsigned long tagalPakain = 40000;   // 40 segundo (unsigned long: kasya hanggang 4 bilyon)

void setup() {
  pinMode(MOTOR, OUTPUT);
  Serial.begin(9600);
  Serial.print("Tagal: ");
  Serial.println(tagalPakain);
  analogWrite(MOTOR, 220);
  delay(tagalPakain);
  analogWrite(MOTOR, 0);
  Serial.println("Tapos!");
}

void loop() {
}
` },
  test: {
    secs: 50,
    check: ctx => {
      const end = ctx.tl[ctx.tl.length - 1], g = ctx.w.feed.dispensed;
      return {
        g1: yes(Math.abs(end.rpm) < 2 && C.at(ctx, 38).rpm > 20, Math.abs(end.rpm) >= 2 ? 'Umaandar pa rin ang motor pagkalipas ng 50 s. Tingnan ang Serial Monitor: ano ang "Tagal"?' : 'Masyadong maaga huminto ang motor.'),
        g2: yes(g >= 690 && g <= 810, g.toFixed(0) + ' g ang lumabas.'),
        g3: yes(C.noDamage(ctx) && ctx.w.feed.waste < 1, 'May nasira o umapaw.'),
      };
    },
  },
  hints: ['Tingnan ang Serial Monitor: ano ang lumabas sa "Tagal:"? Bakit negatibo?', 'Ang int ng Arduino Uno ay hanggang 32767 lang. Palitan ang "int tagalPakain" ng "unsigned long tagalPakain".'],
},
{
  id: 'd7', dojo: true, title: 'Umuusok ang Wire', xp: 150,
  symptom: 'Sabi ni Tito Rey: "Malaking feeder ito para sa 200 manok, mabigat ang auger. Pagkalipas ng isang minuto, may amoy at usok sa mga wire ng motor!"',
  cause: 'Manipis na jumper wire (hanggang 1.5A lang) ang ginamit sa daanan ng motor, pero mga 2.3A ang hinihigop ng mabigat na auger. Ang sobrang kuryente sa manipis na wire ay nagiging init — natutunaw ang balot.',
  aral: 'Pumili ng wire ayon sa kuryente: makapal na wire (AWG 18, hanggang 8A) para sa motor at baterya. Ang jumper wire ay para lang sa signal.',
  scene: { load: 'brake', brake: 3.4, usb: true },
  parts: MOSFET_PARTS(),
  wires: lock(MOSFET_WIRES().map(w => ({ ...w, gauge: 'thin' }))),
  goals: [
    { id: 'g1', t: 'Hindi lumampas sa 70°C ang mga wire.' },
    { id: 'g2', t: 'Umiikot ang motor sa buong 60 s.' },
    { id: 'g3', t: 'Walang nasira.' },
  ],
  code: {
    c: `// Tuloy-tuloy na pakain (mabigat na auger)
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
  digitalWrite(MOTOR, HIGH);
}

void loop() {
}
`,
    py: `# Tuloy-tuloy na pakain (mabigat na auger)
MOTOR = 9

def setup():
    pinMode(MOTOR, OUTPUT)
    digitalWrite(MOTOR, HIGH)

def loop():
    pass
`,
  },
  sol: { wires: MOSFET_WIRES() },
  test: {
    secs: 60,
    check: ctx => ({
      g1: yes(C.maxOf(ctx, 'wireMax') < 70, 'Umabot sa ' + C.maxOf(ctx, 'wireMax').toFixed(0) + '°C ang pinakamainit na wire. Gawing MAKAPAL ang mga wire sa daanan ng motor.'),
      g2: yes(C.minOf(ctx, 'rpm', 2, 60) > 5, 'Huminto ang motor — baka naputol ang wire.'),
      g3: noDamage(ctx),
    }),
  },
  hints: ['I-tap ang bawat wire sa listahan. Alin ang nasa daanan ng motor (baterya, fuse, motor, Drain, Source)?', 'Gawing "Makapal" ang 4 na wire: + → fuse, fuse → M+, M− → Drain, Source → −.'],
},
];
