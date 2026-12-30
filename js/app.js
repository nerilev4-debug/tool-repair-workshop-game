const Chess = createChess();
const { Position, START, LETTERS, name, square } = Chess;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const KEY = 'club-chess.v1', MATE = 30000;

const LEVELS = 10; // the first ten bots are the numbered levels, the rest are the player bots
const BOTS = [
  { name: 'Pip', face: 'P', about: 'Just learned how the pieces move. Leaves them hanging all over the place.' },
  { name: 'Dot', face: 'P', about: 'Knows what the pieces are worth, but often forgets to look.' },
  { name: 'Nell', face: 'N', about: 'Loves a capture, rarely checks what comes back.' },
  { name: 'Colt', face: 'N', about: 'Getting the hang of it. Still drops a piece most games.' },
  { name: 'Basil', face: 'B', about: 'Sees most simple captures and misses the rest.' },
  { name: 'Juno', face: 'B', about: 'Usually keeps pieces safe, with a careless move now and then.' },
  { name: 'Rocco', face: 'R', about: 'Looks at your reply before moving. Plans are still a mystery.' },
  { name: 'Iris', face: 'R', about: 'A steady club player who slips under pressure.' },
  { name: 'Regina', face: 'Q', about: 'Rarely gives anything away. You will need a tactic.' },
  { name: 'Rex', face: 'K', about: 'Sees three moves deep and seldom blunders.' },
  { name: 'Gotham bot', face: 'N', tint: '#2f6fa8', about: 'Teaches while it plays. London and Vienna as White, Caro–Kann as Black.',
    chat: { start: ['Let’s get a lesson out of this one.', 'Develop, castle, then we talk.'], capture: ['And that piece is gone. Was it defended?', 'Always count attackers and defenders.'], lost: ['Good capture. I’m going to need a recap of that.', 'Okay, you saw it. Nice.'], check: ['Checks, captures, attacks. In that order.'], win: ['Go review that one. The lesson is in there.'], lose: ['You beat the teacher. Well played!'], blunder: ['Pause. Before you move, ask what I want to do next.', 'That one goes in the lesson plan, under what not to do.'], brilliant: ['Hold on. That is a seriously good move!', 'I would show that one to a class.'], draw: ['A draw. Nobody has to delete anything.'] } },
  { name: 'Magnus bot', face: 'K', tint: '#8793a0', about: 'Classical openings, the longest think of any bot, and it never agrees to a draw.',
    chat: { start: ['Any opening is fine.', 'Let’s just play chess.'], capture: ['That helps.', 'A small edge is enough.'], lost: ['Hm. Interesting.', 'I can still play this.'], check: ['Check.'], win: ['The endgame was always coming.'], lose: ['Deserved. Again?'], blunder: ['That should be enough.', 'You had better.'], brilliant: ['Very nice.', 'I respect that.'], draw: ['I would have played on.'] } },
  { name: 'Hikaru bot', face: 'Q', tint: '#b3402e', about: 'Moves almost at once. Offbeat b3 openings as White, King’s Indian and Najdorf as Black.',
    chat: { start: ['Quick one? Quick one.', 'Let’s go, fast hands.'], capture: ['Takes, takes, and I’m just up here.', 'That one’s free, thank you.'], lost: ['Okay, okay, still fine.', 'Wait, did I just give that away?'], check: ['Check, and the clock’s ticking.'], win: ['Good game. Run it back?'], lose: ['No way. Okay, next game.'], blunder: ['Oh, that’s just losing. Thanks!', 'Too slow, and also a blunder.'], brilliant: ['Wait, that’s actually clean.', 'Okay, you’re cooking.'], draw: ['Draw. Next!'] } },
  { name: 'Jynxzi bot', face: 'R', tint: '#6b4aa3', about: 'Loud, fearless and still learning. Brings the queen out early and takes anything it can.',
    chat: { start: ['I’ve been practising. You’re in trouble!', 'Queen’s coming out. Stop me!'], capture: ['GIVE ME THAT!', 'Free piece! Is it free? It’s free!'], lost: ['WHAT? Where did that come from?!', 'That was on purpose. Kind of.'], check: ['CHECK! CHECK! CHECK!'], win: ['I’M A CHESS GENIUS!'], lose: ['No! One more. ONE MORE!'], blunder: ['HA! Even I saw that one!', 'You’re playing like ME right now!'], brilliant: ['WHAT IS THAT MOVE?! How?!', 'Are you a grandmaster or something?!'], draw: ['A draw?! Who even won?'] } },
  { name: 'Hans bot', face: 'N', tint: '#4d7f86', about: 'Confident and combative. Plays main lines and keeps the tension.',
    chat: { start: ['Let the chess speak for itself.'], capture: ['Exactly as planned.'], lost: ['Fine. I have plenty left.'], check: ['Check. Your problem now.'], win: ['Told you.'], lose: ['Good game. I’ll be back.'], draw: ['I was pressing the whole time.'], blunder: ['You’ll regret that one.'], brilliant: ['All right, that was strong.'] } },
  { name: 'Botez bot', face: 'Q', tint: '#c0587e', about: 'Open, tactical games for fun, and the queen is never quite safe.',
    chat: { start: ['Coffee, chess, let’s go!', 'No promises about my queen.'], capture: ['Yoink!'], lost: ['It was a gambit. Obviously.'], check: ['Check! Love it.'], win: ['GG! That was fun.'], lose: ['You got me. Rematch?'], draw: ['Friendship wins.'], blunder: ['Oh no. We’ve all been there.'], brilliant: ['Clip that! What a move!'] } },
  { name: 'Bobby bot', face: 'K', tint: '#a07a3c', about: 'A tribute to Bobby Fischer’s openings: 1. e4 and the Ruy López exchange as White, Najdorf and King’s Indian as Black.',
    chat: { start: ['Best by test: the king’s pawn.'], capture: ['Precise, isn’t it?'], lost: ['A small price.'], check: ['Check.'], win: ['Good moves win games.'], lose: ['You found the best moves. Well done.'], draw: ['Half a point is not enough.'], blunder: ['Not accurate.'], brilliant: ['That is a real move.'] } },
];
const MODES = [['bot', 'Computer'], ['ladder', 'Bot ladder'], ['local', 'Two players'], ['analysis', 'Analysis']];
const VARIANTS = [['', 'Standard'], ['960', 'Chess960'], ['koth', 'King of the Hill'], ['3check', 'Three-check'], ['zh', 'Crazyhouse']];
const RULES = {
  960: 'The back rank is shuffled. To castle, move your king onto your own rook.',
  koth: 'You also win by getting your king to d4, e4, d5 or e5.',
  '3check': 'You also win by giving check three times.',
  zh: 'Pieces you capture become yours. Tap one beside your name, then an empty square, to drop it.',
};
// Player bots can play at an easier level's strength: engine level, or '' for all they have.
const EASES = [['3', 'Easy'], ['7', 'Medium'], ['', 'Full strength']];
const SIDES = [['w', 'White'], ['r', 'Random'], ['b', 'Black']];
const TIMES = [['', 'No clock'], ['1+0', '1 + 0'], ['3+2', '3 + 2'], ['5+0', '5 + 0'], ['10+0', '10 + 0'], ['15+10', '15 + 10'], ['30+0', '30 + 0']];
const THEMES = [['green', 'Green'], ['walnut', 'Walnut'], ['blue', 'Blue'], ['coral', 'Coral'], ['night', 'Night']];
const SETS = [['classic', 'Classic'], ['wood', 'Wood'], ['flat', 'Flat'], ['letters', 'Letters']];
const TONES = [['wood', 'Wood'], ['soft', 'Soft'], ['arcade', 'Arcade']];

