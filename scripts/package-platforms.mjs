import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const RELEASES_DIR = path.join(ROOT, 'releases');

const ALLOWED_URLS = {
  crazygames: ['https://sdk.crazygames.com/crazygames-sdk-v3.js'],
  playgama: ['https://bridge.playgama.com/v2/stable/playgama-bridge.js'],
  ytplayables: ['https://www.youtube.com/game_api/v1'],
};

const PLAYGAMA_BRIDGE_CONFIG = {
  sendAnalyticsEvents: true,
  game: { adaptToSafeArea: true },
  device: {
    useBuiltInOrientationPopup: false,
    supportedOrientations: ['portrait', 'landscape'],
  },
  advertisement: { minimumDelayBetweenInterstitial: 60 },
};

const MAX_ZIP_BYTES = 15 * 1024 * 1024;
const MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024;
const ASCII_NAME_RE = /^[a-zA-Z0-9._/-]+$/;
const URL_RE = /https?:\/\/[^\s"'`)<>\\]+/g;

function walkFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(abs, base));
    else out.push({ abs, rel: path.relative(base, abs).split(path.sep).join('/') });
  }
  return out;
}

function buildPlatformZip(platform) {
  console.log(`\n=== Building platform: ${platform} ===`);
  execFileSync('pnpm', ['exec', 'vite', 'build'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, VITE_PLATFORM: platform },
  });

  if (platform === 'playgama') {
    fs.writeFileSync(
      path.join(DIST_DIR, 'playgama-bridge-config.json'),
      `${JSON.stringify(PLAYGAMA_BRIDGE_CONFIG, null, 2)}\n`,
      'utf8',
    );
  }

  const files = walkFiles(DIST_DIR);
  const errors = [];
  if (!files.some((f) => f.rel === 'index.html')) errors.push('Missing index.html at root');

  for (const f of files) {
    if (!ASCII_NAME_RE.test(f.rel)) errors.push(`Non-ASCII filename: ${f.rel}`);
    const stat = fs.statSync(f.abs);
    if (stat.size > MAX_SINGLE_FILE_BYTES) errors.push(`File >2MiB: ${f.rel}`);
    if (/\.(html|js|css)$/i.test(f.rel)) {
      const content = fs.readFileSync(f.abs, 'utf8');
      for (const rawUrl of content.match(URL_RE) || []) {
        const url = rawUrl.replace(/[;,]+$/, '');
        if (url === 'http://www.w3.org/2000/svg' || url === 'http://www.w3.org/1999/xhtml') continue;
        if (!ALLOWED_URLS[platform].includes(url)) errors.push(`Unauthorized URL in ${f.rel}: ${url}`);
      }
    }
  }

  fs.mkdirSync(RELEASES_DIR, { recursive: true });
  const zipPath = path.join(RELEASES_DIR, `flipper-pop-${platform}.zip`);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: DIST_DIR });

  const zipSize = fs.statSync(zipPath).size;
  if (zipSize > MAX_ZIP_BYTES) errors.push('ZIP >15 MiB');
  const zipList = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' }).split('\n').filter(Boolean);
  if (!zipList.includes('index.html')) errors.push('index.html missing from ZIP root');
  if (platform === 'playgama' && !zipList.includes('playgama-bridge-config.json')) {
    errors.push('playgama-bridge-config.json missing from ZIP root');
  }
  return { platform, zipPath, zipSizeKb: Number((zipSize / 1024).toFixed(1)), fileCount: files.length, errors };
}

const results = ['crazygames', 'playgama', 'ytplayables'].map(buildPlatformZip);
console.log('\n=== Multi-Platform Compliance Report ===');
let failed = false;
for (const r of results) {
  console.log(`[${r.errors.length === 0 ? 'PASS' : 'FAIL'}] ${r.platform.padEnd(12)} | ${String(r.zipSizeKb).padStart(6)} KiB | ${r.fileCount} files | ${r.zipPath}`);
  for (const err of r.errors) { console.error(`   -> ERROR: ${err}`); failed = true; }
}
execFileSync('pnpm', ['exec', 'vite', 'build'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, VITE_PLATFORM: 'local' } });
if (failed) process.exit(1);
