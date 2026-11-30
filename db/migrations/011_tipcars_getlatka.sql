-- Two feeds crawled daily on the crawler server (72.60.198.240, /opt/crawlers/<site>, systemd
-- timers tipcars-crawler and getlatka-crawler). Counts are the enriched records on
-- 30 November 2026. Rows that already exist (by feed_id or domain) are left as they are.
INSERT INTO feed_catalog (feed_id, site_domain, site_name, vertical, country, status, record_count, frequency, base_price_cents, description, sample_fields) VALUES
  ('tipcars',  'tipcars.com',  'TipCars',  'cars',      'CZ',    'active', 82713, 'daily', 15000,
   'Czech used vehicle marketplace: 82K+ car, van, truck and motorcycle listings with price in CZK, brand, model, year, mileage, fuel, power, engine size and VIN.',
   '{"id","url","title","description","price","currency","brand","model","year","mileage_km","fuel","vin","power_kw","engine_cc","image_url","specs","listing_updated","crawled_at"}'),
  ('getlatka', 'getlatka.com', 'GetLatka', 'analytics', 'MULTI', 'active', 36343, 'daily', 20000,
   'SaaS company database: annual revenue, funding, valuation, team size, founding year, location and revenue history for 36K+ software companies.',
   '{"slug","url","name","description","website","revenue_text","revenue_usd","funding_text","funding_usd","valuation_text","valuation_usd","founder","team_size","founded_year","location","history","crawled_at"}')
ON CONFLICT DO NOTHING;
