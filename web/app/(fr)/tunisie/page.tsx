import { LegacyScripts } from '@/components/legacy-scripts';
import { TUNISIA_COPY } from '@/components/tunisia/copy';
import { tunisiaMetadata } from '@/components/tunisia/metadata';
import { TunisiaPage } from '@/components/tunisia/tunisia-page';

export const metadata = tunisiaMetadata(TUNISIA_COPY.fr);

export default function TunisiaFrenchPage() {
  return (
    <>
      <TunisiaPage t={TUNISIA_COPY.fr} />
      <LegacyScripts sources={['/nav.js']} />
    </>
  );
}
