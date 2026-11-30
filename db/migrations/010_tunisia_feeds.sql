-- Tunisian market feeds: cars (used and new list prices), real estate and electronics retail.
-- They start as 'coming_soon' with no record count; the crawlers that fill them run on a
-- separate machine and are wired in later. Rows that already exist (by feed_id or domain)
-- are left exactly as they are.
--
-- Data policy for every Tunisian feed: facts about the asset only (make, model, year, km,
-- price, governorate, m², rooms, product, price). No seller names, phone numbers or photos of
-- people (Organic Law 2004-63).

-- Electronics retail needs its own vertical. NOT VALID keeps rows that predate this
-- constraint untouched; every new or updated row must match it.
ALTER TABLE feed_catalog DROP CONSTRAINT IF EXISTS feed_catalog_vertical_check;
ALTER TABLE feed_catalog ADD CONSTRAINT feed_catalog_vertical_check
  CHECK (vertical IN ('cars', 'real_estate', 'jobs', 'reviews', 'analytics', 'retail', 'finance')) NOT VALID;

INSERT INTO feed_catalog (feed_id, site_domain, site_name, vertical, country, status, record_count, frequency, base_price_cents, description, sample_fields) VALUES
  ('automobiletn',      'automobile.tn',             'Automobile.tn (used cars)',     'cars',        'TN', 'coming_soon', 0, 'daily',   9000,
   'Used car listings from automobile.tn, Tunisia''s most visited car site: make, model, version, year, mileage, fuel, gearbox, asking price in TND and governorate.',
   '{"id","make","model","version","year","mileage_km","fuel","gearbox","price_tnd","governorate","published_on","url"}'),
  ('automobiletn_neuf', 'automobile.tn/neuf',        'Automobile.tn (new car prices)', 'cars',        'TN', 'coming_soon', 0, 'monthly', 6000,
   'Official list prices of every new car sold in Tunisia, by brand, model and trim, with monthly price changes.',
   '{"brand","model","trim","fuel","power_cv","gearbox","list_price_tnd","previous_price_tnd","price_change_pct","snapshot_month","url"}'),
  ('tayara_immo',       'tayara.tn/immobilier',      'Tayara (real estate)',          'real_estate', 'TN', 'coming_soon', 0, 'daily',   8000,
   'Property for sale and rent from tayara.tn: type, area, rooms, asking price in TND, governorate and delegation. Seller contact details are removed.',
   '{"id","transaction","property_type","area_m2","rooms","price_tnd","price_per_m2_tnd","governorate","delegation","published_on","url"}'),
  ('mubawab_tn',        'mubawab.tn',                'Mubawab Tunisie',               'real_estate', 'TN', 'coming_soon', 0, 'daily',   9000,
   'Apartments, houses, villas and land for sale and rent from mubawab.tn, with price per m² by city and neighbourhood.',
   '{"id","transaction","property_type","area_m2","rooms","bathrooms","price_tnd","price_per_m2_tnd","city","neighbourhood","published_on","url"}'),
  ('tecnocasa_tn',      'tecnocasa.tn',              'Tecnocasa Tunisie',             'real_estate', 'TN', 'coming_soon', 0, 'daily',   6000,
   'Agency listings from the Tecnocasa network in Tunisia: sale and rent, area, rooms, price and location.',
   '{"id","transaction","property_type","area_m2","rooms","price_tnd","city","neighbourhood","agency_branch","url"}'),
  ('menzili',           'menzili.tn',                'Menzili',                       'real_estate', 'TN', 'coming_soon', 0, 'daily',   6000,
   'Tunisian property classifieds from menzili.tn: sale and rent with area, rooms, price and delegation.',
   '{"id","transaction","property_type","area_m2","rooms","price_tnd","governorate","delegation","published_on","url"}'),
  ('afariat',           'afariat.com',               'Afariat',                       'real_estate', 'TN', 'coming_soon', 0, 'daily',   6000,
   'Tunisian property and car classifieds from afariat.com, normalised to the same schema as the other Tunisian feeds.',
   '{"id","category","transaction","area_m2","rooms","price_tnd","governorate","delegation","published_on","url"}'),
  ('mytek',             'mytek.tn',                  'Mytek',                         'retail',      'TN', 'coming_soon', 0, 'daily',   7000,
   'Daily prices and stock status for the full mytek.tn catalogue (phones, laptops, TVs, appliances), with promotions and price history.',
   '{"sku","name","brand","category","price_tnd","old_price_tnd","discount_pct","in_stock","snapshot_date","url"}'),
  ('tunisianet',        'tunisianet.com.tn',         'Tunisianet',                    'retail',      'TN', 'coming_soon', 0, 'daily',   7000,
   'Daily prices and availability for the tunisianet.com.tn catalogue, matched to the same product schema as Mytek for price comparison.',
   '{"sku","name","brand","category","price_tnd","old_price_tnd","discount_pct","in_stock","snapshot_date","url"}')
ON CONFLICT DO NOTHING;

-- The existing Tayara car feed keeps its status and counts; only the short original seed
-- description is replaced, and only if nobody has changed it since.
UPDATE feed_catalog
   SET description = 'Used car listings from tayara.tn, Tunisia''s largest classifieds site: asking price in TND, governorate and delegation.',
       updated_at = now()
 WHERE feed_id = 'tayara' AND description = 'Tunisian classifieds — car listings.';
