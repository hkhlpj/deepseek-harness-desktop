// Boot the candidate dsh runtime headlessly, wait for its banner URL, probe it,
// then shut it down. Usage: node boot-check.js <nodeExe> <binJs> <homeDir> <cwdDir>
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const [nodeExe, binJs, homeDir, cwdDir] = process.argv.slice(2);
const URL_RE = /(https?:\/\/127\.0\.0\.1:\d+\/[^\s)'"]*)/;
const TIMEOUT_MS = 240000;

fs.mkdirSync(homeDir, { recursive: true });
fs.mkdirSync(cwdDir, { recursive: true });

const env = { ...process.env, DSH_HOME: homeDir, NO_COLOR: '1', FORCE_COLOR: '0' };
const child = spawn(nodeExe, [binJs, 'web', '--no-open', '--port', '0'], {
  cwd: cwdDir,
  env,
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});

let out = '';
let settled = false;
const t0 = Date.now();

function finish(code, message) {
  if (settled) return;
  settled = true;
  console.log(`\n=== ${message} (${((Date.now() - t0) / 1000).toFixed(1)}s) exit=${code} ===`);
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGTERM');
  } catch {}
  setTimeout(() => process.exit(code), 300);
}

const timer = setTimeout(() => {
  console.log(out.slice(-4000));
  finish(1, 'TIMEOUT waiting for banner');
}, TIMEOUT_MS);

async function probe(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const body = await res.text();
  console.log(`HTTP ${res.status} bytes=${body.length}`);
  console.log('title match:', /<title>([^<]*)<\/title>/i.exec(body)?.[1] ?? '(none)');
  console.log('has root div:', body.includes('id="root"'));
}

function onData(chunk) {
  const text = chunk.toString();
  out += text;
  process.stdout.write('[host] ' + text.replace(/\n$/, '') + '\n');
  if (settled) return;
  const m = URL_RE.exec(out);
  if (m) {
    console.log('banner url:', m[1]);
    probe(m[1])
      .then(() => {
        console.log('\nDSH_HOME contents:', fs.existsSync(homeDir) ? fs.readdirSync(homeDir).join(', ') : '(missing)');
        finish(0, 'BOOT OK');
      })
      .catch((e) => finish(1, 'PROBE FAILED: ' + e.message));
  }
}

child.stdout.on('data', onData);
child.stderr.on('data', onData);
child.on('exit', (code) => {
  clearTimeout(timer);
  if (!settled) {
    console.log(out.slice(-4000));
    finish(1, 'host exited before banner');
  }
});
