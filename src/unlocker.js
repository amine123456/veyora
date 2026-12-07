import crypto from "node:crypto";
import dns from "node:dns/promises";
import { StringDecoder } from "node:string_decoder";
import { upstreamAuthorization, upstreamEndpoint } from "./auth.js";
import { fetchThroughProxy, chromeHeaders } from "./fetcher.js";
import { createLedger } from "./ledger.js";
import { resolveTarget } from "./gateway.js";
import { authenticateApiKey, insertUsageEvent, releaseFunds, reserveFunds, returnSandboxLive, sandboxLiveUsed, settleHold, takeSandboxLive } from "./store.js";
import { feedCatalogMap } from "./feeds-store.js";
import { scenarioList, simulate } from "./sandbox.js";
import * as siteKnowledge from "./site-knowledge.js";

// Web Unlocker: POST /v1/unlock fetches one public page for an API-key holder. Each
// request is priced up front from the wallet and refunded unless the page came back.
// Attempts climb a ladder of exits (residential, a new residential IP, then mobile) and
// remember per site which rung last worked, so hard sites start where they succeed.

const GIB = 1024 ** 3;
const MAX_REQUEST_BODY = 16 * 1024;
const MAX_REDIRECTS = 5;
const DOMAIN_MEMORY_MS = 30 * 60 * 1000;
const MAX_TRACKED = 50_000;
const MAX_COOKIES = 100;
const MARKER_SCAN_LIMIT = 150 * 1024;
const REQUEST_FIELDS = new Set(["url", "country", "render", "session"]);
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const BLOCK_STATUSES = new Set([403, 429, 503]);
// Pages that are really there (or really gone) are billed like a 200.
const BILLABLE_STATUSES = new Set([404, 410]);
const RETRYABLE_ERRORS = new Set(["PROXY", "TIMEOUT", "NETWORK", "TLS", "ENCODING", "BUSY"]);

