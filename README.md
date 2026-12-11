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

## Android APK

Nasa `android/` ang Android app: isang WebView na nagpapakita ng laro mula sa sarili nitong files, kaya gumagana ito kahit walang internet. Naka-save pa rin sa phone ang progreso.

- **Awtomatiko:** sa bawat push, ang GitHub Actions workflow na `.github/workflows/android-apk.yml` ang nagbu-build ng APK. I-download ito sa tab na **Actions** → piliin ang pinakabagong "Build Android APK" → **Artifacts** → `ArduinoLaroAral-apk` (zip na may `ArduinoLaroAral.apk`).
- **Sa sariling computer** (kailangan ng Android Studio o Android SDK + JDK 17):
  ```sh
  mkdir -p android/app/src/main/assets/www
  cp -r index.html manifest.json js android/app/src/main/assets/www/
  cd android && gradle assembleDebug
  # APK: android/app/build/outputs/apk/debug/app-debug.apk
  ```

Para i-install sa phone: buksan ang APK file at payagan ang "Install unknown apps" kapag tinanong.
