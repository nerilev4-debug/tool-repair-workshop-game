// Exercises: puzzles, puzzle rush, your own mistakes and the opening trainer.
// While one runs, `trainer.move(u)` receives the moves made on the board and `parked` holds the paused game.
const DRILLS = [
  { name: 'London system', side: 'w', lines: ['d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3', 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3', 'd4 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nd2 d5 Ngf3', 'd4 d5 Bf4 c5 e3 Nc6 c3 Qb6 Qb3'] },
  { name: 'Italian game', side: 'w', lines: ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6'] },
  { name: 'Ruy López', side: 'w', lines: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6'] },
  { name: "Queen's gambit", side: 'w', lines: ['d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1', 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4'] },
  { name: 'Vienna game', side: 'w', lines: ['e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3', 'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3', 'e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Bb4'] },
  { name: 'Caro–Kann defence', side: 'b', lines: ['e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Qb6', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7', 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4', 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7'] },
  { name: 'Sicilian Najdorf', side: 'b', lines: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O'] },
  { name: 'French defence', side: 'b', lines: ['e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4', 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7', 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O'] },
  { name: "King's Indian defence", side: 'b', lines: ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5', 'd4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Be2 d6 O-O Nbd7'] },
  { name: 'Slav defence', side: 'b', lines: ['d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4', 'd4 d5 c4 c6 Nc3 Nf6 e3 e6 Nf3 Nbd7 Bd3 dxc4 Bxc4 b5', 'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6'] },
].map(d => ({ ...d, lines: d.lines.map(l => l.split(' ')) }));

let message = '';
const again = (ms, f) => { const t = trainer, n = epoch; setTimeout(() => { if (trainer === t && epoch === n) f(); }, ms); };
const pick = list => list[Math.random() * list.length | 0];

function begin(t, fen, humanSide) {
  if (active().mode === 'online' && !active().result) return tell('Finish your online game first'), false;
  parked ||= freeze(); trainer = t;
  setGame({ mode: 'train', human: humanSide, base: 0, inc: 0, fen, moves: [], left: [0, 0], clocks: [], result: null, rates: [] });
  flipped = humanSide === 'b'; chat = ''; show('Train'); render();
  if (!rush) document.querySelector('.stage').scrollIntoView({ block: 'nearest' });
  return true;
}
function leave() {
  clearInterval(clock); rush = null; trainer = null; message = '';
  const g = parked; parked = null;
  if (g) { setGame(g); flipped = g.human === 'b' && !free(); render(); botTurn(); rateMoves(); }
  save(); drawTrain();
}
const say = text => { message = text; drawTrain(); };

// ---------- Puzzles ----------
// p: { fen, line, rating }. The line alternates your moves and the replies.
function solve(p, kind, done) {
  const side = p.fen.split(' ')[1];
  message = '';
  const t = { kind, p, step: 0, failed: false, async move(u) {
    if (t.busy) return;
    const m = live.find(u), right = u === p.line[t.step];
    live.make(m); const mates = live.outcome()?.reason === 'checkmate'; live.undo();
    let ok = right || mates;
    if (!ok && kind === 'mistakes') { // other moves may be just as good, so ask the engine
      t.busy = true; say('Checking that move…');
      const n = epoch, facts = await analyst.ask({ kind: 'rate', move: u, ms: 250, ...jobAt(line.length - 1) });
      if (trainer !== t || epoch !== n) return;
      t.busy = false; ok = classify(facts, { white: side === 'w' }).loss < 3;
    }
    if (!ok) {
      sound('check');
      if (!t.failed) { t.failed = true; done?.(false, t); }
      if (kind !== 'rush' && trainer === t) say('Not that one. Try again, or show the answer.');
      return render();
    }
    play(u); t.step += 2;
    if (mates || !right || t.step >= p.line.length) {
      t.over = true; if (!t.failed) done?.(true, t);
      if (trainer === t) say(t.failed ? 'That’s it.' : 'Solved!');
    } else { t.busy = true; again(450, () => { play(p.line[t.step - 1]); t.busy = false; say('Good. Now keep going.'); }); }
  } };
  if (begin(t, p.fen, side)) drawTrain();
}
const bank = PUZZLES.map(([fen, line, rating]) => ({ fen, line, rating }));
function nextPuzzle() {
  const fresh = bank.filter(p => !club.puzzle.done.includes(p.fen)), near = (fresh.length ? fresh : bank).sort((a, b) => Math.abs(a.rating - club.puzzle.value) - Math.abs(b.rating - club.puzzle.value));
  if (!fresh.length) club.puzzle.done = [];
  solve(pick(near.slice(0, 6)), 'puzzle', (won, t) => {
    const by = eloChange(club.puzzle.value, t.p.rating, +won, club.puzzle.count);
    club.puzzle.value = Math.max(100, club.puzzle.value + by); club.puzzle.count++; club.puzzle.done.push(t.p.fen);
    t.by = by; keep();
  });
}
function nextMistake() {
  const m = club.mistakes[0];
  if (!m) { leave(); return; }
  solve({ fen: m.fen, line: [m.best], played: m.played, against: m.against }, 'mistakes', won => {
    // Solved ones leave the pile; missed ones go to the bottom of it.
    club.mistakes = club.mistakes.filter(x => x.fen !== m.fen);
    if (!won) club.mistakes.push(m);
    keep();
  });
}
function answer() {
  const t = trainer;
  if (!t || t.over || t.busy) return;
  if (!t.failed) { t.failed = true; if (t.kind === 'puzzle') finishFailed(t); }
  hintMove = t.kind === 'drill' ? live.legal().map(Chess.uci).find(u => live.san(live.find(u)) === t.next()[0]) : t.p.line[t.step];
  message = 'The answer is shown on the board. Play it to go on.'; render(); drawTrain();
}
function finishFailed(t) {
  const by = eloChange(club.puzzle.value, t.p.rating, 0, club.puzzle.count);
  club.puzzle.value = Math.max(100, club.puzzle.value + by); club.puzzle.count++; club.puzzle.done.push(t.p.fen); t.by = by; keep();
}

// ---------- Puzzle rush ----------
let rush = null, clock;
function startRush() {
  // Easier puzzles first, shuffled within each difficulty.
  rush = { score: 0, strikes: 0, ends: Date.now() + 180000, list: bank.map(p => [p.rating + Math.random() * 90, p]).sort((a, b) => a[0] - b[0]).map(x => x[1]) };
  // Spread the set so that the climb fits into one run.
  const skip = Math.max(1, Math.floor(rush.list.length / 60)); rush.list = rush.list.filter((_, i) => i % skip === 0);
  clearInterval(clock); clock = setInterval(() => { if (rush && Date.now() > rush.ends) endRush('Time’s up.'); else if ($('rushTime')) $('rushTime').textContent = time(rush.ends - Date.now()); }, 200);
  rushNext();
}
function rushNext() {
  const p = rush.list.shift();
  if (!p) return endRush('You cleared the whole set!');
  solve(p, 'rush', won => {
    if (!rush) return;
    if (won) rush.score++; else rush.strikes++;
    if (rush.strikes >= 3) return endRush('Three strikes.');
    if (trainer) trainer.busy = true;
    again(won ? 350 : 700, rushNext); say(won ? 'Correct!' : 'Strike.');
  });
}
function endRush(why) {
  const { score } = rush, best = score > club.rush;
  clearInterval(clock); rush = null; if (trainer) { trainer.over = true; trainer.busy = true; }
  if (best) { club.rush = score; }
  keep(); sound('end'); say(`${why} You solved ${score}. ${best && score ? 'That’s a new best!' : `Your best is ${club.rush}.`}`);
}

// ---------- Opening trainer ----------
function drill(d) {
  message = 'Play the opening’s next move.';
  const plain = s => s.replace(/[+#]/, ''), sofar = () => line.slice(1).map(p => plain(p.san));
  const fits = () => { const s = sofar(); return d.lines.filter(l => l.length > s.length && s.every((m, i) => m === plain(l[i]))); };
  const known = club.drills[d.name] ||= [];
  const reply = () => {
    const options = fits();
    if (!options.length || (t.goal && !options.includes(t.goal))) return finishLine();
    if (turn() === (d.side === 'w' ? 0 : 1)) return;
    t.busy = true;
    // Head for a line not learnt yet.
    again(400, () => { const l = pick(options.filter(o => !known.includes(d.lines.indexOf(o)))) || pick(options); play(Chess.uci(live.parseSan(l[game.moves.length]))); t.busy = false; if (!fits().length) finishLine(); else drawTrain(); });
  };
  const finishLine = () => {
    const s = sofar(), i = d.lines.findIndex(l => l.length === s.length && l.every((m, k) => plain(m) === s[k]));
    t.over = true;
    if (!t.failed && i >= 0 && !known.includes(i)) { known.push(i); keep(); }
    say(t.failed ? 'Line finished, with some help. Run it again to learn it.' : 'Perfect. You know this line.');
  };
  const t = { kind: 'drill', d, failed: false, next: () => fits().filter(l => !known.includes(d.lines.indexOf(l))).concat(fits()).map(l => l[game.moves.length]), move(u) {
    if (t.busy || t.over) return;
    const san = plain(live.san(live.find(u)));
    if (!fits().some(l => plain(l[game.moves.length]) === san)) { t.failed = true; sound('check'); say(`${san} leaves the opening. Try again, or show the answer.`); return render(); }
    play(u); message = 'Good.'; drawTrain(); reply();
  } };
  if (begin(t, START, d.side)) { drawTrain(); reply(); }
}

// ---------- The Train tab ----------
function drawTrain() {
  const box = $('paneTrain'), t = trainer;
  if (!t) {
    box.innerHTML = `<div class="cards">
      <button type="button" id="goPuzzle"><b>Puzzles</b><span>Rated ${club.puzzle.value}. ${club.puzzle.count} tried, ${bank.length} in the set</span></button>
      <button type="button" id="goRush"><b>Puzzle rush</b><span>Three minutes, three strikes. Best: ${club.rush}</span></button>
      <button type="button" id="goMistakes"${club.mistakes.length ? '' : ' disabled'}><b>Your mistakes</b><span>${club.mistakes.length ? `${club.mistakes.length} position${club.mistakes.length === 1 ? '' : 's'} from your games to put right` : 'Mistakes from your games turn into puzzles here'}</span></button></div>
      <h2>Opening trainer</h2><ul class="rows">${DRILLS.map((d, i) => `<li><button type="button" data-drill="${i}"><b>${d.name}</b><span>${d.side === 'w' ? 'White' : 'Black'}, ${(club.drills[d.name] || []).length} of ${d.lines.length} lines learnt</span></button></li>`).join('')}</ul>`;
    return;
  }
  const side = game.human === 'w' ? 'White' : 'Black';
  const title = { puzzle: 'Puzzle', rush: 'Puzzle rush', mistakes: 'Your mistake', drill: t.d?.name }[t.kind];
  const ask = t.kind === 'mistakes' ? `Against ${esc(t.p.against)} you played ${t.p.played} here. Find something better for ${side}.` : t.kind === 'drill' ? `You are ${side}.` : `Find the best move for ${side}.`;
  const finished = t.over && t.kind !== 'rush' || t.kind === 'rush' && !rush;
  box.innerHTML = `<h2>${title}</h2><p>${ask}</p>
    ${rush ? `<p class="big"><b>${rush.score}</b> solved</p><p><b id="rushTime">${time(rush.ends - Date.now())}</b> left, ${rush.strikes} of 3 strikes</p>` : ''}
    <p id="trainSay" role="status">${message}${t.by !== undefined && t.over ? ` Puzzle rating ${club.puzzle.value} (${t.by < 0 ? '−' : '+'}${Math.abs(t.by)}).` : ''}</p>
    <div class="acts">${finished ? `<button type="button" class="main" id="trainNext">${t.kind === 'drill' ? 'Another line' : t.kind === 'rush' ? 'Go again' : 'Next'}</button>` : t.kind === 'rush' ? '' : '<button type="button" id="trainAnswer">Show the answer</button>'}<button type="button" id="trainLeave">${parked?.moves.length && !parked.result ? 'Back to my game' : 'Stop training'}</button></div>`;
}
onShow.Train = drawTrain;
$('paneTrain').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.drill) return drill(DRILLS[b.dataset.drill]);
  ({ goPuzzle: nextPuzzle, goRush: startRush, goMistakes: nextMistake, trainAnswer: answer, trainLeave: leave,
    trainNext: () => trainer.kind === 'drill' ? drill(trainer.d) : { puzzle: nextPuzzle, rush: startRush, mistakes: nextMistake }[trainer.kind]() })[b.id]?.();
});
