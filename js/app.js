{
const Chess = createChess();
const { Position, START, LETTERS, name, square } = Chess;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const KEY = 'club-chess.v1', MATE = 30000;

const LEVELS = 10; // the first ten bots are the numbered levels, the rest are the player bots
const BOTS = [
  { name: 'Pip', face: 'P', about: 'Just learned the rules. Leaves pieces hanging all over the place.' },
  { name: 'Dot', face: 'P', about: 'Knows what the pieces are worth, most of the time.' },
  { name: 'Nell', face: 'N', about: 'Loves a capture, rarely checks what comes back.' },
  { name: 'Colt', face: 'N', about: 'Has started to look at your reply, but gets distracted.' },
  { name: 'Basil', face: 'B', about: 'Spots simple threats but misses two-move ideas.' },
  { name: 'Juno', face: 'B', about: 'Sees short tactics, with the odd careless move.' },
  { name: 'Rocco', face: 'R', about: 'Solid and careful. You will need a plan.' },
  { name: 'Iris', face: 'R', about: 'The engine playing on instinct. Seldom drops anything.' },
  { name: 'Regina', face: 'Q', about: 'Thinks for a third of a second, which is plenty.' },
  { name: 'Rex', face: 'K', about: 'Deep calculation. Expect to be punished for every slip.' },
  { name: 'Gotham bot', face: 'N', tint: '#2f6fa8', about: 'Teaches while it beats you. London and Vienna as White, Caro–Kann as Black. Plays around level 9.',
    chat: { start: ['Let’s get a lesson out of this one.', 'Develop, castle, then we talk.'], capture: ['And that piece is gone. Was it defended?', 'Always count attackers and defenders.'], lost: ['Good capture. I’m going to need a recap of that.', 'Okay, you saw it. Nice.'], check: ['Checks, captures, attacks. In that order.'], win: ['Go review that one. The lesson is in there.'], lose: ['You beat the teacher. Well played!'], draw: ['A draw. Nobody has to delete anything.'] } },
  { name: 'Magnus bot', face: 'K', tint: '#8793a0', about: 'Classical openings, the longest think of any bot, and it never agrees to a draw. The toughest opponent here.',
    chat: { start: ['Any opening is fine.', 'Let’s just play chess.'], capture: ['That helps.', 'A small edge is enough.'], lost: ['Hm. Interesting.', 'I can still play this.'], check: ['Check.'], win: ['The endgame was always coming.'], lose: ['Deserved. Again?'], draw: ['I would have played on.'] } },
  { name: 'Hikaru bot', face: 'Q', tint: '#b3402e', about: 'Moves almost at once. Offbeat b3 openings as White, King’s Indian and Najdorf as Black. Best met with a fast clock.',
    chat: { start: ['Quick one? Quick one.', 'Let’s go, fast hands.'], capture: ['Takes, takes, and I’m just up here.', 'That one’s free, thank you.'], lost: ['Okay, okay, still fine.', 'Wait, did I just give that away?'], check: ['Check, and the clock’s ticking.'], win: ['Good game. Run it back?'], lose: ['No way. Okay, next game.'], draw: ['Draw. Next!'] } },
  { name: 'Jynxzi bot', face: 'R', tint: '#6b4aa3', about: 'Loud, fearless and still learning. Brings the queen out early and takes anything it can. Plays around level 2 or 3.',
    chat: { start: ['I’ve been practising. You’re in trouble!', 'Queen’s coming out. Stop me!'], capture: ['GIVE ME THAT!', 'Free piece! Is it free? It’s free!'], lost: ['WHAT? Where did that come from?!', 'That was on purpose. Kind of.'], check: ['CHECK! CHECK! CHECK!'], win: ['I’M A CHESS GENIUS!'], lose: ['No! One more. ONE MORE!'], draw: ['A draw?! Who even won?'] } },
];
const MODES = [['bot', 'Computer'], ['local', 'Two players'], ['analysis', 'Analysis']];
const SIDES = [['w', 'White'], ['r', 'Random'], ['b', 'Black']];
const TIMES = [['', 'No clock'], ['1+0', '1 + 0'], ['3+2', '3 + 2'], ['5+0', '5 + 0'], ['10+0', '10 + 0'], ['15+10', '15 + 10'], ['30+0', '30 + 0']];
const THEMES = [['green', 'Green'], ['walnut', 'Walnut'], ['blue', 'Blue']];

// ---------- State. `game` and `prefs` are plain JSON and are what gets saved. ----------
let prefs = { mode: 'bot', level: 2, side: 'w', time: '10+0', board: 'green', dots: true, rate: true, sound: true, eval: false, record: {} };
let game, line; // line[i] = the position after i moves: { fen, san, uci, check }
let live;       // Position at the end of the line
let view = 0, flipped = false, selected = -1, targets = [], cursor = square('e2');
let turnStart = 0, token = 0, thinking = false, hintMove = null, arrows = [], evals = {}, tab = 'New';
let premove = null, epoch = 0; // premove: [from, to]; epoch changes whenever the line is replaced

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch {} };
const state = () => ({ game: { ...game, left: game.left.map((_, c) => remaining(c)) }, prefs, flipped, tab });

