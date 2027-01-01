// Copies the game next to the app, with its fonts, so nothing is fetched from the internet.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), out = path.join(__dirname, 'game');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const f of ['style.css', 'js', 'vendor']) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
let css = '';
for (const [pkg, family, weights] of [['barlow', 'Barlow', [500, 600, 700]], ['barlow-condensed', 'Barlow Condensed', [600, 700]]]) for (const w of weights) for (const set of ['latin-ext', 'latin']) {
  const name = `${pkg}-${set}-${w}-normal.woff2`; fs.copyFileSync(path.join(__dirname, 'node_modules', '@fontsource', pkg, 'files', name), path.join(out, 'fonts', name));
  css += `@font-face{font-family:"${family}";font-weight:${w};font-display:block;src:url(fonts/${name}) format("woff2")${set === 'latin-ext' ? ';unicode-range:U+0100-02AF,U+1E00-1EFF' : ''}}\n`;
}
fs.writeFileSync(path.join(out, 'fonts.css'), css);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), done = html.replace(/href="https:\/\/fonts\.googleapis\.com[^"]*"/, 'href="fonts.css"');
if (done === html || /https?:\/\//.test(done.replace(/xmlns="[^"]*"/g, ''))) throw new Error('index.html still loads something from the internet');
fs.writeFileSync(path.join(out, 'index.html'), done);
