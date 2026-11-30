import { LegacyScripts } from '@/components/legacy-scripts';
import { TUNISIA_COPY } from '@/components/tunisia/copy';
import { tunisiaMetadata } from '@/components/tunisia/metadata';
import { TunisiaPage } from '@/components/tunisia/tunisia-page';

export const metadata = tunisiaMetadata(TUNISIA_COPY.en);

export default function TunisiaEnglishPage() {
  return (
    <>
      <TunisiaPage t={TUNISIA_COPY.en} />
      <LegacyScripts sources={['/nav.js']} />
    </>
  );
}
