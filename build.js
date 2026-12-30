// Inlines the styles and scripts into dist/chess.html, one file that opens anywhere.
const fs = require('fs'), read = f => fs.readFileSync(`${__dirname}/${f}`, 'utf8');
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g, (_, f) => `<style>\n${read(f)}</style>`)
  .replace(/<script src="(js\/[^"]+)"><\/script>/g, (_, f) => `<script>\n${read(f)}</script>`);
fs.mkdirSync(`${__dirname}/dist`, { recursive: true });
fs.writeFileSync(`${__dirname}/dist/chess.html`, html);
