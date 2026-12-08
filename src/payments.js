import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUTH_BUSY, createClientAuthParser } from './auth.js';
import { packages, topups } from './config.js';
import { createInvoice, finishedPayment, validIpnSignature } from './nowpayments.js';
import {
  bindPaymentSession,
  cancelPendingPayment,
  completePayment,
  changePassword,
  confirmEmail,
  createAccount,
  createApiKey,
  createResetToken,
  resetPassword,
  createPendingPayment,
  createSession,
  createVerificationToken,
  deleteSession,
  getPaymentHistory,
  getSessionClient,
  getUsageEvents,
  getUsageSummary,
  listApiKeys,
  regenerateProxyPassword,
  revokeApiKey,
  verifyAccount,
} from './store.js';
import {
  listFeeds,
  getFeed,
  createSubscription,
  listSubscriptions,
  getSubscription,
  updateSubscription,
  cancelSubscription,
  setDeliveryConfig,
  getDeliveryConfig,
  getDeliveryLogs,
  getStripeCustomerId,
  setStripeCustomerId,
  getOrCreateStripeProduct,
  saveStripeProduct,
  linkStripeSubscription,
  activateByStripeSubscription,
  pauseByStripeSubscription,
  cancelByStripeSubscription,
  reactivateByStripeSubscription,
  updatePeriodEnd,
  findSubscriptionByStripe,
  recordStripeEvent,
  stripeEventSeen,
  recordDeliveryTest,
} from './feeds-store.js';
import { DeliveryConfigError, SECRET_FIELDS, keepSavedSecrets, missingSecret, validateDeliveryInput } from './delivery-config.js';
import {
  createTicket,
  listTickets,
  getTicket,
  getTicketMessages,
  addCustomerReply,
} from './ticket-store.js';
import { sealSecret } from './secret-box.js';
import { createFeedDownloads } from './feed-downloads.js';
import { execFile } from 'node:child_process';

const deliveryScript = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'deliver-feeds.py');

// Runs the delivery script's connection test for one subscription. It prints one JSON line.
function runDeliveryTest(subscriptionId) {
  return new Promise((resolve) => {
    execFile('python3', [deliveryScript, '--test', '--subscription', subscriptionId],
      { timeout: 90_000, maxBuffer: 64 * 1024, env: process.env }, (error, stdout) => {
        const line = String(stdout ?? '').trim().split('\n').pop();
        try { return resolve(JSON.parse(line)); } catch { /* fall through */ }
        resolve({ ok: false, error: error?.killed ? 'The test timed out after 90 seconds' : 'The test could not run. Contact support.' });
      });
  });
}
import {
  createCustomer as createStripeCustomer,
  createProduct as createStripeProduct,
  createPrice as createStripePrice,
  createSubscriptionCheckout,
  cancelStripeSubscription,
  pauseStripeSubscription,
  resumeStripeSubscription,
  validStripeIdentifier as validStripeId,
} from './stripe.js';
import { createMailer } from './resend.js';

const publicDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const html = 'text/html; charset=utf-8';
// session: 'required' redirects guests to /login; 'guest' sends signed-in users to /account.
const publicFiles = new Map([
  ['/', { file: 'index.html', type: html }],
  ['/styles.css', { file: 'styles.css', type: 'text/css; charset=utf-8' }],
  ['/app.js', { file: 'app.js', type: 'text/javascript; charset=utf-8' }],
  ['/home.js', { file: 'home.js', type: 'text/javascript; charset=utf-8' }],
  ['/login', { file: 'login.html', type: html, session: 'guest' }],
  ['/signup', { file: 'signup.html', type: html, session: 'guest' }],
  ['/account', { file: 'account.html', type: html, session: 'required' }],
  ['/account/feeds', { file: 'account/feeds.html', type: html, session: 'required' }],
  ['/account/feeds/delivery', { file: 'account/feeds/delivery.html', type: html, session: 'required' }],
  ['/account/feeds/deliveries', { file: 'account/feeds/deliveries.html', type: html, session: 'required' }],
  ['/account/api-keys', { file: 'account/api-keys.html', type: html, session: 'required' }],
  ['/account/playground', { file: 'account/playground.html', type: html, session: 'required' }],
  ['/account/proxies', { file: 'account/proxies.html', type: html, session: 'required' }],
  ['/account/usage', { file: 'account/usage.html', type: html, session: 'required' }],
  ['/account/billing', { file: 'account/billing.html', type: html, session: 'required' }],
  ['/account/tickets', { file: 'account/tickets.html', type: html, session: 'required' }],
  ['/auth.css', { file: 'auth.css', type: 'text/css; charset=utf-8' }],
  ['/dashboard.css', { file: 'dashboard.css', type: 'text/css; charset=utf-8' }],
  ['/auth.js', { file: 'auth.js', type: 'text/javascript; charset=utf-8' }],
  ['/trust.css', { file: 'trust.css', type: 'text/css; charset=utf-8' }],
  ['/support.js', { file: 'support.js', type: 'text/javascript; charset=utf-8' }],
  ['/about', { file: 'about.html', type: html }],
  ['/support', { file: 'support.html', type: html }],
  ['/privacy', { file: 'privacy.html', type: html }],
  ['/terms', { file: 'terms.html', type: html }],
  ['/acceptable-use', { file: 'acceptable-use.html', type: html }],
  ['/refund-policy', { file: 'refund-policy.html', type: html }],
  ['/favicon.svg', { file: 'favicon.svg', type: 'image/svg+xml' }],
  ['/favicon.ico', { file: 'favicon.ico', type: 'image/x-icon' }],
  ['/docs', { file: 'docs.html', type: html }],
  ['/data-feeds', { file: 'data-feeds.html', type: html }],
  ['/tunisia', { file: 'tunisia.html', type: html }],
  ['/tunisie', { file: 'tunisie.html', type: html }],
  ['/residential-proxies', { file: 'residential-proxies.html', type: html }],
  ['/web-unlocker', { file: 'web-unlocker.html', type: html }],
  ['/feeds.js', { file: 'feeds.js', type: 'text/javascript; charset=utf-8' }],
  ['/feeds.css', { file: 'feeds.css', type: 'text/css; charset=utf-8' }],
  ['/verify-email', { file: 'verify-email.html', type: html }],
  ['/verify-email.js', { file: 'verify-email.js', type: 'text/javascript; charset=utf-8' }],
  // One page for both halves of the reset: ask for a link without ?token, choose a new
  // password with one. A signed-in visitor still gets it, because being signed in on
  // one device is exactly when you reset a password you have forgotten elsewhere.
  ['/reset-password', { file: 'reset-password.html', type: html }],
  ['/reset-password.js', { file: 'reset-password.js', type: 'text/javascript; charset=utf-8' }],
  ['/nav.js', { file: 'nav.js', type: 'text/javascript; charset=utf-8' }],
  ['/docs.css', { file: 'docs.css', type: 'text/css; charset=utf-8' }],
  ['/tokens.css', { file: 'tokens.css', type: 'text/css; charset=utf-8' }],
  ['/primitives.css', { file: 'primitives.css', type: 'text/css; charset=utf-8' }],
  ['/fonts.css', { file: 'fonts.css', type: 'text/css; charset=utf-8' }],
  ['/site.webmanifest', { file: 'site.webmanifest', type: 'application/manifest+json; charset=utf-8' }],
  ['/apple-touch-icon-180.png', { file: 'apple-touch-icon-180.png', type: 'image/png' }],
  ['/android-chrome-192.png', { file: 'android-chrome-192.png', type: 'image/png' }],
  ['/android-chrome-512.png', { file: 'android-chrome-512.png', type: 'image/png' }],
  ['/robots.txt', { file: 'robots.txt', type: 'text/plain; charset=utf-8' }],
  ['/sitemap.xml', { file: 'sitemap.xml', type: 'application/xml; charset=utf-8' }],
  ['/logo.png', { file: 'logo.png', type: 'image/png' }],
  ['/og-home.png', { file: 'og-home.png', type: 'image/png' }],
  ['/og-data-feeds.png', { file: 'og-data-feeds.png', type: 'image/png' }],
  ['/og-web-unlocker.png', { file: 'og-web-unlocker.png', type: 'image/png' }],
  ['/og-residential-proxies.png', { file: 'og-residential-proxies.png', type: 'image/png' }],
]);

