import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';

function d1() {
  const s = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...x) => st(q, x), run: async () => ({ meta: { changes: Number(s.prepare(q).run(...a).changes) } }), first: async () => s.prepare(q).get(...a) ?? null, all: async () => ({ results: s.prepare(q).all(...a) }) });
  return { prepare: q => st(q), batch: async l => { for (const x of l) await x.run(); }, roh: s };
}
const PW = 'ein-langes-testpasswort', KEY = 'geheimer-schluessel-123';
const neu = (x = {}) => ({ DB: d1(), PASSWORT: PW, ASSETS: { fetch: async () => new Response('seite') }, ...x });
const post = (env, weg, d, kopf = {}) => worker.fetch(new Request('https://x.test/api/' + weg, { method: 'POST', headers: { 'Content-Type': 'application/json', ...kopf }, body: JSON.stringify(d) }), env);
const an = async env => (await post(env, 'anmelden', { passwort: PW })).headers.get('Set-Cookie').split(';')[0];
const lesen = async (env, Cookie) => (await worker.fetch(new Request('https://x.test/api/daten', { headers: { Cookie } }), env)).json();

const tag = '2027-01-05', antworten = {
  sleep: { data: [{ calendarDate: tag, sleepTimeSeconds: 27000, sleepScores: { overall: { value: 81 } }, averageRespirationValue: 14.2 }] },
  hrv: { data: { hrvSummaries: [{ calendarDate: tag, lastNightAvg: 52 }] } }, tag: { data: { data: [{ calendarDate: tag, heartRate: { restingValue: 48 }, stress: { avgLevel: 25 }, bodyBattery: { maxValue: 90 } }] } },
  akt: { data: [{ startTimeLocal: tag + ' 18:00:00', activityType: { typeKey: 'running' }, duration: 1500, distance: 5000, fastestSplit_5000: 1495.4 }] },
};
function garmin(t, zustand = {}) {
  const echt = globalThis.fetch; t.after(() => { globalThis.fetch = echt; });
  globalThis.fetch = async (u, o) => { u = String(u); zustand.n = (zustand.n || 0) + 1;
    if (zustand.status) return new Response('Antwort mit ' + KEY, { status: zustand.status });
    if (u.includes('/token')) return o.headers.Authorization === 'ApiKey ' + KEY ? new Response('marke-1') : new Response('nein', { status: 401 });
    return Response.json(u.includes('sleep-service') ? antworten.sleep : u.includes('hrv') ? antworten.hrv : u.includes('usersummary') ? antworten.tag : antworten.akt); };
  return zustand;
}

