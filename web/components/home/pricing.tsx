// Pricing: the three tiers first (feeds, unlocker, proxies, prices as published), then the residential
// proxy plans. The monthly/yearly toggle keeps its exact behaviour (public/app.js: #billing,
// .seg__thumb, data-period/data-monthly/data-yearly/data-gb/data-total/data-tag, [data-price]/
// [data-desc]/[data-rate]). The billing questions now live in the single FAQ (faq.tsx).
const CHECK = <span className="sq" />;

export function HomePricing() {
  return (
    <>
      <section className="pricing-sec vy-type-display" id="pricing" aria-labelledby="pricing-title">
        <div className="vy-wrap">
          <div className="vy-specbar">
            <span>
              <i />
              Pricing
            </span>
            <span>Prepaid · No contract</span>
          </div>
          <header className="sec-head">
            <h2 id="pricing-title">
              Pay for the data,
              <br />
              <span className="vy-hl-block">not for promises.</span>
            </h2>
            <p className="sub">Three ways to buy, all prepaid. Pick the one that matches how much you want us to do.</p>
          </header>

          <ul className="price-tiers">
            <li>
              <a href="/data-feeds">
                <span className="mono">We do all of it</span>
                <b>Data Feeds</b>
                <em>From €100 / month per feed</em>
                <span className="mono go">Browse feeds →</span>
              </a>
            </li>
            <li>
              <a href="/web-unlocker">
                <span className="mono">We handle the blocks</span>
                <b>Web Unlocker</b>
                <em>$0.20 per 1,000 requests</em>
                <span className="mono go">See the API →</span>
              </a>
            </li>
            <li>
              <a href="#proxy-plans">
                <span className="mono">You run the scraper</span>
                <b>Residential Proxies</b>
                <em>$29 / month for 8 GB</em>
                <span className="mono go">See the plans ↓</span>
              </a>
            </li>
          </ul>

          <header className="sec-head plans-head" id="proxy-plans">
            <h3>Residential proxy plans</h3>
            <p className="sub">Simple per-GB plans on residential traffic. Upgrade, downgrade or cancel whenever you want.</p>
            <div className="seg" id="billing" role="group" aria-label="Billing period">
              <i className="seg__thumb" aria-hidden="true" />
              <button type="button" data-period="monthly" aria-pressed="true">
                Monthly
              </button>
              <button type="button" data-period="yearly" aria-pressed="false">
                Yearly <em className="vy-badge vy-badge--lilac">Save 20%</em>
              </button>
            </div>
          </header>

          <div className="tiers-grid pricing-grid">
            <article
              className="plan tcard light"
              data-monthly="29"
              data-yearly="23"
              data-gb="8"
              data-total="276"
              data-tag="For side projects and first tests."
            >
              <div className="tcard-top">
                <span className="tbadge">Starter</span>
                <span className="tnum">01 / Starter</span>
              </div>
              <div className="tcard-copy plan-copy">
                <h3 className="tcard-h">8 GB</h3>
                <p className="tcard-price">
                  <span className="amt">
                    $<b data-price="">29</b>
                  </span>
                  <span className="unit">
                    /month
                    <span className="sr-only" data-price-sr="">
                      {' '}
                      $29 per month
                    </span>
                  </span>
                </p>
                <p className="tcard-b" data-desc="">
                  For side projects and first tests. Billed monthly.
                </p>
                <p className="plan-rate mono" data-rate="">
                  About $3.63 per GB
                </p>
              </div>
              <div className="tcard-foot">
                <a className="tbtn" href="/signup">
                  <span>Get Starter</span>
                  <span className="ar">↗</span>
                </a>
                <p className="plan-note">No credit card required to start</p>
              </div>
              <ul className="tcard-list plan-checks">
                <li className="tcard-li">
                  {CHECK}
                  <span>8 GB residential traffic</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>195 countries</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Rotating and sticky sessions</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>HTTP and SOCKS5</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Country targeting</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Traffic never expires</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Email support</span>
                </li>
              </ul>
            </article>

            <article
              className="plan tcard yel"
              data-monthly="99"
              data-yearly="79"
              data-gb="40"
              data-total="948"
              data-tag="For teams that scrape every day."
            >
              <div className="tcard-top">
                <span className="tbadge">Pro · Most popular</span>
                <span className="tnum">02 / Pro</span>
              </div>
              <div className="tcard-copy plan-copy">
                <h3 className="tcard-h">40 GB</h3>
                <p className="tcard-price">
                  <span className="amt">
                    $<b data-price="">99</b>
                  </span>
                  <span className="unit">
                    /month
                    <span className="sr-only" data-price-sr="">
                      {' '}
                      $99 per month
                    </span>
                  </span>
                </p>
                <p className="tcard-b" data-desc="">
                  For teams that scrape every day. Billed monthly.
                </p>
                <p className="plan-rate mono" data-rate="">
                  About $2.48 per GB
                </p>
              </div>
              <div className="tcard-foot">
                <a className="tbtn" href="/signup">
                  <span>Get Pro</span>
                  <span className="ar">↗</span>
                </a>
                <p className="plan-note">No credit card required to start</p>
              </div>
              <ul className="tcard-list plan-checks">
                <li className="tcard-li">
                  {CHECK}
                  <span>40 GB residential traffic</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Unlimited concurrent sessions</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Unlimited IP whitelisting</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Priority email support</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Traffic never expires</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>API access and sub-users</span>
                </li>
              </ul>
            </article>

            <article className="tcard dark">
              <div className="tcard-top">
                <span className="tbadge">Enterprise</span>
                <span className="tnum">03 / Enterprise</span>
              </div>
              <div className="tcard-copy plan-copy">
                <h3 className="tcard-h">Custom</h3>
                <p className="tcard-price">
                  <span className="amt">Volume pricing</span>
                </p>
                <p className="tcard-b">For large-scale, mission-critical data. Invoicing available.</p>
                <p className="plan-rate mono">Tailored to your traffic</p>
              </div>
              <div className="tcard-foot">
                <a className="tbtn" href="/support">
                  <span>Talk to sales</span>
                  <span className="ar">↗</span>
                </a>
              </div>
              <ul className="tcard-list plan-checks">
                <li className="tcard-li">
                  {CHECK}
                  <span>Custom volume pricing</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Dedicated account manager</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Private IP pools</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Custom integrations</span>
                </li>
                <li className="tcard-li">
                  {CHECK}
                  <span>Invoicing and SSO</span>
                </li>
              </ul>
            </article>
          </div>

          <aside className="pnote" aria-labelledby="pnote-title">
            <h3 id="pnote-title">How billing works</h3>
            <p>
              Pick a plan and your balance is loaded with traffic. Use it for residential proxies (billed per GB) or Web
              Unlocker requests ($0.20 per 1,000). Traffic never expires — it rolls over until used. Need more? Top up
              anytime from the dashboard with card or USDT, starting at $10. See our{' '}
              <a className="vy-link" href="/refund-policy">
                refund policy
              </a>{' '}
              for details.
            </p>
          </aside>
        </div>
      </section>
    </>
  );
}
