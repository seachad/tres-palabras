// Wrangler ejecuta este paso en cada despliegue, también al repetir el mismo commit.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const ahora = new Date();
const id = ahora.getTime();
const iso = ahora.toISOString();
const fecha = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
}).format(ahora);
const { GITHUB_RUN_NUMBER: numero, GITHUB_RUN_ATTEMPT: intento } = process.env;
const version = numero ? 'v1.2.' + Number(numero) + (Number(intento) > 1 ? '-' + Number(intento) : '') : 'v' + id;
mkdirSync('dist', { recursive: true });
for (const archivo of ['index.html', 'app.js', 'juego.js', 'configuracion.js', 'estilo.css', 'actualizar.js']) {
  const texto = readFileSync('web/' + archivo, 'utf8')
    .replaceAll('__ID__', String(id)).replaceAll('__VERSION__', version)
    .replaceAll('__ISO__', iso).replaceAll('__FECHA__', fecha)
    .replace(/((?:src="|href="|from '\.\/)[\w-]+\.(?:js|css))(?=['"])/g, '$1?v=' + id);
  writeFileSync('dist/' + archivo, texto);
}
writeFileSync('dist/version.json', JSON.stringify({ id, version, fecha: iso }));
writeFileSync('dist/_headers', '/*\n  Cache-Control: no-store, max-age=0, must-revalidate\n');
console.log('Tres palabras', version, fecha, 'Europe/Madrid');
