/* Baut aus den Startfragen einen Plan. Reine Rechnung ohne Seite, damit sie sich testen lässt.
   Belegt sind schwere Gewichte für Maximalkraft, viel lockeres Laufen und weniger Umfang vor dem Test.
   Prozentwerte, Steigerungsraten und die Entlastung jede vierte Woche sind Erfahrungswerte. */
const TAGE = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'], KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const ARTEN = ['Ruhetag', 'Kraft', 'Laufen', 'Radfahren', 'Schwimmen', 'Kajak', 'Drachenboot', 'Kanupolo'];
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }, iso = d => d.toISOString().slice(0, 10);
export const plus = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const montag = s => plus(s, -((pd(s).getUTCDay() + 6) % 7));
const tageBis = (a, b) => Math.round((pd(b) - pd(a)) / 864e5), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r25 = x => Math.max(20, Math.round(x / 2.5) * 2.5), num = x => String(x).replace('.', ','), datum = s => { const [y, m, d] = s.split('-').map(Number); return `${d}.${m}.${y}`; };
export const mmss = t => { t = Math.round(t); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };
export const riegel = (t, von, nach) => t * (nach / von) ** 1.06;
export const NAME = { bank: 'Bankdrücken', knie: 'Kniebeugen', heben: 'Kreuzheben', dauer: '30 Minuten laufen', fuenf: '5 km', zehn: '10 km', halb: 'Halbmarathon' };
export const LIFT = ['bank', 'knie', 'heben'], IM = { bank: 'im Bankdrücken', knie: 'bei Kniebeugen', heben: 'im Kreuzheben' };
const istLift = z => LIFT.includes(z?.art), LAUFTEST = { fuenf: 'Test über 5 km', zehn: 'Test über 10 km', halb: 'Halbmarathon', dauer: '30 Minuten am Stück' }, KM = { fuenf: 5, zehn: 10, halb: 21.1 };
/* Vom Gehen zum Laufen: die Stufen sind Erfahrungswerte */
const STUFEN = ['8-mal 1 min laufen, dazwischen 2 min gehen', '8-mal 90 s laufen, dazwischen 2 min gehen', '7-mal 2 min laufen, dazwischen 2 min gehen', '6-mal 3 min laufen, dazwischen 2 min gehen', '5-mal 4 min laufen, dazwischen 2 min gehen', '4-mal 5 min laufen, dazwischen 2 min gehen', '3-mal 8 min laufen, dazwischen 2 min gehen', '2-mal 12 min laufen, dazwischen 2 min gehen', '20 min am Stück laufen', '25 min am Stück laufen'];
export const DEHNEN = { zehen: ['Zehen berühren', 'Oberschenkelrückseite und Waden'], spagat: ['Längsspagat', 'Oberschenkelrückseite und Hüftbeuger'], hocke: ['Tiefe Hocke', 'Waden und Innenseite der Oberschenkel'] };
const PROW = .005; /* höchstens 0,5 % Fortschritt pro Woche einplanen */

/* e: { name, start, pause, stunden, maxStunden, km, lang, fuenf, tage:{mo..so}, ziele:[{art, stand, ziel, datum}],
   neben:{ klimm:{stand, ziel}, muskeln:true, beweglich:'spagat' }, eigene:[{id, name, stand, ziel, datum, tun, tage:[…]}] } */
