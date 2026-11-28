// Esquema 2D del simulador. Lo dibuja una vez y luego solo cambia clases según el contador.
// Ganchos para las animaciones (anim.js):
//   #sim-clk            indicador del pulso del reloj (.is-high)
//   #sim-track          trazado por el que viaja el "1" del 4017 (MotionPath)
//   #sim-token          el "1" que viaja
//   .sim-q[data-q=i]    puntos de las salidas Q0–Q9 (.is-high)
//   .sim-gate[data-gate=A|B|C|D|N]  compuertas (.is-on y data-color = rojo|amarillo|verde)
//   .sim-wire[data-signal=…]        cables (.is-high)
//   .sim-led[data-light=…]          LED (.is-on)
import { signals, lightFor } from './state.js';

const NS = 'http://www.w3.org/2000/svg';
export const Q_Y = (i) => 90 + 40 * i;
export const TRACK_X = 410;

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
function text(parent, x, y, str, cls = '', anchor = 'start') {
  const t = el('text', { x, y, class: cls, 'text-anchor': anchor }, parent);
  t.textContent = str;
  return t;
}
const wire = (parent, d, signal) => el('path', { d, class: 'sim-wire', 'data-signal': signal, fill: 'none' }, parent);

function orGate(parent, x, cy, id, label) {
  const g = el('g', { class: 'sim-gate', 'data-gate': id, 'data-kind': 'or', transform: `translate(${x} ${cy})` }, parent);
  el('path', { d: 'M0 -26 Q 18 0 0 26 Q 40 26 62 0 Q 40 -26 0 -26 Z', class: 'sim-gate__body' }, g);
  text(g, 26, 5, 'OR', 'sim-gate__label', 'middle');
  text(g, 26, -32, label, 'sim-gate__tag', 'middle');
  return g;
}
function notGate(parent, x, cy, id) {
  const g = el('g', { class: 'sim-gate', 'data-gate': id, 'data-kind': 'not', transform: `translate(${x} ${cy})` }, parent);
  el('path', { d: 'M0 -22 L 40 0 L 0 22 Z', class: 'sim-gate__body' }, g);
  el('circle', { cx: 46, cy: 0, r: 6, class: 'sim-gate__body' }, g);
  text(g, 20, -30, 'NOT', 'sim-gate__tag', 'middle');
  return g;
}
function led(parent, x, y, light, label) {
  const g = el('g', { class: 'sim-led', 'data-light': light, transform: `translate(${x} ${y})` }, parent);
  el('circle', { r: 20, class: `sim-led__lamp lamp--${light}` }, g);
  text(g, 0, 42, label, 'sim-led__label', 'middle');
  const st = text(g, 0, 58, 'Apagado', 'sim-led__state', 'middle');
  st.setAttribute('data-led-state', light);
  return g;
}

