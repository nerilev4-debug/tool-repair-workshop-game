const test = require('node:test'), assert = require('node:assert');
const Chess = require('../js/chess.js')(), Engine = require('../js/engine.js')(Chess);
const { Position } = Chess;
const perft = (p, d) => {
  if (!d) return 1;
  let n = 0;
  for (const m of p.generate()) if (p.make(m)) { n += perft(p, d - 1); p.undo(); }
  return n;
};
// Published reference counts of legal move sequences.
for (const [fen, ...counts] of [
  [Chess.START, 20, 400, 8902, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 48, 2039, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 14, 191, 2812, 43238],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 6, 264, 9467],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 44, 1486, 62379],
]) test('perft ' + fen, () => counts.forEach((n, i) => {
  const p = new Position(fen);
  assert.equal(perft(p, i + 1), n);
  assert.equal(p.fen(), new Position(fen).fen());
}));
const run = (moves, fen) => { const p = new Position(fen); for (const s of moves.split(' ')) { const m = p.parseSan(s); assert.ok(m, s); p.make(m); } return p; };
test('hash stays in step with the board', () => {
  const p = run('e4 d5 e5 f5 exf6 Kf7 fxg7 Nf6 gxh8=N+ Kg7 Nf3 Nc6 Be2 Qd6 O-O');
  assert.equal(p.key(), new Position(p.fen()).key());
});
test('outcomes', () => {
  assert.deepEqual(run('f3 e5 g4 Qh4#').outcome(), { score: '0-1', reason: 'checkmate' });
  assert.equal(new Position('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').outcome().reason, 'stalemate');
  assert.equal(new Position('7k/8/6K1/8/8/8/8/6N1 b - - 0 1').outcome().reason, 'insufficient material');
  assert.equal(new Position('7k/8/6K1/8/8/8/8/6R1 b - - 100 80').outcome().reason, 'the fifty-move rule');
  assert.equal(run('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1').outcome(), null);
  assert.equal(run('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8').outcome().reason, 'threefold repetition');
});
test('SAN disambiguation', () => {
  const san = (fen, u) => { const p = new Position(fen); return p.san(p.find(u)); };
  assert.equal(san('4k3/8/8/8/8/8/8/R4R1K w - - 0 1', 'a1d1'), 'Rad1');
  assert.equal(san('R7/8/8/8/8/1k6/8/R6K w - - 0 1', 'a8a5'), 'R8a5');
});
test('PGN with comments and variations', () => {
  const g = Chess.parsePgn('[White "A"]\n\n1. e4 {best} e5 (1... c5 2. Nf3 (2. c3)) 2. Nf3 $1 Nc6 3. Bb5 a6 1-0');
  assert.equal(g.moves.length, 6); assert.equal(g.tags.Result, '1-0');
  assert.throws(() => Chess.parsePgn('1. e5'));
});
test('bad FENs are refused', () => {
  for (const f of ['x', '8/8/8/8/8/8/8/8 w - - 0 1', '4k3/8/8/8/8/8/8/4K2 w - - 0 1', '4k3/4R3/8/8/8/8/8/4K3 w - - 0 1'])
    assert.throws(() => new Position(f), f);
});
test('evaluation is colour-symmetric', () => {
  for (const f of ['r1bqkb1r/pp3ppp/2n1pn2/2pp4/3P4/2N1PN2/PPP2PPP/R1BQKB1R w KQkq - 0 1', '8/2p2k2/1p6/4P3/P7/8/5K2/8 w - - 0 1', '8/8/4k3/8/8/3K4/8/7R w - - 0 1']) {
    const [r, , ...x] = f.split(' ');
    const swap = s => s.replace(/[a-z]/gi, c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase());
    const g = swap(r.split('/').reverse().join('/')) + ' b ' + x.join(' ').replace('KQkq', 'KQkq');
    assert.equal(Engine.evaluate(new Position(f)), Engine.evaluate(new Position(g)));
  }
});
test('engine finds mates and wins material', () => {
  const best = (f, o) => Engine.think(new Position(f), { ms: 1500, ...o });
  assert.equal(best('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1').move, 'a1a8');
  const two = best('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1'); // Morphy: Ra6
  assert.equal(two.move, 'a1a6'); assert.equal(two.cp, Engine.MATE - 3);
  assert.equal(best('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1').move, 'c3d5');
});
test('engine converts king and rook against king', () => {
  const p = new Position('8/8/8/4k3/8/8/8/R3K3 w - - 0 1');
  for (let i = 0; i < 90 && !p.outcome(); i++) p.make(p.find(Engine.think(p, { ms: 60 }).move));
  assert.equal(p.outcome()?.reason, 'checkmate');
});
test('every level plays legal games, and strong beats weak', () => {
  for (const [w, b] of [[0, 1], [2, 3], [9, 0], [4, 5], [6, 13], [1, 11]]) {
    const p = new Position();
    for (let i = 0; i < 160 && !p.outcome(); i++) {
      const m = p.find(Engine.play(p, p.side ? b : w, 40).move);
      assert.ok(m); p.make(m);
    }
    if (w === 9) assert.equal(p.outcome()?.score, '1-0');
    if (b === 11) assert.equal(p.outcome()?.score, '0-1');
  }
});
test('weak levels leave pieces hanging, and player bots can be eased', () => {
  let hung = 0, hard = 0;
  for (let i = 0; i < 60; i++) {
    // White's queen on d1 is attacked by the knight on e3.
    const fen = 'r1bqkb1r/pppp1ppp/2n5/4p3/4P3/3Pn3/PPP2PPP/RNBQKB1R w KQkq - 0 6';
    const safe = level => { const p = new Position(fen); p.make(p.find(Engine.play(p, level).move)); return !p.legal().some(m => (p.board[Chess.to(m)] & 7) === 5); };
    hung += !safe(0); hard += !safe(9);
  }
  assert.ok(hung > 10, `level 1 kept its queen ${60 - hung} times`); assert.ok(hard < 5);
  assert.equal(Engine.handle({ fen: Chess.START, moves: ['e2e4'], kind: 'play', level: 10, ease: 3 }).move, 'c7c6');
  const began = Date.now(); Engine.play(new Position(), 11, Infinity, Math.random, null, 3); assert.ok(Date.now() - began < 500);
});
test('player bots: book lines are legal and get played', () => {
  for (const sides of Object.values(Engine.BOOKS)) for (const line of sides.flat()) run(line);
  assert.equal(Engine.handle({ fen: Chess.START, moves: ['e2e4'], kind: 'play', level: 10 }).move, 'c7c6');
  assert.equal(Engine.LEVELS.length, 17);
});

const { classify } = require('../js/ratings.js');
const judge = (fen, move, ctx = {}) => {
  const pos = new Position(fen);
  return classify(Engine.rate(pos, pos.parseSan(move) ? Chess.uci(pos.parseSan(move)) : move, 400), { white: !pos.side, ...ctx }).kind;
};
test('move ratings', () => {
  // Legal's mate: Nxe5 gives up the queen and wins.
  const legal = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
  assert.equal(judge(legal, 'Nxe5'), 'brilliant');
  assert.equal(judge('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8#'), 'best');
  assert.equal(judge('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1', 'Nxd5'), 'best'); // a loose queen is not a great find
  assert.equal(judge('4k3/8/8/3q4/8/2N5/8/4K2R w - - 0 1', 'Rh2', { previous: { loss: 40 } }) !== 'best', true);
  assert.equal(judge('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'Ba6'), 'blunder');
  assert.equal(judge('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'Nc6', { previous: { loss: 45 } }), 'miss');
  assert.equal(judge('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g4'), 'blunder');
  assert.equal(judge('7k/8/8/8/8/8/6q1/7K w - - 0 1', 'Kxg2'), 'forced');
  assert.equal(judge(Chess.START, 'e4', { book: true }), 'book');
});
