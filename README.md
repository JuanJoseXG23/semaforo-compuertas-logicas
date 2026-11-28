# Semáforo con compuertas lógicas

Sitio educativo e interactivo que explica cómo armar un semáforo digital con un **555**, un contador **74HC4017** y compuertas **OR (74HC32)** y **NOT (74HC04)**. Incluye un simulador, una tabla de verdad, un diagrama de tiempos y una guía de armado en la protoboard, en 2D y 3D.

## Cómo funciona el circuito

| Bloque | Función |
|---|---|
| 555 astable | Reloj de ≈ 1 Hz (R1 = 10 kΩ, R2 = 68 kΩ, C1 = 10 µF → f ≈ 1,44 / ((R1 + 2·R2)·C1) ≈ 0,99 Hz) |
| 74HC4017 | Cuenta de 0 a 9; solo una salida (Q0–Q9) vale 1 a la vez |
| 74HC32 | En cadena: A = Q5+Q6 · B = A+Q7 · **VERDE** = B+Q8 · D = VERDE+Q9 |
| 74HC04 | **ROJO** = NOT D |
| — | **AMARILLO** = Q9 |

El resultado es un ciclo de 10 s: **5 s en rojo** (Q0–Q4), **4 s en verde** (Q5–Q8) y **1 s en amarillo** (Q9). Se alimenta con pilas de 4,5 V. Cada LED lleva una resistencia de 330 Ω (≈ 7,6 mA). Las entradas sin uso del 74HC04 van a tierra.

## Ejecutar en local

Los módulos ES necesitan un servidor; abrir el archivo con `file://` no funciona.

```bash
# Opción 1
python -m http.server 8080
# Opción 2
npx http-server -p 8080 -c-1
```

Luego abre <http://localhost:8080>.

## Estructura

```
index.html          Contenido, metaetiquetas e import map (versiones fijas de jsDelivr)
styles.css          Estilos mobile-first
assets/favicon.svg  Favicon de semáforo
js/main.js          Punto de entrada: conecta el estado con las vistas y decide entre 3D y 2D
js/state.js         ÚNICA fuente de verdad: el contador 0–9 (reloj, paso, velocidad)
js/sim2d.js         Esquema SVG del simulador
js/views.js         Hero 2D, estado en texto, tabla de verdad y diagrama de tiempos
js/board-data.js    Componentes, cables y pasos de la protoboard (compartidos entre 2D y 3D)
js/board2d.js       Protoboard en SVG
js/guide.js         Controlador de los pasos de armado
js/anim.js          Animaciones GSAP, ScrollTrigger y Lenis (carga diferida)
js/hero3d.js        Semáforo 3D con Three.js y bloom (carga diferida)
js/board3d.js       Protoboard 3D con OrbitControls (carga diferida)
js/stage3d.js       Base común de las escenas 3D: renderer, bloom, ajuste de tamaño y pausa
```

### Única fuente de verdad

`counter` (en `js/state.js`) emite `change`, `clock`, `run` y `speed`. El simulador, el hero, la tabla, el diagrama de tiempos y las escenas 3D solo escuchan esos eventos; ninguno guarda su propio estado del semáforo.

## Rendimiento y accesibilidad

- Three.js se importa de forma dinámica solo cuando su sección está cerca de verse. La primera pintura usa SVG.
- Con `prefers-reduced-motion`, en dispositivos sin WebGL o en gama baja (poca memoria o modo de ahorro de datos), se muestra solo la versión 2D.
- El render 3D se pausa fuera de pantalla y con la pestaña oculta.
- Velocidad máxima del reloj: 2 Hz. Nada parpadea más de 3 veces por segundo.
- El estado de cada luz también aparece escrito, no solo con color. Los SVG y los lienzos tienen `aria-label` o `title`/`desc`, y todo se puede usar con el teclado: en la guía, las flechas ← y → cambian de paso, y en la tabla, Enter salta a una fila.
- Sin rastreadores ni analítica.

## Despliegue

Es un sitio estático: sube la carpeta tal cual a GitHub Pages, Netlify, Cloudflare Pages o cualquier servidor web.
