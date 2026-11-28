// Controlador de la guía de armado. Emite 'step' en `guide` con { step, prev, data }.
// board2d y board3d (y anim.js) escuchan este evento.
import { STEPS, WIRES, COMPONENTS, PARTS } from './board-data.js';

class Guide extends EventTarget {
  constructor() { super(); this.step = 1; this.total = STEPS.length; }
  go(n) {
    const next = Math.min(this.total, Math.max(1, n));
    if (next === this.step && this._started) return;
    const prev = this._started ? this.step : 0;
    this._started = true;
    this.step = next;
    this.dispatchEvent(new CustomEvent('step', { detail: { step: next, prev, data: STEPS[next - 1] } }));
  }
  next() { this.go(this.step + 1); }
  prev() { this.go(this.step - 1); }
}
export const guide = new Guide();

export function initGuide() {
  const list = document.getElementById('guide-steps');
  const parts = document.getElementById('parts-list');
  parts.replaceChildren(...PARTS.map((p) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="qty">${p.qty}×</span> ${p.name}`;
    return li;
  }));

  list.replaceChildren(...STEPS.map((s) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'step-btn';
    b.dataset.step = s.n;
    b.innerHTML = `<span class="step-btn__n">${s.n}</span><span>${s.title}</span>`;
    b.addEventListener('click', () => guide.go(s.n));
    li.appendChild(b);
    return li;
  }));

  document.querySelector('[data-guide="prev"]').addEventListener('click', () => guide.prev());
  document.querySelector('[data-guide="next"]').addEventListener('click', () => guide.next());
  document.querySelector('.guide').addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    if (e.key === 'ArrowRight') { guide.next(); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { guide.prev(); e.preventDefault(); }
  });

  guide.addEventListener('step', ({ detail: { step, data } }) => {
    document.getElementById('guide-step-title').textContent = `Paso ${step} · ${data.title}`;
    document.getElementById('guide-step-text').textContent = data.text;
    document.getElementById('guide-counter').textContent = `${step} / ${STEPS.length}`;
    const newParts = COMPONENTS.filter((c) => c.step === step);
    const newWires = WIRES.filter((w) => w.step === step);
    const ul = document.getElementById('guide-step-wires');
    const items = [
      ...newParts.map((c) => `<li><span class="tag">${c.id}</span> ${describePart(c)}</li>`),
      ...newWires.map((w) => `<li><span class="swatch" style="background:${w.color}"></span> ${w.note} <code>${w.from} → ${w.to}</code></li>`),
    ];
    ul.innerHTML = items.length ? items.join('') : '<li>No hay conexiones nuevas en este paso.</li>';
    list.querySelectorAll('.step-btn').forEach((b) => {
      const n = Number(b.dataset.step);
      b.classList.toggle('is-done', n < step);
      if (n === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    document.querySelector('[data-guide="prev"]').disabled = step === 1;
    document.querySelector('[data-guide="next"]').disabled = step === STEPS.length;
  });
}

function describePart(c) {
  if (c.type === 'chip') return `${c.label} (${c.name}), pin 1 en <code>f${c.col}</code>, muesca a la izquierda`;
  if (c.type === 'resistor') return `Resistencia de ${c.value} <code>${c.from} → ${c.to}</code>`;
  if (c.type === 'capacitor') return `Condensador ${c.kind === 'electrolytic' ? 'electrolítico' : 'cerámico'} de ${c.value} <code>${c.from} → ${c.to}</code>${c.kind === 'electrolytic' ? ' (pata + en ' + c.from + ')' : ''}`;
  if (c.type === 'led') return `LED ${c.color}: ánodo (pata larga) en <code>${c.anode}</code>, cátodo en <code>${c.cathode}</code>`;
  return c.id;
}
