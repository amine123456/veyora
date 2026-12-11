// Pricing — flat $0.80/GB, clear prepaid packs. No monthly/yearly toggle needed.
const CHECK = <span className="sq" />;

const PACKS: { gb: number; label: string; badge?: string; dark?: boolean; note?: string; features: string[] }[] = [
  {
    gb: 5, label: 'Starter',
    note: 'Perfect for testing and small projects.',
    features: ['5 GB residential traffic', '195 countries', 'Rotating and sticky sessions', 'HTTP and SOCKS5', 'Country targeting', 'Traffic never expires', 'Email support'],
  },
  {
    gb: 25, label: 'Growth', badge: 'Most popular',
    note: 'For teams and daily scraping workloads.',
    features: ['25 GB residential traffic', 'Unlimited concurrent sessions', 'Unlimited IP whitelisting', 'Priority email support', 'Traffic never expires', 'API access and sub-users'],
  },
  {
    gb: 100, label: 'Scale',
    note: 'For heavy-duty, production-grade pipelines.',
    features: ['100 GB residential traffic', 'Unlimited concurrent sessions', 'Unlimited IP whitelisting', 'Priority support', 'Traffic never expires', 'API access and sub-users', 'Dedicated account manager'],
  },
];

const RATE = 0.80;

export function HomePricing() {
  return (
    <>
      <section className="pricing-sec vy-type-display" id="pricing" aria-labelledby="pricing-title">
        <div className="vy-wrap">
          <div className="vy-specbar">
            <span>
              <i />
              Pricing / 06
            </span>
            <span>Prepaid · No contract</span>
          </div>
          <header className="sec-head">
            <h2 id="pricing-title">
              Simple pricing.
              <br />
              <span className="vy-hl-block">$0.80 per GB.</span>
            </h2>
            <p className="sub">No subscriptions, no hidden fees. Buy the traffic you need, use it whenever you want. Every plan is the same rate — just pick your size.</p>
          </header>

          <div className="tiers-grid pricing-grid">
            {PACKS.map((pack, i) => (
              <article key={pack.label} className={`plan tcard${i === 1 ? ' yel' : i === 2 ? ' dark' : ' light'}`}>
                <div className="tcard-top">
                  <span className="tbadge">{pack.label}{pack.badge ? ` · ${pack.badge}` : ''}</span>
                  <span className="tnum">{String(i + 1).padStart(2, '0')} / {pack.label}</span>
                </div>
                <div className="tcard-copy plan-copy">
                  <h3 className="tcard-h">{pack.gb} GB</h3>
                  <p className="tcard-price">
                    <span className="amt">$<b>{Math.round(pack.gb * RATE)}</b></span>
                  </p>
                  <p className="tcard-b">{pack.note}</p>
                  <p className="plan-rate mono">${RATE.toFixed(2)} per GB · one-time top-up</p>
                </div>
                <div className="tcard-foot">
                  <a className="tbtn" href="/signup">
                    <span>Get {pack.gb} GB</span>
                    <span className="ar">↗</span>
                  </a>
                  <p className="plan-note">No credit card required to start</p>
                </div>
                <ul className="tcard-list plan-checks">
                  {pack.features.map(f => (
                    <li key={f} className="tcard-li">{CHECK}<span>{f}</span></li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <aside className="pack-extras">
            <p className="pack-extras__title">Other sizes available</p>
            <div className="pack-extras__grid">
              {[10, 50, 200, 500].map(gb => (
                <span key={gb} className="pack-chip">
                  <strong>{gb} GB</strong> — ${Math.round(gb * RATE)}
                </span>
              ))}
            </div>
            <p className="pack-extras__note">Or top up any custom amount from $5 in the dashboard. Same $0.80/GB rate, always.</p>
          </aside>

          <aside className="pnote" aria-labelledby="pnote-title">
            <h3 id="pnote-title">How billing works</h3>
            <p>
              Every GB costs $0.80 — residential proxies are billed per GB from your prepaid balance,
              Web Unlocker requests at $0.20 per 1,000. Traffic never expires — it stays in your account until used.
              Top up anytime from the dashboard with USDT. See our{' '}
              <a className="vy-link" href="/refund-policy">refund policy</a>{' '}
              for details.
            </p>
          </aside>
        </div>
      </section>

      <section className="faq-sec vy-type-text" aria-labelledby="faq-title">
        <div className="vy-wrap">
          <div className="vy-specbar">
            <span>
              <i />
              FAQ / 07
            </span>
            <span>Pricing &amp; billing</span>
          </div>
          <header className="sec-head">
            <h2 id="faq-title">Frequently asked questions</h2>
          </header>
          <div className="faq__list">
            <details className="faq__item">
              <summary>How does billing work?<span className="faq__toggle" aria-hidden="true" /></summary>
              <p>
                Everything is prepaid. Top up your balance from the dashboard, then use it for residential proxies at $0.80/GB
                or Web Unlocker requests at $0.20 per 1,000. You only pay for what you use — no subscriptions, no recurring charges.
              </p>
            </details>
            <details className="faq__item">
              <summary>Does my traffic expire?<span className="faq__toggle" aria-hidden="true" /></summary>
              <p>No. Unused traffic rolls over indefinitely. Your balance stays until you use it.</p>
            </details>
            <details className="faq__item">
              <summary>What happens after I create an account?<span className="faq__toggle" aria-hidden="true" /></summary>
              <p>
                You get $1.00 free credit immediately — enough for over 1 GB of residential traffic or 5,000 Web Unlocker
                requests. No card needed. Your proxy credentials appear in the dashboard. Top up when you are ready.
              </p>
            </details>
            <details className="faq__item">
              <summary>Can I top up any amount?<span className="faq__toggle" aria-hidden="true" /></summary>
              <p>Yes. Minimum top-up is $5. You can add any amount from the dashboard. The rate is always $0.80 per GB regardless of how much you buy.</p>
            </details>
            <details className="faq__item">
              <summary>What payment methods do you accept?<span className="faq__toggle" aria-hidden="true" /></summary>
              <p>USDT on BNB Smart Chain (BEP-20). All payments are prepaid.</p>
            </details>
            <details className="faq__item">
              <summary>How do I get support?<span className="faq__toggle" aria-hidden="true" /></summary>
              <p>
                Open a ticket from the{' '}
                <a className="vy-link" href="/support">support page</a>{' '}
                or from your dashboard. We typically respond within a few hours during business days.
              </p>
            </details>
          </div>
        </div>
      </section>
    </>
  );
}
