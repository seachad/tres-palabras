const actual = Number(document.getElementById('version-juego').dataset.id);
let pendiente = false;
let consultando = false;

/**
 * Recarga únicamente la portada sin editar. Conserva formularios y partidas.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @example
>>> aplicarActualizacion();
 */
function aplicarActualizacion() {
  if (!pendiente || document.hidden) return;
  const crear = document.getElementById('crear');
  const cantidad = document.getElementById('palabras-por-jugador');
  if (crear && !crear.disabled && !document.getElementById('codigo').value &&
      cantidad.value === cantidad.defaultValue && !document.querySelector('dialog[open], input:focus')) {
    location.reload();
  } else {
    document.getElementById('aviso-version').textContent = 'Nueva versión disponible. Se cargará al volver al inicio.';
  }
}

/**
 * Consulta la versión publicada sin caché y tolera interrupciones de red.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @example
>>> await comprobarVersion();
 */
async function comprobarVersion() {
  if (document.hidden || consultando || !actual) return;
  if (pendiente) return aplicarActualizacion();
  consultando = true;
  try {
    const respuesta = await fetch('/version.json', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (respuesta.ok && (await respuesta.json()).id > actual) {
      pendiente = true;
      aplicarActualizacion();
    }
  } catch {
    // Se reintenta al recuperar la conexión o en la siguiente comprobación.
  } finally {
    consultando = false;
  }
}

window.addEventListener('pageshow', comprobarVersion);
window.addEventListener('online', comprobarVersion);
document.addEventListener('visibilitychange', comprobarVersion);
new MutationObserver(aplicarActualizacion).observe(document.getElementById('app'), { childList: true });
setInterval(comprobarVersion, 60000);
