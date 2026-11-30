import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LegacyScripts } from '@/components/legacy-scripts';
import { HomeIcons } from '@/components/home/icons';
import { HomeHeader } from '@/components/home/header';
import { HomeCta } from '@/components/home/cta';
import { ProductDetails } from '@/components/home/product-page';
import { LIVE_FEEDS, type LiveFeed } from '@/components/feeds/live-feeds';

// One page per catalogue feed (/datasets/<feed_id>): what the dataset holds, its fields,
// delivery and price. Statically generated from the catalogue snapshot.
const SITE = 'https://veyora.pro';
const COUNTRY_NAMES: Record<string, string> = {
  DE: 'Germany', FR: 'France', IE: 'Ireland', FI: 'Finland', HU: 'Hungary', RO: 'Romania', ES: 'Spain',
  GB: 'United Kingdom', BE: 'Belgium', TN: 'Tunisia', BR: 'Brazil', GR: 'Greece', PT: 'Portugal', TR: 'Turkey', MULTI: 'Global',
};
const VERTICAL_NAMES: Record<string, string> = {
  cars: 'Cars', real_estate: 'Real estate', jobs: 'Jobs', reviews: 'Reviews', analytics: 'Analytics', retail: 'Retail prices', finance: 'Finance',
};
const VERTICAL_NOUN: Record<string, string> = {
  cars: 'car listings', real_estate: 'property listings', jobs: 'job listings', reviews: 'reviews', analytics: 'market data', retail: 'product prices', finance: 'market data',
};
const REFRESH: Record<string, string> = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

export const dynamicParams = false;
export function generateStaticParams() {
  return LIVE_FEEDS.map((feed) => ({ feed: feed.feed_id }));
}

function findFeed(id: string): LiveFeed | undefined {
  return LIVE_FEEDS.find((feed) => feed.feed_id === id);
}

function headline(feed: LiveFeed) {
  return `${feed.site_name} dataset: ${VERTICAL_NOUN[feed.vertical] ?? 'data'} from ${COUNTRY_NAMES[feed.country] ?? feed.country}`;
}

export async function generateMetadata({ params }: { params: Promise<{ feed: string }> }): Promise<Metadata> {
  const feed = findFeed((await params).feed);
  if (!feed) return {};
  const url = `${SITE}/datasets/${feed.feed_id}`;
  const country = COUNTRY_NAMES[feed.country] ?? feed.country;
  const title = `${feed.site_name} Data Feed — ${country} ${VERTICAL_NAMES[feed.vertical] ?? ''} Dataset | Veyora`;
  const description = `${feed.description} ${REFRESH[feed.frequency] ?? 'Daily'} delivery by SFTP, S3, Snowflake, webhook or API.`;
  const image = `${SITE}/og-data-feeds.png`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: `${feed.site_name} dataset — Veyora`, description: feed.description, url, siteName: 'Veyora', type: 'website', images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title: `${feed.site_name} dataset — Veyora`, description: feed.description, images: [image] },
  };
}

