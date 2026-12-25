import test from 'node:test';
import assert from 'node:assert/strict';
import * as J from '../web/juego.js';

const jugadores = [
  { id: 'a1', nombre: 'Ana', grupo: 'A', palabras: ['sol', 'luna', 'mar'] },
  { id: 'a2', nombre: 'Alba', grupo: 'A', palabras: ['tren', 'coche', 'avión'] },
  { id: 'b1', nombre: 'Bea', grupo: 'B', palabras: ['pera', 'uva', 'kiwi'] },
  { id: 'b2', nombre: 'Blas', grupo: 'B', palabras: ['rojo', 'azul', 'verde'] },
];
const semilla = (n = 1) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };

test('exige al menos dos jugadores por grupo y la cantidad de palabras configurada', () => {
  assert.throws(() => J.nuevaPartida({ jugadores: jugadores.slice(0, 3) }), /grupo B/);
  assert.throws(() => J.nuevaPartida({ jugadores: [...jugadores.slice(0, 3), { ...jugadores[3], palabras: ['x', ''] }] }), /3 palabras/);
});

test('mantiene tres palabras por persona cuando no se configura otra cantidad', () => {
  const p = J.nuevaPartida({ jugadores, rng: semilla(43) });
  assert.equal(p.palabrasPorJugador, 3);
  assert.equal(p.palabras.length, 12);
  assert.deepEqual(J.validarJugadores(jugadores), []);
});

test('admite una, cinco y treinta palabras por persona sin perder aportaciones', () => {
  for (const cantidad of [1, 5, 30]) {
    const participantes = jugadores.map(j => ({
      ...j,
      palabras: Array.from({ length: cantidad }, (_, i) => `${j.id}-${i + 1}`),
    }));
    const p = J.nuevaPartida({ jugadores: participantes, palabrasPorJugador: cantidad, rng: semilla(47) });

    assert.equal(p.palabrasPorJugador, cantidad);
    assert.equal(p.palabras.length, participantes.length * cantidad);
    assert.equal(new Set(p.mazo).size, participantes.length * cantidad);
    for (const j of participantes) {
      assert.deepEqual(p.palabras.filter(palabra => palabra.autor === j.id).map(palabra => palabra.texto), j.palabras);
    }
  }
});

test('rechaza cantidades inválidas y aportaciones que no coinciden con la configuración', () => {
  for (const cantidad of [0, -1, 31, 2.5, NaN, Infinity, null, 'cinco']) {
    assert.throws(() => J.nuevaPartida({ jugadores, palabrasPorJugador: cantidad }), /palabras/i);
  }
  const participantes = jugadores.map(j => ({
    ...j,
    palabras: Array.from({ length: 5 }, (_, i) => `${j.id}-${i + 1}`),
  }));
  for (const palabras of [['una', 'dos', 'tres', 'cuatro'], ['una', 'dos', 'tres', 'cuatro', 'cinco', 'seis'], ['una', 'dos', 'tres', 'cuatro', ' ']]) {
    const incompletos = [...participantes.slice(0, 3), { ...participantes[3], palabras }];
    assert.throws(() => J.nuevaPartida({ jugadores: incompletos, palabrasPorJugador: 5 }), /5 palabras/);
    assert.ok(J.validarJugadores(incompletos, 5).length > 0);
  }
});

