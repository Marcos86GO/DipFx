// Base de datos de monturas: limpieza de fichas, CSV de catálogo, unión con lo que ya hay, escala del método montura
// a partir de la ficha (A + DBL de caja) y su incertidumbre según el origen, aviso de discrepancia y exportación.
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../lib/extract-core.cjs');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);

test('ficha de montura: textos, números con coma, rangos y códigos', () => {
  const { f, bad } = C.normFrame({ id: 'x1', brand: '  Ray  Ban ', model: 'RB5154', A: '51,5 mm', DBL: 21, B: 'abc', ED: 200, W: 140, mount: 'Ranurado', mat: 'Titanio', pads: 'sí', wrap: '6°', src: 'trazador', created: '2026-01-01' });
  assert.equal(f.id, 'x1'); assert.equal(f.brand, 'Ray Ban'); assert.equal(f.A, 51.5); assert.equal(f.DBL, 21); assert.equal(f.W, 140);
  assert.equal(f.B, null); assert.equal(f.ED, null); assert.deepEqual(bad.sort(), ['B', 'ED']);
  assert.equal(f.mount, 'nylor'); assert.equal(f.mat, 'titanium'); assert.equal(f.pads, true); assert.equal(f.wrap, 6); assert.equal(f.src, 'traced');
  assert.equal(f.created, '2026-01-01');
  assert.equal(C.normFrame({ A: 52 }).f, null, 'sin marca ni modelo no es una montura');
  const w = C.normFrame({ brand: 'X', A: 52, DBL: 18, W: 120 });
  assert.equal(w.f.W, null, 'el ancho exterior no puede ser menor que A + DBL + A'); assert.ok(w.bad.includes('W'));
  assert.equal(C.normFrame({ brand: 'X', mount: 'al aire', mat: 'pasta y metal', pads: 'sin plaquetas' }).f.mount, 'rimless');
  assert.equal(C.normFrame({ brand: 'X', mat: 'mixta' }).f.mat, 'mixed');
  assert.equal(C.normFrame({ brand: 'X', pads: 'no' }).f.pads, false);
  assert.equal(C.frameSize({ A: 52, DBL: 18 }), '52□18'); assert.equal(C.frameSize({ A: 52 }), '');
  assert.equal(C.frameLabel({ brand: 'Oakley', model: 'OX8046', color: 'negro', A: 55, DBL: 18.5 }), 'Oakley OX8046 · negro · 55□18.5');
});

test('marcado de la varilla: 52□18-145, 52-18-145, 52/18', () => {
  assert.deepEqual(C.parseFrameSize('52□18-145'), { A: 52, DBL: 18, temple: 145 });
  assert.deepEqual(C.parseFrameSize('54-17-140'), { A: 54, DBL: 17, temple: 140 });
  assert.deepEqual(C.parseFrameSize('52/18'), { A: 52, DBL: 18, temple: null });
  assert.deepEqual(C.parseFrameSize('49,5 x 20'), { A: 49.5, DBL: 20, temple: null });
  assert.equal(C.parseFrameSize('sin medida'), null);
});

test('CSV de catálogo: español con «;» y coma decimal, columna «Medida», columnas desconocidas', () => {
  const csv = '﻿Marca;Modelo;Color;Medida;Altura (mm);Galbe;Montaje;Plaquetas;Precio\r\n'
    + 'Lindberg;Strip 9704;"Plata; mate";52□18-140;38,5;5;al aire;sí;300\r\n'
    + ';;;;;;;;\r\n'
    + ';;rojo;50□20;;;;;\r\n'
    + 'Silhouette;"Momentum ""SPX""";;54□17;99;;ranurado;;\r\n';
  const r = C.framesFromCSV(csv);
  assert.equal(r.sep, ';'); assert.equal(r.frames.length, 2); assert.equal(r.skipped, 1, 'fila sin marca ni modelo');
  assert.deepEqual(r.unknown, ['Precio']);
  const [a, b] = r.frames;
  assert.equal(a.color, 'Plata; mate'); assert.equal(a.A, 52); assert.equal(a.DBL, 18); assert.equal(a.temple, 140); assert.equal(a.B, 38.5);
  assert.equal(a.wrap, 5); assert.equal(a.mount, 'rimless'); assert.equal(a.pads, true);
  assert.equal(b.model, 'Momentum "SPX"'); assert.equal(b.B, null, 'B fuera de rango'); assert.equal(r.bad, 1);
});

