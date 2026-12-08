import type { Metadata } from 'next';
import { DashboardShell } from '@/components/dashboard/shell';
import { TicketsSection } from '@/components/dashboard/sections';

export const metadata: Metadata = { title: 'Tickets | Veyora', robots: 'noindex' };

export default function TicketsPage() {
  return (
    <DashboardShell
      page="tickets"
      eyebrow="Support"
      title="Tickets"
      sub="Submit and track your support requests."
    >
      <TicketsSection />
    </DashboardShell>
  );
}
