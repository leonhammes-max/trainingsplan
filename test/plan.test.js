import test from 'node:test';
import assert from 'node:assert/strict';
import { bauen, pruefen, plus, montag } from '../public/plan.js';

const T = (...a) => Object.fromEntries(['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'].map((k, i) => [k, a[i]]));
const basis = { name: 'Test', start: '2027-01-04', pause: false, stunden: 4, maxStunden: 7, km: 15, lang: 7, fuenf: 1620, tage: T('Kraft', 'Laufen', 'Ruhetag', 'Kraft', 'Laufen', 'Ruhetag', 'Laufen'), ziele: [] };
const wochen = d => Object.entries(d).filter(([p]) => p.startsWith('wochen/')).map(([p, w]) => ({ w: p.slice(7), ...w }));
const faelle = [];
for (const ziele of [[], [{ art: 'bank', stand: 80, ziel: 90, datum: '2027-04-08' }], [{ art: 'fuenf', ziel: 1500, datum: '2027-05-15' }], [{ art: 'halb', ziel: 7200, datum: '2027-09-12' }], [{ art: 'bank', stand: 100, ziel: 105, datum: '2027-02-04' }, { art: 'fuenf', ziel: 1500, datum: '2027-02-06' }, { art: 'halb', ziel: 7000, datum: '2027-12-19' }]])
  for (const pause of [false, true]) for (const [km, lang] of [[0, 0], [15, 7], [60, 20]]) for (const fuenf of [null, 1620]) faelle.push({ ...basis, ziele, pause, km, lang, fuenf });

test('Pläne sind vollständig und lückenlos', () => {
  for (const e of faelle) {
    assert.deepEqual(pruefen(e), []);
    const { daten } = bauen(e), W = wochen(daten);
    W.forEach((w, i) => { assert.equal(w.w, plus('2027-01-04', 7 * i)); assert.ok(daten['mesos/' + w.meso]); assert.ok(w.stunden > 0 && w.stunden <= e.maxStunden); });
    for (const [p, m] of Object.entries(daten)) if (p.startsWith('mesos/')) { assert.ok(daten['phasen/' + m.phase]); assert.equal(Object.keys(m.tage).length, 7); }
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(daten)));
    for (const z of e.ziele) { const w = daten['wochen/' + montag(z.datum)]; assert.ok(['Test', 'Wettkampf'].includes(w.typ), z.art); }
  }
});

test('Der längste Lauf springt nie um mehr als 10 % oder 0,5 km', () => {
  for (const e of faelle) {
    const L = wochen(bauen(e).daten).map(w => Math.max(0, ...[...w.lauf.matchAll(/([\d,]+) km locker/g)].map(m => +m[1].replace(',', '.'))));
    L.forEach((x, i) => { const v = Math.max(e.lang, 2, ...L.slice(Math.max(0, i - 4), i)); assert.ok(x <= Math.max(v * 1.1, v + .5) + 1e-9, `${i}: ${v} auf ${x}`); });
  }
});

test('Gewichte bleiben unter dem Bestwert und steigen höchstens 0,5 % pro Woche', () => {
  const { daten, hinweise } = bauen({ ...basis, ziele: [{ art: 'bank', stand: 80, ziel: 120, datum: '2027-04-08' }] });
  assert.ok(hinweise.some(h => /ehrgeizig/.test(h)));
  for (const w of wochen(daten)) if (!/Test/.test(w.kraft)) for (const m of w.kraft.matchAll(/([\d,]+) kg/g)) assert.ok(+m[1].replace(',', '.') < 80);
  assert.ok(daten['profil/ich'].bank.b <= 80 * (1 + .005 * 13) + 1e-9);
});

test('Falsche Eingaben werden erklärt', () => {
  assert.ok(pruefen({ ...basis, tage: T(...Array(7).fill('Ruhetag')) }).length);
  assert.ok(pruefen({ ...basis, ziele: [{ art: 'bank', stand: 90, ziel: 80, datum: '2027-04-08' }] }).length);
  assert.ok(pruefen({ ...basis, ziele: [{ art: 'halb', ziel: null, datum: '' }] }).length);
  assert.ok(pruefen({ ...basis, stunden: null }).length);
});

