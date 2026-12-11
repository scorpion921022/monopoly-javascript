'use strict';
// Guardado de partidas en archivos JSON (sin servidor de base de datos).
const fs = require('fs');
const path = require('path');

const DIR = process.env.SAVE_DIR || path.join(__dirname, '..', 'data', 'saves');
fs.mkdirSync(DIR, { recursive: true });

const file = (code) => path.join(DIR, `${code.replace(/[^A-Z0-9]/gi, '')}.json`);

function save(code, data) {
  const tmp = file(code) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file(code)); // escritura atómica: un apagón no deja el archivo a medias
}

function remove(code) {
  fs.rmSync(file(code), { force: true });
}

function loadAll() {
  const out = [];
  for (const f of fs.readdirSync(DIR)) {
    if (!f.endsWith('.json')) continue;
    try {
      out.push(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
    } catch (e) {
      console.warn(`No se pudo leer ${f}: ${e.message}`);
    }
  }
  return out;
}

module.exports = { save, remove, loadAll, DIR };
