// Datos compartidos de la protoboard: los usan la vista 2D (board2d.js) y la 3D (board3d.js).
// Unidad = 1 paso de 2,54 mm. Columna 1–63 → x. Filas → y.
// Huecos: 'a5', 'j19' (filas a–j) o rieles 'tp12' (+4,5 V arriba), 'tn12' (GND arriba),
// 'bn12' (GND abajo), 'bp12' (+4,5 V abajo).

export const BOARD = { cols: 63, width: 65, height: 17 };

export const ROW_Y = { tp: 0, tn: 1, a: 3, b: 4, c: 5, d: 6, e: 7, f: 9, g: 10, h: 11, i: 12, j: 13, bn: 15, bp: 16 };

export function parseHole(hole) {
  const m = /^(tp|tn|bp|bn|[a-j])(\d+)$/.exec(hole);
  if (!m) throw new Error(`Hueco inválido: ${hole}`);
  return { row: m[1], col: Number(m[2]) };
}

/** Coordenadas del hueco en unidades de protoboard. */
export function holeXY(hole) {
  const { row, col } = parseHole(hole);
  return { x: col, y: ROW_Y[row] };
}

/**
 * Pines de un DIP que cruza el canal central con la muesca a la izquierda:
 * pines 1…n/2 en la fila f (de izquierda a derecha), n/2+1…n en la fila e (de derecha a izquierda).
 */
export function chipPins(chip) {
  const half = chip.pins / 2;
  const out = [];
  for (let p = 1; p <= chip.pins; p++) {
    const hole = p <= half ? `f${chip.col + p - 1}` : `e${chip.col + (chip.pins - p)}`;
    out.push({ pin: p, name: chip.pinNames[p - 1], hole });
  }
  return out;
}