export function drawSim(svg) {
  svg.replaceChildren(...[...svg.children].filter((c) => c.tagName === 'title' || c.tagName === 'desc'));
  const root = el('g', { class: 'sim-root' }, svg);

  // 555
  const g555 = el('g', { class: 'sim-chip', 'data-chip': '555' }, root);
  el('rect', { x: 30, y: 230, width: 130, height: 110, rx: 10 }, g555);
  text(g555, 95, 272, '555', 'sim-chip__name', 'middle');
  text(g555, 95, 296, 'Reloj 1 Hz', 'sim-chip__sub', 'middle');
  const clk = el('g', { id: 'sim-clk', class: 'sim-clk', transform: 'translate(95 318)' }, g555);
  el('path', { d: 'M-30 6 H -15 V -6 H 0 V 6 H 15 V -6 H 30', class: 'sim-clk__wave', fill: 'none' }, clk);
  wire(root, 'M160 285 H 250', 'clk');
  text(root, 205, 276, 'CLK', 'sim-pin', 'middle');

  // 4017
  const g4017 = el('g', { class: 'sim-chip', 'data-chip': '4017' }, root);
  el('rect', { x: 250, y: 60, width: 120, height: 440, rx: 10 }, g4017);
  text(g4017, 310, 270, '74HC', 'sim-chip__name', 'middle');
  text(g4017, 310, 296, '4017', 'sim-chip__name', 'middle');
  for (let i = 0; i < 10; i++) {
    const y = Q_Y(i);
    text(root, 360, y + 5, `Q${i}`, 'sim-pin', 'end');
    wire(root, `M370 ${y} H ${TRACK_X}`, `q${i}`);
    el('circle', { cx: TRACK_X, cy: y, r: 7, class: 'sim-q', 'data-q': i }, root);
  }
  el('path', { id: 'sim-track', d: `M${TRACK_X} ${Q_Y(0)} V ${Q_Y(9)}`, class: 'sim-track', fill: 'none' }, root);
  for (let i = 0; i < 5; i++) text(root, 425, Q_Y(i) + 5, 'sin conexión', 'sim-nc');
  const token = el('g', { id: 'sim-token', class: 'sim-token', transform: `translate(${TRACK_X} ${Q_Y(0)})` }, root);
  el('circle', { r: 13 }, token);
  text(token, 0, 5, '1', '', 'middle');

  // Cables Q5–Q9
  // Las OR van en cadena: A = Q5+Q6, B = A+Q7, C = B+Q8 = VERDE.
  wire(root, `M${TRACK_X} ${Q_Y(5)} H 450 V 300 H 470`, 'q5');
  wire(root, `M${TRACK_X} ${Q_Y(6)} H 450 V 320 H 470`, 'q6');
  wire(root, `M${TRACK_X} ${Q_Y(7)} H 450 V 360 H 570`, 'q7');
  wire(root, `M${TRACK_X} ${Q_Y(8)} H 450 V 400 H 670`, 'q8');
  wire(root, `M${TRACK_X} ${Q_Y(9)} H 940`, 'q9');
  wire(root, `M760 ${Q_Y(9)} V 212 H 780`, 'q9');

  orGate(root, 470, 310, 'A', 'Q5+Q6');
  wire(root, 'M532 310 H 550 V 340 H 570', 'A');
  orGate(root, 570, 350, 'B', '+Q7');
  wire(root, 'M632 350 H 650 V 380 H 670', 'B');
  orGate(root, 670, 390, 'C', '+Q8 = VERDE');
  wire(root, 'M732 390 H 920 V 350 H 940', 'C');
  wire(root, 'M750 390 V 188 H 780', 'C');
  orGate(root, 780, 200, 'D', 'VERDE+Q9');
  wire(root, 'M842 200 H 858', 'D');
  notGate(root, 858, 200, 'N');
  wire(root, 'M910 200 V 110 H 940', 'N');

  led(root, 960, 110, 'rojo', 'Rojo');
  led(root, 960, 350, 'verde', 'Verde');
  led(root, 960, Q_Y(9), 'amarillo', 'Amarillo');
  return svg;
}

/** Aplica el estado del contador al esquema (sin animación; anim.js añade la transición). */
export function applySim(svg, count, { moveToken = true } = {}) {
  const s = signals(count);
  const values = { clk: null, A: s.A, B: s.B, C: s.C, D: s.D, N: s.N };
  s.q.forEach((v, i) => { values[`q${i}`] = v; });

  svg.querySelectorAll('.sim-wire').forEach((w) => {
    const v = values[w.dataset.signal];
    if (v !== null && v !== undefined) w.classList.toggle('is-high', !!v);
  });
  svg.querySelectorAll('.sim-q').forEach((q) => q.classList.toggle('is-high', Number(q.dataset.q) === count));

  const light = lightFor(count);
  const gateColor = { A: 'verde', B: 'verde', C: 'verde', D: light === 'amarillo' ? 'amarillo' : 'verde', N: 'rojo' };
  svg.querySelectorAll('.sim-gate').forEach((g) => {
    const on = !!values[g.dataset.gate];
    g.classList.toggle('is-on', on);
    g.dataset.color = gateColor[g.dataset.gate];
  });
  for (const name of ['rojo', 'amarillo', 'verde']) {
    const on = !!s[name];
    svg.querySelector(`.sim-led[data-light="${name}"]`)?.classList.toggle('is-on', on);
    const st = svg.querySelector(`[data-led-state="${name}"]`);
    if (st) st.textContent = on ? 'Encendido' : 'Apagado';
  }
  if (moveToken) svg.querySelector('#sim-token')?.setAttribute('transform', `translate(${TRACK_X} ${Q_Y(count)})`);
}

export function applyClock(svg, level) {
  svg.querySelector('#sim-clk')?.classList.toggle('is-high', !!level);
  svg.querySelectorAll('.sim-wire[data-signal="clk"]').forEach((w) => w.classList.toggle('is-high', !!level));
}
