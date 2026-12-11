/* content.js — Lahat ng aralin, level, pagsusulit, at paliwanag (Tagalog).
   Batay sa "Exploring Arduino" Kabanata 1–4 (Jeremy Blum), dinagdagan ng mga paliwanag at debug practice. */
(function (G) {
  'use strict';

  /* ---------- helpers para sa pagsusuri ---------- */
  const H = {
    series(rec, p) { const out = []; let last = null; for (const w of rec.writes) if (w.p === p && !w.a) { if (w.v !== last) { out.push({ t: w.t, v: w.v }); last = w.v; } } return out; },
    snap(rec, t) { return rec.snaps.find(s => s.t === t); },
    led(rec, t, id) { const s = H.snap(rec, t); return s && s.leds[id] ? s.leds[id].b : 0; },
    rgb(rec, t, id) { const s = H.snap(rec, t); return s && s.leds[id] && s.leds[id].rgb ? s.leds[id].rgb : [0, 0, 0]; },
    motor(rec, t, id) { const s = H.snap(rec, t); return s ? (s.motors[id] || 0) : 0; },
    lines(rec) { return rec.serial.split('\n').map(s => s.trim()).filter(Boolean); },
    nums(rec) { return H.lines(rec).map(Number).filter(n => !isNaN(n)); },
    durs(ser, from = 0) { const on = [], off = []; for (let i = 1; i < ser.length; i++) { if (ser[i - 1].t < from) continue; (ser[i - 1].v ? on : off).push(ser[i].t - ser[i - 1].t); } return { on, off }; },
    near: (a, b, tol) => Math.abs(a - b) <= tol,
    colorName(c) { const [r, g, b] = c; if (Math.max(r, g, b) < 0.25) return 'patay'; const n = []; if (r > 0.4) n.push('pula'); if (g > 0.4) n.push('berde'); if (b > 0.4) n.push('asul'); return n.join('+') || 'malamlam'; },
    ok: (pass, msg) => ({ ok: !!pass, msg })
  };

  /* ---------- karaniwang layout ---------- */
  const LED9 = [{ id: 'r1', type: 'resistor', ohms: 220, x: 300, y: 222 }, { id: 'l1', type: 'led', color: 'red', x: 370, y: 270 }];
  const LED9W = [{ a: 'uno.D9', b: 'r1.1' }, { a: 'r1.2', b: 'l1.A' }, { a: 'l1.K', b: 'uno.GNDT' }];
  const BTN = [{ id: 'b1', type: 'button', x: 300, y: 420 }, { id: 'r2', type: 'resistor', ohms: 10000, x: 300, y: 520 }];
  const BTNW = [{ a: 'uno.5V', b: 'b1.1' }, { a: 'b1.2', b: 'uno.D2' }, { a: 'b1.2', b: 'r2.1' }, { a: 'r2.2', b: 'uno.GND' }];
  const lock = ws => ws.map(w => Object.assign({ locked: true }, w));
  const RGBC = [{ id: 'rgb', type: 'rgb', x: 340, y: 80 }, { id: 'rb', type: 'resistor', ohms: 220, x: 290, y: 190 }, { id: 'rg', type: 'resistor', ohms: 220, x: 290, y: 250 }, { id: 'rr', type: 'resistor', ohms: 220, x: 290, y: 310 }];
  const RGBW = [{ a: 'rgb.COM', b: 'uno.5V' }, { a: 'uno.D11', b: 'rr.1' }, { a: 'rr.2', b: 'rgb.R' }, { a: 'uno.D10', b: 'rg.1' }, { a: 'rg.2', b: 'rgb.G' }, { a: 'uno.D9', b: 'rb.1' }, { a: 'rb.2', b: 'rgb.B' }];
  const MOT = [{ id: 'q1', type: 'npn', x: 300, y: 300 }, { id: 'rq', type: 'resistor', ohms: 1000, x: 300, y: 222 }, { id: 'm1', type: 'motor', x: 330, y: 560 }, { id: 'd1', type: 'diode', x: 330, y: 650 }, { id: 'bt', type: 'battery', x: 110, y: 640 }];
  const MOTW = [{ a: 'uno.D9', b: 'rq.1' }, { a: 'rq.2', b: 'q1.B' }, { a: 'q1.E', b: 'uno.GND' }, { a: 'q1.C', b: 'm1.2' }, { a: 'm1.1', b: 'bt.P' }, { a: 'bt.N', b: 'uno.GND2' }, { a: 'd1.K', b: 'bt.P' }, { a: 'd1.A', b: 'm1.2' }];
  const POT = { id: 'p1', type: 'pot', x: 110, y: 580, value: 0.5 };
  const POTW = [{ a: 'p1.1', b: 'uno.5V' }, { a: 'p1.W', b: 'uno.A0' }, { a: 'p1.2', b: 'uno.GND' }];

  const BTN_TEST = {
    duration: 3000, events: [{ t: 1000, act: 'press', id: 'b1' }, { t: 2000, act: 'release', id: 'b1' }], probes: [400, 800, 1300, 1800, 2300, 2800],
    check(rec) {
      const off1 = H.led(rec, 400, 'l1') < 0.2 && H.led(rec, 800, 'l1') < 0.2, on = H.led(rec, 1300, 'l1') > 0.5 && H.led(rec, 1800, 'l1') > 0.5, off2 = H.led(rec, 2300, 'l1') < 0.2 && H.led(rec, 2800, 'l1') < 0.2;
      return [H.ok(off1, 'Patay ang LED habang HINDI pinipindot ang button'), H.ok(on, 'Bukas ang LED habang PINIPINDOT ang button'), H.ok(off2, 'Namatay ulit ang LED pagbitaw sa button')];
    }
  };

  /* ================= MGA LEVEL ================= */
  const LEVELS = [
    /* ---------------- KABANATA 1 ---------------- */
    {
      id: 'tour', ch: 1, type: 'tour', title: 'Kilalanin ang Arduino Uno', sub: 'Ang mga bahagi ng board',
      lesson: [
        { h: 'Ano ba ang Arduino?', bata: ['Isipin mo ang isang maliit na robot na utak. Iyan ang Arduino — isang maliit na board na may "utak" na tinatawag na microcontroller.', 'Ikaw ang magsasabi sa utak kung ano ang gagawin, gamit ang code (mga utos) na isusulat mo sa computer.', 'Ipapadala mo ang code sa Arduino gamit ang USB cable. Tapos susundin na nito ang utos mo kahit paulit-ulit.', 'Kaya nitong magbukas ng ilaw, magbasa ng button, sumukat ng init, at magpaandar ng motor!'],
          buhay: 'Sa bahay: ang automatic na ilaw sa garahe na bumubukas kapag gabi, o ang electric fan na may timer — may maliit na microcontroller sa loob nila na parang Arduino.',
          take: 'Ang Arduino ay maliit na computer (microcontroller) na sumusunod sa code mo para kontrolin ang mga ilaw, sensor, at motor.' },
        { h: 'Ang 4 na grupo ng bahagi', bata: ['UTAK (Microcontroller): ang ATmega328P — dito naka-save at tumatakbo ang code mo. 16 MHz ang bilis nito (16 milyong hakbang kada segundo!).', 'PROGRAMMING: ang USB port. Dito dumadaan ang code mula computer papuntang Arduino. May "bootloader" sa loob na tumatanggap ng code mo.', 'INPUT/OUTPUT (I/O): ang mga pin sa gilid. Digital pins 0–13 (ON/OFF), Analog pins A0–A5 (sumusukat ng 0–5V). Ang may ~ ay PWM (puwedeng i-dim).', 'KURYENTE (Power): 5V mula sa USB, o 7–12V sa barrel jack. May 5V, 3.3V, at GND na pins para sa mga circuit mo.'],
          buhay: 'Parang katawan ng tao: ang microcontroller ang utak, ang mga pin ang kamay at mata, ang USB ang tainga na nakikinig sa utos, at ang power ang pagkain na nagbibigay-lakas.',
          take: 'Utak + Programming + I/O pins + Power = Arduino. Tandaan: ang ~ sa tabi ng pin number ay nangangahulugang PWM.' },
        { h: 'Bakit may "L" na LED?', bata: ['May maliit na ilaw sa board na may tatak na "L".', 'Nakakabit na ito sa loob sa pin 13.', 'Kaya kahit wala ka pang ikinakabit, puwede mo nang subukan ang unang programa: ang Blink!', 'Ang TX at RX na ilaw naman ay kumikislap kapag may dumadaang data sa USB.'],
          buhay: 'Parang "test light" sa bagong biling flashlight — para malaman mong gumagana ito bago gamitin sa malaking proyekto.',
          take: 'Ang pin 13 ay may built-in na LED ("L") — perpekto para sa unang test ng Arduino mo.' }
      ],
      hotspots: [
        { id: 'mcu', name: 'ATmega328P (Microcontroller)', x: 72, y: 296, w: 68, h: 176, info: 'Ang UTAK ng Arduino. Dito naka-imbak at tumatakbo ang code mo. 8-bit ito at tumatakbo sa 16 MHz.' },
        { id: 'usb', name: 'USB Port', x: 108, y: 10, w: 64, h: 56, info: 'Dito ikinakabit ang USB cable (Type A papuntang B). Dito dumadaan ang code papuntang Arduino at dito rin kumukuha ng 5V na kuryente.' },
        { id: 'jack', name: 'Barrel Jack (DC Power)', x: 18, y: 10, w: 50, h: 52, info: 'Para sa kuryente mula sa adapter o battery kapag hindi nakakabit sa computer. 7–12V ang inirerekomenda.' },
        { id: 'reset', name: 'Reset Button', x: 74, y: 40, w: 24, h: 24, info: 'Pindutin para i-restart ang code mo mula sa simula (parang pag-restart ng cellphone).' },
        { id: 'digital', name: 'Digital Pins (0–13)', x: 160, y: 104, w: 36, h: 378, info: 'Mga pin na ON (HIGH = 5V) o OFF (LOW = 0V). Puwedeng INPUT (bumabasa, hal. button) o OUTPUT (nagbibigay ng kuryente, hal. LED). Ang may ~ (3, 5, 6, 9, 10, 11) ay PWM.' },
        { id: 'analog', name: 'Analog Input Pins (A0–A5)', x: 14, y: 314, w: 40, h: 158, info: 'Sumusukat ng boltahe mula 0V hanggang 5V at ginagawa itong numerong 0–1023. Para sa mga sensor: potentiometer, temperature, ilaw.' },
        { id: 'power', name: 'Power Pins (3.3V, 5V, GND, Vin)', x: 14, y: 164, w: 40, h: 132, info: '5V at 3.3V: kuryente para sa circuit mo. GND (Ground): ang 0V — dito bumabalik ang kuryente. Vin: ang boltahe mula sa barrel jack.' },
        { id: 'ledl', name: 'Pin 13 LED ("L")', x: 66, y: 104, w: 20, h: 30, info: 'Maliit na LED na nakakabit na sa pin 13. Gamit ito sa unang Blink program.' },
        { id: 'txrx', name: 'TX/RX LEDs', x: 87, y: 104, w: 38, h: 30, info: 'Kumikislap kapag may data na ipinapadala (TX) o tinatanggap (RX) sa USB — hal. habang nag-a-upload o gumagamit ng Serial.' },
        { id: 'usbchip', name: 'USB-to-Serial Chip (16U2)', x: 36, y: 72, w: 30, h: 30, info: 'Pangalawang maliit na chip na nagsasalin ng USB papunta sa "serial" na naiintindihan ng ATmega328P.' },
        { id: 'icsp', name: 'ICSP Header', x: 142, y: 466, w: 26, h: 30, info: 'In-Circuit Serial Programming: 6 na pin para mag-program gamit ang espesyal na programmer (hindi kailangan sa karaniwang gamit). Dito unang inilalagay ang bootloader sa pabrika.' },
        { id: 'xtal', name: '16 MHz Resonator', x: 82, y: 242, w: 22, h: 38, info: 'Ang "pulso" o orasan ng utak. Tumitibok ito 16 milyong beses kada segundo para sabay-sabay ang lahat ng utos.' }
      ],
      quiz: [
        { q: 'Alin ang "utak" ng Arduino Uno?', opts: ['USB Port', 'ATmega328P', 'Barrel Jack', 'Reset Button'], a: 1, why: 'Ang ATmega328P microcontroller ang nag-iimbak at nagpapatakbo ng code mo.' },
        { q: 'Anong ibig sabihin ng ~ sa tabi ng pin 9?', opts: ['Sira ang pin', 'Analog input', 'Puwedeng PWM (dimming)', 'Para sa GND lang'], a: 2, why: 'Ang ~ ay PWM — kaya nitong magbigay ng "pekeng analog" na output para i-dim ang LED o pabagalin ang motor.' }
      ]
    },
    {
      id: 'blink', ch: 1, type: 'build', title: 'Unang Programa: Blink', sub: 'setup(), loop(), digitalWrite, delay',
      lesson: [
        { h: 'Ang dalawang "bahay" ng code: setup() at loop()', bata: ['Ang bawat Arduino program (tinatawag na "sketch") ay may dalawang bahagi.', 'setup() — tumatakbo nang ISANG BESES lang sa simula. Dito mo inihahanda ang lahat (parang paghahanda ng gamit bago maglaro).', 'loop() — tumatakbo nang PAULIT-ULIT, walang tigil, hangga\'t may kuryente.', 'Ang mga utos sa loob ng { } ay sinusunod mula itaas pababa, isa-isa.'],
          buhay: 'Sa umaga: ang setup() ay ang paggising at pagbibihis (isang beses). Ang loop() ay ang paghinga — paulit-ulit buong araw nang hindi mo iniisip.',
          take: 'setup() = isang beses sa simula. loop() = paulit-ulit magpakailanman.',
          py: 'def setup():\n    pinMode(13, OUTPUT)\n\ndef loop():\n    digitalWrite(13, HIGH)\n    delay(1000)\n\n# Sa Python, ang "def" ay gumagawa ng function\n# at ang : at indentation (4 na space) ang pumapalit sa { }' },
        { h: 'pinMode, digitalWrite, at delay', bata: ['pinMode(13, OUTPUT) — sinasabi mo sa pin 13: "Ikaw ay magbibigay ng kuryente (output)".', 'digitalWrite(13, HIGH) — buksan! 5V ang lalabas sa pin 13, kaya iilaw ang LED.', 'digitalWrite(13, LOW) — patayin! 0V ang pin.', 'delay(1000) — maghintay ng 1000 millisecond (= 1 segundo) bago sundin ang susunod na utos.'],
          buhay: 'Parang paglalaro ng "Patintero" gamit ang flashlight: buksan (HIGH), bilang ng isa (delay), patayin (LOW), bilang ng isa (delay), ulitin (loop).',
          take: 'HIGH = bukas (5V), LOW = patay (0V). Ang delay ay sa millisecond: 1000 ms = 1 segundo.',
          py: '# Sa totoong MicroPython (ibang boards gaya ng ESP32/Pico):\nfrom machine import Pin\nimport time\nled = Pin(13, Pin.OUT)\nwhile True:\n    led.value(1)\n    time.sleep_ms(1000)\n    led.value(0)\n    time.sleep_ms(1000)' },
        { h: 'Semicolon at comments', bata: ['Sa Arduino (C++), bawat utos ay tinatapos sa ; — parang tuldok sa pangungusap.', 'Ang // ay "comment": mga tala para sa tao, hindi binabasa ng Arduino.', 'Ang /* ... */ ay comment na maraming linya.', 'Case-sensitive: magkaiba ang digitalWrite at digitalwrite! Dapat eksakto.'],
          buhay: 'Parang pagsusulat ng sulat: may tuldok sa dulo ng bawat pangungusap, at puwede kang maglagay ng "P.S." na tala na hindi parte ng mismong mensahe.',
          take: 'Laging tapusin ang utos sa ; at eksaktong spelling (malaki/maliit na titik) ang kailangan.' }
      ],
      task: 'Patakbuhin muna ang Blink (▶ Upload). Kumikislap ba ang "L" na LED? Ngayon, pabilisin ito: 200 ms na bukas at 200 ms na patay.',
      goals: ['Kumikislap ang LED sa pin 13', 'Bukas nang ~200 ms, patay nang ~200 ms'],
      comps: [], pre: [],
      code: {
        c: '/*\n  Blink\n  Bubuksan ang LED nang isang segundo,\n  tapos papatayin nang isang segundo, paulit-ulit.\n*/\n\n// tumatakbo nang isang beses kapag pinindot ang reset o binuksan\nvoid setup() {\n  // gawing OUTPUT ang pin 13\n  pinMode(13, OUTPUT);\n}\n\n// paulit-ulit na tumatakbo\nvoid loop() {\n  digitalWrite(13, HIGH);   // buksan ang LED (HIGH = 5V)\n  delay(1000);              // maghintay ng 1 segundo\n  digitalWrite(13, LOW);    // patayin ang LED (LOW = 0V)\n  delay(1000);              // maghintay ng 1 segundo\n}\n',
        py: '# Blink — Python mode\n# Bubuksan ang LED nang 1 segundo, papatayin nang 1 segundo\n\ndef setup():\n    pinMode(13, OUTPUT)   # gawing OUTPUT ang pin 13\n\ndef loop():\n    digitalWrite(13, HIGH)   # buksan ang LED\n    delay(1000)              # maghintay ng 1 segundo\n    digitalWrite(13, LOW)    # patayin ang LED\n    delay(1000)\n'
      },
      sol: { c: 'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(200);\n  digitalWrite(13, LOW);\n  delay(200);\n}\n', py: 'def setup():\n    pinMode(13, OUTPUT)\n\ndef loop():\n    digitalWrite(13, HIGH)\n    delay(200)\n    digitalWrite(13, LOW)\n    delay(200)\n' },
      test: {
        duration: 3000, probes: [],
        check(rec) {
          const s = H.series(rec, 13); const d = H.durs(s);
          const blinks = s.length >= 6; const avgOn = d.on.length ? d.on.reduce((a, b) => a + b, 0) / d.on.length : 0, avgOff = d.off.length ? d.off.reduce((a, b) => a + b, 0) / d.off.length : 0;
          return [H.ok(blinks, blinks ? 'Kumikislap ang LED sa pin 13' : 'Hindi kumikislap nang paulit-ulit ang pin 13' + (s.length ? ' (masyadong mabagal o isang beses lang)' : '')),
            H.ok(blinks && H.near(avgOn, 200, 30), 'Bukas nang ~200 ms' + (avgOn ? ' (ngayon: ' + Math.round(avgOn) + ' ms)' : '')),
            H.ok(blinks && H.near(avgOff, 200, 30), 'Patay nang ~200 ms' + (avgOff ? ' (ngayon: ' + Math.round(avgOff) + ' ms)' : ''))];
        }
      },
      hints: ['Hanapin ang dalawang delay(1000). Ang numero ay millisecond.', 'Palitan ang 1000 ng 200 sa DALAWANG delay.'],
      quiz: [
        { q: 'Ilang beses tumatakbo ang setup()?', opts: ['Paulit-ulit', 'Isang beses lang sa simula', 'Tuwing pinipindot ang LED', 'Hindi tumatakbo'], a: 1, why: 'Ang setup() ay tumatakbo nang isang beses kapag nag-on o na-reset ang Arduino.' },
        { q: 'Gaano katagal ang delay(500)?', opts: ['500 segundo', '5 segundo', 'Kalahating segundo', '50 millisecond'], a: 2, why: '500 ms = 0.5 segundo, dahil 1000 ms = 1 segundo.' }
      ]
    },
    {
      id: 'blink-debug', ch: 1, type: 'build', debug: true, title: 'Debug: Ayusin ang Blink', sub: 'Pagbasa ng compiler errors',
      lesson: [
        { h: 'Ano ang "bug" at "debugging"?', bata: ['Ang bug ay mali sa code na pumipigil para gumana ito nang tama.', 'Ang debugging ay ang paghahanap at pag-aayos ng bug — parang detective!', 'Kapag nag-Upload ka, binabasa muna ng "compiler" ang code. Kung may mali, sasabihin nito kung SAANG LINYA at ANO ang mali.', 'Ayusin ang PINAKAUNANG error muna, tapos subukan ulit. Minsan, ang isang mali ay nagdudulot ng iba pang error.'],
          buhay: 'Parang pagluluto gamit ang recipe na may typo: "1 kilong asin" imbes na "1 kutsaritang asin". Kailangan mong basahin nang mabuti para mahanap ang mali.',
          take: 'Basahin ang error message: tingnan ang numero ng linya, ayusin ang una, at ulitin.' },
        { h: 'Ang 3 pinakakaraniwang bug', bata: ['Kulang na semicolon ;  → "expected \';\'"', 'Maling malaki/maliit na titik: pinmode imbes na pinMode → "was not declared in this scope"', 'Variable na hindi tugma ang pangalan: led vs Led → magkaiba ang tingin ng computer!'],
          buhay: 'Sa cellphone, kapag mali ang isang letra sa password (Password vs password), hindi ka makakapasok. Ganoon din kahigpit ang code.',
          take: 'Ang computer ay napakahigpit sa spelling at bantas. Ang maliit na typo ay malaking error.' }
      ],
      task: 'May 3 bug ang code na ito! I-Upload para makita ang error, basahin ang paliwanag, at ayusin isa-isa hanggang kumislap ang LED (500 ms).',
      goals: ['Walang compile error', 'Kumikislap ang LED sa pin 13 bawat 500 ms'],
      comps: [], pre: [],
      code: {
        c: 'int led = 13\n\nvoid setup() {\n  pinmode(led, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(led, HIGH);\n  delay(500);\n  digitalWrite(Led, LOW);\n  delay(500);\n}\n',
        py: 'led = 13\n\ndef setup()\n    pinMode(led, OUTPUT)\n\ndef loop():\n    digitalWrite(led, HIGH)\n    delay(500)\n  digitalWrite(Led, LOW)\n    delay(500)\n'
      },
      sol: { c: 'int led = 13;\n\nvoid setup() {\n  pinMode(led, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(led, HIGH);\n  delay(500);\n  digitalWrite(led, LOW);\n  delay(500);\n}\n', py: 'led = 13\n\ndef setup():\n    pinMode(led, OUTPUT)\n\ndef loop():\n    digitalWrite(led, HIGH)\n    delay(500)\n    digitalWrite(led, LOW)\n    delay(500)\n' },
      test: {
        duration: 3000, probes: [],
        check(rec) { const s = H.series(rec, 13), d = H.durs(s); const ok = s.length >= 5 && d.on.every(x => H.near(x, 500, 40)); return [H.ok(true, 'Walang compile error — magaling!'), H.ok(ok, 'Kumikislap ang LED bawat 500 ms')]; }
      },
      hints: ['Unang error: tingnan ang dulo ng linya 1. Ano ang kulang?', 'Ang tamang spelling ay pinMode (malaking M).', 'Ang variable ay "led" (maliit na l), hindi "Led".'],
      quiz: [
        { q: 'Ano ang ibig sabihin ng error na "\'Led\' was not declared in this scope"?', opts: ['Sira ang LED', 'Hindi kilala ng compiler ang pangalang Led', 'Kulang ng kuryente', 'Mali ang pin'], a: 1, why: 'Hindi pa na-declare ang "Led". Ang na-declare ay "led" — magkaiba sila dahil case-sensitive.' },
        { q: 'Alin ang dapat ayusin muna kapag maraming error?', opts: ['Ang huli', 'Ang pinakauna', 'Kahit alin', 'Burahin lahat'], a: 1, why: 'Madalas, ang unang error ang nagdudulot ng iba pa. Ayusin ito at mag-compile ulit.' }
      ]
    },

    /* ---------------- KABANATA 2 ---------------- */
    {
      id: 'breadboard', ch: 2, type: 'breadboard', title: 'Ang Breadboard', sub: 'Saan magkakadugtong ang mga butas?',
      lesson: [
        { h: 'Ano ang breadboard?', bata: ['Ang breadboard ay parang "Lego base" para sa electronics — puwedeng magkabit nang hindi naghihinang (soldering).', 'May mga butas na nakadugtong sa ilalim ng metal na piraso.', 'Ang 5 butas sa isang hanay (a–e) ay magkadugtong. Ang f–j ay magkadugtong din, pero HIWALAY sa a–e (may kanal sa gitna).', 'Ang mahabang linya sa gilid (+ at −) ay "power bus": magkadugtong pahaba, para sa 5V at GND.'],
          buhay: 'Parang power strip (extension) sa bahay: lahat ng saksakan sa iisang strip ay may parehong kuryente. Ang + na linya ng breadboard ay parang power strip ng 5V.',
          take: 'Magkadugtong: ang 5 butas sa iisang hanay (a–e o f–j), at ang buong + o − na linya. Hindi magkadugtong ang dalawang panig ng kanal.' }
      ],
      quiz: [
        { q: 'Magkadugtong ba ang butas 5a at 5e?', opts: ['Oo', 'Hindi'], a: 0, why: 'Iisang hanay (row 5) at iisang panig (a–e), kaya magkadugtong.' },
        { q: 'Bakit may kanal sa gitna ng breadboard?', opts: ['Para sa dekorasyon', 'Para sa chips (IC) na may paa sa magkabilang gilid', 'Para hindi uminit', 'Para sa tubig'], a: 1, why: 'Ang mga chip ay inilalagay sa ibabaw ng kanal para hindi magkadugtong ang mga paa nila sa magkabilang gilid.' }
      ]
    },
    {
      id: 'led', ch: 2, type: 'build', title: 'LED + Resistor sa Pin 9', sub: 'Pagkakabit ng unang circuit',
      lesson: [
        { h: 'Paano gumagana ang LED?', bata: ['Ang LED (Light Emitting Diode) ay ilaw na may "direksyon" — one-way lang ang daan ng kuryente.', 'May dalawang paa: ang MAHABANG paa ay + (anode), ang MAIKLING paa ay − (cathode). Ang patag na gilid ng LED ay ang − din.', 'Ang kuryente ay dumadaloy: mula pin (+) → LED → pabalik sa GND (−). Kailangang buo ang "bilog" (circuit).', 'Kung baliktad ang LED, hindi ito iilaw (pero hindi rin masisira).'],
          buhay: 'Parang one-way na kalsada sa EDSA: puwede kang dumaan sa tamang direksyon lang. Kapag baliktad, hindi ka makakadaan.',
          take: 'Mahabang paa (+) → papunta sa pin. Maikling paa (−) → papunta sa GND.' },
        { h: 'Bakit kailangan ng resistor? (Ohm\'s Law)', bata: ['Ang resistor ay "pampabagal" ng kuryente — parang makitid na tubo.', 'Kung walang resistor, sobrang daming kuryente ang dadaan sa LED at MASUSUNOG ito!', 'Ohm\'s Law: V = I × R (Boltahe = Kuryente × Resistance).', 'Para sa LED: (5V − 2V) ÷ 0.015A = 200Ω. Kaya gumagamit tayo ng 220Ω (pula-pula-brown na guhit).'],
          buhay: 'Parang gripo: kapag binuksan nang todo ang malakas na tubig sa maliit na baso, tatalsik at masisira. Ang resistor ay parang pagbawas ng bukas ng gripo.',
          take: 'Laging may 220Ω resistor ang LED. Walang resistor = sunog na LED (at puwedeng masira ang pin).' },
        { h: 'Ang mga utos', bata: ['const int LED = 9; — gumawa ng pangalan na "LED" para sa numero 9. Ang "const" ay hindi nagbabago.', 'pinMode(LED, OUTPUT); — gawing output ang pin 9.', 'digitalWrite(LED, HIGH); — buksan ito (5V).', 'Mas madaling basahin ang "LED" kaysa "9" — kaya gumagamit tayo ng pangalan.'],
          buhay: 'Parang pag-save ng numero sa contacts bilang "Nanay" imbes na kabisaduhin ang 0917...',
          take: 'Gumamit ng const na may malinaw na pangalan para sa mga pin.',
          py: 'LED = 9   # sa Python, walang "const int"\n\ndef setup():\n    pinMode(LED, OUTPUT)\n    digitalWrite(LED, HIGH)\n\ndef loop():\n    pass   # "pass" = walang gagawin' }
      ],
      task: 'Ikabit ang LED sa pin 9 gamit ang tamang resistor. Pindutin ang isang dulo (terminal), tapos ang kabila para gumawa ng wire. Mag-ingat: may dalawang resistor (220Ω at 10kΩ) — alin ang tama?',
      goals: ['Maliwanag na umiilaw ang LED', 'Hindi nasusunog ang LED'],
      guide: ['Arduino pin 9 → Resistor 220Ω (kahit anong dulo)', 'Kabilang dulo ng resistor → LED (+) mahabang paa', 'LED (−) maikling paa → Arduino GND'],
      comps: [{ id: 'r1', type: 'resistor', ohms: 220, x: 300, y: 222 }, { id: 'r9', type: 'resistor', ohms: 10000, x: 300, y: 130 }, { id: 'l1', type: 'led', color: 'red', x: 370, y: 300 }],
      pre: [],
      code: { c: 'const int LED = 9;   // ang LED ay nasa pin 9\n\nvoid setup() {\n  pinMode(LED, OUTPUT);      // gawing output ang pin ng LED\n  digitalWrite(LED, HIGH);   // buksan ang LED\n}\n\nvoid loop() {\n  // walang kailangang gawin dito!\n}\n',
        py: 'LED = 9   # ang LED ay nasa pin 9\n\ndef setup():\n    pinMode(LED, OUTPUT)      # gawing output\n    digitalWrite(LED, HIGH)   # buksan ang LED\n\ndef loop():\n    pass   # walang gagawin\n' },
      sol: { wires: LED9W },
      test: {
        duration: 800, probes: [400],
        check(rec) { const b = H.led(rec, 400, 'l1'); const burnt = rec.sim.burnt.has('l1');
          return [H.ok(!burnt, burnt ? 'Nasunog ang LED — kailangan ng resistor!' : 'Hindi nasunog ang LED'), H.ok(b > 0.5, b > 0.02 && b <= 0.5 ? 'Umiilaw pero sobrang lamlam (maling resistor?)' : 'Maliwanag na umiilaw ang LED')]; }
      },
      hints: ['Gumawa ng 3 wire: pin 9 → resistor, resistor → LED (+), LED (−) → GND.', 'Ang 10kΩ ay sobrang laki — halos walang kuryenteng makakadaan. Gamitin ang 220Ω (pula-pula-brown).', 'Ang + ng LED ay ang kaliwang paa (mahaba).'],
      quiz: [
        { q: 'Ano ang mangyayari kapag walang resistor ang LED?', opts: ['Mas maliwanag at ligtas', 'Masusunog ang LED', 'Walang mangyayari', 'Iilaw nang asul'], a: 1, why: 'Sobrang laking kuryente ang dadaan (higit 100 mA), kaya masusunog ang LED at puwedeng masira ang pin.' },
        { q: 'Saan dapat nakakabit ang mahabang paa (+) ng LED?', opts: ['Sa GND', 'Sa direksyon ng pin/5V', 'Kahit saan', 'Sa reset'], a: 1, why: 'Ang anode (+, mahabang paa) ay nakaharap sa pinagmumulan ng kuryente (pin/5V); ang cathode (−) ay sa GND.' }
      ]
    },
    {
      id: 'forloop', ch: 2, type: 'build', title: 'For Loop: Bumabagal na Kislap', sub: 'Pag-uulit gamit ang for',
      lesson: [
        { h: 'Ano ang for loop?', bata: ['Ang for loop ay paraan para ulitin ang isang bagay nang ilang beses, habang nagbabago ang isang bilang.', 'for (int i = 100; i <= 1000; i = i + 100) { ... } — basahin: "Simula sa i = 100; habang i ay hanggang 1000; dagdagan ang i ng 100 bawat ikot."', 'Kaya ang i ay magiging: 100, 200, 300, ... 1000. Sampung ikot!', 'Ginagamit natin ang i sa delay(i), kaya pahaba nang pahaba ang kislap.'],
          buhay: 'Parang pag-akyat sa hagdan: simula sa unang baitang (100), tuloy hangga\'t hindi pa nasa itaas (1000), at isang baitang bawat hakbang (+100).',
          take: 'for (simula; kondisyon; pagbabago) — tatlong bahagi na pinaghihiwalay ng ; .',
          py: 'for i in range(100, 1001, 100):\n    digitalWrite(LED, HIGH)\n    delay(i)\n    digitalWrite(LED, LOW)\n    delay(i)\n\n# range(simula, hanggang_bago_ito, dagdag)\n# kaya 1001 para kasama ang 1000' }
      ],
      task: 'Kumpletuhin ang for loop para kumislap ang LED nang pahaba nang pahaba: 100 ms, 200 ms, 300 ms... hanggang 1000 ms. Punan ang mga ____.',
      goals: ['Ang unang kislap ay ~100 ms', 'Humahaba ng ~100 ms ang bawat kislap'],
      comps: LED9, pre: lock(LED9W),
      code: { c: 'const int LED = 9;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  // i: 100, 200, 300 ... 1000\n  for (int i = ____; i <= 1000; i = i + ____) {\n    digitalWrite(LED, HIGH);\n    delay(i);\n    digitalWrite(LED, LOW);\n    delay(i);\n  }\n}\n',
        py: 'LED = 9\n\ndef setup():\n    pinMode(LED, OUTPUT)\n\ndef loop():\n    # i: 100, 200, 300 ... 1000\n    for i in range(____, 1001, ____):\n        digitalWrite(LED, HIGH)\n        delay(i)\n        digitalWrite(LED, LOW)\n        delay(i)\n' },
      sol: { c: 'const int LED = 9;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  for (int i = 100; i <= 1000; i = i + 100) {\n    digitalWrite(LED, HIGH);\n    delay(i);\n    digitalWrite(LED, LOW);\n    delay(i);\n  }\n}\n', py: 'LED = 9\n\ndef setup():\n    pinMode(LED, OUTPUT)\n\ndef loop():\n    for i in range(100, 1001, 100):\n        digitalWrite(LED, HIGH)\n        delay(i)\n        digitalWrite(LED, LOW)\n        delay(i)\n' },
      test: {
        duration: 3200, probes: [],
        check(rec) { const d = H.durs(H.series(rec, 9)).on.slice(0, 4);
          const first = d.length && H.near(d[0], 100, 20); const grow = d.length >= 3 && d.every((x, i) => !i || H.near(x - d[i - 1], 100, 20));
          return [H.ok(first, 'Ang unang kislap ay ~100 ms' + (d.length ? ' (ngayon: ' + Math.round(d[0]) + ' ms)' : '')), H.ok(grow, 'Humahaba ng ~100 ms ang bawat kislap' + (d.length > 1 ? ' (' + d.map(Math.round).join(', ') + ' ms)' : ''))]; }
      },
      hints: ['Saan nagsisimula ang i? Sa 100.', 'Gaano kalaki ang dagdag bawat ikot? 100 din.'],
      quiz: [
        { q: 'Sa for (int i = 0; i < 5; i++), ilang beses uulit?', opts: ['4', '5', '6', 'Walang katapusan'], a: 1, why: 'i = 0, 1, 2, 3, 4 → limang beses. Titigil kapag i = 5 dahil hindi na totoo ang i < 5.' },
        { q: 'Ano ang ibig sabihin ng i++?', opts: ['i = i + 1', 'i = i × 2', 'i = 0', 'i = i − 1'], a: 0, why: 'Ang ++ ay nagdadagdag ng 1.' }
      ]
    },
    {
      id: 'fade', ch: 2, type: 'build', widget: 'pwm', title: 'PWM: Dahan-dahang Liwanag', sub: 'analogWrite at duty cycle',
      lesson: [
        { h: 'Ano ang PWM?', bata: ['Ang digital pin ay ON o OFF lang. Paano kaya kung gusto natin ng "kalahating liwanag"?', 'Ang sikreto: buksan at patayin ang LED nang NAPAKABILIS (mga 490 beses kada segundo!).', 'Kung mas matagal ang ON kaysa OFF, mukhang maliwanag. Kung mas matagal ang OFF, mukhang malamlam. Ito ang "duty cycle".', 'analogWrite(9, 127) → mga 50% ON. analogWrite(9, 255) → 100% ON. analogWrite(9, 0) → patay.', 'Gumagana lang ito sa mga pin na may ~ : 3, 5, 6, 9, 10, 11.'],
          buhay: 'Parang mabilis na pagkurap ng mata: kung ikaw ay papikit-pikit nang napakabilis, mas kaunting liwanag ang pumapasok kahit nakikita mo pa rin. Ganyan din ang mga dimmer ng ilaw at bilis ng electric fan.',
          take: 'PWM = mabilis na ON/OFF. analogWrite(pin, 0–255): 0 = patay, 255 = pinakamaliwanag. Para lang sa ~ pins.',
          py: 'for i in range(256):        # 0 hanggang 255\n    analogWrite(LED, i)\n    delay(10)\nfor i in range(255, -1, -1):  # 255 pababa hanggang 0\n    analogWrite(LED, i)\n    delay(10)' }
      ],
      task: 'Gawing "humihinga" ang LED: dahan-dahang lumiliwanag (0→255) tapos dahan-dahang lumalamlam (255→0). Kumpletuhin ang pangalawang for loop.',
      goals: ['Unti-unting lumiliwanag ang LED', 'Unti-unting lumalamlam pabalik'],
      comps: LED9, pre: lock(LED9W),
      code: { c: 'const int LED = 9;   // pin 9 ay may ~ (PWM)\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  // paliwanag: 0 → 255\n  for (int i = 0; i < 256; i++) {\n    analogWrite(LED, i);\n    delay(10);\n  }\n  // palamlam: 255 → 0\n  for (int i = 255; i >= 0; ____) {\n    analogWrite(LED, i);\n    delay(10);\n  }\n}\n',
        py: 'LED = 9   # pin 9 ay may ~ (PWM)\n\ndef setup():\n    pinMode(LED, OUTPUT)\n\ndef loop():\n    # paliwanag: 0 -> 255\n    for i in range(256):\n        analogWrite(LED, i)\n        delay(10)\n    # palamlam: 255 -> 0\n    for i in range(255, -1, ____):\n        analogWrite(LED, i)\n        delay(10)\n' },
      sol: { c: 'const int LED = 9;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  for (int i = 0; i < 256; i++) {\n    analogWrite(LED, i);\n    delay(10);\n  }\n  for (int i = 255; i >= 0; i--) {\n    analogWrite(LED, i);\n    delay(10);\n  }\n}\n', py: 'LED = 9\n\ndef setup():\n    pinMode(LED, OUTPUT)\n\ndef loop():\n    for i in range(256):\n        analogWrite(LED, i)\n        delay(10)\n    for i in range(255, -1, -1):\n        analogWrite(LED, i)\n        delay(10)\n' },
      test: {
        duration: 5400, probes: [300, 1200, 2500, 3800, 5000],
        check(rec) {
          const aw = rec.writes.filter(w => w.a && w.p === 9).map(w => w.v);
          const distinct = new Set(aw).size; const peak = aw.indexOf(255); const tail = peak >= 0 ? aw.slice(peak) : []; const end = tail.findIndex(v => v < 5); const down = end > 100 && tail.slice(0, end + 1).every((v, i, a) => !i || v <= a[i - 1]);
          return [H.ok(distinct > 100 && H.led(rec, 300, 'l1') < 0.4 && H.led(rec, 2500, 'l1') > 0.85, 'Unti-unting lumiliwanag (' + distinct + ' iba\'t ibang antas)'), H.ok(down && H.led(rec, 5000, 'l1') < 0.3, 'Unti-unting lumalamlam pabalik')];
        }
      },
      hints: ['Sa pangalawang loop, ang i ay dapat BUMABABA.', 'Gamitin ang i-- (bawas ng 1).' + ' Sa Python: -1 ang step ng range.'],
      quiz: [
        { q: 'Ano ang analogWrite(9, 255)?', opts: ['Patay', 'Kalahati', 'Pinakamaliwanag (100%)', 'Error'], a: 2, why: '255 ang pinakamataas na value (8-bit), kaya 100% duty cycle.' },
        { q: 'Puwede bang gamitin ang analogWrite sa pin 13 para mag-dim?', opts: ['Oo', 'Hindi, wala itong ~'], a: 1, why: 'Ang pin 13 ay walang PWM (~). ON o OFF lang ang kaya nito.' }
      ]
    },
    {
      id: 'button', ch: 2, type: 'build', title: 'Button na may Pull-down', sub: 'digitalRead at INPUT',
      lesson: [
        { h: 'Pagbasa ng button (digitalRead)', bata: ['Ang pin ay puwede ring "makinig" — INPUT. Binabasa nito kung may 5V (HIGH) o 0V (LOW).', 'Ang button ay parang tulay: kapag pinindot, nagdudugtong ang dalawang paa nito.', 'Ikabit: 5V → button → pin 2. Kapag pinindot, 5V ang mararamdaman ng pin 2 = HIGH.', 'digitalRead(2) ay nagbabalik ng HIGH o LOW.'],
          buhay: 'Parang doorbell: kapag pinindot mo ang button sa labas, nakukumpleto ang circuit at tumutunog ang bell sa loob.',
          take: 'INPUT = nakikinig ang pin. digitalRead(pin) = HIGH (5V) o LOW (0V).' },
        { h: 'Bakit kailangan ng pull-down resistor?', bata: ['Kapag HINDI pinipindot ang button, walang nakakabit sa pin 2. Ito ay "floating" (lumulutang)!', 'Ang floating na pin ay parang naguguluhan — random na HIGH at LOW dahil sa ingay sa paligid (static, hawak ng kamay).', 'Solusyon: maglagay ng 10kΩ resistor mula pin 2 papuntang GND. Ito ang "pull-down" — hinihila nito pababa sa LOW kapag walang pindot.', 'Kapag pinindot, mas malakas ang 5V (direktang daan) kaya HIGH ang mananalo.'],
          buhay: 'Parang pinto na may spring: kapag binitawan mo, kusa itong sumasara (LOW). Kailangan mo itong itulak (pindot) para bumukas (HIGH).',
          take: 'Laging may pull-down (10kΩ papuntang GND) ang button para hindi "floating" ang pin.' },
        { h: 'Ang if / else', bata: ['if (kondisyon) { ... } — gawin ito KUNG totoo.', 'else { ... } — kung HINDI totoo, ito ang gawin.', 'Ang == ay pagkumpara ("pareho ba?"). Ang = ay paglalagay ng value. Magkaiba sila!'],
          buhay: 'KUNG umuulan, magdala ng payong. KUNG HINDI, magsuot ng sombrero.',
          take: 'if/else = pagpapasya. == para magkumpara, = para maglagay.',
          py: 'if digitalRead(BUTTON) == LOW:\n    digitalWrite(LED, LOW)\nelse:\n    digitalWrite(LED, HIGH)' }
      ],
      task: 'Ikabit ang button sa pin 2 kasama ang 10kΩ pull-down resistor. Iilaw ang LED habang pinipindot. Punan din ang ____ sa code.',
      goals: ['Patay ang LED kapag hindi pinipindot', 'Bukas ang LED kapag pinipindot', 'Namamatay ulit pagbitaw'],
      guide: ['5V → isang paa ng button', 'Kabilang paa ng button → pin 2', 'Pin 2 (o paa ng button na nasa pin 2) → 10kΩ resistor → GND'],
      comps: LED9.concat(BTN), pre: lock(LED9W),
      code: { c: 'const int LED = 9;      // LED sa pin 9\nconst int BUTTON = 2;   // button sa pin 2\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  pinMode(BUTTON, ____);   // nakikinig ang button pin\n}\n\nvoid loop() {\n  if (digitalRead(BUTTON) == LOW) {\n    digitalWrite(LED, LOW);\n  } else {\n    digitalWrite(LED, HIGH);\n  }\n}\n',
        py: 'LED = 9      # LED sa pin 9\nBUTTON = 2   # button sa pin 2\n\ndef setup():\n    pinMode(LED, OUTPUT)\n    pinMode(BUTTON, ____)   # nakikinig ang button pin\n\ndef loop():\n    if digitalRead(BUTTON) == LOW:\n        digitalWrite(LED, LOW)\n    else:\n        digitalWrite(LED, HIGH)\n' },
      sol: { wires: BTNW, c: 'const int LED = 9;\nconst int BUTTON = 2;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  pinMode(BUTTON, INPUT);\n}\n\nvoid loop() {\n  if (digitalRead(BUTTON) == LOW) {\n    digitalWrite(LED, LOW);\n  } else {\n    digitalWrite(LED, HIGH);\n  }\n}\n', py: 'LED = 9\nBUTTON = 2\n\ndef setup():\n    pinMode(LED, OUTPUT)\n    pinMode(BUTTON, INPUT)\n\ndef loop():\n    if digitalRead(BUTTON) == LOW:\n        digitalWrite(LED, LOW)\n    else:\n        digitalWrite(LED, HIGH)\n' },
      test: BTN_TEST,
      hints: ['Ang ____ sa pinMode ay INPUT.', 'Kailangan ng 4 na wire: 5V→button, button→pin 2, pin 2→10kΩ, 10kΩ→GND.', 'Kung kumukutitap ang LED kahit hindi pinipindot, "floating" ang pin — nakalimutan mo ang 10kΩ papuntang GND.'],
      quiz: [
        { q: 'Ano ang "floating" na pin?', opts: ['Pin na nakalutang sa tubig', 'Pin na walang tiyak na koneksyon kaya random ang nababasa', 'Pin na laging HIGH', 'Sirang pin'], a: 1, why: 'Walang nagsasabi kung HIGH o LOW ito, kaya sumusunod ito sa ingay (noise) sa paligid.' },
        { q: 'Ano ang ginagawa ng pull-down resistor?', opts: ['Pinapalakas ang button', 'Hinihila ang pin sa LOW kapag hindi pinipindot', 'Pinapabilis ang code', 'Pinapaliwanag ang LED'], a: 1, why: 'Ikinakabit nito ang pin sa GND (sa pamamagitan ng 10kΩ), kaya LOW ang default.' }
      ]
    },
    {
      id: 'debounce', ch: 2, type: 'build', title: 'Debounce: Toggle na Ilaw', sub: 'Mga function at boolean',
      lesson: [
        { h: 'Ano ang "bouncing"?', bata: ['Sa loob ng button ay may maliit na metal. Kapag pinindot mo, tumatalbog-talbog ito nang ilang millisecond bago tumigil.', 'Napakabilis ng Arduino, kaya nababasa nito ang talbog: pindot-bitaw-pindot... na parang ilang beses mong pinindot!', 'Kung ang code mo ay nag-to-toggle (bukas↔patay) bawat pindot, puwedeng magkagulo ang ilaw.', 'Solusyon (debounce): kapag may nakitang pagbabago, maghintay ng 5 ms, tapos basahin ulit.'],
          buhay: 'Parang bola na binagsak: hindi ito agad tumitigil — tumatalbog muna nang ilang beses. Hihintayin mo munang tumigil bago mo sabihing "nasa sahig na".',
          take: 'Ang totoong button ay tumatalbog. Debounce = maghintay ng ilang ms at basahin ulit.' },
        { h: 'Toggle gamit ang boolean at function', bata: ['Ang boolean ay variable na true o false lang (parang switch).', 'ledOn = !ledOn; — ang ! ay "kabaligtaran". Kung true, magiging false, at vice versa.', 'Ang function ay sariling grupo ng utos na may pangalan: boolean debounce(boolean last) { ... return current; }', 'Ini-toggle lang natin kapag ang button ay galing LOW at naging HIGH (ito ang "pindot" na sandali).'],
          buhay: 'Parang switch ng ilaw sa kwarto na pindot-pindot (hindi pataas-pababa): isang pindot = bukas, isa pa = patay.',
          take: 'Gumawa ng function para sa paulit-ulit na gawain. Gamitin ang ! para sa toggle.',
          py: 'lastButton = LOW\nledOn = False\n\ndef loop():\n    global lastButton, ledOn   # kailangan para baguhin ang global!\n    currentButton = debounce(lastButton)\n    if lastButton == LOW and currentButton == HIGH:\n        ledOn = not ledOn\n    lastButton = currentButton\n    digitalWrite(LED, ledOn)' }
      ],
      task: 'Ang code ay nag-to-toggle ng LED, pero dahil sa bounce, minsan hindi gumagana ang pindot! Subukan muna. Tapos gamitin ang debounce() function sa loob ng loop().',
      goals: ['Isang pindot: bumukas ang LED', 'Pangalawang pindot: namatay', 'Pangatlong pindot: bumukas ulit'],
      comps: LED9.concat(BTN), pre: lock(LED9W.concat(BTNW)),
      code: { c: 'const int LED = 9;\nconst int BUTTON = 2;\nboolean lastButton = LOW;      // dating estado ng button\nboolean currentButton = LOW;   // kasalukuyang estado\nboolean ledOn = false;         // bukas ba ang LED?\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  pinMode(BUTTON, INPUT);\n}\n\n// Debounce: kapag nagbago, maghintay ng 5ms at basahin ulit\nboolean debounce(boolean last) {\n  boolean current = digitalRead(BUTTON);\n  if (last != current) {\n    delay(5);\n    current = digitalRead(BUTTON);\n  }\n  return current;\n}\n\nvoid loop() {\n  currentButton = digitalRead(BUTTON);   // <-- BUG: walang debounce!\n  if (lastButton == LOW && currentButton == HIGH) {\n    ledOn = !ledOn;   // toggle\n  }\n  lastButton = currentButton;\n  digitalWrite(LED, ledOn);\n}\n',
        py: 'LED = 9\nBUTTON = 2\nlastButton = LOW      # dating estado ng button\nledOn = False         # bukas ba ang LED?\n\ndef setup():\n    pinMode(LED, OUTPUT)\n    pinMode(BUTTON, INPUT)\n\n# Debounce: kapag nagbago, maghintay ng 5ms at basahin ulit\ndef debounce(last):\n    current = digitalRead(BUTTON)\n    if last != current:\n        delay(5)\n        current = digitalRead(BUTTON)\n    return current\n\ndef loop():\n    global lastButton, ledOn\n    currentButton = digitalRead(BUTTON)   # <-- BUG: walang debounce!\n    if lastButton == LOW and currentButton == HIGH:\n        ledOn = not ledOn   # toggle\n    lastButton = currentButton\n    digitalWrite(LED, ledOn)\n' },
      sol: { fix: [['currentButton = digitalRead(BUTTON);   // <-- BUG: walang debounce!', 'currentButton = debounce(lastButton);'], ['currentButton = digitalRead(BUTTON)   # <-- BUG: walang debounce!', 'currentButton = debounce(lastButton)']] },
      test: {
        duration: 4800, events: [{ t: 500, act: 'press', id: 'b1' }, { t: 900, act: 'release', id: 'b1' }, { t: 2000, act: 'press', id: 'b1' }, { t: 2400, act: 'release', id: 'b1' }, { t: 3500, act: 'press', id: 'b1' }, { t: 3900, act: 'release', id: 'b1' }],
        probes: [1500, 3000, 4500],
        check(rec) { return [H.ok(H.led(rec, 1500, 'l1') > 0.5, 'Unang pindot: bumukas ang LED'), H.ok(H.led(rec, 3000, 'l1') < 0.2, 'Pangalawang pindot: namatay'), H.ok(H.led(rec, 4500, 'l1') > 0.5, 'Pangatlong pindot: bumukas ulit')]; }
      },
      hints: ['Hanapin ang linyang may "BUG". Sa halip na digitalRead(BUTTON), tawagin ang function na debounce.', 'Ang tamang linya: currentButton = debounce(lastButton);'],
      quiz: [
        { q: 'Bakit tumatalbog (bounce) ang button?', opts: ['Dahil sa code', 'Dahil sa metal sa loob na tumatalbog nang ilang ms', 'Dahil mahina ang battery', 'Dahil sa resistor'], a: 1, why: 'Pisikal na talbog ito ng metal contacts — normal sa lahat ng mechanical na button.' },
        { q: 'Kung ledOn = true, ano ang ledOn pagkatapos ng ledOn = !ledOn?', opts: ['true', 'false', '1', 'error'], a: 1, why: 'Ang ! ay kabaligtaran, kaya ang true ay nagiging false.' }
      ]
    },
    {
      id: 'rgb', ch: 2, type: 'build', title: 'RGB Nightlight', sub: 'Common-anode RGB LED',
      lesson: [
        { h: 'Ang RGB LED', bata: ['Ang RGB LED ay tatlong LED (Red, Green, Blue) sa iisang bombilya, na may 4 na paa.', 'Sa "common anode" na RGB, ang pinakamahabang paa (+) ay pinagsasaluhan — ikinakabit ito sa 5V.', 'Ang bawat kulay ay may sariling paa (R, G, B) na dumadaan sa sariling 220Ω resistor papunta sa pin.', 'Pinaghahalo ang mga kulay: Pula + Asul = Lila (purple). Lahat = Puti!'],
          buhay: 'Parang paghahalo ng pintura... pero sa ilaw! Ganito gumagana ang mga pixel ng TV at cellphone mo — maliliit na pula, berde, at asul na ilaw.',
          take: 'RGB LED = 3 LED sa isa. Common anode: + sa 5V, bawat kulay may resistor papunta sa pin.' },
        { h: 'Baliktad na lohika: LOW = BUKAS!', bata: ['Dahil ang + ay nasa 5V na, ang kuryente ay dadaloy lang kapag ang pin ay LOW (0V).', 'Kaya digitalWrite(RLED, LOW) = BUKAS ang pula. digitalWrite(RLED, HIGH) = PATAY.', 'Ito ay "active-low" — madalas itong makita sa totoong electronics.'],
          buhay: 'Parang tubig mula sa tangke sa bubong (5V): dumadaloy lang kapag binuksan mo ang gripo sa ibaba (LOW). Kapag ang ibaba ay kasing taas din (HIGH), walang dadaloy.',
          take: 'Sa common anode, LOW = bukas, HIGH = patay.' }
      ],
      task: 'Ikabit ang RGB LED: + sa 5V, at bawat kulay sa sariling resistor papunta sa pin (R→11, G→10, B→9). Tapos punan ang ____ para sa ASUL. Bawat pindot ng button ay papalit ng kulay.',
      goals: ['1st pindot: PULA', '2nd pindot: BERDE', '3rd pindot: ASUL'],
      guide: ['RGB (+) → 5V', 'Pin 11 → resistor → R', 'Pin 10 → resistor → G', 'Pin 9 → resistor → B'],
      comps: RGBC.concat(BTN), pre: lock(BTNW),
      code: { c: 'const int BLED = 9;     // Blue (asul) sa pin 9\nconst int GLED = 10;    // Green (berde) sa pin 10\nconst int RLED = 11;    // Red (pula) sa pin 11\nconst int BUTTON = 2;\n\nboolean lastButton = LOW;\nboolean currentButton = LOW;\nint ledMode = 0;\n\nvoid setup() {\n  pinMode(BLED, OUTPUT);\n  pinMode(GLED, OUTPUT);\n  pinMode(RLED, OUTPUT);\n  pinMode(BUTTON, INPUT);\n}\n\nboolean debounce(boolean last) {\n  boolean current = digitalRead(BUTTON);\n  if (last != current) {\n    delay(5);\n    current = digitalRead(BUTTON);\n  }\n  return current;\n}\n\n// COMMON ANODE: LOW = bukas ang kulay!\nvoid setMode(int mode) {\n  if (mode == 1) {        // PULA\n    digitalWrite(RLED, LOW);\n    digitalWrite(GLED, HIGH);\n    digitalWrite(BLED, HIGH);\n  } else if (mode == 2) { // BERDE\n    digitalWrite(RLED, HIGH);\n    digitalWrite(GLED, LOW);\n    digitalWrite(BLED, HIGH);\n  } else if (mode == 3) { // ASUL\n    digitalWrite(RLED, HIGH);\n    digitalWrite(GLED, HIGH);\n    digitalWrite(BLED, ____);\n  } else if (mode == 4) { // LILA (pula + asul)\n    analogWrite(RLED, 127);\n    analogWrite(GLED, 255);\n    analogWrite(BLED, 127);\n  } else {                // PATAY\n    digitalWrite(RLED, HIGH);\n    digitalWrite(GLED, HIGH);\n    digitalWrite(BLED, HIGH);\n  }\n}\n\nvoid loop() {\n  currentButton = debounce(lastButton);\n  if (lastButton == LOW && currentButton == HIGH) {\n    ledMode++;\n  }\n  lastButton = currentButton;\n  if (ledMode == 5) ledMode = 0;\n  setMode(ledMode);\n}\n',
        py: 'BLED = 9     # Blue (asul)\nGLED = 10    # Green (berde)\nRLED = 11    # Red (pula)\nBUTTON = 2\nlastButton = LOW\nledMode = 0\n\ndef setup():\n    pinMode(BLED, OUTPUT)\n    pinMode(GLED, OUTPUT)\n    pinMode(RLED, OUTPUT)\n    pinMode(BUTTON, INPUT)\n\ndef debounce(last):\n    current = digitalRead(BUTTON)\n    if last != current:\n        delay(5)\n        current = digitalRead(BUTTON)\n    return current\n\n# COMMON ANODE: LOW = bukas ang kulay!\ndef setMode(mode):\n    if mode == 1:      # PULA\n        digitalWrite(RLED, LOW)\n        digitalWrite(GLED, HIGH)\n        digitalWrite(BLED, HIGH)\n    elif mode == 2:    # BERDE\n        digitalWrite(RLED, HIGH)\n        digitalWrite(GLED, LOW)\n        digitalWrite(BLED, HIGH)\n    elif mode == 3:    # ASUL\n        digitalWrite(RLED, HIGH)\n        digitalWrite(GLED, HIGH)\n        digitalWrite(BLED, ____)\n    elif mode == 4:    # LILA\n        analogWrite(RLED, 127)\n        analogWrite(GLED, 255)\n        analogWrite(BLED, 127)\n    else:              # PATAY\n        digitalWrite(RLED, HIGH)\n        digitalWrite(GLED, HIGH)\n        digitalWrite(BLED, HIGH)\n\ndef loop():\n    global lastButton, ledMode\n    currentButton = debounce(lastButton)\n    if lastButton == LOW and currentButton == HIGH:\n        ledMode = ledMode + 1\n    lastButton = currentButton\n    if ledMode == 5:\n        ledMode = 0\n    setMode(ledMode)\n' },
      sol: { wires: RGBW, fix: [['digitalWrite(BLED, ____)', 'digitalWrite(BLED, LOW)']] },
      test: {
        duration: 3600, events: [500, 1500, 2500].flatMap(t => [{ t, act: 'press', id: 'b1' }, { t: t + 250, act: 'release', id: 'b1' }]), probes: [300, 1200, 2200, 3200],
        check(rec) {
          const c = t => H.colorName(H.rgb(rec, t, 'rgb'));
          return [H.ok(c(1200) === 'pula', '1st pindot: PULA (nakita: ' + c(1200) + ')'), H.ok(c(2200) === 'berde', '2nd pindot: BERDE (nakita: ' + c(2200) + ')'), H.ok(c(3200) === 'asul', '3rd pindot: ASUL (nakita: ' + c(3200) + ')')];
        }
      },
      hints: ['Ang + (COM) ng RGB ay sa 5V, hindi sa GND!', 'Para BUKAS ang asul sa common anode: LOW.', 'Pula sa pin 11, berde sa 10, asul sa 9 — huwag pagpalitin.'],
      quiz: [
        { q: 'Sa common-anode RGB LED, ano ang digitalWrite(RLED, LOW)?', opts: ['Patay ang pula', 'Bukas ang pula', 'Puti', 'Walang epekto'], a: 1, why: 'Ang + ay nasa 5V. Kapag LOW ang pin, may daan ang kuryente kaya iilaw ang pula.' },
        { q: 'Anong kulay ang Pula + Asul?', opts: ['Dilaw', 'Lila (purple)', 'Berde', 'Kahel'], a: 1, why: 'Ang paghahalo ng pula at asul na ilaw ay lila/magenta.' }
      ]
    },

    /* ---------------- KABANATA 3 ---------------- */
    {
      id: 'adc', ch: 3, type: 'adc', title: 'Analog vs Digital', sub: 'Paano sumusukat ang ADC',
      lesson: [
        { h: 'Analog at Digital', bata: ['Ang DIGITAL ay dalawang estado lang: ON o OFF (1 o 0) — parang switch ng ilaw.', 'Ang ANALOG ay maraming posibleng value — parang dimmer o volume knob na tuloy-tuloy.', 'Ang mundo ay analog: ang init, liwanag, at tunog ay unti-unting nagbabago.', 'Ang Arduino ay digital na utak, kaya kailangan nitong "isalin" ang analog: ito ang trabaho ng ADC (Analog-to-Digital Converter).'],
          buhay: 'Ang hagdan (digital) vs. ang rampa (analog): sa hagdan, may tiyak na mga baitang lang; sa rampa, puwede kang tumayo kahit saan.',
          take: 'Digital = ON/OFF lang. Analog = maraming value. Ang ADC ang nagsasalin ng analog sa numero.' },
        { h: 'Ang 10-bit ADC: 0 hanggang 1023', bata: ['Ang ADC ng Arduino ay 10-bit: may 2¹⁰ = 1024 na "baitang" (0 hanggang 1023).', '0V → 0. 5V → 1023. 2.5V → mga 511.', 'Pormula: value = boltahe ÷ 5 × 1023. Pabalik: boltahe = value × 5 ÷ 1023.', 'Sa 3-bit ADC (8 baitang lang), magaspang ang sukat. Mas maraming bits = mas pino!'],
          buhay: 'Parang ruler: ang ruler na may marka bawat sentimetro (3-bit) ay hindi kasing-tumpak ng ruler na may marka bawat milimetro (10-bit).',
          take: 'analogRead() ay nagbibigay ng 0–1023 para sa 0–5V.',
          py: 'val = analogRead(A0)        # 0 hanggang 1023\nvolts = val * 5.0 / 1023    # gawing boltahe\nprint(volts)' }
      ],
      quiz: [
        { q: 'Kung 5V ang nasa A0, ano ang analogRead(A0)?', opts: ['5', '255', '1023', '0'], a: 2, why: 'Ang pinakamataas na value ng 10-bit ADC ay 1023, para sa 5V.' },
        { q: 'Mga anong value kung 2.5V?', opts: ['~127', '~511', '~1023', '~250'], a: 1, why: '2.5 ÷ 5 × 1023 ≈ 511 (kalahati).' },
        { q: 'Ilang baitang mayroon ang 3-bit ADC?', opts: ['3', '8', '10', '1024'], a: 1, why: '2³ = 8 baitang (0 hanggang 7).' }
      ]
    },
    {
      id: 'pot', ch: 3, type: 'build', title: 'Potentiometer + Serial Monitor', sub: 'analogRead at Serial.println',
      lesson: [
        { h: 'Ang potentiometer (pot)', bata: ['Ang pot ay resistor na naaayos — may knob na iniikot.', 'May 3 paa: ang dalawang dulo (1 at 2) at ang gitna (W, "wiper").', 'Ikabit ang isang dulo sa 5V, ang kabila sa GND, at ang gitna sa A0.', 'Habang iniikot mo, nagbabago ang boltahe sa gitna mula 0V hanggang 5V. Ito ay "voltage divider"!'],
          buhay: 'Ang volume knob ng radyo o speaker — iyan ay potentiometer!',
          take: 'Pot: dulo→5V, dulo→GND, gitna→analog pin. Iniikot = nagbabagong boltahe.' },
        { h: 'Ang Serial Monitor', bata: ['Paano natin makikita ang numerong binabasa ng Arduino? Gamit ang Serial Monitor!', 'Serial.begin(9600); — sa setup(): simulan ang usapan sa computer sa bilis na 9600 baud.', 'Serial.println(val); — ipadala ang value at bumaba sa bagong linya.', 'Serial.print() ay walang bagong linya. Napakagamit nito sa DEBUGGING — para makita kung ano ang iniisip ng Arduino!'],
          buhay: 'Parang text message mula sa Arduino papunta sa iyo. Ang 9600 ay ang bilis — dapat pareho sa magkabilang dulo, parang parehong wika.',
          take: 'Serial.begin(9600) sa setup, Serial.println(value) para makita ang numero. Pinakamahusay na kaibigan sa debugging!',
          py: 'def setup():\n    pass   # sa Python mode, handa na agad ang print()\n\ndef loop():\n    val = analogRead(POT)\n    print(val)     # parang Serial.println\n    delay(500)' }
      ],
      task: 'Ikabit ang potentiometer sa A0 (dulo→5V, gitna→A0, dulo→GND). I-upload at ikutin ang knob (slider) — panoorin ang numero sa Serial Monitor!',
      goals: ['Nagpapakita ng numero sa Serial Monitor', 'Nagbabago mula ~0 hanggang ~1023 habang iniikot'],
      guide: ['Pot paa 1 → 5V', 'Pot gitna (W) → A0', 'Pot paa 2 → GND'],
      comps: [POT], pre: [],
      code: { c: 'const int POT = 0;   // pot sa analog pin 0 (A0)\nint val = 0;         // dito ilalagay ang nabasa\n\nvoid setup() {\n  Serial.begin(9600);   // simulan ang serial\n}\n\nvoid loop() {\n  val = analogRead(POT);   // basahin ang pot (0-1023)\n  Serial.println(val);     // ipakita sa Serial Monitor\n  delay(500);              // hintay ng kalahating segundo\n}\n',
        py: 'POT = 0   # pot sa A0\n\ndef setup():\n    pass\n\ndef loop():\n    val = analogRead(POT)   # basahin ang pot (0-1023)\n    print(val)              # ipakita sa Serial Monitor\n    delay(500)\n' },
      sol: { wires: POTW },
      test: {
        duration: 3200, events: [{ t: 0, act: 'pot', id: 'p1', v: 0 }, { t: 1100, act: 'pot', id: 'p1', v: 0.5 }, { t: 2100, act: 'pot', id: 'p1', v: 1 }], probes: [],
        check(rec) {
          const n = H.nums(rec); const lo = n.slice(0, 2), mid = n.slice(3, 5), hi = n.slice(5);
          const fwd = lo.some(x => x < 60) && mid.some(x => x > 440 && x < 580) && hi.some(x => x > 960);
          const rev = lo.some(x => x > 960) && mid.some(x => x > 440 && x < 580) && hi.some(x => x < 60);
          return [H.ok(n.length >= 4, 'May numero sa Serial Monitor (' + n.length + ' linya)'), H.ok(fwd || rev, 'Nagbabago mula ~0 hanggang ~1023' + (rev ? ' (baliktad ang direksyon — ayos lang!)' : '') + (n.length ? ' — nabasa: ' + n.slice(0, 7).join(', ') : ''))];
        }
      },
      hints: ['Ang gitnang paa (W) ang papunta sa A0.', 'Kung laging random ang numero, hindi nakakabit ang A0 (floating).', 'Kung laging 0 o 1023, baka ang gitna ay nakakabit sa GND o 5V.'],
      quiz: [
        { q: 'Saan ikinakabit ang gitnang paa (wiper) ng pot?', opts: ['5V', 'GND', 'Analog pin (A0)', 'Pin 13'], a: 2, why: 'Ang gitna ang may nagbabagong boltahe na babasahin ng analog pin.' },
        { q: 'Ano ang ginagawa ng Serial.begin(9600)?', opts: ['Binubuksan ang LED', 'Sinisimulan ang komunikasyon sa computer', 'Naghihintay ng 9600 ms', 'Binabasa ang pin 9600'], a: 1, why: 'Sinisimulan nito ang serial na usapan sa bilis na 9600 baud.' }
      ]
    },
    {
      id: 'temp', ch: 3, type: 'build', title: 'Temperature Alert (TMP36)', sub: 'Sensor + if/else if/else',
      lesson: [
        { h: 'Ang TMP36 temperature sensor', bata: ['Ang TMP36 ay maliit na sensor na naglalabas ng boltahe depende sa init.', 'May 3 paa (tingnan ang PATAG na mukha): kaliwa = +V (5V), gitna = OUT (sa A0), kanan = GND.', 'Pormula: Temperatura (°C) = (100 × boltahe) − 50. Kaya 0.75V = 25°C.', 'MAG-INGAT: kung baliktad, iinit ito nang sobra at puwede kang mapaso!'],
          buhay: 'Ang aircon na may "auto" mode: may temperature sensor na nagsasabi kung kailan lalakas o hihina ang lamig.',
          take: 'TMP36: +V→5V, OUT→A0, GND→GND. °C = 100×V − 50.' },
        { h: 'if / else if / else at "threshold"', bata: ['Ang threshold ay hangganan. Hal. LOWER_BOUND = 139 (~18°C), UPPER_BOUND = 147 (~22°C).', 'if (val < LOWER_BOUND) → MALAMIG → asul.', 'else if (val > UPPER_BOUND) → MAINIT → pula.', 'else → TAMANG-TAMA → berde. Isa lang ang tatakbo sa tatlo!'],
          buhay: 'Parang traffic light ng init: asul = lamig, berde = sakto, pula = init. Ginagamit ito sa mga incubator ng itlog at greenhouse.',
          take: 'if / else if / else = pumili ng ISA sa maraming posibilidad.',
          py: 'if val < LOWER_BOUND:\n    # asul\nelif val > UPPER_BOUND:\n    # pula\nelse:\n    # berde' }
      ],
      task: 'Ikabit ang TMP36 (+V→5V, OUT→A0, GND→GND) at kumpletuhin ang else (BERDE). Ilipat ang temperature slider para subukan.',
      goals: ['Malamig (10°C): ASUL', 'Sakto (20°C): BERDE', 'Mainit (30°C): PULA'],
      guide: ['TMP36 +V → 5V', 'TMP36 OUT → A0', 'TMP36 GND → GND'],
      comps: RGBC.concat([{ id: 't1', type: 'tmp36', x: 110, y: 580 }]), pre: lock(RGBW),
      code: { c: '// Temperature Alert!\nconst int BLED = 9;    // Asul sa pin 9\nconst int GLED = 10;   // Berde sa pin 10\nconst int RLED = 11;   // Pula sa pin 11\nconst int TEMP = 0;    // TMP36 sa A0\n\nconst int LOWER_BOUND = 139;   // ~18°C\nconst int UPPER_BOUND = 147;   // ~22°C\nint val = 0;\n\nvoid setup() {\n  pinMode(BLED, OUTPUT);\n  pinMode(GLED, OUTPUT);\n  pinMode(RLED, OUTPUT);\n}\n\nvoid loop() {\n  val = analogRead(TEMP);\n\n  if (val < LOWER_BOUND) {         // MALAMIG = asul\n    digitalWrite(RLED, HIGH);\n    digitalWrite(GLED, HIGH);\n    digitalWrite(BLED, LOW);\n  } else if (val > UPPER_BOUND) {  // MAINIT = pula\n    digitalWrite(RLED, LOW);\n    digitalWrite(GLED, HIGH);\n    digitalWrite(BLED, HIGH);\n  } else {                         // SAKTO = berde\n    digitalWrite(RLED, ____);\n    digitalWrite(GLED, ____);\n    digitalWrite(BLED, ____);\n  }\n}\n',
        py: '# Temperature Alert!\nBLED = 9    # Asul\nGLED = 10   # Berde\nRLED = 11   # Pula\nTEMP = 0    # TMP36 sa A0\nLOWER_BOUND = 139   # ~18 C\nUPPER_BOUND = 147   # ~22 C\n\ndef setup():\n    pinMode(BLED, OUTPUT)\n    pinMode(GLED, OUTPUT)\n    pinMode(RLED, OUTPUT)\n\ndef loop():\n    val = analogRead(TEMP)\n    if val < LOWER_BOUND:       # MALAMIG = asul\n        digitalWrite(RLED, HIGH)\n        digitalWrite(GLED, HIGH)\n        digitalWrite(BLED, LOW)\n    elif val > UPPER_BOUND:     # MAINIT = pula\n        digitalWrite(RLED, LOW)\n        digitalWrite(GLED, HIGH)\n        digitalWrite(BLED, HIGH)\n    else:                       # SAKTO = berde\n        digitalWrite(RLED, ____)\n        digitalWrite(GLED, ____)\n        digitalWrite(BLED, ____)\n' },
      sol: { wires: [{ a: 't1.VS', b: 'uno.5V' }, { a: 't1.OUT', b: 'uno.A0' }, { a: 't1.GND', b: 'uno.GND' }], fixSeq: ['HIGH', 'LOW', 'HIGH'] },
      test: {
        duration: 3000, temp: 22, events: [{ t: 0, act: 'temp', v: 10 }, { t: 1000, act: 'temp', v: 20 }, { t: 2000, act: 'temp', v: 30 }], probes: [700, 1700, 2700],
        check(rec) { const c = t => H.colorName(H.rgb(rec, t, 'rgb'));
          return [H.ok(c(700) === 'asul', '10°C: ASUL (nakita: ' + c(700) + ')'), H.ok(c(1700) === 'berde', '20°C: BERDE (nakita: ' + c(1700) + ')'), H.ok(c(2700) === 'pula', '30°C: PULA (nakita: ' + c(2700) + ')')]; }
      },
      hints: ['Para BERDE lang sa common anode: berde = LOW, ang iba = HIGH.', 'Ang patag na mukha ng TMP36: kaliwa +V, gitna OUT, kanan GND.'],
      quiz: [
        { q: 'Kung 0.75V ang labas ng TMP36, ilang °C?', opts: ['75°C', '25°C', '7.5°C', '50°C'], a: 1, why: '100 × 0.75 − 50 = 25°C.' },
        { q: 'Ilan sa if / else if / else ang tatakbo sa isang ikot?', opts: ['Lahat', 'Isa lang', 'Dalawa', 'Wala'], a: 1, why: 'Isa lang — ang unang kondisyong totoo (o ang else kung wala).' }
      ]
    },
    {
      id: 'nightlight', ch: 3, type: 'build', title: 'Photoresistor Nightlight', sub: 'Voltage divider, map() at constrain()',
      lesson: [
        { h: 'Photoresistor at voltage divider', bata: ['Ang photoresistor (LDR) ay resistor na nagbabago ayon sa liwanag: maliwanag = mababang resistance, madilim = mataas.', 'Pero ang Arduino ay sumusukat ng BOLTAHE, hindi resistance. Kaya gumagawa tayo ng "voltage divider".', 'Ikabit: 5V → LDR → A0 → 10kΩ → GND. Ang boltahe sa gitna (A0) ay nagbabago ayon sa liwanag.', 'Pormula: Vout = 5V × R2 ÷ (R1 + R2).'],
          buhay: 'Ang mga ilaw-poste sa kalsada na kusang bumubukas sa gabi — may photoresistor ang mga iyan!',
          take: 'Voltage divider = dalawang resistor na naghahati ng boltahe. Ginagawa nitong boltahe ang pagbabago ng resistance.' },
        { h: 'map() at constrain()', bata: ['map(val, 200, 900, 255, 0) — isinasalin ang numero mula sa isang saklaw (200–900) papunta sa iba (255–0).', 'Pansinin: 255 → 0 (baliktad!) para kapag MADILIM (mababang val), MALIWANAG ang LED.', 'Pero paano kung ang val ay 100 o 950 (labas sa 200–900)? Lalabas ang map ng higit 255 o negatibo!', 'constrain(val, 0, 255) — "ikulong" ang numero sa 0–255 para ligtas.'],
          buhay: 'Ang map ay parang pag-convert ng iskor sa grado: 0–50 puntos → 75–100 na grado. Ang constrain ay parang "hindi puwedeng lumampas sa 100 o bumaba sa 0".',
          take: 'map() = isalin ang saklaw. constrain() = ikulong sa minimum at maximum.',
          py: 'val = analogRead(LIGHT)\nval = map(val, MIN_LIGHT, MAX_LIGHT, 255, 0)\nval = constrain(val, 0, 255)\nanalogWrite(RLED, val)' }
      ],
      task: 'Gumawa ng voltage divider: 5V → photoresistor → A0 → 10kΩ → GND. Punan ang map() para lumiwanag ang LED kapag DUMIDILIM. Gamitin ang "Liwanag" slider.',
      goals: ['Maliwanag na paligid: patay ang LED', 'Madilim: maliwanag ang LED', 'Katamtaman: katamtaman din ang LED'],
      guide: ['5V → photoresistor (kahit anong paa)', 'Kabilang paa ng photoresistor → A0', 'A0 → 10kΩ resistor → GND'],
      comps: LED9.concat([{ id: 'ldr', type: 'ldr', x: 110, y: 580 }, { id: 'r2', type: 'resistor', ohms: 10000, x: 250, y: 600 }]), pre: lock(LED9W),
      code: { c: 'const int RLED = 9;       // LED sa pin 9 (PWM)\nconst int LIGHT = 0;      // photoresistor sa A0\nconst int MIN_LIGHT = 200;\nconst int MAX_LIGHT = 900;\nint val = 0;\n\nvoid setup() {\n  pinMode(RLED, OUTPUT);\n}\n\nvoid loop() {\n  val = analogRead(LIGHT);\n  // madilim (MIN) = 255 maliwanag; maliwanag (MAX) = 0 patay\n  val = map(val, MIN_LIGHT, MAX_LIGHT, ____, ____);\n  val = constrain(val, 0, 255);\n  analogWrite(RLED, val);\n}\n',
        py: 'RLED = 9       # LED sa pin 9 (PWM)\nLIGHT = 0      # photoresistor sa A0\nMIN_LIGHT = 200\nMAX_LIGHT = 900\n\ndef setup():\n    pinMode(RLED, OUTPUT)\n\ndef loop():\n    val = analogRead(LIGHT)\n    # madilim (MIN) = 255; maliwanag (MAX) = 0\n    val = map(val, MIN_LIGHT, MAX_LIGHT, ____, ____)\n    val = constrain(val, 0, 255)\n    analogWrite(RLED, val)\n' },
      sol: { wires: [{ a: 'uno.5V', b: 'ldr.1' }, { a: 'ldr.2', b: 'uno.A0' }, { a: 'ldr.2', b: 'r2.1' }, { a: 'r2.2', b: 'uno.GND' }], fixSeq: ['255', '0'] },
      test: {
        duration: 3000, light: 0.6, events: [{ t: 0, act: 'light', v: 0.85 }, { t: 1000, act: 'light', v: 0.05 }, { t: 2000, act: 'light', v: 0.5 }], probes: [600, 1600, 2600],
        check(rec) { const a = H.led(rec, 600, 'l1'), b = H.led(rec, 1600, 'l1'), c = H.led(rec, 2600, 'l1');
          return [H.ok(a < 0.15, 'Maliwanag na paligid: patay ang LED (' + Math.round(a * 100) + '%)'), H.ok(b > 0.7, 'Madilim: maliwanag ang LED (' + Math.round(b * 100) + '%)'), H.ok(c > 0.15 && c < 0.85, 'Katamtaman: katamtaman din (' + Math.round(c * 100) + '%)')]; }
      },
      hints: ['Ang map ay: map(val, MIN_LIGHT, MAX_LIGHT, 255, 0).', 'Ang A0 ay nasa gitna ng photoresistor at ng 10kΩ.'],
      quiz: [
        { q: 'Ano ang constrain(300, 0, 255)?', opts: ['300', '255', '0', '45'], a: 1, why: 'Lampas sa 255 kaya ikinukulong sa 255.' },
        { q: 'Sa voltage divider na 5V→10kΩ→A0→10kΩ→GND, ilang volts sa A0?', opts: ['5V', '2.5V', '0V', '10V'], a: 1, why: '5 × 10k ÷ (10k + 10k) = 2.5V — nahati sa gitna.' }
      ]
    },

    /* ---------------- KABANATA 4 ---------------- */
    {
      id: 'motor', ch: 4, type: 'build', title: 'Transistor at DC Motor', sub: 'NPN switch, diode, battery',
      lesson: [
        { h: 'Bakit hindi puwedeng direkta sa pin ang motor?', bata: ['Ang isang Arduino pin ay kaya lang ng ~20–40 mA (milliamps).', 'Ang maliit na DC motor ay kumukuha ng 200–1000 mA! Masisira ang pin kung direkta.', 'Kaya gagamit tayo ng hiwalay na kuryente (9V battery) para sa motor.', 'At ang Arduino ay magiging "taga-utos" lang sa isang malakas na switch: ang TRANSISTOR.'],
          buhay: 'Parang guwardiya ng gate: hindi niya kayang buhatin ang mabigat na gate mag-isa, pero pinipindot niya ang button ng motor ng gate. Ang Arduino ang guwardiya, ang transistor ang button.',
          take: 'Ang motor ay nangangailangan ng malaking kuryente — huwag direkta sa pin. Gumamit ng transistor at hiwalay na battery.' },
        { h: 'Ang NPN transistor bilang switch', bata: ['May 3 paa: Base (B), Collector (C), Emitter (E).', 'Maliit na kuryente sa Base (mula sa pin, dumadaan sa 1kΩ resistor) → BUMUBUKAS ang malaking daan mula Collector papuntang Emitter.', 'Emitter → GND. Collector → motor. Ang kabilang dulo ng motor → + ng 9V battery.', 'Dahil PWM ang pin (analogWrite), mapapabilis o mapapabagal natin ang motor!'],
          buhay: 'Parang gripo na may maliit na hawakan (Base): kaunting pihit mo lang, malakas na tubig (kuryente ng motor) ang dadaloy.',
          take: 'Base = utos (may 1kΩ). Collector = motor. Emitter = GND.' },
        { h: 'Protection diode at common ground', bata: ['Ang motor ay may coil (inductor). Kapag biglang pinatay, naglalabas ito ng malakas na "spike" ng boltahe — parang sipa!', 'Ang diode na nakabaliktad sa motor (guhit/K sa +) ay sumasalo ng spike para hindi masira ang transistor. Tinatawag itong flyback diode.', 'Ang − ng battery ay dapat nakakabit sa GND ng Arduino (common ground) — para iisa ang "0V" ng lahat.'],
          buhay: 'Ang flyback diode ay parang shock absorber ng motorsiklo — sinasalo ang biglang alog para hindi masira ang iba.',
          take: 'Laging maglagay ng flyback diode sa motor, at pagdugtungin ang GND ng battery at Arduino.' }
      ],
      task: 'Buuin ang motor circuit: pin 9 → 1kΩ → Base; Emitter → GND; Collector → motor; motor → 9V (+); battery (−) → GND; diode sa magkabilang dulo ng motor (guhit/K sa +).',
      goals: ['Umiikot nang mabilis ang motor sa itaas ng ramp', 'Tumitigil ang motor sa dulo', 'May protection diode'],
      guide: ['Pin 9 → 1kΩ → NPN Base (B)', 'NPN Emitter (E) → GND', 'NPN Collector (C) → Motor paa 2', 'Motor paa 1 → Battery (+)', 'Battery (−) → GND', 'Diode K (may guhit) → Battery (+), Diode A → Motor paa 2'],
      comps: MOT, pre: [],
      code: { c: '// Pabilisin at pabagalin ang motor\nconst int MOTOR = 9;   // motor (sa transistor) sa pin 9\n\nvoid setup() {\n  pinMode(MOTOR, OUTPUT);\n}\n\nvoid loop() {\n  for (int i = 0; i < 256; i++) {   // pabilis\n    analogWrite(MOTOR, i);\n    delay(10);\n  }\n  delay(2000);                      // todo bilis\n  for (int i = 255; i >= 0; i--) {  // pabagal\n    analogWrite(MOTOR, i);\n    delay(10);\n  }\n  delay(2000);                      // nakatigil\n}\n',
        py: '# Pabilisin at pabagalin ang motor\nMOTOR = 9\n\ndef setup():\n    pinMode(MOTOR, OUTPUT)\n\ndef loop():\n    for i in range(256):          # pabilis\n        analogWrite(MOTOR, i)\n        delay(10)\n    delay(2000)                   # todo bilis\n    for i in range(255, -1, -1):  # pabagal\n        analogWrite(MOTOR, i)\n        delay(10)\n    delay(2000)                   # nakatigil\n' },
      sol: { wires: MOTW },
      test: {
        duration: 8000, probes: [3500, 7700],
        check(rec) { const a = Math.abs(H.motor(rec, 3500, 'm1')), b = Math.abs(H.motor(rec, 7700, 'm1'));
          const diodeOk = !rec.diag.some(m => /flyback/.test(m.id)) && !rec.sim.burnt.has('d1');
          return [H.ok(a > 0.6, 'Umiikot nang mabilis (' + Math.round(a * 100) + '%)'), H.ok(b < 0.05 && a > 0.6, 'Tumitigil sa dulo'), H.ok(diodeOk && a > 0.6, diodeOk ? 'May protection diode' : 'Wala o mali ang protection diode')]; }
      },
      hints: ['Sundan ang "Gabay sa Wiring" sa Aral tab.', 'Ang guhit ng diode ay ang K — dapat sa + ng battery.', 'Huwag kalimutan: battery (−) → GND ng Arduino.'],
      quiz: [
        { q: 'Bakit may 1kΩ resistor sa Base?', opts: ['Para lumamig', 'Para limitahan ang kuryente mula sa pin', 'Para sa ilaw', 'Hindi kailangan'], a: 1, why: 'Kung wala, sobrang kuryente ang dadaloy mula sa pin papunta sa Base at masisira ang pin.' },
        { q: 'Ano ang trabaho ng flyback diode?', opts: ['Pabilisin ang motor', 'Saluhin ang voltage spike kapag pinatay ang motor', 'Gawing AC ang DC', 'Pailawin ang motor'], a: 1, why: 'Pinoprotektahan nito ang transistor mula sa biglang spike ng coil ng motor.' }
      ]
    },
    {
      id: 'motorpot', ch: 4, type: 'build', title: 'Kontrol ng Bilis gamit ang Pot', sub: 'analogRead → map → analogWrite',
      lesson: [
        { h: 'Pagsasama ng input at output', bata: ['Babasahin natin ang pot (0–1023).', 'Pero ang analogWrite ay 0–255 lang!', 'Kaya gagamitin ang map(val, 0, 1023, 0, 255) para isalin.', 'Ang resulta: ikot ng knob = bilis ng motor. Ito ang "speed control"!'],
          buhay: 'Ang regulator ng electric fan (1-2-3) o ang throttle ng scooter — iniikot mo para bumilis.',
          take: 'Input (sensor) → isalin (map) → output (motor). Ito ang puso ng halos lahat ng proyekto!',
          py: 'val = analogRead(POT)\nval = map(val, 0, 1023, 0, 255)\nanalogWrite(MOTOR, val)' }
      ],
      task: 'Ikabit ang potentiometer sa A0, at punan ang ____ sa map() para mula 0 hanggang 255 ang bilis.',
      goals: ['Pot sa 0: nakatigil', 'Pot sa gitna: katamtaman', 'Pot sa dulo: mabilis'],
      guide: ['Pot paa 1 → 5V', 'Pot gitna (W) → A0', 'Pot paa 2 → GND'],
      comps: MOT.concat([POT]), pre: lock(MOTW),
      code: { c: 'const int MOTOR = 9;   // motor sa pin 9\nconst int POT = 0;     // pot sa A0\nint val = 0;\n\nvoid setup() {\n  pinMode(MOTOR, OUTPUT);\n}\n\nvoid loop() {\n  val = analogRead(POT);              // 0-1023\n  val = map(val, 0, 1023, 0, ____);   // gawing 0-255\n  analogWrite(MOTOR, val);\n}\n',
        py: 'MOTOR = 9   # motor sa pin 9\nPOT = 0     # pot sa A0\n\ndef setup():\n    pinMode(MOTOR, OUTPUT)\n\ndef loop():\n    val = analogRead(POT)              # 0-1023\n    val = map(val, 0, 1023, 0, ____)   # gawing 0-255\n    analogWrite(MOTOR, val)\n' },
      sol: { wires: POTW, fixSeq: ['255'] },
      test: {
        duration: 3000, events: [{ t: 0, act: 'pot', id: 'p1', v: 0 }, { t: 1000, act: 'pot', id: 'p1', v: 0.5 }, { t: 2000, act: 'pot', id: 'p1', v: 1 }], probes: [700, 1700, 2700],
        check(rec) { const s = t => Math.abs(H.motor(rec, t, 'm1')); const a = s(700), b = s(1700), c = s(2700);
          const ok1 = (a < 0.05 && c > 0.8) || (c < 0.05 && a > 0.8);
          return [H.ok(ok1, 'Nakatigil sa isang dulo, mabilis sa kabila (' + Math.round(a * 100) + '% → ' + Math.round(c * 100) + '%)'), H.ok(b > 0.25 && b < 0.75, 'Katamtaman sa gitna (' + Math.round(b * 100) + '%)')]; }
      },
      hints: ['Ang pinakamataas na value ng analogWrite ay 255.'],
      quiz: [{ q: 'Ano ang map(1023, 0, 1023, 0, 255)?', opts: ['1023', '255', '0', '127'], a: 1, why: 'Ang pinakamataas sa unang saklaw ay nagiging pinakamataas sa pangalawa.' }]
    },
    {
      id: 'hbridge', ch: 4, type: 'build', title: 'H-Bridge: Pasulong at Paatras', sub: 'L293D at mga function',
      lesson: [
        { h: 'Paano paatrasin ang motor?', bata: ['Ang DC motor ay umiikot sa kabilang direksyon kapag binaliktad ang + at −.', 'Ang H-bridge ay 4 na switch na nakaayos na parang letrang H, kasama ang motor sa gitna.', 'Isara ang dalawang switch na magkabilang sulok → pasulong. Ang kabilang pares → paatras!', 'BABALA: Huwag isara ang dalawang switch sa iisang gilid — short circuit ito!'],
          buhay: 'Ang power window ng kotse: iisang motor pero kaya pataas at pababa — gamit ang H-bridge na circuit.',
          take: 'H-bridge = binabaliktad ang direksyon ng kuryente sa motor para umatras ito.' },
        { h: 'Ang L293D chip', bata: ['Ang L293D ay H-bridge na nasa loob na ng isang chip — ligtas at madali!', 'EN (enable): bukas/sarado ang driver. Kapag PWM (analogWrite), kontrolado ang bilis.', 'IN1 at IN2: direksyon. IN1=HIGH, IN2=LOW → pasulong. IN1=LOW, IN2=HIGH → paatras. Pareho LOW → preno (brake).', 'V1 = 5V (para sa "utak" ng chip). V2 = 9V battery (para sa motor). GND = common ground.'],
          buhay: 'Parang manibela at gas pedal: IN1/IN2 ang direksyon (D o R), ang EN ang gas pedal (bilis).',
          take: 'EN = bilis (PWM). IN1/IN2 = direksyon. V1 = 5V, V2 = battery, GND = GND.',
          py: 'def forward(rate):\n    digitalWrite(EN, LOW)\n    digitalWrite(MC1, HIGH)\n    digitalWrite(MC2, LOW)\n    analogWrite(EN, rate)' }
      ],
      task: 'Ikabit ang L293D: EN→9, IN1→3, IN2→2, OUT1/OUT2→motor, V1→5V, V2→battery (+), GND→GND. Punan ang reverse(). Ikutin ang pot: kanan=pasulong, kaliwa=paatras, gitna=preno.',
      goals: ['Pot sa kanan: pasulong', 'Pot sa kaliwa: paatras', 'Pot sa gitna: nakapreno'],
      guide: ['EN → pin 9', 'IN1 → pin 3', 'IN2 → pin 2', 'OUT1 → motor 1, OUT2 → motor 2', 'V1 → 5V, GND → GND', 'V2 → battery (+)'],
      comps: [{ id: 'hb', type: 'hbridge', x: 310, y: 330 }, { id: 'm1', type: 'motor', x: 330, y: 520 }, { id: 'bt', type: 'battery', x: 230, y: 680 }, Object.assign({}, POT, { x: 100, y: 600 })],
      pre: lock(POTW.concat([{ a: 'bt.N', b: 'uno.GND2' }])),
      code: { c: '// H-bridge na kontrol ng motor\nconst int EN = 9;    // Enable (bilis)\nconst int MC1 = 3;   // Motor Control 1\nconst int MC2 = 2;   // Motor Control 2\nconst int POT = 0;   // pot sa A0\nint val = 0;\nint velocity = 0;\n\nvoid setup() {\n  pinMode(EN, OUTPUT);\n  pinMode(MC1, OUTPUT);\n  pinMode(MC2, OUTPUT);\n  brake();\n}\n\nvoid loop() {\n  val = analogRead(POT);\n  if (val > 562) {          // pasulong\n    velocity = map(val, 563, 1023, 0, 255);\n    forward(velocity);\n  } else if (val < 462) {   // paatras\n    velocity = map(val, 461, 0, 0, 255);\n    reverse(velocity);\n  } else {                  // preno\n    brake();\n  }\n}\n\nvoid forward(int rate) {\n  digitalWrite(EN, LOW);\n  digitalWrite(MC1, HIGH);\n  digitalWrite(MC2, LOW);\n  analogWrite(EN, rate);\n}\n\nvoid reverse(int rate) {\n  digitalWrite(EN, LOW);\n  digitalWrite(MC1, ____);\n  digitalWrite(MC2, ____);\n  analogWrite(EN, rate);\n}\n\nvoid brake() {\n  digitalWrite(EN, LOW);\n  digitalWrite(MC1, LOW);\n  digitalWrite(MC2, LOW);\n  digitalWrite(EN, HIGH);\n}\n',
        py: '# H-bridge na kontrol ng motor\nEN = 9    # Enable (bilis)\nMC1 = 3   # Motor Control 1\nMC2 = 2   # Motor Control 2\nPOT = 0   # pot sa A0\n\ndef setup():\n    pinMode(EN, OUTPUT)\n    pinMode(MC1, OUTPUT)\n    pinMode(MC2, OUTPUT)\n    brake()\n\ndef loop():\n    val = analogRead(POT)\n    if val > 562:          # pasulong\n        velocity = map(val, 563, 1023, 0, 255)\n        forward(velocity)\n    elif val < 462:        # paatras\n        velocity = map(val, 461, 0, 0, 255)\n        reverse(velocity)\n    else:                  # preno\n        brake()\n\ndef forward(rate):\n    digitalWrite(EN, LOW)\n    digitalWrite(MC1, HIGH)\n    digitalWrite(MC2, LOW)\n    analogWrite(EN, rate)\n\ndef reverse(rate):\n    digitalWrite(EN, LOW)\n    digitalWrite(MC1, ____)\n    digitalWrite(MC2, ____)\n    analogWrite(EN, rate)\n\ndef brake():\n    digitalWrite(EN, LOW)\n    digitalWrite(MC1, LOW)\n    digitalWrite(MC2, LOW)\n    digitalWrite(EN, HIGH)\n' },
      sol: { wires: [{ a: 'hb.EN', b: 'uno.D9' }, { a: 'hb.IN1', b: 'uno.D3' }, { a: 'hb.IN2', b: 'uno.D2' }, { a: 'hb.OUT1', b: 'm1.1' }, { a: 'hb.OUT2', b: 'm1.2' }, { a: 'hb.VCC1', b: 'uno.5V' }, { a: 'hb.GND', b: 'uno.GND' }, { a: 'hb.VCC2', b: 'bt.P' }], fixSeq: ['LOW', 'HIGH'] },
      test: {
        duration: 3000, events: [{ t: 0, act: 'pot', id: 'p1', v: 1 }, { t: 1000, act: 'pot', id: 'p1', v: 0 }, { t: 2000, act: 'pot', id: 'p1', v: 0.5 }], probes: [700, 1700, 2700],
        check(rec) { const a = H.motor(rec, 700, 'm1'), b = H.motor(rec, 1700, 'm1'), c = H.motor(rec, 2700, 'm1');
          return [H.ok(Math.abs(a) > 0.6, 'Pot sa kanan: umiikot (' + Math.round(a * 100) + '%)'), H.ok(Math.abs(b) > 0.6 && Math.sign(a) !== Math.sign(b), 'Pot sa kaliwa: umiikot PAATRAS (' + Math.round(b * 100) + '%)'), H.ok(Math.abs(c) < 0.05, 'Pot sa gitna: nakapreno (' + Math.round(c * 100) + '%)')]; }
      },
      hints: ['Para paatras: MC1 = LOW, MC2 = HIGH (kabaligtaran ng forward).', 'Kailangan ng V1 sa 5V at GND sa GND — kung wala, "patay" ang chip.', 'Ang V2 ang nagbibigay ng kuryente sa motor — sa battery (+).'],
      quiz: [{ q: 'Sa L293D, ano ang IN1=LOW at IN2=HIGH?', opts: ['Pasulong', 'Paatras', 'Preno', 'Short circuit'], a: 1, why: 'Kabaligtaran ng pasulong, kaya paatras ang ikot.' }, { q: 'Saan ikinakabit ang V2 (VCC2)?', opts: ['Pin 9', 'GND', '+ ng motor battery', 'A0'], a: 2, why: 'Ang V2 ang kuryente para sa motor mismo — mula sa battery.' }]
    },
    {
      id: 'robot', ch: 4, type: 'build', robot: true, title: 'Final Boss: Robot na Sumusunod sa Ilaw', sub: 'Dalawang motor, dalawang sensor',
      lesson: [
        { h: 'Paano "nakakakita" ang robot?', bata: ['May dalawang photoresistor sa harap: kaliwa (A0) at kanan (A1).', 'Kung mas maliwanag sa KALIWA, kailangang lumiko pakaliwa ang robot.', 'Para lumiko pakaliwa, pabilisin ang KANANG gulong! (Subukan mong itulak ang kanang bahagi ng shopping cart — liliko ito pakaliwa.)', 'Kaya: ang KALIWANG sensor ang kumokontrol sa KANANG motor, at vice versa.'],
          buhay: 'Ganito gumagana ang mga simpleng robot sa robotics competition (line follower, light follower), at pati ang ilang robot vacuum.',
          take: 'Krus ang koneksyon: kaliwang sensor → kanang motor, kanang sensor → kaliwang motor.' },
        { h: 'Mga function na may String', bata: ['Ang forward("left", 200) ay nagpapasulong sa kaliwang motor nang 200 bilis.', 'Ang "left" ay String (text). Sa loob ng function, tinitingnan natin: if (motor == "left") ...', 'Kaya iisang function lang para sa dalawang motor — mas maikli at malinis!'],
          buhay: 'Parang remote control na may isang button pero may selector: "kaliwa" o "kanan".',
          take: 'Ang parameter ng function ay puwedeng text (String) para pumili ng gagawin.' }
      ],
      task: 'Nasa arena ang robot. Punan ang dalawang ____ para sumunod ito sa ilaw (dilaw na bilog). Tandaan: kaliwang sensor → KANANG motor!',
      goals: ['Nakarating ang robot sa ilaw'],
      comps: [], pre: [],
      code: { c: '// Robot na sumusunod sa ilaw!\nconst int RIGHT_EN = 9;    // kanang motor: bilis\nconst int RIGHT_MC1 = 2;\nconst int RIGHT_MC2 = 3;\nconst int LEFT_EN = 10;    // kaliwang motor: bilis\nconst int LEFT_MC1 = 4;\nconst int LEFT_MC2 = 5;\nconst int LEFT_LIGHT_SENSOR = 0;    // A0\nconst int RIGHT_LIGHT_SENSOR = 1;   // A1\nconst int LIGHT_THRESHOLD_MIN = 810;\nconst int LIGHT_THRESHOLD_MAX = 1100;\nconst int SPEED_MIN = 150;\nconst int SPEED_MAX = 255;\n\nvoid setup() {\n  pinMode(RIGHT_EN, OUTPUT);\n  pinMode(RIGHT_MC1, OUTPUT);\n  pinMode(RIGHT_MC2, OUTPUT);\n  pinMode(LEFT_EN, OUTPUT);\n  pinMode(LEFT_MC1, OUTPUT);\n  pinMode(LEFT_MC2, OUTPUT);\n  brake("left");\n  brake("right");\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int left_light = analogRead(LEFT_LIGHT_SENSOR);\n  int right_light = analogRead(RIGHT_LIGHT_SENSOR);\n  delay(50);\n  Serial.print("L:");\n  Serial.print(left_light);\n  Serial.print(" R:");\n  Serial.println(right_light);\n\n  // KANANG sensor ang kumokontrol sa KALIWANG motor\n  if (right_light >= LIGHT_THRESHOLD_MIN) {\n    int left_speed = map(right_light, LIGHT_THRESHOLD_MIN, LIGHT_THRESHOLD_MAX, SPEED_MIN, SPEED_MAX);\n    left_speed = constrain(left_speed, SPEED_MIN, SPEED_MAX);\n    forward("____", left_speed);\n  } else {\n    brake("left");\n  }\n\n  // KALIWANG sensor ang kumokontrol sa KANANG motor\n  if (left_light >= LIGHT_THRESHOLD_MIN) {\n    int right_speed = map(left_light, LIGHT_THRESHOLD_MIN, LIGHT_THRESHOLD_MAX, SPEED_MIN, SPEED_MAX);\n    right_speed = constrain(right_speed, SPEED_MIN, SPEED_MAX);\n    forward("____", right_speed);\n  } else {\n    brake("right");\n  }\n}\n\nvoid forward(String motor, int rate) {\n  if (motor == "left") {\n    digitalWrite(LEFT_EN, LOW);\n    digitalWrite(LEFT_MC1, HIGH);\n    digitalWrite(LEFT_MC2, LOW);\n    analogWrite(LEFT_EN, rate);\n  } else if (motor == "right") {\n    digitalWrite(RIGHT_EN, LOW);\n    digitalWrite(RIGHT_MC1, HIGH);\n    digitalWrite(RIGHT_MC2, LOW);\n    analogWrite(RIGHT_EN, rate);\n  }\n}\n\nvoid brake(String motor) {\n  if (motor == "left") {\n    digitalWrite(LEFT_EN, LOW);\n    digitalWrite(LEFT_MC1, LOW);\n    digitalWrite(LEFT_MC2, LOW);\n    digitalWrite(LEFT_EN, HIGH);\n  } else if (motor == "right") {\n    digitalWrite(RIGHT_EN, LOW);\n    digitalWrite(RIGHT_MC1, LOW);\n    digitalWrite(RIGHT_MC2, LOW);\n    digitalWrite(RIGHT_EN, HIGH);\n  }\n}\n',
        py: '# Robot na sumusunod sa ilaw!\nRIGHT_EN = 9\nRIGHT_MC1 = 2\nRIGHT_MC2 = 3\nLEFT_EN = 10\nLEFT_MC1 = 4\nLEFT_MC2 = 5\nLEFT_LIGHT_SENSOR = 0    # A0\nRIGHT_LIGHT_SENSOR = 1   # A1\nLIGHT_THRESHOLD_MIN = 810\nLIGHT_THRESHOLD_MAX = 1100\nSPEED_MIN = 150\nSPEED_MAX = 255\n\ndef setup():\n    pinMode(RIGHT_EN, OUTPUT)\n    pinMode(RIGHT_MC1, OUTPUT)\n    pinMode(RIGHT_MC2, OUTPUT)\n    pinMode(LEFT_EN, OUTPUT)\n    pinMode(LEFT_MC1, OUTPUT)\n    pinMode(LEFT_MC2, OUTPUT)\n    brake("left")\n    brake("right")\n\ndef loop():\n    left_light = analogRead(LEFT_LIGHT_SENSOR)\n    right_light = analogRead(RIGHT_LIGHT_SENSOR)\n    delay(50)\n    print("L:", left_light, "R:", right_light)\n\n    # KANANG sensor -> KALIWANG motor\n    if right_light >= LIGHT_THRESHOLD_MIN:\n        left_speed = map(right_light, LIGHT_THRESHOLD_MIN, LIGHT_THRESHOLD_MAX, SPEED_MIN, SPEED_MAX)\n        left_speed = constrain(left_speed, SPEED_MIN, SPEED_MAX)\n        forward("____", left_speed)\n    else:\n        brake("left")\n\n    # KALIWANG sensor -> KANANG motor\n    if left_light >= LIGHT_THRESHOLD_MIN:\n        right_speed = map(left_light, LIGHT_THRESHOLD_MIN, LIGHT_THRESHOLD_MAX, SPEED_MIN, SPEED_MAX)\n        right_speed = constrain(right_speed, SPEED_MIN, SPEED_MAX)\n        forward("____", right_speed)\n    else:\n        brake("right")\n\ndef forward(motor, rate):\n    if motor == "left":\n        digitalWrite(LEFT_EN, LOW)\n        digitalWrite(LEFT_MC1, HIGH)\n        digitalWrite(LEFT_MC2, LOW)\n        analogWrite(LEFT_EN, rate)\n    elif motor == "right":\n        digitalWrite(RIGHT_EN, LOW)\n        digitalWrite(RIGHT_MC1, HIGH)\n        digitalWrite(RIGHT_MC2, LOW)\n        analogWrite(RIGHT_EN, rate)\n\ndef brake(motor):\n    if motor == "left":\n        digitalWrite(LEFT_EN, LOW)\n        digitalWrite(LEFT_MC1, LOW)\n        digitalWrite(LEFT_MC2, LOW)\n        digitalWrite(LEFT_EN, HIGH)\n    elif motor == "right":\n        digitalWrite(RIGHT_EN, LOW)\n        digitalWrite(RIGHT_MC1, LOW)\n        digitalWrite(RIGHT_MC2, LOW)\n        digitalWrite(RIGHT_EN, HIGH)\n' },
      sol: { fixSeq: ['left', 'right'] },
      robotStart: { x: 70, y: 230, h: 0, w: 400, hgt: 300, light: { x: 330, y: 80 } },
      test: {
        duration: 20000, probes: [], robot: { x: 70, y: 230, h: 0, w: 400, hgt: 300, light: { x: 330, y: 80 } },
        check(rec) { const R = rec.sim.robot; return [H.ok(R.reached, R.reached ? 'Nakarating ang robot sa ilaw sa ' + (R.reached / 1000).toFixed(1) + ' segundo!' : 'Hindi nakarating ang robot sa loob ng 20 segundo')]; }
      },
      hints: ['Sa unang if (right_light), ang paandarin ay ang "left" na motor.', 'Sa pangalawang if (left_light), "right" naman.'],
      quiz: [{ q: 'Para lumiko pakaliwa ang robot, aling gulong ang dapat mas mabilis?', opts: ['Kaliwa', 'Kanan', 'Pareho', 'Wala'], a: 1, why: 'Kapag mas mabilis ang kanang gulong, liliko pakaliwa ang robot.' }]
    },

    /* ---------------- DEBUG DOJO ---------------- */
    {
      id: 'dojo-equal', ch: 5, type: 'build', debug: true, title: 'Dojo 1: Laging Bukas!', sub: '= laban sa ==',
      lesson: [{ h: 'Ang bitag ng isang =', bata: ['Ang = ay "ilagay": x = 5 → ang x ay magiging 5.', 'Ang == ay "pareho ba?": x == 5 → totoo ba na 5 ang x?', 'Kung isusulat mo ang if (val = HIGH), ILALAGAY mo ang HIGH sa val — at laging "totoo" ito!', 'Ang compiler ay nagbibigay lang ng BABALA (warning), hindi error — kaya mag-ingat!'], buhay: 'Ang pagtatanong ng "Ikaw ba si Juan?" (==) ay iba sa pagsasabing "Ikaw na si Juan!" (=).', take: 'Sa if, laging == para magkumpara.' }],
      task: 'Laging bukas ang LED kahit hindi pinipindot ang button! Hanapin ang bug (basahin ang babala ng compiler).',
      goals: ['Patay kapag hindi pinipindot', 'Bukas kapag pinipindot', 'Patay ulit pagbitaw'],
      comps: LED9.concat(BTN), pre: lock(LED9W.concat(BTNW)),
      code: { c: 'const int LED = 9;\nconst int BUTTON = 2;\nint val = 0;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  pinMode(BUTTON, INPUT);\n}\n\nvoid loop() {\n  val = digitalRead(BUTTON);\n  if (val = HIGH) {\n    digitalWrite(LED, HIGH);\n  } else {\n    digitalWrite(LED, LOW);\n  }\n}\n',
        py: 'LED = 9\nBUTTON = 2\n\ndef setup():\n    pinMode(LED, OUTPUT)\n    pinMode(BUTTON, INPUT)\n\ndef loop():\n    val = digitalRead(BUTTON)\n    if val = HIGH:\n        digitalWrite(LED, HIGH)\n    else:\n        digitalWrite(LED, LOW)\n' },
      sol: { fix: [['if (val = HIGH)', 'if (val == HIGH)'], ['if val = HIGH:', 'if val == HIGH:']] },
      test: BTN_TEST, hints: ['Tingnan ang loob ng if (...). Isa o dalawang = ?'],
      quiz: [{ q: 'Alin ang tamang pagkumpara?', opts: ['if (x = 5)', 'if (x == 5)', 'if (x := 5)', 'if (x === 5)'], a: 1, why: 'Sa Arduino C++ at Python, == ang pagkumpara.' }]
    },
    {
      id: 'dojo-led', ch: 5, type: 'build', debug: true, title: 'Dojo 2: Ayaw Umilaw', sub: 'Pag-debug ng wiring',
      lesson: [{ h: 'Paano mag-debug ng circuit', bata: ['Tama ang code pero walang ilaw? Ang problema ay nasa wiring!', 'Hakbang 1: Sundan ang kuryente mula pin → bawat parte → GND. Buo ba ang bilog?', 'Hakbang 2: Tama ba ang direksyon ng LED (mahabang paa sa +)?', 'Hakbang 3: May resistor ba? Tama ba ang value?'], buhay: 'Parang paghahanap kung bakit walang tubig sa gripo: sundan ang tubo mula tangke hanggang gripo — may bara ba, may putol ba?', take: 'Sundan ang daan ng kuryente: Pin → Resistor → LED(+) → LED(−) → GND.' }],
      task: 'Mali ang pagkakakabit ng LED na ito (at may kulang!). Ayusin ang wiring — tanggalin ang maling wire (pindutin ang wire → Tanggalin) at gumawa ng tama.',
      goals: ['Hindi nasusunog ang LED', 'Maliwanag na umiilaw ang LED'],
      comps: [{ id: 'r1', type: 'resistor', ohms: 220, x: 300, y: 150 }, { id: 'l1', type: 'led', color: 'green', x: 360, y: 270 }],
      pre: [{ a: 'uno.D9', b: 'l1.K' }, { a: 'l1.A', b: 'uno.GNDT' }],
      code: { c: 'const int LED = 9;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  digitalWrite(LED, HIGH);\n}\n\nvoid loop() {\n}\n', py: 'LED = 9\n\ndef setup():\n    pinMode(LED, OUTPUT)\n    digitalWrite(LED, HIGH)\n\ndef loop():\n    pass\n' },
      sol: { wires: LED9W, replaceWires: true },
      test: { duration: 800, probes: [400], check(rec) { const burnt = rec.sim.burnt.has('l1'); return [H.ok(!burnt, burnt ? 'Nasunog ang LED — kulang ng resistor!' : 'Hindi nasunog ang LED'), H.ok(H.led(rec, 400, 'l1') > 0.5, 'Maliwanag na umiilaw ang LED')]; } },
      hints: ['Dalawang problema: baliktad ang LED, at walang resistor.', 'Ang tamang daan: pin 9 → 220Ω → LED (+) → LED (−) → GND.'],
      quiz: [{ q: 'Baliktad ang LED. Ano ang mangyayari?', opts: ['Sasabog', 'Hindi iilaw', 'Iilaw nang iba ang kulay', 'Iilaw pa rin'], a: 1, why: 'One-way ang LED — kapag baliktad, walang dadaloy na kuryente.' }]
    },
    {
      id: 'dojo-pwm', ch: 5, type: 'build', debug: true, title: 'Dojo 3: Ayaw Mag-fade', sub: 'Pin na walang ~',
      lesson: [{ h: 'Hindi lahat ng pin ay PWM', bata: ['Ang analogWrite ay gumagana nang tama lang sa pin na may ~ (3, 5, 6, 9, 10, 11).', 'Sa ibang pin (hal. 13), ang analogWrite ay nagiging ON (kung ≥128) o OFF (kung <128) lang.', 'Kaya imbes na dahan-dahang lumiwanag, biglang bukas/patay lang!'], buhay: 'Parang ilaw na walang dimmer: ON at OFF lang ang switch mo, kahit gaano mo pa ito dahan-dahang itulak.', take: 'Para sa fade, gumamit ng ~ pin.' }],
      task: 'Ang LED ay dapat dahan-dahang lumiliwanag, pero biglang bukas-patay lang. Ayusin: ilipat ang LED sa PWM pin (hal. 9) — sa wiring AT sa code.',
      goals: ['Gumagamit ng PWM pin', 'May katamtamang liwanag habang nag-fe-fade'],
      comps: LED9, pre: [{ a: 'uno.D13', b: 'r1.1' }, { a: 'r1.2', b: 'l1.A' }, { a: 'l1.K', b: 'uno.GNDT' }],
      code: { c: 'const int LED = 13;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  for (int i = 0; i < 256; i++) {\n    analogWrite(LED, i);\n    delay(8);\n  }\n  for (int i = 255; i >= 0; i--) {\n    analogWrite(LED, i);\n    delay(8);\n  }\n}\n', py: 'LED = 13\n\ndef setup():\n    pinMode(LED, OUTPUT)\n\ndef loop():\n    for i in range(256):\n        analogWrite(LED, i)\n        delay(8)\n    for i in range(255, -1, -1):\n        analogWrite(LED, i)\n        delay(8)\n' },
      sol: { wires: LED9W, replaceWires: true, fix: [['const int LED = 13;', 'const int LED = 9;'], ['LED = 13', 'LED = 9']] },
      test: { duration: 3000, probes: [400, 700, 1000, 1500, 2000, 2500, 2800], check(rec) {
        const pins = [...new Set(rec.writes.filter(w => w.a).map(w => w.p))]; const pwm = pins.length && pins.every(p => [3, 5, 6, 9, 10, 11].includes(p));
        const mids = [400, 700, 1000, 1500, 2000, 2500, 2800].map(t => H.led(rec, t, 'l1')).filter(b => b > 0.1 && b < 0.85).length;
        return [H.ok(pwm, 'Gumagamit ng PWM pin' + (pins.length ? ' (pin ' + pins.join(', ') + ')' : '')), H.ok(mids >= 2, 'May katamtamang liwanag habang nag-fe-fade')]; } },
      hints: ['Palitan ang LED = 13 ng LED = 9 sa code.', 'Ilipat din ang wire mula pin 13 papunta sa pin 9.'],
      quiz: [{ q: 'Alin ang PWM pin?', opts: ['2', '7', '10', '13'], a: 2, why: 'Ang 10 ay may ~ (PWM).' }]
    },
    {
      id: 'dojo-float', ch: 5, type: 'build', debug: true, title: 'Dojo 4: Multo sa Button', sub: 'Floating input',
      lesson: [{ h: 'Kapag "nagmumulto" ang button', bata: ['Kumukutitap ang LED kahit walang pumipindot? Parang may multo!', 'Pero hindi multo iyan — floating pin! Walang nagsasabi kung HIGH o LOW ito kapag hindi pinipindot.', 'Dalawang solusyon: (1) 10kΩ pull-down papuntang GND, o (2) pinMode(pin, INPUT_PULLUP) — may built-in na resistor papuntang 5V (pero baliktad ang lohika at button → GND ang wiring).'], buhay: 'Parang antenna na walang nakakabit: sumasagap ito ng kung anu-anong ingay sa hangin.', take: 'Walang floating na input: laging may pull-down o pull-up.' }],
      task: 'Random na kumukutitap ang LED kahit hindi pinipindot ang button. Hanapin ang kulang sa circuit at ayusin.',
      goals: ['Patay kapag hindi pinipindot', 'Bukas kapag pinipindot', 'Patay ulit pagbitaw'],
      comps: LED9.concat(BTN), pre: lock(LED9W).concat([{ a: 'uno.5V', b: 'b1.1' }, { a: 'b1.2', b: 'uno.D2' }]),
      code: { c: 'const int LED = 9;\nconst int BUTTON = 2;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  pinMode(BUTTON, INPUT);\n}\n\nvoid loop() {\n  if (digitalRead(BUTTON) == HIGH) {\n    digitalWrite(LED, HIGH);\n  } else {\n    digitalWrite(LED, LOW);\n  }\n  delay(20);\n}\n', py: 'LED = 9\nBUTTON = 2\n\ndef setup():\n    pinMode(LED, OUTPUT)\n    pinMode(BUTTON, INPUT)\n\ndef loop():\n    if digitalRead(BUTTON) == HIGH:\n        digitalWrite(LED, HIGH)\n    else:\n        digitalWrite(LED, LOW)\n    delay(20)\n' },
      sol: { wires: [{ a: 'b1.2', b: 'r2.1' }, { a: 'r2.2', b: 'uno.GND' }] },
      test: BTN_TEST, hints: ['Tingnan ang babala sa ilalim ng circuit: "floating".', 'Ikabit ang 10kΩ mula sa pin 2 (o paa ng button na nasa pin 2) papuntang GND.'],
      quiz: [{ q: 'Ano ang INPUT_PULLUP?', opts: ['Ginagawang output ang pin', 'Binubuksan ang built-in na resistor papuntang 5V', 'Pinapatay ang pin', 'Pinapabilis ang pin'], a: 1, why: 'May built-in na ~35kΩ pull-up ang Arduino na nabubuksan gamit ang INPUT_PULLUP.' }]
    },
    {
      id: 'dojo-loop', ch: 5, type: 'build', debug: true, title: 'Dojo 5: Walang Pahinga', sub: 'Mali sa for loop',
      lesson: [{ h: 'Ang loop na hindi natatapos', bata: ['Ang for loop ay tumitigil kapag naging MALI ang kondisyon.', 'Kung ang i ay nagsisimula sa 0 at i-- (bawas) ang ginagawa, ang i ay magiging -1, -2, -3...', 'Lagi itong mas maliit sa 3, kaya HINDI matatapos ang loop — infinite loop!', 'Gamitin ang Serial.println(i) para makita kung ano ang nangyayari sa i.'], buhay: 'Parang pag-akyat sa hagdan pero pababa ang hakbang mo — hindi ka makakarating sa itaas kailanman!', take: 'Siguraduhing ang pagbabago (i++ o i--) ay papunta sa pagtatapos ng kondisyon.' }],
      task: 'Ang LED ay dapat kumislap nang 3 beses, tapos magpahinga ng 2 segundo, at ulitin. Pero hindi ito nagpapahinga! Hanapin ang bug.',
      goals: ['Kumikislap nang 3 beses', 'Nagpapahinga ng 2 segundo pagkatapos'],
      comps: LED9, pre: lock(LED9W),
      code: { c: 'const int LED = 9;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  for (int i = 0; i < 3; i--) {\n    digitalWrite(LED, HIGH);\n    delay(200);\n    digitalWrite(LED, LOW);\n    delay(200);\n  }\n  delay(2000);   // pahinga\n}\n', py: 'LED = 9\n\ndef setup():\n    pinMode(LED, OUTPUT)\n\ndef loop():\n    i = 0\n    while i < 3:\n        digitalWrite(LED, HIGH)\n        delay(200)\n        digitalWrite(LED, LOW)\n        delay(200)\n        i = i - 1\n    delay(2000)   # pahinga\n' },
      sol: { fix: [['i--', 'i++'], ['i = i - 1', 'i = i + 1']] },
      test: { duration: 4600, probes: [], check(rec) {
        const s = H.series(rec, 9); const first = s.filter(x => x.t < 1300 && x.v === 1).length; const quiet = !s.some(x => x.t > 1300 && x.t < 3100); const resume = s.some(x => x.t >= 3100 && x.t < 3600);
        return [H.ok(first === 3, 'Kumikislap nang 3 beses (nabilang: ' + first + ')'), H.ok(quiet && resume, 'Nagpapahinga ng 2 segundo, tapos inuulit')]; } },
      hints: ['Tingnan ang ikatlong bahagi ng for loop: i-- o i++?'],
      quiz: [{ q: 'Sa for (int i = 0; i < 3; i--), ano ang mangyayari?', opts: ['3 ikot', 'Walang katapusang ikot', '0 ikot', 'Error'], a: 1, why: 'Ang i ay bumababa (0, -1, -2...) kaya laging < 3.' }]
    },
    {
      id: 'dojo-range', ch: 5, type: 'build', debug: true, title: 'Dojo 6: Baliktad na Nightlight', sub: 'map() at constrain()',
      lesson: [{ h: 'Kapag lumalampas ang numero', bata: ['Ang analogWrite ay umaasa ng 0–255 lang.', 'Kung ibibigay mo ang 300, hindi ito "mas maliwanag" — ito ay umiikot pabalik (300 → 44) kaya malamlam!', 'Ang negatibong numero ay nagiging malaki rin (−50 → 206).', 'Kaya laging gumamit ng constrain(val, 0, 255) pagkatapos ng map().'], buhay: 'Parang odometer ng lumang kotse: pagkalampas sa 999999, bumabalik sa 000000!', take: 'Gumamit ng constrain() para hindi lumampas sa saklaw.' }],
      task: 'Ang nightlight ay lumiliwanag kapag MALIWANAG at kakaiba ang kilos sa dilim. Ayusin ang map() at magdagdag ng constrain().',
      goals: ['Maliwanag na paligid: patay ang LED', 'Madilim: maliwanag ang LED', 'Katamtaman: katamtaman din ang LED'],
      comps: LED9.concat([{ id: 'ldr', type: 'ldr', x: 110, y: 580 }, { id: 'r2', type: 'resistor', ohms: 10000, x: 250, y: 600 }]),
      pre: lock(LED9W.concat([{ a: 'uno.5V', b: 'ldr.1' }, { a: 'ldr.2', b: 'uno.A0' }, { a: 'ldr.2', b: 'r2.1' }, { a: 'r2.2', b: 'uno.GND' }])),
      code: { c: 'const int RLED = 9;\nconst int LIGHT = 0;\nconst int MIN_LIGHT = 200;\nconst int MAX_LIGHT = 900;\nint val = 0;\n\nvoid setup() {\n  pinMode(RLED, OUTPUT);\n}\n\nvoid loop() {\n  val = analogRead(LIGHT);\n  val = map(val, MIN_LIGHT, MAX_LIGHT, 0, 255);\n  analogWrite(RLED, val);\n}\n', py: 'RLED = 9\nLIGHT = 0\nMIN_LIGHT = 200\nMAX_LIGHT = 900\n\ndef setup():\n    pinMode(RLED, OUTPUT)\n\ndef loop():\n    val = analogRead(LIGHT)\n    val = map(val, MIN_LIGHT, MAX_LIGHT, 0, 255)\n    analogWrite(RLED, val)\n' },
      sol: { fix: [['val = map(val, MIN_LIGHT, MAX_LIGHT, 0, 255);', 'val = map(val, MIN_LIGHT, MAX_LIGHT, 255, 0);\n  val = constrain(val, 0, 255);'], ['    val = map(val, MIN_LIGHT, MAX_LIGHT, 0, 255)', '    val = map(val, MIN_LIGHT, MAX_LIGHT, 255, 0)\n    val = constrain(val, 0, 255)']] },
      test: null, hints: ['Pagpalitin ang 0 at 255 sa map().', 'Idagdag ang linya: val = constrain(val, 0, 255);'],
      quiz: [{ q: 'Ano ang analogWrite(9, 300) sa totoong Arduino?', opts: ['Pinakamaliwanag', 'Umiikot sa 44 (malamlam)', 'Error', 'Patay'], a: 1, why: '8-bit lang ang PWM register, kaya 300 − 256 = 44.' }]
    },
    {
      id: 'dojo-serial', ch: 5, type: 'build', debug: true, title: 'Dojo 7: Tahimik na Serial', sub: 'Serial.begin at println',
      lesson: [{ h: 'Bakit walang lumalabas?', bata: ['Kailangan ng Serial.begin(9600) sa setup() bago gumamit ng Serial.print.', 'Ang Serial.print() ay walang bagong linya — magkakadikit ang mga numero: 512512513...', 'Ang Serial.println() ay may bagong linya pagkatapos — mas madaling basahin.'], buhay: 'Parang pagtawag sa telepono: kailangan munang sagutin (begin) bago makapag-usap. At kailangan ng hinto sa pagitan ng mga salita (println)!', take: 'Serial.begin() sa setup, at println para sa maayos na linya.' }],
      task: 'Gusto nating makita ang value ng pot sa Serial Monitor, isang numero bawat linya. Pero walang lumalabas! Ayusin.',
      goals: ['May lumalabas sa Serial Monitor', 'Isang numero bawat linya'],
      comps: [POT], pre: lock(POTW),
      code: { c: 'void setup() {\n}\n\nvoid loop() {\n  int val = analogRead(A0);\n  Serial.print(val);\n  delay(300);\n}\n', py: 'def setup():\n    pass\n\ndef loop():\n    val = analogRead(A0)\n    Serial.print(val)\n    delay(300)\n' },
      sol: { fix: [['void setup() {\n}', 'void setup() {\n  Serial.begin(9600);\n}'], ['Serial.print(val)', 'Serial.println(val)']] },
      test: { duration: 2000, probes: [], check(rec) { const l = H.lines(rec); return [H.ok(rec.serial.length > 0, rec.serial.length ? 'May lumalabas sa Serial Monitor' : 'Walang lumalabas (nakalimutan ang Serial.begin?)'), H.ok(l.length >= 4 && l.every(x => /^\d+$/.test(x)), 'Isang numero bawat linya (' + l.length + ' linya)')]; } },
      hints: ['Idagdag ang Serial.begin(9600); sa loob ng setup().', 'Gamitin ang println imbes na print.'],
      quiz: [{ q: 'Ano ang pagkakaiba ng print at println?', opts: ['Wala', 'Ang println ay may bagong linya sa dulo', 'Ang print ay mas mabilis', 'Ang println ay para sa printer'], a: 1, why: 'Ang "ln" ay "line" — bumababa ito sa bagong linya.' }]
    }
  ];
  const NL = LEVELS.find(l => l.id === 'nightlight'); LEVELS.find(l => l.id === 'dojo-range').test = NL.test;

  const CHAPTERS = [
    { n: 1, title: 'Kilalanin ang Arduino', sub: 'Kabanata 1 · Ang board at ang unang programa' },
    { n: 2, title: 'Digital, PWM at Button', sub: 'Kabanata 2 · LED, breadboard, input at output' },
    { n: 3, title: 'Analog na mga Sensor', sub: 'Kabanata 3 · ADC, pot, temperatura, liwanag' },
    { n: 4, title: 'Transistor at Motor', sub: 'Kabanata 4 · DC motor, H-bridge, robot' },
    { n: 5, title: 'Debug Dojo', sub: 'Hanapin at ayusin ang mga bug' }
  ];

  /* ---------- Encyclopedia ng mga parte ---------- */
  const PARTS_INFO = [
    { type: 'uno', name: 'Arduino Uno', what: 'Maliit na computer (microcontroller board) na may ATmega328P. May 14 digital pins (6 ay PWM) at 6 analog inputs.', use: 'Utak ng proyekto: nagbabasa ng sensor at kumokontrol ng ilaw, motor, at iba pa.', connect: 'USB papunta sa computer para sa code at 5V. 5V at GND para sa circuit mo. Hanggang ~20–40 mA lang bawat pin.', tip: 'Huwag ikabit nang direkta ang 5V sa GND (short circuit!), at huwag lalampas sa 5V ang ilalagay sa pin.' },
    { type: 'breadboard', name: 'Breadboard', what: 'Plastik na may mga butas na may metal na clip sa ilalim.', use: 'Pagbuo ng circuit nang walang paghihinang (soldering).', connect: 'Ang 5 butas sa iisang hanay (a–e o f–j) ay magkadugtong. Ang + at − na linya sa gilid ay magkadugtong pahaba.', tip: 'Ilagay ang mga chip sa ibabaw ng kanal sa gitna.' },
    { type: 'led', name: 'LED (Light Emitting Diode)', what: 'Ilaw na one-way lang ang daloy ng kuryente.', use: 'Indicator, nightlight, display.', connect: 'Mahabang paa (+, anode) → resistor → pin. Maikling paa (−, cathode) → GND.', tip: 'Laging may 220Ω resistor. Kung baliktad, hindi iilaw.' },
    { type: 'resistor', name: 'Resistor', what: 'Pampabagal ng kuryente. Sinusukat sa Ohms (Ω).', use: 'Pagprotekta sa LED, pull-down sa button, voltage divider.', connect: 'Walang direksyon — kahit anong dulo.', tip: 'Kulay ng guhit: 220Ω = pula-pula-brown, 1kΩ = brown-itim-pula, 10kΩ = brown-itim-kahel. Ohm\'s Law: V = I × R.', ohm: true },
    { type: 'button', name: 'Pushbutton', what: 'Switch na nagdudugtong habang pinipindot.', use: 'Input mula sa tao: start, toggle, pili ng mode.', connect: '5V → button → pin, at pin → 10kΩ → GND (pull-down). (Ang totoong button ay may 4 na paa; magkadugtong na ang magkapares.)', tip: 'Tumatalbog (bounce) ito — gumamit ng debounce sa code.' },
    { type: 'pot', name: 'Potentiometer', what: 'Resistor na naiikot (knob) na may 3 paa.', use: 'Volume, bilis, liwanag na kontrol.', connect: 'Dulo → 5V, dulo → GND, gitna (wiper) → analog pin.', tip: 'Kung baliktad ang dalawang dulo, baliktad din ang direksyon ng knob.' },
    { type: 'ldr', name: 'Photoresistor (LDR)', what: 'Resistor na nagbabago sa liwanag: maliwanag = mababa ang Ω, madilim = mataas.', use: 'Nightlight, light-following robot, sensor ng araw.', connect: 'Voltage divider: 5V → LDR → A0 → 10kΩ → GND.', tip: 'Ang Arduino ay sumusukat ng boltahe, kaya kailangan ng kapares na resistor.' },
    { type: 'tmp36', name: 'TMP36 Temperature Sensor', what: 'Sensor na naglalabas ng boltahe ayon sa init: °C = 100 × V − 50.', use: 'Thermometer, alarm sa init, kontrol ng fan.', connect: 'Patag na mukha nakaharap sa iyo: kaliwa → 5V, gitna → A0, kanan → GND.', tip: 'Kung baliktad, iinit ito nang sobra — ingat sa paso!' },
    { type: 'rgb', name: 'RGB LED (Common Anode)', what: 'Tatlong LED (pula, berde, asul) sa iisang bombilya, may 4 na paa.', use: 'Nightlight na nagpapalit ng kulay, status indicator.', connect: 'Pinakamahabang paa (+) → 5V. Bawat kulay → 220Ω → pin.', tip: 'Baliktad ang lohika: LOW = bukas ang kulay.' },
    { type: 'npn', name: 'NPN Transistor (PN2222)', what: 'Elektronikong switch: maliit na kuryente sa Base ang nagbubukas ng malaking kuryente mula Collector papuntang Emitter.', use: 'Pagkontrol ng motor, malalaking ilaw, relay.', connect: 'Pin → 1kΩ → Base. Emitter → GND. Collector → load (motor).', tip: 'Laging may resistor sa Base.' },
    { type: 'diode', name: 'Diode (1N4001)', what: 'One-way na balbula ng kuryente. Ang guhit ay ang Cathode (K).', use: 'Flyback protection sa motor, proteksyon sa baliktad na battery.', connect: 'Sa motor: K (guhit) → + ng battery, A → collector/motor.', tip: 'Kapag baliktad sa motor, magsho-short ito!' },
    { type: 'motor', name: 'DC Motor', what: 'Ginagawang ikot ang kuryente. Baliktarin ang + at − para umatras.', use: 'Gulong ng robot, fan, laruan.', connect: 'Hindi direkta sa pin! Gumamit ng transistor o H-bridge at hiwalay na battery.', tip: 'Maglagay ng flyback diode.' },
    { type: 'battery', name: '9V Battery', what: 'Hiwalay na pinagkukunan ng kuryente.', use: 'Pampaandar ng motor at para gumana ang robot nang walang USB.', connect: '− → GND ng Arduino (common ground). + → motor / V2 ng H-bridge.', tip: 'Huwag pagdugtungin ang + at − (short!). Huwag ikabit ang 9V sa pin ng Arduino.' },
    { type: 'hbridge', name: 'L293D H-Bridge', what: 'Chip na may dalawang H-bridge para kontrolin ang direksyon at bilis ng motor.', use: 'Robot na pasulong at paatras.', connect: 'EN → PWM pin, IN1/IN2 → digital pins, OUT1/OUT2 → motor, V1 → 5V, V2 → battery, GND → GND.', tip: 'IN1 at IN2 parehong LOW = preno.' }
  ];

  // Sagot (para sa "Ipakita ang sagot" at para sa pagsusuri)
  function solution(lv, lang) {
    const sol = lv.sol || {};
    let code = sol[lang] || lv.code[lang];
    if (!sol[lang]) {
      for (const [a, b] of sol.fix || []) if (code.includes(a)) code = code.split(a).join(b);
      for (const v of sol.fixSeq || []) code = code.replace('____', v);
    }
    const wires = (sol.replaceWires ? lv.pre.filter(w => w.locked) : lv.pre).concat(sol.wires || []).map(w => Object.assign({}, w));
    return { code, wires };
  }
  const api = { LEVELS, CHAPTERS, PARTS_INFO, H, solution };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.Content = api;
})(typeof window !== 'undefined' ? window : globalThis);
