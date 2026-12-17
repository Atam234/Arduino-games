/* ui.js — maliliit na helper ng interface: DOM, icons (SVG), toast, sheet, modal at tunog. */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- icons (24×24, stroke) ---------------- */
const sv = (d, fill = false) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICON = {
  back: sv('<path d="M15 5l-7 7 7 7"/>'),
  play: sv('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  stop: sv('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
  check: sv('<path d="M4.5 12.5l5 5 10-11"/>'),
  x: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
  hint: sv('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
  star: sv('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z" fill="currentColor"/>'),
  starO: sv('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/>'),
  lock: sv('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  bolt: sv('<path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor"/>'),
  wrench: sv('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3.5 17.3a1.8 1.8 0 0 0 2.6 2.6l5.8-5.8a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>'),
  trash: sv('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  book: sv('<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5zM4 21.5V4.5"/>'),
  list: sv('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'),
  code: sv('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>'),
  gauge: sv('<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/>'),
  ff: sv('<path d="M4 6v12l8-6zM12 6v12l8-6z" fill="currentColor"/>'),
  home: sv('<path d="M3 11l9-8 9 8M5 10v10h14V10"/>'),
  shield: sv('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
  bug: sv('<path d="M8 8a4 4 0 0 1 8 0v1H8zM6 9h12v4a6 6 0 0 1-12 0zM12 9v10M3 13h3M18 13h3M4 7l3 2M20 7l-3 2M4 19l3-2M20 19l-3-2"/>'),
  box: sv('<path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/>'),
  plug: sv('<path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5"/>'),
  eye: sv('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  tag: sv('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8" r="1.5"/>'),
  refresh: sv('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  gear: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  thick: sv('<path d="M4 12h16" stroke-width="5"/>'),
  thin: sv('<path d="M4 12h16" stroke-width="1.6"/>'),
  sound: sv('<path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  mute: sv('<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>'),
};

/* ---------------- toast ---------------- */
let toastHost = null;
export function toast(msg, kind = 'info', ms = 2800) {
  if (!toastHost) { toastHost = h('<div class="toasts" role="status" aria-live="polite"></div>'); document.body.appendChild(toastHost); }
  const t = h(`<div class="toast ${kind}">${msg}</div>`);
  toastHost.appendChild(t);
  while (toastHost.children.length > 3) toastHost.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}

/* ---------------- sheet at modal ---------------- */
// Bottom sheet (sa cellphone) / dialog (sa desktop). Ibinabalik ang elemento; .close() para isara.
export function sheet(html, { cls = '', onClose = null, modal: isModal = false } = {}) {
  const back = h(`<div class="sheet-back${isModal ? ' modal' : ''}"><div class="sheet ${cls}" role="dialog" aria-modal="true">${html}</div></div>`);
  const el = back.firstElementChild;
  let closed = false;
  el.close = () => { if (closed) return; closed = true; back.classList.add('out'); document.removeEventListener('keydown', onKey); setTimeout(() => back.remove(), 180); onClose && onClose(); };
  const onKey = e => { if (e.key === 'Escape') el.close(); };
  back.addEventListener('pointerdown', e => { if (e.target === back) el.close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  const f = el.querySelector('[autofocus], button, [tabindex]'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
  return el;
}
export function confirmBox(title, body, yes = 'Oo', no = 'Huwag') {
  return new Promise(res => {
    const s = sheet(`<h2>${title}</h2><p>${body}</p><div class="row end"><button class="btn" data-n>${no}</button><button class="btn pri" data-y>${yes}</button></div>`, { modal: true, onClose: () => res(false) });
    s.querySelector('[data-n]').onclick = () => s.close();
    s.querySelector('[data-y]').onclick = () => { res(true); s.close(); };
  });
}

/* ---------------- tunog (WebAudio) ---------------- */
export const sound = {
  on: true, ctx: null, motor: null,
  init() {
    if (this.ctx || !this.on) return;
    try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); } catch (e) { this.ctx = null; }
  },
  tone(f, dur = 0.1, type = 'sine', vol = 0.08, slide = 0) {
    if (!this.on) return; this.init(); const c = this.ctx; if (!c) return;
    try {
      if (c.state === 'suspended') c.resume();
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* walang tunog */ }
  },
  noise(dur = 0.25, vol = 0.12, hp = 800) {
    if (!this.on) return; this.init(); const c = this.ctx; if (!c) return;
    try {
      const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
      s.connect(f).connect(g).connect(c.destination); s.start();
    } catch (e) { /* walang tunog */ }
  },
  click() { this.tone(660, 0.05, 'triangle', 0.05); },
  wire() { this.tone(520, 0.06, 'square', 0.04); setTimeout(() => this.tone(780, 0.07, 'square', 0.035), 60); },
  ok() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.16, 'triangle', 0.07), i * 90)); },
  bad() { this.tone(220, 0.25, 'sawtooth', 0.06, -90); },
  pop() { this.noise(0.18, 0.25, 300); this.tone(140, 0.2, 'square', 0.08, -80); },
  sizzle() { this.noise(0.6, 0.06, 2500); },
  // ugong ng motor: sumusunod sa rpm at kuryente
  hum(rpm, amps) {
    if (!this.on || !this.ctx) { if (this.motor) this.hum(0, 0); if (!this.on) return; }
    const c = this.ctx; if (!c) return;
    try {
      if (!this.motor) {
        const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0;
        o.connect(f); o2.connect(f); f.connect(g).connect(c.destination); o.start(); o2.start();
        this.motor = { o, o2, g };
      }
      const r = Math.abs(rpm), t = c.currentTime, on = r > 1 || Math.abs(amps) > 0.3;
      this.motor.o.frequency.setTargetAtTime(70 + r * 60 * 0.9, t, 0.05);         // ikot ng motor (bago ang gear)
      this.motor.o2.frequency.setTargetAtTime(35 + r * 0.9, t, 0.05);
      this.motor.g.gain.setTargetAtTime(on ? Math.min(0.05, 0.015 + Math.abs(amps) * 0.012) : 0, t, 0.08);
    } catch (e) { /* walang tunog */ }
  },
  buzzer(on) {
    const c = this.ctx; if (!c || !this.on) { if (this.bz) { try { this.bz.g.gain.value = 0; } catch (e) { } } return; }
    try {
      if (!this.bz) { const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = 2300; g.gain.value = 0; o.connect(g).connect(c.destination); o.start(); this.bz = { o, g }; }
      this.bz.g.gain.setTargetAtTime(on ? 0.025 : 0, c.currentTime, 0.01);
    } catch (e) { /* walang tunog */ }
  },
  silence() { this.hum(0, 0); this.buzzer(false); },
};

/* ---------------- maliit na chart (SVG) ---------------- */
// series: [{ v: [...], color, label, unit }], t: [...]; marks: [{ t, color, label }]
export function lineChart(t, series, { h: H = 150, marks = [] } = {}) {
  const W = 600, pad = 4;
  if (!t.length) return '<p class="muted">Walang datos.</p>';
  const t0 = t[0], t1 = t[t.length - 1] || 1, sx = x => pad + (x - t0) / Math.max(1e-9, t1 - t0) * (W - 2 * pad);
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(series.map(s => s.label).join(' at '))}">`;
  svg += `<line x1="0" y1="${H - 1}" x2="${W}" y2="${H - 1}" class="ax"/>`;
  const lg = [];
  series.forEach(s => {
    const mx = Math.max(1e-6, ...s.v.map(Math.abs)) * 1.1, mn = Math.min(0, ...s.v);
    const sy = y => pad + (1 - (y - mn) / (mx - mn)) * (H - 2 * pad);
    const step = Math.max(1, Math.floor(t.length / 400));
    let d = ''; for (let i = 0; i < t.length; i += step) d += (d ? 'L' : 'M') + sx(t[i]).toFixed(1) + ',' + sy(s.v[i]).toFixed(1);
    svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
    lg.push(`<span><i style="background:${s.color}"></i>${esc(s.label)} (max ${(mx / 1.1).toFixed(s.unit === 'A' ? 2 : 0)} ${esc(s.unit || '')})</span>`);
  });
  for (const m of marks) { const x = sx(m.t); svg += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${m.color}" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`; }
  svg += '</svg>';
  return `<div class="chartw"><div class="lgd">${lg.join('')}${marks.length ? '<span><i class="dash"></i>may nasira / babala</span>' : ''}</div>${svg}<div class="tax"><span>${fmtT(t0)}</span><span>${fmtT(t1)}</span></div></div>`;
}
export function fmtT(s) { if (s < 120) return s.toFixed(s < 10 ? 1 : 0) + ' s'; const m = Math.floor(s / 60); return m + ' min'; }
export const macroYield = (() => {
  // mabilis na "macrotask" para makapag-repaint ang browser habang may mahabang pagsusuri
  if (typeof MessageChannel === 'undefined') return () => new Promise(r => setTimeout(r, 0));
  const ch = new MessageChannel(), q = [];
  ch.port1.onmessage = () => { const r = q.shift(); r && r(); };
  return () => new Promise(r => { q.push(r); ch.port2.postMessage(0); });
})();
