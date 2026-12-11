'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, addPlayer, addBot, GameError } = require('../src/game/state');
const { apply, rentFor, netWorth } = require('../src/game/rules');
const { fixedDice } = require('../src/game/dice');
const bot = require('../src/game/bot');

// Partida con 3 jugadores en turno de p1, posición y dinero ajustables.
function game({ pos = 0, money = 1500, owners = {}, step = 'roll' } = {}) {
  const s = createGame('t', () => 0.5);
  addPlayer(s, { id: 'p1', name: 'Ana' });
  addPlayer(s, { id: 'p2', name: 'Beto' });
  addPlayer(s, { id: 'p3', name: 'Caro' });
  s.phase = 'turn';
  s.order = ['p1', 'p2', 'p3'];
  s.turn = { playerId: 'p1', step, dice: null };
  s.players[0].position = pos;
  s.players[0].money = money;
  s.owners = owners;
  return s;
}
const P = (s, id) => s.players.find((p) => p.id === id);
const roll = (s, a, b) => apply(s, 'p1', 'roll', fixedDice([a, b])).state;

test('empezar: decide el orden y empieza el más alto', () => {
  const s = createGame('t');
  addPlayer(s, { id: 'a', name: 'A' });
  addBot(s, 'b');
  const { state } = apply(s, 'a', 'start', fixedDice([1, 1, 6, 6]));
  assert.equal(state.phase, 'turn');
  assert.deepEqual(state.order, ['b', 'a']);
  assert.equal(state.turn.playerId, 'b');
});

test('empezar: empates vuelven a tirar', () => {
  const s = createGame('t');
  addPlayer(s, { id: 'a', name: 'A' });
  addPlayer(s, { id: 'b', name: 'B' });
  const { state } = apply(s, 'a', 'start', fixedDice([3, 3, 4, 2, 1, 1, 2, 2]));
  assert.equal(state.orderRolls.length, 2);
  assert.equal(state.turn.playerId, 'b');
});

test('solo el anfitrión empieza y hacen falta 2 jugadores', () => {
  const s = createGame('t');
  addPlayer(s, { id: 'a', name: 'A' });
  assert.throws(() => apply(s, 'a', 'start'), GameError);
  addPlayer(s, { id: 'b', name: 'B' });
  assert.throws(() => apply(s, 'b', 'start'), /anfitrión/);
});

test('fichas no se repiten', () => {
  const s = createGame('t');
  addPlayer(s, { id: 'a', name: 'A', token: 'dog' });
  assert.throws(() => addPlayer(s, { id: 'b', name: 'B', token: 'dog' }), /ficha/);
});

test('pasar por Salida cobra 200', () => {
  const s = roll(game({ pos: 38 }), 2, 3); // 38+5 = 43 -> 3 (Income Tax? no: índice 3 es Whitechapel)
  assert.equal(P(s, 'p1').position, 3);
  assert.equal(P(s, 'p1').money, 1700);
});

test('caer justo en Salida también cobra 200', () => {
  const s = roll(game({ pos: 35 }), 2, 3);
  assert.equal(P(s, 'p1').position, 0);
  assert.equal(P(s, 'p1').money, 1700);
});

test('comprar propiedad libre', () => {
  let s = roll(game(), 1, 2); // índice 3, Whitechapel 60
  assert.equal(s.turn.step, 'decide');
  s = apply(s, 'p1', 'buy').state;
  assert.equal(s.owners[3], 'p1');
  assert.equal(P(s, 'p1').money, 1440);
  assert.equal(s.turn.step, 'done');
});

test('sin dinero suficiente no se ofrece comprar', () => {
  const s = roll(game({ money: 50 }), 1, 2);
  assert.equal(s.turn.step, 'done');
  assert.throws(() => apply(s, 'p1', 'buy'), GameError);
});

test('no se puede actuar fuera de turno', () => {
  assert.throws(() => apply(game(), 'p2', 'roll'), /No es tu turno/);
});

test('alquiler por grupo: 1 = mitad, 2 = precio, 3 = doble', () => {
  const s = game();
  s.owners = { 6: 'p2' };
  assert.equal(rentFor(s, 6), 50);
  s.owners[8] = 'p2';
  assert.equal(rentFor(s, 6), 100);
  s.owners[9] = 'p2';
  assert.equal(rentFor(s, 6), 200);
  assert.equal(rentFor(s, 9), 240);
});

test('pagar alquiler transfiere al dueño', () => {
  const s = roll(game({ owners: { 3: 'p2' } }), 1, 2);
  assert.equal(P(s, 'p1').money, 1470);
  assert.equal(P(s, 'p2').money, 1530);
});

