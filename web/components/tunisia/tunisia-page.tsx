// Tunisia market-data page, shared by /tunisia (English) and /tunisie (French). Built from
// the data-feeds page's pieces (feeds.css: hero band, catalog spec table, how band) and the
// home page's step cards and FAQ accordion (styles.css).
import { HomeIcons } from '@/components/home/icons';
import { HomeHeader } from '@/components/home/header';
import { HomeCta } from '@/components/home/cta';
import { ProductDetails, ProductHero } from '@/components/home/product-page';
import { LIVE_FEEDS, type LiveFeed } from '@/components/feeds/live-feeds';
import { ORGANIZATION } from '@/components/seo/schema';
import type { TunisiaCopy } from './copy';

const SITE = 'https://veyora.pro';
const CATEGORY_ICON: Record<string, string> = {
  cars: 'feed-cars', real_estate: 'feed-real-estate', jobs: 'feed-jobs', reviews: 'feed-reviews', analytics: 'feed-analytics', retail: 'feed-analytics',
};
const VERTICAL_ORDER = ['cars', 'real_estate', 'retail', 'jobs', 'analytics'];

// Tunisian feeds, live ones first, then grouped by vertical.
export const TUNISIA_FEEDS: LiveFeed[] = LIVE_FEEDS.filter((feed) => feed.country === 'TN').sort((a, b) => {
  const live = Number(a.status === 'coming_soon') - Number(b.status === 'coming_soon');
  return live || VERTICAL_ORDER.indexOf(a.vertical) - VERTICAL_ORDER.indexOf(b.vertical);
});

const prices = TUNISIA_FEEDS.map((feed) => feed.price_eur).filter((p): p is number => typeof p === 'number');

export function tunisiaJsonLd(t: TunisiaCopy) {
  const url = `${SITE}${t.path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      ORGANIZATION,
      {
        '@type': 'Product',
        name: t.meta.ogTitle,
        description: t.meta.description,
        url,
        image: `${SITE}/og-data-feeds.png`,
        brand: { '@type': 'Organization', name: 'Veyora', url: SITE },
        category: 'Data Services',
        areaServed: { '@type': 'Country', name: 'Tunisia' },
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'EUR',
          lowPrice: String(Math.min(...prices)),
          highPrice: String(Math.max(...prices)),
          offerCount: String(TUNISIA_FEEDS.length),
          url,
        },
      },
      {
        '@type': 'ItemList',
        name: t.datasets.title,
        itemListElement: TUNISIA_FEEDS.map((feed, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: feed.site_name,
          url: `${SITE}/datasets/${feed.feed_id}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Veyora', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Data Feeds', item: `${SITE}/data-feeds` },
          { '@type': 'ListItem', position: 3, name: t.breadcrumb, item: url },
        ],
      },
      {
        '@type': 'FAQPage',
        inLanguage: t.lang,
        mainEntity: t.details.items.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };
}