const mit = (ziele, x = {}) => ({ ...basis, ziele, ...x });
test('Neue Ziele ergeben vollständige Pläne mit der richtigen Übung', () => {
  for (const pause of [false, true]) for (const [km, lang] of [[0, 0], [8, 3], [30, 12]]) for (const ziele of [
    [{ art: 'zehn', ziel: 3300, datum: '2027-06-13' }], [{ art: 'knie', stand: 100, ziel: 107.5, datum: '2027-04-08' }], [{ art: 'heben', stand: 140, ziel: 150, datum: '2027-05-06' }],
    [{ art: 'fuenf', ziel: 1500, datum: '2027-03-13' }, { art: 'zehn', ziel: 3200, datum: '2027-06-13' }, { art: 'halb', ziel: 7100, datum: '2027-10-10' }],
    ...(lang < 5 ? [[{ art: 'dauer', datum: '2027-04-10' }], [{ art: 'knie', stand: 60, ziel: 65, datum: '2027-03-11' }, { art: 'dauer', datum: '2027-06-12' }], [{ art: 'dauer', datum: '2027-02-06' }]] : [])]) {
    const e = mit(ziele, { pause, km, lang }); assert.deepEqual(pruefen(e), []);
    const { daten } = bauen(e), t = JSON.stringify(daten), W = wochen(daten); assert.ok(!/NaN|undefined|Infinity|null (kg|km)/.test(t), JSON.stringify(ziele)); assert.ok(!/Bankdrücken/.test(t));
    for (const z of ziele) assert.ok(['Test', 'Wettkampf'].includes(daten['wochen/' + montag(z.datum)].typ));
    const L = ziele.find(z => z.stand); assert.equal(daten['profil/ich'].lift, L?.art);
    if (L) for (const w of W) if (!/Test/.test(w.kraft)) for (const m of w.kraft.matchAll(/([\d,]+) kg/g)) assert.ok(+m[1].replace(',', '.') < L.stand);
    if (L) assert.ok(Object.values(daten).some(d => d.tage && Object.values(d.tage).includes(`Kraft: ${L.art === 'knie' ? 'Kniebeugen' : 'Kreuzheben'} schwer`)));
  }
});
test('Vom Gehen zum Laufen: höchstens eine Stufe pro Woche, zu frühe Termine werden erklärt', () => {
  const minuten = w => { const m = w.lauf.match(/Di (?:(\d+)-mal )?(\d+) (min|s)/); return m ? (m[3] === 's' ? m[2] / 60 : +m[2]) : null; };
  const a = bauen(mit([{ art: 'dauer', datum: '2027-04-10' }], { km: 0, lang: 0 })), M = wochen(a.daten).map(minuten).slice(0, 13);
  M.forEach((x, i) => i && assert.ok(x >= M[i - 1], M.join())); assert.equal(M[0], 1); assert.equal(Math.max(...M), 25); assert.deepEqual(a.hinweise, []);
  assert.ok(bauen(mit([{ art: 'dauer', datum: '2027-02-06' }], { km: 0, lang: 0 })).hinweise.some(h => /20 Minuten/.test(h)));
});
test('Ziele ohne Termin und eigene Ziele ändern die Wochen nicht', () => {
  const e = mit([]), a = bauen(e).daten, b = bauen({ ...e, neben: { klimm: { stand: 0, ziel: 5 }, muskeln: true, beweglich: 'spagat' }, eigene: [{ id: 'eigen1', name: 'Handstand', stand: '5 s', ziel: '30 s', datum: '2027-03-03', tun: '10 min üben', tage: ['mo'] }] }).daten;
  for (const p in a) if (p.startsWith('wochen/')) { const { notiz, ...x } = b[p], { notiz: _, ...y } = a[p]; assert.deepEqual(x, y); }
  assert.equal(b['wochen/2027-03-01'].notiz, 'Handstand am 3.3.2027'); assert.deepEqual(b['ziele/eigen1'].tage, ['mo']); assert.equal(b['ziele/eigen1'].eigen, true);
  for (const k of ['klimm', 'muskeln', 'beweglich']) assert.ok(b['ziele/' + k].neben); assert.ok(a['ziele/fit'] && !b['ziele/fit']);
});
test('Unpassende Ziele werden erklärt', () => {
  const D = '2027-04-08', p = (x, y) => pruefen(mit(x, y)).join(' ');
  assert.match(p([{ art: 'bank', stand: 80, ziel: 85, datum: D }, { art: 'knie', stand: 80, ziel: 85, datum: '2027-04-09' }]), /nur eine Übung/);
  assert.match(p([{ art: 'dauer', datum: D }, { art: 'zehn', ziel: 3300, datum: '2027-06-13' }], { lang: 2 }), /nur eines/);
  assert.match(p([{ art: 'dauer', datum: D }]), /schon etwa so lang/);
  assert.match(p([], { neben: { klimm: { stand: 5, ziel: 5 } } }), /höher/); assert.match(p([], { neben: { klimm: { stand: null, ziel: 2.5 } } }), /ganze Zahlen/);
  assert.match(p([], { eigene: [{ name: '' }] }), /Namen/); assert.match(p([], { eigene: [{ name: 'X', tun: 'üben', tage: [] }] }), /mindestens einen Tag/); assert.equal(p([], { eigene: [{ name: 'X', tun: '', tage: [] }] }), '');
});
