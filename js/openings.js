// Opening names by their moves; the longest match wins.
const OPENINGS = Object.entries({
  'e4': "King's pawn opening", 'd4': "Queen's pawn opening", 'c4': 'English opening', 'Nf3': 'Réti opening', 'f4': "Bird's opening", 'b3': 'Larsen opening', 'g3': "King's fianchetto opening", 'b4': 'Polish opening', 'g4': 'Grob opening', 'Nc3': 'Van Geet opening',
  'e4 e5': 'Open game', 'e4 e5 Nf3': "King's knight opening", 'e4 e5 Nf3 Nc6': "King's knight opening", 'e4 e5 Nf3 Nf6': 'Petrov defence', 'e4 e5 Nf3 d6': 'Philidor defence', 'e4 e5 Nf3 f5': 'Latvian gambit',
  'e4 e5 Nf3 Nc6 Bb5': 'Ruy López', 'e4 e5 Nf3 Nc6 Bb5 a6': 'Ruy López: Morphy defence', 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6': 'Ruy López: exchange variation', 'e4 e5 Nf3 Nc6 Bb5 Nf6': 'Ruy López: Berlin defence', 'e4 e5 Nf3 Nc6 Bb5 f5': 'Ruy López: Schliemann defence', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7': 'Ruy López: closed', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4': 'Ruy López: open',
  'e4 e5 Nf3 Nc6 Bc4': 'Italian game', 'e4 e5 Nf3 Nc6 Bc4 Bc5': 'Italian game: Giuoco piano', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4': 'Evans gambit', 'e4 e5 Nf3 Nc6 Bc4 Nf6': 'Two knights defence', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5': 'Two knights defence: knight attack', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7': 'Fried liver attack',
  'e4 e5 Nf3 Nc6 d4': 'Scotch game', 'e4 e5 Nf3 Nc6 d4 exd4 Bc4': 'Scotch gambit', 'e4 e5 Nf3 Nc6 Nc3': 'Three knights opening', 'e4 e5 Nf3 Nc6 Nc3 Nf6': 'Four knights game', 'e4 e5 Nf3 Nc6 c3': 'Ponziani opening',
  'e4 e5 f4': "King's gambit", 'e4 e5 f4 exf4': "King's gambit accepted", 'e4 e5 f4 d5': 'Falkbeer countergambit', 'e4 e5 Nc3': 'Vienna game', 'e4 e5 Bc4': "Bishop's opening", 'e4 e5 d4': 'Centre game', 'e4 e5 Qh5': 'Wayward queen attack',
  'e4 c5': 'Sicilian defence', 'e4 c5 c3': 'Sicilian defence: Alapin', 'e4 c5 Nc3': 'Sicilian defence: closed', 'e4 c5 d4 cxd4 c3': 'Sicilian defence: Smith–Morra gambit', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6': 'Sicilian defence: Najdorf', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6': 'Sicilian defence: dragon', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6': 'Sicilian defence: Scheveningen', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6': 'Sicilian defence: classical', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5': 'Sicilian defence: Sveshnikov', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6': 'Sicilian defence: accelerated dragon', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6': 'Sicilian defence: Kan', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6': 'Sicilian defence: Taimanov',
  'e4 e6': 'French defence', 'e4 e6 d4 d5 e5': 'French defence: advance', 'e4 e6 d4 d5 exd5': 'French defence: exchange', 'e4 e6 d4 d5 Nc3 Bb4': 'French defence: Winawer', 'e4 e6 d4 d5 Nd2': 'French defence: Tarrasch', 'e4 e6 d4 d5 Nc3 Nf6': 'French defence: classical',
  'e4 c6': 'Caro–Kann defence', 'e4 c6 d4 d5 e5': 'Caro–Kann defence: advance', 'e4 c6 d4 d5 exd5 cxd5': 'Caro–Kann defence: exchange', 'e4 c6 d4 d5 exd5 cxd5 c4': 'Caro–Kann defence: Panov attack', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5': 'Caro–Kann defence: classical',
  'e4 d5': 'Scandinavian defence', 'e4 d5 exd5 Qxd5': 'Scandinavian defence: main line', 'e4 d5 exd5 Nf6': 'Scandinavian defence: modern', 'e4 d6': 'Pirc defence', 'e4 g6': 'Modern defence', 'e4 Nf6': "Alekhine's defence", 'e4 Nc6': 'Nimzowitsch defence', 'e4 b6': "Owen's defence",
  'd4 d5': 'Closed game', 'd4 d5 c4': "Queen's gambit", 'd4 d5 c4 e6': "Queen's gambit declined", 'd4 d5 c4 dxc4': "Queen's gambit accepted", 'd4 d5 c4 c6': 'Slav defence', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6': 'Semi-Slav defence', 'd4 d5 c4 e6 Nc3 c5': 'Tarrasch defence', 'd4 d5 c4 e5': 'Albin countergambit', 'd4 d5 Bf4': 'London system', 'd4 d5 Nf3 Nf6 Bf4': 'London system', 'd4 Nf6 Bf4': 'London system', 'd4 Nf6 Nf3 e6 Bf4': 'London system', 'd4 d5 Nf3 Nf6 e3': 'Colle system', 'd4 d5 e4': 'Blackmar–Diemer gambit',
  'd4 Nf6': 'Indian defence', 'd4 Nf6 Bg5': 'Trompowsky attack', 'd4 Nf6 c4 e6 Nc3 Bb4': 'Nimzo-Indian defence', 'd4 Nf6 c4 e6 Nf3 b6': "Queen's Indian defence", 'd4 Nf6 c4 e6 Nf3 Bb4': 'Bogo-Indian defence', 'd4 Nf6 c4 e6 g3': 'Catalan opening', 'd4 Nf6 c4 g6': "King's Indian defence", 'd4 Nf6 c4 g6 Nc3 d5': 'Grünfeld defence', 'd4 Nf6 c4 c5 d5': 'Benoni defence', 'd4 Nf6 c4 c5 d5 b5': 'Benko gambit', 'd4 Nf6 c4 e5': 'Budapest gambit', 'd4 f5': 'Dutch defence', 'd4 e6': 'Horwitz defence', 'd4 c5': 'Old Benoni defence',
  'c4 e5': 'English opening: reversed Sicilian', 'c4 c5': 'English opening: symmetrical', 'c4 Nf6': 'English opening: Anglo-Indian', 'Nf3 d5': 'Réti opening', 'Nf3 d5 g3': "King's Indian attack", 'Nf3 d5 c4': 'Réti gambit',
}).sort((a, b) => b[0].length - a[0].length);
// Is this exact start of a game part of a known line?
const inBook = sans => {
  const line = sans.map(s => s.replace(/[+#]/, '')).join(' ') + ' ';
  return OPENINGS.some(([moves]) => (moves + ' ').startsWith(line));
};
// sans: the game's moves in SAN, from the normal starting position.
const openingName = sans => {
  const line = sans.map(s => s.replace(/[+#]/, '')).join(' ') + ' ';
  return OPENINGS.find(([moves]) => line.startsWith(moves + ' '))?.[1] || '';
};
