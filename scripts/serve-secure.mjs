// Sirve `dist/console/browser` con las mismas cabeceras y el mismo nonce que deploy/nginx.conf.template, para
// comprobar en un navegador real que la CSP no rompe la aplicación. No es un servidor de producción.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const root = join(process.cwd(), 'dist', 'console', 'browser');
const port = Number(process.env.PORT ?? 4200);
const apiOrigin = process.env.API_ORIGIN ?? 'http://localhost:8080';
const template = readFileSync(join(process.cwd(), 'deploy', 'security-headers.conf.template'), 'utf8');

/** Lee los `add_header` del fragmento de despliegue: lo que se prueba es lo que se despliega. */
function headersFromTemplate() {
  const headers = {};
  for (const [, name, value] of template.matchAll(/add_header\s+(\S+)\s+"([^"]*)"/g)) {
    headers[name] = value.replaceAll('${API_ORIGIN}', apiOrigin);
  }
  return headers;
}
const headers = headersFromTemplate();
if (!headers['Content-Security-Policy']) throw new Error('No se encontró la CSP en la plantilla.');

const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ico': 'image/x-icon', '.html': 'text/html; charset=utf-8' };

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  let file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) file = join(root, 'index.html');
  const type = types[extname(file)] ?? 'application/octet-stream';
  let body = readFileSync(file);
  const out = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' };
  if (file.endsWith('index.html')) {
    const nonce = randomBytes(16).toString('base64');
    for (const [name, value] of Object.entries(headers)) out[name] = value.replaceAll('$csp_nonce', nonce);
    out['Cache-Control'] = 'no-store';
    body = Buffer.from(body.toString('utf8').replaceAll('CSP_NONCE', nonce));
  }
  res.writeHead(200, out).end(body);
}).listen(port, () => console.log(`Consola con CSP en http://localhost:${port}`));
