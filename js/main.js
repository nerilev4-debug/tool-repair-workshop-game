// Boot, last of the scripts: pick up any saved game, or set up a fresh board.
function start(data) {
  let saved = data?.game ? data : null;
  try { saved ||= JSON.parse(localStorage.getItem(KEY)); } catch {}
  try {
    if (saved?.game && saved.game.mode !== 'online') {
      prefs = { ...prefs, ...saved.prefs };
      controls(); setGame(saved.game); flipped = !!saved.flipped;
      show(saved.tab || 'New'); render(); botTurn(); rateMoves(); return connect();
    }
    if (saved?.prefs) prefs = { ...prefs, ...saved.prefs };
  } catch (e) { console.warn('Saved game ignored', e); }
  controls(); newGame(); show('New'); connect();
}
addEventListener('pagehide', () => game && save());
const hot = window.claude?.hot;
hot?.snapshot?.(state);
if (hot?.ready) hot.ready(start); else start(hot?.data);
