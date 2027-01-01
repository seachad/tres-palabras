import * as J from './juego.js';
import { PALABRAS_POR_DEFECTO, MAX_PALABRAS_POR_JUGADOR, cantidadPalabrasValida } from './configuracion.js';

const app = document.getElementById('app');
const API = '/api/sesiones';
const CLAVE_PARTIDA = 'tp-partida';

// ---------- utilidades ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const guardar = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const $ = sel => app.querySelector(sel);

async function api(ruta, { method = 'GET', token, body } = {}) {
  const r = await fetch(API + ruta, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error || 'Algo ha fallado. Inténtalo de nuevo.');
  return datos;
}

let sondeo = null;
function pararSondeo() { clearInterval(sondeo); sondeo = null; }
function sondear(fn, ms = 2000) { pararSondeo(); fn(); sondeo = setInterval(fn, ms); }

let reloj = null;
function pararReloj() { clearInterval(reloj); reloj = null; }

function pintar(html) { pararReloj(); app.innerHTML = html; window.scrollTo(0, 0); }

document.getElementById('btn-ayuda').onclick = () => document.getElementById('dlg-ayuda').showModal();

// ---------- inicio ----------
/**
 * Muestra el inicio y permite elegir las palabras por persona antes de crear.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {string} error Mensaje de error que se muestra, si lo hay.
 * @param {number} palabrasPorJugador Cantidad inicial del selector; 3 por defecto.
 * @returns {void}
 * @example
>>> inicio();
 */
function inicio(error = '', palabrasPorJugador = PALABRAS_POR_DEFECTO) {
  pararSondeo();
  const partida = leer(CLAVE_PARTIDA);
  pintar(`
    <div class="logo">🎲</div>
    <h1>Tres palabras</h1>
    <p class="suave">Cada persona aporta palabras. En tres rondas hay que adivinarlas: explicándolas, con una sola palabra y con mímica.</p>
    ${partida && partida.fase !== 'fin' ? `<p><button class="btn ancho" id="seguir">Seguir la partida en curso</button></p>` : ''}
    <div class="campos">
      <label for="palabras-por-jugador">Palabras por persona</label>
      <input type="number" id="palabras-por-jugador" min="1" max="${MAX_PALABRAS_POR_JUGADOR}" step="1" value="${esc(palabrasPorJugador)}" inputmode="numeric" required aria-describedby="ayuda-palabras">
      <span class="suave pequeno" id="ayuda-palabras">De 1 a ${MAX_PALABRAS_POR_JUGADOR}. Con 4 personas y 5 palabras por persona, jugaréis con 20 palabras.</span>
    </div>
    <button class="redondo" id="crear">Crear<br>partida</button>
    <p><b>¿Te han pasado un código?</b></p>
    <div class="fila">
      <input type="text" id="codigo" class="codigo-input" maxlength="5" placeholder="CÓDIGO" autocomplete="off" aria-label="Código de la partida">
      <button class="btn" id="unirme" style="flex:0 0 auto">Unirme</button>
    </div>
    <p class="error">${esc(error)}</p>
    <p class="suave pequeno">Gratis, sin registro. Las palabras se borran a las 24 horas.</p>
  `);
  $('#seguir')?.addEventListener('click', jugar);
  $('#crear').onclick = crear;
  const ir = () => {
    const c = $('#codigo').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{5}$/.test(c)) return inicio('El código tiene 5 letras o números.');
    location.search = '?s=' + c;
  };
  $('#unirme').onclick = ir;
  $('#codigo').onkeydown = e => { if (e.key === 'Enter') ir(); };
}

/**
 * Crea la sesión con la cantidad de palabras elegida y abre la sala.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * No recibe parámetros; lee el selector de la pantalla de inicio.
 * @returns {Promise<void>} Finaliza al crear la sesión o mostrar el error.
 * @example
>>> await crear();
 */