test('una partida de cinco palabras por persona permite repetir y termina sus tres rondas', () => {
  const rng = semilla(53);
  const participantes = jugadores.map(j => ({
    ...j,
    palabras: Array.from({ length: 5 }, (_, i) => `${j.id}-${i + 1}`),
  }));
  const p = J.nuevaPartida({ jugadores: participantes, palabrasPorJugador: 5, rng });

  for (let ronda = 0; ronda < 3; ronda++) {
    const inicio = ronda * 61000;
    J.empezarTurno(p, inicio);
    for (let i = 0; i < 22; i++) J.acertar(p, inicio + 100 + i, rng);
    assert.equal(p.fase, 'jugando');
    assert.equal(new Set(p.turno.aciertos.slice(0, 20)).size, 20);
    assert.equal(p.turno.aciertos.length, 22);
    assert.equal(p.turno.finEn, inicio + 60000);
    J.acertar(p, p.turno.finEn, rng);
    J.continuar(p, rng);
    if (ronda < 2) {
      assert.equal(p.fase, 'finRonda');
      J.continuar(p, rng);
      assert.equal(p.ronda, ronda + 1);
      assert.equal(p.mazo.length, 20);
    }
  }

  assert.equal(p.fase, 'fin');
  assert.equal(p.palabrasPorJugador, 5);
  assert.equal(J.totales(p).A + J.totales(p).B, 66);
  assert.equal(p.historial.flatMap(turno => turno.aciertos).length, 66);
});

test('una partida completa termina tras tres rondas con palabras repetidas', () => {
  const rng = semilla(7);
  const p = J.nuevaPartida({ jugadores, duracion: 60, rng });
  assert.equal(p.palabras.length, 12);
  let t = 0, turnos = 0;
  while (p.fase !== 'fin') {
    if (p.fase === 'pasar') {
      J.empezarTurno(p, t); turnos++;
      // Cinco aciertos por turno: el tercer turno repite tres palabras.
      for (let i = 0; i < 5; i++) J.acertar(p, t + 1000, rng);
      assert.equal(p.fase, 'jugando', 'el turno dura hasta que acaba el tiempo');
      J.tiempoAgotado(p, rng);
    } else J.continuar(p, rng);
    t += 61000;
    assert.ok(turnos < 100);
  }
  for (let r = 0; r < 3; r++) {
    const aciertos = p.historial.filter(h => h.ronda === r).flatMap(h => h.aciertos);
    assert.equal(aciertos.length, 15, 'se cuentan también los aciertos repetidos');
    assert.equal(new Set(aciertos.slice(0, 12)).size, 12, 'primero se consumen todas las palabras');
    assert.equal(p.puntos.A[r] + p.puntos.B[r], aciertos.length);
  }
  const tot = J.totales(p);
  assert.equal(tot.A + tot.B, 45);
  assert.equal(turnos, 9);
});

test('los grupos alternan y los presentadores rotan dentro de cada grupo', () => {
  const p = J.nuevaPartida({ jugadores, rng: semilla(3) });
  const vistos = [];
  for (let i = 0; i < 4; i++) {
    vistos.push([p.grupoTurno, J.presentador(p).id]);
    J.empezarTurno(p, 0); J.tiempoAgotado(p); J.continuar(p);
  }
  assert.notEqual(vistos[0][0], vistos[1][0]);
  assert.equal(vistos[0][0], vistos[2][0]);
  assert.notEqual(vistos[0][1], vistos[2][1], 'el mismo grupo cambia de presentador');
});

test('al acabar el tiempo la palabra en juego vuelve al montón', () => {
  const p = J.nuevaPartida({ jugadores, rng: semilla(5) });
  J.empezarTurno(p, 0);
  const enJuego = p.turno.actual;
  J.tiempoAgotado(p);
  assert.ok(p.mazo.includes(enJuego));
  assert.equal(p.mazo.length, 12);
});

test('acertar con el tiempo agotado no suma y cierra el turno', () => {
  const p = J.nuevaPartida({ jugadores, duracion: 60, rng: semilla(9) });
  J.empezarTurno(p, 0);
  J.acertar(p, 61000);
  assert.equal(p.fase, 'finTurno');
  assert.equal(J.totales(p).A + J.totales(p).B, 0);
});

test('deshacer devuelve la última acertada y resta el punto', () => {
  const p = J.nuevaPartida({ jugadores, rng: semilla(11) });
  J.empezarTurno(p, 0);
  const primera = p.turno.actual;
  J.acertar(p, 100);
  const segunda = p.turno.actual;
  J.deshacer(p);
  assert.equal(p.turno.actual, primera);
  assert.equal(p.mazo[0], segunda);
  assert.equal(J.totales(p).A + J.totales(p).B, 0);
});

