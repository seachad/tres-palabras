// Motor del juego «Tres palabras». Sin dependencias: se usa en el navegador y en las pruebas (node --test).
// Todo el estado es un objeto JSON serializable, para poder guardarlo en el móvil y recuperarlo si se recarga.
import { PALABRAS_POR_DEFECTO, MAX_PALABRAS_POR_JUGADOR, cantidadPalabrasValida } from './configuracion.js';

export const RONDAS = [
  { nombre: 'Explicar', regla: 'Explica la palabra con todas las palabras que quieras, sin decirla ni usar su raíz.' },
  { nombre: 'Una palabra', regla: 'Di una sola palabra relacionada. Nada más.' },
  { nombre: 'Mímica', regla: 'Solo gestos. Sin hablar ni hacer sonidos.' },
];

export const GRUPOS = ['A', 'B'];

export function barajar(lista, rng = Math.random) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Crea una partida con la cantidad de palabras elegida por el anfitrión.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} opciones Configuración inicial de la partida.
 * @param {Array<object>} opciones.jugadores Jugadores con id, nombre, grupo y palabras.
 * @param {number} opciones.duracion Duración de cada turno en segundos; 60 por defecto.
 * @param {number} opciones.palabrasPorJugador Palabras por persona; 3 por defecto.
 * @param {Function} opciones.rng Generador aleatorio entre 0 y 1, con 1 excluido.
 * @returns {object} Estado inicial serializable de la partida.
 * @example
>>> nuevaPartida({ jugadores, palabrasPorJugador: 5 });
 */
export function nuevaPartida({ jugadores, duracion = 60, palabrasPorJugador = PALABRAS_POR_DEFECTO, rng = Math.random }) {
  const errores = validarJugadores(jugadores, palabrasPorJugador);
  if (errores.length) throw new Error(errores.join(' '));
  const palabras = [];
  for (const j of jugadores) {
    for (const texto of j.palabras) palabras.push({ id: palabras.length, texto: texto.trim(), autor: j.id });
  }
  const orden = {};
  for (const g of GRUPOS) orden[g] = barajar(jugadores.filter(j => j.grupo === g).map(j => j.id), rng);
  return {
    version: 1,
    duracion,
    palabrasPorJugador: cantidadPalabrasValida(palabrasPorJugador),
    jugadores: jugadores.map(({ id, nombre, grupo }) => ({ id, nombre, grupo })),
    palabras,
    orden,                       // en qué orden presenta cada jugador de cada grupo
    siguienteJugador: { A: 0, B: 0 },
    ronda: 0,
    mazo: barajar(palabras.map(p => p.id), rng),
    grupoTurno: rng() < 0.5 ? 'A' : 'B',
    puntos: { A: [0, 0, 0], B: [0, 0, 0] },
    fase: 'pasar',               // pasar → jugando → finTurno → (pasar | finRonda → pasar | fin)
    turno: null,
    historial: [],               // un registro por turno terminado
  };
}

/**
 * Comprueba los grupos y la cantidad de palabras que debe aportar cada persona.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {Array<object>} jugadores Jugadores con nombre, grupo y palabras.
 * @param {number} palabrasPorJugador Cantidad requerida por persona; 3 por defecto.
 * @returns {Array<string>} Errores encontrados; una lista vacía indica datos válidos.
 * @example
>>> validarJugadores(jugadores, 5);
 */
export function validarJugadores(jugadores, palabrasPorJugador = PALABRAS_POR_DEFECTO) {
  const errores = [];
  const cantidad = cantidadPalabrasValida(palabrasPorJugador);
  if (cantidad === null) return [`Elige entre 1 y ${MAX_PALABRAS_POR_JUGADOR} palabras por persona.`];
  for (const g of GRUPOS) {
    const n = jugadores.filter(j => j.grupo === g).length;
    if (n < 2) errores.push(`El grupo ${g} necesita al menos 2 jugadores (tiene ${n}).`);
  }
  for (const j of jugadores) {
    if (!Array.isArray(j.palabras) || j.palabras.length !== cantidad || j.palabras.some(p => !String(p).trim())) {
      errores.push(`${j.nombre || 'Un jugador'} debe aportar ${cantidad} ${cantidad === 1 ? 'palabra' : 'palabras'}.`);
    }
  }
  return errores;
}

export function presentador(s) {
  const lista = s.orden[s.grupoTurno];
  return s.jugadores.find(j => j.id === lista[s.siguienteJugador[s.grupoTurno] % lista.length]);
}

export function textoPalabra(s, id) {
  return s.palabras.find(p => p.id === id)?.texto ?? '';
}

/**
 * Inicia el turno y su reloj, con un registro de las recargas del mazo.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} s Estado de la partida que se modifica.
 * @param {number} ahora Instante de inicio en milisegundos.
 * @returns {object} El mismo estado con el turno iniciado.
 * @example
>>> empezarTurno(partida, Date.now());
 */