// Inline scripts are blocked. A page built by Next.js carries a few inline bootstrap
// scripts, so that page's policy also lists their exact hashes (from csp-hashes.json).
function contentSecurityPolicy(scriptHashes = []) {
  const hashes = scriptHashes.map((hash) => ` '${hash}'`).join('');
  return `default-src 'none'; style-src 'self' https://fonts.googleapis.com; style-src-elem 'self' https://fonts.googleapis.com; style-src-attr 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; manifest-src 'self'; script-src 'self'${hashes} https://challenges.cloudflare.com; img-src 'self' data:; connect-src 'self'; frame-src https://challenges.cloudflare.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;
}

// The site is the static pages in public/, or a Next.js export (web/out) when SITE_DIR is set.
function loadSite(directory) {
  if (!directory) return { directory: publicDirectory, scriptHashes: {}, exported: false };
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(path.join(directory, 'csp-hashes.json'), 'utf8'));
  } catch {
    throw new Error(`SITE_DIR has no csp-hashes.json: build the site first (npm --prefix web run build)`);
  }
  for (const [page, hashes] of Object.entries(manifest)) {
    if (!Array.isArray(hashes) || hashes.some((hash) => !/^sha256-[A-Za-z0-9+/]{43}=$/.test(hash))) {
      throw new Error(`Invalid script hashes for ${page} in csp-hashes.json`);
    }
  }
  return { directory, scriptHashes: manifest, exported: true };
}

async function staticFile(response, site, asset, headOnly = false) {
  const body = await readFile(path.join(site.directory, asset.file));
  response.writeHead(200, {
    'Content-Type': asset.type,
    'Content-Length': body.length,
    // Assets are not fingerprinted, so a long max-age would keep serving stale
    // app.js/styles.css after a deploy.
    'Cache-Control': 'no-cache',
    'Content-Security-Policy': contentSecurityPolicy(site.scriptHashes[asset.file]),
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  });
  response.end(headOnly ? undefined : body);
}

const NEXT_ASSET_TYPES = new Map([
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.woff2', 'font/woff2'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
]);

// Next.js build output under /_next/static/. File names contain a content hash, so they
// are cached forever. Only plain path segments are accepted: no dots-only segments, no
// encoded characters, nothing that could leave the static directory.
async function nextAsset(response, site, pathname, headOnly) {
  const relative = pathname.slice('/_next/static/'.length);
  const type = NEXT_ASSET_TYPES.get(path.posix.extname(relative));
  const safe = /^[A-Za-z0-9_~-][A-Za-z0-9._~-]*(\/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*$/.test(relative) && !relative.includes('..');
  if (!type || !safe) return json(response, 404, { error: 'Not found' });
  let body;
  try {
    body = await readFile(path.join(site.directory, '_next', 'static', ...relative.split('/')));
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') return json(response, 404, { error: 'Not found' });
    throw error;
  }
  response.writeHead(200, {
    'Content-Type': type,
    'Content-Length': body.length,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(headOnly ? undefined : body);
}

// Dataset pages from the site export: /datasets/<feed_id> → datasets/<feed_id>.html. The id
// has the catalogue's feed_id shape, so nothing outside the folder can be named.
const DATASET_PAGE = /^\/datasets\/([a-z0-9_-]{2,40})$/;

async function datasetPage(response, site, feedId, headOnly) {
  try {
    return await staticFile(response, site, { file: `datasets/${feedId}.html`, type: html }, headOnly);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') return json(response, 404, { error: 'Not found' });
    throw error;
  }
}

// Design-system files from the site export: artwork under /design/ and self-hosted fonts
// under /fonts/. Only these types, plain path segments, and nothing outside the folder.
const SITE_FOLDERS = ['/design/', '/fonts/'];
const SITE_FOLDER_TYPES = new Map([
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.jpg', 'image/jpeg'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
  ['.woff', 'font/woff'],
  ['.css', 'text/css; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

async function siteFolderAsset(response, site, pathname, headOnly) {
  const relative = pathname.slice(1);
  const type = SITE_FOLDER_TYPES.get(path.posix.extname(relative).toLowerCase());
  // '@' is allowed after a name's first character for retina variants such as logo@2x.png.
  const safe = /^[A-Za-z0-9_~-][A-Za-z0-9._~@-]*(\/[A-Za-z0-9_~-][A-Za-z0-9._~@-]*)*$/.test(relative) && !relative.includes('..');
  if (!type || !safe) return json(response, 404, { error: 'Not found' });
  let body;
  try {
    body = await readFile(path.join(site.directory, ...relative.split('/')));
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') return json(response, 404, { error: 'Not found' });
    throw error;
  }
  response.writeHead(200, {
    'Content-Type': type,
    'Content-Length': body.length,
    // Not fingerprinted, so cached for a day rather than forever.
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    // An SVG opened on its own must not be able to run script.
    'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; font-src 'self'",
  });
  response.end(headOnly ? undefined : body);
}

class PublicError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(response, status, value) {
  if (response.destroyed || response.writableEnded) return;
  if (response.headersSent) {
    response.end();
    return;
  }
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

async function verifyTurnstile(secret, token, remoteip, fetchImpl) {
  try {
    const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `secret=${encodeURIComponent(secret)}&response=${encodeURIComponent(token)}&remoteip=${encodeURIComponent(remoteip)}`,
    });
    const result = await response.json();
    return result.success === true;
  } catch {
    return false;
  }
}

function authLimiter(maxPerMinute) {
  const attempts = new Map();
  const windowMs = 60_000;
  const maxTrackedAddresses = 10_000;
  const keyFor = (address) => address ?? 'unknown';
  const cleanup = (now) => {
    for (const [key, value] of attempts) {
      if (now - value.startedAt >= windowMs) attempts.delete(key);
    }
  };
  const canTrack = (key, now) => {
    if (attempts.has(key)) return true;
    if (attempts.size >= maxTrackedAddresses) cleanup(now);
    return attempts.size < maxTrackedAddresses;
  };
  return {
    allowed(address) {
      const now = Date.now();
      const key = keyFor(address);
      const bucket = attempts.get(key);
      if (!bucket || now - bucket.startedAt >= windowMs) {
        return canTrack(key, now);
      }
      return bucket.failures < maxPerMinute;
    },
    fail(address) {
      const now = Date.now();
      const key = keyFor(address);
      const bucket = attempts.get(key);
      if (!bucket || now - bucket.startedAt >= windowMs) {
        if (!canTrack(key, now)) return;
        attempts.set(key, { startedAt: now, failures: 1 });
      } else {
        bucket.failures += 1;
      }
    },
  };
}

async function readBody(request, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new PublicError(413, 'Request body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function stripeSignatures(header) {
  if (typeof header !== 'string') return { timestamp: null, signatures: [] };
  const values = new Map();
  for (const part of header.split(',')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    const current = values.get(key) ?? [];
    current.push(value);
    values.set(key, current);
  }
  return {
    timestamp: values.get('t')?.[0] ?? null,
    signatures: values.get('v1') ?? [],
  };
}

function validStripeSignature(payload, header, secret) {
  if (!secret) return false;
  const { timestamp, signatures } = stripeSignatures(header);
  if (!/^\d{1,16}$/.test(timestamp ?? '')) return false;
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Math.floor(Date.now() / 1000) - seconds) > 300) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from(`${timestamp}.`, 'utf8'), payload]))
    .digest();
  return signatures.some((signature) => {
    if (!/^[a-fA-F0-9]{64}$/.test(signature)) return false;
    const supplied = Buffer.from(signature, 'hex');
    return supplied.length === expected.length && crypto.timingSafeEqual(expected, supplied);
  });
}

function validStripeIdentifier(value, prefix) {
  return typeof value === 'string'
    && value.startsWith(prefix)
    && value.length > prefix.length
    && value.length <= 255
    && /^[A-Za-z0-9_]+$/.test(value);
}

async function createStripeCheckout(config, form, purchaseId, fetchImpl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.stripeTimeoutMs);
  timeout.unref?.();
  try {
    const stripeResponse = await fetchImpl('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': `checkout-${purchaseId}`,
      },
      body: form,
      signal: controller.signal,
      redirect: 'error',
    });
    const session = await stripeResponse.json().catch(() => null);
    if (!stripeResponse.ok
      || !validStripeIdentifier(session?.id, 'cs_')
      || typeof session?.url !== 'string'
      || !session.url.startsWith('https://checkout.stripe.com/')) {
      throw new PublicError(502, 'Payment provider unavailable');
    }
    return session;
  } catch (error) {
    if (error instanceof PublicError) throw error;
    throw new PublicError(502, 'Payment provider unavailable');
  } finally {
    clearTimeout(timeout);
  }
}

import dns from 'node:dns';
import { isPublicAddress } from './gateway.js';

async function assertPublicHost(host) {
  const h = (host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.local') || h === 'metadata.google.internal' || h === 'metadata') {
    throw new PublicError(400, 'Host must be a public hostname');
  }
  if (net.isIP(h)) {
    if (!isPublicAddress(h)) throw new PublicError(400, 'Host must be a public IP address');
    return;
  }
  const addresses = await new Promise((resolve, reject) => {
    dns.resolve4(h, (err, addrs) => {
      if (err) dns.resolve6(h, (err6, addrs6) => err6 ? reject(err6) : resolve(addrs6));
      else resolve(addrs);
    });
  }).catch(() => { throw new PublicError(400, 'Could not resolve hostname'); });
  for (const addr of addresses) {
    if (!isPublicAddress(addr)) throw new PublicError(400, 'Host resolves to a private IP address');
  }
}

function parseJson(payload) {
  try {
    return JSON.parse(payload.toString('utf8'));
  } catch {
    throw new PublicError(400, 'Invalid JSON');
  }
}

const SESSION_COOKIE = '__Host-proxora_session';
const SIGNUPS_PER_MINUTE = 5;

// How often a feed is delivered sets what it costs: a weekly feed is 0.6 of the daily
// rate and a monthly one 0.3. Creation and any later change both price through here, so
// the two can never disagree about what a frequency is worth.
const FREQUENCIES = ['daily', 'weekly', 'monthly'];
const FREQUENCY_MULTIPLIER = { daily: 1, weekly: 0.6, monthly: 0.3 };
const feedPriceCents = (feed, frequency) => Math.round(feed.base_price_cents * FREQUENCY_MULTIPLIER[frequency]);

function sessionToken(request) {
  for (const part of String(request.headers.cookie ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator > 0 && part.slice(0, separator).trim() === SESSION_COOKIE) return part.slice(separator + 1).trim();
  }
  return null;
}

function sessionCookie(token, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Lax`;
}

