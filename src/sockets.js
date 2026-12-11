'use strict';
// Eventos Socket.IO -> reglas -> difusión del estado a toda la sala.
const rooms = require('./rooms');
const bot = require('./game/bot');
const { TOKENS } = require('./game/state');

// Tiempos que coinciden con las animaciones del cliente (public/js/game.js).
const DICE_MS = 1100;
const HOP_MS = 200;

function botDelay(state) {
  const move = state.events.find((e) => e.type === 'move' && e.steps);
  let ms = 900;
  if (move) ms = DICE_MS + move.steps * HOP_MS + 1000;
  if (state.events.some((e) => e.type === 'card')) ms += 1200;
  if (state.events.some((e) => e.type === 'order')) ms = 3200;
  return ms;
}

module.exports = function attach(io) {
  const channel = (code) => `room:${code}`;

  function broadcast(room) {
    io.to(channel(room.code)).emit('state', room.state);
    scheduleBot(room);
  }

  function scheduleBot(room) {
    clearTimeout(room.botTimer);
    const s = room.state;
    if (s.phase !== 'turn') return;
    const current = s.players.find((p) => p.id === s.turn.playerId);
    if (!current || current.kind !== 'bot') return;
    room.botTimer = setTimeout(() => {
      const action = bot.nextAction(room.state);
      if (!action || room.state.turn.playerId !== current.id) return;
      try {
        rooms.act(room, current.id, action);
        broadcast(room);
      } catch (e) {
        console.warn(`Bot ${current.name}: ${e.message}`);
      }
    }, botDelay(s));
  }

  function bind(socket, room, playerId) {
    leave(socket);
    socket.data.code = room.code;
    socket.data.playerId = playerId;
    socket.join(channel(room.code));
    if (!room.sockets.has(playerId)) room.sockets.set(playerId, new Set());
    room.sockets.get(playerId).add(socket.id);
    rooms.setConnected(room, playerId, true);
  }

  function leave(socket) {
    const { code, playerId } = socket.data;
    if (!code) return;
    socket.leave(channel(code));
    socket.data.code = null;
    const room = rooms.rooms.get(code);
    if (!room) return;
    const set = room.sockets.get(playerId);
    if (set) set.delete(socket.id);
    if (!set || set.size === 0) {
      rooms.setConnected(room, playerId, false);
      io.to(channel(code)).emit('state', room.state);
    }
  }

  // Ejecuta un manejador; los errores de juego vuelven solo a quien actuó.
  const handle = (socket, fn) => (payload = {}, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      reply({ ok: true, ...(fn(payload || {}) || {}) });
    } catch (e) {
      if (!(e && e.constructor && e.constructor.name === 'GameError')) console.error(e);
      socket.emit('error-msg', e.message || 'Error');
      reply({ ok: false, error: e.message || 'Error' });
    }
  };

  const current = (socket) => {
    const room = rooms.get(socket.data.code);
    return { room, playerId: socket.data.playerId };
  };

  setInterval(rooms.sweep, 10 * 60e3).unref();
  // Reanuda bots de partidas restauradas tras reiniciar el servidor.
  for (const room of rooms.rooms.values()) scheduleBot(room);

  io.on('connection', (socket) => {
    socket.emit('meta', { tokens: TOKENS });

    socket.on('room:list', handle(socket, () => ({ rooms: rooms.list() })));

    socket.on('room:create', handle(socket, ({ name, token }) => {
      const { room, playerId, secret } = rooms.create({ name, token });
      bind(socket, room, playerId);
      broadcast(room);
      return { code: room.code, playerId, secret };
    }));

    socket.on('room:join', handle(socket, ({ code, name, token }) => {
      const room = rooms.get(code);
      const { playerId, secret } = rooms.join(room, { name, token });
      bind(socket, room, playerId);
      broadcast(room);
      return { code: room.code, playerId, secret };
    }));

    socket.on('room:resume', handle(socket, ({ code, secret }) => {
      const room = rooms.get(code);
      const playerId = rooms.resume(room, secret);
      bind(socket, room, playerId);
      broadcast(room);
      return { code: room.code, playerId };
    }));

    socket.on('room:addBot', handle(socket, () => {
      const { room, playerId } = current(socket);
      rooms.addBotTo(room, playerId);
      broadcast(room);
    }));

    socket.on('room:kick', handle(socket, ({ playerId: target }) => {
      const { room, playerId } = current(socket);
      rooms.kick(room, playerId, target);
      broadcast(room);
    }));

    socket.on('room:token', handle(socket, ({ token }) => {
      const { room, playerId } = current(socket);
      if (!TOKENS.includes(token)) throw new Error('Ficha desconocida');
      rooms.changeToken(room, playerId, token);
      broadcast(room);
    }));

    socket.on('room:leave', handle(socket, () => {
      const { room, playerId } = current(socket);
      if (room.state.phase === 'lobby') rooms.kick(room, playerId, playerId);
      leave(socket);
      broadcast(room);
    }));

    const ACTIONS = {
      'game:start': 'start', 'turn:roll': 'roll', 'turn:buy': 'buy', 'turn:pass': 'pass',
      'turn:payFine': 'payFine', 'turn:end': 'endTurn',
    };
    for (const [event, action] of Object.entries(ACTIONS)) {
      socket.on(event, handle(socket, () => {
        const { room, playerId } = current(socket);
        rooms.act(room, playerId, action);
        broadcast(room);
      }));
    }

    socket.on('disconnect', () => leave(socket));
  });
};