test('cada vuelta usa todas las palabras y continúa con el mismo reloj, grupo y ronda', () => {
  const rng = semilla(13);
  const p = J.nuevaPartida({ jugadores, duracion: 60, rng });
  J.empezarTurno(p, 1000);
  const { finEn, grupo, jugador, ronda } = p.turno;
  const ids = p.palabras.map(palabra => palabra.id);
  const vistas = [];

  for (let i = 0; i < 31; i++) {
    assert.ok(ids.includes(p.turno.actual), 'siempre hay una palabra válida');
    vistas.push(p.turno.actual);
    J.acertar(p, 2000 + i, rng);
    assert.equal(p.fase, 'jugando');
    assert.equal(p.turno.finEn, finEn);
    assert.equal(p.turno.grupo, grupo);
    assert.equal(p.turno.jugador, jugador);
    assert.equal(p.grupoTurno, grupo);
    assert.equal(p.ronda, ronda);
  }

  assert.deepEqual(new Set(vistas.slice(0, 12)), new Set(ids));
  assert.deepEqual(new Set(vistas.slice(12, 24)), new Set(ids));
  assert.equal(new Set(vistas.slice(24)).size, 7);
  assert.equal(new Set([p.turno.actual, ...p.mazo]).size, 5);
  assert.equal(p.puntos[grupo][ronda], 31);
  assert.deepEqual(p.turno.aciertos, vistas);
  assert.equal(p.historial.length, 0);
});

test('acertar la última palabra justo al vencer el reloj no suma ni recarga', () => {
  const rng = semilla(17);
  const p = J.nuevaPartida({ jugadores, rng });
  J.empezarTurno(p, 0);
  for (let i = 0; i < 11; i++) J.acertar(p, 100 + i, rng);
  const ultima = p.turno.actual;

  J.acertar(p, p.turno.finEn, rng);

  assert.equal(p.fase, 'finTurno');
  assert.equal(J.totales(p).A + J.totales(p).B, 11);
  assert.deepEqual(p.mazo, [ultima]);
  assert.equal(p.rondaTerminada, false);
  J.continuar(p, rng);
  assert.equal(p.fase, 'pasar');
  assert.equal(p.ronda, 0);
});

test('el reloj cierra una ronda reciclada sin puntuar el toque tardío ni duplicar el historial', () => {
  const rng = semilla(19);
  const p = J.nuevaPartida({ jugadores, rng });
  J.empezarTurno(p, 0);
  for (let i = 0; i < 14; i++) J.acertar(p, 100 + i, rng);

  J.acertar(p, p.turno.finEn, rng);
  J.acertar(p, 61000, rng);
  J.tiempoAgotado(p, rng);

  assert.equal(p.fase, 'finTurno');
  assert.equal(p.rondaTerminada, true);
  assert.equal(J.totales(p).A + J.totales(p).B, 14);
  assert.equal(p.historial.length, 1);
  assert.equal(p.historial[0].aciertos.length, 14);
  J.continuar(p, rng);
  assert.equal(p.fase, 'finRonda');
  J.continuar(p, rng);
  assert.equal(p.fase, 'pasar');
  assert.equal(p.ronda, 1);
  assert.equal(new Set(p.mazo).size, 12);
});

test('deshacer el primer agotamiento restaura la última palabra y mantiene la ronda abierta', () => {
  const rng = semilla(23);
  const p = J.nuevaPartida({ jugadores, rng });
  J.empezarTurno(p, 0);
  for (let i = 0; i < 11; i++) J.acertar(p, 100 + i, rng);
  const ultima = p.turno.actual;
  J.acertar(p, 200, rng);

  J.deshacer(p);

  assert.equal(p.turno.actual, ultima);
  assert.deepEqual(p.mazo, []);
  assert.equal(p.turno.aciertos.length, 11);
  assert.equal(J.totales(p).A + J.totales(p).B, 11);
  J.tiempoAgotado(p, rng);
  assert.equal(p.rondaTerminada, false);
  assert.deepEqual(p.mazo, [ultima]);
  J.continuar(p, rng);
  assert.equal(p.fase, 'pasar');
  assert.equal(p.ronda, 0);
});

