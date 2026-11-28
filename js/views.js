// Vistas 2D que dependen del contador: hero (SVG), estado en texto, tabla de verdad y diagrama de tiempos.
import { signals, lightFor, LIGHT_LABEL } from './state.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
};

// ── Hero 2D ──────────────────────────────────────────────────────────
export function applyHero(count) {
  const light = lightFor(count);
  document.querySelectorAll('#hero-2d .lamp').forEach((l) => l.classList.toggle('is-on', l.dataset.light === light));
  const t = document.getElementById('hero-2d-title');
  if (t) t.textContent = `Semáforo: la luz ${LIGHT_LABEL[light].toLowerCase()} está encendida`;
  document.querySelectorAll('[data-readout-light]').forEach((n) => { n.textContent = LIGHT_LABEL[light]; n.dataset.light = light; });
  document.querySelectorAll('[data-readout-count]').forEach((n) => { n.textContent = count; });
  const h3d = document.getElementById('hero-3d');
  if (h3d) h3d.setAttribute('aria-label', `Semáforo en 3D. Luz ${LIGHT_LABEL[light].toLowerCase()} encendida, cuenta ${count}.`);
}

// ── Estado en texto del simulador ────────────────────────────────────
export function applyStatus(count, clock) {
  const s = signals(count);
  const set = (k, v) => { const n = document.querySelector(`[data-status="${k}"]`); if (n) n.textContent = v; };
  set('count', `${count} (salida Q${count} en 1)`);
  for (const name of ['rojo', 'amarillo', 'verde']) set(name, s[name] ? 'Encendido' : 'Apagado');
  if (clock !== undefined) set('clock', clock ? 'Alto (1)' : 'Bajo (0)');
}

// ── Tabla de verdad ──────────────────────────────────────────────────
export function buildTruthTable(tbody, onPick) {
  tbody.replaceChildren();
  for (let n = 0; n < 10; n++) {
    const s = signals(n);
    const light = lightFor(n);
    const tr = document.createElement('tr');
    tr.dataset.count = n;
    tr.dataset.light = light;
    tr.tabIndex = 0;
    tr.setAttribute('aria-label', `Cuenta ${n}: luz ${LIGHT_LABEL[light].toLowerCase()}`);
    const cells = [n, `Q${n}`, s.A, s.B, s.C, s.D, s.N, s.amarillo];
    cells.forEach((v, i) => {
      const td = document.createElement(i === 0 ? 'th' : 'td');
      if (i === 0) td.scope = 'row';
      td.textContent = v;
      if (i >= 2) td.dataset.bit = v;
      tr.appendChild(td);
    });
    const tdL = document.createElement('td');
    tdL.innerHTML = `<span class="pill pill--${light}">${LIGHT_LABEL[light]}</span>`;
    tr.appendChild(tdL);
    const pick = () => onPick?.(n);
    tr.addEventListener('click', pick);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    tbody.appendChild(tr);
  }
}

export function applyTruthTable(tbody, count) {
  tbody.querySelectorAll('tr').forEach((tr) => {
    const cur = Number(tr.dataset.count) === count;
    tr.classList.toggle('is-current', cur);
    if (cur) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
  });
}

// ── Diagrama de tiempos ──────────────────────────────────────────────
// Ganchos para anim.js: .timing-trace (trazos, uno por señal, data-signal), #timing-cursor.
export const TIMING = { labelW: 110, period: 84, rowH: 34, amp: 20, top: 30 };

export function buildTiming(svg) {
  const { labelW, period, rowH, amp, top } = TIMING;
  const rows = [
    { key: 'clk', label: 'CLK (555)' },
    ...Array.from({ length: 10 }, (_, i) => ({ key: `q${i}`, label: `Q${i}` })),
    { key: 'rojo', label: 'ROJO', light: 'rojo' },
    { key: 'verde', label: 'VERDE', light: 'verde' },
    { key: 'amarillo', label: 'AMARILLO', light: 'amarillo' },
  ];
  const W = labelW + period * 10 + 20;
  const H = top + rows.length * rowH + 20;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', W);
  [...svg.children].forEach((c) => { if (c.tagName !== 'title' && c.tagName !== 'desc') c.remove(); });

  const grid = el('g', { class: 'timing-grid' }, svg);
  for (let n = 0; n <= 10; n++) {
    const x = labelW + n * period;
    el('line', { x1: x, y1: top - 10, x2: x, y2: H - 14 }, grid);
    if (n < 10) {
      const t = el('text', { x: x + period / 2, y: top - 14, 'text-anchor': 'middle', class: 'timing-tick' }, grid);
      t.textContent = `${n} s`;
    }
  }

  rows.forEach((r, idx) => {
    const yBase = top + idx * rowH + rowH - 8;
    const yHigh = yBase - amp;
    const lab = el('text', { x: 8, y: yBase - 4, class: 'timing-label' }, svg);
    lab.textContent = r.label;
    let d = '';
    if (r.key === 'clk') {
      // Flanco de subida al inicio de cada segundo, medio periodo en alto.
      d = `M${labelW} ${yBase}`;
      for (let n = 0; n < 10; n++) {
        const x0 = labelW + n * period;
        d += ` V ${yHigh} H ${x0 + period / 2} V ${yBase} H ${x0 + period}`;
      }
    } else {
      const val = (n) => {
        const s = signals(n);
        return r.key.startsWith('q') ? s.q[Number(r.key.slice(1))] : s[r.key];
      };
      let y = val(0) ? yHigh : yBase;
      d = `M${labelW} ${y}`;
      for (let n = 0; n < 10; n++) {
        const ny = val(n) ? yHigh : yBase;
        if (ny !== y) { d += ` V ${ny}`; y = ny; }
        d += ` H ${labelW + (n + 1) * period}`;
      }
    }
    el('path', { d, class: 'timing-trace', 'data-signal': r.key, 'data-light': r.light || '', fill: 'none' }, svg);
  });

  el('line', { id: 'timing-cursor', class: 'timing-cursor', x1: labelW, x2: labelW, y1: top - 10, y2: H - 14 }, svg);
  return svg;
}

export function applyTiming(svg, count) {
  const x = TIMING.labelW + (count + 0.5) * TIMING.period;
  const c = svg.querySelector('#timing-cursor');
  if (c) { c.setAttribute('x1', x); c.setAttribute('x2', x); }
}
