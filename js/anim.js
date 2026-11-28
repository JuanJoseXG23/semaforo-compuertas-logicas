// Animaciones 2D y de scroll (GSAP + Lenis). main.js importa este módulo en diferido
// y solo cuando NO hay preferencia de movimiento reducido. Aquí no se carga Three.js.
//
// Reglas que respeta este archivo:
//  · El estado del semáforo sale siempre de `counter` (state.js); aquí no hay temporizadores propios.
//  · Nada parpadea más de 3 veces por segundo: el reloj llega a 2 Hz como máximo y la cuenta
//    guiada por el scroll se limita a un cambio cada 340 ms.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { Q_Y, TRACK_X } from './sim2d.js';
import { TIMING } from './views.js';

const NS = 'http://www.w3.org/2000/svg';
const HEADER_OFFSET = 64;
const SCROLL_SET_MIN_MS = 340; // menos de 3 cambios por segundo

const safe = (name, fn) => {
  try { return fn(); } catch (err) { console.warn(`Animación «${name}» no disponible.`, err); return undefined; }
};

export async function init(ctx) {
  gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin, MotionPathPlugin);
  const root = document.documentElement;

  // El simulador va primero: si falla, se rechaza init y main.js sigue moviendo la ficha.
  simulator(ctx);

  const lenis = await smoothScroll();
  safe('título', () => heroTitle());
  root.classList.add('anim-ready');
  safe('aparición de secciones', () => reveals());
  safe('diagrama de bloques', () => blockDiagram());
  safe('diagrama de tiempos', () => timingDiagram(ctx));
  safe('protoboard 2D', () => board2d(ctx));
  safe('ajuste de medidas', () => watchLayout());
  return { lenis };
}

