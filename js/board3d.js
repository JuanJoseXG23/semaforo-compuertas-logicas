// Protoboard 3D de la guía de armado. Todo se genera con geometrías simples a partir de
// board-data.js (los mismos huecos que usa la vista 2D), sin modelos descargados.
//  · guide 'step'  → la cámara vuela al rango del paso, las piezas nuevas caen y los cables se trazan.
//  · counter 'change' → en el paso 7 los LED se encienden (emisivo + bloom). Sin temporizadores propios.
import { gsap } from 'gsap';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStage } from './stage3d.js';
import { BOARD, ROW_Y, holeXY, chipPins, COMPONENTS, WIRES, STEPS } from './board-data.js';
import { LIGHT_COLOR, LIGHT_LABEL } from './state.js';

const CX = (BOARD.cols + 1) / 2; // columna central → x = 0
const CZ = 8;                    // canal central → z = 0
const BOARD_W = BOARD.width + 0.5, BOARD_D = 19.4;
const LED_ON = { rojo: 3.4, amarillo: 1.7, verde: 2.3 };
const LED_OFF = 0.04;
const LAST_STEP = STEPS.length;

export function mount(container, ctx) {
  const { counter, guide } = ctx;
  const stage = createStage(container, { fov: 38, background: 0x111826, bloom: { strength: 0.55, radius: 0.3, threshold: 1 } });
  const { THREE, scene, camera, canvas, renderer, bloomPass } = stage;
  bloomPass.enabled = false; // solo hace falta cuando hay LED encendidos (paso 7)

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  /** Posición 3D de un hueco (y = altura sobre la protoboard). */
  const P = (hole, y = 0) => { const h = holeXY(hole); return V(h.x - CX, y, h.y - CZ); };

  // ── Luces (dos, sin sombras) ────────────────────────────────────────
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4458, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(-14, 30, 18);
  scene.add(sun);

  // ── Materiales y geometrías compartidos ─────────────────────────────
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...extra });
  const M = {
    body: std(0xe9e6dc, { roughness: 0.9 }),
    hole: std(0x3c3c36, { roughness: 1 }),
    metal: std(0xb8bcc2, { roughness: 0.6, metalness: 0.5 }),
    chip: std(0x1b1b1f, { roughness: 0.55 }),
    resistor: std(0xd8c59a, { roughness: 0.6 }),
    capBlue: std(0x1e3a8a, { roughness: 0.45 }),
    capStripe: std(0xc9d4ee, { roughness: 0.6 }),
    capTop: std(0xaab0b8, { roughness: 0.5, metalness: 0.4 }),
    ceramic: std(0xe0a040, { roughness: 0.5 }),
  };
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 12);
  const UP = V(0, 1, 0);
  /** Cilindro entre dos puntos, con la geometría compartida. */
  function cyl(a, b, r, mat) {
    const m = new THREE.Mesh(unitCyl, mat);
    const d = b.clone().sub(a);
    const len = d.length() || 0.001;
    m.scale.set(r, len, r);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
  }

  // ── Protoboard ──────────────────────────────────────────────────────
  const board = new THREE.Group();
  scene.add(board);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W, 1.2, BOARD_D), M.body);
  slab.position.y = -0.6;
  board.add(slab);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_W, BOARD_D), std(0xffffff, { roughness: 0.9, map: boardTexture() }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.004;
  board.add(top);

  function boardTexture() {
    const ppu = 32;
    const c = document.createElement('canvas');
    c.width = Math.round(BOARD_W * ppu); c.height = Math.round(BOARD_D * ppu);
    const g = c.getContext('2d');
    const X = (x) => (x - CX + BOARD_W / 2) * ppu, Y = (y) => (y - CZ + BOARD_D / 2) * ppu;
    g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#cfcabb'; g.fillRect(X(0.5), Y(7.6), (BOARD.cols + 0.5) * ppu, 0.8 * ppu); // canal central
    const rail = (y, color) => { g.fillStyle = color; g.fillRect(X(1), Y(y) - 2, (BOARD.cols - 1) * ppu, 4); };
    rail(-0.55, '#e53935'); rail(1.55, '#1e88e5'); rail(14.45, '#1e88e5'); rail(16.55, '#e53935');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#8b8676'; g.font = `${0.55 * ppu}px ui-monospace, Consolas, monospace`;
    for (const col of [1, 10, 20, 30, 40, 50, 60]) { g.fillText(String(col), X(col), Y(2.05)); g.fillText(String(col), X(col), Y(13.95)); }
    for (const [row, y] of Object.entries(ROW_Y)) if (row.length === 1) { g.fillText(row, X(0.05), Y(y)); g.fillText(row, X(BOARD.cols + 0.95), Y(y)); }
    g.font = `bold ${0.8 * ppu}px system-ui, sans-serif`;
    const sign = (y, s, color) => { g.fillStyle = color; g.fillText(s, X(0.05), Y(y)); g.fillText(s, X(BOARD.cols + 0.95), Y(y)); };
    sign(0, '+', '#d32f2f'); sign(1, '−', '#1565c0'); sign(15, '−', '#1565c0'); sign(16, '+', '#d32f2f');
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  // Huecos: una sola malla instanciada para los 882.
  {
    const rows = Object.values(ROW_Y);
    const holes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.03, 0.36), M.hole, rows.length * BOARD.cols);
    const m4 = new THREE.Matrix4();
    let i = 0;
    for (const y of rows) for (let col = 1; col <= BOARD.cols; col++) holes.setMatrixAt(i++, m4.makeTranslation(col - CX, 0.012, y - CZ));
    holes.instanceMatrix.needsUpdate = true;
    board.add(holes);
  }

  // ── Piezas y cables (cada uno con su paso) ──────────────────────────
  /** @type {{ obj: any, step: number, kind: 'part'|'wire', total?: number, ring?: number }[]} */
  const items = [];
  const leds = {}; // color → { mat, current, target }
  const pinGeo = new THREE.BoxGeometry(0.22, 0.8, 0.1);
  const parts = new THREE.Group();
  scene.add(parts);

  function chipLabel(text, len) {
    const s = 72, c = document.createElement('canvas');
    c.width = Math.round(len * s); c.height = Math.round(1.7 * s);
    const g = c.getContext('2d');
    g.fillStyle = '#1b1b1f'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#0c0c0f'; g.beginPath(); g.arc(0, c.height / 2, 0.3 * s, -Math.PI / 2, Math.PI / 2); g.fill(); // muesca
    g.fillStyle = '#8c8c92'; g.beginPath(); g.arc(0.55 * s, c.height - 0.3 * s, 0.11 * s, 0, Math.PI * 2); g.fill(); // punto del pin 1
    g.fillStyle = '#e2e2e2'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 0.72 * s;
    g.font = `bold ${size}px ui-monospace, Consolas, monospace`;
    const maxW = c.width - 1.3 * s;
    const w = g.measureText(text).width;
    if (w > maxW) { size *= maxW / w; g.font = `bold ${size}px ui-monospace, Consolas, monospace`; }
    g.fillText(text, c.width / 2 + 0.15 * s, c.height / 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  function buildChip(c) {
    const g = new THREE.Group();
    const half = c.pins / 2, len = half - 1 + 0.9;
    const labelMat = std(0xffffff, { roughness: 0.55, map: chipLabel(c.label, len) });
    // Orden de caras de BoxGeometry: +x, −x, +y (arriba), −y, +z, −z.
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 1.7), [M.chip, M.chip, labelMat, M.chip, M.chip, M.chip]);
    body.position.set(c.col + (half - 1) / 2 - CX, 0.72, 0);
    g.add(body);
    const pins = new THREE.InstancedMesh(pinGeo, M.metal, c.pins);
    const m4 = new THREE.Matrix4();
    chipPins(c).forEach((p, i) => { const q = P(p.hole, 0.25); pins.setMatrixAt(i, m4.makeTranslation(q.x, q.y, q.z * 0.93)); });
    pins.instanceMatrix.needsUpdate = true;
    g.add(pins);
    return g;
  }

  function buildResistor(c) {
    const g = new THREE.Group();
    const a = P(c.from), b = P(c.to);
    const dist = a.distanceTo(b);
    let p1, p2; // extremos del cuerpo
    if (dist >= 2.5) {
      // Acostada entre los dos huecos.
      const h = 0.55, L = Math.min(2.6, dist * 0.62);
      const dir = b.clone().sub(a).normalize(), mid = a.clone().lerp(b, 0.5).setY(h);
      g.add(cyl(P(c.from, -0.2), P(c.from, h), 0.06, M.metal), cyl(P(c.from, h), P(c.to, h), 0.06, M.metal), cyl(P(c.to, h), P(c.to, -0.2), 0.06, M.metal));
      p1 = mid.clone().addScaledVector(dir, -L / 2); p2 = mid.clone().addScaledVector(dir, L / 2);
    } else {
      // Huecos vecinos: montada de pie sobre el primero, con la pata doblada hacia el segundo.
      const topY = 2.75;
      g.add(cyl(P(c.from, -0.2), P(c.from, topY), 0.06, M.metal), cyl(P(c.from, topY), P(c.to, topY), 0.06, M.metal), cyl(P(c.to, topY), P(c.to, -0.2), 0.06, M.metal));
      p1 = P(c.from, 0.35); p2 = P(c.from, 2.35);
    }
    g.add(cyl(p1, p2, 0.3, M.resistor));
    const at = (t) => p1.clone().lerp(p2, t);
    [0.2, 0.36, 0.52, 0.8].forEach((t, i) => g.add(cyl(at(t - 0.045), at(t + 0.045), 0.315, std(c.bands[i], { roughness: 0.5 }))));
    return g;
  }

  function buildCapacitor(c) {
    const g = new THREE.Group();
    const a = P(c.from), b = P(c.to);
    const dir = b.clone().sub(a).normalize(), mid = a.clone().lerp(b, 0.5);
    const yaw = Math.atan2(dir.x, dir.z);
    if (c.kind === 'electrolytic') {
      const y0 = 0.8, h = 2.1, r = 0.95;
      g.add(cyl(mid.clone().setY(y0), mid.clone().setY(y0 + h), r, M.capBlue));
      g.add(cyl(mid.clone().setY(y0 + h), mid.clone().setY(y0 + h + 0.04), r * 0.9, M.capTop));
      // Franja clara del lado negativo (hacia `to`, que va a tierra).
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, h * 0.92, 0.04), M.capStripe);
      stripe.position.copy(mid).addScaledVector(dir, r).setY(y0 + h / 2);
      stripe.rotation.y = yaw;
      g.add(stripe);
      g.add(cyl(P(c.from, -0.2), mid.clone().addScaledVector(dir, -0.3).setY(y0), 0.06, M.metal));
      g.add(cyl(P(c.to, -0.2), mid.clone().addScaledVector(dir, 0.3).setY(y0), 0.06, M.metal));
    } else {
      const disc = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 12), M.ceramic);
      disc.scale.set(1, 1, 0.32);
      disc.rotation.y = yaw + Math.PI / 2;
      disc.position.copy(mid).setY(1.55);
      g.add(disc);
      g.add(cyl(P(c.from, -0.2), mid.clone().addScaledVector(dir, -0.25).setY(1.2), 0.06, M.metal));
      g.add(cyl(P(c.to, -0.2), mid.clone().addScaledVector(dir, 0.25).setY(1.2), 0.06, M.metal));
    }
    return g;
  }

  const ledDome = new THREE.SphereGeometry(0.85, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  function buildLed(c) {
    const g = new THREE.Group();
    const color = new THREE.Color(LIGHT_COLOR[c.color]);
    const mat = new THREE.MeshStandardMaterial({
      color: color.clone().multiplyScalar(0.4), emissive: color, emissiveIntensity: LED_OFF,
      roughness: 0.2, transparent: true, opacity: 0.92,
    });
    const mid = P(c.anode).lerp(P(c.cathode), 0.5);
    g.add(cyl(P(c.anode, -0.2), P(c.anode, 1.3), 0.06, M.metal), cyl(P(c.cathode, -0.2), P(c.cathode, 1.3), 0.06, M.metal));
    g.add(cyl(mid.clone().setY(1.3), mid.clone().setY(1.5), 1.0, mat));
    g.add(cyl(mid.clone().setY(1.5), mid.clone().setY(2.7), 0.85, mat));
    const dome = new THREE.Mesh(ledDome, mat);
    dome.position.copy(mid).setY(2.7);
    g.add(dome);
    leds[c.color] = { mat, current: LED_OFF, target: LED_OFF };
    return g;
  }

  const builders = { chip: buildChip, resistor: buildResistor, capacitor: buildCapacitor, led: buildLed };
  for (const c of COMPONENTS) {
    const obj = builders[c.type]?.(c);
    if (!obj) continue;
    obj.name = c.id;
    obj.visible = false;
    parts.add(obj);
    items.push({ obj, step: c.step, kind: 'part' });
  }

  // Cables: un tubo sobre una curva en arco; se "traza" ampliando drawRange anillo por anillo.
  const TUBULAR = 28, RADIAL = 6;
  const wireMats = new Map();
  WIRES.forEach((w, i) => {
    const a = P(w.from), b = P(w.to);
    const dist = a.distanceTo(b);
    const lift = Math.min(5, 1.3 + dist * 0.14 + (i % 3) * 0.3);
    const curve = new THREE.CubicBezierCurve3(
      a.clone().setY(-0.15), a.clone().setY(lift * 1.33), b.clone().setY(lift * 1.33), b.clone().setY(-0.15),
    );
    if (!wireMats.has(w.color)) wireMats.set(w.color, std(w.color, { roughness: 0.55 }));
    const geo = new THREE.TubeGeometry(curve, TUBULAR, 0.15, RADIAL, false);
    const mesh = new THREE.Mesh(geo, wireMats.get(w.color));
    mesh.name = w.id;
    mesh.visible = false;
    parts.add(mesh);
    items.push({ obj: mesh, step: w.step, kind: 'wire', total: geo.index.count, ring: RADIAL * 6 });
  });
  const drawWire = (it, p) => it.obj.geometry.setDrawRange(0, Math.round(p * TUBULAR) * it.ring);

  // ── Cámara y controles ──────────────────────────────────────────────
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 9;
  controls.maxDistance = 105;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI / 2 - 0.1;
  controls.minAzimuthAngle = -1.9;
  controls.maxAzimuthAngle = 1.9;
  controls.enableZoom = false;         // la rueda mueve la página hasta que se hace clic en la escena
  controls.zoomSpeed = 0.8;
  canvas.style.touchAction = 'pan-y';  // OrbitControls lo pone en 'none'; así el dedo sigue desplazando la página
  controls.addEventListener('change', () => {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -BOARD_W / 2, BOARD_W / 2);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -BOARD_D / 2, BOARD_D / 2);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0, 4);
  });

  function viewFor(focus) {
    const [c0, c1] = focus;
    const whole = c1 - c0 > 50;
    const span = Math.max(c1 - c0 + 8, 18);
    const v = THREE.MathUtils.degToRad(camera.fov) / 2;
    const dist = Math.max((span / 2) / (Math.tan(v) * camera.aspect), 31) * 1.04;
    const el = THREE.MathUtils.degToRad(whole ? 58 : 48), az = whole ? 0 : 0.28;
    const target = V((c0 + c1) / 2 - CX, 0.5, 0.4);
    const position = V(
      target.x + dist * Math.sin(az) * Math.cos(el),
      target.y + dist * Math.sin(el),
      target.z + dist * Math.cos(az) * Math.cos(el),
    );
    return { target, position };
  }
  let flight = [], userMoved = false;
  function stopFlight() { flight.forEach((t) => t.kill()); flight = []; }
  function flyTo(focus, instant = false) {
    stopFlight();
    userMoved = false;
    const { target, position } = viewFor(focus);
    if (instant) { camera.position.copy(position); controls.target.copy(target); controls.update(); return; }
    const o = { duration: 1.2, ease: 'power3.inOut' };
    flight = [
      gsap.to(camera.position, { x: position.x, y: position.y, z: position.z, ...o }),
      gsap.to(controls.target, { x: target.x, y: target.y, z: target.z, ...o }),
    ];
  }
  controls.addEventListener('start', () => { stopFlight(); userMoved = true; });
  stage.onResize = () => { if (!userMoved) flyTo(STEPS[guide.step - 1].focus, true); };

  // ── Pasos ───────────────────────────────────────────────────────────
  let tweens = [];
  function applyStep(step, prev) {
    tweens.forEach((t) => t.kill());
    tweens = [];
    const fresh = [];
    for (const it of items) {
      if (it.step > step) { it.obj.visible = false; continue; }  // al retroceder, se oculta lo posterior
      if (it.kind === 'part') it.obj.position.y = 0; else it.obj.geometry.setDrawRange(0, it.total);
      it.obj.visible = true;
      if (it.step === step && step > prev) fresh.push(it);
    }
    // Las piezas nuevas caen con un pequeño rebote; después se trazan los cables nuevos.
    const newParts = fresh.filter((it) => it.kind === 'part');
    const newWires = fresh.filter((it) => it.kind === 'wire');
    newParts.forEach((it, i) => {
      it.obj.visible = false;
      tweens.push(gsap.fromTo(it.obj.position, { y: 9 }, {
        y: 0, duration: 0.8, ease: 'bounce.out', delay: 0.35 + i * 0.1,
        onStart: () => { it.obj.visible = true; },
      }));
    });
    const wireDelay = 0.35 + (newParts.length ? newParts.length * 0.1 + 0.45 : 0);
    newWires.forEach((it, i) => {
      it.obj.visible = false;
      const state = { p: 0 };
      tweens.push(gsap.to(state, {
        p: 1, duration: 0.6, ease: 'power2.inOut', delay: wireDelay + i * 0.08,
        onStart: () => { drawWire(it, 0); it.obj.visible = true; },
        onUpdate: () => drawWire(it, state.p),
        onComplete: () => it.obj.geometry.setDrawRange(0, it.total),
      }));
    });
    updateLeds();
    updateLabel();
  }

  // ── LED según el contador (solo en la prueba final) ─────────────────
  function updateLeds() {
    const active = guide.step === LAST_STEP;
    for (const [name, l] of Object.entries(leds)) l.target = active && counter.light === name ? LED_ON[name] : LED_OFF;
  }

  // ── Accesibilidad ───────────────────────────────────────────────────
  canvas.setAttribute('role', 'img');
  function updateLabel() {
    const s = STEPS[guide.step - 1];
    let label = `Protoboard en 3D. Paso ${guide.step} de ${LAST_STEP}: ${s.title}.`;
    if (guide.step === LAST_STEP) label += ` El LED ${LIGHT_LABEL[counter.light].toLowerCase()} está encendido.`;
    label += ' El dibujo 2D y la lista de conexiones muestran lo mismo.';
    canvas.setAttribute('aria-label', label);
  }

  // ── Controles en pantalla ───────────────────────────────────────────
  const coarse = matchMedia('(any-pointer: coarse)').matches;
  const ui = document.createElement('div');
  ui.className = 'stage3d__ui';
  ui.innerHTML = `
    <p class="stage3d__hint">${coarse
      ? 'Toca «Activar giro táctil» para girar y acercar con los dedos sin mover la página.'
      : 'Arrastra para girar. Haz clic en la escena y usa la rueda para acercar.'}</p>
    <div class="stage3d__buttons">
      ${coarse ? '<button type="button" class="btn btn--small" data-3d="touch" aria-pressed="false">Activar giro táctil</button>' : ''}
      <button type="button" class="btn btn--small" data-3d="reset">Restablecer vista</button>
    </div>`;
  container.appendChild(ui);
  const touchBtn = ui.querySelector('[data-3d="touch"]');
  let touchActive = false, zoomActive = false;
  function refreshInteraction() {
    const active = touchActive || zoomActive;
    controls.enableZoom = active;
    canvas.style.touchAction = touchActive ? 'none' : 'pan-y';
    container.classList.toggle('is-active', active);
    // Mientras la escena está activa, Lenis no desplaza la página con la rueda sobre ella.
    if (active) container.setAttribute('data-lenis-prevent', ''); else container.removeAttribute('data-lenis-prevent');
  }
  touchBtn?.addEventListener('click', () => {
    touchActive = !touchActive;
    touchBtn.setAttribute('aria-pressed', String(touchActive));
    touchBtn.textContent = touchActive ? 'Bloquear giro táctil' : 'Activar giro táctil';
    refreshInteraction();
  });
  ui.querySelector('[data-3d="reset"]').addEventListener('click', () => flyTo(STEPS[guide.step - 1].focus));
  // Fase de captura: se decide antes de que OrbitControls reciba el evento.
  const onPointerDown = (e) => {
    if (e.target !== canvas) return;
    if (e.pointerType === 'touch') { controls.enabled = touchActive; return; }
    controls.enabled = true;
    if (!zoomActive) { zoomActive = true; refreshInteraction(); }
  };
  const onPointerLeave = (e) => { if (e.pointerType !== 'touch' && zoomActive) { zoomActive = false; refreshInteraction(); } };
  container.addEventListener('pointerdown', onPointerDown, true);
  container.addEventListener('pointerleave', onPointerLeave);

  // ── Suscripciones ───────────────────────────────────────────────────
  const onStep = ({ detail: { step, prev, data } }) => { applyStep(step, prev); flyTo(data.focus); };
  const onChange = () => { updateLeds(); if (guide.step === LAST_STEP) updateLabel(); };
  guide.addEventListener('step', onStep);
  counter.addEventListener('change', onChange);

  // Estado inicial: el paso actual, sin animar. La primera vez que la escena se ve, se reproduce su llegada.
  flyTo(STEPS[guide.step - 1].focus, true);
  applyStep(guide.step, guide.step);
  let stepAtMount = guide.step;
  const firstSight = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    firstSight.disconnect();
    if (guide.step === stepAtMount) applyStep(guide.step, guide.step - 1);
  }, { threshold: 0.35 });
  firstSight.observe(container);
  guide.addEventListener('step', () => { stepAtMount = -1; }, { once: true });

  stage.onFrame = (dt) => {
    controls.update();
    const k = 1 - Math.exp(-dt * 11);
    let glow = 0;
    for (const l of Object.values(leds)) {
      l.current += (l.target - l.current) * k;
      l.mat.emissiveIntensity = l.current;
      glow = Math.max(glow, l.current);
    }
    bloomPass.enabled = glow > 0.3;
  };

  return {
    dispose() {
      guide.removeEventListener('step', onStep);
      counter.removeEventListener('change', onChange);
      container.removeEventListener('pointerdown', onPointerDown, true);
      container.removeEventListener('pointerleave', onPointerLeave);
      firstSight.disconnect();
      tweens.forEach((t) => t.kill());
      stopFlight();
      controls.dispose();
      ui.remove();
      stage.dispose();
    },
  };
}