async function crear() {
  const entrada = $('#palabras-por-jugador');
  if (!entrada.reportValidity()) return;
  const palabrasPorJugador = cantidadPalabrasValida(entrada.value);
  if (palabrasPorJugador === null) return inicio(`Elige entre 1 y ${MAX_PALABRAS_POR_JUGADOR} palabras por persona.`);
  $('#crear').disabled = true;
  try {
    const s = await api('', { method: 'POST', body: { duracion: 60, palabrasPorJugador } });
    guardar('tp-anfitrion-' + s.codigo, s.tokenAnfitrion);
    history.pushState(null, '', '?s=' + s.codigo);
    sala(s.codigo);
  } catch (e) { inicio(e.message, palabrasPorJugador); }
}

// ---------- formulario de jugador (se usa para unirse y para añadir a alguien desde el móvil del anfitrión) ----------
/**
 * Muestra los datos del jugador con tantos campos como exige la sesión.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {object} opciones Configuración del formulario.
 * @param {string} opciones.titulo Título que se muestra.
 * @param {string} opciones.boton Texto del botón de envío.
 * @param {object} opciones.valores Datos del jugador que se edita, si existen.
 * @param {number} opciones.palabrasPorJugador Cantidad de palabras de la sesión.
 * @param {Function} opciones.alEnviar Acción que recibe los datos completados.
 * @param {Function} opciones.alCancelar Acción opcional al cancelar.
 * @returns {void}
 * @example
>>> formJugador({ titulo: 'Únete', boton: 'Enviar', palabrasPorJugador: 5, alEnviar });
 */
function formJugador({ titulo, boton, valores = {}, palabrasPorJugador = PALABRAS_POR_DEFECTO, alEnviar, alCancelar }) {
  const v = { nombre: '', palabras: Array(palabrasPorJugador).fill(''), ...valores };
  pintar(`
    <h2>${esc(titulo)}</h2>
    <form id="f" class="campos" autocomplete="off">
      <label for="nombre">Nombre</label>
      <input type="text" id="nombre" maxlength="30" value="${esc(v.nombre)}" required>
      <p class="suave pequeno">El juego reparte a los jugadores automáticamente entre los grupos A y B.</p>
      <label>${palabrasPorJugador === 1 ? 'Tu palabra' : `Tus ${palabrasPorJugador} palabras`} <span class="suave pequeno">(nadie más las ve)</span></label>
      ${Array.from({ length: palabrasPorJugador }, (_, i) => `<input type="text" class="pal" maxlength="40" placeholder="Palabra ${i + 1}" aria-label="Palabra ${i + 1}" value="${esc(v.palabras[i])}" required>`).join('')}
      <p class="error" id="err"></p>
      <button class="btn ancho" type="submit">${esc(boton)}</button>
    </form>
    ${alCancelar ? '<button class="enlace" id="cancelar">Cancelar</button>' : ''}
  `);
  $('#cancelar')?.addEventListener('click', alCancelar);
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const datos = { nombre: $('#nombre').value, palabras: [...app.querySelectorAll('.pal')].map(i => i.value) };
    $('#f button[type=submit]').disabled = true;
    try { await alEnviar(datos); }
    catch (err) { $('#err').textContent = err.message; $('#f button[type=submit]').disabled = false; }
  };
}

// ---------- jugador que se une desde su móvil ----------
async function unirse(codigo) {
  const clave = 'tp-jugador-' + codigo;
  const yo = leer(clave);
  let s;
  try { s = await api('/' + codigo, { token: yo?.token }); }
  catch (e) { history.replaceState(null, '', location.pathname); return inicio(e.message); }

  if (s.yo) return espera(codigo);
  if (s.estado !== 'abierta') return mensaje('La partida ya ha empezado', 'Ya no se pueden añadir palabras a esta sesión.');
  formJugador({
    titulo: 'Únete a la partida ' + codigo,
    boton: 'Enviar mis palabras',
    palabrasPorJugador: s.palabrasPorJugador ?? PALABRAS_POR_DEFECTO,
    alEnviar: async datos => {
      const r = await api('/' + codigo + '/jugadores', { method: 'POST', body: datos });
      guardar(clave, { id: r.id, token: r.token });
      espera(codigo);
    },
  });
}

