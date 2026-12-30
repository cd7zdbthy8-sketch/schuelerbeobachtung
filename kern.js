// Verschlüsselung und Zusammenführen. Ohne Oberfläche, damit testbar (test/index.html).
const RUNDEN = 600000;
const enc = new TextEncoder();

const b64 = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
const vonB64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

async function schluessel(passwort, salz, runden) {
  const basis = await crypto.subtle.importKey('raw', enc.encode(passwort), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salz, iterations: runden, hash: 'SHA-256' },
    basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function verschluessele(eintraege, passwort) {
  const salz = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const geheim = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(passwort, salz, RUNDEN),
    enc.encode(JSON.stringify(eintraege)));
  return JSON.stringify({ art: 'schuelerbeobachtung', v: 1, runden: RUNDEN, salz: b64(salz), iv: b64(iv), daten: b64(new Uint8Array(geheim)) });
}

export async function entschluessele(text, passwort) {
  let d;
  try { d = JSON.parse(text); } catch { d = null; }
  if (d?.art !== 'schuelerbeobachtung') throw new Error('Das ist keine Sicherungsdatei dieser App.');
  try {
    const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: vonB64(d.iv) },
      await schluessel(passwort, vonB64(d.salz), d.runden), vonB64(d.daten));
    return JSON.parse(new TextDecoder().decode(klar));
  } catch {
    throw new Error('Falsches Passwort (oder die Datei ist beschädigt).');
  }
}

export function vereine(a, b) {
  const nachId = new Map();
  for (const e of [...a, ...b]) {
    const alt = nachId.get(e.id);
    // Gelöschtes gewinnt immer, sonst die neuere Fassung.
    if (!alt || (!alt.geloescht && (e.geloescht || e.geaendert > alt.geaendert))) nachId.set(e.id, e);
  }
  return [...nachId.values()];
}

export const loesche = (eintraege, id, jetzt = Date.now()) =>
  eintraege.map(e => e.id === id ? { id, geloescht: true, geaendert: jetzt } : e);

export const sichtbar = eintraege =>
  eintraege.filter(e => !e.geloescht && !e.art).sort((a, b) => b.datum.localeCompare(a.datum));

// Ältere Einträge haben nur ein Feld "kuerzel".
export const namenVon = e => e.namen ?? [e.kuerzel];

export const schueler = eintraege => [...new Set([
  ...eintraege.filter(e => e.art === 'schueler' && !e.geloescht).map(e => e.name),
  ...sichtbar(eintraege).flatMap(namenVon),
])].sort((a, b) => a.localeCompare(b, 'de'));

// Groß-/Kleinschreibung zählt, damit das Kürzel "AB" nicht bei "ab morgen" anschlägt. Genitiv-s ist erlaubt.
export const erwaehnt = (text, bekannt) => bekannt.filter(name => {
  const muster = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}-])${muster}(?:s|’s|'s)?(?![\\p{L}\\p{N}-])`, 'u').test(text);
});

export function langeNichts(eintraege, jetzt = new Date()) {
  const letzte = new Map();
  for (const e of sichtbar(eintraege))
    for (const name of namenVon(e)) if (!letzte.has(name)) letzte.set(name, e.datum);
  return schueler(eintraege)
    .map(name => ({ name, tage: letzte.has(name) ? Math.floor((jetzt - new Date(letzte.get(name))) / 86400000) : null }))
    .sort((a, b) => (b.tage ?? Infinity) - (a.tage ?? Infinity));
}

const HEIKEL = /diagnos|krank|adhs|autis|therap|medikament|arzt|psych|scheidung|trennung der eltern|jugendamt|verweis|note [1-6]\b|schulaufgabe.*[1-6]\b/i;
export const heikel = text => HEIKEL.test(text);
