/* Anmeldung, Startfragen, Einstellungen und die Verbindung zum eigenen Server */
import { ARTEN, bauen, pruefen, plus, montag } from './plan.js';
const $ = i => document.getElementById(i), vor = $('vor');
const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) n === 'class' ? e.className = v : n.startsWith('on') ? e.addEventListener(n.slice(2), v) : v === true ? e.setAttribute(n, '') : v !== false && v != null && e.setAttribute(n, v); e.append(...k); return e; };
const heute = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const KEY = 'https://connect.garmin.com/app/settings/personalApiToken';

async function api(weg, daten) {
  let a;
  try { a = await fetch('/api/' + weg, daten === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten) }); }
  catch { throw Object.assign(new Error('netz'), { code: 'netz' }); }
  const j = await a.json().catch(() => ({}));
  if (a.ok) return j;
  const code = j.fehler || 'server';
  if (code === 'anmelden') anmeldung();
  throw Object.assign(new Error(code), { code });
}

/* Kleiner Datenspeicher: Stand im Speicher, jede Änderung geht an den Server */
let D = {}; const hoerer = [];
const kopie = x => JSON.parse(JSON.stringify(x));
const misch = (a, b) => { for (const k in b) b[k] === null ? delete a[k] : typeof b[k] === 'object' && !Array.isArray(b[k]) ? a[k] = misch(a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? a[k] : {}, b[k]) : a[k] = b[k]; return a; };
const bild = c => { const docs = Object.keys(D).filter(p => p.startsWith(c + '/')).map(p => { const v = kopie(D[p]); return { id: p.slice(c.length + 1), data: () => v }; }); return { docs, empty: !docs.length, metadata: { fromCache: false } }; };
const melden = c => hoerer.filter(h => h.c === c).forEach(h => h.f(bild(c)));
const nach = async (p, t, d) => { await api('schreiben', { p, t, d }); t === 'delete' ? delete D[p] : t === 'set' ? D[p] = kopie(d) : misch(D[p], kopie(d)); melden(p.split('/')[0]); };
const db = {
  doc: p => ({ set: d => nach(p, 'set', d), update: d => nach(p, 'update', d), delete: () => nach(p, 'delete') }),
  collection: c => ({ limit() { return this; }, onSnapshot(f) { hoerer.push({ c, f }); setTimeout(() => f(bild(c)), 0); } }),
};
const tp = window.tp = {
  db, garmin: false,
  async holen(von, bis) {
    try { const r = await api('garmin', { von, bis }); for (const [t, v] of Object.entries(r.vital)) D['vital/' + t] = v; D['sync/garmin'] = r.sync; melden('vital'); melden('sync'); }
    catch (e) { if (['schluessel', 'zuviel', 'garmin'].includes(e.code)) { D['sync/garmin'] = { zeit: new Date().toISOString(), ergebnis: 'fehler', code: e.code }; melden('sync'); } throw e; }
  },
};

const TEXT = { netz: 'Keine Verbindung. Prüfe dein Internet und versuch es noch einmal.', passwort: 'Das Passwort stimmt nicht.', gesperrt: 'Zu viele Versuche. Warte 15 Minuten und versuch es dann noch einmal.', schluessel: 'Garmin nimmt diesen Schlüssel nicht an. Kopiere ihn noch einmal vollständig oder erstelle einen neuen.', zuviel: 'Garmin lässt gerade keine weiteren Abrufe zu. Versuch es später noch einmal.', garmin: 'Garmin antwortet gerade nicht. Versuch es später noch einmal.', server: 'Das hat nicht geklappt. Versuch es noch einmal.' };
const text = e => TEXT[e.code] || TEXT.server;
const zeige = (...k) => { $('seite').hidden = true; vor.hidden = false; vor.replaceChildren(el('div', { class: 'eng', style: 'padding-block:28px 60px' }, ...k)); scrollTo(0, 0); };
const feld = (name, e, klein) => el('label', { class: 'feld' }, el('span', {}, name), e, klein ? el('small', {}, klein) : '');
const ein = (a = {}) => el('input', { type: 'text', autocomplete: 'off', ...a });
const meldung = () => el('div', { class: 'fehler', role: 'alert' });
/* Knopf sperren, solange etwas läuft, Fehler neben dem Formular zeigen */
const tun = (knopf, f, arbeit) => async ev => { ev?.preventDefault(); if (knopf.disabled) return; knopf.disabled = true; f.replaceChildren(); try { await arbeit(); } catch (e) { f.replaceChildren(text(e)); } finally { knopf.disabled = false; } };

