// Crea monopoly-lan-offline.zip con node_modules incluido, para copiar a un servidor sin internet.
// Uso (con internet, una vez):  npm install  &&  npm run pack
'use strict';
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
// En Windows se genera .zip (tar de Windows lo soporta); en Linux/macOS, .tar.gz.
const win = process.platform === 'win32';
const name = win ? 'monopoly-lan-offline.zip' : 'monopoly-lan-offline.tar.gz';
if (!fs.existsSync(path.join(root, 'node_modules', 'express'))) {
  console.error('Primero ejecuta "npm install" (necesita internet una sola vez).');
  process.exit(1);
}
const items = ['server.js', 'package.json', 'package-lock.json', 'LICENSE', 'LICENSE.original', 'README.md', 'render.yaml', 'data', 'src', 'public', 'scripts', 'node_modules', 'original', 'test']
  .filter((f) => fs.existsSync(path.join(root, f)));
fs.rmSync(path.join(root, name), { force: true });
const flags = win ? '-a -c -f' : '-czf';
execSync(`tar ${flags} ${name} --exclude=data/saves/*.json ${items.join(' ')}`, { cwd: root, stdio: 'inherit' });
console.log(`Listo: ${name}. Cópialo al servidor, descomprímelo y ejecuta "node server.js".`);
