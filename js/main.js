// Punto de entrada. Conecta la única fuente de verdad (counter) con todas las vistas,
// decide el modo (3D o 2D) y carga bajo demanda las animaciones y las escenas 3D.
import { counter, LIGHT_LABEL } from './state.js';
import { drawSim, applySim, applyClock } from './sim2d.js';
import { applyHero, applyStatus, buildTruthTable, applyTruthTable, buildTiming, applyTiming } from './views.js';
import { drawBoard, showStep, applyBoardLeds } from './board2d.js';
import { guide, initGuide } from './guide.js';

// ── Capacidades del dispositivo ─────────────────────────────────────
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2')) || !!c.getContext('webgl');
  } catch { return false; }
}
function isLowEnd() {
  const mem = navigator.deviceMemory;          // GB (solo Chromium)
  const cores = navigator.hardwareConcurrency;
  const saveData = navigator.connection?.saveData;
  return !!saveData || (mem !== undefined && mem <= 2) || (cores !== undefined && cores <= 2);
}

export const MODE = {
  reducedMotion,
  webgl: !reducedMotion && hasWebGL() && !isLowEnd(),
};
document.documentElement.dataset.motion = reducedMotion ? 'reduce' : 'full';
document.documentElement.dataset.render = MODE.webgl ? '3d' : '2d';

// ── Vistas 2D (siempre presentes: son el respaldo) ──────────────────
const simSvg = drawSim(document.getElementById('sim-svg'));
const tbody = document.querySelector('#truth-table tbody');
buildTruthTable(tbody, (n) => { counter.stop(); counter.set(n, 'user'); announce(); });
const timingSvg = buildTiming(document.getElementById('timing-svg'));
const boardSvg = drawBoard(document.getElementById('board-2d'));
initGuide();

function render(count, { moveToken = true } = {}) {
  applyHero(count);
  applySim(simSvg, count, { moveToken });
  applyStatus(count);
  applyTruthTable(tbody, count);
  applyTiming(timingSvg, count);
  applyBoardLeds(boardSvg, counter.light, guide.step === 7);
}

// Cuando anim.js está activo, él mueve la ficha del 4017 con MotionPath.
let animActive = false;
counter.addEventListener('change', (e) => render(e.detail.count, { moveToken: !animActive }));
counter.addEventListener('clock', (e) => { applyClock(simSvg, e.detail.level); applyStatus(counter.count, e.detail.level); });

guide.addEventListener('step', (e) => {
  showStep(boardSvg, e.detail.step);
  applyBoardLeds(boardSvg, counter.light, e.detail.step === 7);
});

// ── Controles del simulador ─────────────────────────────────────────
const live = document.querySelector('[data-live]');
function announce() {
  // Solo se anuncia tras una acción del usuario, no en cada pulso automático.
  live.textContent = `Cuenta ${counter.count}. Luz ${LIGHT_LABEL[counter.light].toLowerCase()} encendida.`;
}
const toggleBtn = document.querySelector('[data-action="toggle"]');
toggleBtn.addEventListener('click', () => counter.toggle());
document.querySelector('[data-action="step"]').addEventListener('click', () => { counter.stop(); counter.step('step'); announce(); });
document.querySelector('[data-action="back"]').addEventListener('click', () => { counter.stop(); counter.back(); announce(); });
document.querySelector('[data-action="reset"]').addEventListener('click', () => { counter.reset(); announce(); });
document.querySelector('[data-action="speed"]').addEventListener('change', (e) => counter.setSpeed(Number(e.target.value)));
counter.addEventListener('run', ({ detail: { running } }) => {
  toggleBtn.setAttribute('aria-pressed', String(running));
  toggleBtn.querySelector('[data-label-play]').textContent = running ? 'Pausar' : 'Iniciar';
  if (!running) announce();
});

// Estado inicial
render(0);
applyClock(simSvg, 0);
guide.go(1);

// Arranca solo si no hay preferencia de movimiento reducido. Se pausa con la pestaña oculta.
if (!reducedMotion) counter.start();
document.addEventListener('visibilitychange', () => {
  if (document.hidden && counter.running) { counter.stop(true); counter._resumeOnShow = true; }
  else if (!document.hidden && counter._resumeOnShow) { counter._resumeOnShow = false; counter.running = false; counter.start(); }
});

// ── Carga diferida: animaciones y 3D ────────────────────────────────
const ctx = { counter, guide, MODE, simSvg, timingSvg, boardSvg };

if (!reducedMotion) {
  import('./anim.js')
    .then((m) => m.init?.(ctx))
    .then(() => { animActive = true; })
    .catch((err) => console.warn('Animaciones no disponibles; se usa la versión estática.', err));
}

if (MODE.webgl) {
  lazyMount('hero-3d', './hero3d.js', { idle: true });
  lazyMount('board-3d', './board3d.js');
}

/**
 * Importa un módulo 3D cuando su contenedor está cerca de verse.
 * El módulo debe exportar `mount(container, ctx)` y devolver { dispose() } (opcional).
 * Si falla, se queda la versión 2D.
 */
function lazyMount(id, path, { idle = false } = {}) {
  const container = document.getElementById(id);
  if (!container) return;
  const load = () => import(path)
    .then((m) => m.mount(container, ctx))
    .then(() => {
      container.hidden = false;
      container.closest('section')?.classList.add('has-3d');
    })
    .catch((err) => {
      console.warn(`No se pudo cargar ${path}; se mantiene la versión 2D.`, err);
      container.hidden = true;
    });
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    // El hero se carga cuando el navegador queda libre, para no retrasar la primera pintura.
    if (idle) (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(load, { timeout: 1500 });
    else load();
  }, { rootMargin: '400px 0px' });
  // El contenedor está oculto: se observa su sección.
  io.observe(container.closest('section') || container);
}