// ── Desplazamiento suave (Lenis) sincronizado con ScrollTrigger ──────
async function smoothScroll() {
  let Lenis;
  try { ({ default: Lenis } = await import('lenis')); } catch (err) {
    console.warn('Lenis no disponible; se usa el desplazamiento nativo.', err);
    return null;
  }
  const lenis = new Lenis({ autoRaf: false, lerp: 0.12 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // Enlaces internos: desplazamiento suave, sin perder el historial ni el foco.
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || a.classList.contains('skip-link') || e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const hash = a.getAttribute('href');
    if (hash.length < 2) return;
    let target = null;
    try { target = document.querySelector(hash); } catch { return; }
    if (!target) return;
    e.preventDefault();
    lenis.scrollTo(target, { offset: -HEADER_OFFSET });
    history.pushState(null, '', hash);
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
  return lenis;
}

// ── Título del hero, letra por letra ─────────────────────────────────
function heroTitle() {
  const title = document.getElementById('hero-title');
  if (!title) return;
  // Si la página tardó y el respaldo de CSS ya mostró el título, no se vuelve a ocultar.
  const alreadyShown = Number(getComputedStyle(title).opacity) > 0.05;
  const inView = title.getBoundingClientRect().bottom > 0 && window.scrollY < window.innerHeight * 0.5;
  if (alreadyShown || !inView) return;

  // aria: 'auto' pone el texto completo en aria-label y oculta las letras sueltas al lector de pantalla.
  const split = SplitText.create(title, { type: 'words,chars', aria: 'auto', charsClass: 'hero-char' });
  gsap.set(title, { opacity: 1, perspective: 600 });
  gsap.from(split.chars, {
    yPercent: 70, opacity: 0, rotateX: -80, transformOrigin: '50% 100%',
    duration: 0.7, ease: 'back.out(1.7)', stagger: 0.022,
    onComplete: () => { split.revert(); gsap.set(title, { clearProps: 'all' }); },
  });
}

// ── Simulador ────────────────────────────────────────────────────────
function simulator({ counter, simSvg }) {
  const token = simSvg.querySelector('#sim-token');
  const track = simSvg.querySelector('#sim-track');
  const clk = simSvg.querySelector('#sim-clk');
  const clkWire = simSvg.querySelector('.sim-wire[data-signal="clk"]');
  if (!token || !track) throw new Error('Faltan #sim-token o #sim-track');

  const Y0 = Q_Y(0), Y9 = Q_Y(9);
  gsap.set(token, { x: TRACK_X, y: Q_Y(counter.count), scale: 1, opacity: 1 });

  // El "1" viaja por #sim-track con MotionPath; de Q9 a Q0 (o al revés) se funde y reaparece.
  function moveToken(count, prev, source) {
    const byHand = source !== 'clock';
    const dur = byHand ? 0.3 : Math.min(0.5, (counter.period / 1000) * 0.55);
    const wrap = (prev === 9 && count === 0) || (prev === 0 && count === 9);
    gsap.killTweensOf(token);
    if (wrap) {
      gsap.timeline()
        .to(token, { scale: 0.2, opacity: 0, duration: dur * 0.4, ease: 'power2.in' })
        .set(token, { x: TRACK_X, y: Q_Y(count) })
        .to(token, { scale: 1, opacity: 1, duration: dur * 0.6, ease: 'back.out(2)' });
      return;
    }
    const y = Number(gsap.getProperty(token, 'y'));
    const start = gsap.utils.clamp(0, 1, (y - Y0) / (Y9 - Y0));
    gsap.set(token, { scale: 1, opacity: 1 });
    gsap.to(token, {
      motionPath: { path: track, start, end: count / 9 },
      duration: dur, ease: 'power2.inOut',
    });
  }

  // Pulso del reloj: un latido en la onda del 555 y un punto que recorre el cable CLK.
  let dot = null;
  if (clkWire) {
    dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '5');
    dot.setAttribute('class', 'sim-pulse');
    dot.setAttribute('aria-hidden', 'true');
    clkWire.parentNode.insertBefore(dot, clkWire.nextSibling);
    gsap.set(dot, { opacity: 0 });
  }
  function clockPulse() {
    const dur = Math.min(0.4, (counter.period / 1000) * 0.4);
    if (clk) {
      gsap.fromTo(clk, { scale: 1.3 }, { scale: 1, duration: dur, ease: 'power2.out', transformOrigin: '50% 50%', overwrite: true });
    }
    if (dot) {
      gsap.killTweensOf(dot);
      gsap.timeline()
        .set(dot, { opacity: 1 })
        .fromTo(dot, { motionPath: { path: clkWire, start: 0, end: 0 } },
          { motionPath: { path: clkWire, start: 0, end: 1 }, duration: dur, ease: 'power1.in', immediateRender: true })
        .to(dot, { opacity: 0, duration: 0.12 });
    }
  }

  // Compuertas y LED: el brillo lo pone el CSS (transición suave); aquí solo un leve "pop" al encenderse.
  const onGates = new Set();
  function popNewlyOn() {
    simSvg.querySelectorAll('.sim-gate').forEach((g) => {
      const id = g.dataset.gate, on = g.classList.contains('is-on');
      if (on && !onGates.has(id)) {
        gsap.fromTo(g, { scale: 1.1 }, { scale: 1, duration: 0.45, ease: 'power2.out', transformOrigin: '50% 50%', overwrite: 'auto' });
      }
      if (on) onGates.add(id); else onGates.delete(id);
    });
  }
  function popLed(light) {
    const lamp = simSvg.querySelector(`.sim-led[data-light="${light}"] .sim-led__lamp`);
    if (lamp) gsap.fromTo(lamp, { scale: 0.75 }, { scale: 1, duration: 0.5, ease: 'back.out(2.5)', transformOrigin: '50% 50%', overwrite: 'auto' });
  }
  simSvg.querySelectorAll('.sim-gate.is-on').forEach((g) => onGates.add(g.dataset.gate));

  // main.js ya actualizó las clases (su oyente se registró antes); aquí solo se anima.
  counter.addEventListener('change', ({ detail: { count, prev, light, prevLight, source } }) => {
    moveToken(count, prev, source);
    popNewlyOn();
    if (light !== prevLight) popLed(light);
  });
  counter.addEventListener('clock', ({ detail: { level } }) => { if (level) clockPulse(); });
}

// ── Las secciones aparecen al entrar ─────────────────────────────────
function reveals() {
  // No se anima .timing-wrap ni sus ancestros: un transform rompería el pin (position: fixed).
  const all = gsap.utils.toArray(
    '.section .section__head, .figure, .card, .sim__controls, .sim__board, .sim__status, .table-wrap, .parts, .guide',
  );
  // Solo se oculta lo que todavía no está a la vista, para no provocar un destello.
  const targets = all.filter((n) => n.getBoundingClientRect().top > window.innerHeight * 0.92);
  if (!targets.length) return;
  gsap.set(targets, { opacity: 0, y: 32 });
  ScrollTrigger.batch(targets, {
    start: 'top 92%',
    once: true,
    onEnter: (batch) => gsap.to(batch, {
      opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.08, overwrite: true,
      clearProps: 'opacity,transform',
    }),
  });
}

// ── Diagrama de bloques: se dibuja al bajar (scrub) ──────────────────
function blockDiagram() {
  const svg = document.getElementById('block-diagram');
  if (!svg) return;
  const blocks = [...svg.querySelectorAll('.bd-block')];
  const wires = [...svg.querySelectorAll('.draw-on-scroll')];
  const leds = [...svg.querySelectorAll('.bd-led')];
  if (!blocks.length) return;

  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: svg, start: 'top 82%', end: 'top 28%', scrub: 0.6 },
  });
  const block = (b, at) => tl.fromTo(b, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, at);
  // La punta de flecha (marker) no se recorta con el trazo: se muestra justo cuando empieza a dibujarse.
  const draw = (w, at) => tl
    .fromTo(w, { opacity: 0 }, { opacity: 1, duration: 0.05 }, at)
    .fromTo(w, { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.6 }, at);

  // Orden: 555 → cable → 4017 → dos cables → OR + NOT → tres cables → LED.
  const groups = [[wires[0]], [wires[1], wires[2]], [wires[3], wires[4], wires[5]]];
  let t = 0;
  blocks.forEach((b, i) => {
    block(b, t); t += 0.6;
    (groups[i] || []).filter(Boolean).forEach((w) => draw(w, t));
    t += 0.6;
  });
  if (leds.length) {
    tl.fromTo(leds, { opacity: 0, scale: 0.6, transformOrigin: '50% 50%' },
      { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(2)', stagger: 0.15 }, t - 0.2);
  }
}

// ── Diagrama de tiempos: trazado en sincronía con el scroll ──────────
function timingDiagram({ counter, timingSvg }) {
  const section = document.getElementById('tiempos');
  const wrap = section?.querySelector('.timing-wrap');
  const traces = [...timingSvg.querySelectorAll('.timing-trace')];
  if (!section || !wrap || !traces.length) return;

  // Control opcional y visible: el scroll lleva la cuenta mientras se recorre el diagrama.
  const label = document.createElement('label');
  label.className = 'scroll-sync';
  label.innerHTML = '<input type="checkbox" checked> <span>Controlar la cuenta con el desplazamiento: '
    + 'mientras recorres el diagrama, el reloj se pausa y tú eliges el instante. Al salir, el reloj se reanuda.</span>';
  const checkbox = label.querySelector('input');
  wrap.before(label);

  // Longitud de cada trazo en el borde de cada segundo, para que todos avancen parejos en x.
  const { labelW, period } = TIMING;
  // En cada borde se guardan dos longitudes: antes y después del flanco vertical que haya ahí.
  const lengthAtX = (path, total, x) => {
    let lo = 0, hi = total;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (path.getPointAtLength(mid).x <= x) lo = mid; else hi = mid;
    }
    return lo;
  };
  const marks = traces.map((p) => {
    const total = p.getTotalLength() || 1;
    const pct = (len) => (len / total) * 100;
    const out = [{ pre: 0, post: 0 }];
    for (let n = 1; n <= 10; n++) {
      const x = labelW + n * period;
      out.push(n === 10 ? { pre: 100, post: 100 } : { pre: pct(lengthAtX(p, total, x - 0.05)), post: pct(lengthAtX(p, total, x + 0.05)) });
    }
    return out;
  });

  // Cuenta guiada por el scroll, con una sola fuente de verdad: counter.set(n, 'scroll').
  let active = false, wasRunning = false, lastSet = 0, pending = null, timer = 0;
  const enabled = () => checkbox.checked;
  const flush = () => {
    timer = 0;
    if (pending === null || !active || !enabled() || counter.running) { pending = null; return; }
    lastSet = performance.now();
    counter.set(pending, 'scroll');
    pending = null;
  };
  const request = (n) => {
    if (!active || !enabled() || counter.running) return; // si el usuario lo puso en marcha, manda él
    pending = n;
    if (timer) return;
    const wait = SCROLL_SET_MIN_MS - (performance.now() - lastSet);
    if (wait <= 0) flush(); else timer = setTimeout(flush, wait);
  };
  const enter = () => {
    if (active || !enabled()) return;
    active = true;
    wasRunning = counter.running;
    if (wasRunning) counter.stop();
    section.classList.add('is-scroll-synced');
  };
  const leave = () => {
    if (!active) return;
    active = false;
    clearTimeout(timer); timer = 0; pending = null;
    section.classList.remove('is-scroll-synced');
    if (wasRunning && !counter.running) counter.start();
    wasRunning = false;
  };
  let trigger = null;
  checkbox.addEventListener('change', () => {
    if (!checkbox.checked) leave();
    else if (trigger?.isActive) { enter(); request(Math.min(9, Math.floor(trigger.progress * 10))); }
  });

  const mm = gsap.matchMedia();
  const PIN_QUERY = '(min-width: 1000px) and (min-height: 760px)';
  mm.add({ pin: PIN_QUERY, flow: `not all and ${PIN_QUERY}` }, (context) => {
    const { pin } = context.conditions;
    const tl = gsap.timeline({ defaults: { ease: 'none' } });
    traces.forEach((p, i) => {
      tl.set(p, { drawSVG: '0% 0%' }, 0);
      for (let n = 0; n < 10; n++) {
        const m = marks[i][n + 1];
        tl.to(p, { drawSVG: `0% ${m.pre}%`, duration: 0.94 }, n);
        tl.to(p, { drawSVG: `0% ${m.post}%`, duration: 0.06 }, n + 0.94);
      }
    });
    trigger = ScrollTrigger.create({
      animation: tl,
      trigger: wrap,
      // En escritorio el diagrama queda fijado mientras se traza; en pantallas chicas no se fija nada.
      ...(pin
        ? { pin: wrap, start: 'center 54%', end: '+=1500', anticipatePin: 1 }
        : { start: 'top 78%', end: 'bottom 60%' }),
      scrub: 0.4,
      onToggle: (self) => (self.isActive ? enter() : leave()),
      onUpdate: (self) => request(Math.min(9, Math.floor(self.progress * 10))),
    });
    return () => { leave(); trigger = null; };
  });
}

