import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SiteHead, SITE_ICONS } from '@/components/site-head';

// French pages (route group of their own so the document is <html lang="fr">).
export const metadata: Metadata = { ...SITE_ICONS };
export const viewport: Viewport = { themeColor: '#161615' };

export default function FrenchLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <SiteHead stylesheets={['/styles.css', '/feeds.css']} />
      <body>{children}</body>
    </html>
  );
}