function newGame(over = {}) {
  const [base, inc] = prefs.mode === 'analysis' || !prefs.time ? [0, 0] : prefs.time.split('+').map(Number);
  const side = prefs.side === 'r' ? 'wb'[Math.random() * 2 | 0] : prefs.side;
  setGame({ mode: prefs.mode, level: prefs.level, human: side, base: base * 60000, inc: inc * 1000, fen: START, moves: [], left: [base * 60000, base * 60000], clocks: [], result: null, review: false, rates: [], ...over });
  flipped = game.mode === 'bot' && game.human === 'b';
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
  game = g; live = new Position(g.fen); line = [{ fen: g.fen, check: live.inCheck() }];
  for (const u of g.moves) step(u);
  game.rates = (g.rates || []).slice(0, g.moves.length); game.review = g.review === true;
  epoch++; judge.stop(); judging = false; premove = null;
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
const human = c => game.mode !== 'bot' || 'wb'[c] === game.human;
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
function cancelWork() { token++; thinking = false; premove = null; evalBusy = false; player.stop(); if (analyst.jobs.size) analyst.stop(); }
const jobAt = i => ({ fen: line[0].fen, moves: game.moves.slice(0, i) });

async function botTurn() {
  if (over() || human(turn()) || thinking) return;
  thinking = true;
  const mine = token, began = performance.now();
  const ms = game.base ? Math.max(40, Math.min(remaining(turn()) / 30, 1600)) : Infinity;
  const { move } = await player.ask({ kind: 'play', level: game.level, ms, ...jobAt(line.length - 1) });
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
    if (t <= 0) return flagFall(c);
    game.left[c] = t + game.inc;
  }
  if (game.mode === 'analysis' && !atEnd()) { game.moves.length = view; const at = view; setGame(game); view = at; }
  const follow = atEnd(), held = human(c) ? -1 : selected, waiting = premove;
  premove = null;
  game.moves.push(u); game.clocks.push([...game.left]); game.review = false;
  step(u); turnStart = performance.now(); arrows = []; hintMove = null;
  if (follow || human(c)) view = line.length - 1;
  deselect();
  const last = line.at(-1), end = game.mode === 'analysis' ? null : live.outcome();
  sound(last.check ? 'check' : last.capture ? 'capture' : 'move');
  if (!human(c) && last.check) talk('check'); else if (last.capture && !end) talk(human(c) ? 'lost' : 'capture');
  if (tab === 'New') show('Game');
  if (end) finish(end); else {
    render(); save();
    // The computer has replied: play the premove if it is legal now, or keep hold of a piece picked up meanwhile.
    const ready = waiting && live.legal().filter(m => Chess.from(m) === waiting[0] && Chess.to(m) === waiting[1]);
    if (ready?.length) {
      const mine = token, n = line.length;
      setTimeout(() => { if (mine === token && n === line.length && !over()) play(Chess.uci(ready[0])); }, 120); // queen first
    } else if (held >= 0 && atEnd() && own(held)) { select(held); render(); }
    botTurn();
  }
  rateMoves();
}