function anmeldung() {
  if ($('anmeldung')) return;
  const p = el('input', { type: 'password', autocomplete: 'current-password', required: true, id: 'passwort' }), f = meldung(), k = el('button', { class: 'go' }, 'Anmelden');
  zeige(el('h1', { style: 'font-size:28px' }, 'Trainingsplan'), el('form', { class: 'card form', id: 'anmeldung', onsubmit: tun(k, f, async () => { await api('anmelden', { passwort: p.value }); location.reload(); }) },
    feld('Passwort', p, 'Das Passwort hast du beim Einrichten bei Cloudflare festgelegt.'), f, el('div', {}, k)));
  p.focus();
}

/* Garmin-Schlüssel: geht nur an den eigenen Server und kommt nie zurück */
function garminForm(fertig) {
  const s = el('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', id: 'gkey' }), f = meldung(), k = el('button', { class: 'go' }, 'Schlüssel prüfen und speichern');
  return el('form', { class: 'form', onsubmit: tun(k, f, async () => { await api('schluessel', { schluessel: s.value }); s.value = ''; tp.garmin = true; await fertig(); }) },
    el('ol', {}, el('li', {}, 'Öffne die ', el('a', { href: KEY, target: '_blank', rel: 'noopener' }, 'Schlüssel-Seite von Garmin'), ' und melde dich an.'), el('li', {}, 'Erstelle einen Schlüssel. Wähle als Laufzeit ein Jahr.'), el('li', {}, 'Kopiere ihn sofort, Garmin zeigt ihn nur einmal.')),
    feld('Garmin-Schlüssel', s, 'Er wird verschlüsselt in deiner eigenen Kopie gespeichert. Gib ihn sonst niemandem.'), f, el('div', {}, k));
}

