// Warteschlange der Partie-Analyse: mehrere Engines rechnen gleichzeitig je eine Stellung.
// Was gerade angeschaut wird, kommt zuerst; vorgerechnet wird nur mit freien Engines. Ohne Browser testbar.

/** Wie viele Engines gleichzeitig: die Hälfte der Kerne, höchstens drei (jede braucht eigenen Speicher). */
export const anzahlMotoren = kerne => Math.max(1, Math.min(3, Math.floor((kerne || 4) / 2)));

/** neuerMotor(): Engine mit analyse(fen, {knoten}) und terminate(). pausiert(): soll das Vorrechnen ruhen? */
export function reihe({ neuerMotor, motoren = 1, pausiert = () => false }) {
  const jobs = new Map();   // id → Auftrag, vorne liegt, was zuerst dran ist
  let folge = [];
  const plaetze = Array.from({ length: motoren }, () => ({ motor: null, frei: true }));

  const stand = id => jobs.get(id)?.stand || null;

  /** auftrag: {id, fens, knoten, fest(fen) → Ergebnis ohne Engine oder null, fertig(stand), melden(), hinten, eilig} */
  function dazu(auftrag) {
    const da = jobs.get(auftrag.id);
    if (da) {
      if (!auftrag.hinten) { Object.assign(da, { hinten: false, fertig: auftrag.fertig, melden: auftrag.melden }); folge = [auftrag.id, ...folge.filter(i => i !== auftrag.id)]; }
      verteile();
      return;
    }
    const n = auftrag.fens.length;
    jobs.set(auftrag.id, { ...auftrag, naechste: n - 1, stand: { fort: 0, von: n, evals: [], bests: [], zweit: [], pvs: [] } });
    if (!auftrag.hinten) folge.unshift(auftrag.id);
    else {   // eilig (gerade erst gespielt): vor das übrige Vorrechnen, aber hinter alles Angeschaute
      const i = auftrag.eilig ? folge.findIndex(x => jobs.get(x)?.hinten) : -1;
      folge.splice(i < 0 ? folge.length : i, 0, auftrag.id);
    }
    verteile();
  }

  function naechsterAuftrag() {
    const offen = folge.map(i => jobs.get(i)).filter(j => j && j.naechste >= 0);
    const vorne = offen.find(j => !j.hinten);
    if (vorne) return vorne;
    // Vorrechnen: nur wenn nichts anderes wartet, und eine Engine bleibt frei für das Gerät
    const beschaeftigt = plaetze.filter(p => !p.frei).length;
    if (pausiert() || beschaeftigt >= Math.max(1, motoren - 1)) return null;
    return offen[0] || null;
  }

  function verteile() {
    for (const platz of plaetze) {
      if (!platz.frei) continue;
      const job = naechsterAuftrag();
      if (!job) break;
      // Von hinten nach vorn: So weiss die Engine bei früheren Stellungen schon, was danach kommt
      rechne(platz, job, job.naechste--);
    }
    if (!jobs.size) for (const p of plaetze) if (p.frei && p.motor) { p.motor.terminate(); p.motor = null; }
  }

  async function rechne(platz, job, i) {
    platz.frei = false;
    try {
      let r = job.fest?.(job.fens[i]) || null;
      if (!r) { if (!platz.motor) platz.motor = neuerMotor(); r = await platz.motor.analyse(job.fens[i], { knoten: job.knoten }); }
      else await null;
      if (jobs.get(job.id) === job) {
        const s = job.stand;
        s.evals[i] = r.cp; s.bests[i] = r.best; s.zweit[i] = r.zweit; s.pvs[i] = r.pv;
        s.fort++;
        if (s.fort === s.von) { weg(job.id); job.fertig(s); }
        job.melden?.();
      }
    } catch (e) {
      platz.motor?.terminate(); platz.motor = null;
      weg(job.id); job.melden?.();
    }
    platz.frei = true;
    verteile();
  }

  const weg = id => { jobs.delete(id); folge = folge.filter(i => i !== id); };

  return { dazu, stand, weiter: verteile };
}
