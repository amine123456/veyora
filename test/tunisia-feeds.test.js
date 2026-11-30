import assert from 'node:assert/strict';
import test from 'node:test';
import { query } from './helpers/database.js';

const { listFeeds } = await import('../src/feeds-store.js');

const TUNISIAN = ['automobiletn', 'automobiletn_neuf', 'tayara_immo', 'mubawab_tn', 'tecnocasa_tn', 'menzili', 'afariat', 'mytek', 'tunisianet'];
const PERSONAL = /phone|tel|publisher_name|seller_name|owner|contact|email|avatar/i;

test('the Tunisian feeds are in the catalogue as coming soon, with no invented counts', async () => {
  const feeds = await listFeeds({ country: 'TN' });
  const byId = new Map(feeds.map((feed) => [feed.feed_id, feed]));
  for (const id of TUNISIAN) {
    const feed = byId.get(id);
    assert.ok(feed, `${id} is missing`);
    assert.equal(feed.status, 'coming_soon', id);
    assert.equal(feed.record_count, 0, id);
    assert.ok(feed.base_price_cents >= 5000, id);
    assert.ok(feed.sample_fields.length > 0, id);
    for (const field of feed.sample_fields) assert.doesNotMatch(field, PERSONAL, `${id} lists personal field ${field}`);
  }
  // The feeds that were seeded earlier are still there, untouched.
  for (const id of ['tayara', 'tanitjobs', 'keejob', 'emploitunisie', 'bvmt']) assert.ok(byId.has(id), id);
  assert.equal(byId.get('mytek').vertical, 'retail');
});

test('TipCars and GetLatka are live feeds with their crawled counts', async () => {
  const feeds = await listFeeds({ status: 'active' });
  const tipcars = feeds.find((feed) => feed.feed_id === 'tipcars');
  const getlatka = feeds.find((feed) => feed.feed_id === 'getlatka');
  assert.equal(tipcars?.country, 'CZ');
  assert.equal(tipcars?.vertical, 'cars');
  assert.ok(tipcars.record_count > 80_000);
  assert.equal(getlatka?.vertical, 'analytics');
  assert.ok(getlatka.record_count > 30_000);
  for (const field of tipcars.sample_fields) assert.doesNotMatch(field, PERSONAL, `tipcars lists ${field}`);
});

test('the catalogue accepts the retail and finance verticals and still rejects unknown ones', async () => {
  await query("UPDATE feed_catalog SET vertical = 'finance' WHERE feed_id = 'bvmt'");
  await assert.rejects(query("UPDATE feed_catalog SET vertical = 'crypto' WHERE feed_id = 'bvmt'"), /feed_catalog_vertical_check/);
});
