import type { GardenCell, GardenLayout, Harvest, Plant } from './db';

// ── Stagioni (anni) ─────────────────────────────────────────────────────────
// Una pianta appartiene a tutti gli anni dalla semina fino a `endYear`.
// `endYear` è valorizzato solo per le piante estirpate/concluse: finché una
// pianta è in campo compare anche negli anni successivi (perenni, colture a
// cavallo d'anno, piante non ancora chiuse con "Inizia stagione").

export type SeasonChoice = 'continue' | 'conclude' | 'replant';

export function yearOf(date: Date | string | undefined | null): number | null {
  if (date == null) return null;
  const y = new Date(date).getFullYear();
  return isNaN(y) ? null : y;
}

export function isPlantInYear(plant: Plant, year: number): boolean {
  const start = yearOf(plant.plantedDate);
  if (start !== null && year < start) return false;
  if (plant.status !== 'uprooted') return true;
  const end = plant.endYear ?? start;
  return end === null || year <= end;
}

/** true se la semina/trapianto è in programma dopo il giorno indicato. */
export function isPlannedAfter(plant: Pick<Plant, 'plantedDate'>, at: Date = new Date()): boolean {
  const endOfDay = new Date(at);
  endOfDay.setHours(23, 59, 59, 999);
  return new Date(plant.plantedDate).getTime() > endOfDay.getTime();
}

/** Piante realmente in campo in un certo giorno: già piantate e non estirpate. */
export function isPlantActiveOn(plant: Pick<Plant, 'plantedDate' | 'status'>, at: Date = new Date()): boolean {
  return plant.status !== 'uprooted' && !isPlannedAfter(plant, at);
}

// Specie che restano in campo più anni, per proporre "Continua" come scelta iniziale.
const PERENNIAL_WORDS: Partial<Record<Plant['category'], string[]>> = {
  vegetables: ['asparago', 'asparagi', 'carciofo', 'carciofi', 'rabarbaro'],
  herbs: ['rosmarino', 'salvia', 'timo', 'origano', 'menta', 'lavanda', 'alloro', 'maggiorana', 'melissa', 'cipollina', 'santoreggia', 'dragoncello'],
  flowers: ['lavanda', 'rosa', 'rose', 'ortensia', 'ortensie', 'peonia', 'peonie', 'iris', 'geranio', 'gerani'],
};
const ANNUAL_FRUIT_WORDS = ['melone', 'meloni', 'anguria', 'angurie', 'cocomero', 'cocomeri'];

export function isLikelyPerennial(plant: Pick<Plant, 'name' | 'category'>): boolean {
  const words = plant.name.toLowerCase().split(/[^\p{L}]+/u);
  if (plant.category === 'trees') return true;
  if (plant.category === 'fruits') return !words.some(w => ANNUAL_FRUIT_WORDS.includes(w));
  return words.some(w => PERENNIAL_WORDS[plant.category]?.includes(w));
}

/** Piante su cui decidere quando si apre la stagione `target`. */
export function plantsToReview(plants: Plant[], target: number): Plant[] {
  return plants.filter(p => {
    const start = yearOf(p.plantedDate);
    return p.id != null && p.status !== 'uprooted' && (start === null || start < target);
  });
}

export function suggestedChoice(plant: Plant, target: number): SeasonChoice {
  if (isLikelyPerennial(plant)) return 'continue';
  // Semine autunnali (aglio, cipolle, fave…): si raccolgono l'anno dopo.
  const planted = new Date(plant.plantedDate);
  if (planted.getFullYear() === target - 1 && planted.getMonth() >= 8) return 'continue';
  return 'conclude';
}

/**
 * Stagione da proporre all'utente: da novembre l'anno successivo, altrimenti
 * quello in corso. null se è già stata avviata o non c'è nulla da rivedere.
 */
export function getPendingSeason(plants: Plant[], seasonStarted: number | undefined, now: Date = new Date()): number | null {
  const target = now.getFullYear() + (now.getMonth() >= 10 ? 1 : 0);
  if ((seasonStarted ?? 0) >= target) return null;
  return plantsToReview(plants, target).length > 0 ? target : null;
}

