import type { MetadataRoute } from 'next';
import { LIVE_FEEDS } from '@/components/feeds/live-feeds';

// /sitemap.xml, generated at build time so every dataset page is listed.
export const dynamic = 'force-static';

const SITE = 'https://veyora.pro';
const UPDATED = '2026-11-30';

type Entry = MetadataRoute.Sitemap[number];
const page = (path: string, changeFrequency: Entry['changeFrequency'], priority: number, languages?: Record<string, string>): Entry => ({
  url: `${SITE}${path}`,
  lastModified: UPDATED,
  changeFrequency,
  priority,
  ...(languages ? { alternates: { languages } } : {}),
});

export default function sitemap(): MetadataRoute.Sitemap {
  const tunisia = { en: `${SITE}/tunisia`, fr: `${SITE}/tunisie` };
  return [
    page('/', 'weekly', 1),
    page('/data-feeds', 'weekly', 0.9),
    page('/tunisia', 'weekly', 0.9, tunisia),
    page('/tunisie', 'weekly', 0.9, tunisia),
    page('/web-unlocker', 'monthly', 0.9),
    page('/residential-proxies', 'monthly', 0.9),
    page('/docs', 'weekly', 0.8),
    ...LIVE_FEEDS.map((feed) => page(`/datasets/${feed.feed_id}`, 'weekly', feed.country === 'TN' ? 0.8 : 0.7)),
    page('/about', 'monthly', 0.5),
    page('/support', 'monthly', 0.5),
    page('/privacy', 'yearly', 0.3),
    page('/terms', 'yearly', 0.3),
    page('/acceptable-use', 'yearly', 0.3),
    page('/refund-policy', 'yearly', 0.3),
  ];
}
