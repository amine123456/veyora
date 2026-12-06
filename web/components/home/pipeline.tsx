// "From the raw web to your pipeline": the scroll story under the hero. One request travels
// through four stations (the blocked web, Proxies, Web Unlocker, Data Feeds). public/motion.js
// pins it and scrolls the stations sideways at every screen size; without JS, or with reduced
// motion, the four stations simply stack with everything shown.
import { TOTAL_RECORDS, formatCount } from '@/components/feeds/catalog-stats';
const BLOCKS = [
  { t: '403 Forbidden', k: 'err' },
  { t: 'CAPTCHA', k: 'cap' },
  { t: '429 Too Many Requests', k: 'err' },
  { t: 'Access denied', k: 'err' },
  { t: 'Checking your browser…', k: 'cap' },
  { t: '<div class="x9f2">', k: 'code' },
  { t: 'JavaScript required', k: 'code' },
  { t: 'Rate limited', k: 'err' },
  { t: 'Bot detected', k: 'cap' },
  { t: 'IP banned', k: 'err' },
];

const COUNTRIES = ['FR', 'DE', 'US', 'GB', 'ES', 'IT', 'NL', 'PL', 'TN', 'MA', 'BR', 'JP', 'CA', 'AU', 'IN', 'MX', 'TR', 'SE', 'CH', 'BE', 'PT', 'RO', 'ZA', 'AE'];

const LOG = [
  { m: 'GET', u: 'mobile.de/fahrzeuge?page=1', s: '403', n: 'blocked', k: 'bad' },
  { m: '↻', u: 'retry · fresh residential IP · DE', s: 'CAPTCHA', n: 'challenge', k: 'warn' },
  { m: '↻', u: 'challenge solved · same session', s: '…', n: 'waiting', k: 'warn' },
  { m: '↻', u: 'retry · mobile IP · DE', s: '200', n: 'OK · 412 ms', k: 'ok' },
];

const ROWS = [
  ['BMW', 'X1 sDrive20i', '47,390', '2024'],
  ['Hyundai', 'IONIQ 5', '32,490', '2023'],
  ['Nissan', 'Juke DIG-T', '11,999', '2016'],
  ['Ford', 'Ka+', '1,900', '2008'],
];

const DESTS = ['SFTP', 'Amazon S3', 'Snowflake', 'Webhook'];

const STEPS = ['The raw web', 'Proxies', 'Web Unlocker', 'Data Feeds'];