test('Ohne Anmeldung gibt es keine Daten', async () => {
  const env = neu();
  for (const [m, w] of [['GET', 'daten'], ['POST', 'schreiben'], ['POST', 'plan'], ['POST', 'schluessel'], ['POST', 'garmin'], ['POST', 'schluessel-loeschen']])
    assert.equal((await worker.fetch(new Request('https://x.test/api/' + w, { method: m, headers: { 'Content-Type': 'application/json', Cookie: 'sitzung=9999999999.abc' }, body: m === 'POST' ? '{}' : undefined }), env)).status, 401, w);
  assert.equal((await post(env, 'anmelden', { passwort: 'falsch' })).status, 401);
});
test('Zu kurzes Passwort sperrt die Seite', async () => { assert.equal((await post(neu({ PASSWORT: 'kurz' }), 'anmelden', { passwort: 'kurz' })).status, 503); });
test('Nach zehn Fehlversuchen ist Schluss', async () => {
  const env = neu(); for (let i = 0; i < 10; i++) await post(env, 'anmelden', { passwort: 'x' });
  assert.equal((await post(env, 'anmelden', { passwort: PW })).status, 429);
  assert.equal((await post(env, 'anmelden', { passwort: PW }, { 'CF-Connecting-IP': '1.2.3.4' })).status, 200);
});
test('Fremde Seiten dürfen nichts schreiben', async () => { const env = neu(), Cookie = await an(env); assert.equal((await post(env, 'schreiben', { p: 'morgen/x', t: 'set', d: {} }, { Cookie, Origin: 'https://boese.test' })).status, 403); });
test('Schreiben, Zusammenführen, Löschen', async () => {
  const env = neu(), Cookie = await an(env), w = d => post(env, 'schreiben', d, { Cookie });
  await w({ p: 'ergebnis/' + tag, t: 'set', d: { u: { bank: { n: 'a', s: [1, 2] } }, t: { lauf: { ok: true } } } });
  await w({ p: 'ergebnis/' + tag, t: 'update', d: { u: { bank: { s: [3] } }, t: { lauf: null } } });
  assert.deepEqual((await lesen(env, Cookie)).daten['ergebnis/' + tag], { u: { bank: { n: 'a', s: [3] } }, t: {} });
  assert.equal((await w({ p: 'wochen/fehlt', t: 'update', d: { a: 1 } })).status, 404);
  assert.equal((await w({ p: 'tresor/schluessel', t: 'set', d: {} })).status, 400);
  await w({ p: 'ergebnis/' + tag, t: 'delete' }); assert.deepEqual((await lesen(env, Cookie)).daten, {});
});
test('Neuer Plan ersetzt den alten und lässt Ergebnisse stehen', async () => {
  const env = neu(), Cookie = await an(env);
  await post(env, 'schreiben', { p: 'ergebnis/' + tag, t: 'set', d: { a: 1 } }, { Cookie }); await post(env, 'schreiben', { p: 'wochen/alt', t: 'set', d: { a: 1 } }, { Cookie });
  assert.equal((await post(env, 'plan', { daten: { 'wochen/2027-01-04': { meso: 'm01' }, 'profil/ich': { name: 'Ä"x' } } }, { Cookie })).status, 200);
  assert.deepEqual((await lesen(env, Cookie)).daten, { ['ergebnis/' + tag]: { a: 1 }, 'wochen/2027-01-04': { meso: 'm01' }, 'profil/ich': { name: 'Ä"x' } });
  assert.equal((await post(env, 'plan', { daten: { 'vital/x': {} } }, { Cookie })).status, 400);
});
test('Garmin: Schlüssel bleibt geheim, Werte kommen an', async t => {
  const z = garmin(t), env = neu(), Cookie = await an(env);
  assert.equal((await post(env, 'garmin', { von: tag, bis: tag }, { Cookie })).status, 409);
  assert.equal((await post(env, 'schluessel', { schluessel: 'falscher-schluessel' }, { Cookie })).status, 400);
  assert.equal((await post(env, 'schluessel', { schluessel: ` ${KEY}\n` }, { Cookie })).status, 200);
  const r = await (await post(env, 'garmin', { von: tag, bis: tag }, { Cookie })).json();
  assert.deepEqual(r.vital[tag], { akt: [{ typ: 'running', min: 25, km: 5, last: 0, sek: 1500, t5: 1495 }], schlaf: 450, score: 81, atem: 14, hrv: 52, rhr: 48, stress: 25, bb: 90 });
  const alles = await lesen(env, Cookie); assert.equal(alles.garmin, true); assert.ok(alles.daten['vital/' + tag]);
  const db = JSON.stringify(['daten', 'tresor'].map(x => env.DB.roh.prepare('SELECT * FROM ' + x).all()));
  for (const s of [JSON.stringify(alles), db]) assert.ok(!s.includes(KEY) && !s.includes('marke-1'));
  z.status = 429; const f = await post(env, 'garmin', { von: tag, bis: tag }, { Cookie }), txt = await f.text(); assert.equal(f.status, 502); assert.match(txt, /zuviel/); assert.ok(!txt.includes(KEY));
  assert.equal((await post(env, 'garmin', { von: '2020-01-01', bis: tag }, { Cookie })).status, 400);
  /* Mit anderem Passwort ist der Tresor unlesbar */
  const env2 = { ...env, PASSWORT: 'ein-anderes-passwort' }, C2 = (await post(env2, 'anmelden', { passwort: 'ein-anderes-passwort' })).headers.get('Set-Cookie').split(';')[0];
  assert.equal((await lesen(env2, C2)).garmin, false); assert.equal((await worker.fetch(new Request('https://x.test/api/daten', { headers: { Cookie } }), env2)).status, 401);
});
