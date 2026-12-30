// Re-checks js/puzzles.js with a longer think and drops any puzzle whose answer is not clearly the only good one.
// Usage: node tools/check-puzzles.js
const fs = require('fs'), { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const file = __dirname + '/../js/puzzles.js';
if (isMainThread) {
  const all = new Function(fs.readFileSync(file, 'utf8') + 'return PUZZLES')(), n = 4;
  Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => new Worker(__filename, { workerData: all.filter((_, k) => k % n === i) }).on('message', ok).on('error', no)))).then(parts => {
    const kept = parts.flat().sort((a, b) => a[2] - b[2]);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').split('\n')[0] + '\nconst PUZZLES = [\n' + kept.map(p => JSON.stringify(p)).join(',\n') + '\n];\n');
    console.log(`Kept ${kept.length} of ${all.length}`);
  });
} else {
  const Chess = require('../js/chess.js')(), Engine = require('../js/engine.js')(Chess);
  parentPort.postMessage(workerData.filter(([fen, line]) => {
    const p = new Chess.Position(fen), s = p.side ? -1 : 1;
    for (let i = 0; i < line.length; i += 2) {
      const r = Engine.rate(p, line[i], 450), won = r.cp * s;
      if (r.best !== line[i] || won < 250) return false;
      const mate = won > 29800, second = r.secondCp === null ? -1e5 : r.secondCp * s;
      if (!(r.mates || (mate ? second < 29800 : second < 120))) return false;
      p.make(p.find(line[i])); if (line[i + 1]) p.make(p.find(line[i + 1]));
    }
    return true;
  }));
}
