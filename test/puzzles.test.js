const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
const Chess = require('../js/chess.js')(), Engine = require('../js/engine.js')(Chess);
const PUZZLES = new Function(fs.readFileSync(__dirname + '/../js/puzzles.js', 'utf8') + 'return PUZZLES')();
test('every puzzle solution is legal and winning', () => {
  assert.ok(PUZZLES.length > 100);
  for (const [fen, line, rating] of PUZZLES) {
    const p = new Chess.Position(fen), side = p.side;
    assert.equal(line.length % 2, 1); assert.ok(rating > 0);
    for (const u of line) { const m = p.find(u); assert.ok(m, `${fen} ${u}`); p.make(m); }
    const cp = p.outcome() ? (p.outcome().reason === 'checkmate' ? 1e5 : 0) : Engine.think(p, { ms: 60 }).cp * (side ? -1 : 1);
    assert.ok(cp > 200, `${fen} ${line} ${cp}`);
  }
});
