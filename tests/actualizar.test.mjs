import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('una pestaña abierta respeta el turno y los datos escritos antes de actualizar la portada', async () => {
  const elementos = {
    'version-juego': { dataset: { id: '10' } }, 'aviso-version': {},
    'palabras-por-jugador': { value: '3', defaultValue: '3' }, codigo: { value: '' }
  };
  let comprobar, pintar, recargas = 0, id = 10;
  const eventos = { addEventListener() {} };
  runInNewContext(readFileSync('web/actualizar.js', 'utf8'), {
    document: { ...eventos, getElementById: k => elementos[k], querySelector: () => null },
    window: eventos, location: { reload: () => recargas++ }, AbortSignal,
    MutationObserver: function (callback) { pintar = callback; this.observe = () => {}; },
    setInterval: callback => { comprobar = callback; },
    fetch: async (ruta, opciones) => ({ ok: ruta === '/version.json' && opciones.cache === 'no-store', json: async () => ({ id }) })
  });
  await comprobar();
  assert.equal(elementos['aviso-version'].textContent, undefined);
  id++;
  await comprobar();
  assert.match(elementos['aviso-version'].textContent, /Nueva versión/);
  elementos.crear = {};
  elementos.codigo.value = 'ABCDE';
  pintar();
  assert.equal(recargas, 0);
  elementos.codigo.value = '';
  pintar();
  assert.equal(recargas, 1);
});
