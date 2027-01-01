import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { Sesion } from '../worker/index.js';

/**
 * Prepara una sesión con almacenamiento aislado que copia sus datos como Cloudflare.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object|null} guardada Sesión inicial para comprobar compatibilidad; null crea un almacén vacío.
 * @returns {object} Instancia de Sesion y registros del almacén para las comprobaciones.
 * @example
>>> const { partida, registros } = prepararSesion();
 */
function prepararSesion(guardada = null) {
  const registros = new Map();
  if (guardada) registros.set('sesion', structuredClone(guardada));
  const storage = {
    /**
     * Lee una copia de un registro.
     * Generado por ChatGPT. Owner: Seachad - (FGV).
     * @param {string} clave Nombre del registro solicitado.
     * @returns {Promise<unknown>} Copia del registro, o undefined.
     * @example
>>> await storage.get('sesion');
     */
    async get(clave) { return structuredClone(registros.get(clave)); },
    /**
     * Guarda una copia de un registro.
     * Generado por ChatGPT. Owner: Seachad - (FGV).
     * @param {string} clave Nombre del registro de destino.
     * @param {unknown} valor Datos que se guardan.
     * @returns {Promise<void>}
     * @example
>>> await storage.put('sesion', datos);
     */
    async put(clave, valor) { registros.set(clave, structuredClone(valor)); },
    /**
     * Registra el vencimiento sin programar tareas reales.
     * Generado por ChatGPT. Owner: Seachad - (FGV).
     * @param {number} instante Vencimiento en milisegundos.
     * @returns {Promise<void>}
     * @example
>>> await storage.setAlarm(Date.now() + 1000);
     */
    async setAlarm(instante) { registros.set('alarma', instante); },
    /**
     * Vacía el almacenamiento de prueba.
     * Generado por ChatGPT. Owner: Seachad - (FGV).
     * No recibe parámetros.
     * @returns {Promise<void>}
     * @example
>>> await storage.deleteAll();
     */
    async deleteAll() { registros.clear(); },
  };
  return { partida: new Sesion({ storage }), registros };
}

/**
 * Envía una petición HTTP a la sesión sin servicios externos.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {Sesion} partida Sesión que procesa la petición.
 * @param {string} ruta Ruta de la API interna, como /crear o /jugadores.
 * @param {object} opciones Método HTTP, datos y token opcionales.
 * @param {string} opciones.method Método HTTP; GET por defecto.
 * @param {object} opciones.body Datos que se convierten a JSON.
 * @param {string} opciones.token Token del anfitrión o del propio jugador.
 * @returns {Promise<Response>} Respuesta HTTP de la sesión.
 * @example
>>> await pedir(partida, '/crear', { method: 'POST', body: { codigo: 'ABCDE' } });
 */
