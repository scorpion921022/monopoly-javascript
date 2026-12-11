'use strict';
// Salas: estado de cada partida, jugadores conectados y reconexión.
const crypto = require('crypto');
const { createGame, addPlayer, addBot, removePlayer, GameError } = require('./game/state');
const rules = require('./game/rules');
const storage = require('./storage');

const rooms = new Map(); // code -> { code, state, secrets: {secret: playerId}, sockets: Map(playerId -> Set(socketId)), touched }

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function newCode() {
  let code;
  do {
    code = Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
  } while (rooms.has(code));
  return code;
}
const newSecret = () => crypto.randomBytes(16).toString('hex');

function persist(room) {
  room.touched = Date.now();
  try {
    if (room.state.phase === 'ended') storage.remove(room.code);
    else storage.save(room.code, { code: room.code, state: room.state, secrets: room.secrets });
  } catch (e) {
    console.warn(`No se pudo guardar la sala ${room.code}: ${e.message}`);
  }
}

function get(code) {
  const room = rooms.get(String(code || '').toUpperCase().trim());
  if (!room) throw new GameError('No existe esa sala');
  return room;
}

function nextPlayerId(room) {
  for (let i = 1; ; i++) if (!room.state.players.some((p) => p.id === `p${i}`)) return `p${i}`;
}

function create({ name, token }) {
  const code = newCode();
  const room = { code, state: createGame(code), secrets: {}, sockets: new Map(), touched: Date.now() };
  rooms.set(code, room);
  const res = join(room, { name, token });
  return { room, ...res };
}

function join(room, { name, token }) {
  const id = nextPlayerId(room);
  addPlayer(room.state, { id, name, token });
  const secret = newSecret();
  room.secrets[secret] = id;
  bump(room);
  return { playerId: id, secret };
}

function resume(room, secret) {
  const id = room.secrets[secret];
  if (!id || !room.state.players.some((p) => p.id === id)) throw new GameError('Tu puesto en esa sala ya no existe');
  return id;
}

function addBotTo(room, byId) {
  if (room.state.hostId !== byId) throw new GameError('Solo el anfitrión puede añadir la PC');
  addBot(room.state, nextPlayerId(room));
  bump(room);
}

function kick(room, byId, targetId) {
  if (byId !== targetId && room.state.hostId !== byId) throw new GameError('Solo el anfitrión puede quitar jugadores');
  removePlayer(room.state, targetId);
  for (const [s, id] of Object.entries(room.secrets)) if (id === targetId) delete room.secrets[s];
  bump(room);
}

function changeToken(room, byId, token) {
  const s = room.state;
  if (s.phase !== 'lobby') throw new GameError('La partida ya empezó');
  if (s.players.some((p) => p.token === token && p.id !== byId)) throw new GameError('Esa ficha ya la eligió otro jugador');
  const p = s.players.find((q) => q.id === byId);
  if (p) p.token = token;
  bump(room);
}

function act(room, playerId, action) {
  const { state } = rules.apply(room.state, playerId, action);
  room.state = state;
  persist(room);
}

// Cambios del lobby (no pasan por rules.apply): avanzan seq y limpian eventos.
function bump(room) {
  room.state.seq += 1;
  room.state.events = [];
  persist(room);
}

function setConnected(room, playerId, connected) {
  const p = room.state.players.find((q) => q.id === playerId);
  if (p && p.kind === 'human' && p.connected !== connected) {
    p.connected = connected;
    room.state.events = [];
    room.state.seq += 1;
  }
}

function list() {
  return [...rooms.values()]
    .filter((r) => r.state.phase === 'lobby' && r.state.players.length < 4)
    .map((r) => ({
      code: r.code,
      host: (r.state.players.find((p) => p.id === r.state.hostId) || {}).name || '—',
      players: r.state.players.length,
    }));
}

function restore() {
  for (const data of storage.loadAll()) {
    if (!data || !data.code || !data.state) continue;
    data.state.players.forEach((p) => { if (p.kind === 'human') p.connected = false; });
    data.state.events = [];
    rooms.set(data.code, { code: data.code, state: data.state, secrets: data.secrets || {}, sockets: new Map(), touched: Date.now() });
  }
  return rooms.size;
}

// Limpia salas abandonadas (sin nadie conectado durante 6 h, o terminadas hace 1 h).
function sweep() {
  const now = Date.now();
  for (const [code, r] of rooms) {
    const anyone = [...r.sockets.values()].some((set) => set.size > 0);
    const idle = now - r.touched;
    if ((!anyone && idle > 6 * 3600e3) || (r.state.phase === 'ended' && idle > 3600e3)) {
      rooms.delete(code);
      storage.remove(code);
    }
  }
}

module.exports = { rooms, get, create, join, resume, addBotTo, kick, changeToken, act, setConnected, list, restore, sweep, persist };
