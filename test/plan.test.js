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
