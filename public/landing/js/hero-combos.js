/* Combinaciones de gráficas del inicio. Se turnan en una cuadrícula de dos filas, cada una con su tramo de la canción
   de referencia (2 compases seguidos por combinación). La usan app.js (para acomodarlas) y el grabador
   (tools/visual-capture, para grabar cada gráfica justo al tamaño de su lugar). Si cambias algo, vuelve a grabar.
   Cada fila: [gráfica del programa, fracción del ancho]. */
export const STAGE = { w: 1240, h: 540 };
export const BARS = 2;

// 17 gráficas, ninguna se repite entre combinaciones. La mascota de Hyro ya no va en las gráficas del inicio.
// Espectro y VU Moderno quedan fuera: eran lo más pesado de dibujar en el celular (con ellos la primera combinación iba
// a unos 15 cuadros por segundo; sin ellos, a unos 50). El espectrograma también salió. Antes la fila de arriba de la
// combinación 1 era [['spectrogram', .33], ['spectrum', .37], ['vumodern', .30]]: para volver a ponerla, cámbiala y
// vuelve a grabar la combinación 1 (los .hvt de esas tres siguen en traces/).
export const COMBOS = [
  [[['particles', .4], ['prism', .6]], [['pixelorb', .6], ['dynamics', .4]]],
  [[['rgbwaves', .44], ['storm', .28], ['comet', .28]], [['dna', .56], ['ephemeris', .44]]],
  [[['wavetrail', .62], ['membrane', .38]], [['phasecore', .45], ['tunerpiano', .55]]],
  [[['threads', .5], ['sparks', .5]], [['synapse', .55], ['mirror', .45]]],
];
// La que se ve primero: Ondas cromáticas, Tormenta y Estela de luz. De ahí siguen en orden (3, 4 y 1) y vuelven a
// empezar; como cada una tiene el tramo de canción que sigue al de la anterior, la canción no se corta.
export const FIRST = 1;
// Cada combinación es un solo video con todas sus gráficas en su lugar (traces/combo-cN-<tema>.webm/.mp4, 1240 × 540,
// sale de comboFrames() en tools/visual-capture y encode-combos.sh). El inicio y la tarjeta 01 de Funciones dibujan cada
// gráfica recortando su pedazo: un solo video en marcha por combinación en vez de 5 o 6 gráficas a la vez.
// Versión de los videos: súbela al volver a grabar (el navegador los guarda 4 horas).
export const V = 9;
export const comboVideo = (index, theme, webm) => `/landing/traces/combo-c${index + 1}-${theme}.${webm ? 'webm' : 'mp4'}?v=${V}`;
// la combinación y el lugar de una gráfica
export function findSlot(module) {
  for (let i = 0; i < COMBOS.length; i++) {
    const slot = slots(i).find(s => s.module === module);
    if (slot) return { index: i, slot };
  }
  return null;
}

/* Lugares en píxeles enteros (las líneas entre gráficas quedan nítidas). Franja e Individual (app.js) usan las mismas
   grabaciones: solo las reacomodan conservando la proporción de cada una. */
function place(rows, prefix, W, H) {
  const out = [];
  rows.forEach((row, r) => {
    const y0 = Math.round((H * r) / rows.length), y1 = Math.round((H * (r + 1)) / rows.length);
    let acc = 0;
    row.forEach(([module, f], i) => {
      const x0 = Math.round(acc * W);
      acc += f;
      const x1 = i === row.length - 1 ? W : Math.round(acc * W);
      out.push({ id: `${prefix}-${module}`, module, x: x0, y: y0, w: x1 - x0, h: y1 - y0, end: i === row.length - 1, bottom: r === rows.length - 1 });
    });
  });
  return out;
}
export const slots = (index, W = STAGE.w, H = STAGE.h) => place(COMBOS[index], `c${index + 1}`, W, H);
