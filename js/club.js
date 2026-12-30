// Your side of the club: rating, bot ladder, saved games and progress. Kept in this browser,
// and copied to the club server when signed in (online.js).
const CLUB_KEY = 'club-chess.club';
// Rough strengths: the bots played each other, and the middle ones played Stockfish at its 1320 Elo setting.
const BOT_ELO = [250, 400, 500, 600, 700, 800, 950, 1150, 1350, 1800, 2200, 2500, 2300, 600, 2350, 1750, 2450];
const easeFor = level => level >= 10 && BOT_ELO[level] > 1000 && prefs.ease !== '' ? +prefs.ease : null;
const botElo = (level, ease) => BOT_ELO[ease ?? level];
const LADDER = [0, 1, 2, 3, 13, 4, 5, 6, 7, 8, 15, 9, 10, 12, 14, 16, 11]; // weakest first, all at full strength
let club = { rating: { value: 800, games: 0, log: [800] }, ladder: 0, games: [], mistakes: [], puzzle: { value: 800, count: 0, done: [] }, rush: 0, drills: {}, changed: 0 };
try { club = { ...club, ...JSON.parse(localStorage.getItem(CLUB_KEY)) }; } catch {}
const keep = () => {
  club.changed = Date.now();
  try { localStorage.setItem(CLUB_KEY, JSON.stringify(club)); } catch {}
  backUp();
};
// Elo: the change after scoring 1, 0.5 or 0 against a rating. New players move faster.
const eloChange = (mine, theirs, score, games) => Math.round((games < 20 ? 40 : 20) * (score - 1 / (1 + 10 ** ((theirs - mine) / 400))));

const active = () => parked || game;
const staked = () => { const g = active(); return g.mode === 'bot' && g.rated && !g.result && g.moves.length > 1; };
let leaving = 0;
// Guards the running game: an online one must be finished, a rated one counts as resigned.
function mayLeave(button) {
  if (active().mode === 'online' && !active().result) { show('Game'); tell('Finish your online game first'); return false; }
  if (!staked()) return true;
  if (leaving !== button) {
    const text = button.textContent; leaving = button;
    button.textContent = 'This resigns your rated game. Press again';
    setTimeout(() => { if (leaving === button) { leaving = 0; button.textContent = text; } }, 3500);
    return false;
  }
  leaving = 0;
  if (parked) { trainer = null; setGame(parked); parked = null; }
  game.result = { score: game.human === 'w' ? '0-1' : '1-0', reason: 'resignation' };
  recordGame(2); return true;
}
function unrate() {
  if (game?.mode === 'bot' && game.rated && !over()) { game.rated = false; tell('This game is now casual'); }
}

// how: 0 won, 1 drawn, 2 lost. Returns a line for the result card.
function recordGame(how) {
  const lines = [], g = game;
  if (g.mode === 'bot') {
    (prefs.record[g.level] ||= [0, 0, 0])[how]++;
    if (g.rated && g.moves.length > 1) {
      const r = club.rating, by = Math.max(100 - r.value, eloChange(r.value, botElo(g.level, g.ease), [1, .5, 0][how], r.games));
      r.value += by; r.games++; r.log = [...r.log, r.value].slice(-200);
      lines.push(`Rating ${r.value} (${by < 0 ? '−' : '+'}${Math.abs(by)})`);
      if (g.ladder && !how && LADDER[club.ladder] === g.level) {
        club.ladder++;
        lines.push(LADDER[club.ladder] === undefined ? 'You finished the ladder!' : `${BOTS[LADDER[club.ladder]].name} is unlocked`);
      }
    } else lines.push('Casual game');
  }
  if (g.moves.length > 1) {
    g.saved = Date.now();
    club.games = [{ id: g.saved, how, mode: g.mode, level: g.level, ease: g.ease, names: g.names, human: g.human, fen: g.fen, variant: g.variant, moves: [...g.moves], result: g.result }, ...club.games].slice(0, 100);
    if (game.rates.filter(Boolean).length === game.moves.length) sumUp();
  }
  keep(); return lines.join('. ');
}
// A finished game with every move rated gets its accuracy and mistakes filed.
function sumUp() {
  const entry = club.games.find(x => x.id === game.saved);
  if (!entry) return;
  const mine = game.rates.filter(r => r.white === (game.human === 'w'));
  entry.acc = +accuracy(mine).toFixed(1);
  entry.bad = game.rates.flatMap((r, i) => r.white === (game.human === 'w') && ['mistake', 'blunder', 'miss'].includes(r.kind) ? [[r.why, i < 20 ? 0 : i < 60 ? 1 : 2]] : []);
}
// Called whenever a move gets its rating.
function moveRated(i) {
  if (!versus()) return;
  const r = game.rates[i], mine = r.white === (game.human === 'w'), bad = ['mistake', 'blunder', 'miss'].includes(r.kind);
  if (mine && i >= game.moves.length - 2 && !over()) { if (bad && r.kind !== 'mistake') talk('blunder'); else if (r.kind === 'brilliant' || r.kind === 'great') talk('brilliant'); }
  if (mine && bad && !game.variant && !club.mistakes.some(m => m.fen === line[i].fen)) {
    club.mistakes = [{ fen: line[i].fen, best: r.best, played: line[i + 1].san, against: rival() }, ...club.mistakes].slice(0, 150);
    keep();
  }
  if (game.saved && over() && game.rates.filter(Boolean).length === game.moves.length) { sumUp(); keep(); if (tab === 'You') drawYou(); }
}