function espera(codigo) {
  const yo = leer('tp-jugador-' + codigo);
  sondear(async () => {
    let s;
    try { s = await api('/' + codigo, { token: yo.token }); } catch (e) { return; }
    if (!s.yo) { guardar('tp-jugador-' + codigo, null); pararSondeo(); return unirse(codigo); }
    if (s.estado !== 'abierta') {
      pararSondeo();
      return mensaje('¡Empieza la partida!', 'Ya podéis jugar con el móvil del anfitrión. Guarda el tuyo y atento a tu turno.');
    }
    pintar(`
      <div class="logo">✅</div>
      <h2>¡Listo, ${esc(s.yo.nombre)}!</h2>
      <p>Estás en el <span class="chip ${s.yo.grupo}">grupo ${s.yo.grupo}</span>. Tus palabras: <b>${s.yo.palabras.map(esc).join(' · ')}</b></p>
      <p class="suave">Espera a que el anfitrión empiece la partida. Se juega con su móvil.</p>
      ${listaGrupos(s)}
      <button class="btn sec" id="editar">Cambiar mis datos</button>
    `);
    $('#editar').onclick = () => {
      pararSondeo();
      formJugador({
        titulo: 'Cambia tus datos', boton: 'Guardar', valores: s.yo,
        palabrasPorJugador: s.palabrasPorJugador ?? PALABRAS_POR_DEFECTO,
        alEnviar: async d => { await api('/' + codigo + '/jugadores/' + yo.id, { method: 'PATCH', token: yo.token, body: d }); espera(codigo); },
        alCancelar: () => espera(codigo),
      });
    };
  }, 2500);
}

function mensaje(titulo, texto) {
  pararSondeo();
  pintar(`<div class="logo">🎲</div><h2>${esc(titulo)}</h2><p>${esc(texto)}</p>
    <button class="btn sec" id="volver">Volver al inicio</button>`);
  $('#volver').onclick = () => { history.replaceState(null, '', location.pathname); inicio(); };
}

function listaGrupos(s, { anfitrion = false } = {}) {
  const col = g => {
    const js = s.jugadores.filter(j => j.grupo === g);
    return `<div class="col ${g}"><h3>Grupo ${g} · ${js.length}</h3><ul>
      ${js.map(j => `<li><span>${esc(j.nombre)}</span>${anfitrion ? `
        <button class="mini" data-mover="${j.id}" data-g="${g === 'A' ? 'B' : 'A'}" aria-label="Pasar a ${esc(j.nombre)} al grupo ${g === 'A' ? 'B' : 'A'}">⇄</button>
        <button class="mini" data-quitar="${j.id}" aria-label="Quitar a ${esc(j.nombre)}">✕</button>` : ''}</li>`).join('') || '<li class="suave">Nadie todavía</li>'}
    </ul></div>`;
  };
  return `<div class="cols">${col('A')}${col('B')}</div>`;
}