function finish(result) {
  game.left = game.left.map((_, c) => Math.max(0, remaining(c)));
  cancelWork(); game.result = result; view = line.length - 1; deselect();
  if (game.mode === 'bot') {
    const r = prefs.record[game.level] ||= [0, 0, 0];
    const how = result.score === '1/2-1/2' ? 1 : (result.score === '1-0') === (game.human === 'w') ? 0 : 2;
    talk(['lose', 'draw', 'win'][how]);
    r[how]++;
  }
  setTimeout(() => sound('end'), 250);
  render(); save(); rateMoves();
  $('overTitle').textContent = headline(); $('overText').textContent = reason();
  $('overReview').hidden = game.moves.length < 2;
  $('over').hidden = false;
}
const headline = () => {
  const s = game.result.score;
  if (s === '1/2-1/2') return 'Draw';
  if (game.mode === 'bot') return (s === '1-0') === (game.human === 'w') ? 'You won' : `${BOTS[game.level].name} won`;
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
  if (over() || !game.moves.length) return;
  // Against the computer, go back to the player's own previous turn.
  const n = game.mode !== 'bot' ? 1 : human(turn()) ? 2 : 1;
  if (game.moves.length < n) return;
  game.moves.length -= n; game.clocks.length -= n;
  game.left = [...(game.clocks.at(-1) || [game.base, game.base])];
  game.review = false; setGame(game); render(); save(); botTurn();
}

// ---------- Moving pieces by hand ----------
const canMove = () => $('promo').hidden && !over() && (game.mode === 'analysis' || atEnd());
// While the computer thinks, the player can queue one move.
const premoving = () => game.mode === 'bot' && !over() && atEnd() && !human(turn());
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
  if (premoving()) { premove = [selected, t]; deselect(); render(); return true; }
  if (options.length > 1) { choosePromotion(options); return true; }
  play(Chess.uci(options[0])); return true;
}
function choosePromotion(options) {
  const box = $('promo'), t = Chess.to(options[0]), [x, y] = place(t), c = shown.side;
  box.innerHTML = [5, 2, 4, 3].map(p => `<button data-p="${p}" aria-label="${WORDS[p]}">${pieceSvg(LETTERS[p + c * 8])}</button>`).join('');
  box.style.left = x * 12.5 + '%';
  box.style.top = y ? 'auto' : 0; box.style.bottom = y ? 0 : 'auto';
  box.hidden = false;
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    box.hidden = true; play(Chess.uci(options.find(m => Chess.promo(m) === +b.dataset.p)));
  };
  box.firstChild.focus({ focusVisible: false });
}
const closePromo = () => { if (!$('promo').hidden) { $('promo').hidden = true; deselect(); render(); return true; } };

function activate(s) { // a tap, or Enter on a focused square
  if (!canMove()) return;
  premove = null;
  if (selected >= 0 && tryMove(s)) return;
  if (s !== selected && own(s)) select(s); else deselect();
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
  if (e.button === 2) { if (premove) { premove = null; render(); } else arrowFrom = s; return; }
  if (e.button || s < 0) return;
  if (arrows.length) { arrows = []; drawArrows(); }
  if (!canMove()) return;
  premove = null;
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
const WORDS = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const men = new Map(); // square -> { code, el }

function drawBoard() {
  const cur = line[view], last = cur.uci && [square(cur.uci), square(cur.uci.slice(2))];
  shown = new Position(cur.fen);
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
    b.className = [((s >> 4) + s) & 1 ? '' : 'dk', s === checked ? 'check' : s === selected ? 'sel' : premove?.includes(s) ? 'pre' : last?.includes(s) ? 'last' : '',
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
  const add = (u, colour) => u && list.push([square(u), square(u.slice(2)), colour]);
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
  const count = [0, 0].map(() => Array(7).fill(0));
  for (const p of shown.board) if (p) count[p >> 3][p & 7]++;
  const worth = [0, 1, 3, 3, 5, 9, 0], total = count.map(a => a.reduce((n, v, i) => n + v * worth[i], 0));
  for (const id of ['top', 'bottom']) {
    const c = (id === 'top') === flipped ? 0 : 1, bot = !human(c);
    let who = c ? 'Black' : 'White', tint = '', face = c ? 'p' : 'P';
    if (game.mode === 'bot') { who = bot ? BOTS[game.level].name : 'You'; if (bot) { tint = BOTS[game.level].tint; face = BOTS[game.level].face; if (c) face = face.toLowerCase(); } }
    else if (game.names) who = game.names[c];
    // Net gains: what this side has captured beyond even trades.
    const net = [1, 2, 3, 4, 5].flatMap(t => Array(Math.max(0, count[c][t] - count[c ^ 1][t])).fill(LETTERS[t + (c ^ 1) * 8]));
    const lead = total[c] - total[c ^ 1];
    $(id).innerHTML = `<div class="face"${tint ? ` style="background:${tint}"` : ''}>${pieceSvg(face)}</div><div class="who"><b>${esc(who)}</b><div class="taken">${net.map(pieceSvg).join('')}${lead > 0 ? `<span>+${lead}</span>` : ''}</div></div>${game.base ? `<div class="clock" data-c="${c}" role="timer"></div>` : ''}`;
  }
  drawClocks();
}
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
  if (t <= 0) return flagFall(turn());
  if (t < 10000 && !lastFlag && human(turn())) { lastFlag = true; sound('check'); }
  drawClocks();
}, 100);