export function TunisiaPage({ t }: { t: TunisiaCopy }) {
  const other = t.lang === 'en' ? { href: '/tunisie', lang: 'fr' } : { href: '/tunisia', lang: 'en' };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(tunisiaJsonLd(t)) }} />
      <HomeIcons />
      <HomeHeader variant="ink" active="feeds" />
      <main id="main" className="feeds-page vy-type-display">
        <ProductHero
          spec={t.hero.spec}
          chip={t.hero.chip}
          title={t.hero.title}
          sub={t.hero.sub}
          primary={{ href: '#datasets', label: t.hero.primary }}
          secondary={{ href: '/support', label: t.hero.secondary }}
          note={t.hero.note}
        />

        <section className="catalog-stage" id="datasets" aria-labelledby="tn-datasets-title">
          <img className="stage-bg" src="/design/05-backgrounds/sections/feeds-catalog-lilac-stage-1440x1927.svg" alt="" aria-hidden="true" />
          <div className="vy-wrap">
            <div className="stage-spec mono">
              <span>
                <i />
                {t.datasets.spec}
              </span>
              <span>{t.datasets.specRight}</span>
            </div>
            <header className="tn-head">
              <h2 id="tn-datasets-title">{t.datasets.title}</h2>
              <p>{t.datasets.sub}</p>
              <a className="tn-switch mono" href={other.href} hrefLang={other.lang} lang={other.lang}>
                {t.switchLabel} ↗
              </a>
            </header>
            <div className="catalog-sheet">
              <div className="spec-head mono">
                {t.datasets.head.map((label) => (
                  <div key={label}>{label}</div>
                ))}
              </div>
              {TUNISIA_FEEDS.map((feed, i) => {
                const coming = feed.status === 'coming_soon';
                return (
                  <div className="spec-row" key={feed.feed_id}>
                    <div className="c-idx">
                      <span className="num mono">{String(i + 1).padStart(2, '0')}</span>
                    </div>
                    <div className="c-feed">
                      <img className="row-icon" src={`/design/04-illustrations/icons/feed-category/${CATEGORY_ICON[feed.vertical] ?? 'feed-cars'}.svg`} alt="" aria-hidden="true" />
                      <h3 className="fn">
                        <a href={`/datasets/${feed.feed_id}`}>{feed.site_name}</a>
                      </h3>
                      <div className="fd mono">{feed.site_domain}</div>
                    </div>
                    <div className="c-vol">
                      <span className="vn">{feed.record_count > 0 ? feed.record_count.toLocaleString(t.lang === 'fr' ? 'fr-FR' : 'en-GB') : t.datasets.newFeed}</span>
                      <span className="vu mono">{t.datasets.records}</span>
                    </div>
                    <div className="c-meta">
                      <div className="chip-line">
                        <span className={`tchip mono${coming ? '' : ' act'}`}>
                          <i />
                          {coming ? t.datasets.coming : t.datasets.active}
                        </span>
                        <span className="tchip mono">{t.frequency[feed.frequency] ?? feed.frequency}</span>
                        <span className={`tchip mono${feed.vertical === 'real_estate' ? ' vert-re' : feed.vertical === 'cars' ? '' : ' vert-ana'}`}>
                          {t.verticals[feed.vertical] ?? feed.vertical}
                        </span>
                      </div>
                      {feed.price_eur && (
                        <p className="tn-price mono">
                          {t.datasets.from} <b>€{feed.price_eur}</b>
                          {t.datasets.perMonth}
                        </p>
                      )}
                    </div>
                    <div className="c-desc">
                      <p className="dd">{t.feedText?.[feed.feed_id] ?? feed.description}</p>
                      <p className="df mono">
                        <b>{t.datasets.fields}:</b> {feed.sample_fields.join(', ')}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="how-band" aria-labelledby="tn-buyers-title">
          <div className="vy-wrap">
            <div className="how-spec mono">
              <span>
                <i />
                {t.buyers.spec}
              </span>
              <span>{t.buyers.specRight}</span>
            </div>
            <header className="how-head">
              <span className="vy-label-chip">
                <span className="vy-label-chip__sq">
                  <i />
                </span>
                <span className="vy-label-chip__txt">{t.buyers.chip}</span>
              </span>
              <h2 id="tn-buyers-title">{t.buyers.title}</h2>
            </header>
            <div className="steps-grid tn-grid">
              {t.buyers.cards.map((card, i) => (
                <article className="scard" key={card.title}>
                  <div className="scard-top">
                    <div className="scard-step mono">
                      <span className={`snum s${(i % 3) + 1}`}>{i + 1}</span>
                      <span>{card.foot}</span>
                    </div>
                  </div>
                  <div className="scard-body">
                    <h3>{card.title}</h3>
                    <p>{card.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="how-band tn-tools" aria-labelledby="tn-tools-title">
          <div className="vy-wrap">
            <div className="how-spec mono">
              <span>
                <i />
                {t.tools.spec}
              </span>
              <span>{t.tools.specRight}</span>
            </div>
            <header className="how-head">
              <span className="vy-label-chip">
                <span className="vy-label-chip__sq">
                  <i />
                </span>
                <span className="vy-label-chip__txt">{t.tools.chip}</span>
              </span>
              <h2 id="tn-tools-title">{t.tools.title}</h2>
              <p className="tn-sub">{t.tools.sub}</p>
            </header>
            <div className="steps-grid">
              {t.tools.cards.map((card) => (
                <article className="scard" key={card.title}>
                  <div className="scard-top">
                    <span className="tn-badge mono">{t.tools.badge}</span>
                  </div>
                  <div className="scard-body">
                    <h3>{card.title}</h3>
                    <p>{card.text}</p>
                  </div>
                  <div className="pcard-foot mono">
                    <span>{card.foot}</span>
                    <span>→</span>
                  </div>
                </article>
              ))}
            </div>
            <div className="tn-tools-cta">
              <a className="vy-btn vy-btn--primary vy-btn--lg" href="/signup">
                {t.tools.cta} <span className="ar">↗</span>
              </a>
              <span className="mono">{t.tools.ctaNote}</span>
            </div>
          </div>
        </section>

        <ProductDetails spec={t.details.spec} label={t.details.label} title={t.details.title} items={t.details.items} />
        <HomeCta copy={t.cta} />
      </main>
    </>
  );
}