// ---------- sala del anfitrión ----------
function sala(codigo) {
  const token = leer('tp-anfitrion-' + codigo);
  const enlace = location.origin + location.pathname + '?s=' + codigo;
  let ultimo = '';
  sondear(async () => {
    let s;
    try { s = await api('/' + codigo, { token }); } catch (e) { pararSondeo(); return inicio(e.message); }
    const firma = JSON.stringify(s);
    if (firma === ultimo) return;
    ultimo = firma;
    const faltan = J.GRUPOS.filter(g => s.jugadores.filter(j => j.grupo === g).length < 2);
    const palabrasPorJugador = s.palabrasPorJugador ?? PALABRAS_POR_DEFECTO;
    pintar(`
      <h2>Tu partida</h2>
      <p class="suave">Que cada uno entre en esta web con el código, o compárteles el enlace:</p>
      <div class="codigo">${esc(codigo)}</div>
      <p class="suave pequeno">${palabrasPorJugador} ${palabrasPorJugador === 1 ? 'palabra' : 'palabras'} por persona</p>
      <div class="fila">
        <button class="btn sec" id="compartir">Compartir enlace</button>
        <button class="btn sec" id="copiar">Copiar</button>
      </div>
      <p class="suave pequeno">Pulsa ⇄ junto a un nombre para cambiarlo de equipo antes de empezar.</p>
      ${listaGrupos(s, { anfitrion: true })}
      <button class="btn sec ancho" id="anadir">+ Añadir jugador en este móvil</button>
      <div class="ajuste">
        <span>Tiempo por turno</span>
        <button class="btn sec" id="menos" aria-label="Menos tiempo">−</button>
        <b>${s.duracion} s</b>
        <button class="btn sec" id="mas" aria-label="Más tiempo">+</button>
      </div>
      <p class="suave pequeno">${faltan.length ? `Hacen falta al menos 2 jugadores en ${faltan.map(g => 'el grupo ' + g).join(' y ')}.` : `${s.jugadores.length} jugadores · ${s.jugadores.length * palabrasPorJugador} palabras`}</p>
      <button class="redondo" id="empezar" ${faltan.length ? 'disabled' : ''}>Empezar</button>
      <p class="error" id="err"></p>
    `);
    $('#compartir').onclick = async () => {
      if (navigator.share) { try { await navigator.share({ title: 'Tres palabras', text: 'Únete a la partida ' + codigo, url: enlace }); } catch {} }
      else copiar();
    };
    const copiar = async () => { try { await navigator.clipboard.writeText(enlace); $('#copiar').textContent = '¡Copiado!'; } catch { prompt('Copia el enlace:', enlace); } };
    $('#copiar').onclick = copiar;
    app.querySelectorAll('[data-mover]').forEach(b => b.onclick = () => accion(() =>
      api(`/${codigo}/jugadores/${b.dataset.mover}`, { method: 'PATCH', token, body: { grupo: b.dataset.g } })));
    app.querySelectorAll('[data-quitar]').forEach(b => b.onclick = () => {
      if (confirm('¿Quitar a este jugador y sus palabras?')) accion(() => api(`/${codigo}/jugadores/${b.dataset.quitar}`, { method: 'DELETE', token }));
    });
    const cambiarTiempo = d => accion(() => api(`/${codigo}/ajustes`, { method: 'PATCH', token, body: { duracion: Math.min(300, Math.max(15, s.duracion + d)) } }));
    $('#menos').onclick = () => cambiarTiempo(-15);
    $('#mas').onclick = () => cambiarTiempo(15);
    $('#anadir').onclick = () => {
      pararSondeo();
      formJugador({
        titulo: 'Añadir jugador', boton: 'Añadir', palabrasPorJugador,
        alEnviar: async d => { await api('/' + codigo + '/jugadores', { method: 'POST', body: d }); sala(codigo); },
        alCancelar: () => sala(codigo),
      });
    };
    $('#empezar').onclick = () => empezar(codigo, token);
  });

  async function accion(fn) {
    try { await fn(); ultimo = ''; } catch (e) { const err = $('#err'); if (err) err.textContent = e.message; }
  }
}

async function empezar(codigo, token) {
  $('#empezar').disabled = true;
  sonar('inicio');
  try {
    const s = await api('/' + codigo + '/iniciar', { method: 'POST', token });
    pararSondeo();
    const partida = J.nuevaPartida({ jugadores: s.jugadores, duracion: s.duracion, palabrasPorJugador: s.palabrasPorJugador ?? PALABRAS_POR_DEFECTO });
    partida.codigo = codigo;
    guardar(CLAVE_PARTIDA, partida);
    jugar();
  } catch (e) { $('#err').textContent = e.message; $('#empezar').disabled = false; }
}

// ---------- el juego, en el móvil del anfitrión ----------
let bloqueo = null;
async function mantenerPantalla(si) {
  try {
    if (si && !bloqueo && 'wakeLock' in navigator) bloqueo = await navigator.wakeLock.request('screen');
    if (!si && bloqueo) { await bloqueo.release(); bloqueo = null; }
  } catch {}
}

let audio = null;
let efectosActivos = leer('tp-efectos') !== false;
const controlSonido = document.getElementById('btn-sonido');