function drawMoves() {
  const first = new Position(line[0].fen), off = first.side, rows = [];
  for (let i = 1; i < line.length; i++) {
    const n = i - 1 + off, r = n >> 1, kind = (prefs.rate || reviewed()) && game.rates[i - 1]?.kind;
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
  if (over()) return `${headline()} by ${game.result.reason}`;
  const mated = live.outcome();
  if (game.mode === 'analysis') return mated && atEnd() ? mated.reason[0].toUpperCase() + mated.reason.slice(1) : `${shown.side ? 'Black' : 'White'} to move`;
  if (!atEnd()) return 'Looking back. Go to the latest move to play on';
  const who = game.mode === 'local' ? `${turn() ? 'Black' : 'White'} to move` : human(turn()) ? 'Your move' : `${BOTS[game.level].name} is thinking`;
  return line.at(-1).check ? `Check. ${who}` : who;
}

function render() {
  drawBoard(); drawPlayers(); drawMoves();
  $('chat').hidden = !chat || game.mode !== 'bot'; if ($('chat').textContent !== chat) $('chat').textContent = chat;
  const status = statusText();
  if ($('status').textContent !== status) $('status').textContent = status;
  $('opening').textContent = note || (line[0].fen === START ? openingName(line.slice(1, view + 1).map(p => p.san)) : 'From a set position');
  const playing = !over() && game.mode !== 'analysis', n = game.moves.length;
  $('hint').hidden = !playing; $('hint').disabled = !human(turn()) || !atEnd();
  $('undo').hidden = over(); $('undo').disabled = !n || (game.mode === 'bot' && human(turn()) && n < 2);
  $('draw').hidden = $('resign').hidden = !playing; $('draw').disabled = !n || !human(turn());
  if (armed && !playing) disarm();
  $('reviewBtn').hidden = playing || game.review || n < 2;
  $('again').hidden = playing;
  $('again').textContent = game.mode === 'analysis' ? 'Clear board' : 'Play again';
  $('first').disabled = $('prev').disabled = !view;
  $('next').disabled = $('last').disabled = atEnd();
  drawVerdict(); drawReview(); drawEval();
}

// ---------- Evaluation ----------
const showEval = () => game.mode === 'analysis' || (over() ? game.review : prefs.eval);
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
  const p = new Position(line[i].fen);
  return pv.map((u, k) => {
    const m = p.find(u); if (!m) return '';
    const text = (p.side ? (k ? '' : p.full + '… ') : p.full + '. ') + p.san(m);
    p.make(m); return text;
  }).join(' ');
}

