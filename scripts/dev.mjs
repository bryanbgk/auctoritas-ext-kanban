// Modo desenvolvimento: recompila a cada alteração e serve dist/ com CORS.
// No app: Configurações → Extensões → Desenvolvedor → URL do manifest.json
// (ex.: http://<ip-do-pc>:5174/manifest.json) e "Recarregar" após mudanças.
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';

const run = (args) => spawn('npx', args, { stdio: 'inherit', shell: process.platform === 'win32' });
run(['vite', 'build', '--watch']);
setTimeout(() => run(['vite', 'preview']), 2500);

const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
console.log('\nURL para instalar no app (mesma rede Wi-Fi):');
for (const ip of ips) console.log(`  http://${ip}:5174/manifest.json`);
console.log('');