export function HomePipeline() {
  return (
    <section className="pl" id="pipeline" aria-labelledby="pl-title" data-pipeline="">
      <div className="pl-stage">
        <div className="pl-top vy-wrap">
          <span className="pl-eyebrow mono">
            <i /> From the raw web to your pipeline
          </span>
          <h2 id="pl-title" className="pl-title">
            How Veyora gets you the data
          </h2>
          <ol className="pl-steps mono" aria-label="Stations">
            {STEPS.map((step, i) => (
              <li key={step}>
                <button type="button" data-pl-step={i}>
                  <b>{String(i + 1).padStart(2, '0')}</b> <span>{step}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div className="pl-view">
          <div className="pl-track">
            {/* 01 · the raw web */}
            <article className="pl-panel" data-pl-panel="0">
              <div className="pl-copy">
                <span className="pl-num mono">01 / The raw web</span>
                <h3>The web doesn&rsquo;t want to be scraped.</h3>
                <p>Blocks, CAPTCHAs, rate limits and markup that changes every week. This is where most data projects stall.</p>
              </div>
              <div className="pl-scene pl-scene--raw">
                <img className="pl-art" src="/media/art/hero-1100.webp" srcSet="/media/art/hero-1100.webp 1100w, /media/art/hero-2000.webp 2000w" sizes="(max-width: 900px) 100vw, 60vw" alt="" loading="lazy" aria-hidden="true" />
              <div className="pl-vis pl-chaos" aria-hidden="true">
                {BLOCKS.map((block, i) => (
                  <span className={`pl-block ${block.k}`} key={block.t} data-i={i}>
                    {block.t}
                  </span>
                ))}
                <div className="pl-gate">
                  <img className="g-a" src="/design/03-logo/glyphs/bladea.svg" alt="" />
                  <img className="g-b" src="/design/03-logo/glyphs/bladeb.svg" alt="" />
                  <span className="g-flash" />
                </div>
              </div>
              </div>
            </article>

            {/* 02 · proxies */}
            <article className="pl-panel" data-pl-panel="1">
              <div className="pl-copy">
                <span className="pl-num mono">02 / Residential Proxies</span>
                <h3>5 million real IPs in 195 countries.</h3>
                <p>Every request leaves from a real home or mobile connection, in the country you choose. Sites see a visitor, not a scraper.</p>
                <a className="pl-link mono" href="/residential-proxies">
                  8 GB from $29/month <span>↗</span>
                </a>
              </div>
              <div className="pl-scene pl-scene--proxies">
                <img className="pl-art" src="/media/art/proxies-1100.webp" srcSet="/media/art/proxies-1100.webp 1100w, /media/art/proxies-2000.webp 2000w" sizes="(max-width: 900px) 100vw, 60vw" alt="" loading="lazy" aria-hidden="true" />
              <div className="pl-vis pl-geo" aria-hidden="true">
                <div className="pl-grid">
                  {COUNTRIES.map((c) => (
                    <span className="pl-cc mono" key={c}>
                      {c}
                    </span>
                  ))}
                </div>
                <div className="pl-exit mono">
                  <span className="lab">Exit node</span>
                  <b data-pl-exit="">FR · residential</b>
                  <span data-pl-ip="">185.62.•••.•••</span>
                </div>
              </div>
              </div>
            </article>

            {/* 03 · unlocker */}
            <article className="pl-panel" data-pl-panel="2">
              <div className="pl-copy">
                <span className="pl-num mono">03 / Web Unlocker</span>
                <h3>Blocked? Retried and unlocked for you.</h3>
                <p>One API call. We rotate the IP, solve the challenge and hand back the page, on fresh residential and mobile IPs.</p>
                <a className="pl-link mono" href="/web-unlocker">
                  $0.20 per 1,000 requests <span>↗</span>
                </a>
              </div>
              <div className="pl-scene pl-scene--unlocker">
                <img className="pl-art" src="/media/art/unlocker-1100.webp" srcSet="/media/art/unlocker-1100.webp 1100w, /media/art/unlocker-2000.webp 2000w" sizes="(max-width: 900px) 100vw, 60vw" alt="" loading="lazy" aria-hidden="true" />
              <div className="pl-vis pl-term mono" aria-hidden="true">
                <div className="pl-term-bar">
                  <i /> POST /v1/unlock
                </div>
                {LOG.map((line, i) => (
                  <div className={`pl-line ${line.k}`} key={i}>
                    <span className="m">{line.m}</span>
                    <span className="u">{line.u}</span>
                    <span className="s">{line.s}</span>
                    <span className="n">{line.n}</span>
                  </div>
                ))}
                <div className="pl-html">
                  &lt;html&gt; … page returned, <b>1.2 MB</b>
                </div>
              </div>
              </div>
            </article>

            {/* 04 · data feeds */}
            <article className="pl-panel" data-pl-panel="3">
              <div className="pl-copy">
                <span className="pl-num mono">04 / Data Feeds</span>
                <h3>Or skip all of it. The data arrives every morning.</h3>
                <p>Pick a site and we deliver clean, structured snapshots straight to your stack. No scrapers, no proxies, no maintenance.</p>
                <div className="pl-ctas">
                  <a className="vy-btn vy-btn--primary vy-btn--lg" href="/data-feeds">
                    Browse data feeds <span className="ar">↗</span>
                  </a>
                  <a className="vy-btn vy-btn--secondary vy-btn--lg" href="/signup">
                    Start free
                  </a>
                </div>
              </div>
              <div className="pl-scene pl-scene--feeds">
                <img className="pl-art" src="/media/art/feeds-1100.webp" srcSet="/media/art/feeds-1100.webp 1100w, /media/art/feeds-2000.webp 2000w" sizes="(max-width: 900px) 100vw, 60vw" alt="" loading="lazy" aria-hidden="true" />
              <div className="pl-vis pl-feed" aria-hidden="true">
                <div className="pl-table mono">
                  <div className="pl-tr head">
                    <span>make</span>
                    <span>model</span>
                    <span>price €</span>
                    <span>year</span>
                  </div>
                  {ROWS.map((row) => (
                    <div className="pl-tr" key={row[1]}>
                      {row.map((cell) => (
                        <span key={cell}>{cell}</span>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="pl-dests mono">
                  {DESTS.map((d) => (
                    <span className="pl-dest" key={d}>
                      <i /> {d}
                    </span>
                  ))}
                </div>
                <div className="pl-count">
                  <b data-pl-count={TOTAL_RECORDS}>{formatCount(TOTAL_RECORDS)}</b>
                  <span className="mono">records in the live catalogue</span>
                </div>
              </div>
              </div>
            </article>
          </div>

          <div className="pl-pipe" aria-hidden="true">
            <span className="pl-pipe-fill" />
          </div>
          <div className="pl-packet mono" aria-hidden="true">
            <img src="/design/03-logo/svg/veyora-mark-ink.svg" alt="" />
            <span data-pl-packet="">raw HTML</span>
          </div>
        </div>
      </div>
    </section>
  );
}
