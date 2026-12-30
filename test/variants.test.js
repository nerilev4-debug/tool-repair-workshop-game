const test = require('node:test'), assert = require('node:assert');
const Chess = require('../js/chess.js')(), Engine = require('../js/engine.js')(Chess);
const { Position } = Chess;
const perft = (p, d) => { let n = 0; for (const m of p.generate()) if (p.make(m)) { n += d > 1 ? perft(p, d - 1) : 1; p.undo(); } return n; };
for (const [variant, fen, ...counts] of [
  ['960', 'bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9', 21, 528, 12189, 326672],
  ['960', '2nnrbkr/p1qppppp/8/1ppb4/6PP/3PP3/PPP2P2/BQNNRBKR w HEhe - 1 9', 21, 807, 18002],
  ['960', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w HAha - 0 1', 48, 2039, 97862],
  ['zh', Chess.START, 20, 400, 8902, 197281],
]) test(`perft ${variant} ${fen}`, () => counts.forEach((n, i) => assert.equal(perft(new Position(fen, variant), i + 1), n)));
test('960 numbering', () => {
  assert.equal(Chess.start960(518).split('/')[0], 'rnbqkbnr');
  const all = new Set(Array.from({ length: 960 }, (_, i) => Chess.start960(i)));
  assert.equal(all.size, 960);
  for (const f of all) assert.match(f.split('/')[0], /r.*k.*r/);
});
test('random games: undo, hash and FEN agree in every variant', () => {
  let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (const v of ['', '960', 'koth', '3check', 'zh']) for (let g = 0; g < 12; g++) {
    const p = new Position(v === '960' ? Chess.start960(rnd(960)) : Chess.START, v);
    for (let i = 0; i < 120; i++) {
      const moves = p.legal(); if (!moves.length) break;
      const before = p.fen(), key = p.key();
      for (const m of moves) { assert.equal(p.find(Chess.uci(m)), m); assert.ok(p.make(m)); p.undo(); }
      assert.equal(p.fen(), before); assert.equal(p.key(), key);
      const m = moves[rnd(moves.length)]; assert.equal(p.parseSan(p.san(m)), m);
      p.make(m);
      const q = new Position(p.fen(), v); assert.equal(q.key(), p.key(), v + ' ' + p.fen()); assert.equal(q.fen(), p.fen());
    }
  }
});
const go = (v, moves, fen) => { const p = new Position(fen, v); for (const s of moves.split(' ')) { const m = p.parseSan(s); assert.ok(m, s); p.make(m); } return p; };
test('variant endings', () => {
  assert.equal(go('koth', 'e4 a6 Ke2 a5 Kd3 a4 Kd4').outcome().reason, 'reaching the hill');
  assert.deepEqual(go('3check', 'e4 e5 Bc4 a6 Bxf7+ Kxf7 Qh5+ Ke7 Qxe5+').outcome(), { score: '1-0', reason: 'the third check' });
  const p = go('zh', 'e4 d5 exd5 Qxd5 Nc3 Qa5 P@d5');
  assert.equal(p.pocket[0][1], 0); assert.equal(p.pocket[1][1], 1);
  assert.equal(p.legal().filter(m => Chess.uci(m).startsWith('P@')).every(m => (Chess.to(m) >> 4) % 7), true);
});
test('engine uses variant wins', () => {
  const best = (v, f) => Engine.think(new Position(f, v), { ms: 500 });
  assert.match(best('koth', '4k3/8/8/8/8/3K4/8/r7 w - - 0 1').move, /^d3[de]4$/);
  assert.equal(best('3check', '4k3/8/8/8/8/8/8/R3K3 w - - 0 1 +2+0').cp, Engine.MATE - 1);
  assert.equal(best('zh', '6k1/5ppp/8/8/8/8/8/4K3[R] w - - 0 1').move, 'R@' + best('zh', '6k1/5ppp/8/8/8/8/8/4K3[R] w - - 0 1').move.slice(2));
  for (const v of ['960', 'koth', '3check', 'zh']) for (const lvl of [0, 5, 13]) {
    const p = new Position(v === '960' ? Chess.start960(100) : Chess.START, v);
    for (let i = 0; i < 30 && !p.outcome(); i++) p.make(p.find(Engine.play(p, lvl).move));
  }
});
