import { verschluessele, entschluessele, vereine, loesche, sichtbar, langeNichts, heikel, namenVon, schueler, erwaehnt } from './kern.js';

const $ = id => document.getElementById(id);
const ABLAGE = 'beobachtungen';
const DATEINAME = 'beobachtungen.txt';
const NAMEN = { arbeitsverhalten: 'Arbeit', sozialverhalten: 'Sozial', lernstand: 'Lernstand' };
const SPERRE_NACH = 5 * 60 * 1000;

let eintraege = [];
let passwort = '';
const erstesMal = !localStorage.getItem(ABLAGE);

function element(art, text, klasse) {
  const el = document.createElement(art);
  if (text != null) el.textContent = text;
  if (klasse) el.className = klasse;
  return el;
}

const melde = text => { $('meldung').textContent = text; };

async function speichere(neu) {
  localStorage.setItem(ABLAGE, await verschluessele(neu, passwort));
  eintraege = neu;
  zeichne();
}

if (erstesMal) {
  $('sperrtext').textContent = 'Lege ein Passwort fest (mindestens 8 Zeichen), auf allen Geräten dasselbe. Vergessen heißt: Daten weg.';
  $('passwort2').hidden = false;
  $('passwort2').required = true;
}

$('anmeldung').addEventListener('submit', async ev => {
  ev.preventDefault();
  const eingabe = $('passwort').value;
  try {
    const gespeichert = localStorage.getItem(ABLAGE);
    if (!gespeichert) {
      if (eingabe.length < 8) throw new Error('Mindestens 8 Zeichen.');
      if (eingabe !== $('passwort2').value) throw new Error('Die Passwörter sind verschieden.');
      passwort = eingabe;
      await speichere([]);
    } else {
      eintraege = await entschluessele(gespeichert, eingabe);
      passwort = eingabe;
      zeichne();
    }
    $('anmeldung').reset();
    $('sperre').hidden = true;
    $('app').hidden = false;
    navigator.storage?.persist?.();
  } catch (f) { $('sperrtext').textContent = f.message; }
});

// Sperren, wenn die App länger im Hintergrund war.
let verlassen = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) verlassen = Date.now();
  else if (passwort && verlassen && Date.now() - verlassen > SPERRE_NACH) location.reload();
});

document.querySelector('nav').addEventListener('click', ev => {
  const seite = ev.target.dataset.seite;
  if (!seite) return;
  for (const knopf of document.querySelectorAll('nav button')) {
    const aktiv = knopf.dataset.seite === seite;
    knopf.toggleAttribute('aria-current', aktiv);
    $(knopf.dataset.seite).hidden = !aktiv;
  }
  melde('');
});

// Ausgewählt = angetippt oder im Text genannt. Abgewählte Treffer bleiben abgewählt.
const getippt = new Set();
const abgewaehlt = new Set();

function ausgewaehlt() {
  const alle = schueler(eintraege);
  const genannt = erwaehnt($('text').value, alle);
  return alle.filter(n => getippt.has(n) || (genannt.includes(n) && !abgewaehlt.has(n)));
}

function zeigeAuswahl() {
  const wahl = ausgewaehlt();
  for (const knopf of $('chips').children) knopf.setAttribute('aria-pressed', wahl.includes(knopf.textContent));
  $('auswahl').textContent = wahl.length ? `Wird angezeigt bei: ${wahl.join(', ')}` : 'Niemand ausgewählt.';
}

function umschalten(name) {
  if (ausgewaehlt().includes(name)) {
    getippt.delete(name);
    // Nur sperren, wenn der Name schon im Text steht.
    if (erwaehnt($('text').value, [name]).length) abgewaehlt.add(name);
  }
  else { getippt.add(name); abgewaehlt.delete(name); }
  zeigeAuswahl();
}

async function neuerName() {
  const name = $('name').value.trim();
  if (!name) return;
  if (!schueler(eintraege).includes(name))
    await speichere([...eintraege, { id: crypto.randomUUID(), art: 'schueler', name, geaendert: Date.now() }]);
  getippt.add(name);
  abgewaehlt.delete(name);
  $('name').value = '';
  zeigeAuswahl();
}

$('dazu').addEventListener('click', neuerName);
$('name').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); neuerName(); } });
$('text').addEventListener('input', () => { $('warnung').hidden = !heikel($('text').value); zeigeAuswahl(); });

