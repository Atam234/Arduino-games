/* scene.js — Ang 3D na mesa ng PatukaBot (three.js): mga piyesa, wire, feeder, manok at mga epekto
   (usok, kislap, init). Ang lahat ng galaw ay galing sa World (sim.js). */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PDEF } from './elec.js';

const TAU = Math.PI * 2;
/* ---------------- mga materyales ---------------- */
const matCache = new Map();
function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...o }));
  return matCache.get(k);
}
const MT = {
  teal: () => mat('#0f7f8c', { roughness: 0.5 }), black: () => mat('#1c1c1e'), dark: () => mat('#2a2c2f'), silver: () => mat('#c3c7cc', { metalness: 0.7, roughness: 0.32 }),
  gold: () => mat('#c9a227', { metalness: 0.65, roughness: 0.35 }), pin: () => mat('#d8b74a', { metalness: 0.8, roughness: 0.3 }), red: () => mat('#c0262f'), blue: () => mat('#1f5fa8'),
  green: () => mat('#23774a'), white: () => mat('#f1f1ee'), beige: () => mat('#d9c49a'), wood: () => mat('#b47d49', { roughness: 0.8 }), screw: () => mat('#2e86de', { roughness: 0.45 }),
};
const g_box = new Map(), g_cyl = new Map();
function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const k = w + ',' + h + ',' + d; if (!g_box.has(k)) g_box.set(k, new THREE.BoxGeometry(w, h, d));
  const o = new THREE.Mesh(g_box.get(k), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o;
}
function cyl(rt, rb, h, m, seg = 18, x = 0, y = 0, z = 0) {
  const k = rt + ',' + rb + ',' + h + ',' + seg; if (!g_cyl.has(k)) g_cyl.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
  const o = new THREE.Mesh(g_cyl.get(k), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o;
}
function sphere(r, m, x = 0, y = 0, z = 0, seg = 14) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1)), m); o.position.set(x, y, z); o.castShadow = true; return o; }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d'); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData = { c, ctx }; return t;
}
export function textSprite(text, { size = 1.1, bg = 'rgba(255,255,255,0.93)', fg = '#15281d', weight = 600 } = {}) {
  const font = weight + ' 46px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const m = document.createElement('canvas').getContext('2d'); m.font = font;
  const w = Math.ceil(m.measureText(text).width) + 40, h = 66;
  const tex = canvasTex(w, h, (ctx) => {
    ctx.font = font; ctx.fillStyle = bg; const r = 18;
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, h, r); ctx.arcTo(w, h, 0, h, r); ctx.arcTo(0, h, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.fill();
    ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText(text, 20, h / 2 + 2);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(size * w / h, size, 1); sp.renderOrder = 20; return sp;
}

/* ---------------- mga modelo ng piyesa ----------------
   Bawat builder: { g: Group, t: { terminal: [x,y,z] }, body?: Mesh (para sa init) } — sukat sa cm */
const B = {};
const header = (g, n, x0, z, y = 0.53) => { const s = 0.254; g.add(box(n * s, 0.85, 0.25, MT.black(), x0 + (n - 1) * s / 2, y + 0.42, z)); };
B.uno = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(6.86, 0.16, 5.33, MT.teal(), 0, 0.45, 0));
  for (const [x, z] of [[-3.0, -2.2], [3.0, -2.2], [-3.0, 2.2], [2.6, 2.2]]) g.add(cyl(0.12, 0.12, 0.37, MT.silver(), 8, x, 0.19, z));
  g.add(box(1.6, 1.1, 1.2, MT.silver(), -3.05, 1.08, -1.0));          // USB
  g.add(box(1.4, 1.05, 0.9, MT.black(), -3.0, 1.05, 1.7));             // DC jack
  g.add(box(3.5, 0.35, 0.75, MT.black(), 1.1, 0.7, 0.95));             // ATmega328P
  g.add(box(0.9, 0.4, 0.9, MT.dark(), -1.6, 0.73, 0.2));               // USB chip
  g.add(box(0.5, 0.3, 0.5, MT.silver(), -0.3, 0.68, -1.6));            // reset button base
  g.add(cyl(0.16, 0.16, 0.2, mat('#c0392b'), 10, -0.3, 0.9, -1.6));
  const dig1 = ['SCL', 'SDA', 'AREF', 'GND2', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'], dig2 = ['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'];
  const pwr = ['NC', 'IOREF', 'RST', 'V33', 'V5', 'GND', 'GNDb', 'VIN'], ana = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  header(g, 10, -1.65, -2.4); header(g, 8, 1.0, -2.4); header(g, 8, -0.95, 2.4); header(g, 6, 1.35, 2.4);
  const put = (arr, x0, z) => arr.forEach((k, i) => { t[k] = [x0 + i * 0.254, 1.45, z]; });
  put(dig1, -1.65, -2.4); put(dig2, 1.0, -2.4); put(pwr, -0.95, 2.4); put(ana, 1.35, 2.4);
  const leds = {};
  const led = (k, color, x, z) => { const m = new THREE.MeshStandardMaterial({ color: '#333', emissive: color, emissiveIntensity: 0 }); const o = box(0.22, 0.12, 0.14, m, x, 0.6, z); g.add(o); leds[k] = m; };
  led('on', '#3dff6e', 2.0, -0.9); led('L', '#ffb020', -1.0, -1.4); led('tx', '#ffcc33', -1.0, -1.0); led('rx', '#ffcc33', -1.0, -0.7);
  // label
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), new THREE.MeshBasicMaterial({ map: canvasTex(260, 80, (c) => { c.fillStyle = '#0f7f8c'; c.fillRect(0, 0, 260, 80); c.fillStyle = '#e8f6f6'; c.font = 'bold 40px system-ui, sans-serif'; c.fillText('UNO  R3', 20, 55); }), transparent: true }));
  lab.rotation.x = -Math.PI / 2; lab.position.set(1.5, 0.54, -0.8); g.add(lab);
  return { g, t, leds, chip: g.children[7] };
};
B.bat12 = () => {
  const g = new THREE.Group(), t = {};
  const body = box(15.1, 9.4, 6.5, mat('#26282b', { roughness: 0.75 }), 0, 4.7, 0); g.add(body);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(11, 5), new THREE.MeshBasicMaterial({ map: canvasTex(440, 200, (c) => { c.fillStyle = '#f2c12e'; c.fillRect(0, 0, 440, 200); c.fillStyle = '#1a1a1a'; c.font = 'bold 76px system-ui, sans-serif'; c.fillText('12V 7Ah', 60, 95); c.font = '600 34px system-ui, sans-serif'; c.fillText('Sealed Lead-Acid', 70, 160); }) }));
  lab.position.set(0, 4.8, 3.26); g.add(lab);
  g.add(box(1.0, 0.6, 1.0, MT.red(), -5.8, 9.7, 1.2)); g.add(box(1.0, 0.6, 1.0, MT.black(), 5.8, 9.7, 1.2));
  g.add(box(0.7, 0.9, 0.08, MT.silver(), -5.8, 10.3, 1.2)); g.add(box(0.7, 0.9, 0.08, MT.silver(), 5.8, 10.3, 1.2));
  t.P = [-5.8, 10.6, 1.2]; t.N = [5.8, 10.6, 1.2];
  return { g, t, body };
};
B.bat9 = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(2.6, 4.85, 1.75, mat('#2d3436'), 0, 2.43, 0));
  g.add(cyl(0.35, 0.35, 0.4, MT.silver(), 12, -0.6, 5.05, 0)); g.add(cyl(0.4, 0.4, 0.4, MT.silver(), 6, 0.6, 5.05, 0));
  t.P = [-0.6, 5.3, 0]; t.N = [0.6, 5.3, 0]; return { g, t };
};
B.psu = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(14, 7.5, 12, mat('#dfe3e6', { roughness: 0.55 }), 0, 3.75, 0));
  g.add(box(14.05, 7.55, 0.3, mat('#2b2f33'), 0, 3.75, 6.0));
  const disp = canvasTex(256, 128, () => {});
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), new THREE.MeshBasicMaterial({ map: disp })); scr.position.set(-3.0, 4.6, 6.17); g.add(scr);
  g.add(cyl(0.9, 0.9, 0.6, MT.black(), 20, 3.0, 5.4, 6.4).rotateX(Math.PI / 2));
  g.add(cyl(0.45, 0.45, 0.9, MT.red(), 12, 2.6, 1.8, 6.5).rotateX(Math.PI / 2)); g.add(cyl(0.45, 0.45, 0.9, MT.black(), 12, 5.2, 1.8, 6.5).rotateX(Math.PI / 2));
  const sw = box(1.0, 0.7, 0.5, mat('#e74c3c'), -5.8, 1.6, 6.3); g.add(sw);
  t.P = [2.6, 1.8, 7.0]; t.N = [5.2, 1.8, 7.0];
  return { g, t, disp, sw };
};
B.fuse = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(3.2, 1.1, 1.3, MT.black(), 0, 0.55, 0));
  const blade = box(1.2, 0.9, 0.35, mat('#8e44ad', { transparent: true, opacity: 0.92 }), 0, 1.4, 0); g.add(blade);
  g.add(cyl(0.18, 0.18, 1.2, mat('#c0392b'), 8, -2.1, 0.55, 0).rotateZ(Math.PI / 2)); g.add(cyl(0.18, 0.18, 1.2, mat('#c0392b'), 8, 2.1, 0.55, 0).rotateZ(Math.PI / 2));
  t['1'] = [-2.7, 0.6, 0]; t['2'] = [2.7, 0.6, 0];
  return { g, t, blade };
};
B.motor = () => {
  const g = new THREE.Group(), t = {};
  const body = cyl(1.85, 1.85, 5.5, mat('#b9bec4', { metalness: 0.6, roughness: 0.35 }), 28); body.rotation.z = Math.PI / 2; body.position.set(-0.45, 1.85, 0); g.add(body);
  const gb = cyl(1.85, 1.85, 2.4, MT.gold(), 28); gb.rotation.z = Math.PI / 2; gb.position.set(3.5, 1.85, 0); g.add(gb);
  const cap = cyl(1.5, 1.5, 0.35, MT.black(), 24); cap.rotation.z = Math.PI / 2; cap.position.set(-3.35, 1.85, 0); g.add(cap);
  g.add(box(0.15, 0.7, 0.35, MT.silver(), -3.55, 2.5, 0.8)); g.add(box(0.15, 0.7, 0.35, MT.silver(), -3.55, 2.5, -0.8));
  g.add(sphere(0.18, mat('#e53935'), -3.4, 3.0, 0.8, 10));
  const shaft = new THREE.Group(); shaft.position.set(4.7, 1.85, 0); g.add(shaft);
  const sh = cyl(0.3, 0.3, 1.6, MT.silver(), 12); sh.rotation.z = Math.PI / 2; sh.position.x = 0.8; shaft.add(sh);
  shaft.add(box(0.12, 0.9, 0.12, mat('#f39c12'), 1.2, 0.4, 0));       // marka para makita ang ikot
  t.P = [-3.6, 2.9, 0.8]; t.N = [-3.6, 2.9, -0.8];
  return { g, t, body, shaft };
};
function legs(g, xs, len = 1.0, y0 = 0) { for (const x of xs) g.add(box(0.07, len, 0.05, MT.silver(), x, y0 + len / 2, 0)); }
B.to220 = (label, pins) => {
  const g = new THREE.Group(), t = {};
  const body = box(1.0, 0.9, 0.45, MT.black(), 0, 1.45, 0); g.add(body);
  g.add(box(1.0, 0.75, 0.13, MT.silver(), 0, 2.27, -0.16));
  const hole = cyl(0.17, 0.17, 0.15, MT.dark(), 10, 0, 2.35, -0.16); hole.rotation.x = Math.PI / 2; g.add(hole);
  legs(g, [-0.254, 0, 0.254], 1.0);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.55), new THREE.MeshBasicMaterial({ map: canvasTex(190, 110, (c) => { c.fillStyle = '#1c1c1e'; c.fillRect(0, 0, 190, 110); c.fillStyle = '#e6e6e6'; c.font = 'bold 30px system-ui, sans-serif'; c.fillText(label, 8, 48); c.font = '22px system-ui, sans-serif'; c.fillText(pins.join(' '), 40, 92); }) }));
  lab.position.set(0, 1.45, 0.231); g.add(lab);
  pins.forEach((k, i) => { t[k] = [(i - 1) * 0.254, 0.35, 0.12]; });
  return { g, t, body };
};
B.to92 = (label, pins) => {
  const g = new THREE.Group(), t = {};
  const body = cyl(0.26, 0.26, 0.5, MT.black(), 14, 0, 1.25, 0); g.add(body);
  legs(g, [-0.127, 0, 0.127], 1.0);
  pins.forEach((k, i) => { t[k] = [(i - 1) * 0.127, 0.35, 0.1]; });
  return { g, t, body };
};
B.mosfet = p => B.to220(p.model || 'IRLZ44N', ['G', 'D', 'S']);
B.npn = p => (p.model === 'PN2222A' ? B.to92('PN2222A', ['E', 'B', 'C']) : B.to220(p.model || 'TIP120', ['B', 'C', 'E']));
B.diode = p => {
  const g = new THREE.Group(), t = {};
  const body = cyl(0.14, 0.14, 0.55, MT.black(), 12); body.rotation.z = Math.PI / 2; body.position.y = 0.42; g.add(body);
  const band = cyl(0.145, 0.145, 0.1, MT.silver(), 12); band.rotation.z = Math.PI / 2; band.position.set(0.2, 0.42, 0); g.add(band);
  for (const s of [-1, 1]) { g.add(box(0.5, 0.04, 0.04, MT.silver(), s * 0.52, 0.42, 0)); g.add(box(0.04, 0.42, 0.04, MT.silver(), s * 0.77, 0.21, 0)); }
  t.A = [-0.77, 0.25, 0]; t.K = [0.77, 0.25, 0];
  return { g, t, body };
};
const BANDS = { 220: ['#c0392b', '#c0392b', '#7b4a2a'], 1000: ['#7b4a2a', '#111', '#c0392b'], 10000: ['#7b4a2a', '#111', '#e67e22'], 330: ['#e67e22', '#e67e22', '#7b4a2a'], 4700: ['#f1c40f', '#8e44ad', '#c0392b'], 100: ['#7b4a2a', '#111', '#7b4a2a'] };
B.res = p => {
  const g = new THREE.Group(), t = {};
  const body = cyl(0.12, 0.12, 0.62, MT.beige(), 12); body.rotation.z = Math.PI / 2; body.position.y = 0.4; g.add(body);
  (BANDS[p.ohms] || BANDS[220]).concat(['#d4af37']).forEach((c, i) => { const b = cyl(0.125, 0.125, 0.06, mat(c), 12); b.rotation.z = Math.PI / 2; b.position.set(-0.2 + i * 0.12 + (i === 3 ? 0.08 : 0), 0.4, 0); g.add(b); });
  for (const s of [-1, 1]) { g.add(box(0.5, 0.035, 0.035, MT.silver(), s * 0.55, 0.4, 0)); g.add(box(0.035, 0.4, 0.035, MT.silver(), s * 0.8, 0.2, 0)); }
  t['1'] = [-0.8, 0.22, 0]; t['2'] = [0.8, 0.22, 0];
  return { g, t, body };
};
B.capE = () => { const g = new THREE.Group(); const body = cyl(0.4, 0.4, 1.0, mat('#1f4e9c'), 16, 0, 1.1, 0); g.add(body); g.add(box(0.09, 1.0, 0.82, mat('#dfe6ee'), 0.36, 1.1, 0)); legs(g, [-0.1, 0.1], 0.6); return { g, t: { P: [-0.1, 0.25, 0], N: [0.1, 0.25, 0] }, body }; };
B.capC = () => { const g = new THREE.Group(); const body = cyl(0.25, 0.25, 0.12, mat('#d4a017'), 14, 0, 0.9, 0); body.rotation.x = Math.PI / 2; g.add(body); legs(g, [-0.1, 0.1], 0.7); return { g, t: { 1: [-0.1, 0.25, 0], 2: [0.1, 0.25, 0] }, body }; };
const screwTerm = (g, n, x, z, along = 'x') => {
  const L = n * 0.5;
  g.add(box(along === 'x' ? L : 0.75, 0.8, along === 'x' ? 0.75 : L, MT.screw(), x, 0.56, z));
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.5; g.add(cyl(0.14, 0.14, 0.1, MT.silver(), 10, along === 'x' ? x + o : x, 1.0, along === 'x' ? z : z + o)); }
};
B.l298n = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(4.3, 0.16, 4.3, mat('#b3262e'), 0, 0.08, 0));
  const hs = new THREE.Group(); hs.position.set(0.3, 0.16, -0.6); g.add(hs);
  hs.add(box(2.4, 0.3, 1.6, MT.black(), 0, 0.15, 0));
  for (let i = 0; i < 7; i++) hs.add(box(0.12, 2.2, 1.6, MT.black(), -1.1 + i * 0.367, 1.4, 0));
  screwTerm(g, 2, -1.75, -0.6, 'z'); screwTerm(g, 2, 2.0, -0.6, 'z'); screwTerm(g, 3, -1.0, 1.75, 'x');
  t.OUT1 = [-1.75, 1.15, -0.85]; t.OUT2 = [-1.75, 1.15, -0.35];
  t.VS = [-1.5, 1.15, 1.75]; t.GND = [-1.0, 1.15, 1.75]; t.V5 = [-0.5, 1.15, 1.75];
  header(g, 6, 0.55, 1.85, 0.16); ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'].forEach((k, i) => { t[k] = [0.55 + i * 0.254, 1.1, 1.85]; });
  const jumper = box(0.5, 0.5, 0.3, mat('#111'), 0.55, 1.15, 1.6); g.add(jumper);
  const pled = new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff2020', emissiveIntensity: 0 }); g.add(box(0.2, 0.12, 0.14, pled, 1.6, 0.22, 1.2));
  return { g, t, body: hs.children[0], jumper, pled, hs };
};
B.acs712 = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(3.1, 0.16, 1.3, mat('#b3262e'), 0, 0.08, 0));
  screwTerm(g, 2, -1.05, 0, 'z');
  const chip = box(0.6, 0.22, 0.5, MT.black(), 0.2, 0.27, 0); g.add(chip);
  header(g, 3, 1.35 - 0.254, 0, 0.16); // pahalang na header
  ['VCC', 'OUT', 'GND'].forEach((k, i) => { t[k] = [1.1 + i * 0.254, 1.1, 0]; });
  t.IPP = [-1.05, 1.15, -0.25]; t.IPN = [-1.05, 1.15, 0.25];
  return { g, t, body: chip };
};
B.rtc = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(3.8, 0.16, 2.2, MT.blue(), 0, 0.08, 0));
  g.add(cyl(0.95, 0.95, 0.35, MT.silver(), 24, 0.6, 0.33, 0));
  g.add(box(0.8, 0.25, 0.6, MT.black(), -0.7, 0.28, 0.4));
  header(g, 6, -1.65, -0.9, 0.16);
  ['32K', 'SQW', 'SCL', 'SDA', 'VCC', 'GND'].forEach((k, i) => { t[k] = [-1.65 + i * 0.254, 1.1, -0.9]; });
  return { g, t };
};
B.lcd = () => {
  const g = new THREE.Group(), t = {};
  const panel = new THREE.Group(); panel.position.set(0, 0.6, 0); panel.rotation.x = -0.35; g.add(panel);
  panel.add(box(8.0, 3.6, 0.16, MT.green(), 0, 1.8, 0));
  panel.add(box(7.1, 2.4, 0.45, MT.black(), 0, 1.9, 0.25));
  const tex = canvasTex(512, 128, () => {});
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), new THREE.MeshBasicMaterial({ map: tex })); scr.position.set(0, 1.9, 0.48); panel.add(scr);
  panel.add(box(4.2, 1.6, 0.25, mat('#1f2a44'), 0, 1.8, -0.25));       // I2C backpack
  g.add(box(8.0, 0.6, 1.6, mat('#3a3f45'), 0, 0.3, -0.2));             // patungan
  ['GND', 'VCC', 'SDA', 'SCL'].forEach((k, i) => { t[k] = [-3.0 + i * 0.4, 1.0, -1.0]; });
  header(g, 4, -3.0, -1.0, 0.6);
  return { g, t, tex };
};
B.hx711 = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(2.4, 0.16, 1.6, MT.green(), 0, 0.08, 0));
  g.add(box(0.7, 0.2, 0.5, MT.black(), 0.2, 0.26, 0));
  header(g, 4, -1.05 + 0.0, -0.6, 0.16);
  ['GND', 'DT', 'SCK', 'VCC'].forEach((k, i) => { t[k] = [-1.05 + i * 0.254, 1.1, -0.6]; });
  return { g, t };
};
B.sonar = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(4.5, 0.16, 2.0, MT.blue(), 0, 0.08, 0));
  for (const x of [-1.3, 1.3]) { g.add(cyl(0.8, 0.8, 1.2, MT.silver(), 22, x, -0.6, 0)); g.add(cyl(0.65, 0.65, 0.05, mat('#555'), 22, x, -1.22, 0)); }
  header(g, 4, -0.38, -0.85, 0.16);
  ['VCC', 'TRIG', 'ECHO', 'GND'].forEach((k, i) => { t[k] = [-0.38 + i * 0.254, 1.1, -0.85]; });
  return { g, t };
};
B.button = () => {
  const g = new THREE.Group(), t = {};
  g.add(box(1.4, 0.35, 1.4, MT.black(), 0, 0.18, 0));
  const cap = cyl(0.45, 0.45, 0.4, mat('#e74c3c'), 18, 0, 0.55, 0); g.add(cap);
  legs(g, [-0.65, 0.65], 0.25);
  t['1'] = [-0.75, 0.25, 0]; t['2'] = [0.75, 0.25, 0];
  return { g, t, cap };
};
B.buzzer = () => {
  const g = new THREE.Group(), t = {};
  const body = cyl(0.6, 0.6, 0.9, MT.black(), 22, 0, 0.75, 0); g.add(body);
  g.add(cyl(0.12, 0.12, 0.05, mat('#555'), 10, 0, 1.22, 0));
  legs(g, [-0.3, 0.3], 0.3);
  t.P = [-0.32, 0.2, 0]; t.N = [0.32, 0.2, 0];
  return { g, t, body };
};
B.bus = () => {
  const g = new THREE.Group(), t = {};
  screwTerm(g, 4, 0, 0, 'x');
  ['T1', 'T2', 'T3', 'T4'].forEach((k, i) => { t[k] = [(i - 1.5) * 0.5, 1.15, 0]; });
  return { g, t };
};