export function pruefen(e) {
  const f = [], tage = TAGE.map(t => e.tage[t]);
  if (tage.every(t => t === 'Ruhetag')) f.push('Wähle mindestens einen Trainingstag.');
  if (!(e.stunden > 0) || !(e.maxStunden >= e.stunden) || e.maxStunden > 30) f.push('Prüfe die Stunden pro Woche. Das Höchste muss mindestens so groß sein wie dein aktueller Wert.');
  if (tage.includes('Laufen') && (!(e.km >= 0 && e.km <= 200) || !(e.lang >= 0 && e.lang <= 60))) f.push('Prüfe deine Laufkilometer.');
  if (tage.includes('Laufen') && e.lang > e.km) f.push('Der längste Lauf kann nicht länger sein als alle Kilometer der Woche zusammen.');
  if (e.fuenf != null && !(e.fuenf >= 720 && e.fuenf <= 3600)) f.push('Prüfe deine 5-km-Zeit. Schreib sie als Minuten:Sekunden, zum Beispiel 27:30.');
  for (const z of e.ziele) {
    const n = NAME[z.art], w = z.datum ? tageBis(e.start, z.datum) / 7 : -1;
    if (!(w >= 4 && w <= 52)) f.push(`${n}: Der Termin muss 4 bis 52 Wochen nach dem Start liegen.`);
    if (istLift(z)) {
      const max = z.art === 'bank' ? 350 : 450;
      if (!(z.stand >= 20 && z.stand <= max && z.ziel > z.stand && z.ziel <= max + 50)) f.push(`${n}: Prüfe Bestwert und Ziel in kg.`);
      if (!tage.includes('Kraft')) f.push(`Für dein Ziel ${IM[z.art]} brauchst du mindestens einen Krafttag.`);
    } else if (z.art === 'dauer') {
      if (e.lang >= 5) f.push('30 Minuten laufen: Dein längster Lauf ist schon etwa so lang. Wähle lieber ein Ziel über 5 oder 10 km.');
      if (tage.filter(t => t === 'Laufen').length < 2) f.push(`${n}: Dafür brauchst du mindestens zwei Lauftage.`);
    } else {
      if (!(z.ziel > 0) || (z.art === 'fuenf' ? !(z.ziel >= 720 && z.ziel <= 3600) : z.art === 'zehn' ? !(z.ziel >= 1560 && z.ziel <= 7200) : !(z.ziel >= 3500 && z.ziel <= 14400))) f.push(`${n}: Prüfe die Zielzeit.`);
      if (z.art === 'fuenf' && e.fuenf && z.ziel >= e.fuenf) f.push('5 km: Die Zielzeit muss schneller sein als deine aktuelle Zeit.');
      if (tage.filter(t => t === 'Laufen').length < 2) f.push(`${n}: Dafür brauchst du mindestens zwei Lauftage.`);
    }
  }
  const D = e.ziele.map(z => z.datum); if (new Set(D).size < D.length) f.push('Lege deine Ziele auf verschiedene Tage.');
  if (e.ziele.filter(istLift).length > 1) f.push('Wähle nur eine Übung für dein Maximalgewicht: Bankdrücken, Kniebeugen oder Kreuzheben.');
  if (e.ziele.some(z => z.art === 'dauer') && e.ziele.some(z => KM[z.art])) f.push('30 Minuten am Stück laufen kommt vor einem Ziel über eine Strecke. Wähle nur eines von beiden.');
  const { klimm, muskeln } = e.neben || {};
  if (klimm && !(Number.isInteger(klimm.stand) && klimm.stand >= 0 && Number.isInteger(klimm.ziel) && klimm.ziel > klimm.stand && klimm.ziel <= 60)) f.push('Klimmzüge: Trag ganze Zahlen ein. Das Ziel muss höher sein als dein aktueller Wert.');
  if ((klimm || muskeln) && !tage.includes('Kraft')) f.push(`${klimm ? 'Klimmzüge' : 'Muskeln aufbauen'}: Dafür brauchst du mindestens einen Krafttag.`);
  for (const z of e.eigene || []) {
    if (!z.name) f.push('Gib deinem eigenen Ziel einen Namen.');
    if (!!z.tun !== !!z.tage?.length) f.push(`${z.name || 'Eigenes Ziel'}: Trag ein, was du tun willst, und wähle dafür mindestens einen Tag. Oder lass beides leer.`);
  }
  return [...new Set(f)];
}

