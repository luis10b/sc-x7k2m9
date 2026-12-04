// Übersetzen: Ein Wörterbuch Deutsch → Französisch. Reine Logik, geprüft in tests/sprache.test.mjs.
// Schlüssel dürfen Platzhalter «{}» enthalten (eine Zahl, ein Name …). In der Übersetzung steht an derselben Stelle wieder
// «{}», oder «{1}», «{0}» …, wenn die Reihenfolge im Französischen anders ist.

const norm = s => String(s).replace(/\s+/g, ' ').trim();
const roh = s => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
const DE_FIG = { K: 'R', D: 'D', T: 'T', L: 'F', S: 'C' };
const SAN = /^([KDTLS])([a-h]?[1-8]?x?[a-h][1-8](?:=[KDTLS])?[+#]?)$/;

/** eintraege: [[deutsch, französisch], …]; gibt eine Funktion text → Übersetzung (oder null, wenn unbekannt) zurück. */
export function baueUebersetzer(eintraege) {
  const genau = new Map(), muster = [];
  for (const [de, fr] of eintraege) {
    const k = norm(de);
    if (!k.includes('{}')) { genau.set(k, fr); continue; }
    const fest = k.replace(/\{\}/g, '');
    if (fest.replace(/[^A-Za-zÄÖÜäöü]/g, '').length < 2) continue;   // zu wenig fester Text, träfe alles
    muster.push({ re: new RegExp('^' + k.split('{}').map(roh).join('(.*?)') + '$'), fr, gewicht: fest.length });
  }
  muster.sort((a, b) => b.gewicht - a.gewicht);   // das genaueste Muster zuerst

  function kern(k, tiefe) {
    if (genau.has(k)) return genau.get(k);
    const san = SAN.exec(k);
    if (san) return DE_FIG[san[1]] + san[2].replace(/=([KDTLS])/, (_, f) => '=' + DE_FIG[f]);
    if (tiefe > 3) return null;
    for (const m of muster) {
      const t = m.re.exec(k);
      if (!t) continue;
      const teile = t.slice(1).map(x => { const u = uebersetze(x, tiefe + 1); return u == null ? x : u; });
      let i = 0;
      return m.fr.replace(/\{(\d?)\}/g, (_, n) => teile[n === '' ? i++ : Number(n)] ?? '');
    }
    // Zusammengesetzte Zeilen wie «Blind · 10 Min.» oder «Zug 3. Weiss am Zug.» Stück für Stück
    for (const trenner of [' · ', ' – ', ': ']) {
      if (!k.includes(trenner)) continue;
      let etwas = false;
      const teile = k.split(trenner).map(x => { const u = uebersetze(x, tiefe + 1); if (u != null) etwas = true; return u == null ? x : u; });
      if (etwas) return teile.join(trenner === ': ' ? ' : ' : trenner);
    }
    const saetze = k.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g);
    if (saetze && saetze.length > 1) {
      let etwas = false;
      const teile = saetze.map(x => { const u = uebersetze(x, tiefe + 1); if (u != null) etwas = true; return u == null ? x.trim() : u; });
      if (etwas) return teile.join(' ');
    }
    return null;
  }
  /** Leerzeichen am Rand bleiben erhalten. */
  function uebersetze(text, tiefe = 0) {
    const s = String(text ?? ''), k = norm(s);
    if (!k) return null;
    const fr = kern(k, tiefe);
    return fr == null ? null : /^\s*/.exec(s)[0] + fr + /\s*$/.exec(s)[0];
  }
  return uebersetze;
}