/* ---------------- puwesto ng mga piyesa sa mesa ---------------- */
// [x, z, rotY, scale, y]
const LAYOUT = {
  u: [10, 7, 0, 1.6], b: [33, -9, 0, 1], ps: [33, -8, 0, 1], f: [20, -15, 0, 1.3],
  q: [3, -8, 0, 1.7], d: [9, -10, 0, 1.7], rg: [-1, -3, 0, 1.7], rp: [5, -3.5, 0, 1.7],
  h: [-4, -8, 0, 1.5], c: [6, -14, 0, 1.6], z: [21, 4, 0, 1.6], k: [26, 10, 0, 1.6],
  r: [21, 15, 0, 1.5], l: [34, 13, 0, 1.25], x: [-12, 15, 0, 1.6], s: [-28, -6, 0, 1.3, 29],
};
const FALLBACK = [[-6, 12], [0, 15], [16, 18], [28, 18], [40, 16], [-4, 18], [8, 19], [36, 2], [40, 6], [14, -18]];
const SMALL = new Set(['mosfet', 'npn', 'diode', 'res', 'capE', 'capC', 'button', 'buzzer']);
const AUGER = { x: -28, y: 8, z0: -12, z1: 6, r: 2.2 };

/* ================================================================== */
export class Bench {
  constructor(canvas, opts = {}) {
    this.canvas = canvas; this.opts = opts;
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowQuality ? 1 : 2));
    R.shadowMap.enabled = !opts.lowQuality; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color('#cfe3e8'); S.fog = new THREE.Fog('#cfe3e8', 180, 420);
    this.camera = new THREE.PerspectiveCamera(42, 1, 1, 1200);
    this.camera.position.set(6, 64, 80);
    const C = this.controls = new OrbitControls(this.camera, canvas);
    C.enableDamping = true; C.dampingFactor = 0.09; C.maxPolarAngle = 1.38; C.minDistance = 12; C.maxDistance = 190; C.target.set(0, 2, 0);
    C.zoomSpeed = 0.9; C.rotateSpeed = 0.75; C.panSpeed = 0.8; C.screenSpacePanning = true;
    // ilaw
    this.hemi = new THREE.HemisphereLight('#fff8ec', '#6d6250', 1.15); S.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff3dc', 2.1); sun.position.set(30, 70, 40); sun.castShadow = !opts.lowQuality;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 45, bottom: -45, near: 10, far: 200 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
    S.add(sun);
    this.buildRoom();
    this.parts = new Map(); this.wireMeshes = []; this.pickables = [];
    this.root = new THREE.Group(); S.add(this.root);
    this.fx = new THREE.Group(); S.add(this.fx);
    this.initFX();
    this.view = null; this.anim = null; this.t = 0;
    this.labelsOn = true;
    this._ray = new THREE.Raycaster(); this._v = new THREE.Vector2();
    this.resize();
  }

  /* ---------- silid at mesa ---------- */
  buildRoom() {
    const S = this.scene;
    const woodTex = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#b98352'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { c.strokeStyle = `rgba(${90 + Math.random() * 40},${50 + Math.random() * 25},20,${0.12 + Math.random() * 0.18})`; c.lineWidth = 1 + Math.random() * 3; const y = Math.random() * h; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= w; x += 32) c.lineTo(x, y + Math.sin(x / 60 + i) * 4); c.stroke(); }
      for (let k = 1; k < 4; k++) { c.fillStyle = 'rgba(60,35,15,0.35)'; c.fillRect(0, k * h / 4 - 1, w, 3); }
    });
    woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(2, 1);
    const top = new THREE.Mesh(new THREE.BoxGeometry(100, 3, 54), new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78 }));
    top.position.set(-2, -1.5, -1); top.receiveShadow = true; S.add(top);
    for (const [x, z] of [[-48, -24], [44, -24], [-48, 22], [44, 22]]) { const l = box(4, 72, 4, mat('#8a5a32'), x, -39, z); S.add(l); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), mat('#9b8f78', { roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -75; floor.receiveShadow = true; S.add(floor);
    // pader na kawayan
    const wallTex = canvasTex(512, 256, (c, w, h) => { for (let x = 0; x < w; x += 32) { c.fillStyle = x % 64 ? '#c9b07a' : '#bea06a'; c.fillRect(x, 0, 32, h); c.fillStyle = 'rgba(80,60,20,0.35)'; c.fillRect(x, 0, 2, h); for (let y = 40; y < h; y += 90) c.fillRect(x, y + (x % 3) * 9, 32, 3); } });
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.repeat.set(4, 1);
    const wall = this.wall = new THREE.Mesh(new THREE.PlaneGeometry(420, 170), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }));
    wall.position.set(0, 10, -70); S.add(wall);
    // bintana na may langit (nagbabago ayon sa oras)
    this.skyMat = new THREE.MeshBasicMaterial({ color: '#8fd3ff' });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(70, 38), this.skyMat); win.position.set(-60, 40, -69.5); S.add(win);
    S.add(box(72, 2, 1, mat('#6b4a2b'), -60, 59.5, -69), box(72, 2, 1, mat('#6b4a2b'), -60, 20.5, -69), box(2, 40, 1, mat('#6b4a2b'), -96, 40, -69), box(2, 40, 1, mat('#6b4a2b'), -24, 40, -69), box(1.5, 38, 1, mat('#6b4a2b'), -60, 40, -69));
    this.sunDisc = new THREE.Mesh(new THREE.CircleGeometry(4, 20), new THREE.MeshBasicMaterial({ color: '#fff3b0' })); this.sunDisc.position.set(-70, 48, -69.4); S.add(this.sunDisc);
  }

  /* ---------- props: feeder (auger), dyno (preno), manok ---------- */
  buildProps(env) {
    const P = this.props = new THREE.Group(); this.root.add(P);
    this.load = env.load || 'none';
    if (this.load === 'auger') {
      const A = AUGER;
      P.add(box(26, 1.2, 34, MT.wood(), A.x, 0.6, A.z0 + 9));                         // base ng feeder
      for (const z of [A.z0 + 1, A.z1 - 1]) { P.add(box(1.2, A.y - 1.2, 1.2, MT.silver(), A.x - 2.6, (A.y + 1.2) / 2, z)); P.add(box(1.2, A.y - 1.2, 1.2, MT.silver(), A.x + 2.6, (A.y + 1.2) / 2, z)); P.add(box(6.4, 0.8, 1.2, MT.silver(), A.x, A.y - 2.5, z)); }
      const L = A.z1 - A.z0;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(A.r, A.r, L, 28, 1, true), new THREE.MeshStandardMaterial({ color: '#e8f1f5', transparent: true, opacity: 0.32, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false }));
      tube.rotation.x = Math.PI / 2; tube.position.set(A.x, A.y, (A.z0 + A.z1) / 2); P.add(tube);
      for (const z of [A.z0, A.z1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(A.r, 0.18, 8, 28), mat('#d6dde2')); ring.position.set(A.x, A.y, z); P.add(ring); }
      // turnilyo (auger)
      class Helix extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * TAU * (L / 2.6); return o.set(Math.cos(a) * 1.55, Math.sin(a) * 1.55, t * L - L / 2); } }
      const screw = this.screw = new THREE.Group(); screw.position.set(A.x, A.y, (A.z0 + A.z1) / 2); P.add(screw);
      screw.add(new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 240, 0.32, 6, false), mat('#d0a63a', { metalness: 0.5, roughness: 0.4 })));
      const core = cyl(0.42, 0.42, L, MT.silver(), 10); core.rotation.x = Math.PI / 2; screw.add(core);
      // hopper (tolva) — parisukat na funnel na acrylic
      const hz = A.z0 + 6, hb = A.y + A.r - 0.3, ht = 29;
      const hop = new THREE.Mesh(new THREE.CylinderGeometry(11.3, 2.8, ht - hb, 4, 1, true), new THREE.MeshStandardMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.25, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
      hop.rotation.y = Math.PI / 4; hop.position.set(A.x, (ht + hb) / 2, hz); P.add(hop);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(11.3, 0.25, 6, 4), mat('#9aa7b0')); rim.rotation.set(Math.PI / 2, 0, Math.PI / 4); rim.position.set(A.x, ht, hz); P.add(rim);
      this.hop = { hb, ht, hz, rTop: 11.3, rBot: 2.8 };
      this.feedMat = mat('#c98f2e', { roughness: 0.9 });
      this.hopFeed = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 4), this.feedMat); this.hopFeed.rotation.y = Math.PI / 4; P.add(this.hopFeed);
      this._hopLevel = -1;
      // takip na may HC-SR04 (kung mayroon)
      P.add(box(5, 0.6, 3.2, mat('#9aa7b0'), A.x, ht + 0.3, hz));
      // labasan at labangan (trough) sa ibabaw ng timbangan
      const tz = A.z1 + 4.5;
      P.add(box(3.2, 3.5, 3.2, mat('#dfe7ea', { transparent: true, opacity: 0.55 }), A.x, A.y - 2.6, A.z1 + 0.8));
      P.add(box(15, 1.0, 9, MT.silver(), A.x, 1.7, tz));                                  // load cell platform
      P.add(box(10, 1.0, 1.4, mat('#a9b3bb', { metalness: 0.6 }), A.x, 0.9, tz));         // load cell bar
      const tr = new THREE.Group(); tr.position.set(A.x, 2.2, tz); P.add(tr);
      const gm = mat('#a7b0b8', { metalness: 0.55, roughness: 0.4 });
      tr.add(box(13, 0.3, 7, gm, 0, 0.15, 0), box(13, 2.8, 0.3, gm, 0, 1.4, -3.35), box(13, 2.8, 0.3, gm, 0, 1.4, 3.35), box(0.3, 2.8, 7, gm, -6.35, 1.4, 0), box(0.3, 2.8, 7, gm, 6.35, 1.4, 0));
      this.troughFeed = box(12.4, 1, 6.4, this.feedMat, 0, 0.3, 0); tr.add(this.troughFeed); this.troughFeed.visible = false;
      this.trough = { x: A.x, y: 2.5, z: tz };
      // damuhan at mga manok
      const grass = new THREE.Mesh(new THREE.PlaneGeometry(34, 22), mat('#6fae4b', { roughness: 0.95 })); grass.rotation.x = -Math.PI / 2; grass.position.set(A.x, 0.05, 15); grass.receiveShadow = true; P.add(grass);
      this.hens = [];
      [[-39, 13, 0.9, '#f4f0e6'], [-17, 12, -0.9, '#a5582b'], [-34, 21, 0.4, '#f4f0e6'], [-21, 21, -0.5, '#7a3f1d']].forEach(([x, z, r, c], i) => { const h = makeHen(c); h.g.position.set(x, 0, z); h.g.rotation.y = Math.atan2(A.x - x, tz - z); h.phase = i * 1.7; P.add(h.g); this.hens.push(h); });
      // mga butil na nahuhulog
      const pg = new THREE.IcosahedronGeometry(0.28, 0);
      this.grains = new THREE.InstancedMesh(pg, this.feedMat, 160); this.grains.count = 0; this.grains.frustumCulled = false; P.add(this.grains);
      this.gp = []; this._lastDisp = null;
    } else if (this.load === 'brake') {
      const x = -22, z = -2;
      P.add(box(22, 1.2, 14, MT.wood(), x + 2, 0.6, z));
      P.add(box(1, 6, 6, MT.silver(), x + 5.2, 3.6, z));                                     // bracket
      const disc = this.disc = new THREE.Group(); disc.position.set(x + 9.2, 3.05, z); P.add(disc);
      const d = cyl(4.2, 4.2, 0.6, mat('#9ea4ab', { metalness: 0.7, roughness: 0.3 }), 32); d.rotation.z = Math.PI / 2; disc.add(d);
      for (let i = 0; i < 6; i++) { const hl = cyl(0.35, 0.35, 0.7, MT.dark(), 8); hl.rotation.z = Math.PI / 2; const a = i * TAU / 6; hl.position.set(0, Math.cos(a) * 2.6, Math.sin(a) * 2.6); disc.add(hl); }
      disc.add(box(0.7, 1.4, 0.5, mat('#f39c12'), 0, 3.4, 0));
      const cal = this.caliper = new THREE.Group(); cal.position.set(x + 9.2, 6.7, z); P.add(cal);
      cal.add(box(2.2, 1.6, 2.6, mat('#c0392b'), 0, 0, 0)); P.add(box(1, 6, 1, MT.silver(), x + 9.2, 4.0, z - 3.0)); P.add(box(1, 1, 4, MT.silver(), x + 9.2, 7.0, z - 1.5));
      this.dyno = { x, z };
    }
  }

  /* ---------- buuin ang buong mesa para sa isang misyon ---------- */
  build(M, parts, wires, env) {
    this.root.clear(); this.parts.clear(); this.pickables = []; this.wireMeshes = [];
    this.env = env || {}; this.buildProps(this.env);
    let fb = 0;
    for (const p of parts) {
      const builder = B[p.type]; if (!builder) continue;
      const m = builder(p); m.p = p;
      let L = LAYOUT[p.id];
      if (!L || (p.type === 'motor')) L = L || [0, 0, 0, 1];
      if (!LAYOUT[p.id] && p.type !== 'motor') { const f = FALLBACK[fb++ % FALLBACK.length]; L = [f[0], f[1], 0, SMALL.has(p.type) ? 1.7 : 1.4]; }
      if (p.at) L = [p.at[0], p.at[1], p.at[2] || 0, p.at[3] || L[3], p.at[4]];
      let [x, z, ry, sc = 1, y = 0] = L;
      if (p.type === 'motor') {
        if (this.load === 'auger') { x = AUGER.x; z = AUGER.z0 - 6.4; y = AUGER.y - 1.85; ry = -Math.PI / 2; sc = 1; }
        else if (this.load === 'brake') { x = this.dyno.x; z = this.dyno.z; y = 1.2; ry = 0; sc = 1; }
        else { x = -24; z = -6; y = 0; ry = 0; }
      }
      if (p.type === 'sonar' && this.load === 'auger') { x = AUGER.x; z = AUGER.z0 + 6; y = this.hop.ht + 0.65; m.g.rotation.x = 0; }
      if (p.type === 'psu' || p.type === 'bat12') sc = 1;
      m.g.position.set(x, y, z); m.g.rotation.y = ry; m.g.scale.setScalar(sc);
      m.g.userData.partId = p.id;
      m.g.traverse(o => { if (o.isMesh) { o.userData.partId = p.id; this.pickables.push(o); } });
      this.root.add(m.g);
      // label
      const lab = textSprite(labelOf(p), { size: 1.35 });
      const bb = new THREE.Box3().setFromObject(m.g);
      lab.position.set((bb.min.x + bb.max.x) / 2, bb.max.y + 1.6, (bb.min.z + bb.max.z) / 2);
      lab.visible = this.labelsOn; this.root.add(lab); m.label = lab;
      this.parts.set(p.id, m);
    }
    // perfboard sa ilalim ng maliliit na piyesa
    if (['q', 'd', 'rg', 'rp'].some(id => this.parts.has(id))) { const pb = box(15, 0.25, 11, mat('#c8a165', { roughness: 0.85 }), 4, 0.12, -6.5); this.root.add(pb); }
    this.setWires(parts, wires);
    this.markers = null; this.sel = null;
    if (!this.view) this.setView(this.load === 'brake' ? 'motor' : 'lahat', true);
  }
  partWorld(key) {
    const [id, t] = key.split('.'); const m = this.parts.get(id); if (!m) return null;
    let a = m.t[t]; if (!a && t === 'GND2') a = m.t.GND2 || m.t.GNDb; if (!a) return null;
    m.g.updateMatrixWorld(true);
    return new THREE.Vector3(...a).applyMatrix4(m.g.matrixWorld);
  }
  setLabels(on) { this.labelsOn = on; for (const m of this.parts.values()) if (m.label) m.label.visible = on; }

  /* ---------- mga wire ---------- */
  setWires(parts, wires) {
    for (const w of this.wireMeshes) { this.root.remove(w.g); w.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    this.wireMeshes = []; this.pickables = this.pickables.filter(o => o.userData.wire === undefined);
    const kindOf = key => { const [id, t] = key.split('.'); const p = parts.find(x => x.id === id); if (!p) return 'sig'; const d = PDEF[p.type].terms.find(x => x[0] === t); return (p.type === 'fuse' ? 'fuse' : d ? d[2] : 'sig'); };
    const PAL = ['#f2c12e', '#27ae60', '#2f6fd6', '#ef7d22', '#ecf0f1', '#9b59b6', '#16a3a3', '#e84393'];
    let pi = 0;
    wires.forEach((w, i) => {
      const a = this.partWorld(w.a), b = this.partWorld(w.b);
      if (!a || !b) { this.wireMeshes.push({ g: new THREE.Group(), i }); return; }
      const ka = kindOf(w.a), kb = kindOf(w.b), thick = w.gauge === 'thick';
      let color = ka === 'neg' || kb === 'neg' ? '#202124' : ka === 'pos' || kb === 'pos' || ka === 'fuse' || kb === 'fuse' ? '#d63031' : thick ? '#ecf0f1' : PAL[pi++ % PAL.length];
      if (w.color) color = w.color;
      const d = a.distanceTo(b), lift = Math.min(9, 1.4 + d * 0.22);
      const up = new THREE.Vector3(0, 1, 0);
      const pts = [a, a.clone().addScaledVector(up, 1.3), a.clone().lerp(b, 0.5).addScaledVector(up, lift), b.clone().addScaledVector(up, 1.3), b];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const g = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color, roughness: thick ? 0.45 : 0.55, emissive: '#000000' });
      const r = thick ? 0.26 : 0.12;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(16, Math.round(d * 1.2)), r, thick ? 8 : 6, false), m);
      tube.castShadow = true; tube.userData.wire = i; g.add(tube);
      for (const p of [a, b]) { const tip = sphere(r * 1.25, mat(thick ? '#b8bcc2' : '#333'), p.x, p.y, p.z, 8); tip.userData.wire = i; g.add(tip); }
      this.root.add(g);
      this.pickables.push(tube);
      this.wireMeshes.push({ g, m, tube, i, color, curve, thick, base: new THREE.Color(color) });
    });
  }
  showBroken(broken) {
    for (const w of this.wireMeshes) {
      if (!w.tube || w.broken === broken.has(w.i)) continue;
      w.broken = broken.has(w.i);
      if (w.broken) { const geo = new THREE.TubeGeometry(w.curve, 32, w.thick ? 0.26 : 0.12, 6, false); const n = geo.index.count; geo.setDrawRange(0, Math.floor(n * 0.45)); w.tube.geometry.dispose(); w.tube.geometry = geo; w.m.color.set('#3b2a1a'); }
    }
  }

  /* ---------- pagpili ---------- */
  pick(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    this._v.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this._ray.setFromCamera(this._v, this.camera);
    const hits = this._ray.intersectObjects(this.pickables, false);
    for (const h of hits) {
      if (h.object.userData.wire !== undefined) return { wire: h.object.userData.wire };
      if (h.object.userData.partId) return { part: h.object.userData.partId };
    }
    return null;
  }
  select(id, termKeys = null, pending = null) {
    if (this.markers) { this.root.remove(this.markers); this.markers = null; }
    this.sel = id;
    for (const [pid, m] of this.parts) if (m.label) m.label.material.opacity = id && pid !== id ? 0.45 : 1;
    if (!id) return;
    const m = this.parts.get(id); if (!m) return;
    const G = this.markers = new THREE.Group();
    const p = m.p, terms = PDEF[p.type].terms;
    for (const [k, lab, kind] of terms) {
      if (termKeys && !termKeys.includes(k)) continue;
      const pos = this.partWorld(id + '.' + k); if (!pos) continue;
      const col = kind === 'pos' ? '#ff5252' : kind === 'neg' ? '#455a64' : kind === 'mot' ? '#ffb142' : '#33d9b2';
      const s = sphere(0.32, new THREE.MeshBasicMaterial({ color: pending === id + '.' + k ? '#ffffff' : col }), pos.x, pos.y + 0.1, pos.z, 10); G.add(s);
      const tl = textSprite(lab.replace(/ \(.*\)/, ''), { size: 0.75, bg: 'rgba(20,32,26,0.88)', fg: '#ffffff', weight: 600 }); tl.position.set(pos.x, pos.y + 1.0, pos.z); G.add(tl);
    }
    this.root.add(G);
  }
  selectWire(i) { for (const w of this.wireMeshes) if (w.m) { w.m.emissive.set(w.i === i ? '#3fd0ff' : '#000000'); w.m.emissiveIntensity = w.i === i ? 0.7 : 1; } this.selWire = i; }

  /* ---------- kamera ---------- */
  setView(name, instant) {
    const V = {
      lahat: [[4, 66, 84], [0, 2, -2]],
      elec: [[16, 36, 40], [14, 1, -2]],
      pakain: [[-52, 34, 46], [-27, 6, 2]],
      motor: [[-30, 24, 30], [-16, 3, -2]],
      taas: [[2, 105, 6], [0, 0, -1]],
    };
    const v = V[name] || V.lahat; this.view = name;
    const to = { p: new THREE.Vector3(...v[0]), t: new THREE.Vector3(...v[1]) };
    if (instant) { this.camera.position.copy(to.p); this.controls.target.copy(to.t); this.controls.update(); this.anim = null; return; }
    this.anim = { from: { p: this.camera.position.clone(), t: this.controls.target.clone() }, to, k: 0 };
  }
  resize() {
    const r = this.canvas.parentElement ? this.canvas.parentElement.getBoundingClientRect() : { width: 400, height: 300 };
    const w = Math.max(50, r.width), h = Math.max(50, r.height);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 55 : 42; this.camera.updateProjectionMatrix();
  }

  /* ---------- epekto: usok, kislap ---------- */
  initFX() {
    const smokeTex = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    this.smoke = []; this.sparks = [];
    for (let i = 0; i < 70; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: '#777', transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; this.fx.add(s); this.smoke.push({ s, life: 0 }); }
    for (let i = 0; i < 50; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: '#ffd54a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; this.fx.add(s); this.sparks.push({ s, life: 0, v: new THREE.Vector3() }); }
    this.emitters = [];
  }
  puff(pos, dark = 0.45, n = 1) {
    for (let k = 0; k < n; k++) {
      const p = this.smoke.find(x => x.life <= 0); if (!p) return;
      p.life = 1; p.s.visible = true; p.s.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8));
      p.s.material.color.setScalar(dark); p.vy = 2.5 + Math.random() * 2; p.size = 1 + Math.random() * 0.8;
    }
  }
  burst(pos, n = 26) {
    for (let k = 0; k < n; k++) {
      const p = this.sparks.find(x => x.life <= 0); if (!p) return;
      p.life = 0.5 + Math.random() * 0.4; p.s.visible = true; p.s.position.copy(pos);
      p.v.set((Math.random() - 0.5) * 22, 6 + Math.random() * 14, (Math.random() - 0.5) * 22); p.s.scale.setScalar(0.5);
    }
  }
  smokeAt(target, secs = 8, dark = 0.35) { this.emitters.push({ target, left: secs, dark, acc: 0 }); }
  posOf(target) {
    if (typeof target === 'string') { const m = this.parts.get(target); if (!m) return null; const bb = new THREE.Box3().setFromObject(m.g); return new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2); }
    if (typeof target === 'number') { const w = this.wireMeshes.find(x => x.i === target); return w && w.curve ? w.curve.getPoint(0.5) : null; }
    return target;
  }
  onWorldEvent(type, a) {
    if (type === 'dead' || type === 'fuse') { const pos = this.posOf(a); if (pos) { this.burst(pos); this.smokeAt(a, 10, 0.25); } }
    if (type === 'melt') { const pos = this.posOf(a); if (pos) { this.burst(pos, 14); this.smokeAt(a, 8, 0.3); } }
    if (type === 'pindead') { const u = [...this.parts.values()].find(m => m.p.type === 'uno'); if (u) { const pos = this.partWorld(u.p.id + '.D' + a) || this.posOf(u.p.id); if (pos) { this.burst(pos, 12); this.smokeAt(pos.clone(), 6, 0.3); } } }
  }

  /* ---------- bawat frame ---------- */
  frame(w, dt) {
    this.t += dt;
    if (this.anim) {
      const A = this.anim; A.k = Math.min(1, A.k + dt / 0.7); const e = A.k < 0.5 ? 2 * A.k * A.k : 1 - Math.pow(-2 * A.k + 2, 2) / 2;
      this.camera.position.lerpVectors(A.from.p, A.to.p, e); this.controls.target.lerpVectors(A.from.t, A.to.t, e); if (A.k >= 1) this.anim = null;
    }
    this.controls.update();
    if (w) this.animate(w, dt);
    // usok at kislap
    for (const em of this.emitters) { em.left -= dt; em.acc += dt; const pos = this.posOf(em.target); if (pos && em.acc > 0.12) { em.acc = 0; this.puff(pos, em.dark); } }
    this.emitters = this.emitters.filter(e => e.left > 0);
    for (const p of this.smoke) if (p.life > 0) { p.life -= dt * 0.45; p.s.position.y += p.vy * dt; p.s.position.x += Math.sin(this.t + p.vy) * dt * 0.6; const sc = p.size * (1 + (1 - p.life) * 4); p.s.scale.set(sc, sc, 1); p.s.material.opacity = Math.max(0, p.life) * 0.55; if (p.life <= 0) p.s.visible = false; }
    for (const p of this.sparks) if (p.life > 0) { p.life -= dt; p.v.y -= 40 * dt; p.s.position.addScaledVector(p.v, dt); p.s.material.opacity = Math.min(1, p.life * 3); if (p.life <= 0) p.s.visible = false; }
    this.renderer.render(this.scene, this.camera);
  }
  animate(w, dt) {
    const hot = (T, base = 45, span = 80) => Math.max(0, Math.min(1, (T - base) / span));
    const glow = (m, k) => { if (!m) return; m.emissive = m.emissive || new THREE.Color(); m.emissive.setRGB(k * 1.0, k * 0.28, 0); m.emissiveIntensity = 1; };
    // langit ayon sa oras (para sa manukan)
    const tod = w.timeOfDay() / 3600, day = tod > 5.8 && tod < 18.3;
    const sunK = Math.max(0, Math.sin((tod - 6) / 12 * Math.PI));
    this.skyMat.color.set(day ? new THREE.Color('#ffcf8a').lerp(new THREE.Color('#8fd3ff'), Math.min(1, sunK * 2)) : new THREE.Color('#1d2a4a'));
    this.sunDisc.material.color.set(day ? '#fff3b0' : '#e8ecff'); this.sunDisc.position.y = 30 + (day ? sunK : 0.6) * 24;
    if (this.env.farm) { this.sun.intensity = 0.5 + 1.7 * sunK; this.hemi.intensity = 0.55 + 0.7 * (day ? 1 : 0.2); this.scene.background.set(day ? '#cfe3e8' : '#3a4660'); }
    for (const [id, m] of this.parts) {
      const p = m.p, dead = w.dead[id];
      if (p.type === 'motor') {
        const th = w.m.th * TAU;
        if (m.shaft) m.shaft.rotation.x = th;
        if (this.screw) this.screw.rotation.z = -th;
        if (this.disc) this.disc.rotation.x = th;
        const run = Math.abs(w.meters.rpm) > 1;
        m.g.position.y += run ? (Math.sin(this.t * 90) * 0.012) : 0;
        glow(m.body.material = m.body.material.isShared ? m.body.material : m.body.material.clone(), hot(w.m.T, 55, 90));
        m.body.material.isShared = true;
        if (dead && !m.burnt) { m.burnt = true; m.body.material.color.set('#4a3a2a'); }
        if (w.m.T > 100 && Math.random() < dt * 3) this.puff(this.posOf(id), 0.55);
      }
      if (p.type === 'uno') {
        const on = w.mcu.state === 'on' || w.mcu.state === 'boot';
        m.leds.on.emissiveIntensity = (w.meters.v5 > 3 || on) && !w.unoDead ? 2.2 : 0;
        const p13 = w.pins[13]; m.leds.L.emissiveIntensity = on && p13 && p13.mode === 1 && p13.lvl ? 2 : (w.mcu.state === 'boot' && Math.floor(this.t * 8) % 2 ? 2 : 0);
        m.leds.tx.emissiveIntensity = this.txBlink > 0 ? 2 : 0; this.txBlink = Math.max(0, (this.txBlink || 0) - dt);
        if (w.unoDead && !m.burnt) { m.burnt = true; m.chip && m.chip.material && (m.chip.material = mat('#3a2a1a')); }
      }
      if (m.body && (p.type === 'mosfet' || p.type === 'npn' || p.type === 'diode' || p.type === 'res' || p.type === 'l298n' || p.type === 'buzzer')) {
        if (!m.ownMat) { m.body.material = m.body.material.clone(); m.ownMat = true; }
        glow(m.body.material, hot(w.temp[id] ?? 30, 50, 90));
        if (dead && !m.burnt) { m.burnt = true; m.body.material.color.set('#3a2a1a'); }
      }
      if (p.type === 'l298n') { m.jumper.visible = !!p.jumperENA; m.pled.emissiveIntensity = (w.meters.vin > 0 || true) && Math.abs(w.quantity('vs:' + id) || 0) > 6 ? 2 : 0; }
      if (p.type === 'fuse' && w.blown.has(id) && !m.burnt) { m.burnt = true; m.blade.material = mat('#2b2b2b'); }
      if (p.type === 'button') m.cap.position.y = w.btn[id] ? 0.38 : 0.55;
      if (p.type === 'buzzer' && w.buzz) { const s = 1 + Math.sin(this.t * 40) * 0.04; m.body.scale.set(s, 1, s); } else if (p.type === 'buzzer') m.body.scale.set(1, 1, 1);
      if (p.type === 'lcd') drawLCD(m.tex, w.lcd);
      if (p.type === 'psu') drawPSU(m.disp, p, w);
    }
    // mga wire: init
    for (const wm of this.wireMeshes) {
      if (!wm.m || wm.i === this.selWire) continue;
      const T = w.wireT[wm.i] ?? 30; const k = hot(T, 50, 90);
      wm.m.emissive.setRGB(k, k * 0.3, 0);
      if (T > 105 && Math.random() < dt * 4) { const pos = wm.curve.getPoint(0.5); this.puff(pos, 0.6); }
    }
    this.showBroken(w.broken);
    // feeder
    if (this.load === 'auger') {
      const H = this.hop, lvl = Math.max(0, Math.min(1, w.feed.hopper / 12000));
      if (Math.abs(lvl - this._hopLevel) > 0.004) {
        this._hopLevel = lvl;
        const h = Math.max(0.01, (H.ht - H.hb) * Math.sqrt(lvl)), rt = H.rBot + (H.rTop - H.rBot) * (h / (H.ht - H.hb)) - 0.25;
        this.hopFeed.geometry.dispose(); this.hopFeed.geometry = new THREE.CylinderGeometry(Math.max(0.3, rt), H.rBot - 0.25, h, 4);
        this.hopFeed.position.set(AUGER.x, H.hb + h / 2, H.hz); this.hopFeed.visible = lvl > 0.002;
      }
      const tr = Math.max(0, Math.min(1, w.feed.trough / 4000));
      this.troughFeed.visible = tr > 0.001; this.troughFeed.scale.y = Math.max(0.05, tr * 2.4); this.troughFeed.position.y = 0.3 + this.troughFeed.scale.y / 2;
      // butil na nahuhulog mula sa labasan
      const disp = w.feed.dispensed; if (this._lastDisp === null) this._lastDisp = disp;
      let flow = Math.max(0, disp - this._lastDisp); this._lastDisp = disp;
      this._grainAcc = (this._grainAcc || 0) + Math.min(flow, 40) * 0.9;
      while (this._grainAcc >= 1 && this.gp.length < 160) { this._grainAcc -= 1; this.gp.push({ x: AUGER.x + (Math.random() - 0.5) * 1.6, y: AUGER.y - 2.4, z: AUGER.z1 + 0.8 + (Math.random() - 0.5) * 1.6, vy: -Math.random() * 3 }); }
      if (this._grainAcc > 5) this._grainAcc = 5;
      const M4 = new THREE.Matrix4(), floorY = this.trough.y + this.troughFeed.scale.y + 0.2;
      this.gp = this.gp.filter(g => { g.vy -= 60 * dt; g.y += g.vy * dt; g.z += dt * 6; return g.y > floorY; });
      this.gp.forEach((g, i) => { M4.makeTranslation(g.x, g.y, g.z); this.grains.setMatrixAt(i, M4); });
      this.grains.count = this.gp.length; this.grains.instanceMatrix.needsUpdate = true;
      // mga manok: tumutuka kapag may pakain
      const eat = w.feed.trough > 3;
      for (const h of this.hens) {
        const ph = this.t * (eat ? 7 : 1.3) + h.phase;
        h.neck.rotation.x = eat ? 0.25 + Math.max(0, Math.sin(ph)) * 0.9 : Math.sin(ph) * 0.12;
        h.g.position.y = Math.abs(Math.sin(ph * 0.5)) * (eat ? 0 : 0.15);
      }
      // ilaw ng manukan sa gabi
    }
    if (this.load === 'brake' && this.caliper) this.caliper.position.y = 6.7 - Math.min(1, (w.env.brake || 0) / 5) * 0.5;
  }
  pulseTX() { this.txBlink = 0.06; }
  dispose() { this.controls.dispose(); this.renderer.dispose(); try { this.renderer.forceContextLoss(); } catch (e) { /* wala */ } }
}