export const COMPONENTS = [
  // ── Paso 2: reloj 555 ───────────────────────────────────────────────
  { id: 'U1', type: 'chip', label: 'NE555', name: 'Temporizador 555', pins: 8, col: 4, step: 2,
    pinNames: ['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THR', 'DIS', 'VCC'] },
  { id: 'R1', type: 'resistor', value: '10 kΩ', bands: ['#8b4513', '#111', '#ff8c00', '#d4af37'], from: 'tp5', to: 'c5', step: 2 },
  { id: 'R2', type: 'resistor', value: '68 kΩ', bands: ['#1e88e5', '#9e9e9e', '#ff8c00', '#d4af37'], from: 'd5', to: 'd6', step: 2 },
  { id: 'C1', type: 'capacitor', kind: 'electrolytic', value: '10 µF', from: 'h5', to: 'bn5', step: 2 },
  { id: 'C2', type: 'capacitor', kind: 'ceramic', value: '10 nF', from: 'a7', to: 'tn7', step: 2 },

  // ── Paso 3: contador 74HC4017 ───────────────────────────────────────
  { id: 'U2', type: 'chip', label: '74HC4017', name: 'Contador decimal', pins: 16, col: 12, step: 3,
    pinNames: ['Q5', 'Q1', 'Q0', 'Q2', 'Q6', 'Q7', 'Q3', 'GND', 'Q8', 'Q4', 'Q9', 'CO', 'CP1', 'CP0', 'MR', 'VCC'] },

  // ── Paso 4: compuertas OR 74HC32 ────────────────────────────────────
  { id: 'U3', type: 'chip', label: '74HC32', name: 'Cuatro compuertas OR', pins: 14, col: 26, step: 4,
    pinNames: ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC'] },

  // ── Paso 5: inversor 74HC04 ─────────────────────────────────────────
  { id: 'U4', type: 'chip', label: '74HC04', name: 'Seis inversores NOT', pins: 14, col: 37, step: 5,
    pinNames: ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC'] },

  // ── Paso 6: LED y resistencias ──────────────────────────────────────
  { id: 'L1', type: 'led', color: 'rojo', anode: 'i50', cathode: 'i51', step: 6 },
  { id: 'R3', type: 'resistor', value: '330 Ω', bands: ['#ff8c00', '#ff8c00', '#8b4513', '#d4af37'], from: 'j51', to: 'bn51', step: 6 },
  { id: 'L2', type: 'led', color: 'amarillo', anode: 'i54', cathode: 'i55', step: 6 },
  { id: 'R4', type: 'resistor', value: '330 Ω', bands: ['#ff8c00', '#ff8c00', '#8b4513', '#d4af37'], from: 'j55', to: 'bn55', step: 6 },
  { id: 'L3', type: 'led', color: 'verde', anode: 'i58', cathode: 'i59', step: 6 },
  { id: 'R5', type: 'resistor', value: '330 Ω', bands: ['#ff8c00', '#ff8c00', '#8b4513', '#d4af37'], from: 'j59', to: 'bn59', step: 6 },
];

const RED = '#e53935', BLACK = '#263238', YEL = '#fdd835', BLUE = '#1e88e5', GRN = '#43a047', ORG = '#fb8c00', WHT = '#eceff1';

export const WIRES = [
  // Paso 1: unir los rieles de arriba y de abajo
  { id: 'w-p', from: 'tp62', to: 'bp62', color: RED, step: 1, note: '+4,5 V arriba ↔ +4,5 V abajo' },
  { id: 'w-n', from: 'tn61', to: 'bn61', color: BLACK, step: 1, note: 'GND arriba ↔ GND abajo' },

  // Paso 2: 555
  { id: 'w-555-vcc', from: 'tp4', to: 'a4', color: RED, step: 2, note: 'Pin 8 (VCC) a +4,5 V' },
  { id: 'w-555-gnd', from: 'j4', to: 'bn4', color: BLACK, step: 2, note: 'Pin 1 (GND) a tierra' },
  { id: 'w-555-rst', from: 'j7', to: 'bp7', color: RED, step: 2, note: 'Pin 4 (RESET) a +4,5 V' },
  { id: 'w-555-26', from: 'g5', to: 'c6', color: WHT, step: 2, note: 'Une el pin 2 con el pin 6' },

  // Paso 3: 4017
  { id: 'w-4017-vcc', from: 'tp12', to: 'a12', color: RED, step: 3, note: 'Pin 16 (VCC) a +4,5 V' },
  { id: 'w-4017-gnd', from: 'j19', to: 'bn19', color: BLACK, step: 3, note: 'Pin 8 (GND) a tierra' },
  { id: 'w-4017-cp1', from: 'a15', to: 'tn15', color: BLACK, step: 3, note: 'Pin 13 (CP1, habilitación) a tierra' },
  { id: 'w-4017-mr', from: 'a13', to: 'tn13', color: BLACK, step: 3, note: 'Pin 15 (MR, reinicio) a tierra' },
  { id: 'w-clk', from: 'h6', to: 'b14', color: YEL, step: 3, note: 'Salida del 555 (pin 3) al reloj del 4017 (pin 14)' },

  // Paso 4: 74HC32
  { id: 'w-32-vcc', from: 'tp26', to: 'a26', color: RED, step: 4, note: 'Pin 14 (VCC) a +4,5 V' },
  { id: 'w-32-gnd', from: 'j32', to: 'bn32', color: BLACK, step: 4, note: 'Pin 7 (GND) a tierra' },
  { id: 'w-q5', from: 'i12', to: 'i26', color: GRN, step: 4, note: 'Q5 → 1A' },
  { id: 'w-q6', from: 'j16', to: 'j27', color: GRN, step: 4, note: 'Q6 → 1B' },
  { id: 'w-1y', from: 'h28', to: 'h29', color: BLUE, step: 4, note: '1Y (Q5+Q6) → 2A' },
  { id: 'w-q7', from: 'g17', to: 'g30', color: GRN, step: 4, note: 'Q7 → 2B' },
  { id: 'w-2y', from: 'g31', to: 'd31', color: BLUE, step: 4, note: '2Y → 3A' },
  { id: 'w-q8', from: 'b19', to: 'c30', color: GRN, step: 4, note: 'Q8 → 3B' },
  { id: 'w-3y', from: 'b32', to: 'b28', color: BLUE, step: 4, note: '3Y (verde) → 4A' },
  { id: 'w-q9', from: 'c17', to: 'c27', color: ORG, step: 4, note: 'Q9 → 4B' },

  // Paso 5: 74HC04
  { id: 'w-04-vcc', from: 'tp37', to: 'a37', color: RED, step: 5, note: 'Pin 14 (VCC) a +4,5 V' },
  { id: 'w-04-gnd', from: 'j43', to: 'bn43', color: BLACK, step: 5, note: 'Pin 7 (GND) a tierra' },
  { id: 'w-4y', from: 'd29', to: 'g37', color: BLUE, step: 5, note: '4Y → entrada del inversor (1A)' },
  { id: 'w-04-u3', from: 'j39', to: 'bn39', color: BLACK, step: 5, note: 'Entrada sin uso 2A (pin 3) a tierra' },
  { id: 'w-04-u5', from: 'j41', to: 'bn41', color: BLACK, step: 5, note: 'Entrada sin uso 3A (pin 5) a tierra' },
  { id: 'w-04-u4', from: 'a42', to: 'tn42', color: BLACK, step: 5, note: 'Entrada sin uso 4A (pin 9) a tierra' },
  { id: 'w-04-u6', from: 'a40', to: 'tn40', color: BLACK, step: 5, note: 'Entrada sin uso 5A (pin 11) a tierra' },
  { id: 'w-04-u2', from: 'a38', to: 'tn38', color: BLACK, step: 5, note: 'Entrada sin uso 6A (pin 13) a tierra' },

  // Paso 6: señales a los LED
  { id: 'w-rojo', from: 'h38', to: 'h50', color: RED, step: 6, note: 'Salida del inversor (ROJO) al LED rojo' },
  { id: 'w-amarillo', from: 'b17', to: 'h54', color: YEL, step: 6, note: 'Q9 (AMARILLO) al LED amarillo' },
  { id: 'w-verde', from: 'a32', to: 'h58', color: GRN, step: 6, note: '3Y (VERDE) al LED verde' },
];

/** Pasos de la guía. `focus` = rango de columnas al que debe volar la cámara. */
export const STEPS = [
  { n: 1, title: 'Alimentación', focus: [1, 63],
    text: 'Conecta el portapilas de 4,5 V (3 pilas AA): el positivo al riel rojo (+) de arriba y el negativo al riel azul (−). Luego une los rieles de arriba con los de abajo con dos cables, para tener 4,5 V y tierra en ambos lados.' },
  { n: 2, title: 'Reloj con el 555', focus: [1, 10],
    text: 'Coloca el 555 sobre el canal central, con la muesca a la izquierda. R1 (10 kΩ) va de +4,5 V al pin 7; R2 (68 kΩ) va del pin 7 al pin 6. Une los pines 2 y 6, y pon C1 (10 µF) entre el pin 2 y tierra, con la pata larga (+) hacia el pin. C2 (10 nF) va del pin 5 a tierra. Así el 555 entrega un pulso de 1 Hz por el pin 3.' },
  { n: 3, title: 'Contador 74HC4017', focus: [9, 22],
    text: 'Coloca el 4017 con la muesca a la izquierda. Alimenta el pin 16 con +4,5 V y el pin 8 con tierra. Conecta a tierra los pines 13 (habilitación) y 15 (reinicio). Lleva la salida del 555 (pin 3) al pin 14, la entrada de reloj. Con cada pulso, el "1" pasa de Q0 a Q1, luego a Q2… hasta Q9 y vuelve a empezar.' },
  { n: 4, title: 'Compuertas OR 74HC32', focus: [10, 34],
    text: 'El 74HC32 trae cuatro compuertas OR. Van en cadena: la primera junta Q5+Q6; la segunda suma Q7 a ese resultado, y la tercera suma Q8. Su salida es la señal VERDE (cuentas 5 a 8). La cuarta junta VERDE con Q9: su salida vale 1 cuando el semáforo NO está en rojo.' },
  { n: 5, title: 'Inversor 74HC04', focus: [27, 45],
    text: 'El inversor convierte "no está en rojo" en "está en rojo": ROJO = NOT(VERDE + Q9). Conecta la salida de la cuarta OR (pin 11 del 74HC32) a la entrada 1A del 74HC04. Lleva a tierra las entradas que no uses: en los chips CMOS, una entrada al aire puede causar fallas y consumo extra.' },
  { n: 6, title: 'Los tres LED', focus: [36, 62],
    text: 'Cada LED lleva su resistencia de 330 Ω hacia tierra. La pata larga (ánodo) recibe la señal: el rojo, la salida del inversor; el amarillo, Q9 directamente; el verde, la salida de la tercera OR.' },
  { n: 7, title: 'Prueba final', focus: [1, 63],
    text: 'Revisa la orientación de los chips y de C1, y conecta la alimentación. Deberías ver 5 s en rojo, 4 s en verde y 1 s en amarillo, en bucle. Si nada enciende, mide unos 4,5 V entre los pines VCC y GND de cada chip.' },
];

export const PARTS = [
  { qty: 1, name: 'Temporizador NE555 (DIP-8)' },
  { qty: 1, name: 'Contador decimal 74HC4017 (DIP-16)' },
  { qty: 1, name: 'Cuatro compuertas OR 74HC32 (DIP-14)' },
  { qty: 1, name: 'Seis inversores 74HC04 (DIP-14)' },
  { qty: 1, name: 'Resistencia de 10 kΩ (R1)' },
  { qty: 1, name: 'Resistencia de 68 kΩ (R2)' },
  { qty: 3, name: 'Resistencias de 330 Ω (para los LED)' },
  { qty: 1, name: 'Condensador electrolítico de 10 µF (C1)' },
  { qty: 1, name: 'Condensador cerámico de 10 nF (C2)' },
  { qty: 3, name: 'LED de 5 mm: rojo, amarillo y verde' },
  { qty: 1, name: 'Protoboard de 830 puntos' },
  { qty: 1, name: 'Portapilas de 4,5 V (3 pilas AA de 1,5 V)' },
  { qty: 30, name: 'Cables de puente (aprox.)' },
];
