// The homepage FAQ: data feed questions first, then pricing and billing. HOME_FAQ also feeds the
// FAQPage JSON-LD in app/(home)/page.tsx, so the markup and the structured data always match.
export const HOME_FAQ = [
  {
    q: 'Which product should I choose?',
    a: 'If you want the data itself, subscribe to a Data Feed and we deliver finished files. If you need pages from a site we do not cover, use the Web Unlocker API: send a URL, get the page. If you already run your own scrapers, use the residential proxies.',
  },
  {
    q: 'Can I see the data before I subscribe?',
    a: 'Yes. Every live feed has a free sample with real rows and the full field list. Preview it on this page or download the JSON and load it into your own tools.',
  },
  {
    q: 'How is feed data delivered?',
    a: 'Choose SFTP, Amazon S3, Google Cloud Storage, Snowflake, a webhook or the API, in JSON, CSV, Parquet or JSONL. Each delivery is a full snapshot and is logged in your dashboard.',
  },
  {
    q: 'Do you have data on the Tunisian market?',
    a: 'Yes. Veyora is adding Tunisian feeds for used and new car prices (automobile.tn, Tayara), real estate (Mubawab, Tecnocasa, Menzili, Afariat), electronics prices (Mytek, Tunisianet), jobs and the Bourse de Tunis, with prices in TND and no personal data. See the Tunisia market data page for the full list and prices.',
  },
  {
    q: 'Can you build a feed for a site you do not cover?',
    a: 'Yes. Tell us the site and the fields you need, and we set up a dedicated pipeline with the schedule and format you want. New sources are added every month.',
  },
  {
    q: 'How does billing work?',
    a: "Plans are monthly subscriptions that load your account with a traffic allowance (8 GB or 40 GB). You can also buy one-off top-ups from $10 in the dashboard. Both methods credit the same prepaid balance. You only pay for traffic you use — residential proxies per GB, Web Unlocker per request.",
  },
  {
    q: 'Does my traffic expire?',
    a: "No. Unused traffic rolls over indefinitely. Your balance stays until you use it, whether it came from a plan or a top-up.",
  },
  {
    q: 'What happens after I create an account?',
    a: "You get $1.00 free credit immediately — enough for 5,000 Web Unlocker requests. No card needed. Your API credentials and proxy gateway details appear in the dashboard. Add a payment method when you are ready to buy more traffic.",
  },
  {
    q: 'Can I cancel or change plans anytime?',
    a: "Yes. Upgrade, downgrade, or cancel from the dashboard. No contracts, no lock-in. Any remaining balance stays in your account.",
  },
  {
    q: 'What payment methods do you accept?',
    a: "Visa, Mastercard, and American Express via Stripe, or USDT on BNB Smart Chain (BEP-20). All payments are prepaid.",
  },
  {
    q: 'How do I get support?',
    a: "Email support is included on every plan. Pro and Enterprise customers get priority response. Send a request from the support page or email directly — we typically respond within a few hours during business days.",
  },
];

export function HomeFaq() {
  return (
    <section className="faq-sec vy-type-text" id="faq" aria-labelledby="faq2-title">
      <div className="vy-wrap">
        <div className="vy-specbar">
          <span>
            <i />
            FAQ
          </span>
          <span>Feeds, pricing &amp; billing</span>
        </div>
        <header className="sec-head">
          <h2 id="faq2-title">Questions, answered.</h2>
        </header>
        <div className="faq__list">
          {HOME_FAQ.map((item) => (
            <details className="faq__item" key={item.q}>
              <summary>
                {item.q}
                <span className="faq__toggle" aria-hidden="true" />
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
        <p className="faq__more">
          Still unsure?{' '}
          <a className="vy-link" href="/support">
            Ask us anything
          </a>{' '}
          or read the{' '}
          <a className="vy-link" href="/docs">
            documentation
          </a>
          .
        </p>
      </div>
    </section>
  );
}
