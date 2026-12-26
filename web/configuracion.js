// Ajustes compartidos por el navegador y la API.
export const PALABRAS_POR_DEFECTO = 3;
export const MAX_PALABRAS_POR_JUGADOR = 30;

/**
 * Valida la cantidad de palabras que debe aportar cada jugador.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {unknown} valor Cantidad numérica o texto con un número entero.
 * @returns {number|null} Cantidad de 1 a 30, o null si no es válida.
 * @example
>>> cantidadPalabrasValida('5');
>>> // Devuelve 5.
 */
export function cantidadPalabrasValida(valor) {
  if (typeof valor !== 'number' && typeof valor !== 'string') return null;
  const n = Number(valor);
  return Number.isInteger(n) && n >= 1 && n <= MAX_PALABRAS_POR_JUGADOR ? n : null;
}