// ---------- Move ratings and review ----------
// Rates moves in the background, the one on the board first. game.rates[i] belongs to move i.
let judging = false;
async function rateMoves() {
  if (judging || !(prefs.rate || game.review)) return;
  const todo = i => i >= 0 && i < game.moves.length && !game.rates[i], n = game.moves.length;
  const i = [view - 1, view - 2, n - 1, n - 2].find(todo) ?? game.moves.findIndex((_, k) => todo(k));
  if (i < 0) return;
  judging = true;
  const mine = epoch, facts = await judge.ask({ kind: 'rate', move: game.moves[i], ms: over() ? 130 : 200, ...jobAt(i) });
  if (mine !== epoch) return;
  judging = false;
  const white = !((i + (line[0].fen.split(' ')[1] === 'b')) & 1);
  const book = line[0].fen === START && i < 24 && inBook(line.slice(1, i + 2).map(p => p.san));
  game.rates[i] = classify(facts, { white, book, previous: game.rates[i - 1] });
  render(); save(); rateMoves();
}
const rated = () => game.moves.filter((_, i) => game.rates[i]).length;
const reviewed = () => game.review && rated() === game.moves.length;
function review() {
  $('over').hidden = true; game.review = true; view = Math.min(1, line.length - 1);
  show('Game'); render(); save(); rateMoves();
}
function drawVerdict() {
  const box = $('verdict'), on = (prefs.rate || reviewed()) && view > 0;
  box.hidden = !on;
  const rows = [], marks = [];
  if (on) for (const i of [view - 1, view - 2]) {
    if (i < 0) continue;
    const r = game.rates[i], v = line[i + 1].san;
    if (!r) { if (i === view - 1) rows.push(`<p><span>Rating ${v}…</span></p>`); continue; }
    let more = '';
    if (r.best !== line[i + 1].uci && r.loss >= 5 && r.kind !== 'book') { const p = new Position(line[i].fen); more = ` Better was <b>${p.san(p.find(r.best))}</b>.`; }
    rows.push(`<p>${badge(r.kind)}<span><b>${v}</b> ${KINDS[r.kind].say}${more}</span></p>`);
    // Badge the piece that moved, unless the next move landed on the same square.
    const t = line[i + 1].uci.slice(2, 4);
    if (i === view - 1 || line[view].uci.slice(2, 4) !== t) { const [x, y] = place(square(t)); marks.push(`<i style="left:${x * 12.5 + 8.3}%;top:${y * 12.5}%">${badge(r.kind)}</i>`); }
  }
  const html = rows.join('');
  if (box._html !== html) box.innerHTML = box._html = html;
  $('badges').innerHTML = marks.join('');
}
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
    const acc = mine.length ? mine.reduce((s, m) => s + Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * m.loss) - 3.1669)), 0) / mine.length : 100;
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
    const knock = (at, pitch, len, gain) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.type = 'triangle'; o.frequency.setValueAtTime(pitch, t); o.frequency.exponentialRampToValueAtTime(pitch / 2, t + len);
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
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
function show(t) {
  tab = t;
  for (const n of ['New', 'Game', 'More']) {
    $('pane' + n).hidden = n !== t;
    $('tab' + n).setAttribute('aria-selected', n === t); $('tab' + n).tabIndex = n === t ? 0 : -1;
  }
  if (t === 'More') drawRecord();
  if (t === 'Game' && game) { $('moves')._html = ''; drawMoves(); }
}
['New', 'Game', 'More'].forEach((n, i, all) => {
  $('tab' + n).onclick = () => { show(n); save(); };
  $('tab' + n).onkeydown = e => {
    const d = { ArrowRight: 1, ArrowLeft: 2 }[e.key]; if (!d) return;
    e.stopPropagation(); const to = all[(i + d) % 3]; show(to); $('tab' + to).focus();
  };
});
const radios = (id, key, list, change) => {
  $(id).innerHTML = list.map(([v, t]) => `<label><input type="radio" id="${id}-${v || 'none'}" name="${id}" value="${v}"${String(prefs[key]) === String(v) ? ' checked' : ''}>${t}</label>`).join('');
  $(id).onchange = e => { prefs[key] = key === 'level' ? +e.target.value : e.target.value; change?.(); save(); };
};
function setup() {
  $('botField').hidden = $('sideField').hidden = prefs.mode !== 'bot';
  $('timeField').hidden = prefs.mode === 'analysis';
  for (const el of document.querySelectorAll('#bots input,#stars input')) el.checked = +el.value === prefs.level;
  $('botAbout').innerHTML = `<b>${BOTS[prefs.level].name}</b>${prefs.level < LEVELS ? `, level ${prefs.level + 1}` : ''}. ${BOTS[prefs.level].about}`;
  $('start').textContent = prefs.mode === 'analysis' ? 'Open board' : prefs.mode === 'bot' ? `Play ${BOTS[prefs.level].name}` : 'Play';
}
function controls() {
  radios('modes', 'mode', MODES, setup); radios('sides', 'side', SIDES); radios('times', 'time', TIMES);
  const card = (b, i) => [i, `<i${b.tint ? ` style="background:${b.tint}"` : ''}>${pieceSvg(b.face)}</i>${i < LEVELS ? `<span class="sr">${b.name}, level </span>${i + 1}` : b.name.replace(' bot', '')}`];
  const cards = BOTS.map(card);
  radios('bots', 'level', cards.slice(0, LEVELS), setup); radios('stars', 'level', cards.slice(LEVELS), setup);
  const paint = () => { document.documentElement.dataset.board = prefs.board; };
  radios('themes', 'board', THEMES, paint); paint(); setup();
  for (const [id, key] of [['setDots', 'dots'], ['setRate', 'rate'], ['setSound', 'sound'], ['setEval', 'eval']]) {
    $(id).checked = prefs[key]; $(id).onchange = e => { prefs[key] = e.target.checked; render(); save(); rateMoves(); };
  }
}
function drawRecord() {
  const rows = BOTS.flatMap((b, i) => prefs.record[i] ? [`<div><span>${b.name}</span><span>${prefs.record[i][0]} won, ${prefs.record[i][1]} drawn, ${prefs.record[i][2]} lost</span></div>`] : []);
  $('record').innerHTML = rows.join('') || 'No finished games yet. Results against each opponent are kept in this browser.';
}

