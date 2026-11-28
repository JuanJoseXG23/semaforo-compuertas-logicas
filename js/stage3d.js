// Base compartida por las dos escenas 3D (hero3d.js y board3d.js):
// renderer, compositor con bloom, tamaño con ResizeObserver y un bucle de render
// que se PAUSA cuando el contenedor no está en pantalla o la pestaña está oculta.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const isMobile = () => matchMedia('(max-width: 719px), (pointer: coarse)').matches;

/**
 * @param {HTMLElement} container
 * @param {{ fov?: number, background?: number, bloom?: { strength: number, radius: number, threshold: number } }} opts
 * Lanza un error si no se puede crear el contexto WebGL (main.js se queda entonces con el 2D).
 */
export function createStage(container, { fov = 40, background = 0x0b0f17, bloom = { strength: 0.9, radius: 0.6, threshold: 1 } } = {}) {
  const mobile = isMobile();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  } catch (err) {
    throw new Error(`No se pudo crear el contexto WebGL: ${err?.message || err}`);
  }
  if (!renderer.getContext() || renderer.getContext().isContextLost()) {
    renderer.dispose();
    throw new Error('El contexto WebGL no está disponible.');
  }
  const pixelRatio = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // así el fondo coincide exactamente con el de la página

  const canvas = renderer.domElement;
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 400);

  // El compositor trabaja en media precisión flotante: los emisivos > 1 son los únicos que superan el umbral del bloom.
  const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: mobile ? 0 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(pixelRatio);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), bloom.strength, bloom.radius, bloom.threshold);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const stage = {
    THREE, renderer, canvas, scene, camera, composer, bloomPass, mobile,
    width: 0, height: 0,
    /** Se llama en cada cuadro con (dt en segundos, tiempo en segundos). */
    onFrame: null,
    /** Se llama cuando cambia el tamaño. */
    onResize: null,
    dispose,
  };

  // ── Tamaño ──────────────────────────────────────────────────────────
  function resize() {
    const w = Math.round(container.clientWidth), h = Math.round(container.clientHeight);
    if (w < 2 || h < 2 || (w === stage.width && h === stage.height)) return;
    stage.width = w; stage.height = h;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    stage.onResize?.(w, h);
    if (!running) renderOnce();
    update();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  // ── Bucle: solo corre si se ve ──────────────────────────────────────
  let inView = false, running = false, raf = 0, last = 0, lost = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
    last = now;
    stage.onFrame?.(dt, now / 1000);
    composer.render(dt);
  }
  function renderOnce() {
    if (!stage.width || lost) return;
    stage.onFrame?.(0, performance.now() / 1000);
    composer.render(0);
  }
  function update() {
    const should = inView && !document.hidden && stage.width > 0 && !lost;
    if (should === running) return;
    running = should;
    if (running) { last = performance.now(); raf = requestAnimationFrame(frame); }
    else cancelAnimationFrame(raf);
  }
  const io = new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1].isIntersecting;
    update();
  }, { rootMargin: '80px 0px' });
  io.observe(container);
  const onVisibility = () => update();
  document.addEventListener('visibilitychange', onVisibility);

  const onLost = (e) => { e.preventDefault(); lost = true; update(); };
  const onRestored = () => { lost = false; update(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  function dispose() {
    cancelAnimationFrame(raf);
    running = false;
    ro.disconnect(); io.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    scene.traverse((o) => {
      o.geometry?.dispose?.();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach((m) => { m.map?.dispose?.(); m.dispose?.(); });
    });
    target.dispose();
    composer.dispose?.();
    renderer.dispose();
    canvas.remove();
  }

  resize();
  return stage;
}
