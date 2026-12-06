import { createAdminServer } from './admin-api.js';
import { adminConfig, gatewayConfig, paymentConfig, pricingConfig, unlockerConfig } from './config.js';
import { createGateway } from './gateway.js';
import { createPaymentServer } from './payments.js';
import { createShutdown } from './shutdown.js';
import { migrate } from './db.js';
import { drain, releaseOrphanedHolds } from './store.js';
import { browserAvailable, fetchWithBrowser, fetchWithCamoufox, reapStaleBrowsers } from './browser-fetcher.js';
import { camoufoxAvailable } from './camoufox-launcher.js';
import { curlAvailable, fetchWithCurl, fetchWithDdCurl } from './curl-fetcher.js';
import { fetchThroughProxy } from './fetcher.js';
import { flareSolverrAvailable, fetchWithFlareSolverr } from './flaresolverr-fetcher.js';
import { createUnlocker } from './unlocker.js';
import { createSolver } from './capsolver.js';
import { createSolverQueue } from './solver-queue.js';

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen(port, host, () => {
      server.off('error', onError);
      resolve();
    });
  });
}

function close(server) {
  if (!server?.listening) return Promise.resolve();
  return new Promise((resolve) => server.close(() => resolve()));
}

async function main() {
  const migrations = await migrate();
  if (migrations.length) console.log(`Database migrated: ${migrations.join(', ')}`);
  // A wallet hold only exists while a request is in flight, so anything still held
  // belongs to a request that died with the previous process. Give it back before
  // serving anyone.
  const orphaned = await releaseOrphanedHolds();
  if (orphaned.holds) console.log(`Refunded ${orphaned.holds} wallet hold(s) left by the previous run (${orphaned.micros} micros)`);
  const gateway = gatewayConfig();
  const payments = paymentConfig();
  const pricing = pricingConfig();
  const proxyServer = await createGateway(gateway, { pricing });
  const unlockerSettings = unlockerConfig();
  const hasCurl = await curlAvailable();
  const hasBrowser = await browserAvailable();
  const hasCamoufox = await camoufoxAvailable();
  const hasFlaresolverr = await flareSolverrAvailable();
  const solver = createSolver({ apiKey: unlockerSettings.capsolverApiKey, solverifyKey: unlockerSettings.solverifyApiKey });
  const keepaliveFetch = hasCurl ? fetchWithCurl : fetchThroughProxy;
  const solverQueue = unlockerSettings.humanSolverEnabled
    ? createSolverQueue({
        gateway,
        ttlMs: unlockerSettings.solverTaskTtlMs,
        maxPending: unlockerSettings.solverMaxPending,
        cookieTtlMs: unlockerSettings.solverCookieTtlMs,
        keepaliveImpl: keepaliveFetch,
      })
    : null;
  const unlocker = unlockerSettings.enabled
    ? createUnlocker({
        gateway, pricing, config: unlockerSettings,
        fetchImpl: hasCurl ? fetchWithCurl : undefined,
        ddCurlFetchImpl: hasCurl ? fetchWithDdCurl : null,
        browserFetchImpl: hasBrowser ? fetchWithBrowser : null,
        camoufoxFetchImpl: hasCamoufox ? fetchWithCamoufox : null,
        flareSolverrFetchImpl: hasFlaresolverr ? fetchWithFlareSolverr : null,
        solverImpl: solver,
        solverQueue,
      })
    : null;
  await unlocker?.ledger.load();
  await unlocker?.loadKnowledge();
  const paymentServer = createPaymentServer(payments, { unlocker, pricing, mobile: Boolean(gateway.upstreamMobile) });
  const admin = adminConfig();
  const adminServer = admin.token ? createAdminServer(admin, { unlocker, solverQueue }) : null;
  let startupComplete = false;

  proxyServer.on('error', (error) => {
    if (startupComplete) console.error(`Proxy gateway error: ${error.message}`);
  });
  paymentServer.on('error', (error) => {
    if (startupComplete) console.error(`Payment API error: ${error.message}`);
  });

  try {
    await listen(proxyServer, gateway.port, gateway.host);
    await listen(paymentServer, payments.port, payments.host);
    // Loopback only: the admin API is for the CLI on this machine, never the internet.
    if (adminServer) await listen(adminServer, admin.port, '127.0.0.1');
  } catch (error) {
    await Promise.all([close(proxyServer), close(paymentServer), close(adminServer)]);
    throw error;
  }

  const proxyScheme = gateway.tlsCertFile ? 'https' : 'http';
  console.log(`Proxy gateway listening on ${proxyScheme}://${gateway.host}:${gateway.port}`);
  console.log(`Payment API listening on http://${payments.host}:${payments.port}`);
  console.log(adminServer ? `Admin API listening on http://127.0.0.1:${admin.port}` : 'Admin API disabled: set ADMIN_TOKEN to top up accounts while running');
  console.log(unlocker ? 'Web Unlocker enabled at POST /v1/unlock' : 'Web Unlocker disabled (UNLOCKER_ENABLED=false)');
  if (unlocker && hasCurl) console.log('curl_cffi fetcher enabled: Chrome + Firefox TLS impersonation for anti-bot bypass');
  else if (unlocker) console.log('curl_cffi not available: using Node TLS (install curl_cffi for better anti-bot bypass)');
  if (unlocker && hasBrowser) console.log('Browser fetcher enabled: blocked sites will escalate to Chromium');
  else if (unlocker) console.log('Browser fetcher not available: install patchright or playwright for browser escalation');
  if (unlocker && hasFlaresolverr) console.log('FlareSolverr enabled: Cloudflare managed challenges will escalate to FlareSolverr');
  if (solver) console.log(`CAPTCHA solver: ${solver.backend} backend active`);
  if (solverQueue) console.log('Human solver queue enabled');
  if (!payments.stripeKey) console.log('Stripe disabled: configure STRIPE_SECRET_KEY to enable checkout');
  startupComplete = true;

  // Browsers left behind by a failed stealth-browser run are killed once a minute.
  if (unlocker && hasCamoufox) {
    setInterval(() => {
      void reapStaleBrowsers().then((killed) => { if (killed) console.log(`Reaped ${killed} stale browser process(es)`); }).catch(() => {});
    }, 60_000).unref();
  }

  // systemd stops the service with SIGTERM: stop listening, let in-flight unlocks and
  // database writes finish (at most 10 s), write the ledger snapshot, then exit.
  const stop = createShutdown({ servers: [proxyServer, paymentServer, adminServer], unlocker, drainStore: drain });
  const shutdown = () => {
    console.log('Shutting down: waiting for in-flight requests and store writes');
    void stop().finally(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

// Several background writes are started without being awaited (usage events, the cost
// ledger, site knowledge). A rejection in one of those would otherwise terminate the
// process on Node's default behaviour, dropping every proxy tunnel and in-flight unlock
// for what is usually a failed write. Log it and keep serving.
process.on('unhandledRejection', (reason) => {
  const detail = reason instanceof Error ? (reason.stack ?? reason.message) : String(reason);
  console.error(`Unhandled rejection (continuing): ${detail}`);
});

// An uncaught exception leaves state unknown, so this still exits — but it exits having
// said what happened, which the default does not. systemd restarts the service.
process.on('uncaughtException', (error) => {
  console.error(`Uncaught exception, exiting: ${error?.stack ?? error}`);
  process.exit(1);
});

main().catch((error) => {
  console.error(`Startup failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
});
