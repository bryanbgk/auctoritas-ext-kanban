// Mostra o bloco de versão para o catálogo oficial (auctoritas-extensions):
// commit atual + SHA-256 dos arquivos em dist/. Rode depois de `npm run build`
// e de commitar o dist/ (o commit precisa estar no GitHub).
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const meta = JSON.parse(readFileSync('extension.json', 'utf8'));
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const dirty = execSync('git status --porcelain dist extension.json').toString().trim();
if (dirty) {
  console.error('dist/ ou extension.json têm alterações não commitadas. Faça o build, commite e envie antes.');
  process.exit(1);
}
const ref = execSync('git rev-parse HEAD').toString().trim();
const version = {
  version: meta.version,
  apiVersion: meta.apiVersion,
  ref,
  main: 'dist/extension.js',
  ...(existsSync('dist/extension.css') ? { style: 'dist/extension.css' } : {}),
  sha256: {
    main: sha('dist/extension.js'),
    ...(existsSync('dist/extension.css') ? { style: sha('dist/extension.css') } : {}),
  },
  releasedAt: new Date().toISOString().slice(0, 10),
};
console.log(JSON.stringify(version, null, 2));
