// Finds puzzles in games the engine plays against itself: positions with one clearly best line.
// Usage: node tools/make-puzzles.js [seconds] > part.json   (run several at once and merge with --merge)
const fs = require('fs');
const Chess = require('../js/chess.js')(), Engine = require('../js/engine.js')(Chess), { chance } = (() => {
  const isMate = cp => Math.abs(cp) > 29800;
  return { chance: cp => isMate(cp) ? (cp > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * cp)) };
})();
if (process.argv[2] === '--merge') {
  const seen = new Set(), all = process.argv.slice(3).flatMap(f => JSON.parse(fs.readFileSync(f))).filter(p => !seen.has(p[0].split(' ')[0]) && seen.add(p[0].split(' ')[0]));
  // Easy mates in one are plentiful, so keep a spread.
  const kept = [], per = {};
  for (const p of all.sort((a, b) => a[2] - b[2])) if ((per[p[2]] = (per[p[2]] || 0) + 1) <= 40) kept.push(p);
  fs.writeFileSync(__dirname + '/../js/puzzles.js', '// Made by tools/make-puzzles.js: [position, solution (yours, reply, yours, ...), difficulty rating]\nconst PUZZLES = [\n' + kept.map(p => JSON.stringify(p)).join(',\n') + '\n];\n');
  console.log(kept.length, per); process.exit();
}
const until = Date.now() + (+process.argv[2] || 60) * 1000, out = [];
const MATE = Engine.MATE;
while (Date.now() < until) {
  const p = new Chess.Position();
  for (let i = 0; i < 90 && !p.outcome() && Date.now() < until; i++) {
    if (i > 9) {
      const quick = Engine.think(p, { ms: 15 }), mine = cp => p.side ? 100 - chance(cp) : chance(cp);
      const others = p.legal().filter(m => Chess.uci(m) !== quick.move);
      // A cheap look first: is the best move well ahead of the second?
      const next = mine(quick.cp) > 78 && others.length > 3 ? Engine.think(p, { ms: 15, depth: quick.depth, only: others }).cp : null;
      if (next !== null && (mine(next) < 60 || (Math.abs(quick.cp) > MATE - 8 && Math.abs(next) < MATE - 200))) {
        const line = [], q = new Chess.Position(p.fen()), full = q.fen(), side = q.side;
        let ok = true, tier = 0;
        while (line.length < 5) {
          const own = cp => side ? 100 - chance(cp) : chance(cp);
          const top = Engine.think(q, { ms: 160 }), r = Engine.rate(q, top.move, 120);
          const mates = Math.abs(top.cp) === MATE - 1, m = q.find(top.move);
          if (r.legal < 4 || own(top.cp) < 80 || (!mates && r.secondCp !== null && own(r.secondCp) > (Math.abs(top.cp) > MATE - 10 ? 99.9 : 55)) || (!line.length && r.easy && !mates)) { ok = line.length > 0; if (line.length) line.pop(); break; }
          if (!line.length) { let d = 1; while (d < 9 && Engine.think(q, { ms: 1000, depth: d }).move !== top.move) d++; tier = d + (m & Chess.CAPTURE || top.move.length > 4 ? 0 : 1); }
          line.push(top.move); q.make(m);
          if (mates || Math.abs(top.cp) < MATE - 10) break; // carry on only through forced mates
          const reply = Engine.think(q, { ms: 80 }).move; if (!reply) break;
          line.push(reply); q.make(q.find(reply));
        }
        if (line.length % 2 === 0) line.pop();
        if (ok && line.length) out.push([full, line, Math.min(2400, 450 + tier * 130 + (line.length - 1) * 130)]);
        i += 6;
      }
    }
    const level = [1, 2, 3, 4][Math.random() * 4 | 0];
    p.make(p.find(Engine.play(p, i < 4 ? 0 : level).move));
  }
}
console.log(JSON.stringify(out));