// ---------- State. `game` and `prefs` are plain JSON and are what gets saved. ----------
let prefs = { mode: 'bot', level: 2, side: 'w', time: '10+0', board: 'green', dots: true, rate: true, sound: true, eval: false, variant: '', rated: true, coach: false, blind: false, ease: '3', pieces: 'classic', tones: 'wood', record: {} };
let game, line; // line[i] = the position after i moves: { fen, san, uci, check }
let live;       // Position at the end of the line
let view = 0, flipped = false, selected = -1, targets = [], cursor = square('e2');
let turnStart = 0, token = 0, thinking = false, hintMove = null, arrows = [], evals = {}, tab = 'New';
let premoves = [], epoch = 0; // premoves: queued [from, to] pairs; epoch changes whenever the line is replaced

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch {} };
let trainer = null, parked = null; // a running exercise (train.js), and the game it interrupted
const posAt = fen => new Position(fen, game.variant);
const freeze = () => ({ ...game, left: game.left.map((_, c) => remaining(c)) });
const state = () => ({ game: parked || freeze(), prefs, flipped, tab });

function newGame(over = {}) {
  const [base, inc] = prefs.mode === 'analysis' || !prefs.time ? [0, 0] : prefs.time.split('+').map(Number);
  trainer = parked = null;
  const climb = prefs.mode === 'ladder' && !over.mode, variant = over.variant ?? (climb ? '' : prefs.variant);
  const side = prefs.side === 'r' ? 'wb'[Math.random() * 2 | 0] : prefs.side;
  const level = climb ? LADDER[nextRung()] : prefs.level;
  setGame({ mode: climb ? 'bot' : prefs.mode, level, ease: climb ? null : easeFor(level), ladder: climb, variant, rated: (climb || prefs.mode === 'bot') && !variant && prefs.rated && !prefs.eval && !prefs.coach, human: side, base: base * 60000, inc: inc * 1000, fen: variant === '960' ? Chess.start960(Math.random() * 960 | 0) : START, moves: [], left: [base * 60000, base * 60000], clocks: [], result: null, review: false, rates: [], ...over });
  flipped = !free() && game.human === 'b';
  chat = ''; talk('start'); render(); save(); botTurn();
}
// Player bots comment now and then; the words are ours, not the players'.
let chat = '';
function talk(kind) {
  const lines = game.mode === 'bot' && BOTS[game.level].chat?.[kind];
  if (lines) chat = lines[Math.random() * lines.length | 0];
}

function setGame(g) {
  cancelWork();
  game = g; game.variant ||= ''; live = new Position(g.fen, game.variant); line = [{ fen: g.fen, check: live.inCheck() }];
  for (const u of g.moves) step(u);
  game.rates = (g.rates || []).slice(0, g.moves.length); game.review = g.review === true;
  epoch++; judge.stop(); judging = false; $('coach').hidden = true; coaching = false;
  view = line.length - 1; deselect(); arrows = []; hintMove = null; evals = {};
  turnStart = performance.now(); lastFlag = false; $('over').hidden = true; $('promo').hidden = true;
}
function step(u) {
  const m = live.find(u), san = live.san(m);
  const capture = !!(m & Chess.CAPTURE);
  live.make(m);
  line.push({ fen: live.fen(), san, uci: u, check: live.inCheck(), capture });
}

const turn = () => live.side;
const free = () => game.mode === 'local' || game.mode === 'analysis'; // one person moves both sides
const versus = () => game.mode === 'bot' || game.mode === 'online';
const human = c => free() || 'wb'[c] === game.human;
const over = () => !!game.result;
const atEnd = () => view === line.length - 1;
const clockRuns = () => game.base && !over() && game.moves.length > 0;
const remaining = c => game.left[c] - (clockRuns() && turn() === c ? performance.now() - turnStart : 0);

