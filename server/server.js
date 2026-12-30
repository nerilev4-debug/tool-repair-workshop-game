// The club server: serves the game and runs online play. No dependencies.
//   PORT=8000 DATA=./data/club.json node server/server.js
// Clients act through small JSON requests and listen on /api/stream, a long-lived reply with one JSON event per line.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const Chess = require('../js/chess.js')();

const TIMES = { '': [0, 0], '1+0': [60, 0], '3+2': [180, 2], '5+0': [300, 0], '10+0': [600, 0], '15+10': [900, 10], '30+0': [1800, 0] };
const VARIANTS = ['', '960', 'koth', '3check', 'zh'];
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-cache',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' blob:; worker-src blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};
const id = (bytes = 6) => crypto.randomBytes(bytes).toString('hex');
const hash = text => crypto.createHash('sha256').update(text).digest('hex');
const scrypt = (password, salt) => new Promise((ok, no) => crypto.scrypt(password, salt, 32, (e, key) => e ? no(e) : ok(key)));
class Refusal extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const need = (ok, message, status) => { if (!ok) throw new Refusal(message, status); };

function createApp({ dataFile = null, startLimit = 60000 } = {}) {
  // users: key -> { name, salt, pass, rating, games, won, drawn, lost, profile }; tokens: hash -> user key
  let db = { users: {}, tokens: {}, games: {}, cups: {} };
  if (dataFile && fs.existsSync(dataFile)) db = { ...db, ...JSON.parse(fs.readFileSync(dataFile, 'utf8')) };
  for (const k of ['users', 'tokens', 'games', 'cups']) db[k] = Object.assign(Object.create(null), db[k]);
  const seeks = new Map(), streams = new Map(), positions = new Map(), timers = new Map(), tries = new Map(), spoke = new Map(), lobbyTalk = [];

  let writing = null;
  const flush = () => {
    clearTimeout(writing); writing = null;
    if (!dataFile) return;
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    fs.writeFileSync(dataFile + '.tmp', JSON.stringify(db), { mode: 0o600 });
    fs.renameSync(dataFile + '.tmp', dataFile);
  };
  const save = () => { writing ||= setTimeout(() => { try { flush(); } catch (e) { console.error('Could not save', e); } }, 500); };

  // ---------- Talking to clients ----------
  const send = (key, event) => { for (const res of streams.get(key) || []) res.write(JSON.stringify(event) + '\n'); };
  const everyone = event => { for (const key of streams.keys()) send(key, event); };
  const face = key => ({ name: db.users[key].name, rating: db.users[key].rating });
  const lobby = () => ({
    type: 'lobby',
    online: [...streams.keys()].slice(0, 100).map(face),
    seeks: [...seeks.values()].filter(s => !s.hidden).map(s => ({ id: s.id, by: face(s.by), time: s.time, variant: s.variant, side: s.side })),
    leaders: Object.values(db.users).filter(u => u.games).sort((a, b) => b.rating - a.rating).slice(0, 20).map(({ name, rating, games }) => ({ name, rating, games })),
    cups: Object.values(db.cups).filter(c => Date.now() < c.ends + 3600e3).map(c => ({
      id: c.id, name: c.name, time: c.time, left: Math.max(0, c.ends - Date.now()),
      table: Object.entries(c.players).map(([k, p]) => ({ name: db.users[k].name, points: p.points, played: p.played, here: p.here })).sort((a, b) => b.points - a.points || a.played - b.played),
    })),
  });
  let lobbyTimer = null;
  const refresh = () => { lobbyTimer ||= setTimeout(() => { lobbyTimer = null; everyone(lobby()); }, 100); };

  // ---------- Games ----------
  const running = g => !g.result;
  const gameOf = key => Object.values(db.games).find(g => running(g) && g.players.includes(key));
  const position = g => {
    if (!positions.has(g.id)) { const p = new Chess.Position(g.fen, g.variant); for (const u of g.moves) p.make(p.find(u)); positions.set(g.id, p); }
    return positions.get(g.id);
  };
  const left = (g, c) => g.left[c] - (running(g) && g.base && g.moves.length && position(g).side === c ? Date.now() - g.at : 0);
  const show = g => {
    const players = g.players.map(face), clocks = [left(g, 0), left(g, 1)];
    g.players.forEach((key, c) => send(key, { type: 'game', id: g.id, side: 'wb'[c], players, fen: g.fen, variant: g.variant, moves: g.moves, base: g.base, inc: g.inc, left: clocks, result: g.result, offer: g.offer ?? null, change: g.change?.[c] ?? null }));
  };
  const arm = g => {
    clearTimeout(timers.get(g.id));
    if (!running(g)) return;
    const p = position(g);
    if (!g.moves.length) {
      if (g.base) timers.set(g.id, setTimeout(() => finish(g, g.cup ? { score: '0-1', reason: 'not starting' } : { score: '*', reason: 'not starting' }), Math.max(0, startLimit - (Date.now() - g.at))));
    } else if (g.base) timers.set(g.id, setTimeout(() => {
      if (left(g, p.side) > 0) return arm(g);
      const bare = ![...p.board].some(x => x && x >> 3 === (p.side ^ 1) && (x & 7) !== 6) && !p.pocket[p.side ^ 1].some(Boolean);
      g.left[p.side] = 0;
      finish(g, bare ? { score: '1/2-1/2', reason: 'time, against a bare king' } : { score: p.side ? '1-0' : '0-1', reason: 'time' });
    }, Math.max(0, left(g, p.side)) + 5));
  };
  function begin(white, black, time, variant, cup = null) {
    const [base, inc] = TIMES[time];
    for (const [k, s] of seeks) if (s.by === white || s.by === black) seeks.delete(k);
    const g = { id: id(), players: [white, black], base: base * 1000, inc: inc * 1000, left: [base * 1000, base * 1000], at: Date.now(), variant,
      fen: variant === '960' ? Chess.start960(crypto.randomInt(960)) : Chess.START, moves: [], result: null, cup };
    db.games[g.id] = g; arm(g); show(g); refresh(); save(); return g;
  }
  function finish(g, result) {
    if (!running(g)) return;
    g.left = [Math.max(0, left(g, 0)), Math.max(0, left(g, 1))];
    g.result = result; clearTimeout(timers.get(g.id)); timers.delete(g.id);
    if (result.score !== '*') {
      const score = result.score === '1-0' ? 1 : result.score === '0-1' ? 0 : .5, [w, b] = g.players.map(k => db.users[k]);
      const chance = 1 / (1 + 10 ** ((b.rating - w.rating) / 400));
      // One rating across all rules; new players move faster.
      const k = u => u.games < 20 ? 40 : 20, dw = Math.round(k(w) * (score - chance)), dbk = Math.round(k(b) * (chance - score));
      g.change = [dw, dbk];
      [[w, dw, score], [b, dbk, 1 - score]].forEach(([u, by, s]) => { u.rating = Math.max(100, u.rating + by); u.games++; u[s === 1 ? 'won' : s ? 'drawn' : 'lost']++; });
      const cup = db.cups[g.cup];
      if (cup && Date.now() < cup.ends + 1000) g.players.forEach((key, c) => { const p = cup.players[key]; p.played++; p.points += c ? 1 - score : score; p.last = g.players[c ^ 1]; });
    }
    if (result.reason === 'not starting' && g.cup && db.cups[g.cup]) db.cups[g.cup].players[g.players[0]].here = false;
    show(g); positions.delete(g.id); delete db.games[g.id]; save(); refresh();
    if (g.cup) setTimeout(() => pair(db.cups[g.cup]), 3000).unref();
  }

  // Tournaments run as arenas: whoever is free gets paired until time runs out.
  function pair(cup) {
    if (!cup || Date.now() > cup.ends) return;
    const free = Object.entries(cup.players).filter(([k, p]) => p.here && streams.has(k) && !gameOf(k)).sort((a, b) => b[1].points - a[1].points).map(([k]) => k);
    while (free.length > 1) {
      const a = free.shift(); let i = free.findIndex(k => cup.players[a].last !== k);
      if (i < 0) { if (free.length > 1 || Object.values(cup.players).filter(p => p.here).length > 2) break; i = 0; }
      const b = free.splice(i, 1)[0], flip = crypto.randomInt(2);
      begin(flip ? b : a, flip ? a : b, cup.time, '', cup.id);
    }
  }
  const pairing = setInterval(() => {
    for (const c of Object.values(db.cups)) if (Date.now() < c.ends) pair(c); else if (!c.closed) { c.closed = true; refresh(); save(); }
    for (const [k, t] of tries) if (Date.now() - t.at > 600e3) tries.delete(k);
  }, 5000);
  const beat = setInterval(() => everyone({ type: 'beat' }), 25000);
  for (const g of Object.values(db.games)) { if (g.base && g.moves.length) g.at = Date.now(); arm(g); } // after a restart nobody loses time for the outage

  // ---------- Requests ----------
  const signIn = key => { const token = id(32); db.tokens[hash(token)] = key; save(); return { token, me: account(key) }; };
  const account = key => { const { name, rating, games, won, drawn, lost } = db.users[key]; return { name, rating, games, won, drawn, lost }; };
  const limit = ip => { // password guesses: 20 in ten minutes per address
    const t = tries.get(ip); if (!t || Date.now() - t.at > 600e3) return void tries.set(ip, { at: Date.now(), n: 1 });
    need(++t.n <= 20, 'Too many attempts. Try again in ten minutes', 429);
  };
  const text = (v, max, what) => { need(typeof v === 'string' && v.trim() && v.length <= max, `${what} must be 1 to ${max} characters`); return v.trim(); };
  const mine = (key, gameId) => { const g = db.games[gameId]; need(g && g.players.includes(key), 'That game is not running', 404); return g; };
  const choose = (list, v, what) => { need(typeof v === 'string' && list.includes(v), `Unknown ${what}`); return v; };

  const open = {
    async register({ name, password }, ip) {
      limit(ip);
      need(typeof name === 'string' && /^[A-Za-z0-9_-]{3,20}$/.test(name), 'Names are 3 to 20 letters, digits, - or _');
      need(typeof password === 'string' && password.length >= 8 && password.length <= 200, 'Passwords need at least 8 characters');
      const key = name.toLowerCase(), salt = id(16), pass = (await scrypt(password, salt)).toString('hex');
      need(!db.users[key], 'That name is taken', 409);
      db.users[key] = { name, salt, pass, rating: 1200, games: 0, won: 0, drawn: 0, lost: 0, profile: null };
      return signIn(key);
    },
    async login({ name, password }, ip) {
      limit(ip);
      const user = db.users[String(name).toLowerCase()];
      const given = await scrypt(String(password).slice(0, 200), user?.salt || 'none');
      need(user && crypto.timingSafeEqual(given, Buffer.from(user.pass, 'hex')), 'Wrong name or password', 401);
      return signIn(user.name.toLowerCase());
    },
  };
  const closed = {
    logout(key, _, token) { delete db.tokens[hash(token)]; save(); },
    seek(key, { time = '', variant = '', side = 'r', hidden = false }) {
      choose(Object.keys(TIMES), time, 'clock'); choose(VARIANTS, variant, 'rules'); choose(['w', 'b', 'r'], side, 'side');
      need(!gameOf(key), 'Finish your game first');
      for (const [k, s] of seeks) if (s.by === key) seeks.delete(k);
      const s = { id: id(), by: key, time, variant, side, hidden: !!hidden }; seeks.set(s.id, s); refresh(); return { id: s.id };
    },
    unseek(key) { for (const [k, s] of seeks) if (s.by === key) seeks.delete(k); refresh(); },
    join(key, { id: seekId }) {
      const s = seeks.get(seekId);
      need(s && streams.has(s.by), 'That challenge is no longer open', 404); need(s.by !== key, 'That is your own challenge. Send the link to a friend');
      need(!gameOf(key), 'Finish your game first'); need(!gameOf(s.by), 'They have started another game');
      const theirs = s.side === 'r' ? crypto.randomInt(2) : +(s.side === 'b');
      begin(theirs ? key : s.by, theirs ? s.by : key, s.time, s.variant);
    },
    move(key, { id: gameId, move }) {
      const g = mine(key, gameId), p = position(g);
      need(running(g) && g.players[p.side] === key, 'It is not your turn');
      const m = typeof move === 'string' && p.find(move); need(m, 'That move is not legal');
      const c = p.side, rest = left(g, c);
      if (g.base && g.moves.length) { if (rest <= 0) return arm(g); g.left[c] = rest + g.inc; }
      p.make(m); g.moves.push(move); g.at = Date.now();
      if (g.offer !== undefined && g.offer !== c) delete g.offer; // moving on declines their offer
      const end = p.outcome();
      if (end) finish(g, end); else { arm(g); show(g); save(); }
    },
    act(key, { id: gameId, what }) {
      const g = mine(key, gameId), c = g.players.indexOf(key);
      if (what === 'resign') finish(g, g.moves.length < 2 && !g.cup ? { score: '*', reason: 'agreement' } : { score: c ? '1-0' : '0-1', reason: 'resignation' });
      else if (what === 'draw') {
        if (g.offer === (c ^ 1)) return finish(g, { score: '1/2-1/2', reason: 'agreement' });
        need(g.moves.length > 1, 'Play a move first'); g.offer = c; show(g);
      } else need(false, 'Unknown action');
    },
    say(key, { room, text: words }) {
      need(Date.now() - (spoke.get(key) || 0) > 700, 'Slow down a little', 429); spoke.set(key, Date.now());
      const event = { type: 'chat', room: 'lobby', from: db.users[key].name, text: text(words, 200, 'Messages') };
      if (room === 'lobby') { lobbyTalk.push(event); if (lobbyTalk.length > 50) lobbyTalk.shift(); return everyone(event); }
      const g = mine(key, room); for (const k of g.players) send(k, { ...event, room: g.id });
    },
    cup(key, { name, time, minutes }) {
      choose(Object.keys(TIMES).filter(Boolean), time, 'clock'); need([15, 30, 60, 120].includes(minutes), 'Unknown length');
      need(Object.values(db.cups).filter(c => Date.now() < c.ends).length < 20, 'There are enough tournaments running');
      need(!Object.values(db.cups).some(c => c.by === key && Date.now() < c.ends), 'You already have a tournament running');
      for (const c of Object.values(db.cups)) if (Date.now() > c.ends + 7 * 864e5) delete db.cups[c.id];
      const c = { id: id(), by: key, name: text(name, 40, 'Tournament names'), time, ends: Date.now() + minutes * 60e3, players: { [key]: { points: 0, played: 0, here: true } } };
      db.cups[c.id] = c; save(); refresh();
    },
    enter(key, { id: cupId, here }) {
      const c = db.cups[cupId]; need(c && Date.now() < c.ends, 'That tournament is over', 404);
      (c.players[key] ||= { points: 0, played: 0 }).here = !!here; save(); refresh(); setTimeout(() => pair(c), 1000).unref();
    },
    profile(key, { put }) {
      if (put !== undefined) { need(put && typeof put === 'object' && JSON.stringify(put).length < 400e3, 'That profile is too large', 413); db.users[key].profile = put; save(); return; }
      return { profile: db.users[key].profile };
    },
  };

  function stream(key, req, res) {
    need((streams.get(key)?.size || 0) < 5, 'Too many open tabs', 429);
    res.writeHead(200, { ...HEADERS, 'Content-Type': 'application/x-ndjson', 'X-Accel-Buffering': 'no' });
    if (!streams.has(key)) streams.set(key, new Set());
    streams.get(key).add(res);
    res.write(JSON.stringify({ type: 'hello', me: account(key), talk: lobbyTalk, playing: gameOf(key)?.id || null }) + '\n');
    res.write(JSON.stringify(lobby()) + '\n');
    const g = gameOf(key); if (g) show(g);
    refresh();
    req.on('close', () => {
      const set = streams.get(key); set.delete(res); if (set.size) return;
      streams.delete(key); for (const [k, s] of seeks) if (s.by === key) seeks.delete(k); refresh();
    });
  }
  const read = req => new Promise((ok, no) => {
    let size = 0; const parts = [];
    req.on('data', d => { if ((size += d.length) > 500e3) { no(new Refusal('Too large', 413)); req.destroy(); } else parts.push(d); });
    req.on('end', () => { try { const v = JSON.parse(Buffer.concat(parts) || '{}'); need(v && typeof v === 'object', 'Bad request'); ok(v); } catch { no(new Refusal('Bad request')); } });
    req.on('error', no);
  });

  const server = http.createServer(async (req, res) => {
    const reply = (status, body) => { if (res.headersSent) return; res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    try {
      const url = new URL(req.url, 'http://club').pathname, api = /^\/api\/(\w+)$/.exec(url)?.[1];
      if (!api) {
        const file = url === '/' ? 'index.html' : /^\/(index\.html|(css|js)\/[\w-]+\.(css|js))$/.exec(url)?.[1];
        need(file && req.method === 'GET' && fs.existsSync(path.join(ROOT, file)), 'Not found', 404);
        res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(file)] });
        return fs.createReadStream(path.join(ROOT, file)).pipe(res);
      }
      if (api === 'club') return reply(200, { club: true });
      need(req.method === 'POST', 'Use POST', 405);
      const body = await read(req);
      if (Object.hasOwn(open, api)) return reply(200, await open[api](body, req.socket.remoteAddress));
      const token = /^Bearer (\w+)$/.exec(req.headers.authorization || '')?.[1], key = token && db.tokens[hash(token)];
      need(key && db.users[key], 'Please sign in', 401);
      if (api === 'stream') return stream(key, req, res);
      need(Object.hasOwn(closed, api), 'Not found', 404);
      reply(200, closed[api](key, body, token) || {});
    } catch (e) {
      if (!(e instanceof Refusal)) console.error(e);
      reply(e.status || 500, { error: e instanceof Refusal ? e.message : 'Something went wrong on the server' });
    }
  });
  const stop = () => new Promise(done => {
    clearInterval(pairing); clearInterval(beat); clearTimeout(lobbyTimer); for (const t of timers.values()) clearTimeout(t);
    // Bank the time used so far, since the clock restarts with the server.
    for (const g of Object.values(db.games)) if (g.base && g.moves.length) { const c = position(g).side; g.left[c] = Math.max(1000, left(g, c)); g.at = Date.now(); }
    flush(); server.close(done); server.closeAllConnections();
  });
  return { server, stop, pair: () => Object.values(db.cups).forEach(pair) };
}

if (require.main === module) {
  const app = createApp({ dataFile: process.env.DATA || path.join(ROOT, 'data', 'club.json') }), port = +process.env.PORT || 8000;
  app.server.listen(port, () => console.log(`Club chess is open at http://localhost:${port}`));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.stop().then(() => process.exit()));
}
module.exports = createApp;