$('neu').addEventListener('submit', async ev => {
  ev.preventDefault();
  await neuerName();
  const namen = ausgewaehlt();
  const text = $('text').value.trim();
  if (!text) return;
  if (!namen.length) return melde('Bitte mindestens einen Schüler auswählen.');
  if (heikel(text) && !confirm('Der Text klingt heikel. Trotzdem speichern?')) return;
  const eintrag = {
    id: crypto.randomUUID(), namen, text,
    kategorie: new FormData(ev.target).get('kategorie'),
    datum: new Date().toISOString(), geaendert: Date.now(),
  };
  ev.target.reset();
  getippt.clear();
  abgewaehlt.clear();
  $('warnung').hidden = true;
  await speichere([...eintraege, eintrag]);
  melde(`Gespeichert bei: ${namen.join(', ')}`);
});

const tag = datum => new Date(datum).toLocaleDateString('sv-SE'); // JJJJ-MM-TT in Ortszeit

function zeichneListe() {
  const [k, kat, von, bis] = ['f-name', 'f-kategorie', 'f-von', 'f-bis'].map(id => $(id).value);
  const treffer = sichtbar(eintraege).filter(e =>
    (!k || namenVon(e).includes(k)) && (!kat || e.kategorie === kat) &&
    (!von || tag(e.datum) >= von) && (!bis || tag(e.datum) <= bis));
  $('liste').replaceChildren(...treffer.map(e => {
    const li = element('li');
    const kopf = element('div', `${namenVon(e).join(', ')} · ${NAMEN[e.kategorie]} · ${new Date(e.datum).toLocaleDateString('de-DE')}`, 'kopf');
    const weg = element('button', 'Löschen', 'weg');
    weg.addEventListener('click', async () => {
      if (confirm(`Eintrag bei ${namenVon(e).join(', ')} endgültig löschen?`)) await speichere(loesche(eintraege, e.id));
    });
    li.append(kopf, element('div', e.text), weg);
    return li;
  }));
  if (!treffer.length) $('liste').append(element('li', 'Keine Einträge.'));
}

function zeichne() {
  const alle = schueler(eintraege);
  $('chips').replaceChildren(...alle.map(n => {
    const knopf = element('button', n);
    knopf.type = 'button';
    knopf.addEventListener('click', () => umschalten(n));
    return knopf;
  }));
  zeigeAuswahl();
  const filter = $('f-name').value;
  $('f-name').replaceChildren(new Option('Alle Schüler', ''), ...alle.map(n => new Option(n, n)));
  $('f-name').value = alle.includes(filter) ? filter : '';
  $('lange').replaceChildren(...langeNichts(eintraege).map(x =>
    element('li', x.tage === null ? `${x.name}: noch nie` : `${x.name}: seit ${x.tage} Tagen`)));
  // Entfernen geht nur ohne Einträge, sonst bliebe der Name ohnehin in der Liste.
  const benutzt = new Set(sichtbar(eintraege).flatMap(namenVon));
  $('liste-namen').replaceChildren(...alle.map(n => {
    const li = element('li', n);
    if (!benutzt.has(n)) {
      const weg = element('button', 'Entfernen', 'weg');
      weg.addEventListener('click', async () => {
        let neu = eintraege;
        for (const s of eintraege.filter(e => e.art === 'schueler' && e.name === n)) neu = loesche(neu, s.id);
        getippt.delete(n);
        await speichere(neu);
      });
      li.append(' ', weg);
    }
    return li;
  }));
  zeichneListe();
}

for (const id of ['f-name', 'f-kategorie', 'f-von', 'f-bis']) $(id).addEventListener('change', zeichneListe);
$('drucken').addEventListener('click', () => print());

$('datei').addEventListener('change', async ev => {
  const datei = ev.target.files[0];
  if (!datei) return;
  try {
    const fremd = await entschluessele(await datei.text(), passwort);
    const vorher = sichtbar(eintraege).length;
    await speichere(vereine(eintraege, fremd));
    melde(`Geladen. Vorher ${vorher}, jetzt ${sichtbar(eintraege).length} Einträge. Jetzt noch Schritt 2.`);
  } catch (f) { melde(f.message); }
  ev.target.value = '';
});

// Vorab verschlüsseln ist nicht nötig: die lokale Ablage hat schon das Dateiformat.
// So bleibt beim Antippen die Nutzergeste erhalten, die das Teilen-Menü braucht.
$('sichern').addEventListener('click', async () => {
  const inhalt = localStorage.getItem(ABLAGE);
  const datei = new File([inhalt], DATEINAME, { type: 'text/plain' });
  try {
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [datei] })) {
      await navigator.share({ files: [datei] });
    } else if (window.showSaveFilePicker) {
      const ziel = await (await showSaveFilePicker({ suggestedName: DATEINAME })).createWritable();
      await ziel.write(inhalt);
      await ziel.close();
    } else {
      const link = element('a');
      link.href = URL.createObjectURL(datei);
      link.download = DATEINAME;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
    melde('Datei übergeben. Prüfe, dass sie in iCloud Drive liegt.');
  } catch (f) { if (f.name !== 'AbortError') melde(f.message); }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
