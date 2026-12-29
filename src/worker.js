import { token, holen, umwandeln, GarminFehler } from './garmin.js';

const SAMMLUNGEN = ['profil', 'phasen', 'mesos', 'wochen', 'ziele', 'vital', 'morgen', 'ergebnis', 'sync'];
const PFAD = new RegExp(`^(${SAMMLUNGEN.join('|')})/[A-Za-z0-9_-]{1,60}$`);
const PLAN = ['profil', 'phasen', 'mesos', 'wochen', 'ziele'];
const DAUER = 60 * 86400, SPERRE = 15 * 60, VERSUCHE = 10;
const enc = new TextEncoder(), dec = new TextDecoder();

const json = (d, status = 200, kopf = {}) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...kopf } });
const fehler = (code, status) => json({ fehler: code }, status);
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const von64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const jetzt = () => Math.floor(Date.now() / 1000);

const hmacKey = env => crypto.subtle.importKey('raw', enc.encode('sitzung:' + env.PASSWORT), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const aesKey = async env => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('tresor:' + env.PASSWORT)), 'AES-GCM', false, ['encrypt', 'decrypt']);

async function gleich(a, b) {
  const [x, y] = await Promise.all([a, b].map(async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))));
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
async function ausweis(env) {
  const bis = String(jetzt() + DAUER);
  return bis + '.' + b64(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(bis)));
}
async function angemeldet(req, env) {
  const m = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)sitzung=(\d+)\.([\w-]+)/);
  if (!m || +m[1] < jetzt()) return false;
  try { return await crypto.subtle.verify('HMAC', await hmacKey(env), von64(m[2]), enc.encode(m[1])); } catch { return false; }
}
const keks = (req, wert, dauer) => `sitzung=${wert}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${dauer}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;

async function tabellen(env) {
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS daten (p TEXT PRIMARY KEY, d TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS tresor (n TEXT PRIMARY KEY, w TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS versuche (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, seit INTEGER NOT NULL)'),
  ]);
}

/* Tresor: Garmin-Schlüssel und Zugangsmarke liegen verschlüsselt in der Datenbank */
async function ablegen(env, n, wert) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(n) }, await aesKey(env), enc.encode(wert));
  await env.DB.prepare('INSERT INTO tresor (n, w) VALUES (?1, ?2) ON CONFLICT(n) DO UPDATE SET w = ?2').bind(n, b64(iv) + '.' + b64(c)).run();
}
async function lesen(env, n) {
  const r = await env.DB.prepare('SELECT w FROM tresor WHERE n = ?1').bind(n).first();
  if (!r) return null;
  const [iv, c] = r.w.split('.').map(von64);
  try { return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(n) }, await aesKey(env), c)); } catch { return null; }
}
const leeren = env => env.DB.prepare('DELETE FROM tresor').run();

const setzen = (env, p, d) => env.DB.prepare('INSERT INTO daten (p, d) VALUES (?1, ?2) ON CONFLICT(p) DO UPDATE SET d = ?2').bind(p, JSON.stringify(d));
const istObj = d => d && typeof d === 'object' && !Array.isArray(d);

async function anmelden(req, env, k) {
  const ip = req.headers.get('CF-Connecting-IP') || 'lokal', t = jetzt();
  /* Der Versuch wird vor der Prüfung gezählt, damit gleichzeitige Anfragen die Sperre nicht umgehen */
  const v = await env.DB.prepare('INSERT INTO versuche (ip, n, seit) VALUES (?1, 1, ?2) ON CONFLICT(ip) DO UPDATE SET n = CASE WHEN seit < ?3 THEN 1 ELSE n + 1 END, seit = CASE WHEN seit < ?3 THEN ?2 ELSE seit END RETURNING n').bind(ip, t, t - SPERRE).first();
  if (v.n > VERSUCHE) return fehler('gesperrt', 429);
  if (typeof k?.passwort !== 'string' || !await gleich(k.passwort, env.PASSWORT)) return fehler('passwort', 401);
  await env.DB.prepare('DELETE FROM versuche WHERE ip = ?1 OR seit < ?2').bind(ip, t - SPERRE).run();
  return json({ ok: true }, 200, { 'Set-Cookie': keks(req, await ausweis(env), DAUER) });
}

async function schreiben(env, k) {
  if (typeof k?.p !== 'string' || !PFAD.test(k.p)) return fehler('pfad', 400);
  if (k.t === 'delete') { await env.DB.prepare('DELETE FROM daten WHERE p = ?1').bind(k.p).run(); return json({ ok: true }); }
  if (!istObj(k.d)) return fehler('daten', 400);
  if (k.t === 'set') { await setzen(env, k.p, k.d).run(); return json({ ok: true }); }
  if (k.t === 'update') {
    /* json_patch führt verschachtelte Felder zusammen, null löscht ein Feld */
    const r = await env.DB.prepare('UPDATE daten SET d = json_patch(d, ?2) WHERE p = ?1').bind(k.p, JSON.stringify(k.d)).run();
    return r.meta.changes ? json({ ok: true }) : fehler('fehlt', 404);
  }
  return fehler('art', 400);
}

/* Neuer Plan: ersetzt den Plan, lässt Vitalwerte, Morgenfragen und Ergebnisse stehen */
async function neuerPlan(env, k) {
  const e = Object.entries(k?.daten || {});
  if (!e.length || e.length > 400 || e.some(([p, d]) => !PFAD.test(p) || !PLAN.includes(p.split('/')[0]) || !istObj(d))) return fehler('daten', 400);
  const zeilen = JSON.stringify(e.map(([p, d]) => ({ p, d: JSON.stringify(d) })));
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM daten WHERE ${PLAN.map(c => `p LIKE '${c}/%'`).join(' OR ')}`),
    env.DB.prepare("INSERT INTO daten (p, d) SELECT json_extract(value, '$.p'), json_extract(value, '$.d') FROM json_each(?1)").bind(zeilen),
  ]);
  return json({ ok: true });
}

