'use strict';
// Tirada de dados. `rng` devuelve un número en [0, 1); se inyecta en pruebas.
function rollDie(rng = Math.random) {
  return 1 + Math.floor(rng() * 6);
}
function rollDice(rng = Math.random) {
  return [rollDie(rng), rollDie(rng)];
}
// Generador repetible para pruebas: devuelve los valores de dado indicados en orden.
function fixedDice(values) {
  let i = 0;
  return () => {
    const v = values[i++ % values.length];
    return (v - 1) / 6 + 0.0001;
  };
}
module.exports = { rollDie, rollDice, fixedDice };