// ---------- Engine workers: one to play, one to analyse. ----------
class Brain {
  constructor() { this.jobs = new Map(); this.id = 0; }
  ask(job) {
    return new Promise(done => {
      const id = ++this.id;
      if (!this.worker && !this.local) {
        try {
          const src = `const E=(${createEngine})((${createChess})());onmessage=e=>postMessage({id:e.data.id,...E.handle(e.data)})`;
          this.worker = new Worker(this.url ??= URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
          this.worker.onmessage = e => { const f = this.jobs.get(e.data.id); this.jobs.delete(e.data.id); f?.(e.data); };
          this.worker.onerror = () => { // no workers here: think on the page instead
            const waiting = [...this.jobs]; this.stop(); this.local = createEngine(createChess());
            for (const [, f] of waiting) f(this.local.handle(f.job));
          };
        } catch { this.local = createEngine(createChess()); }
      }
      if (this.local) { const at = this.epoch; setTimeout(() => at === this.epoch && done(this.local.handle(job)), 30); return; }
      done.job = job; this.jobs.set(id, done); this.worker.postMessage({ id, ...job });
    });
  }
  stop() { this.epoch = (this.epoch || 0) + 1; this.worker?.terminate(); this.worker = null; this.jobs.clear(); }
}
const player = new Brain(), analyst = new Brain(), judge = new Brain();
function cancelWork() { token++; thinking = false; premoves = []; evalBusy = false; player.stop(); if (analyst.jobs.size) analyst.stop(); }
const jobAt = i => ({ fen: line[0].fen, variant: game.variant, moves: game.moves.slice(0, i) });

async function botTurn() {
  if (game.mode !== 'bot' || over() || human(turn()) || thinking) return;
  thinking = true;
  const mine = token, began = performance.now();
  const ms = game.base ? Math.max(40, Math.min(remaining(turn()) / 30, 1600)) : Infinity;
  const { move } = await player.ask({ kind: 'play', level: game.level, ease: game.ease, ms, ...jobAt(line.length - 1) });
  const wait = game.base && remaining(turn()) < 20000 ? 100 : BOTS[game.level].name === 'Hikaru bot' ? 250 : 500;
  await new Promise(r => setTimeout(r, wait - (performance.now() - began)));
  if (mine !== token) return;
  thinking = false;
  if (!over()) play(move);
}

// ---------- Playing moves ----------
function play(u) {
  const c = turn();
  if (clockRuns()) {
    const t = remaining(c);
    if (t <= 0 && game.mode !== 'online') return flagFall(c);
    game.left[c] = t + game.inc;
  }
  if (game.mode === 'analysis' && !atEnd()) { game.moves.length = view; const at = view; setGame(game); view = at; }
  const follow = atEnd(), held = selected, waiting = premoves;
  premoves = human(c) ? waiting : [];
  game.moves.push(u); game.clocks.push([...game.left]); game.review = false;
  step(u); turnStart = performance.now(); arrows = []; hintMove = null;
  if (follow || human(c)) view = line.length - 1;
  deselect();
  const last = line.at(-1), end = game.mode === 'bot' || game.mode === 'local' ? live.outcome() : null; // the server ends online games
  sound(last.check ? 'check' : last.capture ? 'capture' : 'move');
  if (!human(c) && last.check) talk('check'); else if (last.capture && !end) talk(human(c) ? 'lost' : 'capture');
  if (tab === 'New') show('Game');
  if (end) finish(end); else {
    render(); save();
    // The computer has replied: play the premove if it is legal now, or keep hold of a piece picked up meanwhile.
    const next = !human(c) && waiting[0], ready = next && live.legal().filter(m => Chess.from(m) === next[0] && Chess.to(m) === next[1]);
    if (ready?.length) {
      const mine = token, n = line.length;
      premoves = waiting;
      setTimeout(() => {
        if (mine !== token || n !== line.length || over() || premoves !== waiting) return;
        premoves = waiting.slice(1); commit(Chess.uci(ready[0])); // queen first
      }, 120);
    }
    if (held >= 0 && atEnd() && own(held)) { select(held); render(); }
    botTurn();
  }
  rateMoves();
}

function finish(result) {
  game.left = game.left.map((_, c) => Math.max(0, remaining(c)));
  cancelWork(); game.result = result; view = line.length - 1; deselect();
  let extra = '';
  if (versus() && result.score !== '*') {
    const how = result.score === '1/2-1/2' ? 1 : (result.score === '1-0') === (game.human === 'w') ? 0 : 2;
    talk(['lose', 'draw', 'win'][how]);
    extra = recordGame(how);
  }
  setTimeout(() => sound('end'), 250);
  render(); save(); rateMoves();
  $('overTitle').textContent = headline(); $('overText').textContent = [reason(), extra].filter(Boolean).join('. ');
  $('overReview').hidden = game.moves.length < 2;
  $('over').hidden = false;
}
const rival = () => game.mode === 'bot' ? BOTS[game.level].name : game.names?.[game.human === 'w' ? 1 : 0] || 'Opponent';
const headline = () => {
  const s = game.result.score;
  if (s === '*') return 'Game cancelled';
  if (s === '1/2-1/2') return 'Draw';
  if (versus()) return (s === '1-0') === (game.human === 'w') ? 'You won' : `${rival()} won`;
  return s === '1-0' ? 'White won' : 'Black won';
};
const reason = () => 'By ' + game.result.reason;

let lastFlag = false;
function flagFall(c) {
  game.left[c] = 0; turnStart = performance.now();
  // Running out of time only loses if the other side has something to mate with.
  const bare = ![...live.board].some(p => p && p >> 3 === (c ^ 1) && (p & 7) !== 6);
  finish(bare ? { score: '1/2-1/2', reason: 'time, against a bare king' } : { score: c ? '1-0' : '0-1', reason: 'time' });
}

function takeBack() {
  if (over() || !game.moves.length || game.mode === 'online' || trainer) return;
  unrate();
  // Against the computer, go back to the player's own previous turn.
  const n = game.mode !== 'bot' ? 1 : human(turn()) ? 2 : 1;
  if (game.moves.length < n) return;
  game.moves.length -= n; game.clocks.length -= n;
  game.left = [...(game.clocks.at(-1) || [game.base, game.base])];
  game.review = false; setGame(game); render(); save(); botTurn();
}

// ---------- Moving pieces by hand ----------
const canMove = () => $('promo').hidden && !over() && !coaching && (game.mode === 'analysis' || (atEnd() && (human(turn()) || versus())));
// While the opponent thinks, the player can queue moves.
const premoving = () => versus() && !over() && atEnd() && !human(turn());
const mover = () => premoving() ? turn() ^ 1 : shown.side;
let shown; // Position on the board, which may be an earlier one
function deselect() { selected = -1; targets = []; }
function select(s) { selected = s; targets = premoving() ? reach(s) : shown.legal().filter(m => Chess.from(m) === s); }
const own = s => shown.board[s] && shown.board[s] >> 3 === mover();
// Every square a piece could go to once the board changes, whatever stands in its way now.
function reach(s) {
  const type = shown.board[s] & 7, c = mover(), out = [], fwd = c ? -1 : 1;
  for (let t = 0; t < 128; t++) {
    if (t & 0x88 || t === s) continue;
    const dx = Math.abs((t & 7) - (s & 7)), up = (t >> 4) - (s >> 4), dy = Math.abs(up);
    const line = !dx || !dy, diagonal = dx === dy;
    const ok = type === 1 ? (up === fwd && dx < 2) || (up === 2 * fwd && !dx && s >> 4 === (c ? 6 : 1))
      : type === 2 ? dx * dy === 2 : type === 3 ? diagonal : type === 4 ? line : type === 5 ? line || diagonal
      : (dx < 2 && dy < 2) || (!dy && dx === 2 && s === (c ? 116 : 4) && shown.castling & (t > s ? 1 : 2) << c * 2);
    if (ok) out.push(s | t << 7);
  }
  return out;
}

function tryMove(t) {
  const options = targets.filter(m => Chess.to(m) === t);
  if (!options.length) return false;
  if (premoving()) { premoves.push([selected, t]); deselect(); render(); return true; }
  if (options.length > 1) { choosePromotion(options); return true; }
  propose(Chess.uci(options[0])); return true;
}
function choosePromotion(options) {
  const box = $('promo'), t = Chess.to(options[0]), [x, y] = place(t), c = shown.side;
  box.innerHTML = [5, 2, 4, 3].map(p => `<button data-p="${p}" aria-label="${WORDS[p]}">${pieceSvg(LETTERS[p + c * 8])}</button>`).join('');
  box.style.left = x * 12.5 + '%';
  box.style.top = y ? 'auto' : 0; box.style.bottom = y ? 0 : 'auto';
  box.hidden = false;
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    box.hidden = true; propose(Chess.uci(options.find(m => Chess.promo(m) === +b.dataset.p)));
  };
  box.firstChild.focus({ focusVisible: false });
}
const closePromo = () => { if (!$('promo').hidden) { $('promo').hidden = true; deselect(); render(); return true; } };

// A move chosen by hand. Exercises judge it themselves; the coach may question it first.
function propose(u) {
  deselect();
  if (trainer) { render(); return trainer.move(u); }
  if (prefs.coach && (game.mode === 'bot' || game.mode === 'local')) return consult(u);
  commit(u);
}
function commit(u) { const id = game.mode === 'online' && game.id; play(u); if (id) sendMove(id, u); }