const go = i => { closePromo(); view = Math.max(0, Math.min(line.length - 1, i)); deselect(); $('over').hidden = true; render(); rateMoves(); };
$('first').onclick = () => go(0); $('prev').onclick = () => go(view - 1);
$('next').onclick = () => go(view + 1); $('last').onclick = () => go(line.length);
$('flip').onclick = () => { closePromo(); flipped = !flipped; render(); save(); };
$('moves').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!closePromo()) { $('over').hidden = true; premove = null; deselect(); render(); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  const i = { ArrowLeft: view - 1, ArrowRight: view + 1, Home: 0, End: line.length }[e.key];
  if (i !== undefined) { e.preventDefault(); go(i); } else if (e.key === 'f') $('flip').click();
});
// A plain click: form submission is blocked in sandboxed previews.
$('start').onclick = () => { newGame(); show('Game'); save(); document.querySelector('.stage').scrollIntoView({ block: 'nearest' }); };
$('undo').onclick = takeBack;
$('hint').onclick = async () => {
  const mine = token, n = line.length; $('hint').disabled = true;
  const { move } = await analyst.ask({ kind: 'think', ms: 600, ...jobAt(n - 1) });
  if (mine === token && n === line.length && !over()) { hintMove = move; render(); }
};
$('draw').onclick = async () => {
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
  const loser = game.mode === 'bot' ? game.human : 'wb'[turn()];
  finish({ score: loser === 'w' ? '0-1' : '1-0', reason: 'resignation' });
};
$('overReview').onclick = $('reviewBtn').onclick = review;
$('overClose').onclick = () => { $('over').hidden = true; };
$('overAgain').onclick = $('again').onclick = () => {
  const { mode, level, human, base, inc } = game;
  newGame({ mode, level, human, base, inc, left: [base, base] }); show('Game'); save();
};

// ---------- PGN and FEN ----------
function toPgn() {
  const names = [0, 1].map(c => game.mode === 'bot' ? (human(c) ? 'You' : BOTS[game.level].name + ' (computer)') : game.names?.[c] || (c ? 'Black' : 'White'));
  const d = new Date(), date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('.');
  const score = game.result?.score || '*', tags = { Event: 'Club chess', Site: '?', Date: game.date || date, Round: '?', White: names[0], Black: names[1], Result: score };
  if (game.base) tags.TimeControl = `${game.base / 1000}+${game.inc / 1000}`;
  if (line[0].fen !== START) { tags.SetUp = '1'; tags.FEN = line[0].fen; }
  const p = new Position(line[0].fen);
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
    const { fen, tags, moves } = isFen ? { fen: new Position(text).fen(), tags: {}, moves: [] } : Chess.parsePgn(text);
    if (!isFen && !moves.length && !tags.FEN) throw new Error('No moves found');
    newGame({ mode: 'analysis', rates: [], base: 0, inc: 0, left: [0, 0], fen, moves, names: [tags.White || 'White', tags.Black || 'Black'] });
    $('pgnNote').textContent = ''; show('Game'); go(0); save();
  } catch (e) { $('pgnNote').textContent = `Could not load that. ${e.message}`; }
};

// ---------- Start, picking up any saved game ----------
function start(data) {
  let saved = data?.game ? data : null;
  try { saved ||= JSON.parse(localStorage.getItem(KEY)); } catch {}
  try {
    if (saved?.game) {
      prefs = { ...prefs, ...saved.prefs };
      controls(); show(saved.tab || 'New'); setGame(saved.game); flipped = !!saved.flipped;
      render(); botTurn(); rateMoves(); return;
    }
  } catch (e) { console.warn('Saved game ignored', e); }
  controls(); show('New'); newGame();
}
addEventListener('pagehide', () => game && save());
const hot = window.claude?.hot;
hot?.snapshot?.(state);
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
