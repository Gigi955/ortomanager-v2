import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { setSeasonYear, useSeasonRange, useSeasonYear } from '@/hooks/useSeasonYear';

/** Selettore dell'anno per le testate colorate delle pagine. */
export default function YearSelector() {
  const { t } = useTranslation();
  const year = useSeasonYear();
  const { min, max } = useSeasonRange();
  const currentYear = new Date().getFullYear();
  const hint = year < currentYear ? t('seasons.past') : year > currentYear ? t('seasons.next') : t('seasons.current');
  const btn = 'w-11 h-11 flex items-center justify-center rounded-xl hover:bg-white/20 transition-colors disabled:opacity-30 disabled:hover:bg-transparent';

  return (
    <div className="flex items-center justify-between rounded-xl bg-white/20 text-white">
      <button type="button" className={btn} disabled={year <= min} onClick={() => setSeasonYear(year - 1)} aria-label={t('seasons.prev_year')}>
        <ChevronLeft className="w-5 h-5" />
      </button>
      <div className="text-center leading-tight" aria-live="polite">
        <span className="font-bold text-lg">{year}</span>
        <span className="ml-2 text-xs text-green-50">{hint}</span>
      </div>
      <button type="button" className={btn} disabled={year >= max} onClick={() => setSeasonYear(year + 1)} aria-label={t('seasons.next_year')}>
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}
