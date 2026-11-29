import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
execFileSync('python3', ['tools/gen_optional.py'], { stdio: 'inherit' });
const webp = {
  name: 'webp', setup(b) {
    b.onLoad({ filter: /\.(png|jpg)$/ }, (a) => {
      const st = fs.statSync(a.path); fs.mkdirSync('.cache', { recursive: true });
      const q = a.path.includes('/bg/') || a.path.endsWith('.jpg') ? 82 : 90;
      const out = path.join('.cache', path.basename(a.path) + '.' + Math.round(st.mtimeMs) + '.q' + q + '.webp');
      if (!fs.existsSync(out)) execFileSync('python3', ['tools/towebp.py', a.path, out, String(q)]);
      return { contents: 'export default "data:image/webp;base64,' + fs.readFileSync(out).toString('base64') + '";', loader: 'js' };
    });
  },
};
const r = await esbuild.build({ entryPoints: ['src/main.ts'], bundle: true, minify: true, format: 'iife', write: false, plugins: [webp], target: 'es2020' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = fs.readFileSync('index.template.html', 'utf8').replace('/*BUNDLE*/', () => js);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/dead-mans-swing.html', html);
console.log('dist/dead-mans-swing.html', (html.length / 1024).toFixed(0) + ' KB');
const art = html.replace(/<!doctype html>\s*/i, '').replace(/<html[^>]*>\s*/i, '').replace(/<\/?head>\s*/gi, '').replace(/<body[^>]*>\s*/i, '').replace(/<\/body>\s*<\/html>\s*$/i, '').replace(/<meta charset="utf-8">\s*/i, '').replace(/<meta name="viewport"[^>]*>\s*/i, '');
fs.writeFileSync('dist/dead-mans-swing-artifact.html', art);