const garminCode = e => e instanceof GarminFehler ? ([401, 403].includes(e.status) ? 'schluessel' : e.status === 429 ? 'zuviel' : 'garmin') : 'garmin';

async function schluessel(env, k) {
  const s = typeof k?.schluessel === 'string' ? k.schluessel.trim() : '';
  if (!/^[\x21-\x7e]{8,4096}$/.test(s)) return fehler('schluessel', 400);
  let t;
  try { t = await token(s, env.GARMIN_BASIS); } catch (e) { const c = garminCode(e); return fehler(c, c === 'schluessel' ? 400 : 502); }
  await ablegen(env, 'schluessel', s);
  await ablegen(env, 'marke', JSON.stringify({ t, bis: jetzt() + 20 * 3600 }));
  return json({ ok: true });
}

async function marke(env, neu) {
  if (!neu) { const m = JSON.parse(await lesen(env, 'marke') || 'null'); if (m && m.bis > jetzt()) return m.t; }
  const s = await lesen(env, 'schluessel');
  if (!s) return null;
  const t = await token(s, env.GARMIN_BASIS);
  await ablegen(env, 'marke', JSON.stringify({ t, bis: jetzt() + 20 * 3600 }));
  return t;
}

async function garmin(env, k) {
  const D = /^\d{4}-\d\d-\d\d$/, tage = (Date.parse(k?.bis) - Date.parse(k?.von)) / 864e5;
  if (!D.test(k?.von) || !D.test(k?.bis) || !(tage >= 0 && tage <= 7)) return fehler('zeitraum', 400);
  const zeit = new Date().toISOString();
  try {
    let t = await marke(env), d;
    if (!t) return fehler('kein_schluessel', 409);
    try { d = await holen(t, k.von, k.bis, env.GARMIN_BASIS); }
    catch (e) { if (e.status !== 401) throw e; d = await holen(await marke(env, true), k.von, k.bis, env.GARMIN_BASIS); }
    const v = umwandeln(d), sync = { zeit, ergebnis: 'ok' };
    await env.DB.batch([...Object.entries(v).map(([tag, x]) => setzen(env, 'vital/' + tag, x)), setzen(env, 'sync/garmin', sync)]);
    return json({ vital: v, sync });
  } catch (e) {
    const code = garminCode(e);
    await setzen(env, 'sync/garmin', { zeit, ergebnis: 'fehler', code }).run();
    return fehler(code, 502);
  }
}

async function alles(env) {
  const [{ results }, s] = await Promise.all([env.DB.prepare('SELECT p, d FROM daten').all(), lesen(env, 'schluessel')]);
  /* Zusammensetzen ohne erneutes Einlesen spart Rechenzeit */
  return new Response(`{"garmin":${!!s},"daten":{${results.map(r => JSON.stringify(r.p) + ':' + r.d).join(',')}}}`, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), weg = req.method + ' ' + url.pathname;
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (typeof env.PASSWORT !== 'string' || env.PASSWORT.length < 12) return fehler('einrichtung', 503);
    let k = null;
    if (req.method === 'POST') {
      const o = req.headers.get('Origin');
      if (o && o !== url.origin || !(req.headers.get('Content-Type') || '').startsWith('application/json')) return fehler('herkunft', 403);
      const text = await req.text();
      if (text.length > 1e6) return fehler('zu_gross', 413);
      try { k = JSON.parse(text); } catch { return fehler('daten', 400); }
    }
    try {
      if (weg === 'POST /api/anmelden') { await tabellen(env); return await anmelden(req, env, k); }
      if (!await angemeldet(req, env)) return fehler('anmelden', 401);
      switch (weg) {
        case 'POST /api/abmelden': return json({ ok: true }, 200, { 'Set-Cookie': keks(req, 'x', 0) });
        case 'GET /api/daten': return await alles(env);
        case 'POST /api/schreiben': return await schreiben(env, k);
        case 'POST /api/plan': return await neuerPlan(env, k);
        case 'POST /api/schluessel': return await schluessel(env, k);
        case 'POST /api/schluessel-loeschen': await leeren(env); return json({ ok: true });
        case 'POST /api/garmin': return await garmin(env, k);
        default: return fehler('unbekannt', 404);
      }
    } catch (e) { console.error(weg, e?.name); return fehler('server', 500); }
  },
};
