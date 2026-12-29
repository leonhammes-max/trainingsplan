/* Abruf über Garmins Personal API. Der Schlüssel taucht nie in einer Antwort oder Fehlermeldung auf. */
const BASIS = 'https://personal.connectapi.garmin.com';

export class GarminFehler extends Error {
  constructor(status) { super('Garmin ' + status); this.status = status; }
}

async function ruf(basis, pfad, kopf, method = 'GET') {
  let a;
  try { a = await fetch(basis + pfad, { method, headers: kopf, signal: AbortSignal.timeout(25000), redirect: 'manual' }); }
  catch { throw new GarminFehler(0); }
  if (!a.ok) throw new GarminFehler(a.status);
  return a.text();
}

export async function token(schluessel, basis = BASIS) {
  const t = (await ruf(basis, '/personalapitoken-service/personal-api/personal-api-key/token', { Authorization: 'ApiKey ' + schluessel }, 'POST')).trim();
  const s = t.startsWith('{') ? JSON.parse(t).access_token : t.replace(/^"|"$/g, '');
  if (!s) throw new GarminFehler(502);
  return s;
}

export async function holen(tok, von, bis, basis = BASIS) {
  const k = { Authorization: 'Bearer ' + tok, Accept: 'application/json' }, z = `startDate=${von}&endDate=${bis}`;
  const p = {
    sleep: `/sleep-service/sleep/dailySleepSummariesByDate?${z}`, hrv: `/hrv-service/hrv/daily/${von}/${bis}`,
    tag: `/usersummary-service/v2/dailysummaries?${z}`, akt: `/activitylist-service/activities/search/activities?start=0&limit=100&${z}`,
  };
  const e = await Promise.all(Object.entries(p).map(async ([n, v]) => [n, JSON.parse(await ruf(basis, v, k) || 'null')]));
  return Object.fromEntries(e);
}

const liste = (d, ...namen) => { for (const n of namen) if (d && !Array.isArray(d) && typeof d === 'object' && n in d) d = d[n]; return Array.isArray(d) ? d : []; };
const rund = x => x == null ? undefined : Math.round(x);

function aktivitaet(a) {
  const o = { typ: a.activityType?.typeKey || '', min: Math.round((a.duration || 0) / 60), km: Math.round((a.distance || 0) / 10) / 100, last: Math.round(a.activityTrainingLoad || 0) };
  if (o.typ.includes('running')) { o.sek = Math.round(a.duration || 0); if (a.fastestSplit_5000) o.t5 = Math.round(a.fastestSplit_5000); }
  const u = (a.summarizedExerciseSets || []).map(e => ({ n: e.category || '', s: e.sets || 0, w: e.reps || 0, kg: (e.maxWeight || 0) / 1000, vol: (e.volume || 0) / 1000 }));
  if (u.length) o.ueb = u;
  return o;
}

/* Ergebnis: { 'JJJJ-MM-TT': { schlaf, bedarf, score, atem, hrv, rhr, stress, bb, akt: [] } } */
export function umwandeln(d) {
  const t = {}, tag = x => t[x] ??= { akt: [] };
  for (const s of liste(d.sleep, 'data')) if (s.calendarDate) Object.assign(tag(s.calendarDate), {
    schlaf: s.sleepTimeSeconds ? rund(s.sleepTimeSeconds / 60) : undefined, bedarf: s.sleepNeed?.actual,
    score: s.sleepScores?.overall?.value, atem: rund(s.averageRespirationValue) });
  for (const h of liste(d.hrv, 'data', 'hrvSummaries')) if (h.calendarDate) tag(h.calendarDate).hrv = h.lastNightAvg;
  for (const g of liste(d.tag, 'data', 'data')) if (g.calendarDate) Object.assign(tag(g.calendarDate), {
    rhr: g.heartRate?.restingValue, stress: g.stress?.avgLevel, bb: g.bodyBattery?.maxValue });
  for (const a of liste(d.akt, 'data')) if (a.startTimeLocal) tag(a.startTimeLocal.slice(0, 10)).akt.push(aktivitaet(a));
  return Object.fromEntries(Object.entries(t).filter(([k]) => /^\d{4}-\d\d-\d\d$/.test(k)).sort()
    .map(([k, x]) => [k, Object.fromEntries(Object.entries(x).filter(([, v]) => v != null))]));
}
