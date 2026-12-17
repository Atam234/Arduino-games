# Arduino Laro-Aral

Isang larong pang-mobile (web app) para matuto ng **Arduino** habang naglalaro — lahat ng paliwanag ay nasa **Tagalog**.

Batay sa *Exploring Arduino* (Jeremy Blum), Kabanata 1–4, na may dagdag na mga aralin, debug practice at Python mode.

## Ano ang laman

- **25 level** sa 5 kabanata: Kilalanin ang Uno → Blink → Breadboard → LED + Resistor → for-loop → PWM fade → Button at debounce → RGB → ADC → Potentiometer at Serial → TMP36 → Photoresistor nightlight → Transistor at DC motor → H-bridge → **Final Boss: Robot na sumusunod sa ilaw**, at ang **Debug Dojo** (hanapin at ayusin ang mali).
- Bawat aralin: **step-by-step na parang tinuturuan ang bata**, isang **halimbawa sa totoong buhay**, at ang **main takeaway**.
- **Circuit bench**: magkabit ng wire sa pamamagitan ng pag-tap sa dalawang dulo. Ang simulator ay gumagamit ng Ohm's Law: makikita mo kung masusunog ang LED (walang resistor), kung baliktad ito, kung may short circuit, o kung "floating" ang input — at ipapaliwanag kung bakit.
- **Code editor**: Arduino C++ (ang ginagamit sa totoong Uno) o **Python mode** (parehong mga function, Python na syntax). May compiler errors na ipinapaliwanag sa Tagalog.
- **Suriin**: awtomatikong tine-test ang circuit at code mo; may hints, quiz, bituin at XP.
- **Mga Parte at Gamit** (encyclopedia + Ohm's Law calculator) at **Sandbox** para sa sarili mong proyekto.

> Paalala: ang totoong Arduino Uno ay pina-program sa C++. Ang Python mode ay pang-praktis ng lohika; ang MicroPython/CircuitPython ay para sa ibang board (hal. ESP32, Raspberry Pi Pico).

## Paano patakbuhin

Walang kailangang i-install. Buksan ang `index.html` gamit ang isang maliit na web server:

```sh
python3 -m http.server 8000
# tapos buksan ang http://localhost:8000
```

Naka-save ang progreso sa browser (localStorage).

## Mga file

| File | Gamit |
|---|---|
| `index.html` | Layout at disenyo |
| `js/lang.js` | Compiler: Arduino C++ / Python → JavaScript, may Tagalog na error messages |
| `js/circuit.js` | Mga parte, drawing, at circuit solver (Ohm's Law, LED, transistor, H-bridge) |
| `js/runtime.js` | Virtual na Arduino: pins, PWM, analogRead, Serial, button bounce, robot |
| `js/content.js` | Lahat ng aralin, gawain, test, hints at quiz |
| `js/app.js` | Ang laro mismo (mga screen, wiring, editor, pagsusuri, XP) |

## PatukaBot 3D (bagong bersyon: motor at chicken feeder)

Nasa `feeder/` ang ikalawang laro: **PatukaBot 3D**. Ang pokus nito ay kung paano paganahin nang tama at ligtas ang **DC motor** para sa isang **automatic na pakainan ng manok**.

- **3D na mesa** (three.js): Arduino, 12V na baterya, fuse, motor na may gearbox, auger, hopper, labangan at mga manok. Ikutin, i-zoom at i-tap ang piyesa para magkabit ng wire (manipis na jumper o makapal na AWG 18).
- **Totoong physics ng kuryente**: MOSFET, transistor, flyback diode, L298N, PWM, init ng piyesa at wire, fuse, brownout at sirang pin. Makikita mo ang resulta gaya sa totoong buhay: umuusok ang wire, pumuputok ang fuse, nagre-reset ang Arduino.
- **12 misyon sa 5 kabanata**: paano umiikot ang motor → bakit hindi puwede sa pin → pagpili ng switch → MOSFET circuit → flyback diode → PWM at soft start → L298N → anti-bara (ACS712) → millis() → RTC at LCD → timbangan at sensor ng laman → **Final: 2 araw sa manukan** (30 manok, bara, bato, paubos na pakain).
- **Debug Dojo** (7 sirang feeder), **Para Hindi Masira** (15 panuntunan), **Garahe** (bawat piyesa: ano, para saan, paano ikabit, presyo) at **Malayang Workshop**.
- **Metro**: multimeter, graph ng kuryente at bilis, oscilloscope (makikita ang PWM at ang spike kapag walang diode), LCD at talaan ng nangyari.
- Code sa **Arduino C++** o **Python mode**, at awtomatikong **Suriin**.

Para i-build at subukan (kailangan ng Node.js 18 o mas bago):

```sh
cd feeder
npm ci
npm run build             # gumagawa ng feeder/app.js
node test/missions.mjs    # sinusubukan ang sagot ng bawat misyon (C++ at Python)
python3 -m http.server 8000   # tapos buksan ang http://localhost:8000
```

## Android APK

Nasa `android/` ang Android app: isang WebView na nagpapakita ng laro mula sa sarili nitong files, kaya gumagana ito kahit walang internet. Naka-save pa rin sa phone ang progreso. Dalawang APK ang nabubuo (dalawang "flavor"), at puwedeng sabay na naka-install ang dalawa:

| APK | Laro |
|---|---|
| `PatukaBot3D.apk` | PatukaBot 3D (motor at chicken feeder) |
| `ArduinoLaroAral.apk` | Arduino Laro-Aral (ang orihinal) |

- **Awtomatiko:** sa bawat push, ang GitHub Actions workflow na `.github/workflows/android-apk.yml` ang nagbu-build ng dalawang APK. I-download ito sa tab na **Actions** → piliin ang pinakabagong "Build Android APK" → **Artifacts** → `PatukaBot3D-apk` o `ArduinoLaroAral-apk`.
- **Sa sariling computer** (kailangan ng Android Studio o Android SDK + JDK 17, at Node.js):
  ```sh
  (cd feeder && npm ci && npm run build)
  mkdir -p android/app/src/laroaral/assets/www android/app/src/patukabot/assets/www
  cp -r index.html manifest.json js android/app/src/laroaral/assets/www/
  cp feeder/index.html feeder/app.js android/app/src/patukabot/assets/www/
  cd android && gradle assembleDebug
  # APK: android/app/build/outputs/apk/patukabot/debug/ at .../laroaral/debug/
  ```

Para i-install sa phone: buksan ang APK file at payagan ang "Install unknown apps" kapag tinanong.
