'use client';

// Footer sign-off: the giant Veyora wordmark scans in, line by line, in the site's engraved-stripe
// style as the footer scrolls into view. Without JS or with reduced motion it is simply shown.
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function FooterGate() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo('.fg-word', { '--scan': '0%' }, {
        '--scan': '100%', ease: 'none',
        scrollTrigger: { trigger: el, start: 'top 92%', end: 'bottom bottom', scrub: .8 },
      });
    }, el);
    // the page above changes height after load (pinned sections, images); re-measure when it does
    let last = document.documentElement.scrollHeight, timer = 0;
    const ro = new ResizeObserver(() => {
      const h = document.documentElement.scrollHeight;
      if (Math.abs(h - last) < 2) return;
      last = h; clearTimeout(timer);
      timer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
    });
    ro.observe(document.body);
    return () => { ro.disconnect(); clearTimeout(timer); ctx.revert(); };
  }, []);

  return (
    <div className="fg" ref={root} aria-hidden="true">
      <div className="fg-word" />
    </div>
  );
}