export function bauen(e, heute = e.start) {
  const start = montag(e.start), ziele = [...e.ziele].sort((a, b) => a.datum < b.datum ? -1 : 1), hinweise = [];
  const letzter = ziele.length ? ziele.at(-1).datum : plus(start, 24 * 7 - 1), W = [];
  for (let w = start; w <= letzter; w = plus(w, 7)) W.push(w);
  if (ziele.length) W.push(plus(W.at(-1), 7));
  const tage = TAGE.map(t => e.tage[t]), idx = a => tage.flatMap((t, i) => t === a ? [i] : []), lauf = idx('Laufen'), kraft = idx('Kraft');
  const woche = z => W.indexOf(montag(z.datum)), bank = ziele.find(istLift), finde = a => ziele.find(z => z.art === a), fuenf = finde('fuenf'), zehn = finde('zehn'), halb = finde('halb'), dauer = finde('dauer'), LN = bank && NAME[bank.art];

  /* Erwarteter Fortschritt: bis zum Ziel, aber höchstens 0,5 % pro Woche */
  const linie = (a, b, n, hoch) => { const g = Math.abs(b / a - 1), moegl = PROW * n; const ende = hoch ? Math.min(b, a * (1 + moegl)) : Math.max(b, a * (1 - moegl)); return { ende, zuviel: g > moegl * 2 }; };
  const nb = bank ? Math.max(1, woche(bank)) : 1, lb = bank && linie(bank.stand, bank.ziel, nb, true);
  const maxAm = i => bank ? bank.stand + (lb.ende - bank.stand) * clamp(i / nb, 0, 1) : null;
  const z5 = fuenf ? fuenf.ziel : zehn ? riegel(zehn.ziel, 10, 5) : halb ? riegel(halb.ziel, 21.0975, 5) : null, a5 = e.fuenf || null, zl = fuenf || zehn || halb, nl = zl ? Math.max(1, woche(zl)) : 1;
  const ll = a5 && z5 ? linie(a5, Math.min(z5, a5), nl, false) : null;
  const zeitAm = i => a5 ? ll ? a5 + (ll.ende - a5) * clamp(i / nl, 0, 1) : a5 : null;
  if (lb?.zuviel) hinweise.push(`${num(bank.ziel)} kg bis zum ${datum(bank.datum)} sind sehr ehrgeizig. Der Plan steigert die Gewichte vorsichtiger. Plane einen späteren Termin oder ein Zwischenziel ein.`);
  if (a5 && z5 && linie(a5, z5, nl, false).zuviel && z5 < a5) hinweise.push(`Deine Zielzeit über ${fuenf ? '5 km' : zehn ? '10 km' : 'den Halbmarathon'} ist sehr ehrgeizig. Der Plan rechnet mit einem kleineren Fortschritt.`);

  /* Art jeder Woche, rückwärts vom nächsten Ziel gezählt */
  const next = i => ziele.find(z => woche(z) >= i), typ = [], rest = [];
  W.forEach((w, i) => {
    const z = next(i), j = z ? woche(z) - i : null; rest[i] = j;
    typ[i] = !z && ziele.length ? 'Erholung' : e.pause && i < 2 && j !== 0 ? 'Einstieg' : j === 0 ? 'Test' : j === 1 || j === 2 && z.art === 'halb' ? 'Tapering'
      : i && typ[i - 1] === 'Test' ? 'Erholung' : j == null ? i % 4 === 3 ? 'Entlastung' : 'Belastung' : j >= 5 && j % 4 === 1 && i >= 2 && typ[i - 1] !== 'Erholung' ? 'Entlastung' : 'Belastung';
  });

  /* Lauftage: langer Lauf am spätesten Wochenendtag, Intervalle möglichst weit davon entfernt */
  const lang = lauf.length ? lauf.at(-1) : -1, abst = i => Math.min((i - lang + 7) % 7, (lang - i + 7) % 7);
  const intv = lauf.length > 1 && zl ? [...lauf].filter(i => i !== lang).sort((a, b) => abst(b) - abst(a))[0] : -1;
  const kmMax = Math.max(e.km, halb ? clamp(e.km * 2, 36, 55) : zehn ? clamp(e.km * 1.8, 22, 50) : Math.min(45, Math.max(15, e.km * 1.7)), 0), langMax = Math.max(e.lang, halb ? 18 : zehn ? 14 : fuenf ? 12 : 10);
  let km = Math.max(e.km, lauf.length * 2), lg = Math.max(e.lang, 2), std = e.stunden, maxLang = 0; const verlaufLang = [];

  const daten = {}, mesoVon = [], z30 = i => Math.max(e.lang, 2, ...verlaufLang.slice(Math.max(0, i - 4), i));
  const M = []; /* Blöcke */
  const phasen = [];
  const blockArt = i => { const t = typ[i], j = rest[i]; if (t === 'Test') return 'test'; if (t === 'Erholung') return 'pause'; if (t === 'Einstieg') return 'start'; if (t === 'Tapering') return 'form'; if (j == null) return 'g' + Math.floor(i / 4); return j <= 4 ? 'spez' : j <= 8 ? 'aufbau' : 'g' + Math.floor((j - 9) / 4); };
  let zuKurz = false;
  /* Geh- und Laufstufen: höchstens eine Stufe pro Belastungswoche */
  const st0 = e.lang >= 3 ? 6 : e.lang >= 1.5 ? 3 : 0, nd = dauer ? woche(dauer) : 0, nSt = typ.filter((t, i) => i && i < nd && t === 'Belastung').length, stufe = [];
  if (dauer) W.forEach((w, i) => { stufe[i] = i ? stufe[i - 1] + (i < nd && typ[i] === 'Belastung' ? Math.min(1, (STUFEN.length - 1 - st0) / nSt) : 0) : st0; });
  if (dauer && stufe[nd] < 8 - 1e-9) hinweise.push('Bis zum Test über 30 Minuten läufst du in diesem Plan noch keine 20 Minuten am Stück. Ein späterer Termin wäre sicherer. Gehpausen sind völlig in Ordnung.');

  W.forEach((w, i) => {
    const t = typ[i], j = rest[i], z = next(i), entl = t === 'Entlastung', letzteTaper = t === 'Tapering' && j === 1;
    if (t === 'Belastung' && i) { km = Math.min(kmMax, Math.max(km * 1.07, km + 1)); std = Math.min(e.maxStunden, std * 1.05); }
    const q = { Belastung: 1, Entlastung: .7, Tapering: letzteTaper ? .5 : .7, Test: .4, Erholung: .5, Einstieg: i ? .8 : .6 }[t];

    /* Kraft */
    const jb = bank ? woche(bank) - i : null, m = maxAm(i), kt = [];
    if (kraft.length && bank) {
      const testTag = jb === 0 ? (pd(bank.datum).getUTCDay() + 6) % 7 : -1, s = n => Math.max(2, (entl ? n - 2 : n) - (bank.art === 'heben' ? 1 : 0)), g = p => `${num(r25(m * p))} kg`;
      const schwer = t === 'Einstieg' ? `3×6 mit ${g(.65)}` : t === 'Erholung' ? `3×5 mit ${g(.65)}` : jb < 0 ? `3×4 mit ${g(.8)}` : jb === 1 ? `3×2 mit ${g(.88)}` : jb <= 4 ? `${s(4)}×3 mit ${g(.87)}` : jb <= 8 ? `${s(5)}×5 mit ${g(.8)}` : `${s(4)}×6 mit ${g(.75)}`;
      const viel = jb === 1 ? `2×4 mit ${g(.75)}` : jb < 0 || t === 'Einstieg' || t === 'Erholung' ? `3×6 mit ${g(.65)}` : `${s(4)}×8 mit ${g(.68)}`;
      if (jb === 0) {
        /* Vor dem Test höchstens eine leichte Einheit und danach mindestens ein Tag Pause */
        const vor = kraft.find(k => k <= testTag - 2); if (vor != null) kt.push([vor, `3×2 mit ${g(.8)}`]);
        const A = r25(m * .9), B = r25(m * .97), C = r25(Math.min(bank.ziel, m * 1.03)); kt.push([testTag, `Test: ${[...new Set([A, B, C])].sort((a, b) => a - b).map(num).join(', ')} kg, nur so weit, wie es sauber geht`]);
      } else if (!(t === 'Test' && z)) kraft.forEach((k, n) => kt.push([k, n % 2 ? viel : schwer]));
      else { const zt = (pd(z.datum).getUTCDay() + 6) % 7, vor = kraft.find(k => k <= zt - 3); if (vor != null) kt.push([vor, `2×3 mit ${g(.8)}`]); }
    }

    /* Laufen */
    const lt = []; let kmW = 0;
    if (dauer) {
      const zt = i === nd ? (pd(dauer.datum).getUTCDay() + 6) % 7 : -1, x = i > nd ? '20 bis 30 min locker laufen' : STUFEN[Math.floor(stufe[i] + 1e-9)];
      for (const d of lauf) if (zt < 0 || d < zt - 1) lt.push([d, x]);
      if (zt >= 0) lt.push([zt, '30 min am Stück laufen, so langsam wie nötig']);
    } else if (lauf.length) {
      const p5 = zeitAm(i) ? zeitAm(i) / 5 : null, zielLauf = z && !istLift(z) ? z : null, jl = zl ? [fuenf, zehn, halb].filter(Boolean).map(x => woche(x) - i).filter(x => x >= 0).sort((a, b) => a - b)[0] ?? null : null;
      const soll = km * q, testLauf = t === 'Test' && zielLauf, ztag = testLauf ? (pd(z.datum).getUTCDay() + 6) % 7 : -1, dist = KM[zielLauf?.art] || 5;
      const L = Math.max(2, Math.floor(Math.min(lauf.length === 1 ? soll : soll * (lauf.length === 2 ? .6 : halb ? .5 : .45), langMax * (q < 1 ? Math.max(q, .55) : 1), Math.max(z30(i) * 1.1, z30(i) + .5)) * 2) / 2);
      if (testLauf) {
        for (const d of lauf.filter(d => d < ztag - 1)) { const x = Math.max(2, Math.min(5, Math.round(soll / lauf.length))); lt.push([d, `${x} km locker`]); kmW += x; }
        lt.push([ztag, `${LAUFTEST[z.art]}, Ziel ${mmss(z.ziel)}`]); kmW += dist; verlaufLang[i] = Math.max(2, ...lt.slice(0, -1).map(x => parseFloat(x[1])));
      } else {
        const hart = intv >= 0 && jl != null && ['Belastung', 'Entlastung', 'Tapering'].includes(t) && km * q >= 8; let restKm = Math.max(0, soll - L), iv = null;
        if (hart) {
          const hm = zl && halb && jl === woche(halb) - i, zm = zehn && jl === woche(zehn) - i, [m, f] = hm ? jl > 8 ? [1000, 1.03] : [2000, 1.07] : zm && jl <= 8 ? [1000, jl > 4 ? 1.02 : 1.04] : jl > 8 ? [400, .98] : jl > 4 ? [800, 1] : [1000, 1];
          const n = clamp(Math.floor(km * q * .25 * 1000 / m), 2, m === 400 ? 8 : m === 2000 ? 4 : 6), ges = Math.round((n * m / 1000 + 3) * 2) / 2;
          iv = [intv, `${n}×${m} m ${p5 ? `in ${mmss(p5 * f * m / 1000)}` : 'zügig, aber gleichmäßig'}, Pause ${m === 400 ? '90 s' : m === 2000 ? '3 min' : '2 min'}`, ges]; restKm = Math.max(0, restKm - ges);
        }
        const einfach = lauf.filter(d => d !== lang && d !== iv?.[0]), je = einfach.length ? clamp(Math.round(restKm / einfach.length), 2, Math.max(2, Math.floor(L))) : 0;
        for (const d of lauf) d === lang ? (lt.push([d, `${num(L)} km locker`]), kmW += L) : d === iv?.[0] ? (lt.push([d, iv[1]]), kmW += iv[2]) : (lt.push([d, `${je} km locker`]), kmW += je);
        verlaufLang[i] = Math.max(L, je); maxLang = Math.max(maxLang, L);
      }
    }
    if (halb && i === woche(halb) && maxLang < 14) zuKurz = true;
    const txt = a => a.sort((x, y) => x[0] - y[0]).map(([d, x]) => `${KURZ[d]} ${x}`).join(', ');

    /* Blöcke und Phasen */
    const za = z ? z.art : ziele.length ? 'ende' : 'fit', schl = za + ':' + blockArt(i);
    if (mesoVon.at(-1)?.schl !== schl) {
      if (phasen.at(-1)?.za !== za) {
        const id = 'p' + phasen.length; phasen.push({ za, id });
        daten['phasen/' + id] = { sort: phasen.length - 1, ...(z ? { kurz: NAME[za], name: `Ziel ${NAME[za]}`, schwerpunkt: istLift(z) ? `Maximalkraft ${IM[za]}` : za === 'dauer' ? 'Vom Gehen zum Laufen' : 'Ausdauer und Tempo beim Laufen', ziel: `${istLift(z) ? num(z.ziel) + ' kg' : za === 'dauer' ? '30 min am Stück' : mmss(z.ziel)} am ${datum(z.datum)}` } : za === 'ende' ? { kurz: 'Pause', name: 'Erholung', schwerpunkt: 'Nach Lust und Laune bewegen', ziel: 'Erholt weitermachen' } : { kurz: 'Fit bleiben', name: 'Fit bleiben', schwerpunkt: 'Regelmäßig trainieren', ziel: 'Dranbleiben und langsam steigern' }) };
      }
      const id = 'm' + String(M.length + 1).padStart(2, '0'), B = blockArt(i), run = z && !istLift(z), geh = za === 'dauer'; M.push(id); mesoVon.push({ schl, id });
      const N = B[0] === 'g' ? { name: M.filter((_, x) => /:g/.test(mesoVon[x]?.schl)).length > 1 ? 'Grundlage ausbauen' : 'Grundlage', s: geh ? 'Kurze Laufabschnitte mit Gehpausen' : run ? 'Viele lockere Kilometer, dazu kurze schnelle Abschnitte' : bank ? 'Saubere Technik und viele Wiederholungen' : 'Regelmäßig trainieren und langsam steigern', n: 'Lockere Läufe wirklich locker laufen, sodass du noch reden kannst.' }
        : { aufbau: { name: 'Aufbau', s: geh ? 'Die Laufabschnitte werden länger' : run ? 'Längere schnelle Abschnitte' : 'Schwerere Gewichte, 5 Wiederholungen', n: geh ? 'So langsam laufen, dass du noch reden kannst. Eine Stufe darfst du jederzeit wiederholen.' : 'Bei jedem Satz 1 bis 3 Wiederholungen in Reserve lassen. Gelingt das nicht, das Gewicht um 2,5 bis 5 kg senken.' }, spez: { name: geh ? 'Länger am Stück' : run ? 'Zieltempo' : 'Schwere Sätze', s: geh ? 'Weniger und kürzere Gehpausen' : run ? 'Abschnitte nahe am Zieltempo' : 'Wenige Wiederholungen mit hohem Gewicht', n: 'Wenn du müde bist, lieber einen Abschnitt oder Satz weglassen.' },
          form: { name: 'Frisch werden', s: geh ? 'Nichts mehr steigern' : 'Deutlich weniger Umfang, Tempo und Gewicht bleiben', n: 'Nichts Neues mehr ausprobieren.' }, test: { name: z?.art === 'halb' ? 'Wettkampfwoche' : 'Testwoche', s: 'Ausgeruht in den Test', n: 'Nur testen, wenn du gesund bist.' }, pause: { name: 'Erholung', s: 'Locker bewegen', n: '' }, start: { name: 'Wiedereinstieg', s: 'Locker zurück ins Training', n: 'Erst beginnen, wenn du gesund bist. Bei Beschwerden einen Schritt zurück.' } }[B];
      const tag = Object.fromEntries(TAGE.map((k, d) => { const a = tage[d]; return [k, B === 'test' && d === (pd(z.datum).getUTCDay() + 6) % 7 ? istLift(z) ? `Kraft: Test ${IM[z.art]}` : `Lauf: ${LAUFTEST[z.art]}`
        : B === 'test' && run && d > (pd(z.datum).getUTCDay() + 6) % 7 ? 'Frei' : B === 'test' && run && d === (pd(z.datum).getUTCDay() + 6) % 7 - 1 ? 'Ruhetag' : B === 'test' && a === 'Kraft' ? kt.some(x => x[0] === d) ? `Kraft: ${LN} leicht` : 'Frei' : B === 'test' && a !== 'Ruhetag' ? a === 'Laufen' ? 'Lockerer Lauf' : a + ' locker'
        : a === 'Kraft' ? bank ? B === 'start' || B === 'pause' ? 'Kraft locker' : kraft.indexOf(d) % 2 ? `Kraft: ${LN} mit mehr Wiederholungen` : `Kraft: ${LN} schwer` : 'Kraft' : a === 'Laufen' && dauer ? 'Ruhiger Lauf' : a === 'Laufen' ? d === lang && lauf.length > 1 ? 'Langer lockerer Lauf' : lt.some(x => x[0] === d && /×/.test(x[1])) ? 'Laufintervalle' : 'Lockerer Lauf' : B === 'start' || B === 'pause' ? a === 'Ruhetag' ? a : a + ' locker' : a]; }));
      daten['mesos/' + id] = { phase: phasen.at(-1).id, name: N.name, schwerpunkt: N.s, ziel: '', tage: tag, notiz: N.n };
    }
    /* Ohne genug Kilometer gibt es statt Intervallen einen lockeren Lauf, der Wochentext sagt es */
    daten['wochen/' + w] = { meso: mesoVon.at(-1).id, typ: t === 'Test' && z.art === 'halb' ? 'Wettkampf' : t, stunden: Math.round(std * q * 2) / 2 || .5, ist: null, km: lauf.length && !dauer ? Math.round(kmW) : null, kraft: txt(kt), lauf: txt(lt), boot: '', notiz: '', ...(t === 'Test' ? { marke: istLift(z) ? `${num(z.ziel)} kg` : z.art === 'dauer' ? '30 min' : NAME[z.art] } : {}) };
  });
  if (fuenf && lauf.length && Math.max(e.lang, ...verlaufLang.slice(0, woche(fuenf)).filter(Boolean)) < 5) hinweise.push('Bis zum Test läufst du in diesem Plan noch keine 5 km am Stück. Ein späterer Termin wäre sicherer. Gehpausen sind völlig in Ordnung.');
  if (zehn && lauf.length && Math.max(e.lang, ...verlaufLang.slice(0, woche(zehn)).filter(Boolean)) < 8) hinweise.push('Bis zum Test über 10 km kommst du in diesem Plan auf keinen Lauf über 8 km. Ein späterer Termin wäre sicherer.');
  if (zuKurz) hinweise.push('Bis zum Halbmarathon kommst du in diesem Plan auf keinen langen Lauf über 14 km. Ein späterer Termin wäre sicherer.');

  ziele.forEach((z, n) => { daten['ziele/' + z.art] = { name: NAME[z.art], stand: istLift(z) ? num(z.stand) + ' kg' : z.art === 'fuenf' ? a5 ? mmss(a5) : '' : z.stand ? mmss(z.stand) : '', ziel: istLift(z) ? num(z.ziel) + ' kg' : z.art === 'dauer' ? 'am Stück' : 'unter ' + mmss(z.ziel), wann: datum(z.datum), hinweis: '', sort: n }; });
  /* Ziele ohne Termin verändern nur das Training des Tages (app.js), nicht die Wochen */
  const { klimm, muskeln, beweglich } = e.neben || {}, ohne = (name, stand, ziel, x) => ({ name, stand, ziel, wann: 'ohne Termin', hinweis: '', neben: true, ...x });
  if (klimm) daten['ziele/klimm'] = ohne('Klimmzüge', `${klimm.stand} am Stück`, `${klimm.ziel} am Stück`, { sort: 10, hinweis: 'Ändere den Stand, sobald du mehr schaffst. Danach richtet sich dein Training.' });
  if (muskeln) daten['ziele/muskeln'] = ohne('Muskeln aufbauen', '', `${kraft.length}× Kraft pro Woche`, { sort: 11 });
  if (DEHNEN[beweglich]) daten['ziele/beweglich'] = ohne('Beweglicher werden', '', DEHNEN[beweglich][0], { sort: 12, was: beweglich });
  if (muskeln && kraft.length === 1) hinweise.push('Für den Muskelaufbau ist ein Krafttag pro Woche wenig. Mit zwei oder mehr Krafttagen kommst du wahrscheinlich weiter.');
  (e.eigene || []).forEach((z, n) => {
    daten['ziele/' + z.id] = { name: z.name, stand: z.stand || '', ziel: z.ziel || '', wann: z.datum ? datum(z.datum) : '', hinweis: '', sort: 20 + n, eigen: true, tun: z.tun || '', tage: z.tage || [] };
    const w = z.datum && daten['wochen/' + montag(z.datum)]; if (w) w.notiz = [w.notiz, `${z.name} am ${datum(z.datum)}`].filter(Boolean).join('. ');
  });
  if (!ziele.length && !klimm && !muskeln && !beweglich && !e.eigene?.length) daten['ziele/fit'] = { name: 'Regelmäßig trainieren', stand: '', ziel: `${tage.filter(t => t !== 'Ruhetag').length}× pro Woche`, wann: 'ganzjährig', hinweis: '', sort: 0 };
  daten['profil/ich'] = { name: e.name, start, erstellt: heute, hinweise, eingaben: e, ...(bank && bank.art !== 'bank' ? { lift: bank.art } : {}),
    bank: bank ? { von: start, bis: W[nb], a: bank.stand, b: lb.ende } : null, lauf: a5 ? { von: start, bis: W[Math.min(nl, W.length - 1)], a: a5, b: ll ? ll.ende : a5 } : null };
  return { daten, hinweise };
}
