import test from 'node:test';
import assert from 'node:assert/strict';
import { validarJugador, vistaPublica, nuevoCodigo, codigoValido, duracionValida } from '../worker/logica.js';
import { cantidadPalabrasValida } from '../web/configuracion.js';

test('valida nombre, grupo y tres palabras distintas', () => {
  assert.ok(validarJugador({ nombre: ' Ana ', grupo: 'A', palabras: ['sol', 'luna', 'mar'] }).datos);
  assert.match(validarJugador({ nombre: '', grupo: 'A', palabras: ['a', 'b', 'c'] }).error, /nombre/);
  assert.match(validarJugador({ nombre: 'Ana', grupo: 'C', palabras: ['a', 'b', 'c'] }).error, /grupo/);
  assert.match(validarJugador({ nombre: 'Ana', grupo: 'A', palabras: ['a', 'b'] }).error, /3 palabras/);
  assert.match(validarJugador({ nombre: 'Ana', grupo: 'A', palabras: ['Sol', 'sol', 'c'] }).error, /distintas/);
  assert.deepEqual(validarJugador({ grupo: 'B' }, { parcial: true }).datos, { grupo: 'B' });
});

test('la vista pública no enseña palabras ni tokens', () => {
  const v = vistaPublica({ codigo: 'ABCDE', estado: 'abierta', duracion: 60, anfitrion: 'x',
    jugadores: [{ id: '1', token: 't', nombre: 'Ana', grupo: 'A', palabras: ['sol', 'luna', 'mar'] }] });
  const texto = JSON.stringify(v);
  assert.equal(v.palabrasPorJugador, 3, 'las sesiones antiguas conservan el valor por defecto');
  assert.ok(!texto.includes('sol') && !texto.includes('"t"') && !texto.includes('anfitrion'));
});

test('valida la cantidad elegida y mantiene palabras distintas y completas', () => {
  const entrada = { nombre: 'Ana', grupo: 'A', palabras: ['sol', 'luna', 'mar', 'tren', 'casa'] };
  assert.deepEqual(validarJugador(entrada, { palabrasPorJugador: 5 }).datos, entrada);
  assert.match(validarJugador(entrada).error, /3 palabras/);
  assert.match(validarJugador({ ...entrada, palabras: ['sol', 'luna', 'mar'] }, { palabrasPorJugador: 5 }).error, /5 palabras/);
  assert.match(validarJugador({ ...entrada, palabras: ['sol', 'luna', 'mar', 'tren', '  '] }, { palabrasPorJugador: 5 }).error, /5 palabras/);
  assert.match(validarJugador({ ...entrada, palabras: ['sol', 'luna', 'mar', 'tren', 'Sol'] }, { palabrasPorJugador: 5 }).error, /distintas/);
  assert.deepEqual(validarJugador({ grupo: 'B' }, { parcial: true, palabrasPorJugador: 5 }).datos, { grupo: 'B' });
  assert.deepEqual(validarJugador({ ...entrada, palabras: ['sol'] }, { palabrasPorJugador: 1 }).datos.palabras, ['sol']);
});

test('la cantidad de palabras exige un entero entre 1 y 30', () => {
  for (const cantidad of [1, 3, 5, 30]) assert.equal(cantidadPalabrasValida(cantidad), cantidad);
  assert.equal(cantidadPalabrasValida('5'), 5);
  for (const invalida of [undefined, null, true, false, {}, [], '', ' ', 'cinco', 0, -1, 2.5, 31, Infinity, NaN]) {
    assert.equal(cantidadPalabrasValida(invalida), null);
  }
});

test('códigos y duraciones', () => {
  for (let i = 0; i < 50; i++) assert.ok(codigoValido(nuevoCodigo()));
  assert.equal(duracionValida(60), 60);
  assert.equal(duracionValida(5), null);
  assert.equal(duracionValida('90'), 90);
});
