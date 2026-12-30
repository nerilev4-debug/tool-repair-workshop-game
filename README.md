# Club chess

A chess game for the browser, with no dependencies.

- Ten computer levels, plus four player bots (Gotham, Magnus, Hikaru, Jynxzi) with their own openings, pace, strength and chat
- Two players on one device, or a free analysis board
- Every move rated as it is played: brilliant, great, best, excellent, good, book, forced, inaccuracy, mistake, miss or blunder
- Premoves: move while the computer is thinking (right-click, Escape or a tap elsewhere cancels)
- Clocks with increments, hints, takebacks, draw offers, resigning
- Game review: accuracy, an evaluation graph, marked mistakes and better moves
- PGN and FEN import and export; the game in progress is kept in the browser

The player bots are unofficial fan tributes. They are not made or endorsed by the players, and their chat lines are invented.

## Run it

Open `index.html` in a browser, or `npm start` and visit http://localhost:8000.
`npm run build` writes everything into one file, `dist/chess.html`. `npm test` checks the rules and the engine.

## Files

| File | What it does |
| --- | --- |
| `js/chess.js` | Rules, FEN, SAN, PGN |
| `js/engine.js` | Computer player: `LEVELS` sets strength, `BOOKS` sets the player bots' openings |
| `js/app.js` | Board, clocks, review and panels; `BOTS` holds names, descriptions and chat |
| `js/ratings.js` | Rating names, badges and the rules for each |
| `js/pieces.js`, `js/openings.js` | Piece artwork, opening names |
