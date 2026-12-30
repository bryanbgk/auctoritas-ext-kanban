import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// Nos testes usamos o React de verdade (sem os shims do app).
export default defineConfig({
  resolve: { alias: { auctoritas: resolve(import.meta.dirname, 'sdk/auctoritas.ts') } },
  test: { environment: 'node' },
});