test('deshacer el segundo agotamiento conserva la primera vuelta completada', () => {
  const rng = semilla(29);
  const p = J.nuevaPartida({ jugadores, rng });
  J.empezarTurno(p, 0);
  for (let i = 0; i < 23; i++) J.acertar(p, 100 + i, rng);
  const ultima = p.turno.actual;
  J.acertar(p, 200, rng);

  J.deshacer(p);

  assert.equal(p.turno.actual, ultima);
  assert.deepEqual(p.mazo, []);
  assert.equal(J.totales(p).A + J.totales(p).B, 23);
  J.tiempoAgotado(p, rng);
  assert.equal(p.rondaTerminada, true);
  J.continuar(p, rng);
  assert.equal(p.fase, 'finRonda');
});

test('se puede deshacer la última palabra cuando las anteriores se acertaron en otro turno', () => {
  const rng = semilla(31);
  const p = J.nuevaPartida({ jugadores, rng });
  J.empezarTurno(p, 0);
  for (let i = 0; i < 11; i++) J.acertar(p, 100 + i, rng);
  J.tiempoAgotado(p, rng);
  J.continuar(p, rng);
  J.empezarTurno(p, 61000);
  const ultima = p.turno.actual;
  J.acertar(p, 62000, rng);

  J.deshacer(p);

  assert.equal(p.turno.actual, ultima);
  assert.deepEqual(p.mazo, []);
  assert.equal(p.turno.aciertos.length, 0);
  assert.equal(p.puntos[p.turno.grupo][0], 0);
  assert.equal(J.totales(p).A + J.totales(p).B, 11);
  J.tiempoAgotado(p, rng);
  assert.equal(p.rondaTerminada, false);
  J.continuar(p, rng);
  J.empezarTurno(p, 122000);
  assert.equal(p.turno.actual, ultima);
  J.acertar(p, 123000, rng);
  J.tiempoAgotado(p, rng);
  assert.equal(p.rondaTerminada, true);
});

test('recuperar una partida antigua permite reciclar, guardar y deshacer cruzando la recarga', () => {
  const rng = semilla(37);
  let p = J.nuevaPartida({ jugadores, rng });
  J.empezarTurno(p, 0);
  for (let i = 0; i < 11; i++) J.acertar(p, 100 + i, rng);
  const ultima = p.turno.actual;
  delete p.turno.recargas;
  p = JSON.parse(JSON.stringify(p));
  J.acertar(p, 200, rng);
  p = JSON.parse(JSON.stringify(p));
  J.acertar(p, 300, rng);
  J.acertar(p, 400, rng);

  J.deshacer(p);
  J.deshacer(p);
  J.deshacer(p);

  assert.equal(p.turno.actual, ultima);
  assert.equal(p.turno.finEn, 60000);
  assert.deepEqual(p.mazo, []);
  assert.equal(J.totales(p).A + J.totales(p).B, 11);
  J.tiempoAgotado(p, rng);
  assert.equal(p.rondaTerminada, false);
});

test('una partida antigua sin recargas permite deshacer y terminar un turno sin agotar palabras', () => {
  const p = J.nuevaPartida({ jugadores, rng: semilla(41) });
  J.empezarTurno(p, 0);
  const primera = p.turno.actual;
  J.acertar(p, 100);
  delete p.turno.recargas;

  J.deshacer(p);
  assert.equal(p.turno.actual, primera);
  J.tiempoAgotado(p);

  assert.equal(p.rondaTerminada, false);
  assert.equal(J.totales(p).A + J.totales(p).B, 0);
  assert.equal(new Set(p.mazo).size, 12);
  J.continuar(p);
  assert.equal(p.fase, 'pasar');
});
