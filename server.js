'use strict';
const path = require('path');
const http = require('http');
const os = require('os');
const express = require('express');
const { Server } = require('socket.io');
const rooms = require('./src/rooms');

const app = express();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
// Three.js se sirve desde node_modules: nada se descarga de internet.
const three = path.join(__dirname, 'node_modules', 'three');
app.use('/vendor/three/build', express.static(path.join(three, 'build'), { maxAge: '7d' }));
app.use('/vendor/three/addons', express.static(path.join(three, 'examples', 'jsm'), { maxAge: '7d' }));
for (const f of ['board.json', 'cards.json'])
  app.get(`/data/${f}`, (_req, res) => res.sendFile(path.join(__dirname, 'data', f)));
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.rooms.size }));

const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 20000 });

const restored = rooms.restore();
require('./src/sockets')(io);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, () => {
  console.log('Monopoly LAN listo.');
  if (restored) console.log(`Partidas restauradas: ${restored}`);
  console.log(`  En este equipo:  http://localhost:${PORT}`);
  for (const nets of Object.values(os.networkInterfaces()))
    for (const n of nets || [])
      if (n.family === 'IPv4' && !n.internal) console.log(`  En la red local: http://${n.address}:${PORT}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const room of rooms.rooms.values()) rooms.persist(room);
    process.exit(0);
  });
}
