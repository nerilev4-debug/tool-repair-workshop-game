# Club chess

A chess club for the browser, with no dependencies.

**Play**
- Ten computer levels and seven player bots (Gotham, Magnus, Hikaru, Jynxzi, Hans, Botez, Bobby), each with its own openings, pace, strength and chat
- An Elo rating for you and every bot, and a ladder where each win unlocks the next opponent
- Standard chess, Chess960, King of the Hill, Three-check and Crazyhouse
- Clocks, hints, takebacks, queued premoves, a coach that warns before a blunder, and blindfold mode
- Two players on one device, or an analysis board

**Improve**
- Every move rated, from brilliant to blunder, and a full review after the game
- Rated puzzles, puzzle rush, puzzles made from your own mistakes, and an opening trainer
- Saved games, rating and accuracy graphs, and your most common mistakes

**Online** (needs the server)
- Accounts, live games by link or open challenge, chat, tournaments, a leaderboard, and your progress on every device

The player bots are unofficial fan tributes. They are not made or endorsed by the players, and their chat lines are invented. Bot ratings run from about 250 to 2500. They are estimates from matches between the bots and against Stockfish at set Elo levels, so expect them to differ from other sites. Player bots can play at easy, medium or full strength.

## Run it

| Command | Result |
| --- | --- |
| `npm start` | Game and online play at http://localhost:8000 (`PORT` and `DATA` change the port and data file) |
| `npm run build` | One offline file, `dist/chess.html`, without online play |
| `npm test` | Rules, engine, variants and server tests |

To play over the internet, run the server on a host with a permanent disk, or use the `Dockerfile` with a volume at `/data`. Put it behind HTTPS, since people sign in with passwords. Run a single copy: games in progress live in its memory and data file. There is no password reset and no chat moderation yet, and the sign-in limit counts attempts per network address, so behind a proxy everyone shares one limit.

## Files

| File | What it does |
| --- | --- |
| `js/chess.js` | Rules and variants, FEN, SAN, PGN (shared with the server) |
| `js/engine.js` | Computer player: `LEVELS` sets strength, `BOOKS` the player bots' openings |
| `js/ratings.js` | Move rating names, badges and rules |
| `js/app.js` | Board, clocks, review, options; `BOTS` holds names and chat |
| `js/club.js` | Rating, ladder, saved games, the You tab |
| `js/train.js`, `js/puzzles.js` | Exercises, and the puzzle set made by `tools/make-puzzles.js` and verified by `tools/check-puzzles.js` |
| `js/online.js`, `server/server.js` | Online play, both ends |