// Cada impulso indica retardo y duración en ms, Hz iniciales y finales, volumen y onda.
const efectos = {
  inicio: [[0,145,145,570,.14,'triangle'],[110,130,420,870,.10],[210,200,880,1320,.09]],
  palabra: [[0,75,395,1020,.065],[20,55,250,155,.05,'triangle']],
  acierto: [[0,115,920,930,.13],[85,190,1390,1410,.13],[85,120,2780,2820,.035]],
  deshacer: [[0,155,790,245,.09,'triangle']],
  reloj: [[0,65,880,850,.10]],
  tiempo: [[0,240,350,185,.15,'triangle'],[235,300,285,120,.15,'triangle']],
  ronda: [[0,120,180,90,.16],[80,120,240,120,.14],[160,120,320,160,.12],[250,390,490,1460,.12,'triangle']],
  final: [[0,190,170,690,.15],[130,230,320,1050,.11],[275,290,625,1480,.09],[420,420,980,990,.09],[420,450,1470,1490,.065],[530,380,1960,1970,.045]]
};

/**
 * Sintetiza un efecto breve con el reloj de audio del navegador.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {string} nombre Evento del juego que activa el efecto.
 * @param {number} espera Retardo inicial en milisegundos para separar dos señales.
 * @example
>>> sonar('palabra', 150);
 */
function sonar(nombre, espera = 0) {
  if (!efectosActivos) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume().catch(() => {});
    const base = audio.currentTime + espera / 1000;
    for (const [retardo, ms, desde, hasta, nivel, onda = 'sine'] of efectos[nombre]) {
      const t = base + retardo / 1000, fin = t + ms / 1000;
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = onda;
      o.frequency.setValueAtTime(desde, t);
      o.frequency.exponentialRampToValueAtTime(hasta, t + ms * .0008);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(nivel, t + .005);
      g.gain.exponentialRampToValueAtTime(.0001, fin);
      o.connect(g); g.connect(audio.destination);
      o.start(t); o.stop(fin);
    }
  } catch {
    // El reloj y la puntuación funcionan también sin salida de audio.
  }
}

/**
 * Refleja la preferencia de efectos sin modificar la voz de los turnos.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @example
>>> mostrarSonido();
 */
function mostrarSonido() {
  controlSonido.textContent = efectosActivos ? '🔊 Efectos' : '🔇 Efectos';
  controlSonido.setAttribute('aria-pressed', String(efectosActivos));
}

mostrarSonido();
controlSonido.onclick = () => {
  efectosActivos = !efectosActivos;
  guardar('tp-efectos', efectosActivos);
  mostrarSonido();
  if (efectosActivos) sonar('palabra');
  else if (audio) {
    audio.close().catch(() => {});
    audio = null;
  }
};

/**
 * Anuncia al siguiente presentador con la síntesis de voz del navegador.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * @param {string} nombre Nombre del jugador que recibe el móvil.
 * @example
>>> anunciarTurno('Lucía');
 */
function anunciarTurno(nombre) {
  try {
    const voz = window.speechSynthesis;
    const aviso = new SpeechSynthesisUtterance('Turno de ' + nombre);
    aviso.lang = 'es-ES';
    const voces = voz.getVoices();
    const local = voces.find(v => v.localService && v.lang === 'es-ES')
      ?? voces.find(v => v.localService && v.lang.startsWith('es'));
    if (local) aviso.voice = local;
    voz.cancel();
    voz.speak(aviso);
  } catch {
    // El nombre también se muestra en pantalla si el navegador bloquea el audio.
  }
}

function marcador(p) {
  const t = J.totales(p);
  return `<div class="marcador"><span class="chip A">A</span><b>${t.A}</b><span>–</span><b>${t.B}</b><span class="chip B">B</span></div>`;
}

/**
 * Muestra la partida guardada y conecta los controles de su fase actual.
 * Generado por ChatGPT. Owner: Seachad - (FGV).
 * No recibe parámetros; obtiene la partida de localStorage.
 * @returns {void}
 * @example
>>> jugar();
 */
