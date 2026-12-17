// End-to-End-Tests: node tests/e2e/run.cjs [szenario]
// Jedes Szenario liegt in tests/e2e/scenarios/<name>.cjs und exportiert { name, run(ctx) }.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const PREFIX = '/-bergabedokument-Messe/';

function startServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn('python3', [path.join(ROOT, 'tools/serve.py'), '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
    proc.stdout.once('data', (buf) => {
      const m = /PORT=(\d+)/.exec(String(buf));
      if (!m) return reject(new Error('Server startet nicht'));
      resolve({ port: Number(m[1]), stop: () => proc.kill() });
    });
    proc.once('error', reject);
  });
}

async function main() {
  const wanted = process.argv[2];
  const dir = path.join(__dirname, 'scenarios');
  const scenarios = fs.readdirSync(dir).filter((f) => f.endsWith('.cjs')).sort().map((f) => require(path.join(dir, f)));
  const selected = wanted ? scenarios.filter((s) => s.name === wanted) : scenarios;
  if (!selected.length) {
    console.error(`Kein Szenario «${wanted}» gefunden`);
    process.exit(2);
  }
  const server = await startServer();
  const browser = await chromium.launch();
  const ctx = {
    root: ROOT,
    origin: `http://127.0.0.1:${server.port}`,
    baseUrl: `http://127.0.0.1:${server.port}${PREFIX}`,
    browser,
  };
  let failed = 0;
  for (const s of selected) {
    const t0 = Date.now();
    try {
      await s.run(ctx);
      console.log(`PASS ${s.name} (${Date.now() - t0} ms)`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${s.name}: ${e && e.message ? e.message : e}`); if (process.env.TRACE) console.log(e.stack);
    }
  }
  await browser.close();
  server.stop();
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