test('CSV de catálogo: inglés con «,» y cabeceras de proveedor', () => {
  const r = C.framesFromCSV('Brand,Model,Eye size,Bridge,Lens height,Frame width,Wrap angle,Frame type,Material,Source\nRay-Ban,RB5154,51,21,40.6,140,4.5,half rim,metal,manufacturer\n');
  assert.equal(r.sep, ','); assert.equal(r.frames.length, 1);
  const f = r.frames[0];
  assert.equal(f.A, 51); assert.equal(f.DBL, 21); assert.equal(f.B, 40.6); assert.equal(f.W, 140); assert.equal(f.wrap, 4.5);
  assert.equal(f.mount, 'nylor'); assert.equal(f.mat, 'metal'); assert.equal(f.src, 'nominal');
});

test('CSV de la base de datos: se vuelve a leer igual (español e inglés)', () => {
  const frames = [
    { brand: 'Óptica', model: 'A-1', color: 'carey', ref: '8412345678901', A: 52.5, DBL: 18, B: 40, ED: 56.2, W: 138, H: 44, temple: 145, mount: 'full', mat: 'acetate', pads: false, wrap: 5.5, curve: 4, src: 'traced', notes: 'una; nota' },
    { brand: 'B', model: '', color: '', ref: '', A: null, DBL: null, B: null, ED: null, W: 130, H: null, temple: null, mount: null, mat: null, pads: null, wrap: null, curve: null, src: null, notes: '' },
  ];
  for (const lang of ['es', 'en']) {
    const back = C.framesFromCSV(C.framesToCSV(frames, lang)).frames;
    assert.equal(back.length, 2, lang);
    const a = back.find(f => f.brand === 'Óptica'), b = back.find(f => f.brand === 'B');
    for (const k of Object.keys(frames[0])) assert.deepEqual(a[k], frames[0][k], `${lang}: ${k}`);
    assert.equal(b.W, 130); assert.equal(b.pads, null);
  }
});

test('unir monturas importadas: por referencia o por marca, modelo, color y calibre', () => {
  const old = [{ id: 'a', brand: 'X', model: 'M1', color: 'negro', ref: '', A: 52, DBL: 18, wrap: null }, { id: 'b', brand: 'Y', model: 'M2', color: '', ref: 'R-9', A: 50, DBL: 20 }];
  const inc = [
    { brand: 'x', model: 'm1', color: 'Negro', ref: '', A: 52, DBL: 18, wrap: 6 },   // misma montura (mayúsculas y tildes no cuentan)
    { brand: 'Y', model: 'M2 nuevo', ref: 'R-9', A: 50, DBL: 20, B: 38 },          // misma referencia
    { brand: 'Z', model: 'M3', A: 55, DBL: 16 }, { brand: 'Z', model: 'M3', A: 55, DBL: 16, wrap: 3 },   // nueva, repetida en el archivo
  ];
  const { add, update } = C.mergeFrames(old, inc);
  assert.equal(add.length, 1); assert.equal(add[0].wrap, 3, 'las filas repetidas se funden');
  assert.equal(update.length, 2);
  const a = update.find(f => f.id === 'a'), b = update.find(f => f.id === 'b');
  assert.equal(a.wrap, 6); assert.equal(b.model, 'M2 nuevo'); assert.equal(b.B, 38);
  assert.deepEqual([a.brand, a.model, a.color], ['X', 'M1', 'negro'], 'mayúsculas distintas no cambian cómo estaba escrita');
  assert.equal(old[0].wrap, null, 'no se modifican las fichas originales');
});

test('escala desde la ficha: A + DBL de caja, σ según el origen; de la plantilla a la ficha', () => {
  const n = C.tplFromFrame({ A: 53, DBL: 17, W: 131, src: 'nominal' });
  assert.deepEqual(n, { Aod: 53, Aos: 53, DBL: 17, sdDnc: 0.71, W: 131, sdW: 1, src: 'db' });
  assert.equal(C.tplFromFrame({ A: 53, DBL: 17, src: 'traced' }).sdDnc, 0.3);
  assert.deepEqual(C.tplFromFrame({ W: 131 }), { W: 131, sdW: 1, src: 'db' });
  assert.equal(C.tplFromFrame({ A: 53 }), null); assert.equal(C.tplFromFrame(null), null);
  near(C.tplDNC(n), 70, 1e-9, 'distancia entre centros');
  // plantilla (bordes interiores visibles) → caja: en aro completo la lente entra la ranura por cada lado
  const t = { W: 131, Aod: 52, Aos: 52.4, DBL: 18 };
  const full = C.frameFromTpl(t, 'full', 0.5), ny = C.frameFromTpl(t, 'nylor', 0.5);
  assert.equal(full.A, 53.2); assert.equal(full.DBL, 17); assert.equal(full.W, 131); assert.equal(full.src, 'template');
  assert.equal(ny.A, 52.2); assert.equal(ny.DBL, 18);
  near(full.A + full.DBL, C.tplDNC(t), 1e-9, 'la distancia entre centros no cambia');
  assert.deepEqual(C.frameFromTpl({ W: 131 }, 'auto'), { src: 'template', W: 131 });
  assert.deepEqual(C.frameWrap({ wrap: 6 }), { od: 6, os: 6, mean: 6, src: 'db' }); assert.equal(C.frameWrap({ wrap: null }), null);
});

