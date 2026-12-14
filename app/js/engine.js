// Stockfish (WASM, Lite, ein Thread) als Web Worker. Läuft komplett im Browser, ohne Server.
import { MATE } from './analyze.js';

const ENGINE_URL = new URL('../vendor/stockfish-17.1-lite-single-03e3232.js', import.meta.url);

export class Engine {
  constructor() {
    this.worker = new Worker(ENGINE_URL);
    this.listener = null;
    this.chain = Promise.resolve();
    this.worker.onmessage = e => {
      const line = typeof e.data === 'string' ? e.data : (e.data && e.data.data) || '';
      if (this.listener) this.listener(String(line));
    };
    this.ready = this._init();
  }

  _send(cmd) { this.worker.postMessage(cmd); }

  _waitFor(prefix, cmd) {
    return new Promise(resolve => {
      this.listener = line => { if (line.startsWith(prefix)) { this.listener = null; resolve(line); } };
      this._send(cmd);
    });
  }

  async _init() {
    await this._waitFor('uciok', 'uci');
    this._send('setoption name Threads value 1');
    this._send('setoption name Hash value 32');
    await this._waitFor('readyok', 'isready');
  }

  /** Bewertet eine Stellung. cp aus Weiss-Sicht, best = bester Zug (UCI). */
  evaluate(fen, depth = 12) {
    const run = async () => {
      await this.ready;
      return new Promise(resolve => {
        const white = fen.split(' ')[1] !== 'b';
        let score = 0;
        this.listener = line => {
          if (line.startsWith('info') && line.includes(' score ') && !line.includes('lowerbound') && !line.includes('upperbound')) {
            const m = line.match(/score (cp|mate) (-?\d+)/);
            if (m) score = m[1] === 'cp' ? Number(m[2]) : Math.sign(Number(m[2])) * (MATE - Math.abs(Number(m[2])));
          } else if (line.startsWith('bestmove')) {
            this.listener = null;
            const best = line.split(' ')[1];
            resolve({ cp: white ? score : -score, best: !best || best === '(none)' ? null : best });
          }
        };
        this._send('position fen ' + fen);
        this._send('go depth ' + depth);
      });
    };
    this.chain = this.chain.then(run, run);
    return this.chain;
  }

  /** Gründliche Bewertung für die Analyse: die zwei besten Züge mit Fortsetzung. «knoten» = Rechenaufwand.
   *  Gibt {cp (Weiss-Sicht), best, zweit (Wert des zweitbesten Zugs oder null), pv: [UCI …]}. */
  analyse(fen, { knoten = 400000 } = {}) {
    const run = async () => {
      await this.ready;
      this._send('setoption name MultiPV value 2');
      return new Promise(resolve => {
        const s = fen.split(' ')[1] !== 'b' ? 1 : -1, linien = {};
        this.listener = line => {
          if (line.startsWith('info') && !line.includes('lowerbound') && !line.includes('upperbound')) {
            const w = line.match(/ score (cp|mate) (-?\d+)/), pv = line.match(/ pv (.+)$/), nr = line.match(/ multipv (\d+)/);
            if (!w || !pv) return;
            linien[nr ? nr[1] : 1] = { cp: s * (w[1] === 'cp' ? Number(w[2]) : Math.sign(Number(w[2])) * (MATE - Math.abs(Number(w[2])))), pv: pv[1].trim().split(' ') };
          } else if (line.startsWith('bestmove')) {
            this.listener = null;
            const best = line.split(' ')[1], a = linien[1] || { cp: 0, pv: [] };
            resolve({ cp: a.cp, best: !best || best === '(none)' ? null : best, zweit: linien[2] ? linien[2].cp : null, pv: a.pv.slice(0, 6) });
          }
        };
        this._send('position fen ' + fen);
        this._send('go nodes ' + knoten);
      });
    };
    this.chain = this.chain.then(run, run);
    return this.chain;
  }

  /** Die besten Züge einer Stellung für die Bots: {best, zuege: [{zug, cp}]}, cp aus Sicht der Seite am Zug.
   *  elo (ab 1320) lässt Stockfish absichtlich auf dieser Stärke spielen. Für Bots eine eigene Engine verwenden. */
  kandidaten(fen, { tiefe = 6, anzahl = 1, elo = null } = {}) {
    const run = async () => {
      await this.ready;
      this._send('setoption name MultiPV value ' + anzahl);
      this._send('setoption name UCI_LimitStrength value ' + (elo ? 'true' : 'false'));
      if (elo) this._send('setoption name UCI_Elo value ' + Math.max(1320, Math.round(elo)));
      return new Promise(resolve => {
        const zuege = {};
        this.listener = line => {
          if (line.startsWith('info') && !line.includes('lowerbound') && !line.includes('upperbound')) {
            const s = line.match(/ score (cp|mate) (-?\d+)/), zug = line.match(/ pv (\S+)/), nr = line.match(/ multipv (\d+)/);
            if (s && zug) zuege[nr ? nr[1] : 1] = { zug: zug[1], cp: s[1] === 'cp' ? Number(s[2]) : Math.sign(Number(s[2])) * (MATE - Math.abs(Number(s[2]))) };
          } else if (line.startsWith('bestmove')) {
            this.listener = null;
            const best = line.split(' ')[1];
            resolve({ best: !best || best === '(none)' ? null : best, zuege: Object.values(zuege) });
          }
        };
        this._send('position fen ' + fen);
        this._send('go depth ' + tiefe);
      });
    };
    this.chain = this.chain.then(run, run);
    return this.chain;
  }

  stop() { this._send('stop'); }
  terminate() { this.worker.terminate(); }
}
