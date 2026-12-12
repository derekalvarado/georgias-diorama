#!/usr/bin/env node
import os from 'node:os';
import { spawn } from 'node:child_process';

const isProd = process.argv.includes('--prod') || process.argv.includes('--preview');
const port = isProd ? 4173 : 5173;

function getLanIPv4Addresses() {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        addresses.push({ iface: name, address: info.address });
      }
    }
  }
  // Prefer en0 (macOS Wi-Fi) first
  addresses.sort((a, b) => (a.iface === 'en0' ? -1 : b.iface === 'en0' ? 1 : 0));
  return addresses;
}

function getBonjourHost() {
  const raw = os.hostname().replace(/\.local$/i, '');
  return raw ? `${raw}.local` : null;
}

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', shell: false });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
    });
  });
}

async function main() {
  if (isProd) {
    console.log('\nBuilding production PWA bundle for iPad...');
    await runCommand('npm', ['run', 'build']);
  }

  const ips = getLanIPv4Addresses();
  const bonjour = getBonjourHost();

  console.log('\n=======================================================');
  console.log("  Georgia's Diorama — Local Network Server for iPad");
  console.log('=======================================================');
  console.log(`  Mode:        ${isProd ? 'Production PWA Preview' : 'Live Dev Server (hot reload)'}`);
  console.log(`  On this Mac: http://localhost:${port}`);
  if (ips.length > 0) {
    for (const entry of ips) {
      console.log(`  On iPad:     http://${entry.address}:${port}  (${entry.iface})`);
    }
  } else {
    console.log('  On iPad:     Check Wi-Fi IP in System Settings -> Network');
  }
  if (bonjour) {
    console.log(`  Bonjour URL: http://${bonjour}:${port}`);
  }
  console.log('-------------------------------------------------------');
  console.log('  Make sure the iPad is on the same Wi-Fi network.');
  console.log('  In iPad Safari: open the URL above, then tap');
  console.log('  Share -> Add to Home Screen for full-screen mode.');
  console.log('  Press Ctrl+C to stop the server.');
  console.log('=======================================================\n');

  const viteArgs = isProd
    ? ['vite', 'preview', '--host', '0.0.0.0', '--port', String(port), '--strictPort']
    : ['vite', '--host', '0.0.0.0', '--port', String(port), '--strictPort'];

  const server = spawn('npx', viteArgs, { stdio: 'inherit', shell: false });

  const shutdown = () => {
    server.kill('SIGINT');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