// Escena del método montura (como en template.test): lentes con bordes interiores a ±9 y ±61 mm (A 52, DBL 18 visibles)
function scene() {
  const W = 1920, H = 1080, f = C.focalFromDfov(75, 16 / 9, W, H), ZL = 420, v = 12;
  const p = { rx: { od: { s: 0, c: 0, a: 0, base: '', t: '' }, os: { s: 0, c: 0, a: 0, base: '', t: '' } }, index: 1.5, vertex: v, groove: 0, panto: 0, wrap: 0, nearDist: 400, hvid: { od: 11.7, os: 11.7 }, mounting: 'rimless', outerOff: '', tpl: {} };
  const L = C.lensData(p.rx.od, 1.5), rf = v + L.t / 2 + C.CR, cx = (W - 1) / 2, cy = (H - 1) / 2, u = mm => mm * f / ZL;
  const solveXL = (XRt) => { let lo = -300, hi = 300; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2, x = m + rf * (m / ZL - (m - XRt) / 1000 * L.h); if (x < XRt) lo = m; else hi = m; } return (lo + hi) / 2; };
  const iris = { od: { x: cx + solveXL(-31.5) * f / ZL, y: cy + solveXL(0) * f / ZL, r: 20 }, os: { x: cx + solveXL(32.5) * f / ZL, y: cy + solveXL(0) * f / ZL, r: 20 } };
  const box = { od: { n: u(-9), t: u(-61), top: u(-16), bot: u(22) }, os: { n: u(9), t: u(61), top: u(-15), bot: u(23) } };
  const G = { id: 'G', W, H, f, ss: 1, iris, box, box0: box, outer: null, tau: 0, pose: { yaw: 0, pitch: 0 }, contourOK: { od: false, os: false } };
  return { M: { mode: 'frame', caps: [G] }, p };
}

test('método montura con la ficha de la base de datos: misma escala que la plantilla y ± según el origen', () => {
  const a = scene(); a.p.tpl = C.tplFromFrame({ A: 53, DBL: 17, src: 'nominal' });   // caja: 53 + 17 = 52 + 18 visibles
  const R = C.solveAll(a.M, a.p);
  near(R.scale.box.z, 420, 0.02, 'Z por la ficha'); near(R.pdFar, 64, 0.02, 'DIP'); near(R.monoOD, 31.5, 0.02, 'mono OD');
  const un = C.solveWithUnc(a.M, a.p, 0.15).u.pdFar;
  const b = scene(); b.p.tpl = C.tplFromFrame({ A: 53, DBL: 17, src: 'traced' });
  const ut = C.solveWithUnc(b.M, b.p, 0.15).u.pdFar;
  const c = scene(); c.p.tpl = { Aod: 52, Aos: 52, DBL: 18 };
  const up = C.solveWithUnc(c.M, c.p, 0.15).u.pdFar;
  assert.ok(un > up && up > ut, `± DIP: marcado ${un} > plantilla ${up} > trazador ${ut}`);
});

test('aviso si la montura de la foto no cuadra con la ficha', () => {
  const F = { od: { A: 53.2, B: 40.1 }, os: { A: 52.9, B: 39.8 } };
  assert.deepEqual(C.frameDbCheck(F, { A: 53, B: 40, src: 'nominal' }, { A_od: 0.3, A_os: 0.3 }), []);
  const w = C.frameDbCheck(F, { A: 56, B: 36, src: 'nominal' }, { A_od: 0.3, A_os: 0.3 });
  assert.equal(w.length, 2); assert.ok(/calibre A/.test(w[0].es) && /eye size A/.test(w[0].en)); assert.ok(/altura B/.test(w[1].es));
  assert.deepEqual(C.frameDbCheck(F, { brand: 'X' }), [], 'sin medidas en la ficha no hay aviso');
  assert.deepEqual(C.frameDbCheck(null, { A: 50 }), []);
});