export function empezarTurno(s, ahora) {
  if (s.fase !== 'pasar') return s;
  const p = presentador(s);
  s.turno = {
    grupo: s.grupoTurno,
    jugador: p.id,
    ronda: s.ronda,
    aciertos: [],
    recargas: [],                // número de aciertos al completar cada vuelta del mazo
    actual: s.mazo.shift(),
    finEn: ahora + s.duracion * 1000,
  };
  s.fase = 'jugando';
  return s;
}

export function restante(s, ahora) {
  if (s.fase !== 'jugando') return 0;
  return Math.max(0, s.turno.finEn - ahora);
}

/**
 * Suma un acierto y repone las palabras agotadas sin reiniciar el reloj.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} s Estado de la partida que se modifica.
 * @param {number} ahora Instante del acierto en milisegundos.
 * @param {Function} rng Generador aleatorio entre 0 y 1, con 1 excluido.
 * @returns {object} El mismo estado con la siguiente palabra o el turno cerrado.
 * @example
>>> acertar(partida, Date.now());
 */
export function acertar(s, ahora, rng = Math.random) {
  if (s.fase !== 'jugando') return s;
  if (restante(s, ahora) <= 0) return tiempoAgotado(s, rng);
  const t = s.turno;
  t.aciertos.push(t.actual);
  s.puntos[t.grupo][t.ronda]++;
  if (!s.mazo.length) {
    // Las partidas guardadas antes de este cambio pueden no tener recargas.
    (t.recargas ??= []).push(t.aciertos.length);
    s.mazo = barajar(s.palabras.map(p => p.id), rng);
  }
  t.actual = s.mazo.shift();
  return s;
}

/**
 * Devuelve la última acertada y revoca su recarga del mazo, si la hubo.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} s Estado de la partida que se modifica.
 * @returns {object} El mismo estado con el acierto y su punto deshechos.
 * @example
>>> deshacer(partida);
 */
export function deshacer(s) {
  if (s.fase !== 'jugando' || !s.turno.aciertos.length) return s;
  const t = s.turno;
  if (t.recargas?.at(-1) === t.aciertos.length) {
    s.mazo = [];
    t.recargas.pop();
  } else if (t.actual !== null) s.mazo.unshift(t.actual);
  t.actual = t.aciertos.pop();
  s.puntos[t.grupo][t.ronda]--;
  return s;
}

/**
 * Devuelve la palabra pendiente y cierra la ronda si se completó alguna vuelta.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} s Estado de la partida que se modifica.
 * @param {Function} rng Generador aleatorio entre 0 y 1, con 1 excluido.
 * @returns {object} El mismo estado con el turno terminado.
 * @example
>>> tiempoAgotado(partida);
 */
export function tiempoAgotado(s, rng = Math.random) {
  if (s.fase !== 'jugando') return s;
  const t = s.turno;
  if (t.actual !== null) { s.mazo.push(t.actual); s.mazo = barajar(s.mazo, rng); t.actual = null; }
  cerrarTurno(s, Boolean(t.recargas?.length));
  return s;
}

/**
 * Registra el turno, rota el presentador y prepara el cambio de grupo.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} s Estado de la partida que se modifica.
 * @param {boolean} rondaTerminada Indica si se acertaron todas las palabras.
 * @returns {void}
 * @example
>>> cerrarTurno(partida, true);
 */
function cerrarTurno(s, rondaTerminada) {
  const t = s.turno;
  s.historial.push({ ronda: t.ronda, grupo: t.grupo, jugador: t.jugador, aciertos: t.aciertos.slice() });
  s.siguienteJugador[t.grupo]++;
  s.grupoTurno = t.grupo === 'A' ? 'B' : 'A';
  s.rondaTerminada = rondaTerminada;
  s.fase = 'finTurno';
}

// Tras la pantalla de fin de turno: pasa al siguiente turno, a la siguiente ronda o al final.
export function continuar(s, rng = Math.random) {
  if (s.fase === 'finTurno') {
    if (!s.rondaTerminada) { s.fase = 'pasar'; s.turno = null; return s; }
    if (s.ronda < RONDAS.length - 1) { s.fase = 'finRonda'; return s; }
    s.fase = 'fin'; s.turno = null; return s;
  }
  if (s.fase === 'finRonda') {
    s.ronda++;
    s.mazo = barajar(s.palabras.map(p => p.id), rng);
    s.rondaTerminada = false;
    s.fase = 'pasar'; s.turno = null;
  }
  return s;
}

export function totales(s) {
  const tot = {};
  for (const g of GRUPOS) tot[g] = s.puntos[g].reduce((a, b) => a + b, 0);
  return tot;
}

export function ganador(s) {
  const t = totales(s);
  if (t.A === t.B) return null;
  return t.A > t.B ? 'A' : 'B';
}