function jugar() {
  pararSondeo();
  const p = leer(CLAVE_PARTIDA);
  if (!p) return inicio();
  const ok = () => guardar(CLAVE_PARTIDA, p);
  const ronda = J.RONDAS[p.ronda];

  if (p.fase === 'jugando' && J.restante(p, Date.now()) <= 0) { J.tiempoAgotado(p); ok(); }

  if (p.fase === 'pasar') {
    mantenerPantalla(false);
    const quien = J.presentador(p);
    pintar(`
      <p class="suave">Ronda ${p.ronda + 1} de 3</p>
      <h2>${esc(ronda.nombre)}</h2>
      <div class="regla">${esc(ronda.regla)}</div>
      ${marcador(p)}
      <p>Turno del <span class="chip ${p.grupoTurno}">grupo ${p.grupoTurno}</span></p>
      <p>Pasa el móvil a</p>
      <h1>${esc(quien.nombre)}</h1>
      ${window.speechSynthesis && window.SpeechSynthesisUtterance ? '<button class="enlace" id="repetir-voz">🔊 Repetir nombre</button>' : ''}
      <p class="suave pequeno">Quedan ${p.mazo.length} palabras en esta ronda · ${p.duracion} s</p>
      <button class="redondo" id="ya">¡Ya!</button>
      <button class="enlace" id="menu">Terminar partida</button>
    `);
    anunciarTurno(quien.nombre);
    $('#repetir-voz')?.addEventListener('click', () => anunciarTurno(quien.nombre));
    $('#ya').onclick = () => { window.speechSynthesis?.cancel(); sonar('palabra'); J.empezarTurno(p, Date.now()); ok(); jugar(); };
    $('#menu').onclick = () => { window.speechSynthesis?.cancel(); salir(); };
    return;
  }

  if (p.fase === 'jugando') {
    mantenerPantalla(true);
    const repitiendo = p.turno.recargas?.length > 0;
    const total = p.duracion * 1000;
    const circ = 2 * Math.PI * 42;
    pintar(`
      <p class="suave">${esc(ronda.nombre)} · <span class="chip ${p.turno.grupo}">grupo ${p.turno.grupo}</span></p>
      <div class="reloj" id="reloj">
        <svg width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="42" fill="none" stroke="#E3E0EC" stroke-width="8"/>
        <circle id="arco" cx="48" cy="48" r="42" fill="none" stroke="#F0457F" stroke-width="8" stroke-linecap="round" stroke-dasharray="${circ}"/></svg>
        <span id="seg"></span>
      </div>
      <div class="palabra" id="palabra">${esc(J.textoPalabra(p, p.turno.actual))}</div>
      <p class="suave pequeno">Acertadas: <b id="n">${p.turno.aciertos.length}</b> · Quedan ${p.mazo.length + 1}${repitiendo ? ' en esta vuelta' : ''}</p>
      ${repitiendo ? '<p class="suave pequeno">Las palabras se repiten hasta que termine el tiempo.</p>' : ''}
      <button class="redondo ok" id="acierto">¡Acertada!</button>
      <button class="enlace" id="deshacer" ${p.turno.aciertos.length ? '' : 'disabled'}>Deshacer la última</button>
    `);
    let ultimoSeg = p.turno.aciertos.length ? Math.ceil(J.restante(p, Date.now()) / 1000) : null;
    const tic = () => {
      const r = J.restante(p, Date.now());
      const seg = Math.ceil(r / 1000);
      $('#seg').textContent = seg;
      $('#arco').setAttribute('stroke-dashoffset', circ * (1 - r / total));
      $('#reloj').classList.toggle('poco', seg <= 10);
      if (seg !== ultimoSeg && seg <= 5 && seg > 0) sonar('reloj');
      ultimoSeg = seg;
      if (r <= 0) { J.tiempoAgotado(p); ok(); sonar(p.rondaTerminada ? 'ronda' : 'tiempo'); navigator.vibrate?.(400); jugar(); }
    };
    tic();
    if (p.fase !== 'jugando') return;
    reloj = setInterval(tic, 200);
    $('#acierto').onclick = () => {
      const ahora = Date.now();
      if (J.restante(p, ahora) <= 0) return tic();
      J.acertar(p, ahora);
      sonar('acierto');
      sonar('palabra', 175);
      ok();
      navigator.vibrate?.(30);
      jugar();
    };
    $('#deshacer').onclick = () => { J.deshacer(p); sonar('deshacer'); ok(); jugar(); };
    return;
  }

  if (p.fase === 'finTurno') {
    mantenerPantalla(false);
    const t = p.historial[p.historial.length - 1];
    const quien = p.jugadores.find(j => j.id === t.jugador);
    pintar(`
      <div class="logo">${p.rondaTerminada ? '🎉' : '⏰'}</div>
      <h2>${p.rondaTerminada ? '¡Fin de la ronda!' : '¡Tiempo!'}</h2>
      <p>${esc(quien.nombre)} (<span class="chip ${t.grupo}">grupo ${t.grupo}</span>) ha conseguido <b>${t.aciertos.length}</b> ${t.aciertos.length === 1 ? 'palabra' : 'palabras'}:</p>
      <ul class="lista-aciertos">${t.aciertos.map(id => `<li>${esc(J.textoPalabra(p, id))}</li>`).join('') || '<li class="suave">Ninguna</li>'}</ul>
      ${marcador(p)}
      <button class="btn ancho" id="seguir">Continuar</button>
    `);
    $('#seguir').onclick = () => { J.continuar(p); if (p.fase === 'fin') sonar('final'); ok(); jugar(); };
    return;
  }

  if (p.fase === 'finRonda') {
    const sig = J.RONDAS[p.ronda + 1];
    pintar(`
      <div class="logo">🏁</div>
      <h2>Fin de la ronda ${p.ronda + 1}</h2>
      ${tablaPuntos(p)}
      <p>Siguiente ronda: <b>${esc(sig.nombre)}</b></p>
      <div class="regla">${esc(sig.regla)}</div>
      <p class="suave pequeno">Se vuelven a usar todas las palabras. Empieza el <span class="chip ${p.grupoTurno}">grupo ${p.grupoTurno}</span>.</p>
      <button class="redondo" id="seguir">Ronda ${p.ronda + 2}</button>
    `);
    $('#seguir').onclick = () => { J.continuar(p); ok(); jugar(); };
    return;
  }

  // fin
  mantenerPantalla(false);
  const g = J.ganador(p);
  pintar(`
    <div class="logo">🏆</div>
    <h1>${g ? `¡Gana el grupo ${g}!` : '¡Empate!'}</h1>
    ${marcador(p)}
    ${tablaPuntos(p)}
    <button class="btn ancho" id="otra">Otra partida con las mismas palabras</button>
    <p><button class="enlace" id="nueva">Nueva partida</button></p>
  `);
  $('#otra').onclick = () => {
    const nueva = J.nuevaPartida({
      jugadores: p.jugadores.map(j => ({ ...j, palabras: p.palabras.filter(w => w.autor === j.id).map(w => w.texto) })),
      duracion: p.duracion,
      palabrasPorJugador: p.palabrasPorJugador ?? PALABRAS_POR_DEFECTO,
    });
    nueva.codigo = p.codigo;
    sonar('inicio');
    guardar(CLAVE_PARTIDA, nueva);
    jugar();
  };
  $('#nueva').onclick = () => { guardar(CLAVE_PARTIDA, null); history.replaceState(null, '', location.pathname); inicio(); };
}

function tablaPuntos(p) {
  return `<table><thead><tr><th>Ronda</th><th><span class="chip A">A</span></th><th><span class="chip B">B</span></th></tr></thead><tbody>
    ${J.RONDAS.map((r, i) => `<tr><td>${i + 1} · ${esc(r.nombre)}</td><td>${p.puntos.A[i]}</td><td>${p.puntos.B[i]}</td></tr>`).join('')}
    </tbody></table>`;
}

function salir() {
  if (!confirm('¿Terminar la partida? Se perderá el marcador.')) return;
  guardar(CLAVE_PARTIDA, null);
  history.replaceState(null, '', location.pathname);
  inicio();
}

// ---------- arranque ----------
function arrancar() {
  const codigo = (new URLSearchParams(location.search).get('s') || '').toUpperCase();
  const partida = leer(CLAVE_PARTIDA);
  if (codigo && leer('tp-anfitrion-' + codigo)) {
    if (partida && partida.codigo === codigo) return jugar();
    return sala(codigo);
  }
  if (codigo) return unirse(codigo);
  inicio();
}
window.addEventListener('popstate', arrancar);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && leer(CLAVE_PARTIDA)?.fase === 'jugando') mantenerPantalla(true);
});
arrancar();