// Browsers attach Origin to cross-site POSTs; a mismatch means another site is submitting.
function assertSameOrigin(request) {
  const origin = request.headers.origin;
  if (origin === undefined) return;
  let host = null;
  try { host = new URL(origin).host; } catch { /* malformed Origin is treated as foreign */ }
  if (host !== request.headers.host) throw new PublicError(403, 'Cross-site request blocked');
}

// PAYMENTS_HOST must be loopback, so in production every connection comes from the
// nginx reverse proxy and the socket address is always 127.0.0.1. Rate limits keyed on
// it would be shared by every visitor. Trust the forwarded client address only from a
// loopback peer: X-Real-IP if nginx sets it, else the last X-Forwarded-For entry, which
// is the one nginx appended (earlier entries come from the client and can be forged).
const LOOPBACK_PEERS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export function clientAddress(request) {
  const peer = request.socket.remoteAddress ?? 'unknown';
  if (!LOOPBACK_PEERS.has(peer)) return peer;
  const realIp = String(request.headers['x-real-ip'] ?? '').trim();
  if (net.isIP(realIp)) return realIp;
  const forwarded = String(request.headers['x-forwarded-for'] ?? '').split(',').pop().trim();
  return net.isIP(forwarded) ? forwarded : peer;
}

function concurrencyLimit(max) {
  let active = 0;
  return async (work) => {
    if (active >= max) throw new PublicError(503, 'Server busy, try again');
    active += 1;
    try {
      return await work();
    } finally {
      active -= 1;
    }
  };
}

function accountView(client, proxyEndpoint, stickySessionSeconds, offer = {}) {
  return {
    email: client.email,
    username: client.username,
    quotaBytes: client.quotaBytes,
    usedBytes: client.usedBytes,
    remainingBytes: client.remainingBytes,
    balanceMicros: client.balanceMicros ?? 0,
    proxy: proxyEndpoint ?? null,
    stickySessionSeconds: stickySessionSeconds ?? 600,
    prices: offer.prices ?? null,
    mobile: Boolean(offer.mobile),
    unlocker: Boolean(offer.unlocker),
  };
}

function redirect(response, location) {
  response.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  response.end();
}

