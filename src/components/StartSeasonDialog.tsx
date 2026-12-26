import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { db } from '@/lib/db';
import { isLikelyPerennial, plantsToReview, suggestedChoice, type SeasonChoice } from '@/lib/seasons';
import { startSeason } from '@/lib/seasonActions';
import { getPlantFamily } from '@/lib/rotation';
import { formatShortDate } from '@/lib/utils';
import { setSeasonYear } from '@/hooks/useSeasonYear';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

interface StartSeasonDialogProps {
  /** Anno da avviare; null = finestra chiusa */
  target: number | null;
  onClose: () => void;
  onStarted?: () => void;
}

const CHOICES: SeasonChoice[] = ['continue', 'conclude', 'replant'];

export default function StartSeasonDialog({ target, onClose, onStarted }: StartSeasonDialogProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.split('-')[0] || 'it';
  const allPlants = useLiveQuery(() => db.plants.toArray());
  const [overrides, setOverrides] = useState<Map<number, SeasonChoice>>(new Map());
  const [saving, setSaving] = useState(false);

  useEffect(() => { setOverrides(new Map()); }, [target]);

  const plants = useMemo(
    () => target === null ? [] : plantsToReview(allPlants ?? [], target).sort((a, b) => a.name.localeCompare(b.name, lang)),
    [allPlants, target, lang]
  );

  if (target === null) return null;

  const choices = new Map(plants.map(p => [p.id!, overrides.get(p.id!) ?? suggestedChoice(p, target)]));
  const count = (c: SeasonChoice) => [...choices.values()].filter(v => v === c).length;

  const handleStart = async () => {
    setSaving(true);
    try {
      await startSeason(target, choices);
      setSeasonYear(target);
      toast.success(t('seasons.started', { year: target }));
      onClose();
      onStarted?.();
    } catch (err) {
      console.error(err);
      toast.error(t('seasons.error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={o => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('seasons.start', { year: target })}</DialogTitle>
          <DialogDescription>{t('seasons.dialog_desc')}</DialogDescription>
        </DialogHeader>

        <dl className="text-xs text-gray-600 dark:text-gray-300 space-y-1">
          {CHOICES.map(c => (
            <div key={c}>
              <dt className="inline font-semibold">{t(`seasons.choice.${c}`)}: </dt>
              <dd className="inline">{t(`seasons.choice_desc.${c}`, { year: target })}</dd>
            </div>
          ))}
        </dl>

        <ul className="divide-y divide-gray-100 dark:divide-gray-700">
          {plants.map(p => {
            const choice = choices.get(p.id!)!;
            const rotationHint = choice === 'replant' && !isLikelyPerennial(p) && getPlantFamily(p.name) !== null;
            return (
              <li key={p.id} className="py-3 space-y-2">
                <div>
                  <p className="font-medium text-sm break-words dark:text-white">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.location} · {formatShortDate(p.plantedDate)}</p>
                </div>
                <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label={p.name}>
                  {CHOICES.map(c => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={choice === c}
                      onClick={() => setOverrides(prev => new Map(prev).set(p.id!, c))}
                      className={`min-h-10 px-1 rounded-lg border text-xs font-medium transition-colors ${
                        choice === c
                          ? 'bg-garden-leaf border-garden-leaf text-white'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
                      }`}
                    >
                      {t(`seasons.choice.${c}`)}
                    </button>
                  ))}
                </div>
                {rotationHint && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">{t('seasons.rotation_hint', { location: p.location })}</p>
                )}
              </li>
            );
          })}
        </ul>

        <p className="text-xs text-center text-muted-foreground">
          {t('seasons.summary', { continue: count('continue'), conclude: count('conclude'), replant: count('replant') })}
        </p>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>{t('common.cancel')}</Button>
          <Button onClick={handleStart} disabled={saving}>{t('seasons.start', { year: target })}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
