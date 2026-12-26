// Validación y forma de los datos de una sesión. Sin dependencias de Cloudflare, para poder probarlo con node.
import { PALABRAS_POR_DEFECTO, MAX_PALABRAS_POR_JUGADOR, cantidadPalabrasValida } from '../web/configuracion.js';

export const MAX_JUGADORES = 40;
export const MAX_NOMBRE = 30;
export const MAX_PALABRA = 40;
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin I, L, O, 0 ni 1, que se confunden

export function nuevoCodigo(rng = Math.random) {
  let c = '';
  for (let i = 0; i < 5; i++) c += LETRAS[Math.floor(rng() * LETRAS.length)];
  return c;
}

export function codigoValido(c) {
  return typeof c === 'string' && /^[A-Z0-9]{5}$/.test(c);
}

const limpiar = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function duracionValida(d) {
  const n = Number(d);
  return Number.isInteger(n) && n >= 15 && n <= 300 ? n : null;
}

/**
 * Valida los datos al unirse o editar, con la cantidad de palabras de la sesión.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} entrada Nombre, grupo y palabras enviados por el jugador.
 * @param {object} opciones Reglas de validación de la sesión.
 * @param {boolean} opciones.parcial Permite omitir campos al editar.
 * @param {number} opciones.palabrasPorJugador Número de palabras exigido; 3 por defecto.
 * @returns {object} Datos limpios, o un mensaje de error.
 * @example
>>> validarJugador({ nombre: 'Ana', grupo: 'A', palabras: ['sol', 'luna', 'mar'] });
 */
export function validarJugador(entrada, { parcial = false, palabrasPorJugador = PALABRAS_POR_DEFECTO } = {}) {
  const cantidad = cantidadPalabrasValida(palabrasPorJugador);
  if (cantidad === null) return { error: `El número de palabras por jugador debe ser un entero de 1 a ${MAX_PALABRAS_POR_JUGADOR}.` };
  const datos = {};
  if (!parcial || entrada.nombre !== undefined) {
    const nombre = limpiar(entrada.nombre, MAX_NOMBRE);
    if (!nombre) return { error: 'Escribe tu nombre.' };
    datos.nombre = nombre;
  }
  if (!parcial || entrada.grupo !== undefined) {
    if (entrada.grupo !== 'A' && entrada.grupo !== 'B') return { error: 'Elige el grupo A o el B.' };
    datos.grupo = entrada.grupo;
  }
  if (!parcial || entrada.palabras !== undefined) {
    if (!Array.isArray(entrada.palabras) || entrada.palabras.length !== cantidad) {
      return { error: `Debes escribir exactamente ${cantidad} ${cantidad === 1 ? 'palabra' : 'palabras'}.` };
    }
    const palabras = entrada.palabras.map(p => limpiar(p, MAX_PALABRA));
    if (palabras.some(p => !p)) return { error: cantidad === 1 ? 'Rellena la palabra.' : `Rellena las ${cantidad} palabras.` };
    const repetidas = new Set(palabras.map(p => p.toLocaleLowerCase('es'))).size !== cantidad;
    if (repetidas) return { error: 'Las palabras tienen que ser distintas.' };
    datos.palabras = palabras;
  }
  return { datos };
}

/**
 * Expone los datos públicos y los ajustes sin enseñar palabras ni tokens.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} sesion Sesión almacenada, también de versiones anteriores.
 * @returns {object} Vista pública con 3 palabras por jugador si falta ese ajuste.
 * @example
>>> vistaPublica(sesionGuardada);
 */
export function vistaPublica(sesion) {
  return {
    codigo: sesion.codigo,
    estado: sesion.estado,
    duracion: sesion.duracion,
    palabrasPorJugador: sesion.palabrasPorJugador ?? PALABRAS_POR_DEFECTO,
    jugadores: sesion.jugadores.map(({ id, nombre, grupo }) => ({ id, nombre, grupo })),
  };
}
