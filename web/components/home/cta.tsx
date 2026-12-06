// End CTA band + footer (CLAUDE-PROMPT.md §4.9, reference 08-footer-b.html). All footer
// links/hrefs and the live CTA copy are unchanged; only markup/classes restyled. The live
// lead paragraph under the CTAs is dropped per the approved design (§4.1 note) — it has no
// data hook in this codebase, so nothing is left dangling. The copyright year is kept as
// the live literal "2026" (not computed) — §4.9 only asks to keep it computed if it
// already is, and it is not.
import { SiteFooter } from '@/components/home/footer';
import { ACTIVE_COUNT, TOTAL_RECORDS, formatCount } from '@/components/feeds/catalog-stats';

type CtaCopy = { label: string; title: string; primary: { href: string; label: string }; secondary: { href: string; label: string }; note: string };

const DEFAULT_COPY: CtaCopy = {
  label: `${ACTIVE_COUNT} live feeds · ${formatCount(TOTAL_RECORDS)} records`,
  title: 'Never think about getting your data again.',
  primary: { href: '/data-feeds', label: 'Browse data feeds' },
  secondary: { href: '/signup', label: 'Start free' },
  note: '$1.00 free credit on signup · No credit card required',
};

// The copy can be replaced per page (the French Tunisia page passes its own).
export function HomeCta({ copy = DEFAULT_COPY }: { copy?: CtaCopy } = {}) {
  return (
    <>
      <section className="cta-band" id="cta" aria-labelledby="cta-title">
        <img className="cta-art" src="/media/art/footer-1100.webp" srcSet="/media/art/footer-1100.webp 1100w, /media/art/footer-2000.webp 2000w" sizes="100vw" alt="" loading="lazy" aria-hidden="true" />
        <div className="cta-band-in">
          <span className="lab mono" data-total-records={TOTAL_RECORDS}>
            <i />
            {copy.label}
          </span>
          <h2 id="cta-title">{copy.title}</h2>
          <div className="ctas">
            <a className="vy-btn vy-btn--primary vy-btn--lg" href={copy.primary.href}>
              {copy.primary.label} <span className="ar">↗</span>
            </a>
            <a className="vy-btn vy-btn--secondary vy-btn--lg on-yellow" href={copy.secondary.href}>
              {copy.secondary.label}
            </a>
          </div>
          <p className="note mono">{copy.note}</p>
        </div>
      </section>

      <SiteFooter />
    </>
  );
}