export function createPaymentServer(config, { fetchImpl = globalThis.fetch, unlocker = null, pricing = null, mobile = false } = {}) {
  // What the dashboard shows: list prices in micro-dollars and which products are on.
  const offer = {
    prices: pricing ? {
      residentialPerGbMicros: pricing.residentialPerGbMicros,
      mobilePerGbMicros: pricing.mobilePerGbMicros,
      unlockerPerRequestMicros: pricing.unlockerPerRequestMicros,
    } : null,
    mobile,
    unlocker: Boolean(unlocker),
  };
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function');
  const site = loadSite(config.siteDirectory);
  // At most one link a minute per account; a failed send is logged, never shown to the visitor.
  async function sendVerification(client) {
    try {
      const token = await createVerificationToken(client.username, { cooldownMs: 60_000 });
      if (token) await mailer.verificationEmail(client.email, token);
    } catch (error) {
      console.error(`Verification email to ${client.username} failed: ${error.message}`);
    }
  }
  const mailer = createMailer({
    apiKey: config.resendApiKey,
    fromAddress: config.verificationFromEmail,
    baseUrl: config.siteUrl || (config.proxyEndpoint ? `https://${config.proxyEndpoint.host}` : ''),
    fetchImpl,
  });
  const availablePackages = packages();
  // Crypto checkout sells USD wallet top-ups; the optional Stripe path keeps GB packs.
  const availableTopups = topups();
  const authAttempts = authLimiter(config.authAttemptsPerMinute);
  const parseClientAuth = createClientAuthParser(config.maxConcurrentAuth);
  const accountAttempts = authLimiter(config.authAttemptsPerMinute);
  const signupAttempts = authLimiter(SIGNUPS_PER_MINUTE);
  const supportAttempts = authLimiter(5);
  // Both halves of the reset flow: asking for a link, and spending one.
  const resetRequests = authLimiter(5);
  const checkoutAttempts = authLimiter(5);
  const deliveryTests = authLimiter(6);
  const feedDownloads = createFeedDownloads({
    exportDir: config.deliveryExportDir ?? './data/exports',
    secretKey: config.deliverySecretKey ?? null,
    limiter: authLimiter(20),
  });
  const testDelivery = config.deliveryTester ?? runDeliveryTest;
  const hashing = concurrencyLimit(config.maxConcurrentAuth);
  const server = http.createServer(async (request, response) => {
    try {
      // The unlocker API lives under /v1/ on the same host; it authenticates by API key.
      if (request.url.startsWith('/v1/feeds/')) return await feedDownloads.handle(request, response, clientAddress(request));
      if (unlocker && request.url.startsWith('/v1/')) return await unlocker.handle(request, response, clientAddress(request));

      // Pages are looked up by path alone, so /account?paid=1 and /?utm_source=x still resolve.
      const { pathname } = new URL(request.url, 'http://local');
      const asset = publicFiles.get(pathname);
      if ((request.method === 'GET' || request.method === 'HEAD') && site.exported && SITE_FOLDERS.some((prefix) => pathname.startsWith(prefix))) {
        return await siteFolderAsset(response, site, pathname, request.method === 'HEAD');
      }
      const dataset = DATASET_PAGE.exec(pathname);
      if ((request.method === 'GET' || request.method === 'HEAD') && site.exported && dataset) {
        return await datasetPage(response, site, dataset[1], request.method === 'HEAD');
      }
      if ((request.method === 'GET' || request.method === 'HEAD') && site.exported && pathname.startsWith('/_next/static/')) {
        return await nextAsset(response, site, pathname, request.method === 'HEAD');
      }
      if ((request.method === 'GET' || request.method === 'HEAD') && asset) {
        if (asset.session) {
          const signedIn = Boolean(await getSessionClient(sessionToken(request)));
          if (asset.session === 'required' && !signedIn) return redirect(response, '/login');
          if (asset.session === 'guest' && signedIn) return redirect(response, '/account');
        }
        return await staticFile(response, site, asset, request.method === 'HEAD');
      }

      if (request.method === 'GET' && request.url === '/api/captcha') {
        return json(response, 200, { siteKey: config.turnstileSiteKey || null });
      }

      if (request.method === 'POST' && request.url === '/api/verify-email') {
        assertSameOrigin(request);
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        const token = input?.token;
        if (!token || typeof token !== 'string') return json(response, 400, { error: 'Missing token' });
        const client = await confirmEmail(token);
        if (!client) return json(response, 400, { error: 'Invalid or expired verification link. Request a new one.' });
        const session = await createSession(client.username);
        response.setHeader('Set-Cookie', sessionCookie(session.token, session.maxAgeSeconds));
        return json(response, 200, { verified: true });
      }

      // Asks for a reset link. Always answers the same way: whether an address has an
      // account is not something a stranger gets to find out here.
      if (request.method === 'POST' && request.url === '/api/forgot-password') {
        assertSameOrigin(request);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }
        const key = clientAddress(request);
        if (!resetRequests.allowed(key)) return json(response, 429, { error: 'Too many requests. Wait a minute and try again.' });
        resetRequests.fail(key);
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        const sent = { sent: true };
        if (!mailer) return json(response, 200, sent);
        try {
          const issued = await createResetToken(input?.email, { cooldownMs: 60_000 });
          if (issued) await mailer.resetEmail(issued.email, issued.token);
        } catch (error) {
          // A send that fails is ours to chase, not something to tell a stranger about.
          console.error(`Password reset email failed: ${error.message}`);
        }
        return json(response, 200, sent);
      }

      // Spends the link and signs them straight in, so they are not asked to type the
      // password they have just chosen.
      if (request.method === 'POST' && request.url === '/api/reset-password') {
        assertSameOrigin(request);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }
        const key = clientAddress(request);
        if (!resetRequests.allowed(key)) return json(response, 429, { error: 'Too many attempts. Wait a minute and try again.' });
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        if (!input?.token || typeof input.token !== 'string') return json(response, 400, { error: 'Missing token' });
        let client;
        try {
          client = await hashing(() => resetPassword(input.token, input?.password));
        } catch (error) {
          if (error.code) throw new PublicError(400, error.message);
          throw error;
        }
        if (!client) {
          resetRequests.fail(key);
          return json(response, 400, { error: 'This reset link is invalid or has expired. Ask for a new one.' });
        }
        const session = await createSession(client.username);
        response.setHeader('Set-Cookie', sessionCookie(session.token, session.maxAgeSeconds));
        return json(response, 200, accountView(client, config.proxyEndpoint, config.stickySessionSeconds, offer));
      }

      // Changes the password from inside the dashboard. The current one is required.
      if (request.method === 'POST' && request.url === '/api/change-password') {
        assertSameOrigin(request);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }
        const key = clientAddress(request);
        if (!accountAttempts.allowed(key)) return json(response, 429, { error: 'Too many attempts. Wait a minute and try again.' });
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        let changed;
        try {
          changed = await hashing(() => changePassword(client.username, input?.currentPassword, input?.password));
        } catch (error) {
          if (error.code) throw new PublicError(400, error.message);
          throw error;
        }
        if (!changed) {
          accountAttempts.fail(key);
          return json(response, 403, { error: 'That is not your current password.' });
        }
        // Changing the password drops every session, including this one, so issue a
        // fresh one rather than signing them out of the page they are standing on.
        const session = await createSession(client.username);
        response.setHeader('Set-Cookie', sessionCookie(session.token, session.maxAgeSeconds));
        return json(response, 200, { ok: true });
      }

      if (request.method === 'POST' && request.url === '/api/resend-verification') {
        assertSameOrigin(request);
        const key = clientAddress(request);
        if (!signupAttempts.allowed(key)) return json(response, 429, { error: 'Too many attempts. Wait a minute and try again.' });
        signupAttempts.fail(key);
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        const email = input?.email;
        if (!email || typeof email !== 'string') return json(response, 400, { error: 'Missing email' });
        const client = await hashing(() => verifyAccount(email, input?.password));
        if (!client) return json(response, 401, { error: 'Wrong email or password' });
        if (client.emailVerified) return json(response, 200, { sent: false, alreadyVerified: true });
        if (!mailer) return json(response, 200, { sent: false });
        const token = await createVerificationToken(client.username);
        await mailer.verificationEmail(client.email, token);
        return json(response, 200, { sent: true });
      }

      // --- Tickets ---
      if (request.method === 'POST' && request.url === '/api/tickets') {
        assertSameOrigin(request);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        const key = clientAddress(request);
        if (!supportAttempts.allowed(key)) return json(response, 429, { error: 'Too many requests. Wait a minute and try again.' });
        supportAttempts.fail(key);
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        const subject = String(input?.subject ?? '').trim();
        const category = String(input?.category ?? 'general');
        const body = String(input?.message ?? '').trim();
        const categories = new Set(['general', 'account', 'billing', 'technical', 'abuse']);
        if (subject.length < 3 || subject.length > 200) throw new PublicError(400, 'Subject must be between 3 and 200 characters');
        if (!categories.has(category)) throw new PublicError(400, 'Choose a valid category');
        if (body.length < 10 || body.length > 8000) throw new PublicError(400, 'Message must be between 10 and 8000 characters');
        try {
          const ticket = await createTicket(client.username, { subject, category, body });
          if (mailer && client.email) {
            mailer.ticketConfirmation(client.email, ticket.id, subject).catch(() => {});
          }
          return json(response, 201, { ok: true, ticket });
        } catch (err) {
          if (err.code === 'TOO_MANY_TICKETS') throw new PublicError(409, err.message);
          throw err;
        }
      }

      if (request.method === 'GET' && request.url === '/api/tickets') {
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        return json(response, 200, { tickets: await listTickets(client.username) });
      }

      const ticketMatch = /^\/api\/tickets\/([0-9a-f-]{36})$/.exec(request.url);
      if (ticketMatch && request.method === 'GET') {
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        const ticket = await getTicket(ticketMatch[1], client.username);
        if (!ticket) return json(response, 404, { error: 'Ticket not found' });
        const messages = await getTicketMessages(ticket.id);
        return json(response, 200, { ticket, messages });
      }

      const ticketReplyMatch = /^\/api\/tickets\/([0-9a-f-]{36})\/reply$/.exec(request.url);
      if (ticketReplyMatch && request.method === 'POST') {
        assertSameOrigin(request);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        const body = String(input?.message ?? '').trim();
        if (body.length < 1 || body.length > 8000) throw new PublicError(400, 'Message must be between 1 and 8000 characters');
        try {
          const result = await addCustomerReply(ticketReplyMatch[1], client.username, body);
          if (!result) return json(response, 404, { error: 'Ticket not found' });
          return json(response, 200, result);
        } catch (err) {
          if (err.code === 'TICKET_CLOSED') throw new PublicError(409, err.message);
          throw err;
        }
      }

      if (request.method === 'POST' && ['/api/signup', '/api/login', '/api/logout', '/api/proxy-password'].includes(request.url)) {
        assertSameOrigin(request);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }
        if (request.url === '/api/logout') {
          await deleteSession(sessionToken(request));
          response.setHeader('Set-Cookie', sessionCookie('', 0));
          return json(response, 200, { ok: true });
        }
        if (request.url === '/api/proxy-password') {
          const client = await getSessionClient(sessionToken(request));
          if (!client) return json(response, 401, { error: 'Not signed in' });
          const password = await hashing(() => regenerateProxyPassword(client.username));
          return json(response, 200, { password });
        }

        const signup = request.url === '/api/signup';
        const limiter = signup ? signupAttempts : accountAttempts;
        const key = clientAddress(request);
        if (!limiter.allowed(key)) return json(response, 429, { error: 'Too many attempts. Wait a minute and try again.' });
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        let client;
        if (signup) {
          limiter.fail(key); // every signup counts toward the per-minute cap, not only failed ones
          if (config.turnstileSecret) {
            const token = input?.turnstileToken;
            if (!token || typeof token !== 'string') throw new PublicError(400, 'Complete the verification challenge');
            const verified = await verifyTurnstile(config.turnstileSecret, token, clientAddress(request), fetchImpl);
            if (!verified) throw new PublicError(403, 'Verification failed. Reload the page and try again.');
          }
          try {
            client = await hashing(() => createAccount(input?.email, input?.password));
          } catch (error) {
            if (error.code) throw new PublicError(error.code === 'EMAIL_TAKEN' ? 409 : 400, error.message);
            throw error;
          }
          if (mailer && client.email) {
            await sendVerification(client);
            return json(response, 201, { needsVerification: true, email: client.email });
          }
        } else {
          client = await hashing(() => verifyAccount(input?.email, input?.password));
          if (!client) {
            limiter.fail(key);
            return json(response, 401, { error: 'Wrong email or password' });
          }
          if (mailer && !client.emailVerified) {
            // Accounts made before verification existed never got a link: send one now.
            await sendVerification(client);
            return json(response, 403, { error: 'Please verify your email before signing in. Check your inbox.', needsVerification: true, email: client.email });
          }
        }
        const session = await createSession(client.username);
        response.setHeader('Set-Cookie', sessionCookie(session.token, session.maxAgeSeconds));
        return json(response, signup ? 201 : 200, accountView(client, config.proxyEndpoint, config.stickySessionSeconds, offer));
      }

      if (request.method === 'GET' && request.url === '/api/me') {
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        return json(response, 200, accountView(client, config.proxyEndpoint, config.stickySessionSeconds, offer));
      }

      if (request.url === '/api/keys' || request.url === '/api/keys/revoke') {
        const post = request.method === 'POST';
        if (!post && !(request.method === 'GET' && request.url === '/api/keys')) {
          return json(response, 405, { error: 'Method not allowed' });
        }
        if (post) {
          assertSameOrigin(request);
          if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
            throw new PublicError(415, 'Content-Type must be application/json');
          }
        }
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        if (!post) return json(response, 200, { keys: await listApiKeys(client.username) });
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        if (request.url === '/api/keys/revoke') {
          if (!(await revokeApiKey(client.username, input?.id))) return json(response, 404, { error: 'Unknown API key' });
          return json(response, 200, { ok: true });
        }
        try {
          return json(response, 201, await createApiKey(client.username, input?.name, { mode: input?.mode === 'test' ? 'test' : 'live' }));
        } catch (error) {
          if (error.code) throw new PublicError(error.code === 'TOO_MANY_KEYS' ? 409 : 400, error.message);
          throw error;
        }
      }

      // Sandbox playground: free test requests from the dashboard, for the signed-in account.
      if (request.url === '/api/sandbox' || request.url === '/api/sandbox/unlock') {
        if (!unlocker) return json(response, 503, { error: 'The unlocker is not available' });
        const run = request.url === '/api/sandbox/unlock';
        if (request.method !== (run ? 'POST' : 'GET')) return json(response, 405, { error: 'Method not allowed' });
        if (run) assertSameOrigin(request);
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        if (!run) return json(response, 200, await unlocker.sandboxStatus(client.username));
        return await unlocker.playground(request, response, client.username);
      }

      if (request.method === 'GET' && request.url.startsWith('/api/usage')) {
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        const url = new URL(request.url, 'http://localhost');
        if (url.pathname === '/api/usage/events') {
          const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
          const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
          const events = await getUsageEvents(client.username, { limit, offset: (page - 1) * limit });
          return json(response, 200, { events, page, limit });
        }
        if (url.pathname === '/api/usage/summary') {
          const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get('days')) || 30));
          const summary = await getUsageSummary(client.username, days);
          return json(response, 200, { summary, days });
        }
        return json(response, 404, { error: 'Not found' });
      }

      if (request.method === 'GET' && request.url.startsWith('/api/payments')) {
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        const url = new URL(request.url, 'http://localhost');
        const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
        const payments = await getPaymentHistory(client.username, { limit, offset: (page - 1) * limit });
        return json(response, 200, { payments, page, limit });
      }

      if (request.method === 'POST' && request.url === '/api/checkout') {
        assertSameOrigin(request);
        const checkoutIp = clientAddress(request);
        if (!checkoutAttempts.allowed(checkoutIp)) return json(response, 429, { error: 'Too many checkout attempts. Please wait a moment.' });
        checkoutAttempts.fail(checkoutIp);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        if (!config.nowpayments) return json(response, 503, { error: 'Online payment is not set up yet' });
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        const selected = availableTopups.get(input?.topupId ?? input?.packageId);
        if (!selected) throw new PublicError(400, 'Unknown top-up');

        let pending;
        try {
          pending = await createPendingPayment(client.username, selected);
        } catch (error) {
          if (error.message === 'Too many pending purchases') throw new PublicError(429, 'Too many unpaid checkouts. Finish or wait for one to expire.');
          throw error;
        }
        const invoice = await createInvoice(config.nowpayments, {
          purchaseId: pending.purchaseId,
          pkg: selected,
          ipnUrl: new URL('/nowpayments/ipn', config.successUrl).toString(),
          successUrl: config.successUrl,
          cancelUrl: config.cancelUrl,
        }, { fetchImpl, timeoutMs: config.stripeTimeoutMs });
        if (!invoice) {
          await cancelPendingPayment(pending.purchaseId).catch(() => {});
          throw new PublicError(502, 'Payment provider unavailable. Try again in a minute.');
        }
        await bindPaymentSession(pending.purchaseId, invoice.invoiceRef);
        return json(response, 200, { checkoutUrl: invoice.invoiceUrl });
      }

      if (request.method === 'POST' && request.url === '/api/checkout/stripe') {
        assertSameOrigin(request);
        const checkoutIp = clientAddress(request);
        if (!checkoutAttempts.allowed(checkoutIp)) return json(response, 429, { error: 'Too many checkout attempts. Please wait a moment.' });
        checkoutAttempts.fail(checkoutIp);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        if (!config.stripeKey) return json(response, 503, { error: 'Card payment is not set up yet' });
        const input = parseJson(await readBody(request, config.maxBodyBytes));
        const selected = availableTopups.get(input?.topupId ?? input?.packageId);
        if (!selected) throw new PublicError(400, 'Unknown top-up');

        let pending;
        try {
          pending = await createPendingPayment(client.username, selected);
        } catch (error) {
          if (error.message === 'Too many pending purchases') throw new PublicError(429, 'Too many unpaid checkouts. Finish or wait for one to expire.');
          throw error;
        }
        try {
          const form = new URLSearchParams({
            mode: 'payment',
            success_url: config.successUrl,
            cancel_url: config.cancelUrl,
            client_reference_id: pending.purchaseId,
            'line_items[0][quantity]': '1',
            'line_items[0][price_data][currency]': 'usd',
            'line_items[0][price_data][unit_amount]': String(selected.cents),
            'line_items[0][price_data][product_data][name]': `$${(selected.cents / 100).toFixed(0)} balance top-up`,
            'metadata[purchase_id]': pending.purchaseId,
          });
          if (client.email) form.set('customer_email', client.email);
          const session = await createStripeCheckout(config, form, pending.purchaseId, fetchImpl);
          await bindPaymentSession(pending.purchaseId, session.id);
          return json(response, 200, { checkoutUrl: session.url });
        } catch (error) {
          await cancelPendingPayment(pending.purchaseId).catch(() => {});
          throw error;
        }
      }

      if (request.method === 'POST' && request.url === '/nowpayments/ipn') {
        if (!config.nowpayments) return json(response, 503, { error: 'Payments are not configured' });
        const raw = await readBody(request, config.maxBodyBytes);
        const body = parseJson(raw);
        if (!validIpnSignature(body, request.headers['x-nowpayments-sig'], config.nowpayments.ipnSecret)) {
          throw new PublicError(401, 'Invalid signature');
        }
        const paid = finishedPayment(body);
        // Only fully paid invoices credit traffic. Other statuses (waiting, confirming,
        // partially_paid, expired...) are acknowledged so the provider stops retrying.
        if (!paid) {
          if (body?.payment_status === 'partially_paid') {
            console.error(`NOWPayments partial payment for order ${String(body.order_id).slice(0, 64)}: needs manual review`);
          }
          return json(response, 200, { received: true, credited: false });
        }
        try {
          const result = await completePayment(paid);
          return json(response, 200, { received: true, credited: result.credited });
        } catch (error) {
          // A signed "finished" payment we cannot match (amount, expired purchase...) is
          // real money: keep a log line for manual handling instead of failing silently.
          console.error(`NOWPayments payment ${paid.eventId} for order ${paid.purchaseId.slice(0, 64)} not credited: ${error.message}`);
          return json(response, 200, { received: true, credited: false });
        }
      }

      if (request.method === 'GET' && request.url === '/health') {
        return json(response, 200, { ok: true });
      }

      if (request.method === 'GET' && request.url === '/packages') {
        return json(response, 200, {
          topups: [...availableTopups.values()].map(({ id, cents, currency, bonusPercent, micros }) => ({
            id, cents, currency, bonusPercent, creditMicros: micros,
          })),
          methods: {
            crypto: Boolean(config.nowpayments),
            stripe: Boolean(config.stripeKey),
          },
        });
      }

      if (request.method === 'POST' && request.url === '/checkout') {
        if (!config.stripeKey || !config.webhookSecret) {
          return json(response, 503, { error: 'Payments are not configured' });
        }
        const legacyIp = clientAddress(request);
        if (!checkoutAttempts.allowed(legacyIp)) return json(response, 429, { error: 'Too many checkout attempts. Please wait a moment.' });
        checkoutAttempts.fail(legacyIp);
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new PublicError(415, 'Content-Type must be application/json');
        }

        const authKey = clientAddress(request);
        if (!authAttempts.allowed(authKey)) {
          return json(response, 429, { error: 'Too many authentication attempts' });
        }
        const client = await parseClientAuth(request.headers.authorization);
        if (client === AUTH_BUSY) throw new PublicError(503, 'Server busy, try again');
        if (!client) {
          authAttempts.fail(authKey);
          response.setHeader('WWW-Authenticate', 'Basic realm="proxy-payments", charset="UTF-8"');
          return json(response, 401, { error: 'Invalid client credentials' });
        }

        const input = parseJson(await readBody(request, config.maxBodyBytes));
        const selected = availablePackages.get(input?.packageId);
        if (!selected) throw new PublicError(400, 'Unknown package');

        const pending = await createPendingPayment(client.username, selected);
        try {
          const form = new URLSearchParams({
            mode: 'payment',
            success_url: config.successUrl,
            cancel_url: config.cancelUrl,
            client_reference_id: pending.purchaseId,
            'line_items[0][quantity]': '1',
            'line_items[0][price_data][currency]': selected.currency,
            'line_items[0][price_data][unit_amount]': String(selected.cents),
            'line_items[0][price_data][product_data][name]': `${selected.id} proxy traffic`,
            'metadata[purchase_id]': pending.purchaseId,
          });
          const session = await createStripeCheckout(config, form, pending.purchaseId, fetchImpl);
          await bindPaymentSession(pending.purchaseId, session.id);
          return json(response, 200, { checkoutUrl: session.url });
        } catch (error) {
          await cancelPendingPayment(pending.purchaseId).catch(() => {});
          throw error;
        }
      }

      if (request.method === 'POST' && request.url === '/stripe/webhook') {
        if (!config.webhookSecret) return json(response, 503, { error: 'Payments are not configured' });
        const raw = await readBody(request, config.maxBodyBytes);
        if (!validStripeSignature(raw, request.headers['stripe-signature'], config.webhookSecret)) {
          throw new PublicError(400, 'Invalid signature');
        }

        const event = parseJson(raw);
        if (!validStripeIdentifier(event?.id, 'evt_') || typeof event?.type !== 'string') {
          throw new PublicError(400, 'Invalid event');
        }

        // Stripe retries an event until it gets a 2xx. The event is marked processed
        // only once the work below has succeeded (see the end of this handler), so a
        // transient failure part-way through a credit leaves the retry able to finish
        // the job rather than being waved through as a duplicate. Claiming it here
        // instead would turn one database hiccup into a payment taken and never
        // credited. Concurrent duplicate deliveries are still safe without a claim:
        // completePayment keys on the event id under the account row lock, and every
        // subscription update is guarded by the status it expects to find.
        if (await stripeEventSeen(event.id)) return json(response, 200, { received: true });

        if (event.type === 'checkout.session.completed' && event.data?.object?.payment_status === 'paid') {
          const session = event.data.object;
          if (session.mode === 'subscription') {
            const subscriptionId = session.metadata?.subscription_id || session.client_reference_id;
            const stripeSubId = session.subscription;
            if (typeof subscriptionId === 'string' && validStripeId(stripeSubId, 'sub_')) {
              await linkStripeSubscription(subscriptionId, {
                stripeSubscriptionId: stripeSubId,
                stripePriceId: session.metadata?.price_id ?? null,
              });
              await activateByStripeSubscription(stripeSubId);
            } else {
              console.error(`STRIPE SUBSCRIPTION: checkout ${session.id} paid but missing metadata — subscription_id=${subscriptionId ?? 'null'}, stripe_sub=${stripeSubId ?? 'null'}`);
            }
          } else {
            const purchaseId = session.client_reference_id;
            if (!validStripeIdentifier(session.id, 'cs_')
              || typeof purchaseId !== 'string'
              || purchaseId !== session.metadata?.purchase_id
              || !Number.isSafeInteger(session.amount_total)
              || typeof session.currency !== 'string') {
              throw new PublicError(400, 'Invalid payment');
            }
            try {
              await completePayment({
                eventId: event.id,
                purchaseId,
                sessionId: session.id,
                amountTotal: session.amount_total,
                currency: session.currency,
              });
            } catch {
              throw new PublicError(400, 'Invalid payment');
            }
          }
        }

        if (event.type === 'invoice.paid') {
          const invoice = event.data?.object;
          const stripeSubId = invoice?.subscription;
          if (stripeSubId && validStripeId(stripeSubId, 'sub_')) {
            const periodEnd = invoice.lines?.data?.[0]?.period?.end;
            if (periodEnd) await updatePeriodEnd(stripeSubId, new Date(periodEnd * 1000).toISOString());
            await reactivateByStripeSubscription(stripeSubId);
          }
        }

        if (event.type === 'invoice.payment_failed') {
          const invoice = event.data?.object;
          const stripeSubId = invoice?.subscription;
          if (stripeSubId && validStripeId(stripeSubId, 'sub_')) {
            await pauseByStripeSubscription(stripeSubId);
          }
        }

        if (event.type === 'customer.subscription.deleted') {
          const sub = event.data?.object;
          if (sub?.id && validStripeId(sub.id, 'sub_')) {
            await cancelByStripeSubscription(sub.id);
          }
        }

        if (event.type === 'customer.subscription.updated') {
          const sub = event.data?.object;
          if (sub?.id && validStripeId(sub.id, 'sub_')) {
            if (sub.current_period_end) await updatePeriodEnd(sub.id, new Date(sub.current_period_end * 1000).toISOString());
            if (sub.status === 'canceled') await cancelByStripeSubscription(sub.id);
          }
        }

        if (event.type.startsWith('charge.dispute.')) {
          const dispute = event.data?.object;
          const tag = event.type.split('.').pop();
          console.error(`STRIPE DISPUTE [${tag}]: id=${dispute?.id ?? '?'}, status=${dispute?.status ?? '?'}, amount=${dispute?.amount ?? '?'} ${dispute?.currency ?? '?'}, reason=${dispute?.reason ?? '?'}, payment_intent=${dispute?.payment_intent ?? '?'}`);
        }

        // Everything above succeeded, so the event will not be processed again.
        await recordStripeEvent(event.id, event.type);
        return json(response, 200, { received: true });
      }

      // --- Data Feeds: public catalog ---
      if (request.method === 'GET' && request.url.startsWith('/api/feeds')) {
        const url = new URL(request.url, 'http://localhost');
        if (url.pathname === '/api/feeds') {
          const filters = {};
          if (url.searchParams.has('vertical')) filters.vertical = url.searchParams.get('vertical');
          if (url.searchParams.has('status')) filters.status = url.searchParams.get('status');
          if (url.searchParams.has('country')) filters.country = url.searchParams.get('country');
          return json(response, 200, { feeds: await listFeeds(filters) });
        }
        const feedPath = url.pathname.slice('/api/feeds/'.length);
        const sampleMatch = feedPath.match(/^([a-z0-9_-]+)\/sample$/);
        if (sampleMatch) {
          try {
            const samplePath = path.join(publicDirectory, 'samples', `${sampleMatch[1]}.json`);
            const data = await readFile(samplePath, 'utf8');
            response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
            return void response.end(data);
          } catch { return json(response, 404, { error: 'Sample not available' }); }
        }
        if (feedPath && !feedPath.includes('/')) {
          const feedId = feedPath;
          const feed = await getFeed(feedId);
          if (!feed) return json(response, 404, { error: 'Feed not found' });
          return json(response, 200, feed);
        }
      }

      // --- Data Feeds: authenticated subscription routes ---
      if (request.url.startsWith('/api/subscriptions') || request.url === '/api/feeds/contact') {
        const client = await getSessionClient(sessionToken(request));
        if (!client) return json(response, 401, { error: 'Not signed in' });
        const url = new URL(request.url, 'http://localhost');

        if (request.method === 'GET' && url.pathname === '/api/subscriptions') {
          return json(response, 200, { subscriptions: await listSubscriptions(client.username) });
        }

        if (request.method === 'POST' && url.pathname === '/api/subscriptions') {
          assertSameOrigin(request);
          const subIp = clientAddress(request);
          if (!checkoutAttempts.allowed(subIp)) return json(response, 429, { error: 'Too many attempts. Please wait a moment.' });
          checkoutAttempts.fail(subIp);
          const input = parseJson(await readBody(request, config.maxBodyBytes));
          const feedId = String(input?.feedId ?? '').trim();
          const frequency = String(input?.frequency ?? 'daily');
          const deliveryMethod = String(input?.deliveryMethod ?? 'sftp');
          if (!feedId) throw new PublicError(400, 'Missing feedId');
          if (!FREQUENCIES.includes(frequency)) throw new PublicError(400, 'Invalid frequency');
          if (!['sftp', 'snowflake', 'webhook', 'manual'].includes(deliveryMethod)) throw new PublicError(400, 'Invalid delivery method');
          const feed = await getFeed(feedId);
          if (!feed || feed.status !== 'active') throw new PublicError(404, 'Feed not available');
          const priceCents = feedPriceCents(feed, frequency);
          try {
            const sub = await createSubscription(client.username, feedId, { frequency, deliveryMethod, priceCents, currency: feed.currency });
            if (config.stripeKey) {
              let customerId = await getStripeCustomerId(client.username);
              if (!customerId) {
                const customer = await createStripeCustomer(config, { email: client.email, username: client.username }, fetchImpl);
                customerId = customer.id;
                await setStripeCustomerId(client.username, customerId);
              }
              let cached = await getOrCreateStripeProduct(feedId, frequency);
              if (!cached) {
                const product = await createStripeProduct(config, {
                  name: `${feed.site_name} Data Feed (${frequency})`,
                  description: `Structured data delivery from ${feed.site_domain}`,
                  metadata: { feed_id: feedId, frequency, service_type: 'data_delivery' },
                }, fetchImpl);
                const price = await createStripePrice(config, { productId: product.id, unitAmount: priceCents, currency: feed.currency }, fetchImpl);
                await saveStripeProduct(feedId, frequency, { productId: product.id, priceId: price.id, priceCents, currency: feed.currency });
                cached = { price_id: price.id };
              }
              const session = await createSubscriptionCheckout(config, {
                customerId,
                priceId: cached.price_id,
                subscriptionId: sub.id,
                successUrl: `${config.successUrl}${config.successUrl.includes('?') ? '&' : '?'}feed_sub=1`,
                cancelUrl: config.cancelUrl,
              }, fetchImpl);
              return json(response, 201, { ...sub, checkoutUrl: session.url });
            }
            return json(response, 201, sub);
          } catch (error) {
            if (error.status) throw new PublicError(error.status, error.message);
            throw error;
          }
        }

        // Routes with subscription ID: /api/subscriptions/:id[/...]
        const subMatch = url.pathname.match(/^\/api\/subscriptions\/([0-9a-f-]{36})(\/.*)?$/);
        if (subMatch) {
          const subId = subMatch[1];
          const subPath = subMatch[2] ?? '';

          if (request.method === 'GET' && subPath === '/deliveries') {
            const sub = await getSubscription(subId, client.username);
            if (!sub) return json(response, 404, { error: 'Subscription not found' });
            return json(response, 200, { deliveries: await getDeliveryLogs(subId) });
          }

          if (request.method === 'POST' && subPath === '/delivery-config') {
            assertSameOrigin(request);
            if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
              throw new PublicError(415, 'Content-Type must be application/json');
            }
            const sub = await getSubscription(subId, client.username);
            if (!sub) return json(response, 404, { error: 'Subscription not found' });
            const input = parseJson(await readBody(request, config.maxBodyBytes));
            // Older dashboards sent no method: infer it from the fields they did send.
            if (input && !input.method) input.method = input.webhook_url ? 'webhook' : 'sftp';
            let cfg;
            try {
              cfg = keepSavedSecrets(await validateDeliveryInput(input, { assertPublicHost }), await getDeliveryConfig(subId));
            } catch (error) {
              if (error instanceof DeliveryConfigError) throw new PublicError(400, error.message);
              throw error;
            }
            const needed = missingSecret(cfg);
            if (needed) throw new PublicError(400, needed);
            const fresh = SECRET_FIELDS.filter((field) => cfg[`${field}__new`]);
            if (fresh.length && !config.deliverySecretKey) throw new PublicError(503, 'Saving credentials is not available right now. Contact support.');
            for (const field of fresh) {
              cfg[field] = sealSecret(config.deliverySecretKey, cfg[field]);
              delete cfg[`${field}__new`];
            }
            if (cfg.method !== sub.delivery_method) await updateSubscription(subId, client.username, { deliveryMethod: cfg.method });
            const saved = await setDeliveryConfig(subId, cfg);
            return json(response, 200, { method: saved.method, format: saved.format, configured: true });
          }

          if (request.method === 'POST' && subPath === '/delivery-test') {
            assertSameOrigin(request);
            const sub = await getSubscription(subId, client.username);
            if (!sub) return json(response, 404, { error: 'Subscription not found' });
            if (!deliveryTests.allowed(client.username)) return json(response, 429, { error: 'Too many tests. Wait a minute and try again.' });
            deliveryTests.fail(client.username);
            if (!(await getDeliveryConfig(subId))) throw new PublicError(400, 'Save the delivery settings before testing them');
            const result = await testDelivery(subId);
            await recordDeliveryTest(subId, result);
            return json(response, 200, { ok: Boolean(result.ok), error: result.ok ? null : String(result.error ?? 'The test failed') });
          }

          if (request.method === 'POST' && subPath === '/checkout') {
            assertSameOrigin(request);
            const coIp = clientAddress(request);
            if (!checkoutAttempts.allowed(coIp)) return json(response, 429, { error: 'Too many checkout attempts. Please wait a moment.' });
            checkoutAttempts.fail(coIp);
            if (!config.stripeKey) throw new PublicError(503, 'Stripe payments not configured');
            const sub = await getSubscription(subId, client.username);
            if (!sub) return json(response, 404, { error: 'Subscription not found' });
            if (sub.status !== 'pending' || sub.stripe_subscription_id) throw new PublicError(400, 'Subscription already has an active payment');
            const feed = await getFeed(sub.feed_id);
            if (!feed) throw new PublicError(404, 'Feed not found');
            let customerId = await getStripeCustomerId(client.username);
            if (!customerId) {
              const customer = await createStripeCustomer(config, { email: client.email, username: client.username }, fetchImpl);
              customerId = customer.id;
              await setStripeCustomerId(client.username, customerId);
            }
            let cached = await getOrCreateStripeProduct(sub.feed_id, sub.frequency);
            if (!cached) {
              const product = await createStripeProduct(config, {
                name: `${feed.site_name} Data Feed (${sub.frequency})`,
                description: `Structured data delivery from ${feed.site_domain}`,
                metadata: { feed_id: sub.feed_id, frequency: sub.frequency, service_type: 'data_delivery' },
              }, fetchImpl);
              const price = await createStripePrice(config, { productId: product.id, unitAmount: sub.price_cents, currency: sub.currency }, fetchImpl);
              await saveStripeProduct(sub.feed_id, sub.frequency, { productId: product.id, priceId: price.id, priceCents: sub.price_cents, currency: sub.currency });
              cached = { price_id: price.id };
            }
            const session = await createSubscriptionCheckout(config, {
              customerId,
              priceId: cached.price_id,
              subscriptionId: sub.id,
              successUrl: `${config.successUrl}${config.successUrl.includes('?') ? '&' : '?'}feed_sub=1`,
              cancelUrl: config.cancelUrl,
            }, fetchImpl);
            return json(response, 200, { checkoutUrl: session.url });
          }

          if (request.method === 'PATCH' && subPath === '') {
            assertSameOrigin(request);
            if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
              throw new PublicError(415, 'Content-Type must be application/json');
            }
            const patchIp = clientAddress(request);
            if (!checkoutAttempts.allowed(patchIp)) return json(response, 429, { error: 'Too many attempts. Please wait a moment.' });
            checkoutAttempts.fail(patchIp);
            const sub = await getSubscription(subId, client.username);
            if (!sub) return json(response, 404, { error: 'Subscription not found' });
            const input = parseJson(await readBody(request, config.maxBodyBytes));
            const updates = {};
            if (input?.status === 'paused' && sub.status === 'active') {
              if (sub.stripe_subscription_id) await pauseStripeSubscription(config, sub.stripe_subscription_id, fetchImpl);
              updates.status = 'paused';
            }
            if (input?.status === 'active' && sub.status === 'paused') {
              if (sub.stripe_subscription_id) await resumeStripeSubscription(config, sub.stripe_subscription_id, fetchImpl);
              updates.status = 'active';
            }
            if (input?.frequency !== undefined) {
              if (!FREQUENCIES.includes(input.frequency)) throw new PublicError(400, 'Invalid frequency');
              if (input.frequency !== sub.frequency) {
                // Frequency is what the price is derived from, so changing it on a
                // subscription Stripe is already billing would hand over daily
                // deliveries at the monthly rate. That has to go through a price
                // change, not a field update.
                if (sub.stripe_subscription_id) {
                  throw new PublicError(409, 'Changing how often this feed is delivered changes its price. Cancel this subscription and start a new one at the frequency you want, or contact support to move it across for you.');
                }
                const feed = await getFeed(sub.feed_id);
                if (!feed) throw new PublicError(404, 'Feed not found');
                updates.frequency = input.frequency;
                updates.priceCents = feedPriceCents(feed, input.frequency);
              }
            }
            if (!Object.keys(updates).length) throw new PublicError(400, 'Nothing to update');
            const updated = await updateSubscription(subId, client.username, updates);
            if (!updated) return json(response, 404, { error: 'Subscription not found' });
            return json(response, 200, updated);
          }

          if (request.method === 'DELETE' && subPath === '') {
            assertSameOrigin(request);
            const sub = await getSubscription(subId, client.username);
            if (!sub) return json(response, 404, { error: 'Subscription not found' });
            if (sub.stripe_subscription_id) {
              await cancelStripeSubscription(config, sub.stripe_subscription_id, fetchImpl).catch(() => {});
            }
            const cancelled = await cancelSubscription(subId, client.username);
            if (!cancelled) return json(response, 404, { error: 'Subscription not found' });
            return json(response, 200, { ok: true });
          }
        }

        // Contact form for custom feed requests
        if (request.method === 'POST' && url.pathname === '/api/feeds/contact') {
          assertSameOrigin(request);
          const input = parseJson(await readBody(request, config.maxBodyBytes));
          const message = String(input?.message ?? '').trim();
          const website = String(input?.website ?? '').trim();
          if (message.length < 10 || message.length > 4000) throw new PublicError(400, 'Message must be between 10 and 4000 characters');
          const record = {
            id: crypto.randomUUID(), createdAt: new Date().toISOString(), type: 'feed_request',
            username: client.username, email: client.email, website, message,
          };
          const supportFile = path.resolve(config.supportFile ?? './data/support-requests.jsonl');
          await mkdir(path.dirname(supportFile), { recursive: true });
          await appendFile(supportFile, `${JSON.stringify(record)}\n`, { encoding: 'utf8', mode: 0o600 });
          return json(response, 201, { ok: true, id: record.id });
        }
      }

      return json(response, 404, { error: 'Not found' });
    } catch (error) {
      const expected = error instanceof PublicError;
      const status = expected ? error.status : 500;
      let message = expected ? error.message : 'Internal server error';
      if (!expected) {
        // A failure the code did not plan for. Without this line the only trace of a
        // broken signup, checkout or delivery save is the 500 the caller received.
        // The reference goes to the customer too, so a support report can be matched
        // to the log without them quoting anything sensitive.
        const reference = crypto.randomBytes(6).toString('hex');
        let where = '(unparsable url)';
        try { where = new URL(request.url, 'http://local').pathname; } catch { /* keep the placeholder */ }
        console.error(`Payment API error ${reference} on ${request.method} ${where}: ${error?.stack ?? error}`);
        message = `Internal server error (reference ${reference})`;
      }
      if (status === 413 && !response.headersSent) response.setHeader('Connection', 'close');
      return json(response, status, { error: message });
    }
  });

  server.requestTimeout = config.requestTimeoutMs;
  server.headersTimeout = config.requestTimeoutMs;
  server.keepAliveTimeout = Math.min(5_000, config.requestTimeoutMs);
  server.maxHeadersCount = 50;
  server.on('clientError', (error, socket) => {
    // An idle connection timing out has nothing to answer. Writing a 400 there can land
    // on a request the browser just sent, hiding a response that already succeeded.
    if (error.code === 'ECONNRESET' || !socket.writable) return;
    if (error.code === 'ERR_HTTP_REQUEST_TIMEOUT') {
      socket.destroy();
      return;
    }
    if (!socket.destroyed && !socket.writableEnded) {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    }
  });
  return server;
}