/* ---------------- maliliit na larawan ng piyesa (para sa Garahe) ---------------- */
B.wire = () => {
  const g = new THREE.Group();
  const mk = (r, color, z) => {
    class Arc extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { return o.set(-5 + t * 10, Math.sin(t * Math.PI) * 2.2, z + Math.sin(t * TAU) * 0.8); } }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new Arc(), 40, r, 10, false), mat(color, { roughness: 0.5 })));
    for (const x of [-5, 5]) { const tip = cyl(r * 0.55, r * 0.55, 0.9, MT.silver(), 8, x + Math.sign(x) * 0.4, 0, z); tip.rotation.z = Math.PI / 2; g.add(tip); }
  };
  mk(0.16, '#2f6fd6', -1.6); mk(0.42, '#d63031', 1.6);
  return { g, t: {} };
};
export function partThumbs(parts, size = 200, keyOf = p => p.type) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(size, size, false); R.setClearColor(0x000000, 0);
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  const S = new THREE.Scene();
  S.add(new THREE.HemisphereLight('#fff8ec', '#6d6250', 1.5));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.4); sun.position.set(25, 50, 35); S.add(sun);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 800), out = {};
  const dir = new THREE.Vector3(0.7, 0.9, 1.15).normalize(), sph = new THREE.Sphere();
  try {
    for (const p of parts) {
      const b = B[p.type]; if (!b) continue;
      const m = b(p); S.add(m.g); m.g.updateMatrixWorld(true);
      new THREE.Box3().setFromObject(m.g).getBoundingSphere(sph);
      const dist = sph.radius / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * 1.04;
      cam.position.copy(sph.center).addScaledVector(dir, dist); cam.near = dist / 40; cam.far = dist * 4; cam.updateProjectionMatrix(); cam.lookAt(sph.center);
      R.render(S, cam);
      out[keyOf(p)] = canvas.toDataURL('image/png');
      S.remove(m.g);
    }
  } finally { R.dispose(); try { R.forceContextLoss(); } catch (e) { /* wala */ } }
  return out;
}

