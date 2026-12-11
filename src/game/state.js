'use strict';
const board = require('../../data/board.json');
const cards = require('../../data/cards.json');

const TOKENS = ['car', 'boot', 'cannon', 'dog', 'hat', 'horse', 'iron', 'ship', 'thimble', 'wheelbarrow'];
const COLORS = ['#e63946', '#2a9df4', '#2ec27e', '#f4b400'];
const START_MONEY = 1500;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;
const BOT_NAMES = ['Robo', 'Chip', 'Byte', 'Turbo'];

class GameError extends Error {}

function shuffle(list, rng = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function createGame(id, rng = Math.random) {
  return {
    id,
    phase: 'lobby',
    hostId: null,
    players: [],
    owners: {},
    order: [],
    turn: null,
    decks: {
      chance: shuffle(cards.chance.map((c) => c.id), rng),
      chest: shuffle(cards.chest.map((c) => c.id), rng),
    },
    lastCard: null,
    orderRolls: [],
    result: null,
    log: [],
    events: [],
    seq: 0,
  };
}

function freeToken(state, wanted) {
  const used = new Set(state.players.map((p) => p.token));
  if (wanted && TOKENS.includes(wanted) && !used.has(wanted)) return wanted;
  return TOKENS.find((t) => !used.has(t));
}

function addPlayer(state, { id, name, token, kind = 'human' }) {
  if (state.phase !== 'lobby') throw new GameError('La partida ya empezó');
  if (state.players.length >= MAX_PLAYERS) throw new GameError('La sala está llena (máximo 4)');
  const used = new Set(state.players.map((p) => p.token));
  if (token && used.has(token)) throw new GameError('Esa ficha ya la eligió otro jugador');
  const usedColors = new Set(state.players.map((p) => p.color));
  const player = {
    id,
    name: String(name || '').trim().slice(0, 16) || 'Jugador',
    token: freeToken(state, token),
    color: COLORS.find((c) => !usedColors.has(c)),
    kind,
    connected: kind === 'bot',
    position: 0,
    money: START_MONEY,
    bankrupt: false,
  };
  state.players.push(player);
  if (!state.hostId && kind === 'human') state.hostId = id;
  return player;
}

function addBot(state, id) {
  const n = state.players.filter((p) => p.kind === 'bot').length;
  return addPlayer(state, { id, name: `${BOT_NAMES[n % BOT_NAMES.length]} (PC)`, kind: 'bot' });
}

function removePlayer(state, id) {
  if (state.phase !== 'lobby') throw new GameError('La partida ya empezó');
  state.players = state.players.filter((p) => p.id !== id);
  if (state.hostId === id) state.hostId = (state.players.find((p) => p.kind === 'human') || {}).id || null;
}

module.exports = {
  board, cards, TOKENS, COLORS, START_MONEY, MIN_PLAYERS, MAX_PLAYERS,
  GameError, shuffle, createGame, addPlayer, addBot, removePlayer,
};
