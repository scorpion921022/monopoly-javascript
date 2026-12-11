'use strict';
// Decisiones de la PC: igual que el original (compra con probabilidad 4/5 si le alcanza).
function nextAction(state, rng = Math.random) {
  if (state.phase !== 'turn') return null;
  switch (state.turn.step) {
    case 'roll': return 'roll';
    case 'decide': return Math.floor(rng() * 5) > 0 ? 'buy' : 'pass';
    case 'jail': return 'payFine';
    case 'done': return 'endTurn';
    default: return null;
  }
}
module.exports = { nextAction };
