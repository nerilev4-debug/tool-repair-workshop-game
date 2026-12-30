// Online play against the club server (server/server.js). Without one, the tab explains how to run it.
const TOKEN = 'club-chess.token';
let net = { up: false, token: null, me: null, lobby: null, talk: [], seek: null, problem: '' };
try { net.token = localStorage.getItem(TOKEN); } catch {}

async function api(path, body = {}) {
  const res = await fetch(`api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(net.token ? { Authorization: `Bearer ${net.token}` } : {}) }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) { if (res.status === 401 && net.me) signOut(); throw new Error(data.error); }
  return data;
}
const attempt = async f => { net.problem = ''; try { await f(); } catch (e) { net.problem = e.message; } drawOnline(); };

async function connect() {
  if (!/^http/.test(location.protocol)) return;
  try { net.up = (await (await fetch('api/club')).json()).club === true; } catch {}
  drawOnline();
  if (net.up && net.token) listen();
}
function setToken(token) { net.token = token; try { token ? localStorage.setItem(TOKEN, token) : localStorage.removeItem(TOKEN); } catch {} }
function signOut() { setToken(null); listening?.abort(); net = { ...net, me: null, lobby: null, talk: [], seek: null }; drawOnline(); }

// Follows the server's events, reconnecting whenever the line drops.
let listening = null;
async function listen() {
  listening?.abort();
  const mine = listening = new AbortController();
  for (let wait = 500; !mine.signal.aborted; wait = Math.min(wait * 2, 15000)) {
    try {
      const res = await fetch('api/stream', { method: 'POST', headers: { Authorization: `Bearer ${net.token}` }, body: '{}', signal: mine.signal });
      if (res.status === 401) return signOut();
      if (res.ok) {
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        for (let rest = ''; ;) {
          const { done, value } = await reader.read(); if (done) break;
          const lines = (rest + value).split('\n'); rest = lines.pop();
          for (const l of lines) { wait = 500; heard(JSON.parse(l)); }
        }
      }
    } catch (e) { if (mine.signal.aborted) return; console.warn('Connection lost', e); }
    net.lobby = null; drawOnline();
    await new Promise(r => setTimeout(r, wait));
  }
}
function heard(e) {
  if (e.type === 'hello') {
    net.me = e.me; net.talk = [...e.talk, ...net.talk.filter(t => t.room !== 'lobby')]; net.seek = null; sync(); drawOnline();
    // A game that ended while this page was away has no more events to send.
    if (game.mode === 'online' && !over() && e.playing !== game.id) finish({ score: '*', reason: 'ended while you were away' });
    const invite = /^#join-(\w+)$/.exec(location.hash)?.[1];
    if (invite) { history.replaceState(null, '', location.pathname); attempt(() => api('join', { id: invite })); show('Online'); }
  }
  if (e.type === 'lobby') { net.lobby = e; drawOnline(); }
  if (e.type === 'chat') { net.talk = [...net.talk, e].slice(-100); if (tab !== 'Online') $('tabOnline').classList.add('new'); drawTalk(); }
  if (e.type === 'game') adopt(e);
}

// Brings the board into line with the server's copy of the game.
function adopt(g) {
  const names = g.players.map(p => `${p.name} (${p.rating})`), same = game.mode === 'online' && game.id === g.id;
  if (!same) {
    if (g.result) return;
    if (staked()) { if (parked) { trainer = null; setGame(parked); parked = null; } game.rated = false; } // the online game takes over; nothing is lost
    clearInterval(clock); rush = null; trainer = parked = null; net.seek = null; chat = '';
    setGame({ mode: 'online', id: g.id, human: g.side, names, base: g.base, inc: g.inc, fen: g.fen, variant: g.variant, moves: [], left: g.left, clocks: [], result: null, rates: [] });
    flipped = g.side === 'b'; for (const u of g.moves) { game.moves.push(u); game.clocks.push([...g.left]); step(u); }
    view = line.length - 1; show('Game'); sound('end'); $('tabOnline').classList.remove('new');
  } else if (!g.moves.every((u, i) => game.moves[i] === undefined || game.moves[i] === u) || game.moves.length > g.moves.length + 1) {
    setGame({ ...game, moves: [...g.moves], clocks: g.moves.map(() => [...g.left]), left: g.left }); // out of step: start over from theirs
  } else {
    if (over()) return;
    for (const u of g.moves.slice(game.moves.length)) play(u);
  }
  if (game.moves.length === g.moves.length) { game.left = [...g.left]; turnStart = performance.now(); if (game.clocks.length) game.clocks[game.clocks.length - 1] = [...g.left]; }
  $('draw').textContent = g.offer === (g.side === 'w' ? 1 : 0) ? 'Accept draw' : 'Offer draw';
  if (g.offer === (g.side === 'w' ? 1 : 0) && !g.result) tell(`${g.players[g.side === 'w' ? 1 : 0].name} offers a draw`);
  if (g.result && !over()) {
    finish(g.result); $('draw').textContent = 'Offer draw';
    if (g.change !== null) { $('overText').textContent += `. Online rating ${g.players[g.side === 'w' ? 0 : 1].rating} (${g.change < 0 ? '−' : '+'}${Math.abs(g.change)})`; if (net.me) net.me.rating = g.players[g.side === 'w' ? 0 : 1].rating; }
    $('overAgain').hidden = true;
  } else render();
}
async function sendMove(id, move) {
  try { await api('move', { id, move }); }
  catch (e) { tell(e.message || 'Reconnecting'); if (game.id === id && !over()) listen(); } // the fresh stream carries the true position
}
const act = what => api('act', { id: game.id, what }).then(() => what === 'draw' && !over() && tell('Draw offered')).catch(e => tell(e.message));

// ---------- Copying your club data to your account ----------
let backing;
function backUp() {
  if (!net.me) return;
  clearTimeout(backing);
  backing = setTimeout(() => api('profile', { put: { club, record: prefs.record } }).catch(() => {}), 1500);
}
async function sync() {
  try {
    const { profile } = await api('profile');
    if (profile?.club && profile.club.changed > club.changed) {
      club = { ...club, ...profile.club }; prefs.record = profile.record || {};
      localStorage.setItem(CLUB_KEY, JSON.stringify(club)); setup(); render(); save(); if (tab === 'You') drawYou(); if (tab === 'Train') drawTrain();
    } else if (club.changed) backUp();
  } catch {}
}

// ---------- The Online tab ----------
const options = (list, chosen) => list.map(([v, t]) => `<option value="${v}"${v === chosen ? ' selected' : ''}>${t}</option>`).join('');
const label = list => v => list.find(x => x[0] === v)[1];
let onlineShape = '';
function drawOnline() {
  const box = $('paneOnline');
  if (tab !== 'Online') return;
  // Rebuild a form only when the kind of page changes, so typing is never lost.
  const shape = !net.up ? 'off' : !net.token ? 'door' : !net.me || !net.lobby ? 'wait' : 'in';
  if (shape !== onlineShape) {
    onlineShape = shape;
    box.innerHTML = {
      off: `<h2>Play friends online</h2><p>Online games, tournaments, chat and the leaderboard need the club server, and this copy of the game isn’t connected to one.</p><p>To start it, run <b>npm start</b> in the project folder, then open the address it prints. To play over the internet, put it on a web host and share that address.</p>`,
      door: `<h2>Join the club</h2><p class="soft">An account keeps your rating and games on every device.</p><form id="door"><label class="field">Name<input type="text" id="userName" autocomplete="username" maxlength="20"></label><label class="field">Password<input type="password" id="userPass" autocomplete="current-password"></label><p id="problem" role="alert"></p><div class="acts"><button class="main" name="login">Sign in</button><button name="register">Create account</button></div><small>There is no password reset, so keep yours somewhere safe.</small></form>`,
      wait: '<p>Connecting…</p>',
      in: `<p id="meLine"></p><p id="problem" role="alert"></p>
        <h2>New challenge</h2><div class="row"><label class="field">Clock<select id="seekTime">${options(TIMES, '10+0')}</select></label><label class="field">Rules<select id="seekVariant">${options(VARIANTS, '')}</select></label></div>
        <div class="acts"><button type="button" class="main" data-do="link">Invite a friend by link</button><button type="button" data-do="seek">Challenge anyone</button></div><div id="mySeek"></div>
        <h2>Open challenges</h2><ul class="rows" id="seeks"></ul>
        <h2 id="talkTitle">Chat</h2><div class="talk" id="talk" role="log"></div><form class="row" id="talkForm"><input type="text" id="talkText" maxlength="200" aria-label="Message" autocomplete="off"><button>Send</button></form>
        <h2>Tournaments</h2><div id="cups"></div>
        <details><summary>Start a tournament</summary><label class="field">Name<input type="text" id="cupName" maxlength="40"></label><div class="row"><label class="field">Clock<select id="cupTime">${options(TIMES.slice(1), '3+2')}</select></label><label class="field">Length<select id="cupLength">${options([['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 hour'], ['120', '2 hours']], '30')}</select></label></div><button type="button" data-do="cup">Start</button></details>
        <h2>Leaderboard</h2><ol class="rows" id="leaders"></ol><h2>Online now</h2><p id="here"></p><button type="button" class="quiet" data-do="out">Sign out</button>`,
    }[shape];
    drawTalk();
  }
  if ($('problem')) $('problem').textContent = net.problem;
  if (shape !== 'in') return;
  const l = net.lobby, me = net.me, clockName = v => v ? label(TIMES)(v) : 'No clock';
  $('meLine').innerHTML = `Signed in as <b>${esc(me.name)}</b>, online rating <b>${me.rating}</b>`;
  $('mySeek').innerHTML = net.seek ? `<p>${net.seek.link ? 'Send this link to your friend and keep this page open:' : 'Waiting for someone to accept. Keep this page open.'}</p>${net.seek.link ? `<div class="row"><input type="text" id="inviteLink" readonly value="${esc(net.seek.link)}" aria-label="Invite link"><button type="button" data-do="copyLink">Copy</button></div>` : ''}<button type="button" class="quiet" data-do="unseek">Cancel challenge</button>` : '';
  $('seeks').innerHTML = l.seeks.filter(s => s.by.name !== me.name).map(s => `<li><div><b>${esc(s.by.name)}</b> (${s.by.rating})<br><span>${clockName(s.time)}${s.variant ? `, ${label(VARIANTS)(s.variant)}` : ''}</span></div><button type="button" data-join="${s.id}">Play</button></li>`).join('') || '<li><span>None right now</span></li>';
  $('cups').innerHTML = l.cups.map(c => { const mine = c.table.find(p => p.name === me.name), on = c.left > 0;
    return `<div class="cup"><h3>${esc(c.name)}</h3><p class="soft">${clockName(c.time)}, ${on ? `${Math.ceil(c.left / 60000)} minutes left. Players are paired as soon as they are free` : 'finished'}</p><ol class="rows">${c.table.slice(0, 10).map(p => `<li><b>${esc(p.name)}</b><span>${p.points} from ${p.played}${p.here || !on ? '' : ', resting'}</span></li>`).join('')}</ol>${on ? `<button type="button" data-cup="${c.id}" data-here="${mine?.here ? '' : 1}">${mine?.here ? 'Take a break' : 'Join'}</button>` : ''}</div>`; }).join('') || '<p class="soft">None running</p>';
  $('leaders').innerHTML = l.leaders.map((p, i) => `<li><b>${i + 1}. ${esc(p.name)}</b><span>${p.rating}, ${p.games} game${p.games === 1 ? '' : 's'}</span></li>`).join('') || '<li><span>Nobody has finished a game yet</span></li>';
  $('here').textContent = l.online.map(p => p.name).join(', ');
}
const room = () => game.mode === 'online' && !over() ? game.id : 'lobby';
function drawTalk() {
  if (!$('talk')) return;
  const here = room(); $('talkTitle').textContent = here === 'lobby' ? 'Club chat' : 'Chat with your opponent';
  $('talk').innerHTML = net.talk.filter(t => t.room === here).map(t => `<div><b>${esc(t.from)}</b> ${esc(t.text)}</div>`).join('') || '<span class="soft">Say hello</span>';
  $('talk').scrollTop = 1e6;
}
onShow.Online = () => { $('tabOnline').classList.remove('new'); drawOnline(); drawTalk(); };
$('paneOnline').addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'door') attempt(async () => {
    const { token, me } = await api(e.submitter?.name || 'login', { name: $('userName').value.trim(), password: $('userPass').value });
    setToken(token); net.me = me; listen();
  });
  if (e.target.id === 'talkForm' && $('talkText').value.trim()) attempt(async () => { const text = $('talkText').value; await api('say', { room: room(), text }); $('talkText').value = ''; });
});
$('paneOnline').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.form) return;
  const { join, cup, here } = b.dataset;
  if (join) return attempt(() => api('join', { id: join }));
  if (cup) return attempt(() => api('enter', { id: cup, here: !!here }));
  const seek = hidden => attempt(async () => {
    const { id } = await api('seek', { time: $('seekTime').value, variant: $('seekVariant').value, hidden });
    net.seek = { id, link: hidden ? `${location.origin}${location.pathname}#join-${id}` : '' };
  });
  ({ link: () => seek(true), seek: () => seek(false), unseek: () => attempt(async () => { await api('unseek'); net.seek = null; }),
    cup: () => attempt(() => api('cup', { name: $('cupName').value, time: $('cupTime').value, minutes: +$('cupLength').value })),
    copyLink: async () => { try { await navigator.clipboard.writeText($('inviteLink').value); b.textContent = 'Copied'; } catch { $('inviteLink').select(); } },
    out: async () => { await api('logout').catch(() => {}); signOut(); } })[b.dataset.do]?.();
});