const zahl = x => { const n = parseFloat(String(x).trim().replace(',', '.')); return Number.isFinite(n) ? n : null; };
const zeit = x => { const p = String(x).trim().split(':'); if (p.length < 2 || p.length > 3 || p.some(q => !/^\d+$/.test(q))) return null; return p.reduce((a, n) => a * 60 + +n, 0); };
const alsZeit = t => t == null ? '' : `${t >= 3600 ? Math.floor(t / 3600) + ':' + String(Math.floor(t % 3600 / 60)).padStart(2, '0') : Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
const komma = n => n == null ? '' : String(n).replace('.', ',');

function fragen(alt) {
  const v = alt || {}, f = meldung(), T = [['mo', 'Montag'], ['di', 'Dienstag'], ['mi', 'Mittwoch'], ['do', 'Donnerstag'], ['fr', 'Freitag'], ['sa', 'Samstag'], ['so', 'Sonntag']];
  const n = ein({ maxlength: 40, autocomplete: 'given-name' }), start = el('input', { type: 'date' }), std = ein({ inputmode: 'decimal' }), max = ein({ inputmode: 'decimal' }), km = ein({ inputmode: 'decimal' }), lang = ein({ inputmode: 'decimal' }), fuenf = ein({ placeholder: '27:30' }), pause = el('input', { type: 'checkbox' });
  const M = montag(heute()); n.value = v.name || ''; start.value = v.start && v.start >= M ? v.start : heute() === M ? M : plus(M, 7); std.value = komma(v.stunden); max.value = komma(v.maxStunden); km.value = komma(v.km ?? 0); lang.value = komma(v.lang ?? 0); fuenf.value = alsZeit(v.fuenf); pause.checked = !!v.pause;
  const VOR = { mo: 'Kraft', di: 'Laufen', do: 'Kraft', sa: 'Laufen' }, tage = {}, laufFelder = el('div', { class: 'reihe' }, feld('Laufkilometer pro Woche', km, 'Schnitt der letzten vier Wochen'), feld('Längster Lauf in km', lang, 'In den letzten 30 Tagen'), feld('Zeit über 5 km', fuenf, 'Falls bekannt, Minuten:Sekunden'));
  const sicht = () => { laufFelder.hidden = !Object.values(tage).some(s => s.value === 'Laufen'); };
  for (const [k] of T) { const s = el('select', { onchange: sicht }, ...ARTEN.map(a => el('option', { value: a }, a))); s.value = v.tage?.[k] || VOR[k] || 'Ruhetag'; tage[k] = s; } sicht();
  const Z = [['bank', 'Mehr Gewicht beim Bankdrücken', 'Bestwert für eine Wiederholung in kg', '80', 'Ziel in kg', '90'], ['fuenf', 'Schneller über 5 km', null, null, 'Zielzeit', '25:00'], ['halb', 'Halbmarathon', null, null, 'Zielzeit', '2:00:00']].map(([art, name, sn, sp, zn, zp]) => {
    const a = v.ziele?.find(z => z.art === art), an = el('input', { type: 'checkbox', 'data-ziel': art }), s = sn ? ein({ inputmode: 'decimal', placeholder: sp }) : null, z = ein({ placeholder: zp }), d = el('input', { type: 'date' });
    if (a) { an.checked = true; if (s) s.value = komma(a.stand); z.value = art === 'bank' ? komma(a.ziel) : alsZeit(a.ziel); d.value = a.datum; }
    const box = el('div', { class: 'reihe', hidden: !an.checked }, s ? feld(sn, s) : '', feld(zn, z), feld('Test oder Wettkampf am', d)); an.onchange = () => box.hidden = !an.checked;
    return { an, box: el('div', { class: 'zielbox' }, el('label', { class: 'wahl' }, an, name), box), wert: () => ({ art, ...(s ? { stand: zahl(s.value) } : {}), ziel: art === 'bank' ? zahl(z.value) : zeit(z.value), datum: d.value }) };
  });
  const k = el('button', { class: 'go' }, alt ? 'Neuen Plan erstellen' : 'Plan erstellen');
  zeige(el('h1', { style: 'font-size:28px' }, alt ? 'Neuer Plan' : 'Dein Trainingsplan'), el('p', { style: 'margin-top:6px;color:var(--dim)' }, alt ? 'Der neue Plan ersetzt den alten samt deinen Änderungen daran. Garmin-Werte und eingetragene Trainings bleiben.' : 'Aus deinen Antworten entsteht ein Startplan. Du kannst danach jeden Text darin ändern.'),
    el('form', { class: 'form', id: 'fragen', novalidate: true, onsubmit: tun(k, f, async () => {
      const t = Object.fromEntries(Object.entries(tage).map(([a, s]) => [a, s.value])), l = Object.values(t).includes('Laufen');
      const e = { name: n.value.trim(), start: start.value || heute(), pause: pause.checked, stunden: zahl(std.value), maxStunden: zahl(max.value), km: l ? zahl(km.value) : 0, lang: l ? zahl(lang.value) : 0, fuenf: l && fuenf.value.trim() ? zeit(fuenf.value) ?? -1 : null, tage: t, ziele: Z.filter(z => z.an.checked).map(z => z.wert()) };
      if (e.km == null) e.km = -1; if (e.lang == null) e.lang = -1;
      const x = pruefen(e); if (montag(e.start) < M) x.push('Der Start darf nicht vor dieser Woche liegen.');
      if (x.length) { f.replaceChildren(...x.map(y => el('p', {}, y))); return; }
      const { daten } = bauen(e, heute()); await api('plan', { daten }); location.hash = ''; location.reload();
    }) },
      el('div', { class: 'card form' }, el('h2', {}, 'Über dich'), el('div', { class: 'reihe' }, feld('Vorname', n, 'Nur für die Begrüßung'), feld('Start in der Woche vom', start)), el('div', { class: 'reihe' }, feld('Training pro Woche in Stunden', std, 'Schnitt der letzten vier Wochen'), feld('Höchstens möglich in Stunden', max, 'Auch in vollen Wochen')), el('label', { class: 'wahl' }, pause, 'Ich war zuletzt krank, verletzt oder länger raus')),
      el('div', { class: 'card form' }, el('h2', {}, 'Deine Woche'), el('p', { class: 'small' }, 'Lass mindestens einen Ruhetag frei.'), el('div', { class: 'reihe' }, ...T.map(([a, b]) => feld(b, tage[a]))), laufFelder),
      el('div', { class: 'card form' }, el('h2', {}, 'Deine Ziele'), el('p', { class: 'small' }, 'Ein oder zwei Ziele reichen. Ohne Ziel entsteht ein Plan über 24 Wochen zum Fitbleiben.'), ...Z.map(z => z.box)),
      el('p', { class: 'small' }, 'Bei Herz-Kreislauf-Erkrankung, Brustschmerz, Schwindel bei Belastung, frischer Verletzung oder in der Schwangerschaft: Sprich den Plan vor dem Start ärztlich ab.'),
      f, el('div', { class: 'row', style: 'margin:0' }, k, alt ? el('button', { type: 'button', onclick: () => location.reload() }, 'Abbrechen') : '')));
}

function mehr() {
  const p = D['profil/ich'] || {}, box = $('mehr'), f = meldung(), weg = el('button', {}, 'Schlüssel löschen'); weg.onclick = tun(weg, f, async () => { await api('schluessel-loeschen', {}); tp.garmin = false; melden('sync'); mehr(); });
  const ab = el('button', {}, 'Abmelden'), f2 = meldung(); ab.onclick = tun(ab, f2, async () => { await api('abmelden', {}); location.reload(); });
  box.replaceChildren(
    el('div', { class: 'card', style: 'margin-top:14px', id: 'garminbox' }, el('h2', {}, 'Garmin'), tp.garmin ? el('div', {}, el('p', { style: 'margin-top:6px' }, 'Dein Schlüssel ist gespeichert. Die Werte werden beim Öffnen der Seite geholt.'), el('details', {}, el('summary', {}, 'Neuen Schlüssel eintragen'), garminForm(async () => { mehr(); tp.abrufen?.(); })), el('div', { class: 'row' }, weg), f)
      : el('div', {}, el('p', { style: 'margin-top:6px' }, 'Mit deinem Schlüssel erscheinen Schlaf, Herzfrequenzvariabilität (HRV), Ruhepuls und Trainings von deiner Uhr. Ohne geht alles andere auch.'), garminForm(async () => { mehr(); location.hash = 'heute'; tp.abrufen?.(true); }))),
    ...(p.hinweise?.length ? [el('div', { class: 'card', style: 'margin-top:14px' }, el('h2', {}, 'Hinweise zu deinem Plan'), ...p.hinweise.map(h => el('p', { class: 'hinweis', style: 'margin-top:8px' }, h)))] : []),
    el('div', { class: 'card', style: 'margin-top:14px' }, el('h2', {}, 'Plan und Daten'), el('p', { style: 'margin-top:6px' }, 'Neue Ziele oder andere Trainingstage? Beantworte die Startfragen noch einmal.'),
      el('div', { class: 'row' }, el('button', { id: 'neuplan', onclick: () => fragen(p.eingaben || {}) }, 'Neuen Plan erstellen'), el('button', { onclick: () => { const u = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' })); el('a', { href: u, download: `trainingsplan-${heute()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } }, 'Daten sichern'), ab), f2));
}

(async () => {
  let r;
  try { r = await api('daten'); } catch (e) {
    if (e.code === 'einrichtung') zeige(el('div', { class: 'card form' }, el('h2', {}, 'Fast fertig'), el('p', {}, 'Es fehlt noch ein Passwort mit mindestens 12 Zeichen. Öffne bei Cloudflare dein Projekt, dann Settings, dann Variables and Secrets, und lege ein Secret mit dem Namen PASSWORT an. Lade diese Seite danach neu.')));
    else if (e.code !== 'anmelden') zeige(el('div', { class: 'card form' }, el('p', {}, text(e)), el('div', {}, el('button', { onclick: () => location.reload() }, 'Neu laden'))));
    return;
  }
  D = r.daten; tp.garmin = r.garmin;
  if (!D['profil/ich']) return fragen();
  vor.hidden = true; $('seite').hidden = false; mehr();
  await import('./app.js');
})();
