'use strict';
// Motor de reglas puro: no sabe nada de red ni de pantallas.
// apply(state, playerId, action, rng) -> { state, events }  (no modifica el estado recibido)
const { board, cards, MIN_PLAYERS, GameError } = require('./state');
const { rollDice } = require('./dice');

const SALARY = 200;
const JAIL = 10;
const FINE = 50;
const STATION_RENT = [0, 75, 100, 125, 150];
const BUYABLE = new Set(['property', 'station', 'utility']);
const LOG_MAX = 60;

const player = (s, id) => s.players.find((p) => p.id === id);
const sq = (i) => board[i];
const alive = (s) => s.players.filter((p) => !p.bankrupt);

function say(s, text) {
  s.log.push(text);
  if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX);
}

// Alquiler calculado (nunca guardado) a partir de `owners`.
function rentFor(s, index, diceTotal = 0) {
  const square = sq(index);
  const ownerId = s.owners[index];
  if (!ownerId) return 0;
  const count = board.filter((b) => b.group === square.group && s.owners[b.index] === ownerId).length;
  if (square.type === 'station') return STATION_RENT[count];
  if (square.type === 'utility') return diceTotal * (count >= 2 ? 10 : 4);
  if (count >= 3) return square.price * 2;
  if (count === 2) return square.price;
  return Math.floor(square.price / 2);
}

function netWorth(s, p) {
  const props = Object.entries(s.owners)
    .filter(([, id]) => id === p.id)
    .reduce((sum, [i]) => sum + sq(Number(i)).price, 0);
  return p.money + props;
}

// Devuelve true si el jugador quedó en bancarrota (y termina la partida, como el original).
function checkBankruptcy(s, p, ev) {
  if (p.money >= 0) return false;
  p.money = 0;
  p.bankrupt = true;
  ev.push({ type: 'bankrupt', playerId: p.id });
  say(s, `${p.name} está en bancarrota`);
  const ranking = alive(s)
    .map((q) => ({ id: q.id, worth: netWorth(s, q) }))
    .sort((a, b) => b.worth - a.worth);
  ranking.push({ id: p.id, worth: 0 });
  s.phase = 'ended';
  s.result = { loserId: p.id, winnerId: ranking[0].id, ranking };
  s.turn.step = 'over';
  ev.push({ type: 'gameOver', winnerId: ranking[0].id });
  say(s, `${player(s, ranking[0].id).name} gana la partida`);
  return true;
}

function pay(s, from, to, amount, ev, reason) {
  from.money -= amount;
  if (checkBankruptcy(s, from, ev)) return false;
  if (to) to.money += amount;
  ev.push({ type: 'pay', from: from.id, to: to ? to.id : null, amount, reason });
  return true;
}

// ---- Orden de juego: todos tiran, empieza el más alto; empates vuelven a tirar.
function decideOrder(s, rng, ev) {
  let contenders = s.players.slice();
  const rounds = [];
  let first = null;
  while (!first) {
    const round = contenders.map((p) => ({ playerId: p.id, dice: rollDice(rng) }));
    rounds.push(round);
    const best = Math.max(...round.map((r) => r.dice[0] + r.dice[1]));
    const top = round.filter((r) => r.dice[0] + r.dice[1] === best);
    if (top.length === 1) first = top[0].playerId;
    else contenders = top.map((r) => player(s, r.playerId));
  }
  const ids = s.players.map((p) => p.id);
  const k = ids.indexOf(first);
  s.order = [...ids.slice(k), ...ids.slice(0, k)];
  s.orderRolls = rounds;
  ev.push({ type: 'order', rounds, first });
  say(s, `${player(s, first).name} empieza la partida`);
}

function start(s, rng, ev) {
  if (s.phase !== 'lobby') throw new GameError('La partida ya empezó');
  if (s.players.length < MIN_PLAYERS) throw new GameError('Se necesitan al menos 2 jugadores');
  decideOrder(s, rng, ev);
  s.phase = 'turn';
  s.turn = { playerId: s.order[0], step: 'roll', dice: null };
}

function drawCard(s, p, deckName, ev) {
  const deck = s.decks[deckName];
  const id = deck.shift();
  deck.push(id);
  const card = cards[deckName].find((c) => c.id === id);
  s.lastCard = { deck: deckName, text: card.text, playerId: p.id, seq: s.seq + 1 };
  ev.push({ type: 'card', deck: deckName, card, playerId: p.id });
  say(s, `${p.name} saca ${deckName === 'chance' ? 'Suerte' : 'Arca Comunal'}: ${card.text}`);
  switch (card.kind) {
    case 'get':
      p.money += card.amount;
      ev.push({ type: 'pay', from: null, to: p.id, amount: card.amount, reason: 'card' });
      break;
    case 'give':
      pay(s, p, null, card.amount, ev, 'card');
      break;
    case 'giveall': {
      // Corregido: paga `amount` a cada rival vivo (el original cobraba 150 fijos).
      const rivals = alive(s).filter((q) => q.id !== p.id);
      p.money -= card.amount * rivals.length;
      if (checkBankruptcy(s, p, ev)) break;
      for (const q of rivals) {
        q.money += card.amount;
        ev.push({ type: 'pay', from: p.id, to: q.id, amount: card.amount, reason: 'card' });
      }
      break;
    }
    case 'move': {
      const from = p.position;
      p.position = card.to;
      p.money += SALARY;
      ev.push({ type: 'move', playerId: p.id, from, to: card.to, direct: true });
      ev.push({ type: 'pay', from: null, to: p.id, amount: SALARY, reason: 'salary' });
      break;
    }
  }
}