test('estaciones: 75, 100, 125, 150', () => {
  const s = game();
  const st = [5, 15, 25, 35];
  st.forEach((i, k) => {
    s.owners[i] = 'p2';
    assert.equal(rentFor(s, 5), [75, 100, 125, 150][k]);
  });
});

test('servicios: 4x o 10x los dados', () => {
  let s = roll(game({ pos: 5, owners: { 12: 'p2' } }), 3, 4);
  assert.equal(P(s, 'p1').money, 1500 - 28);
  s = roll(game({ pos: 5, owners: { 12: 'p2', 28: 'p2' } }), 3, 4);
  assert.equal(P(s, 'p1').money, 1500 - 70);
});

test('impuestos 200 y 100', () => {
  assert.equal(P(roll(game(), 1, 3), 'p1').money, 1300);
  assert.equal(P(roll(game({ pos: 35 }), 1, 2), 'p1').money, 1400);
});

test('ir a la cárcel: casilla 10 y multa de 50', () => {
  let s = roll(game({ pos: 25 }), 2, 3);
  assert.equal(P(s, 'p1').position, 10);
  assert.equal(s.turn.step, 'jail');
  assert.throws(() => apply(s, 'p1', 'endTurn'), GameError);
  s = apply(s, 'p1', 'payFine').state;
  assert.equal(P(s, 'p1').money, 1450);
  assert.equal(s.turn.step, 'done');
});

function withCard(deck, cardId, pos, a, b) {
  const s = game({ pos });
  s.decks[deck] = [cardId, ...s.decks[deck].filter((c) => c !== cardId)];
  return roll(s, a, b);
}

test('carta cobrar', () => {
  const s = withCard('chance', 3, 0, 3, 4); // Suerte en 7, +100
  assert.equal(P(s, 'p1').money, 1600);
  assert.equal(s.decks.chance.at(-1), 3);
});

test('carta pagar', () => {
  const s = withCard('chest', 3, 0, 1, 1); // Arca en 2, -200
  assert.equal(P(s, 'p1').money, 1300);
});

test('carta pagar a todos: 50 por rival (corregido)', () => {
  const s = withCard('chance', 4, 0, 3, 4);
  assert.equal(P(s, 'p1').money, 1400);
  assert.equal(P(s, 'p2').money, 1550);
  assert.equal(P(s, 'p3').money, 1550);
});

test('carta avanzar a Salida', () => {
  const s = withCard('chance', 5, 0, 3, 4);
  assert.equal(P(s, 'p1').position, 0);
  assert.equal(P(s, 'p1').money, 1700);
});

test('bancarrota termina la partida; patrimonio = dinero + precios (corregido)', () => {
  const s = roll(game({ money: 100 }), 1, 3); // impuesto 200
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.loserId, 'p1');
  const t = game();
  t.owners = { 39: 'p2' };
  assert.equal(netWorth(t, P(t, 'p2')), 1900);
});

test('terminar turno pasa al siguiente', () => {
  let s = roll(game(), 1, 3);
  s = apply(s, 'p1', 'endTurn').state;
  assert.equal(s.turn.playerId, 'p2');
  assert.equal(s.turn.step, 'roll');
});

test('el estado original no se modifica', () => {
  const s = game();
  roll(s, 1, 2);
  assert.equal(P(s, 'p1').position, 0);
});

test('bot: tira, compra 4/5, paga multa, termina', () => {
  const s = game();
  assert.equal(bot.nextAction(s), 'roll');
  s.turn.step = 'decide';
  assert.equal(bot.nextAction(s, () => 0.5), 'buy');
  assert.equal(bot.nextAction(s, () => 0.1), 'pass');
  s.turn.step = 'jail';
  assert.equal(bot.nextAction(s), 'payFine');
  s.turn.step = 'done';
  assert.equal(bot.nextAction(s), 'endTurn');
});

test('partidas simuladas entre 4 bots: sin errores ni dinero negativo', () => {
  let ended = 0;
  for (let g = 0; g < 30; g++) {
    let s = createGame('sim');
    ['a', 'b', 'c', 'd'].forEach((id) => addBot(s, id));
    s.hostId = 'a';
    s = apply(s, 'a', 'start').state;
    let n = 0;
    while (s.phase === 'turn' && n++ < 20000) s = apply(s, s.turn.playerId, bot.nextAction(s)).state;
    if (s.phase === 'ended') ended++;
    for (const p of s.players) assert.ok(p.money >= 0);
    assert.ok(Object.values(s.owners).every((id) => s.players.some((p) => p.id === id)));
  }
  console.log(`# ${ended}/30 partidas terminaron por bancarrota en 5000 turnos`);
});
