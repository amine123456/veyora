// Snapshot of the live feed catalog, rendered into the HTML so crawlers see it.
// feeds.js replaces it with the current catalog from /api/feeds on load.
export type LiveFeed = {
  feed_id: string; site_name: string; site_domain: string; vertical: string; country: string; record_count: number;
  frequency: string; description: string; sample_fields: string[];
  // Optional: defaults to an active feed; price is the catalogue base price in EUR per month.
  status?: 'active' | 'coming_soon'; price_eur?: number;
};

export const LIVE_FEEDS: LiveFeed[] = [
  {
    "feed_id": "mobilede",
    "site_name": "Mobile.de",
    "site_domain": "mobile.de",
    "vertical": "cars",
    "country": "DE",
    "record_count": 1313000,
    "frequency": "daily",
    "description": "Germany's largest car marketplace. 1.3M+ raw listings with original API fields.",
    "sample_fields": ["siteId", "p", "st", "shortTitle", "subTitle", "attr", "contact", "created", "modified", "makeId", "modelId", "numImages", "isNew"]
  },
  {
    "feed_id": "leboncoin",
    "site_name": "Leboncoin",
    "site_domain": "leboncoin.fr",
    "vertical": "cars",
    "country": "FR",
    "record_count": 801000,
    "frequency": "daily",
    "description": "France's largest classifieds platform. 800K+ car listings with raw listing data.",
    "sample_fields": ["list_id", "subject", "body", "price", "images", "attributes", "location", "owner", "has_phone", "url"]
  },
  {
    "feed_id": "milanuncios",
    "site_name": "Milanuncios",
    "site_domain": "milanuncios.com",
    "vertical": "cars",
    "country": "ES",
    "record_count": 403000,
    "frequency": "daily",
    "description": "Spain's top classifieds site. 400K+ car listings with raw API response fields.",
    "sample_fields": ["adId", "titulo", "cuerpo", "precio", "fotos", "km", "anno", "combustible", "provincia", "vendedor"]
  },
  {
    "feed_id": "lacentrale",
    "site_name": "La Centrale",
    "site_domain": "lacentrale.fr",
    "vertical": "cars",
    "country": "FR",
    "record_count": 386000,
    "frequency": "daily",
    "description": "France's leading used car portal. Raw API data with vehicle object, pricing, location and media.",
    "sample_fields": ["vehicle", "reference", "price", "location", "customerType", "picturesCount", "lastUpdate", "firstOnlineDate", "photoUrl", "score"]
  },
  {
    "feed_id": "coches",
    "site_name": "Coches.net",
    "site_domain": "coches.net",
    "vertical": "cars",
    "country": "ES",
    "record_count": 291000,
    "frequency": "daily",
    "description": "Spain's largest car marketplace. 290K+ listings with raw mobile API data.",
    "sample_fields": ["adId", "title", "price", "km", "year", "fuelType", "bodyType", "province", "sellerType", "photos"]
  },
  {
    "feed_id": "cargurus_uk",
    "site_name": "CarGurus UK",
    "site_domain": "cargurus.co.uk",
    "vertical": "cars",
    "country": "GB",
    "record_count": 237000,
    "frequency": "daily",
    "description": "UK car marketplace with deal ratings. 237K+ listings with raw web API fields.",
    "sample_fields": ["id", "listingTitle", "price", "mileage", "year", "fuelType", "dealRating", "dealScore", "sellerType", "photoUrls"]
  },
  {
    "feed_id": "zoomcar",
    "site_name": "Zoomcar",
    "site_domain": "zoomcar.fr",
    "vertical": "cars",
    "country": "FR",
    "record_count": 174000,
    "frequency": "daily",
    "description": "French car aggregator. Raw Algolia index records with detail page data.",
    "sample_fields": ["id", "vehicle_id", "slug", "cover", "published_at", "model_text", "version", "l_bmarque", "l_id_marque", "price", "is_pro", "vehicle_type"]
  },
  {
    "feed_id": "cargr",
    "site_name": "Car.gr",
    "site_domain": "car.gr",
    "vertical": "cars",
    "country": "GR",
    "record_count": 146000,
    "frequency": "daily",
    "description": "Greece's largest car marketplace. Raw listing data with pricing, geolocation and seller info.",
    "sample_fields": ["geolocation", "marketplace", "price_per_unit", "label", "states", "user", "photos", "attributes", "created_at"]
  },
  {
    "feed_id": "hasnalauto",
    "site_name": "Használtautó",
    "site_domain": "hasznaltauto.hu",
    "vertical": "cars",
    "country": "HU",
    "record_count": 118000,
    "frequency": "daily",
    "description": "Hungary's largest used car site. Raw Hungarian-language API records.",
    "sample_fields": ["seoH1", "vetelar", "kepekDb", "tagek", "talalatiInfoSor", "alvazszam", "szin", "km", "evjarat", "ar"]
  },
  {
    "feed_id": "olx_ro",
    "site_name": "OLX Romania",
    "site_domain": "olx.ro",
    "vertical": "cars",
    "country": "RO",
    "record_count": 117000,
    "frequency": "daily",
    "description": "Romania's top classifieds platform. Raw API data with params, contacts, map coordinates and photos.",
    "sample_fields": ["id", "url", "title", "last_refresh_time", "description", "params", "key_params", "user", "contact", "map", "location", "photos"]
  },
  {
    "feed_id": "donedeal",
    "site_name": "DoneDeal",
    "site_domain": "donedeal.ie",
    "vertical": "cars",
    "country": "IE",
    "record_count": 99000,
    "frequency": "daily",
    "description": "Ireland's top car marketplace. Raw search API data with dealer IDs, pricing, gallery and tags.",
    "sample_fields": ["id", "userId", "dealerId", "title", "section", "publishDate", "county", "countyTown", "friendlyUrl", "priceInfo", "gallery", "mileageInKm", "tags"]
  },
  {
    "feed_id": "tipcars",
    "site_name": "TipCars",
    "site_domain": "tipcars.com",
    "vertical": "cars",
    "country": "CZ",
    "record_count": 82713,
    "frequency": "daily",
    "description": "Czech used vehicle marketplace: 82K+ car, van, truck and motorcycle listings with price in CZK, brand, model, year, mileage, fuel, power, engine size and VIN.",
    "sample_fields": ["id", "url", "title", "description", "price", "currency", "brand", "model", "year", "mileage_km", "fuel", "vin", "power_kw", "engine_cc", "image_url", "specs", "listing_updated", "crawled_at"],
    "price_eur": 150
  },
  {
    "feed_id": "nettiauto",
    "site_name": "Nettiauto",
    "site_domain": "nettiauto.com",
    "vertical": "cars",
    "country": "FI",
    "record_count": 77000,
    "frequency": "daily",
    "description": "Finland's largest car marketplace. Raw JSON API records with full vehicle specs.",
    "sample_fields": ["id", "make", "model", "title", "category", "year", "price_eur", "mileage_km", "fuel_type", "seller", "status", "url", "crawled_at"]
  },
  {
    "feed_id": "sahibinden",
    "site_name": "Sahibinden",
    "site_domain": "sahibinden.com",
    "vertical": "cars",
    "country": "TR",
    "record_count": 61,
    "frequency": "daily",
    "description": "Turkey's largest classifieds platform. Raw mobile API listing data.",
    "sample_fields": ["id", "title", "url", "price", "location", "date", "image_url"]
  },
  {
    "feed_id": "gocar",
    "site_name": "Gocar.be",
    "site_domain": "gocar.be",
    "vertical": "cars",
    "country": "BE",
    "record_count": 48000,
    "frequency": "daily",
    "description": "Belgium's leading car marketplace. Raw listing API data with brand/model IDs and pricing.",
    "sample_fields": ["id", "vehicle_id", "slug", "cover", "published_at", "model_text", "version", "l_bmarque", "l_id_marque", "price", "is_pro", "vehicle_type"]
  },
  {
    "feed_id": "tayara",
    "site_name": "Tayara",
    "site_domain": "tayara.tn",
    "vertical": "cars",
    "country": "TN",
    "record_count": 6914,
    "frequency": "daily",
    "description": "Used car listings from tayara.tn, Tunisia's largest classifieds site: asking price in TND, governorate and delegation.",
    "sample_fields": ["id", "title", "description", "price_tnd", "images", "governorate", "delegation", "publisher_is_shop", "published_on", "sub_category", "url"],
    "price_eur": 80
  },
  {
    "feed_id": "aramisauto",
    "site_name": "Aramis Auto",
    "site_domain": "aramisauto.com",
    "vertical": "cars",
    "country": "FR",
    "record_count": 3000,
    "frequency": "daily",
    "description": "French online car dealer. Raw inventory data from Nuxt SSR pages.",
    "sample_fields": ["id", "title", "price", "mileage", "year", "fuel", "url", "make", "model", "version"]
  },
  {
    "feed_id": "quintoandar",
    "site_name": "QuintoAndar",
    "site_domain": "quintoandar.com.br",
    "vertical": "real_estate",
    "country": "BR",
    "record_count": 717000,
    "frequency": "daily",
    "description": "Brazil's largest rental platform. Raw Next.js SSR data across 99 cities — rent, sale and new units.",
    "sample_fields": ["id", "title", "price", "area", "rooms", "neighborhood", "city", "url"]
  },
  {
    "feed_id": "capterra",
    "site_name": "Capterra",
    "site_domain": "capterra.com",
    "vertical": "reviews",
    "country": "MULTI",
    "record_count": 1367,
    "frequency": "weekly",
    "description": "Software review site. Raw review data with ratings, pros/cons, reviewer demographics.",
    "sample_fields": ["product_id", "product_slug", "review_title", "date", "rating", "body", "pros", "cons", "reviewer_name", "job_title", "industry", "company_size", "usage_duration"]
  },
  {
    "feed_id": "getlatka",
    "site_name": "GetLatka",
    "site_domain": "getlatka.com",
    "vertical": "analytics",
    "country": "MULTI",
    "record_count": 36343,
    "frequency": "daily",
    "description": "SaaS company database: annual revenue, funding, valuation, team size, founding year, location and revenue history for 36K+ software companies.",
    "sample_fields": ["slug", "url", "name", "description", "website", "revenue_text", "revenue_usd", "funding_text", "funding_usd", "valuation_text", "valuation_usd", "founder", "team_size", "founded_year", "location", "history", "crawled_at"],
    "price_eur": 200
  },
  {
    "feed_id": "similarweb",
    "site_name": "SimilarWeb",
    "site_domain": "similarweb.com",
    "vertical": "analytics",
    "country": "MULTI",
    "record_count": 136,
    "frequency": "monthly",
    "description": "Monthly web traffic analytics for 136 automotive brand domains. Raw scraped metrics.",
    "sample_fields": ["domain", "country", "brand", "link", "source_date", "excel_visits", "excel_bounce_rate", "excel_pages_per_visit", "excel_visit_duration_s", "global_rank", "country_rank"]
  },
  // Tunisian market feeds (db/migrations/010_tunisia_feeds.sql). Coming soon until the
  // crawlers are wired; record counts stay at 0 rather than guessing.
  {
    "feed_id": "automobiletn", "site_name": "Automobile.tn (used cars)", "site_domain": "automobile.tn",
    "vertical": "cars", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 90,
    "description": "Used car listings from automobile.tn, Tunisia's most visited car site: make, model, version, year, mileage, fuel, gearbox, asking price in TND and governorate.",
    "sample_fields": ["id", "make", "model", "version", "year", "mileage_km", "fuel", "gearbox", "price_tnd", "governorate", "published_on", "url"]
  },
  {
    "feed_id": "automobiletn_neuf", "site_name": "Automobile.tn (new car prices)", "site_domain": "automobile.tn/neuf",
    "vertical": "cars", "country": "TN", "record_count": 0, "frequency": "monthly", "status": "coming_soon", "price_eur": 60,
    "description": "Official list prices of every new car sold in Tunisia, by brand, model and trim, with monthly price changes.",
    "sample_fields": ["brand", "model", "trim", "fuel", "power_cv", "gearbox", "list_price_tnd", "previous_price_tnd", "price_change_pct", "snapshot_month", "url"]
  },
  {
    "feed_id": "tayara_immo", "site_name": "Tayara (real estate)", "site_domain": "tayara.tn/immobilier",
    "vertical": "real_estate", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 80,
    "description": "Property for sale and rent from tayara.tn: type, area, rooms, asking price in TND, governorate and delegation. Seller contact details are removed.",
    "sample_fields": ["id", "transaction", "property_type", "area_m2", "rooms", "price_tnd", "price_per_m2_tnd", "governorate", "delegation", "published_on", "url"]
  },
  {
    "feed_id": "mubawab_tn", "site_name": "Mubawab Tunisie", "site_domain": "mubawab.tn",
    "vertical": "real_estate", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 90,
    "description": "Apartments, houses, villas and land for sale and rent from mubawab.tn, with price per m² by city and neighbourhood.",
    "sample_fields": ["id", "transaction", "property_type", "area_m2", "rooms", "bathrooms", "price_tnd", "price_per_m2_tnd", "city", "neighbourhood", "published_on", "url"]
  },
  {
    "feed_id": "tecnocasa_tn", "site_name": "Tecnocasa Tunisie", "site_domain": "tecnocasa.tn",
    "vertical": "real_estate", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 60,
    "description": "Agency listings from the Tecnocasa network in Tunisia: sale and rent, area, rooms, price and location.",
    "sample_fields": ["id", "transaction", "property_type", "area_m2", "rooms", "price_tnd", "city", "neighbourhood", "agency_branch", "url"]
  },
  {
    "feed_id": "menzili", "site_name": "Menzili", "site_domain": "menzili.tn",
    "vertical": "real_estate", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 60,
    "description": "Tunisian property classifieds from menzili.tn: sale and rent with area, rooms, price and delegation.",
    "sample_fields": ["id", "transaction", "property_type", "area_m2", "rooms", "price_tnd", "governorate", "delegation", "published_on", "url"]
  },
  {
    "feed_id": "afariat", "site_name": "Afariat", "site_domain": "afariat.com",
    "vertical": "real_estate", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 60,
    "description": "Tunisian property and car classifieds from afariat.com, normalised to the same schema as the other Tunisian feeds.",
    "sample_fields": ["id", "category", "transaction", "area_m2", "rooms", "price_tnd", "governorate", "delegation", "published_on", "url"]
  },
  {
    "feed_id": "tanitjobs", "site_name": "TanitJobs", "site_domain": "tanitjobs.com",
    "vertical": "jobs", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 80,
    "description": "Tunisian job listings from tanitjobs.com: job title, company, sector, contract type and location.",
    "sample_fields": ["id", "title", "company", "sector", "contract_type", "location", "published_on", "url"]
  },
  {
    "feed_id": "keejob", "site_name": "Keejob", "site_domain": "keejob.com",
    "vertical": "jobs", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 60,
    "description": "Tunisian job marketplace listings from keejob.com: job title, company, location and publication date.",
    "sample_fields": ["id", "title", "company", "location", "published_on", "url"]
  },
  {
    "feed_id": "emploitunisie", "site_name": "EmploiTunisie", "site_domain": "emploitunisie.com",
    "vertical": "jobs", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 50,
    "description": "Job ads from the emploitunisie.com employment portal: job title, company, location and publication date.",
    "sample_fields": ["id", "title", "company", "location", "published_on", "url"]
  },
  {
    "feed_id": "bvmt", "site_name": "Bourse de Tunis (BVMT)", "site_domain": "tunis-stockexchange.com",
    "vertical": "analytics", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 100,
    "description": "Tunisian stock exchange data: daily prices, volumes and indices for listed companies.",
    "sample_fields": ["market_resume", "indices", "referentiel_bourse", "participation_etr"]
  },
  {
    "feed_id": "mytek", "site_name": "Mytek", "site_domain": "mytek.tn",
    "vertical": "retail", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 70,
    "description": "Daily prices and stock status for the full mytek.tn catalogue (phones, laptops, TVs, appliances), with promotions and price history.",
    "sample_fields": ["sku", "name", "brand", "category", "price_tnd", "old_price_tnd", "discount_pct", "in_stock", "snapshot_date", "url"]
  },
  {
    "feed_id": "tunisianet", "site_name": "Tunisianet", "site_domain": "tunisianet.com.tn",
    "vertical": "retail", "country": "TN", "record_count": 0, "frequency": "daily", "status": "coming_soon", "price_eur": 70,
    "description": "Daily prices and availability for the tunisianet.com.tn catalogue, matched to the same product schema as Mytek for price comparison.",
    "sample_fields": ["sku", "name", "brand", "category", "price_tnd", "old_price_tnd", "discount_pct", "in_stock", "snapshot_date", "url"]
  }
];