let coaching = false;
async function consult(u) {
  const mine = token, n = line.length, i = n - 1;
  coaching = true; render();
  const facts = await analyst.ask({ kind: 'rate', move: u, ms: 150, ...jobAt(i) });
  if (mine !== token || n !== line.length) return;
  coaching = false;
  const r = classify(facts, { white: !turn() });
  if (!['mistake', 'blunder', 'miss'].includes(r.kind)) return commit(u);
  arrows = [[Chess.from(live.find(u)) & 0x88 ? Chess.to(live.find(u)) : Chess.from(live.find(u)), Chess.to(live.find(u))]];
  $('coachText').innerHTML = `<b>Wait. ${live.san(live.find(u))} ${explain(r)}</b>`;
  $('coach').hidden = false; coaching = true; render();
  $('coachGo').onclick = () => { $('coach').hidden = true; coaching = false; if (mine === token && !over()) commit(u); };
  $('coachBack').onclick = () => { $('coach').hidden = true; coaching = false; arrows = []; render(); };
}
// Why a rated move was bad, in a few words.
const explain = r => r.kind === 'miss' && r.why === 'position' ? 'lets a big chance go.'
  : r.why === 'mate' ? `lets your opponent force checkmate${r.reply ? `, starting with ${r.reply}` : ''}.`
  : r.why === 'hangs' ? `leaves a piece to be taken${r.reply ? `. Look at ${r.reply}` : ''}.`
  : `gives your opponent a much better position${r.reply ? ` after ${r.reply}` : ''}.`;

function activate(s) { // a tap, or Enter on a focused square
  if (!canMove()) return;
  if (selected >= 0 && tryMove(s)) return;
  if (s !== selected && own(s)) select(s); else { if (selected < 0) premoves = []; deselect(); }
  render();
}

const place = s => { const f = s & 7, r = s >> 4; return flipped ? [7 - f, r] : [f, 7 - r]; };
const at = e => {
  const r = $('squares').getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8);
  if (x < 0 || y < 0 || x > 7 || y > 7) return -1;
  return flipped ? y * 16 + 7 - x : (7 - y) * 16 + x;
};
let drag = null, arrowFrom = -1;
const board = $('squares');
board.addEventListener('pointerdown', e => {
  const s = at(e);
  if (closePromo()) return;
  if (e.button === 2) { if (premoves.length) { premoves = []; render(); } else arrowFrom = s; return; }
  if (e.button || s < 0) return;
  if (arrows.length) { arrows = []; drawArrows(); }
  if (!canMove()) return;
  if (own(s) && !(selected >= 0 && targets.some(m => Chess.to(m) === s))) {
    drag = { s, again: selected === s, id: e.pointerId, x: e.clientX, y: e.clientY, el: men.get(s)?.el };
    select(s); render();
    board.setPointerCapture(e.pointerId);
  } else activate(s);
});
board.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
  drag.moved = true;
  const r = board.getBoundingClientRect(), w = r.width / 8;
  drag.el.classList.add('drag');
  drag.el.style.transform = `translate(${e.clientX - r.left - w / 2}px,${e.clientY - r.top - w / 2}px)`;
  const over = at(e);
  for (const b of board.children) b.classList.toggle('over', +b.dataset.s === over);
});
const drop = e => {
  if (e.button === 2 && arrowFrom >= 0) {
    const t = at(e), key = arrowFrom + '-' + t;
    if (t >= 0) { const i = arrows.findIndex(a => a.join('-') === key); i < 0 ? arrows.push([arrowFrom, t]) : arrows.splice(i, 1); drawArrows(); }
    arrowFrom = -1; return;
  }
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  d.el.classList.remove('drag');
  for (const b of board.children) b.classList.remove('over');
  if (d.moved) {
    const t = e.type === 'pointerup' ? at(e) : -1;
    // The game may have ended or moved on (a lost clock, say) while the piece was held.
    if (selected === d.s && t >= 0 && canMove() && tryMove(t)) return;
  } else if (d.again) deselect();
  render();
};
board.addEventListener('pointerup', drop);
board.addEventListener('pointercancel', drop);
board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('click', e => { if (!e.detail) activate(+e.target.closest('button').dataset.s); });
board.addEventListener('focusin', e => { cursor = +e.target.dataset.s; });
board.addEventListener('keydown', e => {
  const d = { ArrowUp: 16, ArrowDown: -16, ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!d) return;
  e.preventDefault(); e.stopPropagation();
  const next = cursor + (flipped ? -d : d);
  if (!(next & 0x88)) { cursor = next; render(); board.querySelector(`[data-s="${cursor}"]`).focus(); }
});

// ---------- Drawing ----------
const ends = u => u[1] === '@' ? [square(u.slice(2)), square(u.slice(2))] : [square(u), square(u.slice(2))];
const WORDS = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const men = new Map(); // square -> { code, el }

function drawBoard() {
  const cur = line[view], last = cur.uci && ends(cur.uci);
  shown = posAt(cur.fen);
  for (const [f, t] of premoves) { // show the board as it will be after the queued moves
    const b = shown.board, p = b[f], type = p & 7;
    if (type === 6 && Math.abs(t - f) === 2) { const rf = t > f ? t + 1 : t - 2; b[t > f ? t - 1 : t + 1] = b[rf]; b[rf] = 0; }
    b[f] = 0; b[t] = type === 1 && (t >> 4) % 7 === 0 ? p + 4 : p;
  }
  const checked = cur.check ? shown.kings[shown.side] : -1, mayMove = canMove();
  if (!board.children.length || board.dataset.flip !== String(flipped)) {
    board.dataset.flip = flipped;
    let html = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const s = flipped ? y * 16 + 7 - x : (7 - y) * 16 + x;
      html += `<button type="button" data-s="${s}">${x ? '' : `<span class="r">${(s >> 4) + 1}</span>`}${y < 7 ? '' : `<span class="f">${'abcdefgh'[s & 7]}</span>`}</button>`;
    }
    board.innerHTML = html;
  }
  for (const b of board.children) {
    const s = +b.dataset.s, p = shown.board[s], dot = targets.some(m => Chess.to(m) === s);
    b.className = [((s >> 4) + s) & 1 ? '' : 'dk', s === checked ? 'check' : s === selected ? 'sel' : premoves.some(p => p.includes(s)) ? 'pre' : last?.includes(s) ? 'last' : '',
      dot && prefs.dots ? (p ? 'dot cap' : 'dot') : '', mayMove && own(s) ? 'mine' : ''].join(' ');
    b.tabIndex = s === cursor ? 0 : -1;
    b.setAttribute('aria-label', name(s) + (p ? `, ${p >> 3 ? 'black' : 'white'} ${WORDS[p & 7]}` : '') + (s === selected ? ', selected' : dot ? ', legal move' : ''));
  }
  // Reuse piece elements between positions so that moves slide.
  const need = [];
  const spare = [];
  for (const [s, m] of men) if (LETTERS[shown.board[s]] !== m.code) { spare.push([s, m]); men.delete(s); }
  for (let s = 0; s < 128; s++) if (!(s & 0x88) && shown.board[s] && !men.has(s)) need.push(s);
  for (const s of need) {
    const code = LETTERS[shown.board[s]];
    let i = spare.findIndex(([f, m]) => m.code === code && last && (f === last[0] || f === last[1]));
    if (i < 0) i = spare.findIndex(([, m]) => m.code === code);
    let m;
    if (i >= 0) m = spare.splice(i, 1)[0][1];
    else {
      const el = document.createElement('div');
      el.innerHTML = pieceSvg(code); $('pieces').append(el); m = { code, el };
    }
    men.set(s, m);
  }
  for (const [, m] of spare) m.el.remove();
  for (const [s, m] of men) if (!m.el.classList.contains('drag')) { const [x, y] = place(s); m.el.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  drawArrows();
}

