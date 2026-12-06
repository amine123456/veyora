'use client';

// Proof: the real size of the catalogue (from components/feeds/live-feeds.ts), counted up beside
// the record-towers art when the section scrolls in. Reduced motion: final numbers, no movement.
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LIVE_FEEDS } from '@/components/feeds/live-feeds';

const live = LIVE_FEEDS.filter((f) => f.record_count > 0);
const TOTAL = live.reduce((sum, f) => sum + f.record_count, 0);
const TOP = [...live].sort((a, b) => b.record_count - a.record_count).slice(0, 5);
const nf = new Intl.NumberFormat('en');
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1e3)}K`);

export function HomeProof() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const counter = el.querySelector<HTMLElement>('[data-count]')!;
    const state = { n: 0 };
    const ctx = gsap.context(() => {
      gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 70%', once: true } })
        .to(state, { n: TOTAL, duration: 2.4, ease: 'power3.out', onUpdate: () => { counter.textContent = nf.format(Math.round(state.n)); } })
        .from('.pf-row', { x: -24, opacity: 0, duration: .8, stagger: .08, ease: 'expo.out' }, .3)
        .from('.pf-row i', { scaleX: 0, duration: 1.2, stagger: .08, ease: 'expo.out' }, .4);
      gsap.fromTo('.pf-art', { y: 60 }, { y: -60, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
      gsap.from('.pf-art', { scale: .92, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 75%', once: true } });
    }, el);
    counter.textContent = '0';
    return () => ctx.revert();
  }, []);

  const max = TOP[0]?.record_count || 1;
  return (
    <section className="pf" aria-labelledby="pf-title">
      <div className="pf-in vy-wrap">
        <div className="pf-copy">
          <span className="vy-label-chip">
            <span className="vy-label-chip__sq"><i /></span>
            <span className="vy-label-chip__txt">Proof, not promises</span>
          </span>
          <h2 id="pf-title" className="pf-big">
            <b data-count="">{nf.format(TOTAL)}</b>
            <span>records across {live.length} live feeds, ready to download as a sample today.</span>
          </h2>
          <ul className="pf-list mono">
            {TOP.map((f) => (
              <li className="pf-row" key={f.feed_id}>
                <span>{f.site_name}</span>
                <i style={{ width: `${(f.record_count / max) * 100}%` }} />
                <b>{short(f.record_count)}</b>
              </li>
            ))}
          </ul>
          <a className="vy-btn vy-btn--primary vy-btn--lg" href="/data-feeds">See every feed <span className="ar">↗</span></a>
        </div>
        <img className="pf-art" src="/media/art/proof-1100.webp" srcSet="/media/art/proof-1100.webp 1100w, /media/art/proof-2000.webp 2000w" sizes="(max-width: 900px) 100vw, 55vw" alt="" loading="lazy" aria-hidden="true" />
      </div>
    </section>
  );
}
