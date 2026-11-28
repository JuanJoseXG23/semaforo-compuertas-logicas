// Protoboard 2D en SVG, generada desde board-data.js.
// Todo se dibuja una vez; showStep(n) solo cambia clases:
//   .is-future (oculto), .is-new (llega en este paso), .is-done (de pasos anteriores).
// Ganchos para anim.js: .board-wire[data-step] (trazado DrawSVG), .board-part[data-step].
import { BOARD, ROW_Y, holeXY, chipPins, COMPONENTS, WIRES, STEPS } from './board-data.js';

const NS = 'http://www.w3.org/2000/svg';
const U = 10; // píxeles por unidad
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
};
const P = (hole) => { const { x, y } = holeXY(hole); return { x: x * U, y: y * U }; };

function wirePath(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const lift = Math.min(40, 6 + len * 0.18);
  // Curva hacia arriba (en la vista) para que se distingan los cables.
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - lift;
  return `M${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
}

export function drawBoard(svg) {
  [...svg.children].forEach((c) => { if (c.tagName !== 'title' && c.tagName !== 'desc') c.remove(); });
  const W = (BOARD.width) * U, H = (BOARD.height + 1) * U;
  svg.setAttribute('viewBox', `0 ${-1.2 * U} ${W} ${H + 1.4 * U}`);

  const defs = el('defs', {}, svg);
  const pat = el('pattern', { id: 'hole', width: U, height: U, patternUnits: 'userSpaceOnUse', x: -1.6, y: -1.6 }, defs);
  el('rect', { x: 0, y: 0, width: 3.2, height: 3.2, rx: 0.6, class: 'bb-hole' }, pat);

  const base = el('g', { class: 'bb' }, svg);
  el('rect', { x: 2, y: -0.9 * U, width: W - 4, height: H + 0.6 * U, rx: 10, class: 'bb-body' }, base);
  // Canal central
  el('rect', { x: 0.5 * U, y: 7.6 * U, width: (BOARD.cols + 0.5) * U, height: 0.8 * U, class: 'bb-gap' }, base);
  // Huecos (filas a–j y rieles)
  for (const [row, y] of Object.entries(ROW_Y)) {
    el('rect', {
      x: U - 1.6, y: y * U - 1.6, width: (BOARD.cols - 1) * U + 3.2, height: 3.2, fill: 'url(#hole)',
    }, base);
    if (!row.startsWith('t') && !row.startsWith('b')) {
      const t = el('text', { x: 0.25 * U, y: y * U + 2.6, class: 'bb-rowlabel' }, base);
      t.textContent = row;
    }
  }
  // Líneas de color de los rieles
  const rail = (y, cls) => el('line', { x1: U, x2: BOARD.cols * U, y1: y, y2: y, class: cls }, base);
  rail(-0.55 * U, 'bb-rail bb-rail--p'); rail(1.55 * U, 'bb-rail bb-rail--n');
  rail(14.45 * U, 'bb-rail bb-rail--n'); rail(16.55 * U, 'bb-rail bb-rail--p');
  [1, 10, 20, 30, 40, 50, 60].forEach((c) => {
    const t = el('text', { x: c * U, y: 2.35 * U, 'text-anchor': 'middle', class: 'bb-collabel' }, base);
    t.textContent = c;
  });
  const lbl = (x, y, s, cls) => { const t = el('text', { x, y, class: cls }, base); t.textContent = s; };
  lbl(0.2 * U, 0.35 * U, '+', 'bb-railsign bb-railsign--p'); lbl(0.2 * U, 1.35 * U, '−', 'bb-railsign bb-railsign--n');
  lbl(0.2 * U, 15.35 * U, '−', 'bb-railsign bb-railsign--n'); lbl(0.2 * U, 16.35 * U, '+', 'bb-railsign bb-railsign--p');

  const parts = el('g', { class: 'bb-parts' }, svg);
  const wires = el('g', { class: 'bb-wires' }, svg);

  for (const c of COMPONENTS) {
    const g = el('g', { class: `board-part board-part--${c.type}`, 'data-id': c.id, 'data-step': c.step }, parts);
    const title = el('title', {}, g);
    if (c.type === 'chip') {
      const pins = chipPins(c);
      const x0 = c.col * U - 4, w = (c.pins / 2 - 1) * U + 8;
      title.textContent = `${c.id}: ${c.label} (${c.name})`;
      pins.forEach((p) => { const { x, y } = P(p.hole); el('rect', { x: x - 1.5, y: y - 1.5, width: 3, height: 3, class: 'chip-pin' }, g); });
      el('rect', { x: x0, y: 7.15 * U, width: w, height: 1.7 * U, rx: 2, class: 'chip-body' }, g);
      el('path', { d: `M${x0} ${7.65 * U} a 4 4 0 0 1 0 ${0.7 * U}`, class: 'chip-notch' }, g);
      const t = el('text', { x: x0 + w / 2, y: 8.25 * U, 'text-anchor': 'middle', class: 'chip-label' }, g);
      t.textContent = c.label;
    } else if (c.type === 'resistor') {
      const a = P(c.from), b = P(c.to);
      title.textContent = `${c.id}: resistencia de ${c.value}`;
      el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'lead' }, g);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      const len = Math.min(16, Math.hypot(b.x - a.x, b.y - a.y) * 0.75);
      const body = el('g', { transform: `translate(${mx} ${my}) rotate(${ang})` }, g);
      el('rect', { x: -len / 2, y: -2.6, width: len, height: 5.2, rx: 2.2, class: 'res-body' }, body);
      c.bands.forEach((col, i) => el('rect', { x: -len / 2 + 2 + i * (len - 4) / 4, y: -2.6, width: 1.3, height: 5.2, fill: col }, body));
    } else if (c.type === 'capacitor') {
      const a = P(c.from), b = P(c.to);
      title.textContent = `${c.id}: condensador ${c.kind === 'electrolytic' ? 'electrolítico' : 'cerámico'} de ${c.value}`;
      el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'lead' }, g);
      const mx = (a.x + b.x) / 2 + 6, my = (a.y + b.y) / 2;
      if (c.kind === 'electrolytic') {
        el('circle', { cx: mx, cy: my, r: 6, class: 'cap-elec' }, g);
        const t = el('text', { x: mx, y: my - 7.5, 'text-anchor': 'middle', class: 'cap-sign' }, g); t.textContent = '+';
      } else {
        el('ellipse', { cx: mx, cy: my, rx: 4.5, ry: 3.5, class: 'cap-cer' }, g);
      }
    } else if (c.type === 'led') {
      const a = P(c.anode), k = P(c.cathode);
      title.textContent = `${c.id}: LED ${c.color} (ánodo en ${c.anode}, cátodo en ${c.cathode})`;
      el('line', { x1: a.x, y1: a.y, x2: (a.x + k.x) / 2, y2: a.y - 6, class: 'lead' }, g);
      el('line', { x1: k.x, y1: k.y, x2: (a.x + k.x) / 2, y2: a.y - 6, class: 'lead' }, g);
      el('circle', { cx: (a.x + k.x) / 2, cy: a.y - 8, r: 5.5, class: `led-body lamp--${c.color}`, 'data-light': c.color }, g);
    }
  }

  for (const w of WIRES) {
    const a = P(w.from), b = P(w.to);
    const g = el('g', { class: 'board-wire-g', 'data-step': w.step, 'data-id': w.id }, wires);
    el('title', {}, g).textContent = `${w.note} (${w.from} → ${w.to})`;
    el('path', { d: wirePath(a, b), class: 'board-wire', stroke: w.color, 'data-step': w.step, fill: 'none' }, g);
    el('circle', { cx: a.x, cy: a.y, r: 2, class: 'wire-end' }, g);
    el('circle', { cx: b.x, cy: b.y, r: 2, class: 'wire-end' }, g);
  }
  return svg;
}

export function showStep(svg, n) {
  svg.querySelectorAll('[data-step]').forEach((node) => {
    if (!node.matches('.board-part, .board-wire-g')) return;
    const s = Number(node.dataset.step);
    node.classList.toggle('is-future', s > n);
    node.classList.toggle('is-new', s === n);
    node.classList.toggle('is-done', s < n);
  });
  const t = svg.querySelector('title');
  const step = STEPS[n - 1];
  if (t && step) t.textContent = `Protoboard, paso ${n}: ${step.title}`;
}

/** Ilumina los LED del dibujo 2D según la luz actual (solo en el último paso). */
export function applyBoardLeds(svg, light, active) {
  svg.querySelectorAll('.led-body').forEach((l) => l.classList.toggle('is-on', active && l.dataset.light === light));
}
