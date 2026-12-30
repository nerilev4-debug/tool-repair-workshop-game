// Names for how good a move was, from the facts engine.rate() gathers.
const mark = (text, size = 13) => `<text x="10" y="${size > 12 ? 14.8 : 14.2}" font-size="${size}" text-anchor="middle">${text}</text>`;
const KINDS = {
  brilliant: { colour: '#0f9c93', icon: mark('!!'), say: 'is brilliant! A sound sacrifice.' },
  great: { colour: '#3f74ad', icon: mark('!'), say: 'is a great move. Nothing else was nearly as good.' },
  best: { colour: '#3c8a3a', icon: '<path d="M10 3.800l1.9 4 4.3.5-3.2 3 .9 4.300L10 13.500l-3.9 2.1.9-4.3-3.2-3 4.3-.500z"/>', say: 'is the best move.' },
  excellent: { colour: '#5c9440', icon: '<path d="M7.5 9.300l2.3-5c1.5 0 1.9 1 1.6 2.300l-.4 1.700h3.600c1 0 1.5.8 1.3 1.700l-1 4.300c-.2.8-.8 1.2-1.6 1.200H7.500zM4.3 9.300h2v6.200h-2z"/>', say: 'is excellent.' },
  good: { colour: '#64805c', icon: '<path d="M5.5 10.500l3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2.2"/>', say: 'is good.' },
  book: { colour: '#94714f', icon: '<path d="M9.5 6C8 5 6 4.8 4 5v9.500c2-.2 4 0 5.5 1zM10.5 6c1.5-1 3.5-1.2 5.5-1v9.500c-2-.2-4 0-5.5 1z"/>', say: 'is a book move.' },
  forced: { colour: '#6d7672', icon: '<path d="M4 8.500h6V5l6 5-6 5v-3.500H4z"/>', say: 'was the only legal move.' },
  inaccuracy: { colour: '#b88a00', icon: mark('?!', 12), say: 'is an inaccuracy.' },
  mistake: { colour: '#d0702a', icon: mark('?'), say: 'is a mistake.' },
  miss: { colour: '#d2486b', icon: '<path d="M6 6l8 8M14 6l-8 8" stroke="#fff" stroke-width="2.6"/>', say: 'is a miss. There was a chance to punish the last move.' },
  blunder: { colour: '#c0271f', icon: mark('??', 12), say: 'is a blunder.' },
};
const badge = kind => `<svg class="badge" viewBox="0 0 20 20" role="img" aria-label="${kind}"><circle cx="10" cy="10" r="9.5" fill="${KINDS[kind].colour}"/>${KINDS[kind].icon}</svg>`;

const isMate = cp => Math.abs(cp) > 29800;
const chance = cp => isMate(cp) ? (cp > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * cp)); // White's winning chance, %

// facts: see engine.rate(). previous: the opponent's rated move just before, if any.
function classify(facts, { white, book, previous }) {
  const won = cp => white ? chance(cp) : 100 - chance(cp), sign = white ? 1 : -1;
  const best = won(facts.bestCp), now = won(facts.cp), loss = facts.move === facts.best ? 0 : Math.max(0, best - now);
  const lead = facts.secondCp === null ? 0 : best - won(facts.secondCp); // how far ahead the best move is
  const kind = () => {
    if (facts.legal === 1) return 'forced';
    if (book) return 'book';
    if (facts.mates) return 'best';
    // Giving up a piece counts only if it works and the game was not already won another way.
    const other = facts.secondCp === null ? best : won(facts.secondCp);
    if (facts.sacrifice && loss < 2 && now >= 48 && other < 95) return 'brilliant';
    if (!loss && lead >= 10 && now >= 35 && !facts.easy) return 'great';
    const mateMissed = isMate(facts.bestCp) && facts.bestCp * sign > 29990 && !(isMate(facts.cp) && facts.cp * sign > 0);
    if (now >= 40 && (mateMissed || (loss >= 10 && previous?.loss >= 10))) return 'miss';
    if (loss >= 20) return 'blunder';
    if (loss >= 10) return 'mistake';
    if (loss >= 5) return 'inaccuracy';
    if (loss >= 2) return 'good';
    return loss ? 'excellent' : 'best';
  };
  return { kind: kind(), loss, best: facts.best, white, before: facts.bestCp, cp: facts.cp, reply: facts.reply,
    why: isMate(facts.cp) && facts.cp * sign < 0 ? 'mate' : facts.hangs ? 'hangs' : 'position' };
}
if (typeof module !== 'undefined') module.exports = { classify, KINDS };