function resolveLanding(s, p, total, ev) {
  const square = sq(p.position);
  s.turn.step = 'done';
  if (BUYABLE.has(square.type)) {
    const ownerId = s.owners[square.index];
    if (!ownerId) {
      if (square.price <= p.money) s.turn.step = 'decide';
    } else if (ownerId !== p.id) {
      const owner = player(s, ownerId);
      const rent = rentFor(s, square.index, total);
      if (pay(s, p, owner, rent, ev, 'rent')) say(s, `${p.name} paga $${rent} de alquiler a ${owner.name}`);
    }
  } else if (square.type === 'tax') {
    if (pay(s, p, null, square.price, ev, 'tax')) say(s, `${p.name} paga $${square.price} de impuestos`);
  } else if (square.type === 'chance' || square.type === 'chest') {
    drawCard(s, p, square.type, ev);
  } else if (square.type === 'gotojail') {
    const from = p.position;
    p.position = JAIL;
    s.turn.step = 'jail';
    ev.push({ type: 'move', playerId: p.id, from, to: JAIL, direct: true, jail: true });
    say(s, `${p.name} va a la cárcel`);
  }
}

function roll(s, p, rng, ev) {
  if (s.turn.step !== 'roll') throw new GameError('Ya tiraste los dados');
  const dice = rollDice(rng);
  const total = dice[0] + dice[1];
  s.turn.dice = dice;
  const from = p.position;
  const passGo = from + total >= 40;
  p.position = (from + total) % 40;
  ev.push({ type: 'roll', playerId: p.id, dice });
  ev.push({ type: 'move', playerId: p.id, from, to: p.position, steps: total });
  say(s, `${p.name} sacó ${total} y cayó en ${sq(p.position).name}`);
  if (passGo) {
    p.money += SALARY;
    ev.push({ type: 'pay', from: null, to: p.id, amount: SALARY, reason: 'salary' });
    say(s, `${p.name} cobra $${SALARY} al pasar por la Salida`);
  }
  resolveLanding(s, p, total, ev);
}

function buy(s, p, ev) {
  if (s.turn.step !== 'decide') throw new GameError('No hay nada que comprar');
  const square = sq(p.position);
  if (square.price > p.money) throw new GameError('No te alcanza el dinero');
  p.money -= square.price;
  s.owners[square.index] = p.id;
  s.turn.step = 'done';
  ev.push({ type: 'buy', playerId: p.id, index: square.index, price: square.price });
  say(s, `${p.name} compra ${square.name} por $${square.price}`);
}

function pass(s, p, ev) {
  if (s.turn.step !== 'decide') throw new GameError('No hay nada que rechazar');
  s.turn.step = 'done';
  ev.push({ type: 'pass', playerId: p.id });
}

function payFine(s, p, ev) {
  if (s.turn.step !== 'jail') throw new GameError('No estás en la cárcel');
  s.turn.step = 'done';
  if (pay(s, p, null, FINE, ev, 'fine')) say(s, `${p.name} paga $${FINE} de multa`);
}

function endTurn(s, p, ev) {
  if (s.turn.step !== 'done') throw new GameError('Todavía no puedes terminar el turno');
  const idx = s.order.indexOf(p.id);
  let next = null;
  for (let k = 1; k <= s.order.length; k++) {
    const cand = player(s, s.order[(idx + k) % s.order.length]);
    if (!cand.bankrupt) { next = cand; break; }
  }
  s.turn = { playerId: next.id, step: 'roll', dice: null };
  ev.push({ type: 'turn', playerId: next.id });
}

const TURN_ACTIONS = { roll, buy, pass, payFine, endTurn };

function apply(state, playerId, action, rng = Math.random) {
  const s = structuredClone(state);
  const ev = [];
  if (action === 'start') {
    if (playerId !== s.hostId) throw new GameError('Solo el anfitrión puede empezar');
    start(s, rng, ev);
  } else {
    const fn = TURN_ACTIONS[action];
    if (!fn) throw new GameError(`Acción desconocida: ${action}`);
    if (s.phase !== 'turn') throw new GameError('La partida no está en curso');
    if (s.turn.playerId !== playerId) throw new GameError('No es tu turno');
    fn(s, player(s, playerId), rng, ev);
  }
  s.seq += 1;
  s.events = ev;
  return { state: s, events: ev };
}

// TURN_ACTIONS reciben (s, p, ev) salvo roll; normalizamos la firma.
for (const k of ['buy', 'pass', 'payFine', 'endTurn']) {
  const f = TURN_ACTIONS[k];
  TURN_ACTIONS[k] = (s, p, _rng, ev) => f(s, p, ev);
}

module.exports = { apply, rentFor, netWorth, SALARY, JAIL, FINE };
