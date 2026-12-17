/* editor.js — simpleng code editor para sa cellphone: may kulay (syntax), numero ng linya, at marka ng error. */
import { esc } from './ui.js';

const C_KW = new Set('void int long float double boolean bool byte char String unsigned const static if else for while do switch case default break continue return true false word short uint8_t uint16_t uint32_t int16_t int32_t include define'.split(' '));
const PY_KW = new Set('def if elif else while for in return global pass and or not True False None break continue import from'.split(' '));
const API = new Set(('pinMode digitalWrite digitalRead analogRead analogWrite delay delayMicroseconds millis micros map constrain min max abs random pulseIn ' +
  'Serial begin print println setup loop range len int str float round tone noTone pow sqrt Wire RTC_DS3231 DateTime now hour minute second day ' +
  'LiquidCrystal_I2C init backlight setCursor clear HX711 get_units tare set_scale is_ready').split(' '));
const CONSTS = new Set('HIGH LOW INPUT OUTPUT INPUT_PULLUP LED_BUILTIN A0 A1 A2 A3 A4 A5 PI'.split(' '));

export function highlight(code, lang) {
  const re = lang === 'py' ? /(#.*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(_{3,})|\b(\d+(?:\.\d+)?)\b|([A-Za-z_]\w*)/g
    : /(\/\/.*|\/\*[\s\S]*?(?:\*\/|$))|(#include.*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(_{3,})|\b(\d+(?:\.\d+)?)\b|([A-Za-z_]\w*)/g;
  const kw = lang === 'py' ? PY_KW : C_KW; let out = '', last = 0, m;
  const span = (cls, t) => t.split('\n').map(x => (x ? '<span class="' + cls + '">' + esc(x) + '</span>' : '')).join('\n');
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index)); last = m.index + m[0].length;
    if (m[1]) out += span('c', m[1]); else if (m[2]) out += span('s', m[2]); else if (m[3]) out += '<span class="blank">' + m[3] + '</span>';
    else if (m[4]) out += span('n', m[4]); else { const w = m[5]; out += kw.has(w) ? span('k', w) : API.has(w) ? span('f', w) : CONSTS.has(w) ? span('p', w) : esc(w); }
  }
  out += esc(code.slice(last));
  return out.split('\n').map((l, i) => '<span class="lnx" data-n="' + (i + 1) + '">' + l + '</span>').join('\n') + '\n';
}

export function makeEditor(host, value, lang, onChange, { readOnly = false, onFocus = null } = {}) {
  host.innerHTML = '<div class="ed"><div class="in"><div class="gut"></div><div class="area"><pre aria-hidden="true"></pre>' +
    '<textarea aria-label="Code editor" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"' + (readOnly ? ' readonly' : '') + '></textarea></div></div></div>';
  const ta = host.querySelector('textarea'), pre = host.querySelector('pre'), gut = host.querySelector('.gut');
  let L = lang, errs = [], cur = 0;
  const paint = () => {
    pre.innerHTML = highlight(ta.value, L);
    const n = ta.value.split('\n').length; gut.innerHTML = Array.from({ length: n }, (_, i) => '<div>' + (i + 1) + '</div>').join('');
    errs.forEach(e => { const el = pre.querySelector('[data-n="' + e + '"]'); if (el) el.classList.add('err'); });
  };
  ta.value = value; paint();
  ta.addEventListener('input', () => { errs = []; paint(); onChange(ta.value); });
  if (onFocus) { ta.addEventListener('focus', () => onFocus(true)); ta.addEventListener('blur', () => onFocus(false)); }
  ta.addEventListener('keydown', e => {
    if (readOnly) return;
    if (e.key === 'Tab') { e.preventDefault(); ins(L === 'py' ? '    ' : '  '); }
    else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      const before = ta.value.slice(0, ta.selectionStart), line = before.slice(before.lastIndexOf('\n') + 1);
      let ind = line.match(/^\s*/)[0]; if (/[{:]\s*$/.test(line)) ind += L === 'py' ? '    ' : '  ';
      e.preventDefault(); ins('\n' + ind);
    }
  });
  function ins(t) {
    if (readOnly) return;
    ta.focus(); let ok = false;
    try { ok = document.execCommand('insertText', false, t); } catch (e) { ok = false; }
    if (!ok) { ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
  }
  return {
    get: () => ta.value,
    set(v) { ta.value = v; errs = []; paint(); onChange(v); },
    setLang(l) { L = l; paint(); },
    ins,
    // piliin ang unang ____ (blangko) para madaling punan
    nextBlank() { const i = ta.value.indexOf('____', ta.selectionEnd); const k = i >= 0 ? i : ta.value.indexOf('____'); if (k < 0) return false; ta.focus(); ta.setSelectionRange(k, k + ta.value.slice(k).match(/^_+/)[0].length); return true; },
    markErr(lines) { errs = lines.filter(Boolean); paint(); const first = pre.querySelector('.lnx.err'); if (first) first.scrollIntoView({ block: 'nearest' }); },
    markCur(n) { if (n === cur) return; const o = pre.querySelector('.lnx.cur'); if (o) o.classList.remove('cur'); cur = n; if (n) { const el = pre.querySelector('[data-n="' + n + '"]'); if (el) el.classList.add('cur'); } },
    el: ta,
  };
}
