/* Anmeldung, Startfragen, Einstellungen und die Verbindung zum eigenen Server */
import { ARTEN, DEHNEN, LIFT, bauen, pruefen, plus, montag } from './plan.js';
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
  /* Ziele mit Termin bestimmen den Plan */
  const kasten = (art, name, an, ...felder) => { const c = el('input', { type: 'checkbox', 'data-ziel': art }); c.checked = !!an; const box = el('div', { class: 'reihe', hidden: !c.checked }, ...felder); c.onchange = () => box.hidden = !c.checked; return { an: c, box: el('div', { class: 'zielbox' }, el('label', { class: 'wahl' }, c, name), felder.length ? box : '') }; };
  const Z = Object.fromEntries([['dauer', '30 Minuten am Stück laufen'], ['fuenf', 'Schneller über 5 km', '25:00'], ['zehn', '10 km', '55:00'], ['halb', 'Halbmarathon', '2:00:00'], ['bank', 'Mehr Gewicht beim Bankdrücken', '90', '80'], ['knie', 'Mehr Gewicht bei Kniebeugen', '110', '100'], ['heben', 'Mehr Gewicht beim Kreuzheben', '130', '120']].map(([art, name, zp, sp]) => {
    const a = v.ziele?.find(z => z.art === art), l = LIFT.includes(art), s = l ? ein({ inputmode: 'decimal', placeholder: sp }) : null, z = zp ? ein({ placeholder: zp }) : null, d = el('input', { type: 'date' });
    if (a) { if (s) s.value = komma(a.stand); if (z) z.value = l ? komma(a.ziel) : alsZeit(a.ziel); d.value = a.datum; }
    return [art, { ...kasten(art, name, a, ...(s ? [feld('Bestwert für eine Wiederholung in kg', s)] : []), ...(z ? [feld(l ? 'Ziel in kg' : 'Zielzeit', z)] : []), feld('Test oder Wettkampf am', d)), wert: () => ({ art, ...(s ? { stand: zahl(s.value) } : {}), ...(z ? { ziel: l ? zahl(z.value) : zeit(z.value) } : {}), datum: d.value }) }];
  }));
  /* Ziele ohne Termin. Beim neuen Plan gilt, was zuletzt im Reiter Ziele stand. */
  const kl = D['ziele/klimm'], bw = D['ziele/beweglich'], erste = x => String(x ?? '').match(/\d+/)?.[0] ?? '', klS = ein({ inputmode: 'numeric', placeholder: '0' }), klZ = ein({ inputmode: 'numeric', placeholder: '10' }), bwA = el('select', {}, ...Object.entries(DEHNEN).map(([a, [n]]) => el('option', { value: a }, n)));
  if (kl) { klS.value = erste(kl.stand); klZ.value = erste(kl.ziel); } if (DEHNEN[bw?.was]) bwA.value = bw.was;
  const N = { klimm: kasten('klimm', 'Mehr Klimmzüge', kl, feld('Schaffst du jetzt am Stück', klS, 'Auch 0 ist in Ordnung'), feld('Ziel am Stück', klZ)), muskeln: kasten('muskeln', 'Muskeln aufbauen', D['ziele/muskeln']), beweglich: kasten('beweglich', 'Beweglicher werden', bw, feld('Was möchtest du können?', bwA)) };
  /* Eigene Ziele */
  const E = [], eBox = el('div', { class: 'form', style: 'margin:0' }), dIso = x => { const m = String(x || '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
  const eigen = (id, a = {}) => {
    const f = { name: ein({ maxlength: 60, placeholder: 'zum Beispiel Handstand' }), stand: ein({ maxlength: 60, placeholder: '5 s' }), ziel: ein({ maxlength: 60, placeholder: '30 s' }), datum: el('input', { type: 'date' }), tun: ein({ maxlength: 120, placeholder: 'zum Beispiel 10 min an der Wand üben' }) }; for (const x in f) f[x].value = (x === 'datum' ? dIso(a.wann) : a[x]) || '';
    const tg = new Set(a.tage || []), z = { wert: () => ({ id, ...Object.fromEntries(Object.entries(f).map(([x, y]) => [x, y.value.trim()])), tage: T.map(t => t[0]).filter(t => tg.has(t)) }) };
    const b = el('div', { class: 'zielbox eigen', 'data-eigen': id }, el('div', { class: 'reihe', style: 'margin:0' }, feld('Dein Ziel', f.name), feld('Stand jetzt', f.stand), feld('Zielwert', f.ziel), feld('Termin', f.datum, 'Wenn es einen gibt')), feld('Was willst du dafür tun?', f.tun, 'Erscheint an den gewählten Tagen unter „Heute“. Du kannst es auch leer lassen.'),
      el('div', { class: 'wtage', role: 'group', 'aria-label': 'An diesen Tagen' }, ...T.map(([t, n]) => { const k = el('button', { type: 'button', 'aria-label': n, 'aria-pressed': String(tg.has(t)), onclick: () => { tg.has(t) ? tg.delete(t) : tg.add(t); k.setAttribute('aria-pressed', String(tg.has(t))); } }, n.slice(0, 2)); return k; })),
      el('div', {}, el('button', { type: 'button', onclick: () => { E.splice(E.indexOf(z), 1); b.remove(); ePlus.focus(); } }, 'Dieses Ziel entfernen')));
    E.push(z); eBox.append(b); return f.name;
  };
  const ePlus = el('button', { type: 'button', id: 'eplus', onclick: () => eigen('eigen' + Date.now().toString(36)).focus() }, 'Eigenes Ziel hinzufügen');
  Object.entries(D).filter(([p, d]) => p.startsWith('ziele/') && d.eigen).sort((a, b) => (a[1].sort ?? 99) - (b[1].sort ?? 99)).forEach(([p, d]) => eigen(p.slice(6), d));
  const k = el('button', { class: 'go' }, alt ? 'Neuen Plan erstellen' : 'Plan erstellen');
  zeige(el('h1', { style: 'font-size:28px' }, alt ? 'Neuer Plan' : 'Dein Trainingsplan'), el('p', { style: 'margin-top:6px;color:var(--dim)' }, alt ? 'Der neue Plan ersetzt den alten samt deinen Änderungen daran. Garmin-Werte und eingetragene Trainings bleiben.' : 'Aus deinen Antworten entsteht ein Startplan. Du kannst danach jeden Text darin ändern.'),
    el('form', { class: 'form', id: 'fragen', novalidate: true, onsubmit: tun(k, f, async () => {
      const t = Object.fromEntries(Object.entries(tage).map(([a, s]) => [a, s.value])), l = Object.values(t).includes('Laufen');
      const e = { name: n.value.trim(), start: start.value || heute(), pause: pause.checked, stunden: zahl(std.value), maxStunden: zahl(max.value), km: l ? zahl(km.value) : 0, lang: l ? zahl(lang.value) : 0, fuenf: l && fuenf.value.trim() ? zeit(fuenf.value) ?? -1 : null, tage: t, ziele: Object.values(Z).filter(z => z.an.checked).map(z => z.wert()),
        neben: { ...(N.klimm.an.checked ? { klimm: { stand: zahl(klS.value || '0'), ziel: zahl(klZ.value) } } : {}), ...(N.muskeln.an.checked ? { muskeln: true } : {}), ...(N.beweglich.an.checked ? { beweglich: bwA.value } : {}) }, eigene: E.map(z => z.wert()) };
      if (e.km == null) e.km = -1; if (e.lang == null) e.lang = -1;
      const x = pruefen(e); if (montag(e.start) < M) x.push('Der Start darf nicht vor dieser Woche liegen.');
      if (x.length) { f.replaceChildren(...x.map(y => el('p', {}, y))); return; }
      const { daten } = bauen(e, heute()); await api('plan', { daten }); location.hash = ''; location.reload();
    }) },
      el('div', { class: 'card form' }, el('h2', {}, 'Über dich'), el('div', { class: 'reihe' }, feld('Vorname', n, 'Nur für die Begrüßung'), feld('Start in der Woche vom', start)), el('div', { class: 'reihe' }, feld('Training pro Woche in Stunden', std, 'Schnitt der letzten vier Wochen'), feld('Höchstens möglich in Stunden', max, 'Auch in vollen Wochen')), el('label', { class: 'wahl' }, pause, 'Ich war zuletzt krank, verletzt oder länger raus')),
      el('div', { class: 'card form' }, el('h2', {}, 'Deine Woche'), el('p', { class: 'small' }, 'Lass mindestens einen Ruhetag frei.'), el('div', { class: 'reihe' }, ...T.map(([a, b]) => feld(b, tage[a]))), laufFelder),
      el('div', { class: 'card form' }, el('h2', {}, 'Deine Ziele'), el('p', { class: 'small' }, 'Ein oder zwei Ziele mit Termin reichen. Danach richten sich Aufbau und Länge deines Plans. Ohne Termin entsteht ein Plan über 24 Wochen.'),
        el('h3', {}, 'Laufen, mit Termin'), ...['dauer', 'fuenf', 'zehn', 'halb'].map(a => Z[a].box), el('h3', {}, 'Maximalgewicht, mit Termin'), el('p', { class: 'small' }, 'Wähle höchstens eine dieser drei Übungen.'), ...LIFT.map(a => Z[a].box),
        el('h3', {}, 'Nebenbei, ohne Termin'), el('p', { class: 'small' }, 'Diese Ziele ergänzen deine Trainingstage um passende Übungen.'), ...Object.values(N).map(n => n.box)),
      el('div', { class: 'card form' }, el('h2', {}, 'Eigene Ziele'), el('p', { class: 'small' }, 'Trag ein, was in der Liste fehlt. Dafür kennt die Seite keine Trainingsregeln: Der Plan ändert sich dadurch nicht, und du legst selbst fest, was du dafür tust.'), eBox, el('div', {}, ePlus)),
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
