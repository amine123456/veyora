import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import './helpers/database.js';

const { createPaymentServer } = await import('../src/payments.js');

const HASH = 'sha256-VovJ5CyMeynqMukA1foxwBgVB4FR4SiF09lssZsReJA=';
const directory = await mkdtemp(path.join(os.tmpdir(), 'proxy-site-'));
await mkdir(path.join(directory, '_next', 'static', 'chunks'), { recursive: true });
await writeFile(path.join(directory, 'index.html'), '<!DOCTYPE html><title>Exported home</title>');
await writeFile(path.join(directory, 'styles.css'), 'body{}');
await writeFile(path.join(directory, 'motion.js'), '/* motion */');
await mkdir(path.join(directory, 'design', '03-logo', 'glyphs'), { recursive: true });
await writeFile(path.join(directory, 'design', '03-logo', 'glyphs', 'v.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
await mkdir(path.join(directory, 'media', 'hero'), { recursive: true });
await writeFile(path.join(directory, 'media', 'hero', 'f_001.webp'), 'RIFF0000WEBP');
await writeFile(path.join(directory, 'csp-hashes.json'), JSON.stringify({ 'index.html': [HASH] }));
await writeFile(path.join(directory, '_next', 'static', 'chunks', 'abc123.js'), 'console.log(1)');
await writeFile(path.join(directory, '_next', 'static', 'chunks', 'notes.txt'), 'not a servable type');
test.after(() => rm(directory, { recursive: true, force: true }));

const baseConfig = {
  stripeKey: '', webhookSecret: '', authAttemptsPerMinute: 30, maxConcurrentAuth: 4,
  maxBodyBytes: 32_768, stripeTimeoutMs: 1_000, requestTimeoutMs: 5_000,
  successUrl: 'https://example.test/success', cancelUrl: 'https://example.test/cancel',
  proxyEndpoint: { scheme: 'https', host: 'gate.example.test', port: 8443 },
};

function get(port, requestPath) {
  return new Promise((resolve, reject) => {
    // The raw path is sent as-is so traversal attempts are not normalised away by a client.
    const req = http.request({ host: '127.0.0.1', port, path: requestPath, method: 'GET' }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end();
  });
}

async function withServer(config, run) {
  const server = createPaymentServer(config);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(server.address().port);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('an exported site is served with its inline script hashes in the page policy', async () => {
  await withServer({ ...baseConfig, siteDirectory: directory }, async (port) => {
    const page = await get(port, '/');
    assert.equal(page.status, 200);
    assert.match(page.body, /Exported home/);
    assert.ok(page.headers['content-security-policy'].includes(`script-src 'self' '${HASH}' https://challenges.cloudflare.com`));
    assert.doesNotMatch(page.headers['content-security-policy'], /script-src[^;]*unsafe/);

    // Files without recorded hashes keep the strict policy.
    const css = await get(port, '/styles.css');
    assert.equal(css.status, 200);
    assert.ok(css.headers['content-security-policy'].includes("script-src 'self' https://challenges.cloudflare.com"));
  });
});

test('build assets are served with long caching and cannot escape their directory', async () => {
  await withServer({ ...baseConfig, siteDirectory: directory }, async (port) => {
    const chunk = await get(port, '/_next/static/chunks/abc123.js');
    assert.equal(chunk.status, 200);
    assert.equal(chunk.body, 'console.log(1)');
    assert.match(chunk.headers['content-type'], /^text\/javascript/);
    assert.equal(chunk.headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal(chunk.headers['x-content-type-options'], 'nosniff');

    for (const attempt of [
      '/_next/static/../../csp-hashes.json',
      '/_next/static/chunks/../../../csp-hashes.json',
      '/_next/static/%2e%2e/%2e%2e/csp-hashes.json',
      '/_next/static/chunks/..%2f..%2f..%2fcsp-hashes.json',
      '/_next/static/chunks/..\\..\\..\\csp-hashes.json',
      '/_next/static/chunks/.hidden.js',
      '/_next/static/chunks/notes.txt',
      '/_next/static/chunks/missing.js',
      '/_next/static/chunks',
      '/_next/static/',
    ]) {
      const response = await get(port, attempt);
      assert.notEqual(response.status, 200, attempt);
      assert.doesNotMatch(response.body, /sha256-/, attempt);
    }
  });
});

test('without SITE_DIR the static pages are served and /_next is not', async () => {
  await withServer(baseConfig, async (port) => {
    const page = await get(port, '/');
    assert.match(page.body, /<title>Veyora \|/);
    assert.ok(page.headers['content-security-policy'].includes("script-src 'self' https://challenges.cloudflare.com"));
    assert.notEqual((await get(port, '/_next/static/chunks/abc123.js')).status, 200);
  });
});

test('a SITE_DIR without a built site refuses to start', () => {
  assert.throws(() => createPaymentServer({ ...baseConfig, siteDirectory: path.join(directory, 'nope') }), /build the site first/);
});

test('dataset pages and the Tunisia pages are served from the export, and nothing else under /datasets', async () => {
  await mkdir(path.join(directory, 'datasets'), { recursive: true });
  await writeFile(path.join(directory, 'datasets', 'mubawab_tn.html'), '<!DOCTYPE html><title>Mubawab dataset</title>');
  await writeFile(path.join(directory, 'tunisie.html'), '<!DOCTYPE html><html lang="fr"><title>Tunisie</title>');
  await writeFile(path.join(directory, 'csp-hashes.json'), JSON.stringify({ 'index.html': [HASH], 'datasets/mubawab_tn.html': [HASH] }));
  await withServer({ ...baseConfig, siteDirectory: directory }, async (port) => {
    const dataset = await get(port, '/datasets/mubawab_tn');
    assert.equal(dataset.status, 200);
    assert.match(dataset.body, /Mubawab dataset/);
    assert.match(dataset.headers['content-type'], /^text\/html/);
    assert.ok(dataset.headers['content-security-policy'].includes(`'${HASH}'`));
    assert.equal((await get(port, '/datasets/mubawab_tn?utm_source=x')).status, 200);

    assert.match((await get(port, '/tunisie')).body, /lang="fr"/);

    for (const attempt of ['/datasets/missing', '/datasets/', '/datasets', '/datasets/../csp-hashes', '/datasets/%2e%2e%2fcsp-hashes', '/datasets/Mubawab_TN', '/datasets/mubawab_tn.html', '/datasets/a/b']) {
      const response = await get(port, attempt);
      assert.notEqual(response.status, 200, attempt);
      assert.doesNotMatch(response.body, /sha256-/, attempt);
    }
  });
  await writeFile(path.join(directory, 'csp-hashes.json'), JSON.stringify({ 'index.html': [HASH] }));
});

test('design artwork, self-hosted fonts and the new top-level files are served, and nothing else', async () => {
  await mkdir(path.join(directory, 'design', 'icons'), { recursive: true });
  await mkdir(path.join(directory, 'fonts', 'inter'), { recursive: true });
  await writeFile(path.join(directory, 'design', 'icons', 'cube.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  await writeFile(path.join(directory, 'design', 'icons', 'logo@2x.png'), 'PNG');
  await writeFile(path.join(directory, 'design', 'icons', 'notes.md'), 'not a servable type');
  await writeFile(path.join(directory, 'fonts', 'inter', 'inter.woff2'), 'wOF2');
  await writeFile(path.join(directory, 'tokens.css'), ':root{}');
  await writeFile(path.join(directory, 'site.webmanifest'), '{"name":"Veyora"}');
  await withServer({ ...baseConfig, siteDirectory: directory }, async (port) => {
    const svg = await get(port, '/design/icons/cube.svg');
    assert.equal(svg.status, 200);
    assert.equal(svg.headers['content-type'], 'image/svg+xml');
    assert.equal(svg.headers['x-content-type-options'], 'nosniff');
    assert.match(svg.headers['content-security-policy'], /^default-src 'none'/);
    assert.doesNotMatch(svg.headers['content-security-policy'], /script-src/);

    const retina = await get(port, '/design/icons/logo@2x.png');
    assert.equal(retina.status, 200);
    assert.equal(retina.headers['content-type'], 'image/png');
    assert.equal((await get(port, '/design/icons/@2x.png')).status, 404);

    const font = await get(port, '/fonts/inter/inter.woff2');
    assert.equal(font.status, 200);
    assert.equal(font.headers['content-type'], 'font/woff2');

    assert.match((await get(port, '/tokens.css')).headers['content-type'], /^text\/css/);
    assert.match((await get(port, '/site.webmanifest')).headers['content-type'], /^application\/manifest\+json/);

    assert.equal((await get(port, '/design/icons/notes.md')).status, 404);
    assert.equal((await get(port, '/design/icons/missing.svg')).status, 404);
    for (const attempt of ['/design/../csp-hashes.json', '/fonts/%2e%2e/csp-hashes.json', '/design/icons/..%2f..%2fcsp-hashes.json', '/fonts/inter/..\..\index.html']) {
      assert.equal((await get(port, attempt)).status, 404, attempt);
    }

    // Pages allow the site's own fonts and manifest.
    const page = await get(port, '/');
    assert.match(page.headers['content-security-policy'], /font-src 'self'/);
    assert.match(page.headers['content-security-policy'], /manifest-src 'self'/);
  });
});

test('the motion script, logo masks and rendered animation frames are served', async () => {
  await withServer({ ...baseConfig, siteDirectory: directory }, async (port) => {
    const script = await get(port, '/motion.js');
    assert.equal(script.status, 200);
    assert.match(script.headers['content-type'], /text\/javascript/);
    const glyph = await get(port, '/design/03-logo/glyphs/v.svg');
    assert.equal(glyph.status, 200);
    assert.match(glyph.headers['content-type'], /image\/svg\+xml/);
    const frame = await get(port, '/media/hero/f_001.webp');
    assert.equal(frame.status, 200);
    assert.equal(frame.headers['content-type'], 'image/webp');
    assert.equal((await get(port, '/media/../csp-hashes.json')).status, 404);
  });
});
