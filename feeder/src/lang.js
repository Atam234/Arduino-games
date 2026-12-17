/* lang.js — Ginagawang JavaScript ang Arduino C++ at Python code (subset),
   at nagbibigay ng error messages sa Tagalog na parang tunay na compiler.
   (Bersyon ng PatukaBot: may suporta sa mga library — Wire, RTClib, LiquidCrystal_I2C, HX711 — at pulseIn.) */

  const API_FUNCS = ['pinMode','digitalWrite','digitalRead','analogRead','analogWrite','delay','delayMicroseconds',
    'millis','micros','map','constrain','min','max','abs','pow','sqrt','sq','sin','cos','tan','random','randomSeed',
    'round','floor','ceil','tone','noTone','F','bitRead','bitWrite','isnan','pulseIn'];
  const API_CONSTS = ['HIGH','LOW','INPUT','OUTPUT','INPUT_PULLUP','LED_BUILTIN','A0','A1','A2','A3','A4','A5','PI',
    'DEC','HEX','BIN','Serial','true','false','NULL','Wire','__DATE__','__TIME__'];
  /* Mga library na "naka-install" sa simulator */
  const LIBS = {
    RTC_DS3231: { inc: 'RTClib.h', methods: ['begin', 'now', 'adjust', 'lostPower', 'getTemperature'] },
    DateTime: { inc: 'RTClib.h', methods: ['hour', 'minute', 'second', 'day', 'month', 'year', 'dayOfTheWeek', 'unixtime'] },
    LiquidCrystal_I2C: { inc: 'LiquidCrystal_I2C.h', methods: ['init', 'begin', 'backlight', 'noBacklight', 'clear', 'setCursor', 'print', 'home', 'display', 'noDisplay'] },
    HX711: { inc: 'HX711.h', methods: ['begin', 'set_scale', 'tare', 'get_units', 'read', 'read_average', 'get_value', 'is_ready', 'power_down', 'power_up', 'set_offset'], slow: true },
  };
  const WIRE_METHODS = ['begin', 'beginTransmission', 'endTransmission', 'write', 'requestFrom', 'read', 'available', 'setClock'];
  const KNOWN_INC = ['Arduino.h', 'Wire.h', 'RTClib.h', 'LiquidCrystal_I2C.h', 'HX711.h', 'SPI.h'];
  const C_TYPES = ['unsigned long','unsigned int','unsigned char','long long','int','long','float','double','boolean',
    'bool','byte','char','String','short','word','uint8_t','uint16_t','int16_t','uint32_t','int32_t','size_t'];
  const C_INT_TYPES = new Set(['unsigned long','unsigned int','unsigned char','long long','int','long','byte','short',
    'word','uint8_t','uint16_t','int16_t','uint32_t','int32_t','size_t']);
  // Lapad ng integer sa Arduino Uno (AVR): 16-bit ang int!
  const WIDTH = { 'int': 'i16', 'short': 'i16', 'int16_t': 'i16', 'unsigned int': 'u16', 'word': 'u16', 'uint16_t': 'u16', 'size_t': 'u16',
    'byte': 'u8', 'unsigned char': 'u8', 'uint8_t': 'u8', 'long': 'i32', 'int32_t': 'i32', 'unsigned long': 'u32', 'uint32_t': 'u32', 'long long': 'int' };
  const WRANK = { u8: 1, i16: 2, u16: 3, i32: 4, u32: 5, int: 6 };
  const C_KEYWORDS = ['if','else','for','while','do','switch','case','default','break','continue','return','const',
    'void','static','volatile','unsigned','sizeof','new','delete','struct','true','false'];
  const PY_BUILTINS = ['print','range','len','int','float','str','abs','min','max','round','True','False','None',
    'and','or','not','in','is','pass','global','def','return','if','elif','else','while','for','break','continue',
    'import','from','bool'];
  const SERIAL_METHODS = ['begin','print','println','available','read','write','end','flush'];

  /* ---------- helpers ---------- */
  function lev(a, b) {
    a = a.toLowerCase(); b = b.toLowerCase();
    const m = a.length, n = b.length; if (Math.abs(m - n) > 3) return 9;
    const d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function suggest(name, pool) {
    let best = null, bd = 3;
    for (const p of pool) {
      if (p === name) continue;
      if (p.toLowerCase() === name.toLowerCase()) return p;
      const d = lev(name, p);
      if (d < bd && d <= Math.max(1, Math.floor(p.length / 4))) { bd = d; best = p; }
    }
    return best;
  }
  function lineOf(src, idx) { let n = 1; for (let i = 0; i < idx; i++) if (src.charCodeAt(i) === 10) n++; return n; }

  // Tinatanggal ang comments pero pinapanatili ang bilang ng linya. Ang strings ay pinapalitan ng placeholder.
  function maskC(src) {
    let out = '', strs = [], i = 0;
    while (i < src.length) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && d === '*') {
        i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') out += '\n'; i++; }
        i += 2; continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1, s = c;
        while (j < src.length && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') { s += src[j]; j++; } s += src[j]; j++; }
        if (src[j] !== c) return { err: { line: lineOf(src, i), msg: 'missing terminating ' + c + ' character',
          tl: 'May string (text) na hindi naisara. Siguraduhing may pansara na ' + c + ' sa dulo.' } };
        s += c; strs.push(s); out += '__S' + (strs.length - 1) + '__'; i = j + 1; continue;
      }
      out += c; i++;
    }
    return { code: out, strs };
  }
  function unmask(code, strs) { return code.replace(/__S(\d+)__/g, (_, n) => strs[+n]); }

  function matchParen(s, open) { // index ng katapat na pansara
    const o = s[open], cl = o === '(' ? ')' : o === '{' ? '}' : ']'; let d = 0;
    for (let i = open; i < s.length; i++) { if (s[i] === o) d++; else if (s[i] === cl) { d--; if (!d) return i; } }
    return -1;
  }
  function splitTop(s, ch) { // hatiin sa ch na nasa depth 0
    const parts = []; let d = 0, last = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--;
      else if (c === ch && d === 0) { parts.push(s.slice(last, i)); last = i + 1; }
    }
    parts.push(s.slice(last)); return parts;
  }

  /* ---------- Arduino C++ ---------- */
  function lintC(masked) {
    const errs = [], warns = [];
    const lines = masked.split('\n');
    // 1. Patlang na ____
    lines.forEach((l, i) => { if (/_{3,}/.test(l)) errs.push({ line: i + 1, msg: "'____' was not declared in this scope",
      tl: 'May patlang (____) pa dito. Palitan mo ito ng tamang sagot bago i-upload.' }); });
    if (errs.length) return { errs, warns };
    // 2. Balanseng brackets
    const stack = [];
    for (let i = 0; i < masked.length; i++) {
      const c = masked[i];
      if ('({['.includes(c)) stack.push({ c, i });
      else if (')}]'.includes(c)) {
        const want = { ')': '(', '}': '{', ']': '[' }[c]; const top = stack.pop();
        if (!top || top.c !== want) {
          errs.push({ line: lineOf(masked, i), msg: "expected declaration before '" + c + "' token",
            tl: "Sobra o mali ang pansarang '" + c + "'. Bilangin ang mga bukas at sarang bracket: bawat '" + want + "' ay dapat may katapat na '" + c + "'." });
          return { errs, warns };
        }
      }
    }
    if (stack.length) {
      const t = stack[stack.length - 1]; const cl = { '(': ')', '{': '}', '[': ']' }[t.c];
      errs.push({ line: lineOf(masked, t.i), msg: "expected '" + cl + "' at end of input",
        tl: "Nakalimutan mong isara ang '" + t.c + "' dito. Magdagdag ng '" + cl + "' sa tamang lugar." });
      return { errs, warns };
    }
    // 3. Kulang na semicolon
    const sig = lines.map(l => l.trim());
    const nextSig = i => { for (let j = i + 1; j < sig.length; j++) if (sig[j]) return sig[j]; return ''; };
    let depth = 0;
    for (let i = 0; i < lines.length; i++) {
      const t = sig[i];
      for (const c of lines[i]) { if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; }
      if (!t || depth > 0) continue;
      if (t.startsWith('#')) continue;
      if (/[;{},:(\[\\]$/.test(t)) continue;
      if (/(&&|\|\||[+\-*\/%=<>!?&|^])$/.test(t)) continue;
      if (/^(if|else|for|while|switch|do)\b/.test(t) || /^}\s*else\b/.test(t)) continue;
      const nx = nextSig(i);
      if (/^[{)\].?:]/.test(nx) || /^(&&|\|\||[+\-*\/%<>=!&|^])/.test(nx)) continue;
      if (/\)$/.test(t) && /^[\w\s]+\(/.test(t) && nx.startsWith('{')) continue; // function header
      errs.push({ line: i + 1, msg: "expected ';' before '" + (nx.split(/\s/)[0] || 'end') + "'",
        tl: 'Kulang ng semicolon ( ; ) sa dulo ng linyang ito. Sa C++, bawat utos ay tinatapos sa ; — parang tuldok sa dulo ng pangungusap.' });
      if (errs.length >= 3) break;
    }
    // 4. if (...); at if (x = y)
    const reIf = /\b(if|while)\s*\(/g; let m;
    while ((m = reIf.exec(masked))) {
      const open = masked.indexOf('(', m.index), close = matchParen(masked, open);
      if (close < 0) continue;
      const cond = masked.slice(open + 1, close);
      if (/(^|[^=!<>])=($|[^=])/.test(cond)) warns.push({ line: lineOf(masked, m.index), msg: 'suggest parentheses around assignment used as truth value',
        tl: 'Babala: Gumamit ka ng isang = (pag-assign/paglagay) sa loob ng ' + m[1] + '. Para mag-kumpara, gamitin ang == (dalawang equal sign).' });
      if (m[1] === 'if' && /^\s*;/.test(masked.slice(close + 1))) warns.push({ line: lineOf(masked, close), msg: 'suggest braces around empty body in an \'if\' statement',
        tl: 'Babala: May ; agad pagkatapos ng if (...). Ibig sabihin, WALANG gagawin ang if — tanggalin ang ; na iyan.' });
    }
    return { errs, warns };
  }

  function transpileC(src) {
    const mk = maskC(src);
    if (mk.err) return { errors: [mk.err], warnings: [] };
    let code = mk.code;
    const lint = lintC(code);
    if (lint.errs.length) return { errors: lint.errs, warnings: lint.warns };
    const declared = new Set(), intVars = new Map(), fnNames = new Set(), libObjs = {};
    const addInt = (nm, type) => { const w = WIDTH[type] || 'int', o = intVars.get(nm); if (!o || WRANK[w] > WRANK[o]) intVars.set(nm, w); };
    const wfn = type => '__' + (WIDTH[type] || 'int') + '(';
    // #include
    const includes = new Set(), incErr = [];
    code = code.replace(/^[ \t]*#[ \t]*include[ \t]*(?:<([^>\n]+)>|__S(\d+)__)?.*$/gm, (all, a, sIdx, off) => {
      let f = a !== undefined ? a.trim() : sIdx !== undefined ? mk.strs[+sIdx].slice(1, -1).trim() : '';
      if (!f) { incErr.push({ line: lineOf(code, off), msg: '#include expects "FILENAME" or <FILENAME>', tl: 'Ang tamang anyo:  #include <Wire.h>' }); return ''; }
      if (!KNOWN_INC.includes(f)) {
        const s = suggest(f, KNOWN_INC);
        incErr.push({ line: lineOf(code, off), msg: 'fatal error: ' + f + ': No such file or directory', tl: 'Walang library na "' + f + '" sa simulator.' + (s ? ' Baka "' + s + '" ang ibig mong sabihin?' : ' Ang mga puwede: ' + KNOWN_INC.slice(1).join(', ')) });
      }
      includes.add(f); return '';
    });
    if (incErr.length) return { errors: incErr, warnings: lint.warns };
    // mga object ng library:  RTC_DS3231 rtc;  LiquidCrystal_I2C lcd(0x27, 16, 2);  DateTime now = rtc.now();
    for (const cls in LIBS) {
      const used = new RegExp('\\b' + cls + '\\b').exec(code);
      if (used && !includes.has(LIBS[cls].inc)) return { errors: [{ line: lineOf(code, used.index), msg: "'" + cls + "' does not name a type",
        tl: "Hindi kilala ang '" + cls + "' dahil kulang ang library. Idagdag sa pinakaitaas:  #include <" + LIBS[cls].inc + ">" }], warnings: lint.warns };
    }
    if (/\bWire\s*\./.test(code) && !includes.has('Wire.h')) { const u = /\bWire\s*\./.exec(code); return { errors: [{ line: lineOf(code, u.index), msg: "'Wire' was not declared in this scope", tl: 'Kulang ang  #include <Wire.h>  sa itaas (ito ang library ng I2C).' }], warnings: lint.warns }; }
    code = code.replace(/\b(RTC_DS3231|LiquidCrystal_I2C|HX711|DateTime)[ \t]+([A-Za-z_]\w*)[ \t]*(?:\(([^;]*)\))?[ \t]*(?:=[ \t]*([^;]+))?;/g, (all, cls, name, args, init) => {
      declared.add(name); libObjs[name] = cls;
      if (init !== undefined) return 'let ' + name + ' = ' + init.trim() + ';';
      return 'let ' + name + ' = ' + cls + '(' + (args !== undefined ? args : (cls === 'DateTime' ? '2000, 1, 1, 0, 0, 0' : '')) + ');';
    });
    // preprocessor
    code = code.replace(/^[ \t]*#[ \t]*define[ \t]+([A-Za-z_]\w*)[ \t]+(.+)$/gm, (_, n, v) => { declared.add(n); return 'const ' + n + ' = ' + v.trim() + ';'; });
    code = code.replace(/^[ \t]*#.*$/gm, '');
    const typeAlt = C_TYPES.map(t => t.replace(' ', '\\s+')).join('|');
    // function definitions
    const reFn = new RegExp('\\b(?:static\\s+|inline\\s+)*(void|' + typeAlt + ')\\s+([A-Za-z_]\\w*)\\s*\\(([^()]*)\\)(\\s*)(\\{|;)', 'g');
    code = code.replace(reFn, (all, type, name, params, ws, end) => {
      if (['if', 'while', 'for', 'switch', 'return'].includes(name)) return all;
      if (end === ';') return ''; // prototype
      fnNames.add(name); declared.add(name);
      const ps = params.trim() === 'void' ? '' : splitTop(params, ',').map(p => {
        const nm = (p.trim().match(/([A-Za-z_]\w*)\s*(\[\s*\])?\s*(=.*)?$/) || [])[1] || '';
        if (nm) declared.add(nm);
        if (nm && new RegExp('^(' + typeAlt + ')\\b').test(p.trim()) && C_INT_TYPES.has(p.trim().split(/\s+(?=[A-Za-z_]\w*\s*$)/)[0].replace(/\s+/g, ' '))) addInt(nm, p.trim().split(/\s+(?=[A-Za-z_]\w*\s*$)/)[0].replace(/\s+/g, ' '));
        return nm;
      }).filter(Boolean).join(', ');
      return 'async function ' + name + '(' + ps + ')' + ws + end;
    });
    // casts
    const intCast = '(?:unsigned\\s+long|unsigned\\s+int|long|int|byte|short|word|uint8_t)';
    code = code.replace(new RegExp('\\(\\s*' + intCast + '\\s*\\)\\s*\\(', 'g'), '__int(');
    code = code.replace(new RegExp('\\(\\s*' + intCast + '\\s*\\)\\s*([A-Za-z_]\\w*(?:\\([^()]*\\))?|\\d+(?:\\.\\d+)?)', 'g'), '__int($1)');
    code = code.replace(/\(\s*(?:float|double)\s*\)\s*/g, '');
    // declarations
    const reDecl = new RegExp('\\b((?:const\\s+|static\\s+|volatile\\s+)*)(' + typeAlt + ')\\s+(?=[A-Za-z_])', 'g');
    let out = '', last = 0, m, depth = 0, scanned = 0; const hoisted = [];
    while ((m = reDecl.exec(code))) {
      if (m.index < last) continue;
      for (; scanned < m.index; scanned++) { const ch = code[scanned]; if (ch === '{') depth++; else if (ch === '}') depth--; }
      const isConst = /const/.test(m[1]); const type = m[2].replace(/\s+/g, ' ');
      const isStatic = /static/.test(m[1]) && depth > 0;
      const start = m.index + m[0].length;
      let d = 0, end = start;
      for (; end < code.length; end++) {
        const c = code[end];
        if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (d === 0) break; d--; }
        else if (c === ';' && d === 0) break;
      }
      const body = code.slice(start, end);
      const decls = splitTop(body, ',').map(dc => {
        const mm = dc.match(/^(\s*)([A-Za-z_]\w*)\s*((?:\[[^\]]*\])*)\s*(?:=([\s\S]*))?$/);
        if (!mm) return dc;
        const [, sp, name, arr, init] = mm; declared.add(name);
        if (arr) {
          if (init !== undefined) {
            const t = init.trim(); return sp + name + ' = ' + (t.startsWith('{') ? '[' + t.slice(1, -1) + ']' : t);
          }
          const size = (arr.match(/\[([^\]]*)\]/) || [])[1] || '0';
          return sp + name + ' = new Array(' + size + ').fill(0)';
        }
        if (C_INT_TYPES.has(type)) addInt(name, type);
        if (init === undefined) return sp + name + (type === 'String' ? ' = ""' : ' = 0');
        return sp + name + ' = ' + (C_INT_TYPES.has(type) && !isConst ? wfn(type) + init.trim() + ')' : init.trim());
      });
      if (isStatic) { hoisted.push('let ' + decls.join(',') + ';'); out += code.slice(last, m.index) + ';'; last = end + 1; reDecl.lastIndex = end + 1; scanned = end + 1; continue; }
      out += code.slice(last, m.index) + (isConst ? 'const ' : 'let ') + decls.join(',');
      last = end; reDecl.lastIndex = end;
    }
    code = out + code.slice(last);
    if (hoisted.length) code = hoisted.join(' ') + ' ' + code;
    // int assignment truncation
    if (intVars.size) {
      const names = [...intVars.keys()].join('|');
      const reAs = new RegExp('(^|[;{}]|\\belse\\b|\\)\\s)(\\s*)(' + names + ')\\s*([+\\-*/%]?)=(?!=)([^;]*);', 'gm');
      code = code.replace(reAs, (all, pre, sp, name, op, rhs) => {
        let bal = 0; for (const c of rhs) { if (c === '(') bal++; else if (c === ')') { bal--; if (bal < 0) return all; } else if (c === '{') return all; }
        if (bal !== 0) return all;
        return pre + sp + name + ' = __' + intVars.get(name) + '(' + (op ? name + ' ' + op + ' (' + rhs.trim() + ')' : rhs.trim()) + ');';
      });
    }
    return finishJS(code, mk.strs, declared, fnNames, lint.warns, 'c', libObjs);
  }

  /* ---------- Python ---------- */
  function transpilePy(src) {
    const rawLines = src.replace(/\t/g, '    ').split('\n');
    const strs = [];
    const errors = [], warnings = [];
    const E = (line, msg, tl) => { errors.push({ line, msg, tl }); };
    // mask strings & comments per line
    const lines = rawLines.map((l, idx) => {
      let o = '', i = 0;
      while (i < l.length) {
        const c = l[i];
        if (c === '#') break;
        if (c === '"' || c === "'") {
          let j = i + 1, s = c; while (j < l.length && l[j] !== c) { if (l[j] === '\\') { s += l[j]; j++; } s += l[j]; j++; }
          if (j >= l.length) { E(idx + 1, 'SyntaxError: EOL while scanning string literal', 'May string na hindi naisara. Lagyan ng pansarang ' + c + '.'); return ''; }
          strs.push(s + c); o += '__S' + (strs.length - 1) + '__'; i = j + 1; continue;
        }
        o += c; i++;
      }
      return o.replace(/\s+$/, '');
    });
    if (errors.length) return { errors, warnings };
    // logical lines (pinagdudugtong kapag bukas pa ang bracket)
    const logical = []; let buf = null, depth = 0;
    lines.forEach((l, i) => {
      if (buf) { buf.text += ' ' + l.trim(); }
      else if (l.trim()) { buf = { n: i + 1, indent: l.match(/^ */)[0].length, text: l.trim() }; }
      else return;
      for (const c of l) { if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--; }
      if (depth <= 0) { depth = 0; logical.push(buf); buf = null; }
    });
    if (buf) { E(buf.n, "SyntaxError: '(' was never closed", 'May bracket na hindi naisara. Siguraduhing ang bawat ( ay may katapat na ).'); return { errors, warnings }; }
    // lint
    for (const L of logical) {
      const t = L.text;
      if (/_{3,}/.test(t)) E(L.n, "NameError: name '____' is not defined", 'May patlang (____) pa dito. Palitan mo ito ng tamang sagot.');
      else if (/^(if|elif|while|for|def)\b/.test(t) && !t.endsWith(':')) E(L.n, 'SyntaxError: expected \':\'', 'Kulang ng colon ( : ) sa dulo. Sa Python, ang if/elif/else/while/for/def ay laging nagtatapos sa : at ang laman nito ay naka-indent.');
      else if (/^else\b/.test(t) && !/^else\s*:$/.test(t)) {
        if (/^else\s+if\b/.test(t)) E(L.n, 'SyntaxError: invalid syntax', "Sa Python, 'elif' ang gamit, hindi 'else if'.");
        else E(L.n, "SyntaxError: expected ':'", 'Ang else ay dapat isulat na  else:');
      }
      else if (/[{}]/.test(t.replace(/__S\d+__/g, '')) && !/=\s*\{/.test(t)) E(L.n, 'SyntaxError: invalid syntax', 'Walang { } sa Python! Ang indentation (mga space sa unahan) ang nagsasabi kung saan ang loob ng block.');
      else if (/(&&|\|\|)/.test(t)) E(L.n, 'SyntaxError: invalid syntax', "Sa Python, 'and' at 'or' ang ginagamit, hindi && at ||.");
      else if (/(^|[^=!<>])!(?!=)/.test(t)) E(L.n, 'SyntaxError: invalid syntax', "Sa Python, 'not' ang ginagamit, hindi ! . Halimbawa: ledOn = not ledOn");
      else if (/;\s*$/.test(t)) warnings.push({ line: L.n, msg: 'note: unnecessary semicolon', tl: 'Hindi kailangan ang ; sa Python (pero hindi rin ito mali).' });
      else if (/^(if|elif|while)\b/.test(t)) {
        const cond = t.replace(/^(if|elif|while)\s*/, '').replace(/:$/, '');
        if (/(^|[^=!<>])=($|[^=])/.test(cond)) E(L.n, 'SyntaxError: invalid syntax. Maybe you meant \'==\'', 'Sa pagkumpara, gamitin ang == (dalawang equal sign). Ang isang = ay para sa paglalagay ng value.');
      }
      if (/\b(true|false)\b/.test(t)) E(L.n, "NameError: name '" + t.match(/\b(true|false)\b/)[1] + "' is not defined", 'Sa Python, malaking titik ang simula: True at False.');
      if (errors.length >= 3) break;
    }
    if (errors.length) return { errors, warnings };
    // function ranges, globals, locals
    const funcs = []; const moduleNames = new Set(); const declared = new Set(); const fnNames = new Set();
    for (let k = 0; k < logical.length; k++) {
      const L = logical[k]; const md = L.text.match(/^def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*:$/);
      if (md) {
        const f = { name: md[1], params: md[2].split(',').map(s => s.split('=')[0].trim()).filter(Boolean), start: k, end: k, globals: new Set(), assigned: [], indent: L.indent };
        for (let j = k + 1; j < logical.length && logical[j].indent > L.indent; j++) f.end = j;
        funcs.push(f); fnNames.add(f.name); declared.add(f.name); f.params.forEach(p => declared.add(p));
      } else if (/^def\b/.test(L.text)) { E(L.n, 'SyntaxError: invalid syntax', 'Ang tamang anyo:  def pangalan():'); return { errors, warnings }; }
    }
    const fnAt = k => funcs.find(f => k > f.start && k <= f.end);
    const assignRe = /^([A-Za-z_]\w*)\s*([+\-*/%]|\/\/)?=(?!=)/;
    logical.forEach((L, k) => {
      const f = fnAt(k); let nm = null, aug = false;
      const g = L.text.match(/^global\s+(.+)$/);
      if (g && f) { g[1].split(',').forEach(s => f.globals.add(s.trim())); return; }
      const a = L.text.match(assignRe); if (a) { nm = a[1]; aug = !!a[2]; }
      const fr = L.text.match(/^for\s+([A-Za-z_]\w*)\s+in\b/); if (fr) nm = fr[1];
      if (/^[A-Za-z_]\w*\s*,\s*[A-Za-z_]\w*\s*=/.test(L.text)) E(L.n, 'Hindi suportado', 'Sa simulator na ito, isa-isang variable lang bawat linya ng assignment. Halimbawa:  a = 1  tapos  b = 2');
      if (!nm) return;
      declared.add(nm);
      if (f) f.assigned.push({ nm, k, aug, text: L.text }); else moduleNames.add(nm);
    });
    // mga object ng library (Python):  rtc = RTC_DS3231()  /  now = rtc.now()
    const libObjs = {};
    for (const L of logical) {
      const a = L.text.match(/^([A-Za-z_]\w*)\s*=\s*(RTC_DS3231|LiquidCrystal_I2C|HX711|DateTime)\s*\(/);
      if (a) { libObjs[a[1]] = a[2]; continue; }
      const b = L.text.match(/^([A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*)\.now\s*\(/);
      if (b && libObjs[b[2]] === 'RTC_DS3231') libObjs[b[1]] = 'DateTime';
    }
    // UnboundLocalError check
    for (const f of funcs) {
      const locals = new Set(f.assigned.map(a => a.nm).filter(n => !f.globals.has(n) && !f.params.includes(n)));
      f.locals = locals;
      for (const nm of locals) {
        if (!moduleNames.has(nm)) continue;
        const first = f.assigned.find(a => a.nm === nm);
        const re = new RegExp('\\b' + nm + '\\b');
        let usedBefore = first.aug || re.test(first.text.replace(assignRe, ''));
        for (let j = f.start + 1; j < first.k && !usedBefore; j++) if (re.test(logical[j].text)) usedBefore = true;
        if (usedBefore) E(logical[first.k].n, "UnboundLocalError: local variable '" + nm + "' referenced before assignment",
          "Binabago mo ang global variable na '" + nm + "' sa loob ng def " + f.name + "(). Sa Python, kailangan mong isulat ang  global " + nm + "  sa unang linya ng function.");
      }
    }
    if (errors.length) return { errors, warnings };
    // indentation + conversion
    const out = rawLines.map(() => '');
    const stack = [0]; let prevHeader = null;
    const conv = s => s.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null')
      .replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\b\s*/g, '!').replace(/(?<!\.)\bprint\s*\(/g, '__print(')
      .replace(/(\w+\s*\([^()]*\)|\w+(?:\[[^\]]*\])?|\([^()]*\))\s*\/\/\s*(\w+\s*\([^()]*\)|\w+|\([^()]*\))/g, 'Math.floor($1 / $2)');
    for (let k = 0; k < logical.length; k++) {
      const L = logical[k]; let t = L.text; let pre = '';
      if (prevHeader && L.indent <= prevHeader.indent) { E(L.n, 'IndentationError: expected an indented block', 'Pagkatapos ng linyang may : , ang susunod na linya ay dapat naka-indent (may 4 na space sa unahan).'); break; }
      if (L.indent > stack[stack.length - 1]) {
        if (!prevHeader) { E(L.n, 'IndentationError: unexpected indent', 'Sobra ang space sa unahan ng linyang ito. Ihanay ito sa ibang linya ng parehong block.'); break; }
        stack.push(L.indent);
      } else {
        while (L.indent < stack[stack.length - 1]) { stack.pop(); pre += '} '; }
        if (L.indent !== stack[stack.length - 1]) { E(L.n, 'IndentationError: unindent does not match any outer indentation level', 'Hindi tugma ang dami ng space sa unahan. Gumamit ng parehong 4 na space para sa parehong block.'); break; }
      }
      prevHeader = t.endsWith(':') ? L : null;
      const f = funcs.find(f => f.start === k);
      let js;
      const LN = '__L(' + L.n + '); ';
      if (f) js = 'async function ' + f.name + '(' + f.params.join(', ') + ') { ' + (f.locals.size ? 'let ' + [...f.locals].join(', ') + ';' : '');
      else if (/^if\b/.test(t)) js = LN + 'if (' + conv(t.slice(2, -1)) + ') {';
      else if (/^elif\b/.test(t)) js = 'else if (' + conv(t.slice(4, -1)) + ') {';
      else if (/^else\s*:$/.test(t)) js = 'else {';
      else if (/^while\b/.test(t)) js = LN + 'while (await __g() && (' + conv(t.slice(5, -1)) + ')) {';
      else if (/^for\b/.test(t)) {
        const mf = t.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/);
        if (!mf) { E(L.n, 'SyntaxError: invalid syntax', 'Ang tamang anyo:  for i in range(10):'); break; }
        const v = mf[1], it = mf[2].trim(); const r = it.match(/^range\s*\((.*)\)$/);
        if (r) {
          const a = splitTop(r[1], ',').map(s => conv(s.trim()));
          const [from, to, step] = a.length === 1 ? ['0', a[0], '1'] : a.length === 2 ? [a[0], a[1], '1'] : a;
          const cmp = /^-/.test(step) ? v + ' > (' + to + ')' : /^[\d.]+$/.test(step) ? v + ' < (' + to + ')' : '((' + step + ') > 0 ? ' + v + ' < (' + to + ') : ' + v + ' > (' + to + '))';
          js = LN + 'for (' + v + ' = ' + from + '; await __g() && ' + cmp + '; ' + v + ' += (' + step + ')) {';
        } else js = LN + 'for (' + v + ' of (' + conv(it) + ')) {';
      }
      else if (/^global\b/.test(t) || /^(import|from)\b/.test(t)) js = ';';
      else if (t === 'pass') js = ';';
      else js = LN + conv(t) + ';';
      out[L.n - 1] = pre + js;
    }
    if (errors.length) return { errors, warnings };
    if (logical.length) out[out.length - 1] += ' }'.repeat(stack.length - 1);
    if (moduleNames.size) out[0] = 'var ' + [...moduleNames].join(', ') + '; ' + out[0];
    return finishJS(out.join('\n'), strs, declared, fnNames, warnings, 'py', libObjs);
  }

  /* ---------- common tail ---------- */
  function finishJS(code, strs, declared, fnNames, warnings, lang, libObjs = {}) {
    const errors = [];
    const hasFn = n => fnNames.has(n);
    if (!hasFn('setup')) errors.push({ line: 1, msg: lang === 'c' ? "undefined reference to `setup'" : "NameError: name 'setup' is not defined",
      tl: lang === 'c' ? 'Walang  void setup() { }. Kailangan ito ng bawat Arduino sketch — dito inilalagay ang mga utos na tatakbo nang isang beses.' : 'Walang  def setup():  — kailangan ito, dito ang mga utos na tatakbo nang isang beses.' });
    if (!hasFn('loop')) errors.push({ line: 1, msg: lang === 'c' ? "undefined reference to `loop'" : "NameError: name 'loop' is not defined",
      tl: lang === 'c' ? 'Walang  void loop() { }. Kailangan ito — dito ang mga utos na paulit-ulit na tatakbo.' : 'Walang  def loop():  — kailangan ito, dito ang mga utos na paulit-ulit.' });
    // undeclared identifiers
    const known = new Set([...API_FUNCS, ...API_CONSTS, ...declared, ...fnNames, ...Object.keys(LIBS), ...(lang === 'c' ? C_KEYWORDS : PY_BUILTINS),
      'let', 'const', 'async', 'function', 'await', 'new', 'Array', 'fill', 'Math', 'floor', 'of', 'var', 'null', 'true', 'false',
      '__int', '__i16', '__u16', '__u8', '__i32', '__u32', '__g', '__L', '__print', 'String', 'int', 'float', 'long', 'byte', 'length', 'push', 'else', 'if', 'for', 'while', 'return']);
    const pool = [...API_FUNCS, ...API_CONSTS, ...declared, ...fnNames];
    const clean = code.replace(/__S\d+__/g, '""');
    const re = /(\.\s*)?\b([A-Za-z_]\w*)\b/g; let m; const seen = new Set();
    while ((m = re.exec(clean))) {
      const name = m[2];
      if (m[1]) { // method / property
        const before = clean.slice(0, m.index).match(/(\w+)\s*$/);
        const lo = before && libObjs[before[1]];
        if (lo && !LIBS[lo].methods.includes(name) && !/^\s*\(/.test(clean.slice(m.index + m[0].length)) === false) {
          const s = suggest(name, LIBS[lo].methods);
          errors.push({ line: lineOf(clean, m.index), msg: "'class " + lo + "' has no member named '" + name + "'",
            tl: "Walang  " + before[1] + "." + name + "()  sa library na " + lo + "." + (s ? " Baka  " + before[1] + "." + s + "()  ang ibig mong sabihin?" : ' Ang mga puwede: ' + LIBS[lo].methods.join(', ')) });
          continue;
        }
        if (before && before[1] === 'Wire' && !WIRE_METHODS.includes(name)) {
          const s = suggest(name, WIRE_METHODS);
          errors.push({ line: lineOf(clean, m.index), msg: "'class TwoWire' has no member named '" + name + "'", tl: "Walang  Wire." + name + "." + (s ? " Baka  Wire." + s + "  ang ibig mong sabihin?" : '') });
          continue;
        }
        if (before && before[1] === 'Serial' && !SERIAL_METHODS.includes(name)) {
          const s = suggest(name, SERIAL_METHODS);
          errors.push({ line: lineOf(clean, m.index), msg: "'class HardwareSerial' has no member named '" + name + "'",
            tl: "Walang  Serial." + name + "  sa Arduino." + (s ? " Baka  Serial." + s + "  ang ibig mong sabihin?" : '') });
        }
        continue;
      }
      if (/^\d/.test(name) || known.has(name) || seen.has(name) || /^__/.test(name)) continue;
      seen.add(name);
      const s = suggest(name, pool);
      const caseOnly = s && s.toLowerCase() === name.toLowerCase();
      errors.push({ line: lineOf(clean, m.index),
        msg: lang === 'c' ? "'" + name + "' was not declared in this scope" : "NameError: name '" + name + "' is not defined",
        tl: caseOnly ? "Mali ang malaki/maliit na titik! '" + name + "' → dapat '" + s + "'. Case-sensitive ang code: magkaiba ang A at a."
          : "Hindi kilala ang '" + name + "'." + (s ? " Baka '" + s + "' ang ibig mong sabihin?" : " Na-declare mo ba ito? (hal.  " + (lang === 'c' ? 'int ' + name + ' = 0;' : name + ' = 0') + ")") });
      if (errors.length >= 4) break;
    }
    if (errors.length) return { errors, warnings };
    // await user functions + delay
    const awaitNames = [...fnNames, 'delay', 'delayMicroseconds', 'pulseIn'];
    code = code.replace(new RegExp('(?<![.\\w])(?<!function\\s)(' + awaitNames.join('|') + ')\\s*\\(', 'g'), 'await $1(');
    const slowObjs = Object.keys(libObjs).filter(n => LIBS[libObjs[n]].slow);
    if (slowObjs.length) code = code.replace(new RegExp('(?<![.\\w])(' + slowObjs.join('|') + ')\\s*\\.\\s*([A-Za-z_]\\w*)\\s*\\(', 'g'), 'await $1.$2(');
    // loop guards (C)
    if (lang === 'c') {
      let res = '', i = 0; const reL = /\b(while|for)\s*\(/g;
      while ((m = reL.exec(code))) {
        const open = code.indexOf('(', m.index), close = matchParen(code, open);
        if (close < 0) continue;
        const inner = code.slice(open + 1, close);
        let rep;
        if (m[1] === 'while') rep = 'while (await __g() && (' + inner + '))';
        else {
          const p = splitTop(inner, ';');
          if (p.length !== 3) continue;
          rep = 'for (' + p[0] + '; await __g() && (' + (p[1].trim() || 'true') + ');' + p[2] + ')';
        }
        res += code.slice(i, m.index) + rep; i = close + 1; reL.lastIndex = close + 1;
      }
      code = res + code.slice(i);
      // line markers
      const ls = code.split('\n'); let depth = 0, prevEnd = ';';
      for (let k = 0; k < ls.length; k++) {
        const t = ls[k].trim();
        if (t && depth >= 1 && /[;{}]$/.test(prevEnd) && !/^(else|case|default|\{|\}|\)|\.)/.test(t) && !/^\s*}\s*$/.test(t))
          ls[k] = '__L(' + (k + 1) + '); ' + ls[k];
        for (const c of ls[k]) { if (c === '{') depth++; else if (c === '}') depth--; }
        if (t) prevEnd = t.slice(-1);
      }
      code = ls.join('\n');
    }
    code = unmask(code, strs);
    return { js: code, errors: [], warnings, fnNames: [...fnNames] };
  }

  const RT_NAMES = ['pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite', 'delay', 'delayMicroseconds', 'millis',
    'micros', 'map', 'constrain', 'min', 'max', 'abs', 'pow', 'sqrt', 'sq', 'sin', 'cos', 'tan', 'random', 'randomSeed', 'round',
    'floor', 'ceil', 'tone', 'noTone', 'F', 'bitRead', 'bitWrite', 'isnan', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP',
    'LED_BUILTIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'PI', 'DEC', 'HEX', 'BIN', 'Serial', 'NULL', '__int', '__i16', '__u16', '__u8', '__i32', '__u32', '__g', '__L', '__print',
    'String', 'int', 'float', 'long', 'byte', 'range', 'len', 'str', 'bool', 'pulseIn', 'Wire', 'RTC_DS3231', 'DateTime',
    'LiquidCrystal_I2C', 'HX711', '__DATE__', '__TIME__'];

  export function compile(src, lang) {
    const r = lang === 'py' ? transpilePy(src) : transpileC(src);
    if (r.errors && r.errors.length) return r;
    const head = '"use strict"; const {' + RT_NAMES.join(',') + '} = __rt; ';
    const body = head + r.js + '\n;return { setup: typeof setup === "function" ? setup : null, loop: typeof loop === "function" ? loop : null };';
    try {
      const factory = new Function('__rt', body);
      return { factory, warnings: r.warnings, js: r.js, errors: [] };
    } catch (e) {
      return { errors: [{ line: 0, msg: 'error: ' + e.message, tl: 'May mali sa pagkakasulat (syntax) na hindi ko matukoy ang eksaktong linya. Silipin ang mga bracket, comma, at operator malapit sa huling binago mo.' }], warnings: r.warnings, js: r.js };
    }
  }

export { transpileC, transpilePy, suggest, LIBS };
