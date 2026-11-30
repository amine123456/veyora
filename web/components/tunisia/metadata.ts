import type { Metadata } from 'next';
import type { TunisiaCopy } from './copy';

const SITE = 'https://veyora.pro';

export function tunisiaMetadata(t: TunisiaCopy): Metadata {
  const url = `${SITE}${t.path}`;
  const image = { url: `${SITE}/og-data-feeds.png`, width: 1200, height: 630, alt: t.meta.ogTitle };
  return {
    title: t.meta.title,
    description: t.meta.description,
    alternates: {
      canonical: url,
      languages: { en: `${SITE}/tunisia`, fr: `${SITE}/tunisie`, 'x-default': `${SITE}/tunisia` },
    },
    openGraph: {
      title: t.meta.ogTitle,
      description: t.meta.description,
      url,
      siteName: 'Veyora',
      type: 'website',
      locale: t.lang === 'fr' ? 'fr_TN' : 'en_US',
      alternateLocale: t.lang === 'fr' ? ['en_US'] : ['fr_TN'],
      images: [image],
    },
    twitter: { card: 'summary_large_image', title: t.meta.ogTitle, description: t.meta.description, images: [image.url] },
  };
}