function pedir(partida, ruta, { method = 'GET', body, token } = {}) {
  return partida.fetch(new Request('https://sesion' + ruta, {
    method,
    headers: token ? { authorization: 'Bearer ' + token } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
}

test('crear conserva 3 por defecto y acepta la cantidad elegida', async () => {
  for (const entrada of [{}, { palabrasPorJugador: 1 }, { palabrasPorJugador: 5 }, { palabrasPorJugador: '30' }]) {
    const { partida, registros } = prepararSesion();
    const respuesta = await pedir(partida, '/crear', { method: 'POST', body: { codigo: 'ABCDE', ...entrada } });
    assert.equal(respuesta.status, 201);
    const datos = await respuesta.json();
    const cantidad = Number(entrada.palabrasPorJugador ?? 3);
    assert.equal(datos.palabrasPorJugador, cantidad);
    assert.equal(registros.get('sesion').palabrasPorJugador, cantidad);
    assert.equal((await (await pedir(partida, '/')).json()).palabrasPorJugador, cantidad);
  }
});

test('crear rechaza cantidades explícitas inválidas sin guardar la sesión', async () => {
  for (const cantidad of [0, -1, 31, 2.5, null, true, false, '', 'tres', [], {}]) {
    const { partida, registros } = prepararSesion();
    const respuesta = await pedir(partida, '/crear', {
      method: 'POST', body: { codigo: 'ABCDE', palabrasPorJugador: cantidad },
    });
    assert.equal(respuesta.status, 400);
    assert.equal(registros.has('sesion'), false);
    assert.equal(registros.has('alarma'), false);
  }
});

test('la API externa conserva palabrasPorJugador al crear la sesión', async () => {
  const { partida } = prepararSesion();
  const stub = {
    /**
     * Adapta la petición del Worker a la instancia de prueba.
     * Generado por ChatGPT. Owner: Seachad - (FGV).
     * @param {string|URL} url URL interna de la sesión.
     * @param {object} init Método, cabeceras y cuerpo de la petición.
     * @returns {Promise<Response>} Respuesta HTTP de la sesión.
     * @example
>>> await stub.fetch('https://sesion/', { method: 'GET' });
     */
    fetch(url, init) { return partida.fetch(new Request(url, init)); },
  };
  const recursos = new Map([['sesion', stub]]);
  const env = { SESIONES: { idFromName: String, get: recursos.get.bind(recursos, 'sesion') } };
  const respuesta = await worker.fetch(new Request('https://juego/api/sesiones', {
    method: 'POST', body: JSON.stringify({ duracion: 45, palabrasPorJugador: 5 }),
  }), env);
  assert.equal(respuesta.status, 201);
  const creada = await respuesta.json();
  assert.equal(creada.palabrasPorJugador, 5);
  assert.equal(creada.duracion, 45);
});

test('alta, edición, vista pública e inicio usan la cantidad de la sesión', async () => {
  const { partida } = prepararSesion();
  const creada = await (await pedir(partida, '/crear', {
    method: 'POST', body: { codigo: 'ABCDE', palabrasPorJugador: 5 },
  })).json();
  const entrada = { nombre: 'Ana', grupo: 'A', palabras: ['sol', 'luna', 'mar', 'tren', 'casa'] };
  const corta = await pedir(partida, '/jugadores', {
    method: 'POST', body: { ...entrada, palabras: entrada.palabras.slice(0, 3) },
  });
  assert.equal(corta.status, 400);
  const alta = await pedir(partida, '/jugadores', { method: 'POST', body: entrada });
  assert.equal(alta.status, 201);
  const jugador = await alta.json();
  assert.equal(jugador.palabrasPorJugador, 5);
  const ruta = '/jugadores/' + jugador.id;
  const incorrecta = await pedir(partida, ruta, {
    method: 'PATCH', token: jugador.token, body: { palabras: ['uno', 'dos', 'tres'] },
  });
  assert.equal(incorrecta.status, 400);
  const destino = jugador.jugadores[0].grupo === 'A' ? 'B' : 'A';
  const nuevas = ['uno', 'dos', 'tres', 'cuatro', 'cinco'];
  assert.equal((await pedir(partida, ruta, { method: 'PATCH', token: jugador.token, body: { palabras: nuevas } })).status, 200);
  assert.equal((await pedir(partida, ruta, { method: 'PATCH', token: creada.tokenAnfitrion, body: { grupo: destino } })).status, 200);

  const publica = await (await pedir(partida, '/')).json();
  assert.equal(publica.palabrasPorJugador, 5);
  assert.deepEqual(publica.jugadores, [{ id: jugador.id, nombre: 'Ana', grupo: destino }]);
  assert.equal(publica.tokenAnfitrion, undefined);
  assert.equal(publica.yo, undefined);
  const propia = await (await pedir(partida, '/', { token: jugador.token })).json();
  assert.deepEqual(propia.yo.palabras, nuevas);
  const ajustes = await pedir(partida, '/ajustes', {
    method: 'PATCH', token: creada.tokenAnfitrion, body: { duracion: 90, palabrasPorJugador: 7 },
  });
  assert.equal((await ajustes.json()).palabrasPorJugador, 5, 'la cantidad se elige solo al crear');
  const inicio = await pedir(partida, '/iniciar', { method: 'POST', token: creada.tokenAnfitrion });
  const iniciada = await inicio.json();
  assert.equal(iniciada.palabrasPorJugador, 5);
  assert.deepEqual(iniciada.jugadores[0].palabras, nuevas);
  assert.equal(iniciada.jugadores[0].grupo, destino);
  const tarde = await pedir(partida, ruta, { method: 'PATCH', token: creada.tokenAnfitrion, body: { grupo: entrada.grupo } });
  assert.equal(tarde.status, 409);
});

test('las sesiones antiguas siguen exigiendo tres palabras', async () => {
  const { partida } = prepararSesion({
    codigo: 'ABCDE', estado: 'abierta', duracion: 60, anfitrion: 'anfitrion', jugadores: [],
  });
  assert.equal((await (await pedir(partida, '/')).json()).palabrasPorJugador, 3);
  const entrada = { nombre: 'Ana', grupo: 'A', palabras: ['sol', 'luna', 'mar'] };
  assert.equal((await pedir(partida, '/jugadores', { method: 'POST', body: entrada })).status, 201);
  assert.equal((await pedir(partida, '/jugadores', {
    method: 'POST', body: { ...entrada, palabras: [...entrada.palabras, 'tren', 'casa'] },
  })).status, 400);
});

test('reparte sin elegir grupo, protege la asignación y equilibra las bajas', async () => {
  const { partida } = prepararSesion();
  const sala = await (await pedir(partida, '/crear', {
    method: 'POST', body: { codigo: 'ABCDE', palabrasPorJugador: 1 },
  })).json();
  const inscritos = [];
  for (const nombre of ['Ana', 'Paz', 'Leo', 'Max', 'Eva']) {
    const body = { nombre, palabras: ['sol'] };
    if (inscritos.length === 1) body.grupo = inscritos[0].jugadores[0].grupo;
    const alta = await pedir(partida, '/jugadores', { method: 'POST', body });
    assert.equal(alta.status, 201);
    const jugador = await alta.json();
    inscritos.push(jugador);
    const a = jugador.jugadores.filter(j => j.grupo === 'A').length;
    assert.equal(Math.abs(2 * a - inscritos.length), inscritos.length % 2);
  }
  const primero = inscritos[0];
  const grupo = primero.jugadores[0].grupo;
  const cambio = await pedir(partida, '/jugadores/' + primero.id, {
    method: 'PATCH', token: primero.token, body: { nombre: 'Inés', grupo: grupo === 'A' ? 'B' : 'A' },
  });
  const editado = (await cambio.json()).jugadores[0];
  assert.equal(editado.nombre, 'Inés');
  assert.equal(editado.grupo, grupo);
  const lista = inscritos[4].jugadores;
  const baja = lista.find(j => j.grupo !== lista[4].grupo);
  const salida = await pedir(partida, '/jugadores/' + baja.id, { method: 'DELETE', token: sala.tokenAnfitrion });
  const restantes = (await salida.json()).jugadores;
  assert.equal(restantes.length, 4);
  assert.equal(restantes.filter(j => j.grupo === 'A').length, 2);
});
