const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const createApp = require('../server/server.js');
const dataFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'club-')), 'club.json');
const boot = async o => { const app = createApp({ dataFile, ...o }); await new Promise(r => app.server.listen(0, r)); app.url = `http://localhost:${app.server.address().port}`; return app; };
const post = async (app, p, body, token) => { const r = await fetch(`${app.url}/api/${p}`, { method: 'POST', body: JSON.stringify(body || {}), headers: token ? { Authorization: `Bearer ${token}` } : {} }); return { status: r.status, ...await r.json() }; };
function follow(app, token) {
  const events = [], stop = new AbortController(), waiting = [];
  const until = f => new Promise((ok, no) => { const check = () => { const e = events.findLast(f); if (e) { ok(e); return true; } }; if (!check()) { waiting.push(check); setTimeout(() => no(new Error('No such event: ' + f)), 6000).unref(); } });
  fetch(`${app.url}/api/stream`, { method: 'POST', body: '{}', headers: { Authorization: `Bearer ${token}` }, signal: stop.signal }).then(async r => {
    let rest = ''; for await (const c of r.body.pipeThrough(new TextDecoderStream())) { const l = (rest + c).split('\n'); rest = l.pop(); for (const x of l) events.push(JSON.parse(x)); for (let i = waiting.length; i--;) if (waiting[i]()) waiting.splice(i, 1); }
  }).catch(() => {});
  return { until, events, stop: () => stop.abort() };
}
test('online play from sign-up to rating', async () => {
  let app = await boot();
  const a = await post(app, 'register', { name: 'Ana', password: 'longenough1' }), b = await post(app, 'register', { name: 'Ben', password: 'longenough2' }), c = await post(app, 'register', { name: 'Cy_', password: 'longenough3' });
  assert.equal((await post(app, 'register', { name: 'ANA', password: 'longenough1' })).status, 409);
  assert.equal((await post(app, 'register', { name: '__proto__<', password: 'longenough1' })).status, 400);
  assert.equal((await post(app, 'login', { name: 'ana', password: 'wrong' })).status, 401);
  assert.equal((await post(app, 'login', { name: 'constructor', password: 'wrong' })).status, 401);
  assert.equal((await post(app, 'seek', {})).status, 401);
  assert.equal((await fetch(app.url + '/server/server.js')).status, 404);
  assert.equal((await fetch(app.url + '/data/club.json')).status, 404);
  assert.equal((await fetch(app.url + '/js/../package.json')).status, 404);
  const sa = follow(app, a.token), sb = follow(app, b.token);
  await sa.until(e => e.type === 'hello'); await sb.until(e => e.type === 'hello');
  const seek = await post(app, 'seek', { time: '5+0', side: 'w', hidden: true }, a.token);
  assert.equal((await post(app, 'join', { id: seek.id }, a.token)).status, 400);
  assert.equal((await post(app, 'join', { id: seek.id }, b.token)).status, 200);
  const g = await sa.until(e => e.type === 'game'); assert.equal(g.side, 'w');
  const mv = (who, move) => post(app, 'move', { id: g.id, move }, who.token);
  assert.equal((await mv(b, 'e7e5')).status, 400); assert.equal((await mv(a, 'e2e5')).status, 400); assert.equal((await mv(c, 'e2e4')).status, 404);
  await mv(a, 'f2f3'); await mv(b, 'e7e5');
  await post(app, 'say', { room: g.id, text: '<b>hi</b>' }, a.token); assert.equal((await sb.until(e => e.type === 'chat')).text, '<b>hi</b>');
  assert.equal((await post(app, 'say', { room: g.id, text: 'x' }, c.token)).status, 404);
  // A restart in the middle keeps the game, the accounts and the sign-ins.
  sa.stop(); sb.stop(); await app.stop(); app = await boot();
  const ta = follow(app, a.token), tb = follow(app, b.token);
  assert.deepEqual((await ta.until(e => e.type === 'game')).moves, ['f2f3', 'e7e5']);
  await mv(a, 'g2g4'); await mv(b, 'd8h4');
  const end = await tb.until(e => e.type === 'game' && e.result);
  assert.deepEqual(end.result, { score: '0-1', reason: 'checkmate' }); assert.equal(end.change, 20);
  assert.equal((await tb.until(e => e.type === 'lobby' && e.leaders.length)).leaders[0].name, 'Ben');
  await post(app, 'profile', { put: { club: { changed: 5 } } }, a.token); assert.equal((await post(app, 'profile', {}, a.token)).profile.club.changed, 5);
  // Tournament: two free players get paired and score.
  await post(app, 'cup', { name: 'Friday blitz', time: '3+2', minutes: 15 }, a.token);
  const cup = (await tb.until(e => e.type === 'lobby' && e.cups.length)).cups[0];
  await post(app, 'enter', { id: cup.id, here: true }, b.token);
  const h = await tb.until(e => e.type === 'game' && e.id !== g.id);
  await post(app, 'act', { id: h.id, what: 'resign' }, b.token);
  assert.equal((await tb.until(e => e.type === 'lobby' && e.cups[0]?.table[0].points)).cups[0].table[0].name, 'Ana');
  assert.ok(!fs.readFileSync(dataFile, 'utf8').includes('longenough1'));
  ta.stop(); tb.stop(); await app.stop();
});
test('a game nobody starts is cancelled, and draws need both players', async () => {
  const app = createApp({ startLimit: 300 }); await new Promise(r => app.server.listen(0, r)); app.url = `http://localhost:${app.server.address().port}`;
  const [a, b] = await Promise.all(['Ann', 'Bob'].map(name => post(app, 'register', { name, password: 'longenough' })));
  const sa = follow(app, a.token), sb = follow(app, b.token); await sa.until(e => e.type === 'hello'); await sb.until(e => e.type === 'hello');
  const start = async time => { const s = await post(app, 'seek', { time, side: 'w' }, a.token); await post(app, 'join', { id: s.id }, b.token); };
  await start('1+0'); const x = await sa.until(e => e.type === 'game' && e.result); assert.equal(x.result.score, '*');
  await start(''); const g = await sa.until(e => e.type === 'game' && e.id !== x.id);
  await post(app, 'move', { id: g.id, move: 'e2e4' }, a.token); await post(app, 'move', { id: g.id, move: 'e7e5' }, b.token);
  await post(app, 'act', { id: g.id, what: 'draw' }, a.token); assert.equal((await sb.until(e => e.offer === 0)).result, null);
  await post(app, 'act', { id: g.id, what: 'draw' }, b.token); assert.equal((await sa.until(e => e.id === g.id && e.result)).result.score, '1/2-1/2');
  sa.stop(); sb.stop(); await app.stop();
});
