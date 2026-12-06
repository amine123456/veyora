// Band that points the home and data-feeds pages to the Tunisia market-data page.
// Styled with the data-feeds page's yellow custom band (feeds.css .custom-band) and the
// .tn-callout rules in styles.css, so it works on pages that do not load feeds.css.
export function TunisiaCallout() {
  return (
    <section className="tn-callout" id="tunisia" aria-labelledby="tn-callout-title">
      <div className="vy-wrap">
        <div className="tn-callout__spec mono">
          <span>
            <i />
            Tunisia · Maghreb
          </span>
          <span>Cars · Real estate · Retail prices · Jobs</span>
        </div>
        <div className="tn-callout__grid">
          <div>
            <span className="vy-label-chip">
              <span className="vy-label-chip__sq">
                <i />
              </span>
              <span className="vy-label-chip__txt">Coming soon · Tunisian market data</span>
            </span>
            <h2 id="tn-callout-title">The data layer the Tunisian market was missing.</h2>
            <p>
              Car prices from automobile.tn and Tayara, property prices from Mubawab, Tecnocasa and Menzili, and electronics
              prices from Mytek and Tunisianet, cleaned into one schema and delivered daily. For leasing companies, insurers,
              banks, dealers and developers.
            </p>
          </div>
          <div className="tn-callout__ctas">
            <a className="vy-btn vy-btn--primary vy-btn--lg" href="/tunisia">
              Explore Tunisian data <span className="ar">↗</span>
            </a>
            <a className="vy-btn vy-btn--secondary vy-btn--lg on-yellow" href="/tunisie" hrefLang="fr" lang="fr">
              Version française
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