test('registro y exportación con tipo de lente y montura de la base de datos', () => {
  const R = { mode: 'frame', pdFar: 64, monoOD: 31.5, monoOS: 32.5, hOD: 22, hOS: 22, DBL: 17, DNC: 70, vertex: 12, flags: [], flagsEn: [], frame: { od: { A: 53, B: 40, ED: 57, decH: 3, decV: 2, MBS: 64 }, os: { A: 53, B: 40, ED: 57, decH: 3, decV: 2, MBS: 64 } } };
  const p = { rx: { od: { s: 0, c: 0, a: 0 }, os: { s: 0, c: 0, a: 0 } }, index: 1.5, vertex: 12, wrap: 6, panto: 0, nearDist: 400, tpl: C.tplFromFrame({ A: 53, DBL: 17, src: 'nominal' }) };
  const fd = { id: 'f1', brand: 'Marca', model: 'M=1', color: 'negro', ref: 'R;9', A: 53, DBL: 17, curve: 4, wrap: 6, src: 'nominal' };
  const rec = C.buildRecord(R, {}, p, { id: 'r1', lensType: 'custom', persSel: { panto: false, wrap: true, bvd: false }, frameDb: fd, pers: { wrapOd: 6, wrapOs: 6, wrapSrc: 'db' } });
  assert.equal(rec.lensType, 'custom'); assert.equal(rec.frameId, 'f1'); assert.equal(rec.params.tpl.src, 'db'); assert.deepEqual(rec.persSel, { panto: false, wrap: true, bvd: false });
  const t = C.recordToOMA(rec, {}, { job: 'J1' }), get = k => { const l = t.split('\r\n').find(x => x.startsWith(k + '=')); return l && l.slice(k.length + 1); };
  assert.equal(get('FCRV'), '4.00;4.00'); assert.equal(get('ZTILT'), '6.0;6.0'); assert.equal(get('_DIPFX_WRAP_SRC'), 'db'); assert.equal(get('_DIPFX_LENS'), 'custom');
  assert.equal(get('_DIPFX_FRAME_BRAND'), 'Marca'); assert.equal(get('_DIPFX_FRAME_MODEL'), 'M 1'); assert.equal(get('_DIPFX_FRAME_REF'), 'R 9');
  const j = C.recordToJSON(rec, {});
  assert.equal(j.lensType, 'custom'); assert.equal(j.frame.catalog.brand, 'Marca'); assert.equal(j.frame.catalog.curve, 4);
  assert.deepEqual(j.positionOfWear.wrap, { od: 6, os: 6, measured: false, source: 'db' });
  // sin base de datos ni tipo de lente (medidas anteriores a la 0.10): campos nulos, nada se rompe
  const old = C.buildRecord(R, {}, { ...p, tpl: { W: 131 } }, { id: 'r0' });
  assert.equal(old.lensType, null); assert.equal(old.frameDb, null); assert.equal(old.params.tpl.src, undefined);
  assert.equal(C.recordToOMA(old, {}).includes('FCRV'), false);
  const csv = C.recordsToCSV([{ id: 'p', name: 'Ana' }], [{ ...rec, personId: 'p', values: { pdFar: 64 } }, { ...old, personId: 'p', values: { pdFar: 64 } }]).split('\r\n');
  const col = csv[0].split(';').indexOf('Tipo de lente');
  assert.ok(col > 0); assert.equal(csv[1].split(';')[col], 'personalizada'); assert.equal(csv[2].split(';')[col], '');
});

test('copia de seguridad: las monturas se importan limpias y las incompletas se descartan', () => {
  const r = C.normalizeImport({ app: 'dipfx', people: [], measures: [], frames: [{ id: 'f1', brand: 'X', A: '52', DBL: 18 }, { brand: 'sin id' }, { id: 'f3' }, null] });
  assert.equal(r.ok, true); assert.equal(r.frames.length, 1); assert.equal(r.frames[0].A, 52); assert.equal(r.skipped, 3);
  assert.deepEqual(C.normalizeImport({ app: 'dipfx', people: [], measures: [] }).frames, [], 'las copias anteriores no traen monturas');
});
