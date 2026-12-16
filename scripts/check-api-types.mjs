// OA-03: falla si src/api/schema.d.ts no coincide con lo generado desde el contrato versionado.
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const contract = 'docs-backend/openapi.json';
const committed = 'src/api/schema.d.ts';
const dir = mkdtempSync(join(tmpdir(), 'api-types-'));
const out = join(dir, 'schema.d.ts');
try {
  execFileSync(process.execPath, ['node_modules/openapi-typescript/bin/cli.js', contract, '-o', out], { stdio: 'inherit' });
  const norm = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  if (norm(out) !== norm(committed)) {
    console.error(`\n${committed} no está al día. Ejecuta: npm run api:generate`);
    process.exit(1);
  }
  console.log('Tipos de la API al día.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
