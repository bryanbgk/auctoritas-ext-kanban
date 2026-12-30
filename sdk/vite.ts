/**
 * Configuração do Vite para compilar uma extensão externa do Auctoritas.
 * Uso no vite.config.ts da extensão:
 *
 *   import { auctoritasExtension } from './sdk/vite';
 *   export default auctoritasExtension({ root: __dirname });
 *
 * Gera em dist/: extension.js (módulo ES, sem minificar para facilitar a
 * revisão), extension.css (se houver) e manifest.json (cópia de
 * extension.json com os caminhos dos arquivos). Não edite: copie do app.
 */
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin, UserConfig } from 'vite';

export interface ExtensionBuildOptions {
  /** Pasta raiz da extensão (onde estão extension.json e sdk/). */
  root: string;
  /** Arquivo de entrada. Padrão: src/index.tsx */
  entry?: string;
  /** Porta do servidor de desenvolvimento. Padrão: 5174 */
  port?: number;
}

function manifestPlugin(root: string): Plugin {
  return {
    name: 'auctoritas-manifest',
    // Depois de gravar os arquivos, para saber se o CSS foi gerado.
    writeBundle(options) {
      const outDir = options.dir ?? resolve(root, 'dist');
      const meta = JSON.parse(readFileSync(resolve(root, 'extension.json'), 'utf8'));
      const hasCss = existsSync(resolve(outDir, 'extension.css'));
      const manifest = { ...meta, main: 'extension.js', ...(hasCss ? { style: 'extension.css' } : {}) };
      writeFileSync(resolve(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    },
  };
}

export function auctoritasExtension(opts: ExtensionBuildOptions): UserConfig {
  const sdk = (f: string) => resolve(opts.root, 'sdk', f);
  return {
    plugins: [react(), manifestPlugin(opts.root)],
    resolve: {
      alias: [
        { find: /^react$/, replacement: sdk('react.ts') },
        { find: /^react\/jsx-runtime$/, replacement: sdk('jsx-runtime.ts') },
        { find: /^react\/jsx-dev-runtime$/, replacement: sdk('jsx-runtime.ts') },
        { find: /^auctoritas$/, replacement: sdk('auctoritas.ts') },
      ],
    },
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      target: 'es2022',
      minify: false,
      sourcemap: false,
      lib: {
        entry: resolve(opts.root, opts.entry ?? 'src/index.tsx'),
        formats: ['es'],
        fileName: () => 'extension.js',
        cssFileName: 'extension',
      },
    },
    preview: { port: opts.port ?? 5174, host: true, cors: true },
  };
}