// ── Protoboard 2D: los cables del paso se dibujan y las piezas aparecen ──
function board2d({ guide, boardSvg }) {
  if (!boardSvg) return;
  const play = (step, prev) => {
    const wires = boardSvg.querySelectorAll('.board-wire-g .board-wire');
    const parts = boardSvg.querySelectorAll('.board-part');
    const ends = boardSvg.querySelectorAll('.board-wire-g .wire-end');
    gsap.killTweensOf([...wires, ...parts, ...ends]);
    gsap.set(wires, { drawSVG: '100%' });
    gsap.set([...parts, ...ends], { clearProps: 'opacity,transform' });
    if (step <= prev) return; // al retroceder no hay nada nuevo que dibujar

    const newParts = boardSvg.querySelectorAll('.board-part.is-new');
    const newWires = boardSvg.querySelectorAll('.board-wire-g.is-new .board-wire');
    const newEnds = boardSvg.querySelectorAll('.board-wire-g.is-new .wire-end');
    if (newParts.length) {
      gsap.fromTo(newParts, { opacity: 0, y: -14 },
        { opacity: 1, y: 0, duration: 0.55, ease: 'bounce.out', stagger: 0.07, clearProps: 'opacity,transform' });
    }
    if (newWires.length) {
      const delay = newParts.length ? 0.35 : 0;
      gsap.fromTo(newEnds, { opacity: 0 }, { opacity: 1, duration: 0.2, delay, stagger: 0.02, clearProps: 'opacity' });
      gsap.fromTo(newWires, { drawSVG: '0%' },
        { drawSVG: '100%', duration: 0.6, ease: 'power2.inOut', delay, stagger: 0.07 });
    }
  };
  guide.addEventListener('step', ({ detail: { step, prev } }) => play(step, prev));
}

// ── Recalcular ScrollTrigger cuando cambia la altura de la página ────
// (al montarse el 3D, al abrir la lista de materiales, al cambiar de paso…)
function watchLayout() {
  if (!('ResizeObserver' in window)) return;
  const docEl = document.documentElement;
  let lastH = docEl.scrollHeight, t = 0;
  ScrollTrigger.addEventListener('refresh', () => { lastH = docEl.scrollHeight; });
  new ResizeObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (Math.abs(docEl.scrollHeight - lastH) > 2) ScrollTrigger.refresh();
    }, 250);
  }).observe(document.body);
}
