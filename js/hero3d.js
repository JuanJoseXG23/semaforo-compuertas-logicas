// Semáforo 3D del hero. Geometrías simples, luces emisivas y bloom.
// No tiene temporizador propio: cambia de luz solo cuando `counter` emite 'change',
// así que sigue los tiempos reales (5 s rojo, 4 s verde, 1 s amarillo).
import { createStage } from './stage3d.js';
import { LIGHT_COLOR } from './state.js';

// Intensidad emisiva de cada luz encendida (ajustada para que las tres superen el umbral del bloom).
const ON = { rojo: 3.6, amarillo: 1.6, verde: 2.1 };
const OFF = 0.035;
const LAMP_Y = { rojo: 1.3, amarillo: 0, verde: -1.3 };

export function mount(container, ctx) {
  const { counter } = ctx;
  const stage = createStage(container, { fov: 34, background: 0x0b0f17, bloom: { strength: 0.5, radius: 0.4, threshold: 0.8 } });
  const { THREE, scene, camera, canvas } = stage;

  // Accesibilidad: el contenedor es la "imagen"; views.js mantiene su aria-label al día.
  container.setAttribute('role', 'img');
  if (!container.hasAttribute('aria-label')) container.setAttribute('aria-label', 'Semáforo en 3D.');
  canvas.setAttribute('aria-hidden', 'true');

  // ── Luces (pocas): ambiente, una direccional y un punto de color que sigue a la lámpara activa ──
  scene.add(new THREE.HemisphereLight(0xcfdcff, 0x1a2233, 1.8));
  const key = new THREE.DirectionalLight(0xffffff, 3);
  key.position.set(3, 5, 6);
  scene.add(key);
  const glow = new THREE.PointLight(LIGHT_COLOR[counter.light], 0, 7, 1.6);
  scene.add(glow);

  // ── Modelo ──────────────────────────────────────────────────────────
  const rig = new THREE.Group();
  scene.add(rig);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x34425a, roughness: 0.6, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a2231, roughness: 0.8, metalness: 0.1, side: THREE.DoubleSide });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x46536a, roughness: 0.55, metalness: 0.3 });

  const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.2, 1), bodyMat);
  rig.add(housing);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 4.6, 0.08), darkMat);
  back.position.z = -0.5;
  rig.add(back);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.5, 0.25, 20), bodyMat);
  cap.position.y = 2.22;
  rig.add(cap);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.7, 20), poleMat);
  pole.position.y = -2.95;
  rig.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.2, 28), poleMat);
  base.position.y = -3.85;
  rig.add(base);

  // Geometrías compartidas por las tres lámparas.
  const lensGeo = new THREE.SphereGeometry(0.5, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.54, 0.06, 10, 36);
  const visorGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.75, 28, 1, true, Math.PI / 2, Math.PI);
  const lamps = {};
  for (const name of ['rojo', 'amarillo', 'verde']) {
    const color = new THREE.Color(LIGHT_COLOR[name]);
    const mat = new THREE.MeshStandardMaterial({
      color: color.clone().multiplyScalar(0.18), emissive: color, emissiveIntensity: OFF,
      roughness: 0.25, metalness: 0,
    });
    const lens = new THREE.Mesh(lensGeo, mat);
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1, 0.4, 1); // lente achatada (el eje Y local apunta al frente)
    lens.position.set(0, LAMP_Y[name], 0.5);
    const ring = new THREE.Mesh(ringGeo, darkMat);
    ring.position.set(0, LAMP_Y[name], 0.51);
    const visor = new THREE.Mesh(visorGeo, darkMat);
    visor.rotation.x = Math.PI / 2;
    visor.position.set(0, LAMP_Y[name], 0.5 + 0.37);
    rig.add(lens, ring, visor);
    lamps[name] = { mat, current: OFF, target: OFF };
  }

  // ── Estado: una sola fuente de verdad ───────────────────────────────
  let activeLight = counter.light;
  const glowColor = new THREE.Color(LIGHT_COLOR[activeLight]);
  function setLight(light) {
    activeLight = light;
    for (const [name, l] of Object.entries(lamps)) l.target = name === light ? ON[name] : OFF;
    glowColor.set(LIGHT_COLOR[light]);
  }
  setLight(activeLight);
  for (const l of Object.values(lamps)) { l.current = l.target; l.mat.emissiveIntensity = l.current; }
  glow.position.set(0, LAMP_Y[activeLight], 1.7);
  const onChange = (e) => setLight(e.detail.light);
  counter.addEventListener('change', onChange);

  // ── Encuadre según la proporción del contenedor ─────────────────────
  const CENTER_Y = -0.8, MODEL_H = 6.7, MODEL_W = 3.2;
  stage.onResize = () => {
    const v = THREE.MathUtils.degToRad(camera.fov) / 2;
    const dV = (MODEL_H / 2) / Math.tan(v);
    const dH = (MODEL_W / 2) / (Math.tan(v) * camera.aspect);
    camera.position.set(0, CENTER_Y + 0.4, Math.max(dV, dH) * 1.06);
    camera.lookAt(0, CENTER_Y, 0);
  };
  stage.onResize();

  // ── Leve rotación con el mouse o el dedo ────────────────────────────
  const pointer = { x: 0, y: 0 };
  const onPointer = (e) => {
    pointer.x = THREE.MathUtils.clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
    pointer.y = THREE.MathUtils.clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  const BASE_YAW = -0.32, MAX_YAW = 0.38, MAX_PITCH = 0.1;
  rig.rotation.y = BASE_YAW;

  stage.onFrame = (dt, t) => {
    const k = 1 - Math.exp(-dt * 4);   // suavizado de la rotación
    const kl = 1 - Math.exp(-dt * 11); // suavizado de las luces (≈ 0,2 s, sin parpadeo)
    const yaw = BASE_YAW + pointer.x * MAX_YAW + Math.sin(t * 0.5) * 0.04;
    const pitch = pointer.y * MAX_PITCH;
    rig.rotation.y += (yaw - rig.rotation.y) * k;
    rig.rotation.x += (pitch - rig.rotation.x) * k;
    let on = 0;
    for (const [name, l] of Object.entries(lamps)) {
      l.current += (l.target - l.current) * kl;
      l.mat.emissiveIntensity = l.current;
      if (name === activeLight) on = l.current / ON[name];
    }
    glow.color.lerp(glowColor, kl);
    glow.intensity = 5 * on;
    glow.position.y += (LAMP_Y[activeLight] - glow.position.y) * kl;
  };

  return {
    dispose() {
      counter.removeEventListener('change', onChange);
      window.removeEventListener('pointermove', onPointer);
      stage.dispose();
    },
  };
}
