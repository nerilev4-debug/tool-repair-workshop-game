// The computer player: iterative-deepening alpha-beta with a transposition table.
// Like chess.js, a single factory so it can be shipped to a worker as source.
function createEngine(Chess) {
  const { from, to, promo, uci, CAPTURE, CENTRE } = Chess;
  const MATE = 30000, INF = 31000;
  const VALUE = [0, 100, 320, 330, 500, 900, 0];

  // Piece-square tables, seen from White with the eighth rank first.
  const PST = [null,
    [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]];
  const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
  const PASSED = [0, 5, 10, 20, 35, 60, 100, 0];
  const PHASE = [0, 0, 1, 1, 2, 4, 0];

  const edge = s => { const f = s & 7, r = s >> 4; return Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4); };
  const gap = (a, b) => Math.abs((a & 7) - (b & 7)) + Math.abs((a >> 4) - (b >> 4));

  // Static score in centipawns for the side to move.
  const rear = [new Int8Array(10), new Int8Array(10)]; // each side's rearmost pawn per file
  function evaluate(pos) {
    const b = pos.board, mat = [0, 0], place = [0, 0], bishops = [0, 0], pawns = [0, 0];
    let phase = 0;
    rear[0].fill(9); rear[1].fill(-1);
    const list = [];
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s];
      if (!p) continue;
      const c = p >> 3, t = p & 7, r = s >> 4, f = s & 7;
      if (t === 6) continue;
      mat[c] += VALUE[t]; phase += PHASE[t];
      place[c] += PST[t][(c ? r : 7 - r) * 8 + f];
      if (t === 1) {
        pawns[c]++; list.push(s);
        if (c ? r > rear[1][f + 1] : r < rear[0][f + 1]) {
          if (rear[c][f + 1] !== (c ? -1 : 9)) place[c] -= 12;
          rear[c][f + 1] = r;
        } else place[c] -= 12;
      } else if (t === 3) bishops[c]++;
    }
    if (pos.variant) {
      for (let c = 0; c < 2; c++) {
        for (let t = 1; t < 6; t++) mat[c] += pos.pocket[c][t] * VALUE[t] * 1.1;
        place[c] += [0, 70, 260, 0][pos.checks[c]] || 0;
        if (pos.variant === 'koth') place[c] -= Math.min(...CENTRE.map(s => Math.max(Math.abs((s & 7) - (pos.kings[c] & 7)), Math.abs((s >> 4) - (pos.kings[c] >> 4))))) * 25;
      }
    } else if (!pawns[0] && !pawns[1] && mat[0] < 400 && mat[1] < 400) return 0;
    const mid = Math.min(phase, 24) / 24;
    for (const s of list) {
      const c = b[s] >> 3, f = (s & 7) + 1, r = s >> 4, foe = rear[c ^ 1];
      if (rear[c][f - 1] === (c ? -1 : 9) && rear[c][f + 1] === (c ? -1 : 9)) place[c] -= 10;
      let passed = true;
      // Passed: no enemy pawn still ahead on this file or its neighbours.
      for (let g = f - 1; g <= f + 1; g++) if (c ? foe[g] < r : foe[g] > r) { passed = false; break; }
      if (passed) place[c] += PASSED[c ? 7 - r : r] * (1.4 - mid * 0.7);
    }
    for (let c = 0; c < 2; c++) {
      const k = pos.kings[c], i = (c ? k >> 4 : 7 - (k >> 4)) * 8 + (k & 7);
      place[c] += PST[6][i] * mid + KING_END[i] * (1 - mid);
      if (bishops[c] > 1) place[c] += 30;
      // Rooks belong on open files; an exposed king needs pawns in front of it.
      if (mid > 0.4) for (let g = k & 7; g <= (k & 7) + 2; g++) if (g > 0 && g < 9 && rear[c][g] === (c ? -1 : 9)) place[c] -= 14;
      // With a won ending, drive the bare king to the edge and bring our own king up.
      if (!pawns[c ^ 1] && mat[c] - mat[c ^ 1] > 400) place[c] += edge(pos.kings[c ^ 1]) * 12 + (14 - gap(pos.kings[0], pos.kings[1])) * 5;
    }
    const score = Math.round(mat[0] + place[0] - mat[1] - place[1]);
    return (pos.side ? -score : score) + 10;
  }

  const SIZE = 1 << 18;
  const ttKey = new Int32Array(SIZE), ttMove = new Int32Array(SIZE), ttScore = new Int16Array(SIZE), ttInfo = new Int16Array(SIZE);
  const history = new Int32Array(16 * 128), killers = new Int32Array(256);
  let nodes = 0, deadline = 0;
  const TIMEOUT = {};

  function order(pos, moves, best, ply) {
    const b = pos.board, score = new Map();
    for (const m of moves) {
      let v;
      if (m === best) v = 1e9;
      else if (m & CAPTURE) v = 1e8 + VALUE[(b[to(m)] & 7) || 1] * 16 - VALUE[b[from(m)] & 7];
      else if (promo(m)) v = 9e7 + promo(m);
      else if (m === killers[ply * 2] || m === killers[ply * 2 + 1]) v = 8e7;
      else v = history[b[from(m)] * 128 + to(m)];
      score.set(m, v);
    }
    return moves.sort((x, y) => score.get(y) - score.get(x));
  }

  const tick = () => { if ((++nodes & 1023) === 0 && Date.now() > deadline) throw TIMEOUT; };

  function quiesce(pos, alpha, beta, ply) {
    tick();
    if (pos.variant && pos.won()) return ply - MATE;
    const checked = pos.inCheck();
    if (!checked || ply > 60) {
      const stand = evaluate(pos);
      if (stand >= beta || ply > 60) return stand;
      if (stand > alpha) alpha = stand;
    }
    let any = false;
    for (const m of order(pos, pos.generate(!checked), 0, 127)) {
      if (!pos.make(m)) continue;
      any = true;
      const v = -quiesce(pos, -beta, -alpha, ply + 1);
      pos.undo();
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return checked && !any ? ply - MATE : alpha;
  }

  function search(pos, depth, alpha, beta, ply, nullOk) {
    if (pos.variant && pos.won()) return ply - MATE;
    if (pos.half >= 100 || pos.repetitions() > 1) return 0;
    const checked = pos.inCheck();
    if (checked) depth++;
    if (depth <= 0 || ply > 50) return quiesce(pos, alpha, beta, ply);
    tick();
    const slot = pos.lo & (SIZE - 1), info = ttInfo[slot];
    let best = 0;
    if (ttKey[slot] === pos.hi && info) {
      best = ttMove[slot];
      let v = ttScore[slot];
      if (v > MATE - 200) v -= ply; else if (v < 200 - MATE) v += ply;
      const bound = info & 3;
      if (info >> 2 >= depth && (bound === 1 || (bound === 2 && v >= beta) || (bound === 3 && v <= alpha))) return v;
    }
    const pieces = () => { for (let s = 0; s < 120; s++) if (!(s & 0x88)) { const p = pos.board[s], t = p & 7; if (t > 1 && t < 6 && p >> 3 === pos.side) return true; } return false; };
    if (nullOk && !checked && depth >= 3 && beta < MATE - 200 && evaluate(pos) >= beta && pieces()) {
      pos.makeNull();
      const v = -search(pos, depth - 3, -beta, 1 - beta, ply + 1, false);
      pos.undoNull();
      if (v >= beta) return v > MATE - 200 ? beta : v;
    }
    const start = alpha;
    let top = -INF, count = 0;
    for (const m of order(pos, pos.generate(), best, ply)) {
      const quiet = !(m & CAPTURE) && !promo(m), slotH = pos.board[from(m)] * 128 + to(m);
      if (!pos.make(m)) continue;
      count++;
      let v;
      if (count === 1) v = -search(pos, depth - 1, -beta, -alpha, ply + 1, true);
      else {
        const cut = depth >= 3 && count > 4 && quiet && !checked ? 1 + (count > 12) : 0;
        v = -search(pos, depth - 1 - cut, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && (cut || v < beta)) v = -search(pos, depth - 1, -beta, -alpha, ply + 1, true);
      }
      pos.undo();
      if (v > top) { top = v; best = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (quiet) {
          if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
          history[slotH] = Math.min(history[slotH] + depth * depth, 7e7);
        }
        break;
      }
    }
    if (!count) return checked ? ply - MATE : 0;
    ttKey[slot] = pos.hi; ttMove[slot] = best;
    ttScore[slot] = top > MATE - 200 ? top + ply : top < 200 - MATE ? top - ply : top;
    ttInfo[slot] = (depth << 2) | (top >= beta ? 2 : top > start ? 1 : 3);
    return top;
  }

  // The search unwinds by throwing, so put the position back as it was.
  const rewind = (pos, n) => { while (pos.stack.length > n) pos.stack[pos.stack.length - 1].length === 4 ? pos.undoNull() : pos.undo(); };

  // Best move and score (White's point of view) within a time budget.
  // `only` limits the search to some first moves; `keep` reuses what the last search learned.
  function think(pos, { ms = 500, depth = 40, only = null, keep = false } = {}) {
    let root = only ? [...only] : pos.legal();
    if (!root.length) return { move: null, cp: pos.inCheck() || pos.won() ? (pos.side ? MATE : -MATE) : 0, pv: [], depth: 0 };
    const mark = pos.stack.length;
    nodes = 0; killers.fill(0); history.fill(0); if (!keep) ttInfo.fill(0);
    deadline = Infinity; // depth 1 always completes
    let result = { move: root[0], score: 0, depth: 0 };
    root = order(pos, root, 0, 0);
    const began = Date.now();
    for (let d = 1; d <= depth; d++) {
      let alpha = -INF, best = 0;
      try {
        for (const m of root) {
          pos.make(m);
          let v = best ? -search(pos, d - 1, -alpha - 1, -alpha, 1, true) : -search(pos, d - 1, -INF, -alpha, 1, true);
          if (best && v > alpha) v = -search(pos, d - 1, -INF, -alpha, 1, true);
          pos.undo();
          if (v > alpha) { alpha = v; best = m; }
        }
      } catch (e) {
        if (e !== TIMEOUT) throw e;
        rewind(pos, mark);
        if (best) result = { move: best, score: alpha, depth: d }; // the first move searched was last round's best
        break;
      }
      result = { move: best, score: alpha, depth: d };
      root.splice(root.indexOf(best), 1); root.unshift(best);
      deadline = began + ms;
      if (Math.abs(alpha) > MATE - d - 1 || Date.now() - began > ms * 0.6) break;
    }
    // Follow the table for the expected line.
    const pv = [result.move];
    pos.make(result.move);
    while (pv.length < 8) {
      const slot = pos.lo & (SIZE - 1);
      if (ttKey[slot] !== pos.hi || !ttInfo[slot] || !pos.legal().includes(ttMove[slot]) || pos.repetitions() > 1) break;
      pv.push(ttMove[slot]); pos.make(ttMove[slot]);
    }
    rewind(pos, mark);
    return { move: uci(result.move), cp: pos.side ? -result.score : result.score, pv: pv.map(uci), depth: result.depth };
  }

  // Levels 1 to 10, then the player bots. Weaker ones err the way people do:
  //   blind: chance of judging a move without looking at the replies, which is how pieces get left hanging
  //   miss:  chance of not noticing one of their own captures or checks
  //   noise: random misjudgement of every move, in centipawns
  // `flair` overrates checks and captures.
  const LEVELS = [
    { depth: 1, noise: 300, blind: .5, miss: .5 }, { depth: 1, noise: 240, blind: .32, miss: .4 },
    { depth: 1, noise: 200, blind: .22, miss: .32 }, { depth: 1, noise: 160, blind: .14, miss: .24 },
    { depth: 1, noise: 130, blind: .08, miss: .16 }, { depth: 1, noise: 105, blind: .04, miss: .1 },
    { depth: 2, noise: 150, blind: .05, miss: .1 }, { depth: 2, noise: 105, blind: .02, miss: .05 },
    { depth: 2, noise: 60, blind: .006, miss: .015 }, { depth: 3, noise: 40 },
    { ms: 250, book: 'gotham' }, { ms: 2200, book: 'magnus' }, { ms: 600, book: 'hikaru' }, { depth: 1, noise: 160, blind: .14, miss: .15, flair: 60, book: 'jynxzi' },
    { ms: 900, book: 'hans' }, { depth: 3, noise: 40, flair: 15, book: 'botez' }, { ms: 1900, book: 'fischer' },
  ];
  // Opening lines each player bot steers for: [as White, as Black]. Only its own moves are chosen from them.
  const BOOKS = {
    gotham: [
      ['d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2', 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3', 'd4 Nf6 Bf4 e6 e3 c5 c3', 'd4 e6 Bf4', 'd4 d6 Bf4', 'e4 e5 Nc3 Nf6 f4', 'e4 c5 Nc3', 'e4 e6 d4 d5 e5', 'e4 c6 d4 d5 e5'],
      ['e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5', 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6', 'e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5', 'e4 c6 Nf3 d5', 'e4 c6 Nc3 d5', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', 'd4 Nf6 Nf3 g6', 'd4 Nf6 Bf4 g6']],
    magnus: [
      ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3', 'e4 e5 Nf3 Nc6 Bb5 Nf6 d3', 'e4 c5 Nf3 d6 Bb5', 'e4 c5 Nf3 Nc6 Bb5', 'e4 e6 d4 d5 Nc3', 'e4 c6 d4 d5 e5', 'd4 Nf6 c4 e6 g3 d5 Bg2', 'd4 d5 c4 e6 Nf3', 'd4 d5 c4 c6 Nf3', 'c4 e5 g3', 'Nf3 d5 g3'],
      ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4', 'e4 e5 Nf3 Nc6 Bc4 Bc5', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', 'd4 Nf6 c4 e6 Nc3 Bb4', 'd4 Nf6 c4 e6 Nf3 d5', 'd4 d5 c4 e6 Nc3 Nf6', 'c4 e5', 'Nf3 d5']],
    hikaru: [
      ['b3 e5 Bb2 Nc6 e3', 'b3 d5 Bb2', 'Nf3 d5 g3 Nf6 Bg2', 'Nf3 Nf6 g3', 'd4 Nf6 c4 g6 Nc3', 'd4 d5 c4 e6 Nc3', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3', 'e4 e5 Nf3 Nc6 Bc4'],
      ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5', 'd4 Nf6 Nf3 g6', 'c4 Nf6 Nc3 g6', 'Nf3 Nf6 g3 g6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'e4 e5 Nf3 Nc6 Bb5 Nf6', 'e4 e5 Nf3 Nc6 Bc4 Nf6']],
    jynxzi: [
      ['e4 e5 Qh5 Nc6 Bc4', 'e4 e5 Bc4 Nc6 Qh5', 'e4 c5 Bc4', 'e4 d5 exd5', 'e4 e6 Qf3'],
      ['e4 e5 Nf3 Qf6', 'e4 e5 Bc4 Qh4', 'd4 d5 c4 dxc4', 'd4 d5 Bf4 Bf5']],
    hans: [
      ['d4 Nf6 c4 e6 Nc3 Bb4', 'd4 d5 c4 e6 Nc3', 'e4 c5 Nf3 d6 d4', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3', 'c4 e5 Nc3', 'Nf3 d5 d4'],
      ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', 'd4 Nf6 c4 e6 Nc3 Bb4', 'd4 Nf6 c4 e6 Nf3 d5', 'c4 e5', 'Nf3 Nf6']],
    botez: [
      ['e4 c5 Nf3 d6 d4 cxd4 Nxd4', 'e4 e5 Nf3 Nc6 Bc4', 'e4 e5 Nf3 Nc6 d4 exd4 Bc4', 'e4 c6 d4 d5 exd5 cxd5 c4', 'e4 e6 d4 d5 Nc3', 'd4 d5 c4'],
      ['e4 e5 Nf3 Nc6 Bb5 a6', 'e4 e5 Nf3 Nc6 Bc4 Nf6', 'e4 c5 Nf3 e6', 'd4 Nf6 c4 g6 Nc3 Bg7', 'd4 d5 c4 c6']],
    fischer: [
      ['e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4', 'e4 c5 Nf3 Nc6 d4', 'e4 c6 Nc3 d5 Nf3', 'e4 e6 d4 d5 Nc3', 'e4 d5 exd5'],
      ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O', 'd4 Nf6 c4 g6 Nc3 d5', 'd4 Nf6 Nf3 g6', 'c4 Nf6 Nc3 g6', 'Nf3 Nf6 g3 g6']],
  };
  function fromBook(pos, book, sans, random) {
    const lines = BOOKS[book][pos.side].map(l => l.split(' ')).filter(l => l.length > sans.length && sans.every((s, i) => l[i] === s));
    return lines.length ? pos.parseSan(lines[random() * lines.length | 0][sans.length]) : null;
  }
  // `sans` is the game so far, given only when it began from the normal starting position.
  function play(pos, level, ms = Infinity, random = Math.random, sans = null, ease = null) {
    const { book, flair } = LEVELS[level], L = ease === null ? LEVELS[level] : { ...LEVELS[ease], book, flair }, known = L.book && sans && fromBook(pos, L.book, sans, random);
    if (known) return { move: uci(known), cp: 0, pv: [], depth: 0, book: true };
    if (!L.noise) return think(pos, { ms: Math.min(L.ms, ms) });
    ttInfo.fill(0); killers.fill(0); history.fill(0); nodes = 0; deadline = Infinity;
    const depth = pos.variant === 'zh' ? Math.min(L.depth, 2) : L.depth; // drops make every ply far wider
    let pick = null, top = -Infinity, score = 0;
    for (const m of pos.legal()) {
      pos.make(m);
      const forcing = m & CAPTURE || pos.inCheck();
      if (pick && forcing && random() < (L.miss || 0)) { pos.undo(); continue; }
      const v = random() < (L.blind || 0) ? -evaluate(pos) : -search(pos, depth - 1, -INF, INF, 1, false);
      const showy = L.flair && forcing ? L.flair : 0;
      pos.undo();
      const felt = v + (v > MATE - 5 && !L.miss ? 0 : showy + (random() + random() - 1) * L.noise);
      if (felt > top) { top = felt; pick = m; score = v; }
    }
    return { move: pick && uci(pick), cp: pos.side ? -score : score, pv: [], depth };
  }

  // What the side to move wins, in centipawns, by capturing on s when both sides then trade sensibly.
  function exchange(pos, s) {
    const takers = pos.legal().filter(m => to(m) === s && m & CAPTURE);
    if (!takers.length) return 0;
    const m = takers.reduce((a, b) => VALUE[pos.board[from(b)] & 7] < VALUE[pos.board[from(a)] & 7] ? b : a);
    const prize = VALUE[pos.board[s] & 7] || VALUE[1];
    pos.make(m);
    const net = prize - exchange(pos, s);
    pos.undo();
    return Math.max(0, net);
  }

  // The facts needed to judge the move `text` played from this position. Scores are White's view.
  function rate(played, text, ms = 200) {
    const finalMove = played.find(text);
    played.make(finalMove);
    const end = played.outcome();
    played.undo();
    // Drop the game's history: one repeat of an old position is not yet a draw.
    const pos = new Chess.Position(played.fen(), played.variant), legal = pos.legal(), m = pos.find(text);
    const top = think(pos, { ms }), depth = top.depth, others = legal.filter(x => x !== m);
    // Judge the played move at the same depth as the best one, so the two compare fairly.
    let bestCp = top.cp, best = top.move, cp = top.cp, reply = top.pv[1];
    if (best !== text) {
      ({ cp, pv: [, reply] } = think(pos, { ms: ms * 2, depth, only: [m], keep: true }));
      if (pos.side ? cp <= bestCp : cp >= bestCp) { best = text; bestCp = cp; }
    }
    const secondCp = best === text && others.length ? think(pos, { ms, depth, only: others, keep: true }).cp : null;
    const taken = m & CAPTURE ? VALUE[pos.board[to(m)] & 7] || VALUE[1] : 0;
    pos.make(m);
    let risk = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) continue;
      const p = pos.board[s], t = p & 7;
      if (t > 1 && t < 6 && p >> 3 !== pos.side) risk = Math.max(risk, exchange(pos, s));
    }
    const easy = taken - exchange(pos, to(m)) >= 200; // simply takes something loose
    const answer = reply && pos.find(reply), replySan = answer ? pos.san(answer) : null;
    pos.undo();
    if (end) cp = end.score === '1-0' ? MATE : end.score === '0-1' ? -MATE : 0;
    return { move: text, best, bestCp, cp, secondCp, legal: legal.length, mates: !!end && end.score !== '1/2-1/2', sacrifice: !promo(m) && risk - taken >= 200, easy, hangs: risk - taken >= 200, reply: replySan };
  }

  // One request in, one answer out: { fen, moves, kind, level, ms }.
  function handle(job) {
    const pos = new Chess.Position(job.fen, job.variant), sans = [], track = job.kind === 'play' && LEVELS[job.level].book;
    for (const u of job.moves || []) {
      const m = pos.find(u);
      if (track) sans.push(pos.san(m).replace(/[+#]/, ''));
      pos.make(m);
    }
    if (job.kind === 'rate') return rate(pos, job.move, job.ms);
    return job.kind === 'play' ? play(pos, job.level, job.ms, Math.random, job.fen === Chess.START && !job.variant ? sans : null, job.ease ?? null) : think(pos, job);
  }
  return { think, rate, play, evaluate, handle, MATE, LEVELS, BOOKS };
}
if (typeof module !== 'undefined') module.exports = createEngine;
