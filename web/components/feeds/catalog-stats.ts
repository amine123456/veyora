// One source for every catalogue number shown on the site, derived from the live feed snapshot.
// Never type a source or record count by hand: import it from here.
import { LIVE_FEEDS, type LiveFeed } from './live-feeds';

export const isActiveFeed = (f: LiveFeed) => (f.status ?? 'active') === 'active' && f.record_count > 0;

/** Feeds customers can download today, largest first. */
export const ACTIVE_FEEDS = LIVE_FEEDS.filter(isActiveFeed).sort((a, b) => b.record_count - a.record_count);
/** Feeds announced but not delivering yet. */
export const COMING_SOON_FEEDS = LIVE_FEEDS.filter((f) => f.status === 'coming_soon');

export const ACTIVE_COUNT = ACTIVE_FEEDS.length;
export const COMING_SOON_COUNT = COMING_SOON_FEEDS.length;
export const TOTAL_RECORDS = ACTIVE_FEEDS.reduce((sum, f) => sum + f.record_count, 0);
export const DAILY_FEEDS = ACTIVE_FEEDS.filter((f) => f.frequency === 'daily').length;

const nf = new Intl.NumberFormat('en');
export const formatCount = (n: number) => nf.format(n);
/** 5,057,534 -> "5.06M", 82,713 -> "83K". */
export const shortCount = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1e3)}K`);
