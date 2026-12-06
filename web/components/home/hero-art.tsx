'use client';

// Homepage hero: the Veyora gate turns the blocked web into records, and the live feeds board
// under it shows the real catalogue (components/feeds/catalog-stats.ts). On load the scene wipes in,
// the headline rises and the board's rows drop out of the gate one by one while their counts tick
// up once. Reduced motion or no JavaScript: everything is simply shown at rest.
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ACTIVE_FEEDS, ACTIVE_COUNT, TOTAL_RECORDS, formatCount } from '@/components/feeds/catalog-stats';

// Sources the sample explorer below can preview (ids match its tabs in sample.tsx).
const PREVIEWABLE = new Set(['mobilede', 'lacentrale', 'donedeal', 'zoomcar', 'nettiauto', 'aramisauto', 'similarweb']);
const BOARD = ACTIVE_FEEDS.slice(0, 6);
const VERTICAL: Record<string, string> = { cars: 'Cars', real_estate: 'Real estate', web_traffic: 'Web traffic', ecommerce: 'E-commerce' };
const label = (v: string) => VERTICAL[v] ?? v.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function HeroArt() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = root.current;
    if (!section) return;

    // "See sample" on a row opens that source in the sample explorer.
    const onPick = (e: Event) => {
      const id = (e.currentTarget as HTMLElement).dataset.pick;
      document.getElementById(`sample-tab-${id}`)?.click();
    };
    const picks = [...section.querySelectorAll<HTMLElement>('[data-pick]')];
    picks.forEach((a) => a.addEventListener('click', onPick));

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return () => picks.forEach((a) => a.removeEventListener('click', onPick));
    }
    section.classList.add('is-anim');
    const counts = [...section.querySelectorAll<HTMLElement>('[data-count]')];
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
      tl.fromTo('.ha-art', { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: 'expo.inOut', clearProps: 'clipPath' })
        .fromTo('.ha-art img', { scale: 1.08 }, { scale: 1, duration: 1.6 }, 0)
        .from('.ha-line > span', { yPercent: 110, duration: .9, stagger: .08 }, .1)
        .from('[data-ha-in]', { y: 16, opacity: 0, duration: .7, stagger: .06 }, .35)
        .from('.hb-head', { opacity: 0, duration: .5 }, .55)
        // the signature: each row leaves the gate and settles onto the board
        .from('.hb-row', { y: -28, opacity: 0, duration: .8, stagger: .07 }, .65);
      counts.forEach((el, i) => {
        const end = Number(el.dataset.count), state = { n: 0 };
        tl.to(state, { n: end, duration: 1.2, ease: 'power3.out', onUpdate: () => { el.textContent = formatCount(Math.round(state.n)); }, onComplete: () => { el.textContent = formatCount(Number(el.dataset.count)); } }, .7 + i * .07);
      });
    }, section);
    return () => { picks.forEach((a) => a.removeEventListener('click', onPick)); ctx.revert(); section.classList.remove('is-anim'); };
  }, []);

  return (
    <section className="ha" id="top" aria-labelledby="hero-title" ref={root}>
      <div className="ha-top vy-wrap">
        <div className="ha-copy">
          <h1 id="hero-title">
            <span className="ha-line"><span>Get the web data.</span></span>
            <span className="ha-line"><span><mark>Skip the scraping.</mark></span></span>
          </h1>
          <p className="ha-sub" data-ha-in="">Blocks, CAPTCHAs and broken pages go in. Clean, structured records come out, delivered to your pipeline every morning.</p>
          <div className="ha-ctas" data-ha-in="">
            <a className="vy-btn vy-btn--primary vy-btn--lg" href="#sample">See a sample record <span className="ar">↓</span></a>
            <a className="vy-btn vy-btn--secondary vy-btn--lg" href="/data-feeds">Browse data feeds</a>
          </div>
          <p className="ha-note mono" data-ha-in="">$1.00 free credit on signup · No credit card required</p>
        </div>
        <div className="ha-art" aria-hidden="true">
          <picture>
            <source media="(max-width: 767px)" srcSet="/media/art/hero-mobile-700.webp 700w, /media/art/hero-mobile-1100.webp 1100w" sizes="100vw" />
            <img src="/media/art/hero-2000.webp" srcSet="/media/art/hero-1100.webp 1100w, /media/art/hero-2000.webp 2000w" sizes="(max-width: 767px) 100vw, 60vw" alt="" fetchPriority="high" />
          </picture>
        </div>
      </div>

      <div className="hb vy-wrap">
        <div className="hb-board" role="region" aria-labelledby="hb-title">
          <div className="hb-head mono">
            <h2 id="hb-title"><i aria-hidden="true" />Live feeds</h2>
            <p data-total-records={TOTAL_RECORDS}>{formatCount(TOTAL_RECORDS)} records across {ACTIVE_COUNT} live feeds</p>
          </div>
          <table className="hb-table">
            <thead className="mono">
              <tr><th scope="col">Source</th><th scope="col">Country</th><th scope="col">Data</th><th scope="col" className="num">Records</th><th scope="col">Updates</th><th scope="col"><span className="sr-only">Sample</span></th></tr>
            </thead>
            <tbody>
              {BOARD.map((f) => (
                <tr className="hb-row" key={f.feed_id}>
                  <th scope="row"><b>{f.site_name}</b><span className="mono">{f.site_domain}</span></th>
                  <td className="mono">{f.country}</td>
                  <td>{label(f.vertical)}</td>
                  <td className="num mono"><b data-count={f.record_count} data-feed-count={f.feed_id}>{formatCount(f.record_count)}</b></td>
                  <td className="mono">{f.frequency}</td>
                  <td className="go">
                    {PREVIEWABLE.has(f.feed_id)
                      ? <a className="mono" href="#sample" data-pick={f.feed_id}>See sample <span aria-hidden="true">→</span></a>
                      : <a className="mono" href="/data-feeds">See feed <span aria-hidden="true">→</span></a>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <a className="hb-all mono" href="/data-feeds">All {ACTIVE_COUNT} live feeds <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </section>
  );
}
