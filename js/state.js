// Única fuente de verdad: el estado del contador 74HC4017 (0–9).
// Todo lo demás (simulador, hero, tabla de verdad, diagrama de tiempos, escenas 3D)
// se suscribe a este objeto y NUNCA guarda su propio estado del semáforo.

/** Luz encendida para cada cuenta: 0–4 rojo (5 s), 5–8 verde (4 s), 9 amarillo (1 s). */
export function lightFor(count) {
  if (count <= 4) return 'rojo';
  if (count <= 8) return 'verde';
  return 'amarillo';
}

export const LIGHT_LABEL = { rojo: 'Rojo', amarillo: 'Amarillo', verde: 'Verde' };
export const LIGHT_COLOR = { rojo: '#ff3b3b', amarillo: '#ffc21a', verde: '#2ee06f' };

/**
 * Señales lógicas del circuito para una cuenta.
 *  Las OR van en cadena (como en el montaje de TinkerCad):
 *  A = Q5 + Q6       (74HC32, compuerta 1)
 *  B = A + Q7        (74HC32, compuerta 2)
 *  C = B + Q8 = VERDE (74HC32, compuerta 3)
 *  D = C + Q9        (74HC32, compuerta 4)
 *  ROJO = NOT D      (74HC04, inversor 1)
 *  AMARILLO = Q9
 */
export function signals(count) {
  const q = Array.from({ length: 10 }, (_, i) => (i === count ? 1 : 0));
  const A = q[5] | q[6];
  const B = A | q[7];
  const C = B | q[8];
  const D = C | q[9];
  const N = D ? 0 : 1;
  return { q, A, B, C, D, N, rojo: N, amarillo: q[9], verde: C };
}

export const MAX_SPEED = 2; // 2 Hz como máximo: nada parpadea más de 3 veces por segundo.

class Counter extends EventTarget {
  constructor() {
    super();
    this.count = 0;
    this.clock = 0; // nivel actual de la salida del 555
    this.running = false;
    this.speed = 1; // 1 = tiempo real (1 Hz)
    this._timer = null;
  }

  get light() { return lightFor(this.count); }
  get signals() { return signals(this.count); }
  /** Duración de un periodo de reloj en milisegundos. */
  get period() { return 1000 / this.speed; }

  _emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  /** Fija la cuenta (0–9). `source` indica quién la cambió: 'clock', 'step', 'user', 'scroll'. */
  set(n, source = 'user') {
    const next = ((Math.round(n) % 10) + 10) % 10;
    if (next === this.count && source !== 'init') return;
    const prev = this.count;
    this.count = next;
    this._emit('change', {
      count: next, prev, light: lightFor(next), prevLight: lightFor(prev),
      signals: signals(next), source,
    });
  }

  step(source = 'step') { this.set(this.count + 1, source); }
  back() { this.set(this.count - 1, 'step'); }
  reset() { this.stop(); this.clock = 0; this._emit('clock', { level: 0 }); this.set(0, 'user'); }

  setSpeed(s) {
    this.speed = Math.min(MAX_SPEED, Math.max(0.25, s));
    this._emit('speed', { speed: this.speed });
    if (this.running) { this.stop(true); this.start(); }
  }

  /** Reloj real: medio periodo en alto, medio en bajo. La cuenta avanza en el flanco de subida. */
  start() {
    if (this.running) return;
    this.running = true;
    this._emit('run', { running: true });
    const half = () => this.period / 2;
    const tick = () => {
      this.clock = this.clock ? 0 : 1;
      this._emit('clock', { level: this.clock });
      if (this.clock === 1) this.step('clock');
      this._timer = setTimeout(tick, half());
    };
    this._timer = setTimeout(tick, half());
  }

  stop(silent = false) {
    clearTimeout(this._timer);
    this._timer = null;
    if (!this.running) return;
    this.running = false;
    if (!silent) this._emit('run', { running: false });
  }

  toggle() { this.running ? this.stop() : this.start(); }
}

export const counter = new Counter();
