# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: data and pricing analysts (and the teams behind them) who need clean, structured web
data, such as car listings, real estate or marketplace records, delivered on a schedule without
running scrapers themselves. They are evaluating whether Veyora's feed is real, complete and
fresh enough to plug into their pipeline.

Secondary, for technical buyers:
- developers who call the Web Unlocker API (`POST /v1/unlock`) to fetch blocked pages;
- people running their own scrapers on the residential and mobile proxies.

## Product Purpose

Veyora turns the raw, blocked web into clean records. It runs the collection (proxies,
unblocking, CAPTCHAs, parsing) and hands over the result. Success is a feed buyer downloading a
free sample, trusting it, and subscribing, while developers can self-serve the lower-level tools.

## Positioning

"We deliver the data." Unlike tool vendors such as Bright Data or Oxylabs, Veyora's main
offer is done-for-you data feeds, with free samples and real record counts shown in public.
The customer never touches a scraper. The Web Unlocker and proxies are the do-it-yourself
tiers for those who want to build it themselves.

## Operating Context

- Three tiers, from most to least done for you: Data Feeds (from €100/month per feed),
  Web Unlocker ($0.20 per 1,000 requests), Residential Proxies ($29/month for 8 GB).
- Feeds are delivered by SFTP, S3, GCS, Snowflake or webhook, configured in the customer
  dashboard (`/account`).
- Signup gives $1.00 free credit with no credit card. Wallet top-ups are in USDT via
  NOWPayments.
- Live sources and record counts come from `web/components/feeds/live-feeds.ts`.

## Capabilities and Constraints

- The site is a Next.js static export (`web/out`) served by the Node server (`src/payments.js`)
  through a file allow-list, behind nginx. One runtime dependency on the server (`pg`).
- Motion stack already approved and installed: GSAP 3.15.1 + ScrollTrigger, Lenis 1.3.30,
  three.js 0.187.0 (all pinned).
- Free tools and services only; no paid services or libraries (stated by the owner earlier).
- Prices and promises already on the site stay exactly as written (stated by the owner earlier).
- Animations must stay smooth on mid-range phones, work at every screen size, and respect
  `prefers-reduced-motion`.

## Brand Commitments

- Name: Veyora. Logo mark: two curved blades, a large crescent and a smaller one nested in its
  lower left (`web/public/design/03-logo/`).
- The approved homepage art direction (2026-12-05): premium isometric 3D illustrations on a
  light warm-paper page, generated for Veyora (`web/public/media/art/`).
- The production server and service keep the legacy `proxora` names.

## Evidence on Hand

- Real feed catalogue with record counts (`live-feeds.ts`; about 5.06M records across the live
  feeds) and downloadable samples on `/data-feeds`.
- Generated Veyora art set: hero, proxies, unlocker, feeds, proof, Tunisia, footer, OG and spot
  illustrations (`web/public/media/art/`).
- None yet: customer testimonials, customer logos, case studies, press. Never invent them.

## Product Principles

1. Show the data, not the machinery: real records and samples beat claims about technology.
2. Proof over promises: every number on the page comes from the live catalogue.
3. One clear path for feed buyers; the technical tiers stay one click away, not in the way.
4. Fast and calm on every device: motion explains the product, it never blocks reading.

## Accessibility & Inclusion

Respect `prefers-reduced-motion` (show everything at rest, no pinning or scrubbing). Keep text
contrast at WCAG AA and keep all content readable without JavaScript.