// ---------- Ladder ----------
const nextRung = () => Math.min(club.ladder, LADDER.length - 1);
function drawLadder() {
  $('ladder').innerHTML = LADDER.map((b, i) => `<li class="${i < club.ladder ? 'won' : i === club.ladder ? 'now' : 'shut'}"><i${BOTS[b].tint ? ` style="background:${BOTS[b].tint}"` : ''}>${pieceSvg(BOTS[b].face)}</i><b>${BOTS[b].name}</b><span>${i < club.ladder ? 'Beaten' : i === club.ladder ? 'Up next' : 'Locked'}</span><span>${BOT_ELO[b]}</span></li>`).join('');
}

// ---------- The You tab ----------
function trend(values, label, fixed) {
  if (values.length < 2) return `<p class="soft">Play a few more games to see this graph.</p>`;
  const lo = fixed ? 0 : Math.min(...values) - 20, hi = fixed ? 100 : Math.max(...values) + 20;
  const pts = values.map((v, i) => [i / (values.length - 1) * 100, 100 - (v - lo) / (hi - lo) * 100].join(' '));
  return `<figure><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${label}, from ${values[0]} to ${values.at(-1)}"><path d="M${pts.join('L')}"/></svg><figcaption><span>Lowest ${Math.min(...values)}</span><span>Highest ${Math.max(...values)}</span><b>Latest ${values.at(-1)}</b></figcaption></figure>`;
}
const PATTERNS = { mate: 'walking into checkmate', hangs: 'leaving pieces to be taken', position: 'letting the position slip' }, PHASES = ['the opening', 'the middlegame', 'the endgame'];
function drawYou() {
  const top = list => { const n = {}; for (const x of list) n[x] = (n[x] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]; };
  const bad = club.games.flatMap(g => g.bad || []), why = top(bad.map(b => b[0])), when = top(bad.map(b => b[1]));
  const accs = club.games.filter(g => g.acc !== undefined).map(g => g.acc).reverse();
  const record = BOTS.flatMap((b, i) => prefs.record[i] ? [`<li><b>${b.name}</b><span>${prefs.record[i][0]} won, ${prefs.record[i][1]} drawn, ${prefs.record[i][2]} lost</span></li>`] : []);
  $('paneYou').innerHTML = `<p class="big"><b>${club.rating.value}</b> club rating</p><p class="soft">${club.rating.games} rated game${club.rating.games === 1 ? '' : 's'}. This is the club’s own scale, so it won’t match other sites.</p>
    ${trend(club.rating.log, 'Rating')}
    <h2>Accuracy</h2>${trend(accs, 'Accuracy', true)}
    <h2>What to work on</h2><p>${why ? `Your most common serious error is <b>${PATTERNS[why[0]]}</b> (${why[1]} of ${bad.length}). Most happen in <b>${PHASES[when[0]]}</b>.` : 'Finish some games and your most common mistakes will show up here.'}</p>
    <h2>Against the bots</h2><ul class="rows">${record.join('') || '<li>No finished games yet</li>'}</ul>
    <h2>Saved games</h2><ul class="rows games">${club.games.map(g => `<li><button type="button" data-id="${g.id}"><b>${['Won', 'Drew', 'Lost'][g.how]}</b> against ${esc(g.mode === 'bot' ? BOTS[g.level].name : g.names?.[g.human === 'w' ? 1 : 0] || 'opponent')}<span>${new Date(g.id).toLocaleDateString()}, ${Math.ceil(g.moves.length / 2)} moves${g.acc === undefined ? '' : `, ${g.acc}%`}</span></button></li>`).join('') || '<li>Your last 100 games are kept here</li>'}</ul>`;
}
onShow.You = drawYou;
$('paneYou').addEventListener('click', e => {
  const b = e.target.closest('[data-id]'), g = b && club.games.find(x => x.id === +b.dataset.id);
  if (!g || !mayLeave(b)) return;
  trainer = parked = null;
  setGame({ mode: g.mode, level: g.level, ease: g.ease, names: g.names, human: g.human, fen: g.fen, variant: g.variant, moves: [...g.moves], result: g.result, saved: g.id, base: 0, inc: 0, left: [0, 0], clocks: [], rates: [] });
  chat = ''; flipped = g.human === 'b'; review();
});
