// dev aid (deleted before the end): print the kit's CSS rules whose selector contains any of the given words
//   node tools/_css.mjs system.css .rows .field
import fs from 'node:fs';
const [file, ...want] = process.argv.slice(2);
const css = fs.readFileSync(new URL(`../assets/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const out = [];
let sel = '', body = '', inBody = false, cur = '';
const stack = [];
for (let i = 0; i < css.length; i++) {
  const c = css[i];
  if (!inBody) {
    if (c === '{') {
      const s = sel.trim();
      if (/^@(media|supports|layer|container|keyframes|property)/.test(s)) { stack.push(s); sel = ''; }
      else { inBody = true; body = ''; cur = s; }
    } else if (c === '}') { stack.pop(); sel = ''; }
    else sel += c;
  } else if (c === '}') { out.push([stack.join(' '), cur, body.trim()]); inBody = false; sel = ''; }
  else body += c;
}
for (const [at, s, b] of out) {
  if (want.some(w => s.includes(w))) console.log((at ? at + ' ' : '') + s.replace(/\s+/g, ' ') + ' { ' + b.replace(/\s+/g, ' ') + ' }');
}
