// Barrido de cabeza antes de la foto frontal: postura natural (cabeceo que se asienta) y posición frontal
// (mediana del 0° del modelo, la simetría de la nariz y la versión de los ojos), y postura residual.
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../lib/extract-core.cjs');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);
// ruido determinista
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };

// cabeceo amortiguado alrededor de la postura natural p0, a 10 Hz, y después quieto
function nod(p0, { amp = 12, moveS = 2.4, holdS = 1.5, noise = 0.3 } = {}) {
  const out = [];
  for (let i = 0; i <= (moveS + holdS) * 10; i++) {
    const t = i / 10, u = Math.min(1, t / moveS);
    const p = t < moveS ? p0 + amp * (1 - u) * Math.sin(2 * Math.PI * t / 0.8) : p0;
    out.push({ t: t * 1000, pitch: p + noise * rnd() });
  }
  return out;
}
// giro a los lados (±amp) alrededor de 0 del modelo; la cara está de frente cuando el giro del modelo vale y0
function shake(y0, { amp = 12, n = 30, noseK = 0.01, eyeK = -0.0058, noseOff = 0, eyeOff = 0 } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = amp * Math.sin(2 * Math.PI * i / 15);
    out.push({ t: i * 100, yaw: y + 0.2 * rnd(), r2d: noseK * (y - y0) + noseOff + 0.001 * rnd(), version: eyeK * (y - y0) + eyeOff + 0.002 * rnd() });
  }
  return out;
}

test('cabeceo: no termina sin subir, bajar y quedarse quieto', () => {
  assert.equal(C.nodAnalyze([]).done, false);
  // quieto desde el principio: no hay barrido
  const still = nod(2, { amp: 0, moveS: 0.1, holdS: 3 });
  const r0 = C.nodAnalyze(still); assert.equal(r0.done, false); assert.equal(r0.settled, true);
  // moviéndose todavía: sube y baja, pero no se ha asentado
  const moving = nod(2).filter(s => s.t < 2000);
  const r1 = C.nodAnalyze(moving); assert.equal(r1.up && r1.down, true); assert.equal(r1.done, false);
  // completo
  const r2 = C.nodAnalyze(nod(2));
  assert.equal(r2.done, true); near(r2.ref, 2, 0.3, 'postura natural'); assert.ok(r2.sd < 0.8);
  // si solo sube (no baja por debajo de la postura final) no vale
  const upOnly = nod(0).map(s => ({ ...s, pitch: Math.max(0, s.pitch) }));
  assert.equal(C.nodAnalyze(upOnly).done, false);
});

test('cabeceo: la referencia es la postura final, no la media del movimiento', () => {
  // movimiento asimétrico (más hacia arriba) que se asienta en −3°
  const s = nod(-3, { amp: 14 }).map(q => q.t < 2400 && q.pitch > -3 ? { ...q, pitch: q.pitch + 4 } : q);
  const r = C.nodAnalyze(s);
  assert.equal(r.done, true); near(r.ref, -3, 0.3, 'postura natural');
});

test('giro: hace falta ir a los dos lados', () => {
  const half = shake(0).map(q => ({ ...q, yaw: Math.abs(q.yaw) }));
  const r = C.shakeAnalyze(half); assert.equal(r.done, false); assert.equal(r.left, true); assert.equal(r.right, false);
  assert.equal(C.shakeAnalyze(shake(0, { n: 8 })).done, false, 'pocas muestras');
});

test('giro: la nariz y los ojos coinciden → la referencia es su posición frontal (mediana con el modelo)', () => {
  const r = C.shakeAnalyze(shake(2));
  assert.equal(r.done, true);
  near(r.est.nose, 2, 0.2, 'nariz'); near(r.est.eyes, 2, 0.4, 'ojos'); assert.equal(r.est.model, 0);
  near(r.ref, 2, 0.4, 'referencia'); near(r.sd, 1, 0.3, '± (mitad de la dispersión)');
  const r0 = C.shakeAnalyze(shake(0));
  near(r0.ref, 0, 0.3, 'referencia en 0'); near(r0.sd, 0.5, 0.01, '± mínimo');
});

test('giro: una referencia discrepante (cara asimétrica) no manda: mediana', () => {
  // la nariz está desviada (asimetría facial): su cruce sale en +5°; modelo 0°, ojos 0,5°
  const r = C.shakeAnalyze(shake(0.5, { noseOff: -0.045 }));
  near(r.est.nose, 5, 0.4, 'nariz'); near(r.ref, 0.5, 0.4, 'mediana'); near(r.sd, 2.5, 0.3, '±');
});

test('giro: estimaciones no válidas se descartan', () => {
  // ojos que no se mueven (no miran a la cámara) y nariz con signo cambiado
  const s = shake(0).map(q => ({ ...q, version: 0.002 * rnd(), r2d: -q.r2d }));
  const r = C.shakeAnalyze(s);
  assert.equal(r.est.nose, null); assert.equal(r.est.eyes, null);
  assert.equal(r.ref, 0); assert.equal(r.sd, 1.5);
  // cruce fuera de ±8°: no se usa
  const far = C.shakeAnalyze(shake(11, { amp: 25 }));
  assert.equal(far.est.nose, null);
});

test('postura residual respecto a la referencia', () => {
  assert.deepEqual(C.poseResidual({ yaw: 3, pitch: -2 }, null), { yaw: 3, pitch: -2 });
  const r = C.poseResidual({ yaw: 3, pitch: -2 }, { yaw: 1, pitch: -5 });
  near(r.yaw, 2, 1e-9, 'giro'); near(r.pitch, 3, 1e-9, 'cabeceo');
  const f = C.linFit([0, 1, 2, 3], [1, 3, 5, 7]); near(f.a, 1, 1e-9, 'a'); near(f.b, 2, 1e-9, 'b'); near(f.r2, 1, 1e-9, 'r2');
});