function drawArrows() {
  const list = arrows.map(a => [...a, '#e08a1e']);
  const add = (u, colour) => u && list.push([...ends(u), colour]);
  if (hintMove && atEnd()) add(hintMove, '#1d6fb8');
  if (reviewed() && view) { const r = game.rates[view - 1]; if (r?.best && r.best !== line[view].uci) add(r.best, '#1d8a4e'); }
  $('arrows').innerHTML = list.map(([a, b, c]) => {
    const [x1, y1] = place(a).map(v => v + .5), [x2, y2] = place(b).map(v => v + .5);
    if (a === b) return `<circle cx="${x1}" cy="${y1}" r=".44" fill="none" stroke="${c}" stroke-width=".08"/>`;
    const n = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / n, dy = (y2 - y1) / n, hx = x2 - dx * .42, hy = y2 - dy * .42;
    return `<path d="M${x1 + dx * .3} ${y1 + dy * .3}L${hx} ${hy}" stroke="${c}" stroke-width=".17"/><path d="M${x2} ${y2}L${hx - dy * .24} ${hy + dx * .24}L${hx + dy * .24} ${hy - dx * .24}z" fill="${c}"/>`;
  }).join('');
}

const time = ms => {
  ms = Math.max(0, ms);
  if (ms < 20000) return `0:${(Math.floor(ms / 100) / 10).toFixed(1).padStart(4, '0')}`;
  const s = Math.ceil(ms / 1000);
  return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`;
};
function drawPlayers() {
  const real = posAt(line[view].fen), count = [0, 0].map(() => Array(7).fill(0));
  for (const p of real.board) if (p) count[p >> 3][p & 7]++;
  const worth = [0, 1, 3, 3, 5, 9, 0], total = count.map(a => a.reduce((n, v, i) => n + v * worth[i], 0));
  for (const id of ['top', 'bottom']) {
    const c = (id === 'top') === flipped ? 0 : 1, bot = !human(c);
    let who = game.names?.[c] || (c ? 'Black' : 'White'), tint = '', face = c ? 'p' : 'P';
    if (game.mode === 'bot') { who = bot ? `${BOTS[game.level].name} (${botElo(game.level, game.ease)})` : `You (${club.rating.value})`; if (bot) { tint = BOTS[game.level].tint; face = BOTS[game.level].face; if (c) face = face.toLowerCase(); } }
    // Net gains: what this side has captured beyond even trades.
    const net = [1, 2, 3, 4, 5].flatMap(t => Array(Math.max(0, count[c][t] - count[c ^ 1][t])).fill(LETTERS[t + (c ^ 1) * 8]));
    const lead = total[c] - total[c ^ 1];
    $(id).innerHTML = `<div class="face"${tint ? ` style="background:${tint}"` : ''}>${pieceSvg(face)}</div><div class="who"><b>${esc(who)}</b><div class="taken">${game.variant === 'zh' ? pocket(real, c) : ''}${game.variant === '3check' ? `Checks ${real.checks[c]} of 3 ` : ''}${game.variant === 'zh' ? '' : net.map(pieceSvg).join('')}${lead > 0 ? `<span>+${lead}</span>` : ''}</div></div>${game.base ? `<div class="clock" data-c="${c}" role="timer"></div>` : ''}`;
  }
  drawClocks();
}
const pocket = (p, c) => [1, 2, 3, 4, 5].map(t => p.pocket[c][t] ? `<button type="button" class="drop" data-c="${c}" data-t="${t}" aria-pressed="${selected === 8 + t && turn() === c}" aria-label="Drop a ${WORDS[t]}, ${p.pocket[c][t]} held">${pieceSvg(LETTERS[t + c * 8])}${p.pocket[c][t]}</button>` : '').join('');
let carrying = false;
for (const id of ['top', 'bottom']) {
  const pick = e => {
    const b = e.target.closest('.drop');
    if (!b || !canMove() || premoving() || +b.dataset.c !== shown.side) return false;
    select(8 + +b.dataset.t); render(); return true;
  };
  $(id).addEventListener('pointerdown', e => { carrying = pick(e); });
  $(id).addEventListener('click', e => { if (!e.detail) pick(e); });
}
addEventListener('pointerup', e => { if (carrying) { carrying = false; const s = at(e); if (s >= 0) activate(s); } });
function drawClocks() {
  for (const el of document.querySelectorAll('.clock')) {
    const c = +el.dataset.c, on = !over() && turn() === c;
    const t = atEnd() || !over() ? remaining(c) : (game.clocks[view - 1] || [game.base, game.base])[c];
    const text = time(t);
    if (el.textContent !== text) el.textContent = text;
    el.className = 'clock' + (on ? (t < 20000 && clockRuns() ? ' on low' : ' on') : '');
  }
}
setInterval(() => {
  if (!clockRuns()) return;
  const t = remaining(turn());
  if (t <= 0 && game.mode !== 'online') return flagFall(turn());
  if (t < 10000 && !lastFlag && human(turn())) { lastFlag = true; sound('check'); }
  drawClocks();
}, 100);

function drawMoves() {
  const first = posAt(line[0].fen), off = first.side, rows = [];
  for (let i = 1; i < line.length; i++) {
    const n = i - 1 + off, r = n >> 1, kind = (rating() || reviewed()) && game.rates[i - 1]?.kind;
    (rows[r] ||= ['', ''])[n & 1] = `<button type="button" data-i="${i}"${i === view ? ' aria-current="true"' : ''}>${line[i].san}${kind ? badge(kind) : ''}</button>`;
  }
  if (off && rows[0]) rows[0][0] = '<span>…</span>';
  const html = rows.map((r, i) => `<li><span>${first.full + i}.</span>${r.join('')}</li>`).join('');
  const box = $('moves');
  if (box._html !== html) {
    box.innerHTML = box._html = html;
    const cur = box.querySelector('[aria-current]');
    if (cur) { const a = cur.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 2; }
    else box.scrollTop = 0;
  }
}

function statusText() {
  if (trainer) return 'Training. See the Train tab';
  if (over()) return game.result.score === '*' ? headline() : `${headline()} by ${game.result.reason}`;
  const mated = live.outcome();
  if (game.mode === 'analysis') return mated && atEnd() ? mated.reason[0].toUpperCase() + mated.reason.slice(1) : `${shown.side ? 'Black' : 'White'} to move`;
  if (!atEnd()) return 'Looking back. Go to the latest move to play on';
  const who = game.mode === 'local' ? `${turn() ? 'Black' : 'White'} to move` : human(turn()) ? 'Your move' : `${rival()} is thinking`;
  return line.at(-1).check ? `Check. ${who}` : who;
}

function render() {
  drawBoard(); drawPlayers(); drawMoves();
  $('pieces').classList.toggle('blind', prefs.blind && !over());
  $('chat').hidden = !chat || game.mode !== 'bot'; if ($('chat').textContent !== chat) $('chat').textContent = chat;
  const status = statusText();
  if ($('status').textContent !== status) $('status').textContent = status;
  $('opening').textContent = note || (game.variant ? VARIANTS.find(v => v[0] === game.variant)[1] : line[0].fen === START ? openingName(line.slice(1, view + 1).map(p => p.san)) : 'From a set position');
  const playing = !over() && game.mode !== 'analysis' && !trainer, n = game.moves.length;
  $('hint').hidden = !playing || game.mode === 'online'; $('hint').disabled = !human(turn()) || !atEnd();
  $('undo').hidden = over() || !!trainer || game.mode === 'online'; $('undo').disabled = !n || (game.mode === 'bot' && human(turn()) && n < 2);
  $('draw').hidden = $('resign').hidden = !playing; $('draw').disabled = !n || !human(turn());
  if (armed && !playing) disarm();
  $('reviewBtn').hidden = playing || !!trainer || game.review || n < 2;
  $('again').hidden = playing || game.mode === 'online';
  $('again').textContent = game.mode === 'analysis' ? 'Clear board' : 'Play again';
  $('first').disabled = $('prev').disabled = !view;
  $('next').disabled = $('last').disabled = atEnd();
  drawVerdict(); drawReview(); drawEval();
}

// ---------- Evaluation ----------
const showEval = () => !trainer && (game.mode !== 'online' || over()) && (game.mode === 'analysis' || (over() ? game.review : prefs.eval));
const scoreText = cp => Math.abs(cp) > MATE - 200 ? (cp > 0 ? '' : '−') + 'M' + Math.ceil((MATE - Math.abs(cp)) / 2) : (cp > 0 ? '+' : cp < 0 ? '−' : '') + (Math.abs(cp) / 100).toFixed(1);
let evalBusy = false;
async function drawEval() {
  const on = showEval(), bar = $('evalbar'), box = $('engine');
  bar.hidden = !on; box.hidden = game.mode !== 'analysis' ;
  if (!on) return;
  const i = view, key = line[i].fen, r = game.rates[i - 1], got = evals[key] || (box.hidden && r ? { cp: r.cp } : null);
  if (got) {
    const cp = got.cp, up = chance(cp), text = scoreText(cp), b = bar.lastChild;
    bar.firstChild.style.height = up + '%';
    bar.classList.toggle('flip', flipped);
    b.textContent = text.replace(/^[+−]/, '');
    b.className = [(up >= 50) === flipped ? 'up' : '', up >= 50 ? '' : 'lt'].join(' ');
    bar.setAttribute('aria-label', `Evaluation ${text}`);
    if (!box.hidden) box.innerHTML = got.pv?.length ? `<b>${text}</b>${sanLine(i, got.pv)} <span>depth ${got.depth}</span>` : `<b>${text}</b><span>Game over in this position</span>`;
    return;
  }
  if (!box.hidden) box.innerHTML = '<span>Thinking…</span>';
  if (evalBusy) return;
  evalBusy = true;
  const mine = token, ans = await analyst.ask({ kind: 'think', ms: game.mode === 'analysis' ? 700 : 250, ...jobAt(i) });
  if (mine !== token) return;
  evalBusy = false; evals[key] = ans; drawEval();
}
function sanLine(i, pv) {
  const p = posAt(line[i].fen);
  return pv.map((u, k) => {
    const m = p.find(u); if (!m) return '';
    const text = (p.side ? (k ? '' : p.full + '… ') : p.full + '. ') + p.san(m);
    p.make(m); return text;
  }).join(' ');
}

// ---------- Move ratings and review ----------
// Rates moves in the background, the one on the board first. game.rates[i] belongs to move i.
// No engine help while an online game or an exercise is running.
const rating = () => prefs.rate && !trainer && (game.mode !== 'online' || over());
let judging = false;
async function rateMoves() {
  if (judging || !(rating() || game.review)) return;
  const todo = i => i >= 0 && i < game.moves.length && !game.rates[i], n = game.moves.length;
  const i = [view - 1, view - 2, n - 1, n - 2].find(todo) ?? game.moves.findIndex((_, k) => todo(k));
  if (i < 0) return;
  judging = true;
  const mine = epoch, facts = await judge.ask({ kind: 'rate', move: game.moves[i], ms: over() ? 130 : 200, ...jobAt(i) });
  if (mine !== epoch) return;
  judging = false;
  const white = !((i + (line[0].fen.split(' ')[1] === 'b')) & 1);
  const book = line[0].fen === START && !game.variant && i < 24 && inBook(line.slice(1, i + 2).map(p => p.san));
  game.rates[i] = classify(facts, { white, book, previous: game.rates[i - 1] });
  moveRated(i);
  render(); save(); rateMoves();
}
const rated = () => game.moves.filter((_, i) => game.rates[i]).length;
const reviewed = () => game.review && rated() === game.moves.length;
function review() {
  $('over').hidden = true; game.review = true; view = Math.min(1, line.length - 1);
  show('Game'); render(); save(); rateMoves();
}
// Where the piece moved by move i now stands. A Chess960 king castles onto its rook's square on paper only.
const landing = i => game.variant === '960' && line[i + 1].san.startsWith('O') ? name(posAt(line[i + 1].fen).kings[i & 1 ^ (line[0].fen.split(' ')[1] === 'b')]) : line[i + 1].uci.slice(2, 4);
function drawVerdict() {
  const box = $('verdict'), on = (rating() || reviewed()) && view > 0;
  box.hidden = !on;
  const rows = [], marks = [];
  if (on) for (const i of [view - 1, view - 2]) {
    if (i < 0) continue;
    const r = game.rates[i], v = line[i + 1].san;
    if (!r) { if (i === view - 1) rows.push(`<p><span>Rating ${v}…</span></p>`); continue; }
    let more = '';
    if (r.best !== line[i + 1].uci && r.loss >= 5 && r.kind !== 'book') { const p = posAt(line[i].fen); more = ` Better was <b>${p.san(p.find(r.best))}</b>.`; }
    rows.push(`<p>${badge(r.kind)}<span><b>${v}</b> ${KINDS[r.kind].say}${more}</span></p>`);
    // Badge the piece that moved, unless the next move landed on the same square.
    const t = landing(i);
    if (i === view - 1 || landing(view - 1) !== t) { const [x, y] = place(square(t)); marks.push(`<i style="left:${x * 12.5 + 8.3}%;top:${y * 12.5}%">${badge(r.kind)}</i>`); }
  }
  const html = rows.join('');
  if (box._html !== html) box.innerHTML = box._html = html;
  $('badges').innerHTML = marks.join('');
}
const accuracy = moves => moves.length ? moves.reduce((s, m) => s + Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * m.loss) - 3.1669)), 0) / moves.length : 100;
function drawReview() {
  const box = $('review'), n = game.moves.length;
  box.hidden = !game.review || !n;
  if (box.hidden) return;
  if (!reviewed()) {
    if (!box.querySelector('progress')) box.innerHTML = '<label>Checking every move<progress max="1" value="0"></progress></label>';
    box.querySelector('progress').value = rated() / n; return;
  }
  const r = game.rates;
  const card = white => {
    const mine = r.filter(m => m.white === white);
    const acc = accuracy(mine);
    const counts = Object.keys(KINDS).map(k => [k, mine.filter(m => m.kind === k).length]).filter(c => c[1]);
    return `<div class="${white ? 'w' : 'b'}">${white ? 'White' : 'Black'} accuracy<b>${acc.toFixed(1)}%</b><p>${counts.map(([k, c]) => `<span title="${k}">${badge(k)}${c}</span>`).join('')}</p></div>`;
  };
  const pts = [r[0].before, ...r.map(m => m.cp)].map((cp, i) => `${i / n * 100} ${100 - chance(cp)}`);
  box.innerHTML = `<div class="acc">${card(true)}${card(false)}</div><svg id="graph" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="White’s winning chances through the game"><path d="M0 100L${pts.join('L')}L100 100z"/><line class="z" x1="0" x2="100" y1="50" y2="50"/><line x1="${view / n * 100}" x2="${view / n * 100}" y1="0" y2="100"/></svg>`;
}
$('review').addEventListener('click', e => {
  const g = e.target.closest('#graph'); if (!g) return;
  const r = g.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * (line.length - 1)));
});

// ---------- Sound ----------
let audio;
function sound(kind) {
  if (!prefs.sound || !navigator.userActivation?.hasBeenActive) return;
  try {
    audio ||= new AudioContext(); audio.resume();
    const tone = { wood: ['triangle', 1, 1, 1], soft: ['sine', .7, 1.8, .7], arcade: ['square', 1.8, .8, .22] }[prefs.tones] || ['triangle', 1, 1, 1];
    const knock = (at, pitch, len, gain) => {
      pitch *= tone[1]; len *= tone[2];
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.type = tone[0]; o.frequency.setValueAtTime(pitch, t); o.frequency.exponentialRampToValueAtTime(pitch / 2, t + len);
      g.gain.setValueAtTime(gain * tone[3], t); g.gain.exponentialRampToValueAtTime(.001, t + len);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
    };
    if (kind === 'move') knock(0, 320, .07, .35);
    if (kind === 'capture') { knock(0, 420, .06, .4); knock(.05, 240, .08, .4); }
    if (kind === 'check') { knock(0, 660, .09, .3); knock(.09, 880, .12, .25); }
    if (kind === 'end') { knock(0, 520, .2, .3); knock(.16, 390, .35, .3); }
  } catch {}
}

// ---------- Panel ----------
let note = '', noteTimer;
const tell = text => { note = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note = ''; render(); }, 4000); render(); };
const TABS = ['New', 'Game', 'Train', 'You', 'Online', 'More'];
const onShow = {}; // redraws a tab when it opens
function show(t) {
  if (!TABS.includes(t)) t = 'New';
  tab = t;
  for (const n of TABS) {
    $('pane' + n).hidden = n !== t;
    $('tab' + n).setAttribute('aria-selected', n === t); $('tab' + n).tabIndex = n === t ? 0 : -1;
  }
  onShow[t]?.();
  if (t === 'Game' && game) { $('moves')._html = ''; drawMoves(); }
}
TABS.forEach((n, i, all) => {
  $('tab' + n).onclick = () => { show(n); save(); };
  $('tab' + n).onkeydown = e => {
    const d = { ArrowRight: 1, ArrowLeft: 5 }[e.key]; if (!d) return;
    e.stopPropagation(); const to = all[(i + d) % 6]; show(to); $('tab' + to).focus();
  };
});
const radios = (id, key, list, change) => {
  $(id).innerHTML = list.map(([v, t]) => `<label><input type="radio" id="${id}-${v || 'none'}" name="${id}" value="${v}"${String(prefs[key]) === String(v) ? ' checked' : ''}>${t}</label>`).join('');
  $(id).onchange = e => { prefs[key] = key === 'level' ? +e.target.value : e.target.value; change?.(); save(); };
};
function setup() {
  const climb = prefs.mode === 'ladder', bot = prefs.mode === 'bot';
  $('botField').hidden = !bot; $('ladderField').hidden = !climb; $('variantField').hidden = climb;
  $('sideField').hidden = $('ratedField').hidden = !bot && !climb;
  $('rules').textContent = RULES[prefs.variant] || '';
  $('setRated').disabled = !climb && !!prefs.variant;
  $('ratedNote').textContent = prefs.variant && !climb ? 'Variants are always casual.' : prefs.eval || prefs.coach ? 'Casual while the coach or the evaluation bar is on.' : 'Taking back a move or asking for a hint makes the game casual.';
  if (climb) drawLadder();
  $('timeField').hidden = prefs.mode === 'analysis';
  for (const el of document.querySelectorAll('#bots input,#stars input')) el.checked = +el.value === prefs.level;
  $('easeField').hidden = prefs.level < LEVELS || BOT_ELO[prefs.level] < 1000;
  $('botAbout').innerHTML = `<b>${BOTS[prefs.level].name}</b>${prefs.level < LEVELS ? `, level ${prefs.level + 1}` : ''}, rated about ${botElo(prefs.level, easeFor(prefs.level))}. ${BOTS[prefs.level].about}`;
  $('start').textContent = climb ? `Challenge ${BOTS[LADDER[nextRung()]].name}` : prefs.mode === 'analysis' ? 'Open board' : prefs.mode === 'bot' ? `Play ${BOTS[prefs.level].name}` : 'Play';
}
function controls() {
  radios('modes', 'mode', MODES, setup); radios('variants', 'variant', VARIANTS, setup); radios('eases', 'ease', EASES, setup); radios('sides', 'side', SIDES); radios('times', 'time', TIMES);
  const card = (b, i) => [i, `<i${b.tint ? ` style="background:${b.tint}"` : ''}>${pieceSvg(b.face)}</i>${i < LEVELS ? `<span class="sr">${b.name}, level </span>${i + 1}<small>${BOT_ELO[i]}</small>` : b.name.replace(' bot', '')}`];
  const cards = BOTS.map(card);
  radios('bots', 'level', cards.slice(0, LEVELS), setup); radios('stars', 'level', cards.slice(LEVELS), setup);
  const paint = () => {
    document.documentElement.dataset.board = prefs.board; document.documentElement.dataset.set = prefs.pieces;
    pieceStyle = prefs.pieces;
    if (!game) return;
    for (const [, m] of men) m.el.remove();
    men.clear(); render();
  };
  radios('sets', 'pieces', SETS, paint); radios('tones', 'tones', TONES, () => sound('capture'));
  radios('themes', 'board', THEMES, paint); paint(); setup();
  for (const [id, key] of [['setDots', 'dots'], ['setRate', 'rate'], ['setSound', 'sound'], ['setEval', 'eval'], ['setCoach', 'coach'], ['setBlind', 'blind'], ['setRated', 'rated']]) {
    $(id).checked = prefs[key]; $(id).onchange = e => { prefs[key] = e.target.checked; if ((key === 'eval' || key === 'coach') && prefs[key]) unrate(); setup(); render(); save(); rateMoves(); };
  }
}
const go = i => { closePromo(); view = Math.max(0, Math.min(line.length - 1, i)); deselect(); $('over').hidden = true; render(); rateMoves(); };
$('first').onclick = () => go(0); $('prev').onclick = () => go(view - 1);
$('next').onclick = () => go(view + 1); $('last').onclick = () => go(line.length);
$('flip').onclick = () => { closePromo(); flipped = !flipped; render(); save(); };
$('moves').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!closePromo()) { $('over').hidden = true; premoves = []; deselect(); render(); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  const i = { ArrowLeft: view - 1, ArrowRight: view + 1, Home: 0, End: line.length }[e.key];
  if (i !== undefined) { e.preventDefault(); go(i); } else if (e.key === 'f') $('flip').click();
});
// A plain click: form submission is blocked in sandboxed previews.
$('start').onclick = () => { if (!mayLeave($('start'))) return; newGame(); show('Game'); save(); document.querySelector('.stage').scrollIntoView({ block: 'nearest' }); };
$('undo').onclick = takeBack;
$('hint').onclick = async () => {
  unrate();
  const mine = token, n = line.length; $('hint').disabled = true;
  const { move } = await analyst.ask({ kind: 'think', ms: 600, ...jobAt(n - 1) });
  if (mine === token && n === line.length && !over()) { hintMove = move; render(); }
};
$('draw').onclick = async () => {
  if (game.mode === 'online') return act('draw');
  if (game.mode === 'local') return finish({ score: '1/2-1/2', reason: 'agreement' });
  if (BOTS[game.level].name === 'Magnus bot') return tell('Magnus bot wants to play on');
  const mine = token, n = line.length; $('draw').disabled = true;
  const { cp } = await analyst.ask({ kind: 'think', ms: 300, ...jobAt(n - 1) });
  if (mine !== token || n !== line.length || over()) return;
  const theirs = game.human === 'w' ? -cp : cp;
  // A bot takes the draw when it is worse, or when a long game is level.
  if (theirs < -80 || (game.moves.length > 60 && theirs < 30)) finish({ score: '1/2-1/2', reason: 'agreement' });
  else tell(`${BOTS[game.level].name} declines the draw`);
};
let armed = 0;
const disarm = () => { clearTimeout(armed); armed = 0; $('resign').textContent = 'Resign'; $('resign').classList.remove('main'); };
$('resign').onclick = () => { // the second press within three seconds confirms
  if (!armed) { armed = setTimeout(disarm, 3000); $('resign').textContent = 'Confirm resign'; $('resign').classList.add('main'); return; }
  disarm();
  if (game.mode === 'online') return act('resign');
  const loser = game.mode === 'bot' ? game.human : 'wb'[turn()];
  finish({ score: loser === 'w' ? '0-1' : '1-0', reason: 'resignation' });
};
$('overReview').onclick = $('reviewBtn').onclick = review;
$('overClose').onclick = () => { $('over').hidden = true; };
$('overAgain').onclick = $('again').onclick = () => {
  const { mode, level, ease, human, base, inc, variant } = game;
  if (game.ladder) { prefs.mode = 'ladder'; controls(); return show('New'); }
  newGame({ mode, level, ease, human, base, inc, variant, rated: mode === 'bot' && !variant && prefs.rated && !prefs.eval && !prefs.coach, left: [base, base] }); show('Game'); save();
};

// ---------- PGN and FEN ----------
function toPgn() {
  const names = [0, 1].map(c =>  game.mode === 'bot' ? (human(c) ? 'You' : BOTS[game.level].name + ' (computer)') : game.names?.[c] || (c ? 'Black' : 'White'));
  const d = new Date(), date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('.');
  const score = game.result?.score || '*', tags = { Event: 'Club chess', Site: '?', Date: game.date || date, Round: '?', White: names[0], Black: names[1], Result: score };
  if (game.base) tags.TimeControl = `${game.base / 1000}+${game.inc / 1000}`;
  if (game.variant) tags.Variant = VARIANTS.find(v => v[0] === game.variant)[1];
  if (line[0].fen !== START) { tags.SetUp = '1'; tags.FEN = line[0].fen; }
  const p = posAt(line[0].fen);
  let n = p.full, side = p.side;
  const text = game.moves.map((_, i) => { const s = (side ? (i ? '' : n + '... ') : n + '. ') + line[i + 1].san; n += side; side ^= 1; return s; });
  const body = [...text, score].join(' ').replace(/(.{1,79})(\s|$)/g, '$1\n');
  return Object.entries(tags).map(([k, v]) => `[${k} "${String(v).replace(/[\\"]/g, '\\$&')}"]`).join('\n') + '\n\n' + body;
}
async function copy(text, what) {
  $('pgn').value = text;
  try { await navigator.clipboard.writeText(text); $('pgnNote').textContent = `${what} copied`; }
  catch { $('pgn').select(); $('pgnNote').textContent = `Copying is blocked here. The ${what} is selected above`; }
}
$('copyPgn').onclick = () => copy(toPgn(), 'PGN');
$('copyFen').onclick = () => copy(line[view].fen, 'FEN');
$('load').onclick = () => {
  const text = $('pgn').value.trim();
  if (!text) { $('pgnNote').textContent = 'Paste a PGN or FEN first'; return; }
  try {
    const isFen = /^[rnbqkp1-8]+(\/[rnbqkp1-8]+){7}/i.test(text);
    if (!mayLeave($('load'))) return;
    const { fen, tags, moves, variant = '' } = isFen ? { fen: new Position(text).fen(), tags: {}, moves: [] } : Chess.parsePgn(text);
    if (!isFen && !moves.length && !tags.FEN) throw new Error('No moves found');
    newGame({ mode: 'analysis', variant, rated: false, rates: [], base: 0, inc: 0, left: [0, 0], fen, moves, names: [tags.White || 'White', tags.Black || 'Black'] });
    $('pgnNote').textContent = ''; show('Game'); go(0); save();
  } catch (e) { $('pgnNote').textContent = `Could not load that. ${e.message}`; }
};
