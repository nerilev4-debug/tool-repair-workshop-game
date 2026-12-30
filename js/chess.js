// Chess rules: move generation, FEN, SAN and draw detection.
// Everything lives inside one factory so the same source can run in the page,
// in a Web Worker (via toString) and in Node tests.
function createChess() {
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6; // black pieces add 8
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const LETTERS = ' PNBRQK  pnbrqk';
  const KNIGHT = [33, 31, 18, 14, -14, -18, -31, -33];
  const DIAG = [17, 15, -15, -17], ORTHO = [16, 1, -1, -16], KING = [...DIAG, ...ORTHO];
  // Move layout: from | to<<7 | promotion<<14 | flags
  const CAPTURE = 1 << 17, EP = 1 << 18, CASTLE = 1 << 19, DOUBLE = 1 << 20;
  const from = m => m & 127, to = m => (m >> 7) & 127, promo = m => (m >> 14) & 7;
  const name = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
  const square = t => (t.charCodeAt(1) - 49) * 16 + t.charCodeAt(0) - 97;
  // Crazyhouse drops use an off-board `from` of 8 + piece type.
  const uci = m => from(m) & 0x88 ? LETTERS[from(m) - 8] + '@' + name(to(m)) : name(from(m)) + name(to(m)) + (promo(m) ? ' pnbrqk'[promo(m)] : '');

  // Zobrist keys, as two independent 32-bit halves from a fixed-seed generator.
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) | 0;
  };
  const table = n => Int32Array.from({ length: n }, rnd);
  const zLo = table(16 * 128), zHi = table(16 * 128);
  const cLo = table(16), cHi = table(16), eLo = table(128), eHi = table(128);
  const sLo = rnd(), sHi = rnd();

  // Castling rights kept when a piece leaves or lands on a square.
  const KEEP = new Uint8Array(128).fill(15);
  KEEP[4] = 12; KEEP[7] = 14; KEEP[0] = 13;
  KEEP[116] = 3; KEEP[119] = 11; KEEP[112] = 7;

  const CENTRE = [51, 52, 67, 68];

  // variant: '' (standard), '960', 'koth' (king of the hill), '3check' or 'zh' (crazyhouse)
  class Position {
    constructor(fen = START, variant = '') { this.variant = variant; this.load(fen); }

    load(fen) {
      let [rows, side = 'w', castling = '-', ep = '-', half = '0', full = '1', given = ''] = fen.trim().split(/\s+/);
      this.pocket = [new Uint8Array(7), new Uint8Array(7)];
      this.promoted = new Uint8Array(128);
      this.checks = [0, 0];
      const held = /\[(.*)\]$/.exec(rows);
      if (held) {
        rows = rows.slice(0, held.index);
        for (const c of held[1]) { const p = LETTERS.indexOf(c); if (p > 0 && (p & 7) < K) this.pocket[p >> 3][p & 7]++; }
      }
      if (/^\+[0-3]\+[0-3]$/.test(given)) this.checks = [+given[1], +given[3]];
      const ranks = rows.split('/');
      if (ranks.length !== 8) throw new Error('A FEN needs eight ranks');
      this.board = new Uint8Array(128);
      this.kings = [-1, -1];
      ranks.forEach((row, i) => {
        let f = 0;
        for (const c of row) {
          if (/[1-8]/.test(c)) { f += +c; continue; }
          if (c === '~' && f) { this.promoted[(7 - i) * 16 + f - 1] = 1; continue; }
          const piece = LETTERS.indexOf(c);
          if (piece < 1 || f > 7) throw new Error('The FEN has an invalid rank');
          const s = (7 - i) * 16 + f++;
          if ((piece & 7) === P && (i === 0 || i === 7)) throw new Error('Pawns cannot stand on the first or last rank');
          this.board[s] = piece;
          if ((piece & 7) === K) {
            if (this.kings[piece >> 3] >= 0) throw new Error('Each side needs exactly one king');
            this.kings[piece >> 3] = s;
          }
        }
        if (f !== 8) throw new Error('The FEN has an invalid rank');
      });
      if (this.kings[0] < 0 || this.kings[1] < 0) throw new Error('Each side needs exactly one king');
      if (!/^[wb]$/.test(side)) throw new Error('The FEN has an invalid side to move');
      this.side = side === 'w' ? 0 : 1;
      const b = this.board;
      this.rooks = [[7, 0], [119, 112]]; // king's side, queen's side
      this.keep = KEEP;
      if (this.variant === '960') this.load960(castling);
      else this.castling =
        (castling.includes('K') && b[4] === K && b[7] === R ? 1 : 0) |
        (castling.includes('Q') && b[4] === K && b[0] === R ? 2 : 0) |
        (castling.includes('k') && b[116] === K + 8 && b[119] === R + 8 ? 4 : 0) |
        (castling.includes('q') && b[116] === K + 8 && b[112] === R + 8 ? 8 : 0);
      this.ep = -1;
      if (/^[a-h][36]$/.test(ep)) {
        const s = square(ep), fwd = this.side ? -16 : 16;
        if ((s >> 4) === (this.side ? 2 : 5) && !b[s] && b[s - fwd] === (this.side ? P : P + 8) && this.canEp(s, this.side)) this.ep = s;
      }
      this.half = parseInt(half) || 0;
      this.full = parseInt(full) || 1;
      if (this.attacked(this.kings[this.side ^ 1], this.side)) throw new Error('The side that just moved is in check');
      this.lo = this.hi = 0;
      for (let s = 0; s < 128; s++) if (!(s & 0x88) && b[s]) this.toggle(b[s], s);
      this.lo ^= cLo[this.castling]; this.hi ^= cHi[this.castling];
      for (const c of [0, 1]) {
        for (let t = P; t < K; t++) if (this.pocket[c][t]) { this.togglePocket(t | c << 3, 0); this.togglePocket(t | c << 3, this.pocket[c][t]); }
        for (let n = 1; n <= this.checks[c]; n++) this.toggle(7 | c << 3, n);
      }
      if (this.ep >= 0) { this.lo ^= eLo[this.ep]; this.hi ^= eHi[this.ep]; }
      if (this.side) { this.lo ^= sLo; this.hi ^= sHi; }
      this.stack = [];
      this.keys = [this.key()];
    }

    // Chess960 rights name the rook's file (Shredder-FEN); K and Q mean the outermost rook.
    load960(text) {
      this.castling = 0; this.keep = new Uint8Array(128).fill(15); this.rooks = [[-1, -1], [-1, -1]];
      for (const ch of text) {
        const c = ch >= 'a' ? 1 : 0, home = c * 112, king = this.kings[c], rook = R | c << 3;
        if (ch === '-' || king >> 4 !== c * 7) continue;
        const u = ch.toUpperCase();
        let s = home + u.charCodeAt() - 65;
        if (u === 'K') for (s = home + 7; s > king && this.board[s] !== rook;) s--;
        if (u === 'Q') for (s = home; s < king && this.board[s] !== rook;) s++;
        if (s & 0x88 || this.board[s] !== rook) continue;
        const i = s > king ? 0 : 1, bit = 1 << (c * 2 + i);
        this.rooks[c][i] = s; this.castling |= bit;
        this.keep[s] &= ~bit; this.keep[king] &= ~bit;
      }
    }

    // Pocket counts are hashed on table slots that belong to no square.
    togglePocket(piece, n) { this.toggle(piece, 8 + (n & 7) + (n >> 3) * 16); }
    stock(piece, by) {
      const c = piece >> 3, t = piece & 7;
      this.togglePocket(piece, this.pocket[c][t]); this.pocket[c][t] += by; this.togglePocket(piece, this.pocket[c][t]);
    }

    toggle(piece, s) { this.lo ^= zLo[piece * 128 + s]; this.hi ^= zHi[piece * 128 + s]; }
    key() { return (this.hi & 0x1fffff) * 4294967296 + (this.lo >>> 0); }

    // Is there a pawn of `side` able to capture en passant on s?
    canEp(s, side) {
      const back = side ? 16 : -16, pawn = side ? P + 8 : P;
      return [s + back - 1, s + back + 1].some(x => !(x & 0x88) && this.board[x] === pawn);
    }

    fen() {
      const rows = [];
      for (let r = 7; r >= 0; r--) {
        let row = '', gap = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.board[r * 16 + f];
          if (!p) { gap++; continue; }
          row += (gap || '') + LETTERS[p] + (this.promoted[r * 16 + f] ? '~' : ''); gap = 0;
        }
        rows.push(row + (gap || ''));
      }
      const letter = i => this.variant === '960' ? (i > 1 ? 'abcdefgh' : 'ABCDEFGH')[this.rooks[i >> 1][i & 1] & 7] : 'KQkq'[i];
      const c = [0, 1, 2, 3].filter(i => this.castling & (1 << i)).map(letter).join('') || '-';
      const held = this.variant === 'zh' ? `[${[0, 1].map(s => [Q, R, B, N, P].map(t => LETTERS[t | s << 3].repeat(this.pocket[s][t])).join('')).join('')}]` : '';
      return `${rows.join('/')}${held} ${this.side ? 'b' : 'w'} ${c} ${this.ep >= 0 ? name(this.ep) : '-'} ${this.half} ${this.full}${this.variant === '3check' ? ` +${this.checks[0]}+${this.checks[1]}` : ''}`;
    }

    attacked(s, by) {
      const b = this.board, c = by << 3;
      const down = by ? 16 : -16;
      let t = s + down - 1; if (!(t & 0x88) && b[t] === (P | c)) return true;
      t = s + down + 1; if (!(t & 0x88) && b[t] === (P | c)) return true;
      for (let i = 0; i < 8; i++) {
        t = s + KNIGHT[i]; if (!(t & 0x88) && b[t] === (N | c)) return true;
        t = s + KING[i]; if (!(t & 0x88) && b[t] === (K | c)) return true;
      }
      for (let i = 0; i < 8; i++) {
        const d = KING[i], slider = i < 4 ? B : R;
        t = s + d;
        while (!(t & 0x88)) {
          const p = b[t];
          if (p) { if (p === (slider | c) || p === (Q | c)) return true; break; }
          t += d;
        }
      }
      return false;
    }

    inCheck() { return this.attacked(this.kings[this.side], this.side ^ 1); }

    // Pseudo-legal moves; `noisy` limits them to captures and queen promotions.
    generate(noisy = false) {
      const b = this.board, me = this.side, out = [], enemy = me ^ 1;
      const fwd = me ? -16 : 16, home = me ? 6 : 1, last = me ? 0 : 7;
      const pawn = (f, t, flags) => {
        if ((t >> 4) === last) {
          for (let p = Q; p >= (noisy ? Q : N); p--) out.push(f | (t << 7) | (p << 14) | flags);
        } else out.push(f | (t << 7) | flags);
      };
      for (let s = 0; s < 120; s++) {
        if (s & 0x88) { s += 7; continue; }
        const p = b[s];
        if (!p || (p >> 3) !== me) continue;
        const type = p & 7;
        if (type === P) {
          const one = s + fwd;
          if (!b[one] && (!noisy || (one >> 4) === last)) {
            pawn(s, one, 0);
            if (!noisy && (s >> 4) === home && !b[one + fwd]) out.push(s | ((one + fwd) << 7) | DOUBLE);
          }
          for (let d = -1; d <= 1; d += 2) {
            const t = one + d;
            if (t & 0x88) continue;
            if (b[t] && (b[t] >> 3) === enemy) pawn(s, t, CAPTURE);
            else if (t === this.ep) out.push(s | (t << 7) | CAPTURE | EP);
          }
          continue;
        }
        const dirs = type === N ? KNIGHT : type === B ? DIAG : type === R ? ORTHO : KING;
        const slides = type === B || type === R || type === Q;
        for (let i = 0; i < dirs.length; i++) {
          let t = s + dirs[i];
          while (!(t & 0x88)) {
            if (b[t]) { if ((b[t] >> 3) === enemy) out.push(s | (t << 7) | CAPTURE); break; }
            if (!noisy) out.push(s | (t << 7));
            if (!slides) break;
            t += dirs[i];
          }
        }
        if (type === K && !noisy && this.variant === '960') this.castles960(s, out);
        else if (type === K && !noisy) {
          const rights = this.castling >> (me * 2);
          if ((rights & 3) && !this.attacked(s, enemy)) {
            if ((rights & 1) && !b[s + 1] && !b[s + 2] && !this.attacked(s + 1, enemy)) out.push(s | ((s + 2) << 7) | CASTLE);
            if ((rights & 2) && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s - 1, enemy)) out.push(s | ((s - 2) << 7) | CASTLE);
          }
        }
      }
      if (this.variant === 'zh' && !noisy) {
        for (let t = P; t < K; t++) if (this.pocket[me][t]) for (let s = 0; s < 120; s++) {
          if (s & 0x88) { s += 7; continue; }
          if (!b[s] && !(t === P && ((s >> 4) % 7 === 0))) out.push((8 + t) | (s << 7));
        }
      }
      return out;
    }

    // Written as the king taking its own rook, since the king may barely move.
    castles960(k, out) {
      const me = this.side, home = me * 112, enemy = me ^ 1;
      if (this.attacked(k, enemy)) return;
      for (const i of [0, 1]) {
        if (!(this.castling & (1 << (me * 2 + i)))) continue;
        const rook = this.rooks[me][i], kt = home + (i ? 2 : 6), rt = home + (i ? 3 : 5);
        let ok = true;
        for (let s = Math.min(k, rook, kt, rt); s <= Math.max(k, rook, kt, rt); s++) if (s !== k && s !== rook && this.board[s]) ok = false;
        for (let s = Math.min(k, kt); ok && s <= Math.max(k, kt); s++) if (s !== k && this.attacked(s, enemy)) ok = false;
        if (ok) out.push(k | (rook << 7) | CASTLE);
      }
    }

    // Has the side that just moved met a variant's own winning condition?
    won() {
      const c = this.side ^ 1;
      return this.variant === 'koth' ? CENTRE.includes(this.kings[c]) : this.variant === '3check' && this.checks[c] >= 3;
    }

    // Plays a pseudo-legal move. Returns false, with the move undone, if it leaves the king in check.
    make(m) {
      const b = this.board, f = from(m), t = to(m), me = this.side, drop = f & 0x88, piece = drop ? (f - 8) | (me << 3) : b[f];
      const capSq = m & EP ? t + (me ? 16 : -16) : t, captured = m & CASTLE ? 0 : b[capSq];
      this.stack.push([m, captured, this.castling, this.ep, this.half, this.lo, this.hi, this.promoted[f], this.promoted[t], this.checks[me]]);
      if (m & CASTLE) return this.castle(m, f, t, me);
      if (captured) {
        this.toggle(captured, capSq); b[capSq] = 0;
        if (this.variant === 'zh') this.stock((this.promoted[capSq] ? P : captured & 7) | (me << 3), 1);
      }
      if (drop) this.stock(piece, -1);
      else {
        this.toggle(piece, f); b[f] = 0;
        if (this.variant === 'zh') { this.promoted[t] = promo(m) ? 1 : this.promoted[f]; this.promoted[f] = 0; }
      }
      const placed = promo(m) ? promo(m) | (me << 3) : piece;
      this.toggle(placed, t); b[t] = placed;
      if ((piece & 7) === K) this.kings[me] = t;
      return this.settle(m, f, t, me, drop || captured || (piece & 7) === P);
    }

    castle(m, f, t, me) {
      const b = this.board, i = t > f ? 0 : 1, home = me * 112, rf = this.rooks[me][i], kt = home + (i ? 2 : 6), rt = home + (i ? 3 : 5);
      const king = K | (me << 3), rook = R | (me << 3);
      b[f] = b[rf] = 0; b[kt] = king; b[rt] = rook; this.kings[me] = kt;
      this.toggle(king, f); this.toggle(rook, rf); this.toggle(king, kt); this.toggle(rook, rt);
      return this.settle(m, f, t, me, false);
    }

    settle(m, f, t, me, fresh) {
      this.lo ^= cLo[this.castling]; this.hi ^= cHi[this.castling];
      this.castling &= (f & 0x88 ? 15 : this.keep[f]) & this.keep[t];
      this.lo ^= cLo[this.castling]; this.hi ^= cHi[this.castling];
      if (this.ep >= 0) { this.lo ^= eLo[this.ep]; this.hi ^= eHi[this.ep]; }
      this.ep = -1;
      if (m & DOUBLE) {
        const e = (f + t) >> 1;
        if (this.canEp(e, me ^ 1)) { this.ep = e; this.lo ^= eLo[e]; this.hi ^= eHi[e]; }
      }
      this.half = fresh ? 0 : this.half + 1;
      this.full += me;
      this.side ^= 1; this.lo ^= sLo; this.hi ^= sHi;
      if (this.variant === '3check' && this.inCheck()) this.toggle(7 | me << 3, ++this.checks[me]);
      this.keys.push(this.key());
      if (this.attacked(this.kings[me], me ^ 1)) { this.undo(); return false; }
      return true;
    }

    undo() {
      const [m, captured, castling, ep, half, lo, hi, promF, promT, checks] = this.stack.pop();
      this.keys.pop();
      this.side ^= 1;
      const b = this.board, f = from(m), t = to(m), me = this.side;
      if (m & CASTLE) {
        const i = t > f ? 0 : 1, home = me * 112;
        b[home + (i ? 2 : 6)] = 0; b[home + (i ? 3 : 5)] = 0;
        b[f] = K | (me << 3); b[this.rooks[me][i]] = R | (me << 3); this.kings[me] = f;
      } else if (f & 0x88) { b[t] = 0; this.pocket[me][f - 8]++; }
      else {
        const piece = promo(m) ? P | (me << 3) : b[t], capSq = m & EP ? t + (me ? 16 : -16) : t;
        b[t] = 0; b[f] = piece;
        if ((piece & 7) === K) this.kings[me] = f;
        if (captured) b[capSq] = captured;
        if (this.variant === 'zh') {
          this.promoted[f] = promF; this.promoted[t] = promT;
          if (captured) this.pocket[me][this.promoted[capSq] ? P : captured & 7]--;
        }
      }
      this.checks[me] = checks;
      this.full -= me;
      this.castling = castling; this.ep = ep; this.half = half; this.lo = lo; this.hi = hi;
    }

    makeNull() {
      this.stack.push([this.ep, this.lo, this.hi, this.half]);
      if (this.ep >= 0) { this.lo ^= eLo[this.ep]; this.hi ^= eHi[this.ep]; this.ep = -1; }
      this.side ^= 1; this.lo ^= sLo; this.hi ^= sHi; this.half = 0;
      this.keys.push(this.key());
    }
    undoNull() {
      [this.ep, this.lo, this.hi, this.half] = this.stack.pop();
      this.keys.pop(); this.side ^= 1;
    }

    legal() { return this.won() ? [] : this.generate().filter(m => this.make(m) && (this.undo(), true)); }
    find(text) { return this.legal().find(m => uci(m) === text); }

    // How often the current position has occurred, counting now.
    repetitions() {
      const k = this.keys, n = k.length - 1;
      let count = 1;
      for (let i = n - 4; i >= 0 && i >= n - this.half; i -= 2) if (k[i] === k[n]) count++;
      return count;
    }

    insufficient() {
      if (this.variant === 'koth' || this.variant === 'zh') return false;
      const minors = [];
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) continue;
        const t = this.board[s] & 7;
        if (!t || t === K) continue;
        if (t !== N && t !== B) return false;
        minors.push([t, ((s >> 4) + s) & 1]);
      }
      if (this.variant === '3check') return !minors.length;
      return minors.length < 2 || minors.every(([t, shade]) => t === B && shade === minors[0][1]);
    }

    // null while the game goes on, otherwise { score, reason }.
    outcome() {
      if (this.won()) return { score: this.side ? '1-0' : '0-1', reason: this.variant === 'koth' ? 'reaching the hill' : 'the third check' };
      if (!this.legal().length) {
        return this.inCheck()
          ? { score: this.side ? '1-0' : '0-1', reason: 'checkmate' }
          : { score: '1/2-1/2', reason: 'stalemate' };
      }
      if (this.insufficient()) return { score: '1/2-1/2', reason: 'insufficient material' };
      if (this.repetitions() >= 3) return { score: '1/2-1/2', reason: 'threefold repetition' };
      if (this.half >= 100) return { score: '1/2-1/2', reason: 'the fifty-move rule' };
      return null;
    }

    san(m) {
      const f = from(m), t = to(m), type = this.board[f] & 7;
      let text;
      if (m & CASTLE) text = t > f ? 'O-O' : 'O-O-O';
      else if (f & 0x88) text = uci(m);
      else if (type === P) text = (m & CAPTURE ? name(f)[0] + 'x' : '') + name(t) + (promo(m) ? '=' + LETTERS[promo(m)] : '');
      else {
        const rivals = this.legal().filter(o => o !== m && to(o) === t && this.board[from(o)] === this.board[f]).map(from);
        let which = '';
        if (rivals.length) {
          if (rivals.every(r => (r & 7) !== (f & 7))) which = name(f)[0];
          else if (rivals.every(r => (r >> 4) !== (f >> 4))) which = name(f)[1];
          else which = name(f);
        }
        text = LETTERS[type] + which + (m & CAPTURE ? 'x' : '') + name(t);
      }
      this.make(m);
      if (this.won()) text += '#';
      else if (this.inCheck()) text += this.legal().length ? '+' : '#';
      this.undo();
      return text;
    }

    parseSan(text) {
      const clean = s => s.replace(/0/g, 'O').replace(/[+#!?=]|e\.p\./g, '');
      const want = clean(text);
      return this.legal().find(m => clean(this.san(m)) === want || uci(m) === text);
    }
  }

  const VARIANT_TAGS = { chess960: '960', 'king of the hill': 'koth', 'three-check': '3check', crazyhouse: 'zh' };
  // Reads a PGN's first game: returns { fen, tags, moves } with moves in UCI form.
  function parsePgn(pgn) {
    const tags = {};
    let body = pgn.replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k, v) => { tags[k] = v; return ''; });
    body = body.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ').replace(/\$\d+/g, ' ');
    for (let prev; prev !== body;) { prev = body; body = body.replace(/\([^()]*\)/g, ' '); }
    const pos = new Position(tags.FEN || START, VARIANT_TAGS[(tags.Variant || '').toLowerCase()] || ''), fen = pos.fen(), moves = [];
    for (const token of body.replace(/\d+\.+/g, ' ').split(/\s+/).filter(Boolean)) {
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) { tags.Result = token; break; }
      const m = pos.parseSan(token);
      if (!m) throw new Error(`Move ${moves.length + 1} (“${token.slice(0, 12)}”) is not legal here`);
      moves.push(uci(m)); pos.make(m);
    }
    return { fen, tags, moves, variant: pos.variant };
  }

  // One of the 960 starting positions, by its standard number (518 is the usual one).
  function start960(n) {
    const row = Array(8).fill('');
    const free = () => row.flatMap((p, i) => p ? [] : [i]);
    row[(n % 4) * 2 + 1] = 'b'; n = n >> 2;
    row[(n % 4) * 2] = 'b'; n = n >> 2;
    row[free()[n % 6]] = 'q'; n = n / 6 | 0;
    const [a, b] = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][n], open = free();
    row[open[a]] = row[open[b]] = 'n';
    free().forEach((i, k) => { row[i] = 'rkr'[k]; });
    const back = row.join(''), files = row.flatMap((p, i) => p === 'r' ? ['abcdefgh'[i]] : []).reverse().join('');
    return `${back}/pppppppp/8/8/8/8/PPPPPPPP/${back.toUpperCase()} w ${files.toUpperCase()}${files} - 0 1`;
  }

  return { Position, START, LETTERS, from, to, promo, name, square, uci, parsePgn, start960, CENTRE, CAPTURE, EP, CASTLE };
}
if (typeof module !== 'undefined') module.exports = createChess;