// Text found on anti-bot challenge and block pages. Only scanned on small HTML bodies:
// real pages often embed the same vendors' scripts, but never at challenge-page size.
// Each has a name so diagnostics (unlock-test) can say which one matched.
const CHALLENGE_MARKERS = [
  ["cloudflare-challenge-title", /<title>\s*just a moment\.\.\.\s*<\/title>/i],
  ["cloudflare-challenge-script", /cf-chl-|cf_chl_opt|cf-browser-verification/i],
  ["cloudflare-block", /attention required! \| cloudflare/i],
  ["imperva", /incapsula incident id|request unsuccessful\. incapsula/i],
  ["perimeterx", /px-captcha|perimeterx block/i],
  ["datadome", /captcha-delivery\.com|geo\.captcha-delivery/i],
  // Akamai's edge block page: <TITLE>Access Denied</TITLE> ... "Reference #18.xxxx" and a
  // link to errors.edgesuite.net. Akamai writes both with HTML entities
  // (Reference&#32;&#35;18&#46;..., errors&#46;edgesuite&#46;net), so markers are matched
  // against the text with numeric entities decoded.
  ["akamai-access-denied", /<title>\s*access denied\s*<\/title>[\s\S]*reference\s*#/i],
  ["akamai-edgesuite", /errors\.edgesuite\.net/i],
  ["akamai-challenge", /\/_sec\/cp_challenge/i],
  // Akamai Bot Manager's behavioural ("press and hold") interstitial, served as a 200.
  ["akamai-behavioral", /sec-if-cpt-container|scf-akamai-logo|sec-bc-tile-container/i],
  // Site-styled denial pages, e.g. mobile.de's "Zugriff verweigert / Access denied".
  // The title must be only the phrase(s), so "Help: access denied errors" is not a match.
  ["access-denied-title", /<title>\s*(?:(?:access denied|zugriff verweigert)\s*[/|:–-]?\s*)+<\/title>/i],
  ["datadome-adblock", /please enable js and disable any ad blocker/i],
  // AWS WAF's JavaScript challenge (Amazon, Booking, Trustpilot): served as 202 or 403.
  ["aws-waf", /awsWafCookieDomainList|gokuProps|\.awswaf\.com/i],
  ["captcha", /verify you are human|are you a robot\?|verify that you['’]re not a robot/i],
  ["bot-block", /(?:que eres|sei) un (?:bot|robot)|(?:you['’]re|you are) a (?:bot|robot)/i],
  // Cloudflare Turnstile managed challenge: the page embeds Turnstile JS/iframe.
  ["cloudflare-turnstile", /challenges\.cloudflare\.com|cf-turnstile-response|turnstile\.render/i],
  // Google's no-results stub that only redirects to its enable-JavaScript page.
  ["google-enablejs", /\/httpservice\/retry\/enablejs/i],
];

// Decodes numeric character references (&#46; &#x2E;) so entity-encoded block pages match.
function decodeNumericEntities(text) {
  return text.replace(/&#(x[0-9a-f]{1,6}|[0-9]{1,7});/gi, (entity, code) => {
    const point = code[0] === "x" || code[0] === "X" ? Number.parseInt(code.slice(1), 16) : Number(code);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

class PublicError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// Writes a page response as JSON without building the whole document in memory: the
// metadata first, then the body encoded and escaped in slices, honouring backpressure.
// A 5 MB page then costs its buffer plus one slice, not three more full-size copies.
const BODY_SLICE = 48 * 1024; // a multiple of 3, so base64 slices need no padding

async function sendPage(response, value, body, encoding) {
  if (response.headersSent) return response.destroy();
  response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  // Waits for 'drain' (or 'close' if the client goes away), removing the other listener
  // so a slow reader does not pile up one 'close' listener per slice.
  const write = (chunk) => (response.write(chunk) || response.destroyed
    ? undefined
    : new Promise((resolve) => {
        const done = () => {
          response.off("drain", done);
          response.off("close", done);
          resolve();
        };
        response.on("drain", done);
        response.on("close", done);
      }));
  const head = JSON.stringify(value);
  await write(`${head.slice(0, -1)},"body":"`);
  const decoder = encoding === "base64" ? null : new StringDecoder(encoding);
  for (let start = 0; start < body.length && !response.destroyed; start += BODY_SLICE) {
    const slice = body.subarray(start, start + BODY_SLICE);
    await write(decoder ? JSON.stringify(decoder.write(slice)).slice(1, -1) : slice.toString("base64"));
  }
  if (decoder) await write(JSON.stringify(decoder.end()).slice(1, -1));
  response.end('"}');
}

function send(response, status, value, headers = {}) {
  if (response.headersSent) return response.destroy();
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  response.end(JSON.stringify(value));
}

function matchesDomain(hostname, domains) {
  if (domains.has(hostname)) return true;
  for (let index = hostname.indexOf("."); index !== -1; index = hostname.indexOf(".", index + 1)) {
    if (domains.has(hostname.slice(index + 1))) return true;
  }
  return false;
}

function premiumMultiplier(hostname, premiumDomains) {
  for (let candidate = hostname; candidate; ) {
    if (premiumDomains.has(candidate)) return premiumDomains.get(candidate);
    const dot = candidate.indexOf(".");
    candidate = dot === -1 ? "" : candidate.slice(dot + 1);
  }
  return 1;
}

// Country-code domains whose sites expect visitors from that country. Protected sites
// (Akamai, Cloudflare country rules) often refuse foreign exits outright: mobile.de passed
// 5 of 6 tries from German exits and 0 of 4 from random ones. Used only when the caller
// names no country. Country-code TLDs sold as generic ones (.io, .co, .tv, .me...) are left out.
const TLD_COUNTRIES = new Map([
  ...["de", "fr", "es", "it", "nl", "be", "at", "ch", "pl", "cz", "sk", "pt", "ie", "se", "no", "dk", "fi", "gr", "ro", "hu",
    "bg", "hr", "si", "lt", "lv", "ee", "ca", "au", "nz", "jp", "br", "mx", "ar", "cl", "tr", "in", "za", "us"].map((code) => [code, code]),
  ["uk", "gb"],
]);

// The exit country to use for a site when the caller did not choose one, or null.
export function siteCountry(hostname, overrides = new Map()) {
  const host = hostname.toLowerCase();
  for (let candidate = host; candidate; ) {
    if (overrides.has(candidate)) return overrides.get(candidate);
    const dot = candidate.indexOf(".");
    candidate = dot === -1 ? "" : candidate.slice(dot + 1);
  }
  return TLD_COUNTRIES.get(host.slice(host.lastIndexOf(".") + 1)) ?? null;
}

export function siteOf(hostname) {
  return hostname.replace(/^www\./, "");
}

// Fixed-window counter per key, pruned as it grows.
function windowCounter(limit, windowMs = 60_000) {
  const counts = new Map();
  return {
    take(key, now = Date.now()) {
      let entry = counts.get(key);
      if (!entry || now - entry.start >= windowMs) {
        if (counts.size >= MAX_TRACKED) counts.clear();
        entry = { start: now, count: 0 };
        counts.set(key, entry);
      }
      entry.count += 1;
      return entry.count <= limit;
    },
    exceeded(key, now = Date.now()) {
      const entry = counts.get(key);
      return Boolean(entry && now - entry.start < windowMs && entry.count >= limit);
    },
  };
}

// A minimal cookie jar: name/value per domain with expiry, enough to carry
// anti-bot clearance cookies and redirect-set cookies between requests.
export class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  store(hostname, setCookies, now = Date.now()) {
    for (const line of [].concat(setCookies ?? [])) {
      const [pair, ...attributes] = String(line).split(";");
      const separator = pair.indexOf("=");
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,256}$/.test(name) || value.length > 4096 || /[\r\n;]/.test(value)) continue;
      let domain = hostname;
      let expiresAt = Infinity;
      let maxAgeSet = false;
      for (const attribute of attributes) {
        const [rawKey, ...rest] = attribute.split("=");
        const key = rawKey.trim().toLowerCase();
        const attributeValue = rest.join("=").trim();
        if (key === "domain" && attributeValue) {
          const candidate = attributeValue.replace(/^\./, "").toLowerCase();
          domain = candidate.includes(".") && (hostname === candidate || hostname.endsWith(`.${candidate}`)) ? candidate : null;
        } else if (key === "max-age") {
          const seconds = Number(attributeValue);
          if (Number.isFinite(seconds)) {
            expiresAt = now + seconds * 1000;
            maxAgeSet = true;
          }
        } else if (key === "expires" && !maxAgeSet) {
          const time = Date.parse(attributeValue);
          if (Number.isFinite(time)) expiresAt = time;
        }
      }
      if (domain === null) continue;
      const id = `${domain}\t${name}`;
      this.cookies.delete(id);
      if (expiresAt <= now) continue;
      this.cookies.set(id, { domain, name, value, expiresAt });
      while (this.cookies.size > MAX_COOKIES) this.cookies.delete(this.cookies.keys().next().value);
    }
  }

  header(hostname, now = Date.now()) {
    const pairs = [];
    for (const [id, cookie] of this.cookies) {
      if (cookie.expiresAt <= now) {
        this.cookies.delete(id);
        continue;
      }
      if (hostname === cookie.domain || hostname.endsWith(`.${cookie.domain}`)) pairs.push(`${cookie.name}=${cookie.value}`);
    }
    return pairs.join("; ");
  }
}

// Least-recently-used map with expiry, for sticky exits and per-site memory.
function expiringMap(max) {
  const entries = new Map();
  return {
    get(key, now = Date.now()) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now) {
        entries.delete(key);
        return undefined;
      }
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key, value, ttlMs, now = Date.now()) {
      entries.delete(key);
      entries.set(key, { value, expiresAt: now + ttlMs });
      while (entries.size > max) entries.delete(entries.keys().next().value);
    },
    delete(key) {
      entries.delete(key);
    },
  };
}

function isHtml(headers) {
  return /text\/html|application\/xhtml/i.test(String(headers["content-type"] ?? ""));
}

// "ok": the page; "small": an HTML page so small it may be a soft block; "blocked": an
// anti-bot answer; "retry": a server or exit failure; "final": a client error from the
// site that another IP will not change. `reasons` names what decided it: the status, a
// header, or the challenge markers that matched.
export function diagnose(result, minBodyBytes) {
  const reasons = [];
  if (/akamaighost/i.test(String(result.headers.server ?? ""))) reasons.push("server:AkamaiGHost");
  if (String(result.headers["cf-mitigated"] ?? "").toLowerCase() === "challenge") {
    return { outcome: "blocked", reasons: [...reasons, "header:cf-mitigated"] };
  }
  if (/^cloudflare$/i.test(String(result.headers.server ?? ""))) reasons.push("header:server-cloudflare");
  if (result.headers["cf-ray"]) reasons.push("header:cf-ray");
  if (isHtml(result.headers) && result.body.length <= MARKER_SCAN_LIMIT) {
    const text = decodeNumericEntities(result.body.toString("latin1"));
    for (const [name, pattern] of CHALLENGE_MARKERS) if (pattern.test(text)) reasons.push("marker:" + name);
  }
  const status = "status:" + result.status;
  if (BLOCK_STATUSES.has(result.status)) {
    const hasMarkers = reasons.some((r) => r.startsWith("marker:"));
    const largePage = isHtml(result.headers) && result.body.length > MARKER_SCAN_LIMIT;
    if (largePage && !hasMarkers) return { outcome: "ok", reasons };
    return { outcome: "blocked", reasons: [status, ...reasons] };
  }
  if (result.status >= 500) return { outcome: "retry", reasons: [status, ...reasons] };
  if (result.status >= 400 && !BILLABLE_STATUSES.has(result.status)) return { outcome: "final", reasons: [status, ...reasons] };
  if (reasons.some((reason) => reason.startsWith("marker:"))) return { outcome: "blocked", reasons };
  // A page navigation answered 202 with a small HTML body is a challenge, not the page:
  // challenge vendors use 202 for "come back after running this script".
  if (result.status === 202 && isHtml(result.headers) && result.body.length <= MARKER_SCAN_LIMIT) {
    return { outcome: "blocked", reasons: [status, ...reasons] };
  }
  // A document that has a head but no body is a page caught mid-load (a browser read it
  // before the server finished streaming): not the page, and worth another try.
  if (isHtml(result.headers) && result.status === 200 && result.body.length <= MARKER_SCAN_LIMIT) {
    const text = result.body.toString("latin1");
    if (/<head[\s>]/i.test(text) && !/<body[\s>]/i.test(text)) return { outcome: "retry", reasons: [...reasons, "incomplete:no-body"] };
  }
  if (isHtml(result.headers) && result.status === 200 && result.body.length < minBodyBytes) {
    return { outcome: "small", reasons: [...reasons, "size:" + result.body.length] };
  }
  return { outcome: "ok", reasons };
}

export function classify(result, minBodyBytes) {
  return diagnose(result, minBodyBytes).outcome;
}

// Akamai Bot Manager sets _abck on a visitor it is scoring; seeing it issued tells us a
// site is behind Bot Manager even when the page itself came back.
function issuesAbck(setCookie) {
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return cookies.some((cookie) => /^\s*_abck=/i.test(cookie));
}

function bodyEncoding(headers) {
  const type = String(headers["content-type"] ?? "").toLowerCase();
  if (type && !/^text\/|json|xml|javascript|ecmascript|x-www-form-urlencoded/.test(type)) return "base64";
  return /charset=["']?(iso-8859-1|latin1|windows-1252|us-ascii)/.test(type) ? "latin1" : "utf8";
}

// The charset a text page declares: the Content-Type header first, else an HTML <meta> tag.
function declaredCharset(headers, body) {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(String(headers["content-type"] ?? ""))?.[1];
  if (fromHeader) return fromHeader.toLowerCase();
  if (!isHtml(headers)) return null;
  return /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(body.subarray(0, 4096).toString("latin1"))?.[1]?.toLowerCase() ?? null;
}

// How the body is put into the JSON response. Text in a legacy charset (windows-1250,
// iso-8859-2, shift_jis...) is converted to UTF-8 first: sent as it is, every accented
// letter would arrive as U+FFFD. Unknown charsets fall back to UTF-8 decoding.
export function textBody(headers, body) {
  const encoding = bodyEncoding(headers);
  if (encoding !== "utf8") return { encoding, body };
  const charset = declaredCharset(headers, body);
  if (!charset || charset === "utf-8" || charset === "utf8") return { encoding, body };
  if (/^(iso-8859-1|latin1|windows-1252|us-ascii)$/.test(charset)) return { encoding: "latin1", body };
  try {
    return { encoding, body: Buffer.from(new TextDecoder(charset).decode(body), "utf8") };
  } catch {
    return { encoding, body };
  }
}

export { createLedger };

export function createUnlocker({
  gateway,
  pricing,
  config,
  lookup = dns.lookup,
  fetchImpl = fetchThroughProxy,
  ddCurlFetchImpl = null,
  browserFetchImpl = null,
  camoufoxFetchImpl = null,
  flareSolverrFetchImpl = null,
  solverImpl = null,
  solverQueue = null,
  tlsOptions = {},
  authenticate = authenticateApiKey,
  sandboxStore = { take: takeSandboxLive, giveBack: returnSandboxLive, used: sandboxLiveUsed },
  log = console,
}) {
  const ledger = createLedger(config.ledgerFile, {
    flagMinRequests: config.flagMinRequests,
    maxBytes: config.ledgerMaxBytes,
    keep: config.ledgerKeep,
    log,
  });
  const keyRequests = windowCounter(config.requestsPerMinutePerKey);
  const authFailures = windowCounter(30);
  const sessions = expiringMap(MAX_TRACKED);
  const siteMemory = expiringMap(MAX_TRACKED);
  const abckLogged = expiringMap(MAX_TRACKED); // sites whose _abck issue was logged recently
  const ddCurlSessions = expiringMap(MAX_TRACKED);
  const DD_CURL_TTL_MS = 5 * 60_000;
  const sessionTtlMs = (gateway.upstreamSessionTtlSeconds ?? 600) * 1000;
  const activeByAccount = new Map();
  let active = 0;

  // Feed catalog cache for the blocked → data feeds suggestion.
  let feedCatalogCache = new Map();
  const refreshFeedCatalog = () => feedCatalogMap().then((m) => { feedCatalogCache = m; }).catch(() => {});
  refreshFeedCatalog();
  const feedCatalogTimer = setInterval(refreshFeedCatalog, 5 * 60_000);
  feedCatalogTimer.unref();

  // Several plain HTTP tries, each on a new IP, before any browser: DataDome sites such as
  // leboncoin.fr block some IPs but serve plain requests from others, while every browser
  // engine gets caught there. Blocked HTTP answers are tiny, so retries cost little.
  const httpPools = Array.from({ length: config.httpAttempts ?? 3 }, () => "residential");
  const browserOk = Boolean(browserFetchImpl) && config.browserEnabled !== false;
  const camoufoxOk = Boolean(camoufoxFetchImpl) && config.browserEnabled !== false;
  const mobileOk = Boolean(gateway.upstreamMobile);
  // Escalation ladder: HTTP residential → Chromium browser → Camoufox (stealth Firefox)
  // → mobile HTTP → Camoufox on mobile. Mobile IPs have better reputation and may skip
  // challenges that block residential exits entirely (DataDome strict tier, etc.).
  const browserPools = browserOk ? ["browser-residential", "ref-browser-residential"] : [];
  const camoufoxPools = camoufoxOk ? ["camoufox-residential"] : [];
  const mobilePools = mobileOk ? ["mobile", ...(camoufoxOk ? ["camoufox-mobile"] : [])] : [];
  const flareSolverrOk = Boolean(flareSolverrFetchImpl);
  const flareSolverrPools = flareSolverrOk ? ["flaresolverr-residential", ...(mobileOk ? ["flaresolverr-mobile"] : [])] : [];
  const solverOk = Boolean(solverImpl);
  const solverPools = solverOk ? ["solver-residential", ...(mobileOk ? ["solver-mobile"] : [])] : [];
  const pools = [...httpPools, ...browserPools, ...camoufoxPools, ...mobilePools, ...flareSolverrPools, ...solverPools];
  const isBrowserRung = (rung) => rung.includes("browser-") || rung.startsWith("camoufox-") || rung.startsWith("flaresolverr-");
  const isBrowserNotFs = (rung) => isBrowserRung(rung) && !isFlareSolverrRung(rung);
  const isCamoufoxRung = (rung) => rung.startsWith("camoufox-");
  const isFlareSolverrRung = (rung) => rung.startsWith("flaresolverr-");
  const isRefererRung = (rung) => rung.startsWith("ref-");
  const isSolverRung = (rung) => rung.startsWith("solver-");
  const poolOf = (rung) => rung.replace(/^ref-/, "").replace(/^browser-/, "").replace(/^camoufox-/, "").replace(/^flaresolverr-/, "").replace(/^solver-/, "");
  const poolForStep = (step) => pools[Math.min(step, pools.length - 1)];
  const costPerGb = { residential: pricing.costResidentialPerGbMicros, mobile: pricing.costMobilePerGbMicros };
  // Explicit, so a config without the key means "no ceiling" rather than every
  // comparison against undefined silently being false.
  const costCeilingMicros = config.maxCostPerRequestMicros ?? Infinity;
  let browserActive = 0;

  async function checkTarget(url) {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new PublicError(400, "url must be http or https");
    if (url.username || url.password) throw new PublicError(400, "url must not contain credentials");
    if (url.port !== "") throw new PublicError(400, "Only the standard ports 80 and 443 are supported");
    const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (matchesDomain(hostname, config.blockedDomains)) {
      throw new PublicError(403, "This site is not available through the unlocker (see the acceptable-use policy)");
    }
    const resolved = await resolveTarget(url.hostname, { destinationAllowlist: [], dnsTimeoutMs: gateway.dnsTimeoutMs }, lookup);
    if (!resolved) throw new PublicError(403, "Destination not allowed or not resolvable");
    return url;
  }

  function newExit(pool) {
    return { pool, sid: crypto.randomBytes(8).toString("hex"), jar: new CookieJar() };
  }

  // One attempt on one exit, following redirects. Each hop is checked like the first URL.
  async function fetchOnExit(exit, username, country, startUrl, deadline) {
    let url = startUrl;
    let referer = "";
    let wireBytes = 0;
    for (let hop = 0; ; hop += 1) {
      const remaining = Math.min(config.attemptTimeoutMs, deadline - Date.now());
      if (remaining < 250) {
        const error = new Error("Out of time");
        error.code = "TIMEOUT";
        error.wireBytes = wireBytes;
        throw error;
      }
      const endpoint = upstreamEndpoint(gateway, exit.pool);
      let result;
      try {
        result = await fetchImpl({
          url,
          proxy: {
            host: endpoint.host,
            port: endpoint.port,
            tls: gateway.upstreamTls,
            authorization: upstreamAuthorization(gateway, { username, country, session: exit.sid, pool: exit.pool }),
          },
          timeoutMs: remaining,
          maxBytes: config.maxResponseBytes,
          cookie: exit.jar.header(url.hostname),
          referer,
          tlsOptions,
        });
      } catch (error) {
        error.wireBytes = wireBytes + (error.wireBytes ?? 0);
        throw error;
      }
      wireBytes += result.wireBytes ?? 0;
      exit.jar.store(url.hostname, result.headers["set-cookie"]);
      if (issuesAbck(result.headers["set-cookie"])) {
        result.abck = true;
        const cookieSite = siteOf(url.hostname);
        if (!abckLogged.get(cookieSite)) {
          abckLogged.set(cookieSite, true, DOMAIN_MEMORY_MS);
          log.info?.(`Unlocker: ${cookieSite} issued an _abck cookie (Akamai Bot Manager) on a ${exit.pool} exit, status ${result.status}`);
        }
      }
      const location = result.headers.location;
      if (!REDIRECTS.has(result.status) || !location || hop >= MAX_REDIRECTS) return { ...result, url, wireBytes };
      let next;
      try {
        next = await checkTarget(new URL(location, url));
      } catch {
        // A redirect to somewhere we will not go is returned as it is.
        return { ...result, url, wireBytes };
      }
      referer = url.href;
      url = next;
    }
  }

  // Browser-based fetch: the browser handles redirects and cookies internally.
  async function browserFetchOnExit(exit, username, country, startUrl, deadline, { useReferer = false, useCamoufox = false, signal } = {}) {
    const impl = useCamoufox ? camoufoxFetchImpl : browserFetchImpl;
    if (!impl) {
      const error = new Error(useCamoufox ? "Camoufox not available" : "Browser fetcher not available");
      error.code = "NETWORK";
      error.wireBytes = 0;
      throw error;
    }
    const cap = useCamoufox ? 90_000 : (config.browserTimeoutMs ?? 45_000);
    const remaining = Math.min(cap, deadline - Date.now());
    if (remaining < 2000) {
      const error = new Error("Out of time for browser attempt");
      error.code = "TIMEOUT";
      error.wireBytes = 0;
      throw error;
    }
    if (browserActive >= (config.browserMaxConcurrent ?? 2)) {
      const error = new Error("Browser concurrency limit");
      error.code = "BUSY";
      error.wireBytes = 0;
      throw error;
    }
    browserActive += 1;
    try {
      const endpoint = upstreamEndpoint(gateway, exit.pool);
      const result = await impl({
        url: startUrl,
        proxy: {
          host: endpoint.host,
          port: endpoint.port,
          tls: gateway.upstreamTls,
          authorization: upstreamAuthorization(gateway, { username, country, session: exit.sid, pool: exit.pool }),
        },
        timeoutMs: remaining,
        maxBytes: config.maxResponseBytes,
        cookie: exit.jar.header(startUrl.hostname),
        referer: "",
        country: country ?? "",
        useReferer,
        signal,
      });
      exit.jar.store(startUrl.hostname, result.headers["set-cookie"]);
      const wireBytes = result.wireBytes ?? 0;
      return { ...result, url: result.url ?? startUrl, wireBytes };
    } finally {
      browserActive -= 1;
    }
  }

  // DataDome curl replay: when Camoufox succeeds on a DD site, its cookies are
  // cached. Subsequent requests replay them via curl_cffi with Firefox 133 TLS +
  // H2 fingerprint — the same approach that broke through DD on LaCentrale and G2.
  // One 30s browser warm → hundreds of fast HTTP fetches (1-2s each).
  async function ddCurlFetchOnExit(exit, username, country, startUrl, deadline, cachedSession) {
    if (!ddCurlFetchImpl) {
      const error = new Error("DD curl not available");
      error.code = "NETWORK";
      error.wireBytes = 0;
      throw error;
    }
    const remaining = Math.min(config.attemptTimeoutMs, deadline - Date.now());
    if (remaining < 1000) {
      const error = new Error("Out of time for dd-curl attempt");
      error.code = "TIMEOUT";
      error.wireBytes = 0;
      throw error;
    }
    const endpoint = upstreamEndpoint(gateway, exit.pool);
    const cookie = cachedSession.cookieStr || exit.jar.header(startUrl.hostname);
    const result = await ddCurlFetchImpl({
      url: startUrl,
      proxy: {
        host: endpoint.host,
        port: endpoint.port,
        tls: gateway.upstreamTls,
        authorization: upstreamAuthorization(gateway, { username, country, session: exit.sid, pool: exit.pool }),
      },
      timeoutMs: remaining,
      maxBytes: config.maxResponseBytes,
      cookie,
      referer: "",
    });
    exit.jar.store(startUrl.hostname, result.headers["set-cookie"]);
    const wireBytes = result.wireBytes ?? 0;
    return { ...result, url: result.url ?? startUrl, wireBytes };
  }

  // Solver-backed fetch: HTTP fetch → detect CAPTCHA → if t=bv (IP banned) retry
  // with a fresh exit up to SOLVER_IP_TRIES times → once t=fe, submit to CapSolver
  // → inject clearance cookies → re-fetch on the same exit.
  // WAF type detected from challenge markers — used to skip futile rungs.
  const siteWaf = expiringMap(MAX_TRACKED);
  const isPatchrightRung = (rung) => isBrowserNotFs(rung) && !isCamoufoxRung(rung);
  const firstPatchrightStep = pools.findIndex(isPatchrightRung);
  const firstCamoufoxStep = pools.findIndex((rung) => isCamoufoxRung(rung));
  const firstFsStep = pools.findIndex((rung) => isFlareSolverrRung(rung));
  const firstSolverStep = pools.findIndex((rung) => isSolverRung(rung));

  // Which rung to jump to once a site's WAF is known. Cloudflare's managed challenge
  // needs a real challenge solver, so FlareSolverr comes before Camoufox there; Akamai
  // and AWS WAF are fingerprint checks that stealth Firefox passes natively, so
  // Camoufox comes first. Expressed as a preference order rather than a chain of ifs
  // because the earlier version fell through to FlareSolverr whenever Chromium was
  // missing, sending Akamai sites to the one tool that cannot help them.
  const browserFirstStep = (waf) => {
    const order = waf === "cloudflare"
      ? [firstPatchrightStep, firstFsStep, firstCamoufoxStep]
      : [firstPatchrightStep, firstCamoufoxStep, firstFsStep];
    return order.find((step) => step >= 0) ?? -1;
  };

  async function loadKnowledge() {
    try {
      const known = await siteKnowledge.loadAll();
      let seeded = 0;
      for (const [site, k] of known) {
        if (k.waf) siteWaf.set(site, k.waf, DOMAIN_MEMORY_MS);
        if (k.bestRung != null && k.bestRung < pools.length) {
          siteMemory.set(site, { step: k.bestRung, uses: 0 }, DOMAIN_MEMORY_MS);
          seeded += 1;
        }
      }
      if (seeded) log.info?.(`Site knowledge: loaded ${known.size} sites, seeded ${seeded} into ladder memory`);
    } catch (err) {
      log.warn?.(`Site knowledge load failed (non-fatal): ${err.message}`);
    }
  }

  function recordKnowledge(outcome) {
    const success = outcome.billable;
    const lastAttempt = outcome.attempts?.at(-1);
    const rung = success && lastAttempt ? outcome.attempts.findIndex((a) => a.outcome === "ok") : undefined;
    const step = rung != null && rung >= 0 ? rung : outcome.attempts?.length ? outcome.attempts.length - 1 : 0;
    siteKnowledge.record({
      site: outcome.site,
      waf: siteWaf.get(outcome.site) ?? null,
      rung: step,
      pool: lastAttempt?.pool ?? null,
      country: null,
      solverUsed: outcome.solverUsed ?? false,
      success,
      ms: outcome.ms ?? 0,
    }).catch((err) => log.warn?.(`Site knowledge write failed: ${err.message}`));
  }

  function wafFromReasons(reasons) {
    for (const r of reasons) {
      if (r.startsWith("marker:cloudflare-") || r === "header:cf-mitigated" || r === "header:server-cloudflare" || r === "header:cf-ray") return "cloudflare";
      if (r.startsWith("marker:datadome")) return "datadome";
      if (r.startsWith("marker:akamai-") || r === "marker:access-denied-title") return "akamai";
      if (r.startsWith("marker:aws-waf")) return "aws";
      if (r.startsWith("marker:imperva")) return "imperva";
      if (r.startsWith("marker:perimeterx")) return "perimeterx";
    }
    return null;
  }

  async function flareSolverrFetchOnExit(exit, country, startUrl, deadline) {
    // FlareSolverr needs at least 15s to load a page through a proxy. If the deadline
    // is too tight (after camoufox ate most of the budget), extend it.
    const remaining = deadline - Date.now();
    const timeoutMs = Math.max(15_000, remaining);
    const endpoint = upstreamEndpoint(gateway, exit.pool);
    const auth = upstreamAuthorization(gateway, { country, session: exit.sid, pool: exit.pool });
    try {
      return await flareSolverrFetchImpl({
        url: startUrl,
        proxy: { host: endpoint.host, port: endpoint.port, tls: gateway.upstreamTls, authorization: auth },
        timeoutMs,
        cookie: exit.jar?.header(startUrl.hostname) ?? "",
      });
    } catch (err) {
      const wrapped = new Error(err.message);
      wrapped.code = err.code ?? "NETWORK";
      wrapped.wireBytes = 0;
      throw wrapped;
    }
  }

  const SOLVER_IP_TRIES = 4;
  const CAMOUFOX_IP_TRIES = 3;
  const CAMOUFOX_DD_IP_TRIES = 50;

  function solverProxyString(currentExit, username, country) {
    const endpoint = upstreamEndpoint(gateway, currentExit.pool);
    const auth = upstreamAuthorization(gateway, { username, country, session: currentExit.sid, pool: currentExit.pool });
    const decoded = Buffer.from(auth.replace(/^Basic /, ""), "base64").toString();
    const colonIdx = decoded.indexOf(":");
    const proxyUser = decoded.slice(0, colonIdx);
    const proxyPass = decoded.slice(colonIdx + 1);
    if (config.solverRelayHost && config.solverRelayPort) {
      return `${config.solverRelayHost}:${config.solverRelayPort}:${proxyUser}:${proxyPass}`;
    }
    return `${endpoint.host}:${endpoint.port}:${proxyUser}:${proxyPass}`;
  }

  // `spend` is a counter the caller owns, so solves already paid for are still counted
  // when this throws. A request that bought three solves and then failed cost us the
  // same as one that bought three and succeeded.
  async function solverFetchOnExit(exit, username, country, startUrl, originalDeadline, aborted = () => false, spend = { solves: 0 }) {
    // The solver rung needs at least 200s total: ~40s FlareSolverr + ~120s Solverify
    // + headroom for retries. Extend the deadline if earlier rungs ate the budget.
    const deadline = Math.max(originalDeadline, Date.now() + 200_000);
    const ua = chromeHeaders().find(([k]) => k === "User-Agent")?.[1] ?? "";
    let totalWireBytes = 0;
    let currentExit = exit;

    // A caller that hung up stops the solver at the next fresh-IP try instead of letting it
    // run for minutes on its extended deadline.
    for (let ipTry = 0; ipTry < SOLVER_IP_TRIES && Date.now() < deadline - 2000 && !aborted(); ipTry++) {
      if (ipTry > 0) currentExit = newExit(currentExit.pool);

      // When FlareSolverr is available, use it for the initial fetch: it passes
      // Cloudflare managed challenges and captures DataDome interstitials in one
      // shot.  CF cookies land in the exit jar so the curl_cffi replay carries them.
      let result;
      let usedFlareSolverr = false;
      // FlareSolverr only works with residential proxies (mobile proxies fail
      // with ERR_TUNNEL_CONNECTION_FAILED in Chrome's proxy extension).
      if (flareSolverrFetchImpl && currentExit.pool === "residential") {
        log.info?.(`Solver: trying FlareSolverr pre-fetch for ${startUrl.hostname} (exit ${currentExit.sid}, pool ${currentExit.pool})`);
        try {
          // Cap FlareSolverr at 40s — if CF can't be passed in that time, the IP
          // is bad and we should move on to try another one rather than waiting 90s.
          const fsDeadline = Math.min(deadline, Date.now() + 40_000);
          result = await flareSolverrFetchOnExit(currentExit, country, startUrl, fsDeadline);
          usedFlareSolverr = true;
          totalWireBytes += result.wireBytes ?? 0;
          currentExit.jar.store(startUrl.hostname, result.headers["set-cookie"]);
          log.info?.(`Solver: FlareSolverr pre-fetch for ${startUrl.hostname}: status=${result.status} bodyLen=${result.body?.length ?? 0}`);
        } catch (err) {
          log.info?.(`Solver: FlareSolverr pre-fetch failed for ${startUrl.hostname}: ${err.message}, falling back to HTTP`);
          usedFlareSolverr = false;
        }
      }
      if (!usedFlareSolverr) {
        try {
          result = await fetchOnExit(currentExit, username, country, startUrl, deadline);
        } catch (error) {
          totalWireBytes += error.wireBytes ?? 0;
          throw Object.assign(error, { wireBytes: totalWireBytes });
        }
        totalWireBytes += result.wireBytes ?? 0;
      }

      const outcome = classify(result, config.minBodyBytes);
      if (outcome !== "blocked" || !result.body?.length) {
        return { ...result, wireBytes: totalWireBytes, solverUsed: false };
      }

      const detection = solverImpl.detectDatadome(result.body, { websiteURL: startUrl.href });
      if (!detection) {
        const turnstile = solverImpl.detectTurnstile?.(result.body, { websiteURL: startUrl.href });
        if (turnstile) {
          log.info?.(`Solver: detected Cloudflare Turnstile for ${startUrl.hostname}`);
          const solution = await solverImpl.solveTurnstile?.({
            siteKey: turnstile.siteKey,
            websiteURL: startUrl.href,
            deadlineMs: Math.max(deadline, Date.now() + 150_000),
          });
          if (solution?.token) {
            spend.solves += 1;
            if (camoufoxFetchImpl) {
              try {
                const browserResult = await browserFetchOnExit(currentExit, username, country, startUrl, deadline, { useCamoufox: true });
                totalWireBytes += browserResult.wireBytes ?? 0;
                const browserOutcome = classify(browserResult, config.minBodyBytes);
                if (browserOutcome === "ok" || browserOutcome === "final") {
                  Object.assign(exit, { pool: currentExit.pool, sid: currentExit.sid, jar: currentExit.jar });
                  return { ...browserResult, wireBytes: totalWireBytes, solverUsed: true };
                }
              } catch (err) {
                totalWireBytes += err.wireBytes ?? 0;
              }
            }
          }
        }
        return { ...result, wireBytes: totalWireBytes, solverUsed: false };
      }

      if (!detection.solvable) {
        log.info?.(`Solver: IP banned (t=bv) for ${startUrl.hostname}, trying fresh exit (${ipTry + 1}/${SOLVER_IP_TRIES})`);
        continue;
      }

      const proxyString = solverProxyString(currentExit, username, country);

      // Per-attempt cap: 60s is enough for a good IP (typical solve: 12-45s).
      // Slow IPs hit target_navigation_timeout and get retried on fresh exit.
      const solverDeadline = Date.now() + 60_000;
      let solution;
      try {
        solution = await solverImpl.solveDatadome({
          captchaUrl: detection.captchaUrl,
          html: detection.html,
          websiteURL: startUrl.href,
          proxyString,
          userAgent: ua,
          deadlineMs: solverDeadline,
        });
      } catch (err) {
        if (err.retryable) {
          log.info?.(`Solver: retryable error for ${startUrl.hostname} (${err.message}), trying fresh exit (${ipTry + 1}/${SOLVER_IP_TRIES})`);
          continue;
        }
        throw err;
      }
      if (solution) {
        spend.solves += 1;
        log.info?.(`Solver got cookies for ${startUrl.hostname}, storing ${solution.cookies.length} cookie(s) and retrying`);
        for (const c of solution.cookies) {
          const cookieStr = c.domain ? `${c.name}=${c.value}; Domain=.${c.domain}` : `${c.name}=${c.value}`;
          currentExit.jar.store(startUrl.hostname, [cookieStr]);
        }
        if (solution.userAgent) {
          log.info?.(`Solver provided user-agent override for ${startUrl.hostname}`);
        }
        // curl_cffi replay carries both CF cookies (from FlareSolverr) and DD
        // cookies (from solver) in the jar — that combination bypasses CF+DD sites.
        try {
          const retry = await fetchOnExit(currentExit, username, country, startUrl, deadline);
          log.info?.(`Solver cookie + HTTP retry for ${startUrl.hostname}: status=${retry.status} bodyLen=${retry.body?.length ?? 0}`);
          totalWireBytes += retry.wireBytes ?? 0;
          const retryOutcome = classify(retry, config.minBodyBytes);
          if (retryOutcome === "ok" || retryOutcome === "final") {
            Object.assign(exit, { pool: currentExit.pool, sid: currentExit.sid, jar: currentExit.jar });
            return { ...retry, wireBytes: totalWireBytes, solverUsed: true };
          }
          log.info?.(`Solver cookie + HTTP got ${retryOutcome} for ${startUrl.hostname}, trying Camoufox`);
        } catch (err) {
          totalWireBytes += err.wireBytes ?? 0;
          log.warn?.(`Solver cookie + HTTP error for ${startUrl.hostname}: ${err.message}`);
        }
        if (camoufoxFetchImpl) {
          try {
            const browserResult = await browserFetchOnExit(currentExit, username, country, startUrl, deadline, { useCamoufox: true });
            log.info?.(`Solver cookie + Camoufox for ${startUrl.hostname}: status=${browserResult.status} bodyLen=${browserResult.body?.length ?? 0}`);
            totalWireBytes += browserResult.wireBytes ?? 0;
            const browserOutcome = classify(browserResult, config.minBodyBytes);
            if (browserOutcome === "ok" || browserOutcome === "final") {
              Object.assign(exit, { pool: currentExit.pool, sid: currentExit.sid, jar: currentExit.jar });
              return { ...browserResult, wireBytes: totalWireBytes, solverUsed: true };
            }
            log.info?.(`Solver cookie + Camoufox got ${browserOutcome} for ${startUrl.hostname}`);
          } catch (err) {
            totalWireBytes += err.wireBytes ?? 0;
            log.warn?.(`Solver cookie + Camoufox error for ${startUrl.hostname}: ${err.message}`);
          }
        }
        Object.assign(exit, { pool: currentExit.pool, sid: currentExit.sid, jar: currentExit.jar });
        const lastRetry = await fetchOnExit(currentExit, username, country, startUrl, deadline);
        totalWireBytes += lastRetry.wireBytes ?? 0;
        return { ...lastRetry, wireBytes: totalWireBytes, solverUsed: true };
      }

      // No Camoufox fallback when solver returned no cookies — it won't help
      // and wastes 30-75s per attempt. Go straight to next IP.
      log.info?.(`Solver: no solution for ${startUrl.hostname}, trying fresh exit (${ipTry + 1}/${SOLVER_IP_TRIES})`);
    }

    const error = new Error(aborted() ? "Caller disconnected; solver stopped" : "Solver exhausted all IP tries");
    error.code = "PROXY";
    error.wireBytes = totalWireBytes;
    throw error;
  }

  async function unlock({ username, url, country, callerCountry = null, session, aborted = () => false }) {
    const started = Date.now();
    const deadline = started + config.totalTimeoutMs;
    // AbortController lets browser subprocesses (Camoufox, Chromium) be killed immediately
    // when the caller disconnects, instead of running until their own timeout.
    const ac = new AbortController();
    const checkAbort = setInterval(() => { if (aborted()) ac.abort(); }, 1_000);
    // Mobile pool works better without geo-targeting (general pool has higher success rate).
    // Only pin a mobile exit to a country when the caller explicitly asked for it.
    const countryForPool = (pool) => pool === "mobile" && !callerCountry ? null : country;
    try {
    const site = siteOf(url.hostname);
    const remembered = siteMemory.get(site);
    // Every request opens with one cheap plain try (a blocked answer costs ~2 KB and a
    // second). A site remembered on a browser rung then jumps straight to that rung,
    // except every 20th request, which walks the whole ladder to find cheaper exits again.
    const probeDown = remembered && remembered.step > 0 && remembered.uses % 20 === 19;
    let jumpTo = remembered && !probeDown ? remembered.step : 0;
    // WAF-aware fast-track: when we know the site's WAF type, skip futile HTTP rungs and
    // jump to the cheapest capable rung. One cheap HTTP try still runs first to test
    // whether clearance cookies from a prior request are still valid.
    const waf = siteWaf.get(site);
    if (waf && !probeDown) {
      if (waf === "cloudflare" || waf === "aws" || waf === "akamai") {
        // Browser solves CF JS/Turnstile, AWS WAF JS challenges, and Akamai sensor
        // natively (~5-15s). Only CF managed challenges need heavier tools; the inner
        // loop escalates when the browser fails.
        const target = browserFirstStep(waf);
        if (target >= 0) jumpTo = Math.max(jumpTo, target);
      } else {
        if (firstCamoufoxStep >= 0) jumpTo = Math.max(jumpTo, firstCamoufoxStep);
      }
    }
    let step = 0;
    // A named session keeps its exit (and cookies) across requests; without one, each
    // customer keeps a warm exit per site so clearance cookies are reused.
    const exitKey = session ? `${username}\0session\0${session}` : `${username}\0site\0${site}`;
    let exit = sessions.get(exitKey) ?? newExit(poolOf(poolForStep(step)));
    if (exit.pool !== poolOf(poolForStep(step)) && !session) exit = newExit(poolOf(poolForStep(step)));
    let camoufoxTries = 0;
    let ddPreFilterSkips = 0;
    const attempts = [];
    const wireByPool = { residential: 0, mobile: 0 };
    const rank = { retry: 0, blocked: 1, small: 2, final: 3, ok: 4 };
    let best = null;
    let bestOutcome = null;
    let lastError = null;
    let solverUsed = false;
    // Paid solves bought while serving this one request, counted even if it ends up
    // failing. Owned here rather than inside solverFetchOnExit so the count survives
    // that function throwing.
    const solverSpend = { solves: 0 };
    const solveCostMicros = config.solverCostPerSolveMicros ?? 0;
    const spentSoFar = () =>
      Object.entries(wireByPool).reduce((sum, [pool, bytes]) => sum + (bytes * (costPerGb[pool] ?? 0)) / GIB, 0)
      + solverSpend.solves * solveCostMicros;

    const cached = solverQueue?.cookiesFor(site);
    if (cached) {
      // Try plain HTTP first — fast and cheap; clearance cookies often work without a browser.
      const httpExit = { pool: cached.exitInfo.pool, sid: cached.exitInfo.sid, jar: new CookieJar() };
      httpExit.jar.store(url.hostname, cached.cookies);
      log.info?.(`Trying cached solver cookies for ${site} via HTTP (exit ${cached.exitInfo.sid})`);
      try {
        const result = await fetchOnExit(httpExit, username, country, url, deadline);
        wireByPool[httpExit.pool] += result.wireBytes;
        const outcome = classify(result, config.minBodyBytes);
        if (outcome === "ok" || outcome === "final") {
          log.info?.(`Cached solver cookies worked for ${site} (HTTP)`);
          attempts.push({ pool: httpExit.pool, outcome, status: result.status, ms: Date.now() - started });
          exit = httpExit;
          sessions.set(exitKey, exit, sessionTtlMs);
          const billable = outcome === "ok";
          const costMicros = (wireByPool[httpExit.pool] * (costPerGb[httpExit.pool] ?? 0)) / GIB;
          return { billable, outcome, result, attempts, pool: exit.pool, wireBytes: wireByPool[httpExit.pool], costMicros, ms: Date.now() - started, site, solverUsed: false };
        }
        attempts.push({ pool: httpExit.pool, outcome, status: result.status, ms: Date.now() - started });
      } catch (err) {
        log.info?.(`Cached solver cookies HTTP attempt failed for ${site}: ${err.message}`);
      }

      // HTTP didn't work — try Camoufox browser with fresh cookies on the same exit.
      const browserExit = { pool: cached.exitInfo.pool, sid: cached.exitInfo.sid, jar: new CookieJar() };
      browserExit.jar.store(url.hostname, cached.cookies);
      log.info?.(`Trying cached solver cookies for ${site} via browser (exit ${cached.exitInfo.sid})`);
      try {
        const result = await browserFetchOnExit(browserExit, username, country, url, deadline, { useReferer: false, useCamoufox: true, signal: ac.signal });
        wireByPool[browserExit.pool] += result.wireBytes;
        const outcome = classify(result, config.minBodyBytes);
        if (outcome === "ok" || outcome === "final") {
          log.info?.(`Cached solver cookies worked for ${site}`);
          attempts.push({ pool: browserExit.pool, browser: true, camoufox: true, outcome, status: result.status, ms: Date.now() - started });
          exit = browserExit;
          sessions.set(exitKey, exit, sessionTtlMs);
          const billable = outcome === "ok";
          const costMicros = (wireByPool[browserExit.pool] * (costPerGb[browserExit.pool] ?? 0)) / GIB;
          return { billable, outcome, result, attempts, pool: exit.pool, wireBytes: wireByPool[browserExit.pool], costMicros, ms: Date.now() - started, site, solverUsed: false };
        }
        attempts.push({ pool: browserExit.pool, browser: true, camoufox: true, outcome, status: result.status, ms: Date.now() - started });
        log.info?.(`Cached solver cookies failed for ${site} (${outcome}), falling through to normal ladder`);
      } catch (err) {
        log.warn?.(`Cached solver cookies browser attempt failed: ${err.message}`);
      }
    }

    // DD curl fast path: replay cached DataDome cookies via Firefox TLS/H2 before
    // launching an expensive Camoufox browser. One warm → many fast fetches.
    const ddCached = ddCurlFetchImpl && waf === "datadome" ? ddCurlSessions.get(site) : null;
    if (ddCached) {
      const ddExit = newExit(ddCached.pool ?? "residential");
      ddExit.jar.store(url.hostname, [ddCached.cookieStr]);
      log.info?.(`DD-curl: trying cached DD cookies for ${site}`);
      try {
        const result = await ddCurlFetchOnExit(ddExit, username, country, url, deadline, ddCached);
        wireByPool[ddExit.pool] += result.wireBytes;
        const outcome = classify(result, config.minBodyBytes);
        attempts.push({ pool: ddExit.pool, ddCurl: true, outcome, status: result.status, ms: Date.now() - started });
        if (outcome === "ok" || outcome === "final") {
          log.info?.(`DD-curl: cached cookies worked for ${site} (status=${result.status})`);
          exit = ddExit;
          sessions.set(exitKey, exit, sessionTtlMs);
          const billable = outcome === "ok";
          const costMicros = (wireByPool[ddExit.pool] * (costPerGb[ddExit.pool] ?? 0)) / GIB;
          return { billable, outcome, result, attempts, pool: exit.pool, wireBytes: wireByPool[ddExit.pool], costMicros, ms: Date.now() - started, site, solverUsed: false };
        }
        log.info?.(`DD-curl: cookies expired or blocked for ${site} (${outcome}), falling through to ladder`);
        ddCurlSessions.delete(site);
      } catch (err) {
        log.info?.(`DD-curl: attempt failed for ${site}: ${err.message}, falling through`);
        ddCurlSessions.delete(site);
      }
    }

    // A caller that hung up gets no further attempts: nobody is left to receive the page.
    if (waf) log.info?.(`Unlocker: ${site} waf=${waf} jumpTo=${jumpTo} firstCamoufox=${firstCamoufoxStep} maxAttempts=${config.maxAttempts} pools=${pools.length}`);
    for (let attempt = 0; attempt < config.maxAttempts && Date.now() < deadline - 250 && !aborted(); attempt += 1) {
      if (attempt > 0) {
        step = Math.max(step + 1, jumpTo);
        // Browser rungs always get a fresh proxy session (new IP). Measured on mobile.de:
        // going back to the exit that just delivered a page was blocked 4 times out of 4,
        // while a new IP passed.
        exit = newExit(poolOf(poolForStep(step)));
      }
      const rung = poolForStep(step);
      if (waf === "datadome") log.info?.(`Unlocker: ${site} attempt=${attempt} step=${step} rung=${rung} camoufoxTries=${camoufoxTries}`);
      if (isCamoufoxRung(rung)) camoufoxTries += 1;
      const attemptStarted = Date.now();
      try {
        // DataDome IP pre-filter: before launching the expensive Camoufox browser (~20s),
        // do a quick HTTP probe (~1s) to check if this proxy IP is DataDome-banned (t=bv).
        // If banned, skip to the next IP immediately.
        if (isCamoufoxRung(rung) && siteWaf.get(site) === "datadome" && solverImpl?.detectDatadome) {
          const probeExit = exit;
          const probeCountry = countryForPool(probeExit.pool);
          try {
            const probe = await fetchOnExit(probeExit, username, probeCountry, url, Math.min(deadline, Date.now() + 10_000));
            wireByPool[probeExit.pool] += probe.wireBytes;
            const dd = solverImpl.detectDatadome(probe.body, { websiteURL: url.href });
            if (dd && !dd.solvable) {
              // t=bv: IP is permanently banned by DataDome — Camoufox can't solve this.
              // Skip to a new IP without launching the expensive browser (~15s startup).
              ddPreFilterSkips += 1;
              const timeLeft = deadline - Date.now();
              log.info?.(`Unlocker: ${site} DD pre-filter: IP banned (t=bv), skip ${ddPreFilterSkips} timeLeft=${Math.round(timeLeft / 1000)}s`);
              attempts.push({ pool: probeExit.pool, outcome: "blocked", status: probe.status, ms: Date.now() - attemptStarted, ddPreFilter: true });
              if (timeLeft > 60_000) {
                attempt -= 1;
                camoufoxTries -= 1;
                step -= 1;
                exit = newExit(poolOf(poolForStep(step + 1)));
                continue;
              }
              log.info?.(`Unlocker: ${site} DD pre-filter: low on time after ${ddPreFilterSkips} skips, launching camoufox`);
            } else {
              log.info?.(`Unlocker: ${site} DD pre-filter: IP ok (dd=${dd ? 'solvable' : 'clean'}) after ${ddPreFilterSkips} skips, launching camoufox`);
            }
          } catch (probeErr) {
            log.info?.(`Unlocker: ${site} DD pre-filter failed: ${probeErr.code ?? probeErr.message}, proceeding with camoufox`);
          }
        }
        let result;
        const exitCountry = countryForPool(exit.pool);
        if (isSolverRung(rung)) {
          result = await solverFetchOnExit(exit, username, exitCountry, url, deadline, aborted, solverSpend);
        } else if (isFlareSolverrRung(rung)) {
          result = await flareSolverrFetchOnExit(exit, exitCountry, url, deadline);
        } else if (isBrowserRung(rung)) {
          result = await browserFetchOnExit(exit, username, exitCountry, url, deadline, { useReferer: isRefererRung(rung), useCamoufox: isCamoufoxRung(rung), signal: ac.signal });
        } else {
          result = await fetchOnExit(exit, username, exitCountry, url, deadline);
        }
        wireByPool[exit.pool] += result.wireBytes;
        if (result.solverUsed) solverUsed = true;
        const { outcome, reasons } = diagnose(result, config.minBodyBytes);
        if (outcome === "blocked") {
          result.body = Buffer.alloc(0);
          const detected = wafFromReasons(reasons);
          if (detected && !siteWaf.get(site)) {
            siteWaf.set(site, detected, DOMAIN_MEMORY_MS);
            log.info?.(`Unlocker: ${site} is behind ${detected} (${reasons.join(", ")})`);
          }
        }
        attempts.push({ pool: exit.pool, browser: isBrowserNotFs(rung), camoufox: isCamoufoxRung(rung) || undefined, flaresolverr: isFlareSolverrRung(rung) || undefined, referer: isRefererRung(rung) || undefined, solver: isSolverRung(rung) || undefined, outcome, status: result.status, ms: Date.now() - attemptStarted });
        if (bestOutcome === null || rank[outcome] >= rank[bestOutcome]) {
          best = result;
          bestOutcome = outcome;
        }
        if (outcome === "ok" || outcome === "final") {
          // Cache DD cookies from Camoufox success for fast curl replay on subsequent requests.
          if (ddCurlFetchImpl && isCamoufoxRung(rung) && siteWaf.get(site) === "datadome") {
            const cookieStr = exit.jar.header(url.hostname);
            if (cookieStr) {
              ddCurlSessions.set(site, { cookieStr, pool: exit.pool, ua: result.userAgent || null }, DD_CURL_TTL_MS);
              log.info?.(`DD-curl: cached cookies for ${site} (${cookieStr.length} chars, ttl ${DD_CURL_TTL_MS / 1000}s)`);
            }
          }
          break;
        }
        // WAF fast-track: once we know the WAF type, skip intermediate rungs.
        // Cloudflare: HTTP → Patchright browser → FlareSolverr → solver
        // Other WAFs: HTTP/browser → Camoufox → FlareSolverr → solver
        const currentWaf = siteWaf.get(site);
        const browserFirstWafs = new Set(["cloudflare", "aws", "akamai"]);
        if (outcome === "blocked" && currentWaf) {
          if (browserFirstWafs.has(currentWaf) && !isBrowserRung(rung) && !isSolverRung(rung)) {
            // CF/AWS/Akamai: HTTP blocked → straight to a browser, which handles JS
            // challenges, Turnstile, AWS WAF interstitials and the Akamai sensor
            // natively. browserFirstStep picks the right engine for the WAF.
            const target = browserFirstStep(currentWaf);
            if (target >= 0 && step < target) step = target - 1;
          } else if (currentWaf === "cloudflare" && isPatchrightRung(rung)) {
            // CF: Patchright blocked → managed challenge; skip Camoufox, go to FlareSolverr
            if (firstFsStep >= 0 && step < firstFsStep) {
              step = firstFsStep - 1;
            } else if (firstSolverStep >= 0 && step < firstSolverStep) {
              step = firstSolverStep - 1;
            } else {
              break;
            }
          } else if ((currentWaf === "aws" || currentWaf === "akamai") && isPatchrightRung(rung)) {
            // AWS/Akamai: Patchright blocked → try Camoufox next (may handle fingerprinting)
            if (firstCamoufoxStep >= 0 && step < firstCamoufoxStep) {
              step = firstCamoufoxStep - 1;
            } else if (firstFsStep >= 0 && step < firstFsStep) {
              step = firstFsStep - 1;
            } else {
              break;
            }
          } else if (!isCamoufoxRung(rung) && !isSolverRung(rung) && !isFlareSolverrRung(rung) && firstCamoufoxStep >= 0 && step < firstCamoufoxStep) {
            if (currentWaf === "datadome") log.info?.(`Unlocker: ${site} fast-track HTTP→camoufox step=${firstCamoufoxStep - 1}`);
            step = firstCamoufoxStep - 1;
          } else if (isCamoufoxRung(rung) && currentWaf !== "cloudflare") {
            // DataDome, Akamai, Imperva, PerimeterX, AWS: Camoufox is effective when it
            // hits a clean IP. DataDome bans most IPs (t=bv) but Camoufox solves the JS
            // challenge natively on clean ones — the same approach the lacentrale scraper
            // uses successfully. Give DataDome more retries than other WAFs.
            const maxTries = currentWaf === "datadome" ? CAMOUFOX_DD_IP_TRIES : CAMOUFOX_IP_TRIES;
            if (camoufoxTries < maxTries) {
              if (currentWaf === "datadome") log.info?.(`Unlocker: ${site} camoufox retry ${camoufoxTries}/${maxTries}`);
              step -= 1;
            } else {
              const nextCamoufox = pools.findIndex((r, index) => index > step && isCamoufoxRung(r));
              if (nextCamoufox >= 0) {
                if (currentWaf === "datadome") log.info?.(`Unlocker: ${site} camoufox exhausted pool, next camoufox at ${nextCamoufox}`);
                step = nextCamoufox - 1;
                camoufoxTries = 0;
              } else {
                const nextStep = firstFsStep >= 0 && step < firstFsStep ? firstFsStep : firstSolverStep;
                if (nextStep >= 0 && step < nextStep) {
                  if (currentWaf === "datadome") log.info?.(`Unlocker: ${site} all camoufox exhausted, jumping to step ${nextStep}`);
                  step = nextStep - 1;
                } else {
                  if (currentWaf === "datadome") log.info?.(`Unlocker: ${site} all camoufox+solver exhausted, breaking`);
                  break;
                }
              }
            }
          } else if (isCamoufoxRung(rung)) {
            // Cloudflare: Camoufox can't solve managed challenges — jump to FlareSolverr/solver.
            const nextStep = firstFsStep >= 0 && step < firstFsStep ? firstFsStep : firstSolverStep;
            if (nextStep >= 0 && step < nextStep) {
              step = nextStep - 1;
            } else {
              break;
            }
          } else if (isFlareSolverrRung(rung)) {
            if (firstSolverStep >= 0 && step < firstSolverStep) {
              step = firstSolverStep - 1;
            } else {
              break;
            }
          } else if (isSolverRung(rung)) {
            break;
          }
        }
      } catch (error) {
        wireByPool[exit.pool] += error.wireBytes ?? 0;
        const code = error.code ?? "NETWORK";
        if (siteWaf.get(site) === "datadome") log.info?.(`Unlocker: ${site} error code=${code} rung=${rung} msg=${(error.message || "").slice(0, 120)}`);
        attempts.push({ pool: exit.pool, outcome: "error", error: code, ms: Date.now() - attemptStarted });
        lastError = code;
        if (!RETRYABLE_ERRORS.has(code)) break;
        // A stealth-browser attempt lost to a dead proxy exit says nothing about the site:
        // repeat the rung on a new IP.
        const camoufoxMax = (siteWaf.get(site) === "datadome") ? CAMOUFOX_DD_IP_TRIES : CAMOUFOX_IP_TRIES;
        if (isCamoufoxRung(rung) && camoufoxTries < camoufoxMax) step -= 1;
        // The solver already tried SOLVER_IP_TRIES fresh IPs on this pool — but
        // the next solver rung may use a different pool (mobile vs residential).
        if (isSolverRung(rung) && code === "PROXY") {
          const nextRung = poolForStep(step + 1);
          if (!isSolverRung(nextRung) || poolOf(nextRung) === poolOf(rung)) break;
        }
      }
      // Safety valve, checked on both the success and the error path. One request can
      // otherwise spend several times what it could ever earn: the page is still
      // returned if we have one, it just stops buying more attempts.
      const spent = spentSoFar();
      if (spent >= costCeilingMicros) {
        log.warn?.(`Unlocker: ${site} hit the per-request cost ceiling after ${attempts.length} attempt(s) `
          + `(${Math.round(spent)} micros: ${solverSpend.solves} solve(s) + bandwidth, ceiling ${costCeilingMicros}); stopping`);
        break;
      }
    }
    if (siteWaf.get(site) === "datadome") log.info?.(`Unlocker: ${site} loop ended: attempts=${attempts.length} bestOutcome=${bestOutcome} aborted=${aborted()} deadline_left=${Math.round((deadline - Date.now()) / 1000)}s`);

    // "small" is billed: it is only ever settled on after every rung has been tried
    // (the loop breaks on "ok" and "final" only), so a page that came back the same
    // tiny size from every exit is almost certainly really that size. The caller is
    // told it was flagged, though — see the warning on the response — because the one
    // thing we must not do is present a possible soft block as a clean success.
    const billable = bestOutcome === "ok" || bestOutcome === "small";
    if (billable) {
      sessions.set(exitKey, exit, sessionTtlMs);
      // Any plain HTTP success means the site needs no browser; only browser rungs are remembered.
      const settled = step < httpPools.length ? 0 : Math.min(step, pools.length - 1);
      siteMemory.set(site, { step: settled, uses: settled === remembered?.step ? remembered.uses + 1 : 0 }, DOMAIN_MEMORY_MS);
    } else {
      sessions.delete(exitKey);
    }
    // Cost is bandwidth plus what the solver charged. Counting bandwidth alone made a
    // solver-backed request look about a hundred times cheaper than it was, so the
    // ledger's losing-money check could never fire on the sites that actually lose it.
    const costMicros = spentSoFar();
    return {
      billable,
      // "retry" here means the site kept answering 5xx; that page is returned unbilled.
      outcome: bestOutcome ?? "error",
      error: lastError,
      result: best,
      attempts,
      pool: exit.pool,
      wireBytes: Object.values(wireByPool).reduce((a, b) => a + b, 0),
      costMicros,
      solverUsed,
      solves: solverSpend.solves,
      solverCostMicros: solverSpend.solves * solveCostMicros,
      ms: Date.now() - started,
      site,
    };
    } finally {
      clearInterval(checkAbort);
    }
  }

  // Diagnostics for `admin unlock-test`: one fetch on a fresh exit of the given pool,
  // with the same checks, caps and timeouts as a customer request (redirects included),
  // but nothing is billed, remembered or written to the ledger.
  async function probe({ url: rawUrl, country = null, pool = "residential", username = "unlock-test" }) {
    const browser = pool.includes("browser-") || pool.startsWith("camoufox-");
    const solver = pool.startsWith("solver-");
    const useCamoufox = pool.startsWith("camoufox-");
    const useReferer = pool.startsWith("ref-");
    const actualPool = poolOf(pool);
    const refused = (error) => ({ pool, outcome: "refused", error, reasons: [], wireBytes: 0, costMicros: 0, ms: 0 });
    if (solver && !solverImpl) return refused("CAPTCHA solver is not configured (set CAPSOLVER_API_KEY)");
    if (useCamoufox && !camoufoxFetchImpl) return refused("Camoufox is not available (install camoufox Python package)");
    if (browser && !useCamoufox && !browserFetchImpl) return refused("Browser fetcher is not available (install patchright or playwright)");
    if (!pools.includes(pool) && !httpPools.includes(actualPool)) return refused(`The ${pool} pool is not configured`);
    let url;
    try {
      url = await checkTarget(new URL(rawUrl));
    } catch (error) {
      return refused(error instanceof PublicError ? error.message : "Invalid URL");
    }
    const started = Date.now();
    const exit = newExit(actualPool);
    const timeout = solver ? 210_000 : (browser && useCamoufox) ? 90_000 : browser ? (config.browserTimeoutMs ?? 45_000) : config.attemptTimeoutMs;
    try {
      const result = solver
        ? await solverFetchOnExit(exit, username, country, url, started + timeout)
        : browser
          ? await browserFetchOnExit(exit, username, country, url, started + timeout, { useReferer, useCamoufox })
          : await fetchOnExit(exit, username, country, url, started + timeout);
      const { outcome, reasons } = diagnose(result, config.minBodyBytes);
      return {
        pool,
        outcome,
        status: result.status,
        reasons: result.abck ? [...reasons, "cookie:_abck"] : reasons,
        bytes: result.body.length,
        wireBytes: result.wireBytes,
        costMicros: (result.wireBytes * costPerGb[actualPool]) / GIB,
        protocol: result.protocol,
        finalUrl: (result.url ?? url).href,
        ms: Date.now() - started,
      };
    } catch (error) {
      const wireBytes = error.wireBytes ?? 0;
      return { pool, outcome: "error", error: error.code ?? "NETWORK", reasons: [], wireBytes, costMicros: (wireBytes * costPerGb[actualPool]) / GIB, ms: Date.now() - started };
    }
  }

  function parseInput(raw) {
    let input;
    try { input = JSON.parse(raw); } catch { throw new PublicError(400, "Body must be JSON"); }
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new PublicError(400, "Body must be a JSON object");
    const unknown = Object.keys(input).filter((key) => !REQUEST_FIELDS.has(key));
    if (unknown.length) throw new PublicError(400, `Unknown field: ${unknown[0]}. Allowed: url, country, render, session`);
    if (typeof input.url !== "string" || input.url.trim().length === 0 || input.url.length > 2048) {
      throw new PublicError(400, "url is required (at most 2048 characters)");
    }
    let url;
    try { url = new URL(input.url.trim()); } catch { throw new PublicError(400, "url is not a valid URL"); }
    if (input.country !== undefined && input.country !== null && (typeof input.country !== "string" || !/^[A-Za-z]{2}$/.test(input.country))) {
      throw new PublicError(400, "country must be a two-letter country code");
    }
    if (input.session !== undefined && input.session !== null && (typeof input.session !== "string" || !/^[A-Za-z0-9]{1,32}$/.test(input.session))) {
      throw new PublicError(400, "session must be 1-32 letters or digits");
    }
    if (input.render !== undefined && typeof input.render !== "boolean") throw new PublicError(400, "render must be true or false");
    return { url, country: input.country ? input.country.toLowerCase() : null, session: input.session || null };
  }

  async function readRequestBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > MAX_REQUEST_BODY) throw new PublicError(413, "Request body too large", { headers: { Connection: "close" } });
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }

  // Each request may hold up to two full-size bodies at once (the best page so far and
  // the attempt in flight), so it books twice the response cap from the memory budget.
  const bytesPerRequest = 2 * config.maxResponseBytes;
  const memoryBudget = config.memoryBudgetBytes ?? Infinity;
  let bookedBytes = 0;

  function acquire(username, perAccount = config.maxConcurrentPerAccount) {
    const mine = activeByAccount.get(username) ?? 0;
    if (active >= config.maxConcurrent || bookedBytes + bytesPerRequest > memoryBudget) {
      throw new PublicError(503, "Unlocker busy, retry shortly", { headers: { "Retry-After": "5" } });
    }
    if (mine >= perAccount) {
      throw new PublicError(429, `At most ${perAccount} requests at a time per account`, { headers: { "Retry-After": "2" } });
    }
    active += 1;
    bookedBytes += bytesPerRequest;
    activeByAccount.set(username, mine + 1);
    let accountHeld = true;
    let serverHeld = true;
    // The account slot can be given back early (the caller hung up) while the work winds
    // down; the server-wide slot and memory booking stay until the work really stops.
    const releaseAccount = () => {
      if (!accountHeld) return;
      accountHeld = false;
      const left = (activeByAccount.get(username) ?? 1) - 1;
      if (left > 0) activeByAccount.set(username, left);
      else activeByAccount.delete(username);
    };
    const release = () => {
      releaseAccount();
      if (!serverHeld) return;
      serverHeld = false;
      active -= 1;
      bookedBytes -= bytesPerRequest;
    };
    release.account = releaseAccount;
    return release;
  }

  // In-flight /v1 requests, so shutdown can wait for them to settle their holds.
  let inFlight = 0;
  let stopping = false;
  let idleWaiters = [];
  const settleOne = () => {
    inFlight -= 1;
    if (inFlight === 0) {
      for (const resolve of idleWaiters) resolve();
      idleWaiters = [];
    }
  };

  function handle(request, response, clientIp) {
    if (stopping) return Promise.resolve(send(response, 503, { error: "Shutting down, retry shortly" }, { "Retry-After": "5", Connection: "close" }));
    inFlight += 1;
    return handleRequest(request, response, clientIp).finally(settleOne);
  }

  // Refuses new requests and resolves once the ones in flight have finished.
  function stop() {
    stopping = true;
    return inFlight === 0 ? Promise.resolve() : new Promise((resolve) => idleWaiters.push(resolve));
  }

  const sandboxOn = config.sandboxEnabled !== false && Boolean(config.sandboxHost);
  const priceFor = (hostname) => Math.round(pricing.unlockerPerRequestMicros * premiumMultiplier(hostname.toLowerCase(), pricing.premiumDomains));
  // True once the caller's connection is gone (they hung up, or a proxy in front timed out).
  const hungUp = (response) => response.destroyed || !response.socket || response.socket.destroyed;

  async function handleRequest(request, response, clientIp) {
    try {
      const { pathname } = new URL(request.url, "http://local");
      if (pathname !== "/v1/unlock") return send(response, 404, { error: "Not found" });
      if (request.method !== "POST") return send(response, 405, { error: "Use POST" }, { Allow: "POST" });
      if (!config.enabled) return send(response, 503, { error: "The unlocker is not available" });
      if (authFailures.exceeded(clientIp)) return send(response, 429, { error: "Too many invalid API keys. Wait a minute." });

      const header = String(request.headers.authorization ?? "");
      const key = /^Bearer\s+(\S+)$/i.exec(header)?.[1] ?? String(request.headers["x-api-key"] ?? "");
      const client = key ? await authenticate(key) : null;
      if (!client) {
        authFailures.take(clientIp);
        return send(response, 401, { error: "Missing or invalid API key" }, { "WWW-Authenticate": "Bearer" });
      }
      return await serve(request, response, client);
    } catch (error) {
      return fail(response, error);
    }
  }

  function fail(response, error) {
    if (error instanceof PublicError) return send(response, error.status, { error: error.message }, error.extra.headers);
    log.error?.(`Unlocker error: ${error.message}`);
    return send(response, 500, { error: "Internal error" });
  }

  // The dashboard playground: the same pipeline as a vy_test_ key, for a signed-in account.
  function playground(request, response, username) {
    if (stopping) return Promise.resolve(send(response, 503, { error: "Shutting down, retry shortly" }, { "Retry-After": "5", Connection: "close" }));
    if (!sandboxOn) return Promise.resolve(send(response, 503, { error: "The sandbox is not available" }));
    inFlight += 1;
    return serve(request, response, { username, apiKeyId: `playground:${username}`, keyMode: "test" })
      .catch((error) => fail(response, error))
      .finally(settleOne);
  }

  async function sandboxStatus(username) {
    return {
      enabled: sandboxOn,
      host: config.sandboxHost,
      liveDailyLimit: config.sandboxLiveDaily,
      liveUsed: sandboxOn ? await sandboxStore.used(username) : 0,
      scenarios: sandboxOn ? scenarioList(config.sandboxHost) : [],
    };
  }

  // A sandbox URL: answered from the scenario table. Works with any key, never billed.
  async function serveSimulated(response, input) {
    const outcome = await simulate(input);
    if (!outcome) {
      throw new PublicError(404, `Unknown sandbox scenario. Try https://${config.sandboxHost}/ok (see the docs for the full list).`);
    }
    if (outcome.kind === "refusal") return send(response, outcome.httpStatus, { error: outcome.error, sandbox: { mode: "simulated", scenario: outcome.scenario } }, outcome.headers);
    const wouldBillMicros = outcome.kind === "page" && outcome.billable
      ? pricing.unlockerPerRequestMicros + (outcome.solver ? (config.solverSurchargeMicros ?? 0) : 0)
      : 0;
    const summary = {
      requestId: `unl_test_${crypto.randomBytes(8).toString("hex")}`,
      billedMicros: 0,
      attempts: outcome.attempts,
      sandbox: { mode: "simulated", scenario: outcome.scenario, wouldBillMicros },
    };
    if (outcome.kind === "error") return send(response, outcome.httpStatus, { success: false, error: outcome.error, ...summary });
    const headers = { "content-type": outcome.type, "content-length": String(outcome.body.length) };
    const encoding = bodyEncoding(headers);
    return await sendPage(response, { success: outcome.billable, status: outcome.status, url: input.url.href, headers, encoding, ...summary }, outcome.body, encoding);
  }

  async function serve(request, response, client) {
    if (!keyRequests.take(client.apiKeyId)) return send(response, 429, { error: "Rate limit exceeded" }, { "Retry-After": "60" });
    if (!String(request.headers["content-type"] ?? "").toLowerCase().startsWith("application/json")) {
      throw new PublicError(415, "Content-Type must be application/json");
    }
    const input = parseInput(await readRequestBody(request));
    if (sandboxOn && input.url.hostname.toLowerCase() === config.sandboxHost) return await serveSimulated(response, input);

    // A vy_test_ key fetches real pages for free, up to the daily sandbox allowance.
    const testMode = client.keyMode === "test";
    if (testMode && !sandboxOn) throw new PublicError(403, "The sandbox is not available. Use a live API key.");
    const url = await checkTarget(input.url);
    const priceMicros = priceFor(url.hostname);

    const holdId = crypto.randomUUID();
    const release = acquire(client.username, testMode ? (config.sandboxMaxConcurrentPerAccount ?? 2) : config.maxConcurrentPerAccount);
    // A caller that stops its script must be able to start again right away: its abandoned
    // requests no longer count against the account once the connection is gone.
    const onHangUp = () => { if (!response.writableFinished) release.account(); };
    response.once("close", onHangUp);
    try {
      let allowance = null;
      if (testMode) {
        allowance = await sandboxStore.take(client.username, { perAccount: config.sandboxLiveDaily, global: config.sandboxLiveGlobalDaily });
        if (!allowance) {
          throw new PublicError(429, `Sandbox allowance used up (${config.sandboxLiveDaily} live test requests per day). `
            + `Simulated pages at https://${config.sandboxHost}/ stay free and unlimited; add funds and use a live key to continue on real sites.`);
        }
      } else if (!(await reserveFunds(client.username, priceMicros, { holdId, reason: "unlock" }))) {
        throw new PublicError(402, "Insufficient balance. Top up your wallet to keep unlocking.");
      }
      // The hold is recorded in the database, so if this process dies mid-request the
      // next startup gives the money back instead of silently keeping it.
      const refund = () => (testMode ? sandboxStore.giveBack(client.username) : releaseFunds(client.username, priceMicros, { holdId }));
      let outcome;
      try {
        const callerCountry = input.country ?? null;
        const country = callerCountry ?? siteCountry(url.hostname, config.siteCountries);
        outcome = await unlock({ username: client.username, url, country, callerCountry, session: input.session, aborted: () => hungUp(response) });
      } catch (error) {
        await refund();
        throw error;
      }
      // Only a page that can still be delivered is charged: a caller that disconnected
      // (or whose reverse proxy timed out) while we worked pays nothing.
      const delivered = !hungUp(response);
      const charged = outcome.billable && delivered;
      if (!charged) await refund();
      // Earned: drop the hold so startup recovery does not hand it back later.
      else if (!testMode) await settleHold(holdId);
      if (outcome.billable && !delivered) log.info?.(`Unlocker: ${outcome.site} came back after the caller disconnected (${outcome.ms} ms); not charged`);
      // Solver surcharge: only when the solver was used, the page was delivered, and the wallet covers it.
      let solverSurcharge = 0;
      const surchargeDue = outcome.solverUsed && outcome.billable ? (config.solverSurchargeMicros ?? 0) : 0;
      if (surchargeDue > 0 && charged && !testMode) {
        if (await reserveFunds(client.username, surchargeDue)) solverSurcharge = surchargeDue;
        else log.warn?.(`Unlocker: solver surcharge of ${surchargeDue} micros could not be reserved for ${client.username}`);
      }
      const totalBilledMicros = charged && !testMode ? priceMicros + solverSurcharge : 0;
      const requestId = `${testMode ? "unl_test_" : "unl_"}${crypto.randomBytes(8).toString("hex")}`;
      void ledger.record({
        at: new Date().toISOString(),
        id: requestId,
        username: client.username,
        apiKeyId: client.apiKeyId,
        site: outcome.site,
        status: outcome.result?.status ?? null,
        outcome: outcome.outcome,
        billed: outcome.billable,
        priceMicros: totalBilledMicros,
        solverSurchargeMicros: solverSurcharge || undefined,
        sandbox: testMode || undefined,
        costMicros: Math.round(outcome.costMicros * 1000) / 1000,
        solves: outcome.solves || undefined,
        solverCostMicros: outcome.solverCostMicros || undefined,
        wireBytes: outcome.wireBytes,
        attempts: outcome.attempts.length,
        pools: outcome.attempts.map((attempt) => attempt.pool),
        ms: outcome.ms,
      });
      void insertUsageEvent({
        username: client.username, kind: testMode ? "sandbox" : "unlocker", pool: outcome.pool,
        domain: outcome.site, status: outcome.result?.status ?? null,
        outcome: outcome.outcome, bytes: outcome.wireBytes,
        costMicros: totalBilledMicros,
        billed: totalBilledMicros > 0, durationMs: outcome.ms,
      }).catch(() => {});
      recordKnowledge(outcome);

      const summary = {
        requestId,
        billedMicros: totalBilledMicros,
        ...(solverSurcharge ? { solverSurchargeMicros: solverSurcharge } : {}),
        attempts: outcome.attempts.map(({ pool, browser, camoufox, flaresolverr, referer, solver, ddCurl, outcome: result, status, error }) => ({ pool, ...(browser ? { browser: true } : {}), ...(camoufox ? { camoufox: true } : {}), ...(flaresolverr ? { flaresolverr: true } : {}), ...(referer ? { referer: true } : {}), ...(solver ? { solver: true } : {}), ...(ddCurl ? { ddCurl: true } : {}), result, status, error })),
        ...(testMode ? { sandbox: {
          mode: "live",
          wouldBillMicros: outcome.billable ? priceMicros + surchargeDue : 0,
          liveRemaining: allowance.remaining + (charged ? 0 : 1),
          liveDailyLimit: config.sandboxLiveDaily,
        } } : {}),
      };
      if (["ok", "small", "final", "retry"].includes(outcome.outcome)) {
        const page = outcome.result;
        const { encoding, body } = textBody(page.headers, page.body);
        const headers = { ...page.headers };
        delete headers["set-cookie"]; // cookies stay with the session's jar
        return await sendPage(response, {
          success: outcome.billable,
          status: page.status,
          url: page.url.href,
          headers,
          encoding,
          // Say so when the page was delivered but looked like it might be a block,
          // so a caller can check rather than trust a bare success.
          ...(outcome.outcome === "small"
            ? { warning: `Every exit returned an HTML page under ${config.minBodyBytes} bytes. This is usually the real page, but it can be a soft block — compare it with what a browser sees before relying on it.` }
            : {}),
          ...summary,
        }, body, encoding);
      }
      if (outcome.outcome === "blocked") {
        if (solverQueue) {
          const queued = solverQueue.push({ site: outcome.site, url: url.href, exitInfo: { pool: outcome.pool, sid: crypto.randomBytes(8).toString("hex") }, markers: outcome.attempts.map((a) => a.result).filter(Boolean) });
          if (queued) log.info?.(`Queued ${outcome.site} for human solver (task ${queued})`);
        }
        const blockedReply = { success: false, error: `The site blocked every attempt (${outcome.attempts.length}). You were not charged.`, ...summary };
        const feedMatch = feedCatalogCache.get(outcome.site);
        if (feedMatch) {
          blockedReply.suggestion = {
            type: "data_feed",
            message: "We crawl this site daily with custom infrastructure. Get structured data delivered to your endpoint.",
            catalogUrl: "/data-feeds",
            feedId: feedMatch.feedId,
            feedName: feedMatch.feedName,
          };
        }
        return send(response, 502, blockedReply);
      }
      if (outcome.error === "TOO_LARGE") {
        return send(response, 502, { success: false, error: "The page is larger than the response limit. You were not charged.", ...summary });
      }
      const timedOut = outcome.error === "TIMEOUT";
      return send(response, timedOut ? 504 : 502, {
        success: false,
        error: timedOut ? "The site did not answer in time. You were not charged." : "Could not reach the site. You were not charged.",
        ...summary,
      });
    } finally {
      response.off("close", onHangUp);
      release();
    }
  }

  return {
    handle,
    playground,
    sandboxStatus,
    unlock,
    ledger,
    stop,
    probe,
    loadKnowledge,
    siteKnowledge: { get: siteKnowledge.get, list: siteKnowledge.list },
    rungs: [...new Set(pools)],
    stats: () => ledger.stats(),
    memory: () => ({ bookedBytes, budgetBytes: memoryBudget, active, inFlight }),
  };
}