/* ---------------- manok ---------------- */
function makeHen(color) {
  const g = new THREE.Group();
  const body = sphere(2.1, mat(color, { roughness: 0.9 }), 0, 3.4, 0, 16); body.scale.set(1, 0.85, 1.25); g.add(body);
  const tail = cyl(0.1, 1.3, 2.2, mat(color, { roughness: 0.9 }), 8, 0, 4.6, -2.4); tail.rotation.x = -0.7; g.add(tail);
  for (const s of [-1, 1]) { const wing = sphere(1.2, mat(color, { roughness: 0.9 }), s * 1.75, 3.5, -0.2, 10); wing.scale.set(0.35, 0.8, 1.2); g.add(wing); }
  for (const s of [-0.7, 0.7]) { g.add(cyl(0.12, 0.12, 1.8, mat('#f0a830'), 6, s, 0.9, 0.2)); g.add(box(0.9, 0.1, 0.8, mat('#f0a830'), s, 0.05, 0.5)); }
  const neck = new THREE.Group(); neck.position.set(0, 4.5, 1.8); g.add(neck);
  neck.add(sphere(1.0, mat(color, { roughness: 0.9 }), 0, 1.1, 0.4, 12));
  const beak = cyl(0, 0.3, 0.8, mat('#f0a830'), 6, 0, 1.0, 1.5); beak.rotation.x = Math.PI / 2; neck.add(beak);
  for (let i = 0; i < 3; i++) neck.add(sphere(0.28, mat('#d7263d'), 0, 2.15 - i * 0.05, 0.1 + i * 0.35, 8));
  neck.add(sphere(0.25, mat('#d7263d'), 0, 0.45, 1.15, 8));
  for (const s of [-0.62, 0.62]) neck.add(sphere(0.13, mat('#111'), s, 1.35, 0.9, 6));
  return { g, neck };
}

