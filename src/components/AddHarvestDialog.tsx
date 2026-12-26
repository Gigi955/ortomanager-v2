import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { isPlantInYear } from '@/lib/seasons';
import { useTranslation } from 'react-i18next';
import { db } from '@/lib/db';
import { parseDateInput, toDateInputValue } from '@/lib/utils';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

interface AddHarvestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const HARVEST_UNITS = ['kg', 'g', 'pezzi', 'mazzi', 'litri', 'mazzetti', 'cassette'];

export default function AddHarvestDialog({ open, onOpenChange }: AddHarvestDialogProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.split('-')[0] || 'it';
  const plants = useLiveQuery(() => db.plants.toArray());
  const todayStr = toDateInputValue();
  const [plantId, setPlantId] = useState<string>('');
  const [quantityStr, setQuantityStr] = useState<string>('1');
  const [unit, setUnit] = useState('kg');
  const [priceStr, setPriceStr] = useState<string>('');
  const [date, setDate] = useState(todayStr);
  const [notes, setNotes] = useState('');

  // Solo le piante dell'anno della raccolta, più quella già scelta
  const harvestYear = parseDateInput(date)?.getFullYear() ?? new Date().getFullYear();
  const sortedPlants = useMemo(
    () => plants
      ?.filter(p => isPlantInYear(p, harvestYear) || String(p.id) === plantId)
      .sort((a, b) => a.name.localeCompare(b.name, lang)),
    [plants, lang, harvestYear, plantId]
  );

  const reset = () => {
    setPlantId('');
    setQuantityStr('1');
    setUnit('kg');
    setPriceStr('');
    setDate(todayStr);
    setNotes('');
  };

  const parsedQuantity = useMemo(() => {
    const n = parseFloat(quantityStr.replace(',', '.'));
    return isNaN(n) || n <= 0 ? null : n;
  }, [quantityStr]);

  const parsedPrice = useMemo(() => {
    const n = parseFloat(priceStr.replace(',', '.'));
    return isNaN(n) || n < 0 ? null : n;
  }, [priceStr]);

  const total = parsedQuantity !== null && parsedPrice !== null ? parsedQuantity * parsedPrice : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plantId) { toast.error('Seleziona una pianta'); return; }
    if (parsedQuantity === null) {
      toast.error('Inserisci una quantita valida (es: 1.5 oppure 500)');
      return;
    }
    if (parsedPrice === null || parsedPrice <= 0) {
      toast.error('Inserisci un prezzo unitario valido (es: 2.50)');
      return;
    }
    const parsedDate = parseDateInput(date);
    if (!parsedDate) { toast.error(t('common.invalid_date')); return; }
    try {
      await db.harvests.add({
        plantId: parseInt(plantId),
        quantity: parsedQuantity,
        unit,
        price: parsedPrice,
        date: parsedDate,
        notes: notes.trim() || undefined,
      });
      const plant = plants?.find(p => p.id === parseInt(plantId));
      toast.success(`Raccolta registrata: ${parsedQuantity} ${unit} di ${plant?.name || 'pianta'}`);
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error('Errore nel salvataggio');
      console.error(err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Registra Raccolta</DialogTitle>
          <DialogDescription>Aggiungi una nuova raccolta alle statistiche</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Pianta *</Label>
            <Select value={plantId} onValueChange={setPlantId}>
              <SelectTrigger><SelectValue placeholder="Seleziona pianta..." /></SelectTrigger>
              <SelectContent>
                {sortedPlants?.map(p => (
                  <SelectItem key={p.id} value={p.id!.toString()}>
                    {p.name}{p.variety ? ` (${p.variety})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="harvest-qty">Quantita *</Label>
              <Input
                id="harvest-qty"
                type="text"
                inputMode="decimal"
                placeholder="es: 1.5 oppure 500"
                value={quantityStr}
                onChange={e => setQuantityStr(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Unita *</Label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {HARVEST_UNITS.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="harvest-price">Prezzo unitario (€ / {unit}) *</Label>
            <Input
              id="harvest-price"
              type="text"
              inputMode="decimal"
              placeholder="es: 2.50"
              value={priceStr}
              onChange={e => setPriceStr(e.target.value)}
            />
            {total !== null && (
              <p className="text-sm font-medium text-garden-leaf">
                Totale: € {total.toFixed(2)}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="harvest-date">Data raccolta *</Label>
            <Input id="harvest-date" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="harvest-notes">Note</Label>
            <Textarea id="harvest-notes" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Qualita, osservazioni..." rows={2} />
          </div>

          <DialogFooter className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => { reset(); onOpenChange(false); }}>Annulla</Button>
            <Button type="submit">Registra raccolta</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