export default async function DatasetPage({ params }: { params: Promise<{ feed: string }> }) {
  const feed = findFeed((await params).feed);
  if (!feed) notFound();
  const coming = feed.status === 'coming_soon';
  const country = COUNTRY_NAMES[feed.country] ?? feed.country;
  const vertical = VERTICAL_NAMES[feed.vertical] ?? feed.vertical;
  const refresh = REFRESH[feed.frequency] ?? feed.frequency;
  const url = `${SITE}/datasets/${feed.feed_id}`;
  const tunisian = feed.country === 'TN';
  const related = LIVE_FEEDS.filter((f) => f.feed_id !== feed.feed_id && (f.country === feed.country || f.vertical === feed.vertical))
    .sort((a, b) => Number(b.country === feed.country) - Number(a.country === feed.country))
    .slice(0, 6);

  const details = [
    {
      q: 'How is it delivered?',
      a: `${refresh} snapshots in CSV, JSON or Parquet, delivered to your SFTP server, Amazon S3, Google Cloud Storage, Snowflake or a webhook, or pulled through the API. Every delivery is logged in your dashboard.`,
    },
    {
      q: 'How much does it cost?',
      a: feed.price_eur
        ? `This feed starts at €${feed.price_eur} per month, paid by card in EUR. Cancel any time from your dashboard. Contact us for yearly contracts or a custom scope.`
        : 'Each feed is priced individually by volume and frequency, paid monthly by card in EUR. Contact us for a quote, a yearly contract or a custom scope.',
    },
    {
      q: 'Can I see a sample first?',
      a: coming
        ? 'This feed is coming soon. Create a free account or contact us to reserve it, and we will send a sample as soon as the first snapshot is ready.'
        : 'Yes. Open the data-feeds catalogue and preview sample records of this feed before you subscribe.',
    },
    {
      q: 'What about personal data?',
      a: tunisian
        ? 'Tunisian feeds carry facts about the asset only. Seller names, phone numbers and photos of people are not part of the schema, in line with Organic Law 2004-63.'
        : 'Feeds carry facts about the listing or product. Tell us if your use case needs a field removed from the delivered schema.',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Dataset',
        name: `${feed.site_name} ${vertical.toLowerCase()} dataset (${country})`,
        description: `${feed.description} Source: ${feed.site_domain}. Delivered ${feed.frequency} as CSV, JSON or Parquet by Veyora.`,
        url,
        creator: { '@type': 'Organization', name: 'Veyora', url: SITE },
        provider: { '@type': 'Organization', name: 'Veyora', url: SITE },
        keywords: [feed.site_name, feed.site_domain, vertical, country, `${country} ${VERTICAL_NOUN[feed.vertical] ?? 'data'}`],
        spatialCoverage: { '@type': 'Place', name: country },
        variableMeasured: feed.sample_fields,
        isAccessibleForFree: false,
        ...(feed.record_count > 0 ? { size: `${feed.record_count} records` } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Veyora', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Data Feeds', item: `${SITE}/data-feeds` },
          ...(tunisian ? [{ '@type': 'ListItem', position: 3, name: 'Tunisia market data', item: `${SITE}/tunisia` }] : []),
          { '@type': 'ListItem', position: tunisian ? 4 : 3, name: feed.site_name, item: url },
        ],
      },
    ],
  };

  const facts: [string, string][] = [
    ['Source', feed.site_domain],
    ['Country', country],
    ['Category', vertical],
    ['Records', feed.record_count > 0 ? feed.record_count.toLocaleString('en-GB') : 'New feed'],
    ['Refresh', refresh],
    ['Status', coming ? 'Coming soon' : 'Active'],
    ['Price', feed.price_eur ? `From €${feed.price_eur}/month` : 'On request'],
    ['Delivery', 'SFTP · S3 · GCS · Snowflake · Webhook · API'],
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <HomeIcons />
      <HomeHeader variant="ink" active="feeds" />
      <main id="main" className="feeds-page vy-type-display">
        <section className="hero-band" aria-labelledby="ds-title">
          <img className="hero-svg" src="/design/05-backgrounds/sections/feeds-hero-ink-horizon-1440x430.svg" alt="" aria-hidden="true" />
          <div className="vy-wrap">
            <div className="hero-spec mono">
              <nav className="l ds-crumbs" aria-label="Breadcrumb">
                <i />
                <a href="/data-feeds">Data feeds</a>
                {tunisian && (
                  <>
                    {' / '}
                    <a href="/tunisia">Tunisia</a>
                  </>
                )}
                {' / '}
                <span aria-current="page">{feed.site_name}</span>
              </nav>
              <span className="r">{feed.site_domain}</span>
            </div>
            <div className="hero-center">
              <span className="vy-label-chip vy-label-chip--dark">
                <span className="vy-label-chip__sq">
                  <i />
                </span>
                <span className="vy-label-chip__txt">
                  {coming ? 'Coming soon' : 'Active feed'} · {vertical} · {country}
                </span>
              </span>
              <h1 id="ds-title">{headline(feed)}</h1>
              <p className="sub">{feed.description}</p>
              <div className="hero-ctas">
                <a className="vy-btn vy-btn--yellow vy-btn--lg" href="/signup">
                  {coming ? 'Reserve this feed' : 'Get this dataset'} <span className="ar">↗</span>
                </a>
                <a className="vy-btn vy-btn--secondary vy-btn--lg on-ink" href="/support">
                  Ask for a custom scope
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="catalog-stage" aria-labelledby="ds-facts-title">
          <img className="stage-bg" src="/design/05-backgrounds/sections/feeds-catalog-lilac-stage-1440x1927.svg" alt="" aria-hidden="true" />
          <div className="vy-wrap">
            <div className="stage-spec mono">
              <span>
                <i />
                Spec sheet · {feed.site_name}
              </span>
              <span>CSV · JSON · Parquet</span>
            </div>
            <h2 id="ds-facts-title" className="ds-h2">
              Dataset facts
            </h2>
            <div className="catalog-sheet ds-facts">
              {facts.map(([label, value]) => (
                <div className="ds-row" key={label}>
                  <span className="mono">{label}</span>
                  <b>{value}</b>
                </div>
              ))}
            </div>

            <h2 className="ds-h2">Fields</h2>
            <div className="catalog-sheet ds-fields">
              {feed.sample_fields.map((field) => (
                <code key={field}>{field}</code>
              ))}
            </div>
          </div>
        </section>

        <ProductDetails spec="Details / 02" label={`About the ${feed.site_name} feed`} title="Buying this dataset" items={details} />

        {related.length > 0 && (
          <section className="how-band" aria-labelledby="ds-related-title">
            <div className="vy-wrap">
              <header className="how-head">
                <h2 id="ds-related-title">Related datasets</h2>
              </header>
              <div className="ds-related">
                {related.map((f) => (
                  <a className="ds-card" href={`/datasets/${f.feed_id}`} key={f.feed_id}>
                    <span className="mono">
                      {VERTICAL_NAMES[f.vertical] ?? f.vertical} · {COUNTRY_NAMES[f.country] ?? f.country}
                    </span>
                    <b>{f.site_name}</b>
                    <span className="mono">{f.site_domain}</span>
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}

        <HomeCta />
      </main>
      <LegacyScripts sources={['/nav.js']} />
    </>
  );
}