/* ---------------- LCD at PSU display ---------------- */
function drawLCD(tex, lcd) {
  const key = (lcd.on ? 1 : 0) + (lcd.bl ? 'b' : '') + lcd.lines.join('|');
  if (tex.userData.key === key) return; tex.userData.key = key;
  const { ctx: c } = tex.userData, W = 512, H = 128;
  c.fillStyle = lcd.on ? (lcd.bl !== false ? '#2f7de1' : '#1b3f73') : '#0d2244'; c.fillRect(0, 0, W, H);
  if (!lcd.on) { tex.needsUpdate = true; return; }
  c.font = 'bold 46px ui-monospace, Menlo, Consolas, monospace'; c.fillStyle = '#e9f3ff'; c.textBaseline = 'top';
  for (let r = 0; r < 2; r++) { const s = (lcd.lines[r] || '').padEnd(16).slice(0, 16); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(8 + i * 31, 8 + r * 58, 28, 52); c.fillStyle = '#eef6ff'; c.fillText(s[i], 10 + i * 31, 12 + r * 58); } }
  tex.needsUpdate = true;
}
function drawPSU(tex, p, w) {
  const v = p.on === false ? 0 : (p.volts ?? 12), i = Math.abs(w.meters.i);
  const key = v.toFixed(1) + '|' + i.toFixed(2); if (tex.userData.key === key) return; tex.userData.key = key;
  const { ctx: c } = tex.userData; c.fillStyle = '#0e1512'; c.fillRect(0, 0, 256, 128);
  c.font = 'bold 50px ui-monospace, Menlo, Consolas, monospace'; c.fillStyle = '#5dff8a'; c.fillText(v.toFixed(1).padStart(4) + 'V', 14, 56);
  c.fillStyle = '#ff6b5d'; c.fillText(i.toFixed(2) + 'A', 14, 114);
  tex.needsUpdate = true;
}
function labelOf(p) {
  const n = { uno: 'Arduino Uno', bat12: 'Baterya 12V', bat9: 'Baterya 9V', psu: 'Power Supply', fuse: 'Fuse ' + (p.amps || 3) + 'A', motor: 'Motor 12V', l298n: 'L298N', acs712: 'ACS712', rtc: 'RTC', lcd: 'LCD', hx711: 'HX711', sonar: 'HC-SR04', button: 'Button', buzzer: 'Buzzer', bus: 'Bus', capE: 'Capacitor', capC: 'Capacitor' }[p.type];
  if (n) return n;
  if (p.type === 'res') return (p.ohms >= 1000 ? p.ohms / 1000 + 'kΩ' : p.ohms + 'Ω');
  if (p.type === 'diode') return 'Diode';
  return p.model || p.type;
}