/** Stesso giorno e mese nell'anno indicato (29 febbraio → 28 se non bisestile). */
export function sameDayInYear(date: Date, year: number): Date {
  const d = new Date(date);
  const lastDay = new Date(year, d.getMonth() + 1, 0).getDate();
  return new Date(year, d.getMonth(), Math.min(d.getDate(), lastDay));
}

/** Nuova scheda per la stagione `target`: dati di base, senza foto, note e storico. */
export function buildReplanted(plant: Plant, target: number): Omit<Plant, 'id'> {
  return {
    plantTypeId: plant.plantTypeId,
    name: plant.name,
    scientificName: plant.scientificName,
    variety: plant.variety,
    plantedDate: sameDayInYear(plant.plantedDate, target),
    numberOfPlants: plant.numberOfPlants,
    location: plant.location,
    status: 'seedling',
    wateringFrequency: plant.wateringFrequency,
    category: plant.category,
    price: plant.price,
    waterAmount: plant.waterAmount,
    waterAutoSeasonal: plant.waterAutoSeasonal,
  };
}

/** Ultimo anno di una pianta conclusa all'apertura della stagione `target`. */
export function endYearForConclusion(plant: Plant, target: number): number {
  return Math.max(yearOf(plant.plantedDate) ?? target - 1, target - 1);
}

// ── Planimetrie ─────────────────────────────────────────────────────────────

/** Toglie dalle celle le piante non presenti, conservando etichette e colori. */
export function keepPlantsInCells(cells: GardenCell[], keep: (plantId: number) => boolean): GardenCell[] {
  return cells
    .map(c => (c.plantId != null && !keep(c.plantId) ? { ...c, plantId: undefined } : c))
    .filter(c => c.plantId != null || c.label || c.color);
}

export function latestLayoutBefore(layouts: GardenLayout[], year: number): GardenLayout | undefined {
  return layouts
    .filter(l => l.year != null && l.year < year)
    .sort((a, b) => b.year! - a.year!)[0];
}

export function copyLayoutToYear(source: GardenLayout, year: number, plants: Plant[]): Omit<GardenLayout, 'id'> {
  const present = new Set(plants.filter(p => isPlantInYear(p, year)).map(p => p.id));
  return {
    year,
    gridWidth: source.gridWidth,
    gridHeight: source.gridHeight,
    cells: keepPlantsInCells(source.cells ?? [], id => present.has(id)),
  };
}

/** Planimetria con più piante posizionate (per i traguardi). */
export function fullestLayout(layouts: GardenLayout[]): GardenLayout | undefined {
  const count = (l: GardenLayout) => (l.cells ?? []).filter(c => c.plantId).length;
  return layouts.filter(l => l.year != null).sort((a, b) => count(b) - count(a))[0];
}

// ── Dati creati prima delle stagioni ────────────────────────────────────────

/** Ultimo anno documentato di una pianta estirpata senza `endYear`. */
export function inferEndYear(plant: Plant, harvests: Harvest[], currentYear: number): number {
  const start = yearOf(plant.plantedDate) ?? currentYear;
  const years = [
    yearOf(plant.lastWatered),
    ...harvests.filter(h => h.plantId === plant.id).map(h => yearOf(h.date)),
  ].filter((y): y is number => y !== null && y <= currentYear);
  return Math.max(start, ...years);
}

/**
 * Anno da assegnare alla planimetria unica preesistente. Da marzo è quello in
 * corso; a gennaio e febbraio di norma descrive ancora l'ultimo anno coltivato.
 */
export function inferLayoutYear(plants: Plant[], harvests: Harvest[], asOf: Date): number {
  const currentYear = asOf.getFullYear();
  if (asOf.getMonth() >= 2) return currentYear;
  const years = [...plants.map(p => yearOf(p.plantedDate)), ...harvests.map(h => yearOf(h.date))]
    .filter((y): y is number => y !== null && y <= currentYear);
  return years.length ? Math.max(...years) : currentYear;
}
