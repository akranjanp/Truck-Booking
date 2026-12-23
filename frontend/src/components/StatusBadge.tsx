import { statusMeta } from '@/lib/api';
import type { Lang } from '@/lib/i18n';

export function StatusBadge({ status, lang = 'en' }: { status: string; lang?: Lang }) {
  const meta = statusMeta(status);
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap ${meta.color}`}>
      {lang === 'hi' ? meta.labelHi : meta.label}
    </span>
  );
}
