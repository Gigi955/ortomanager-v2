import { describe, expect, it } from 'vitest';
import type { GardenLayout, Harvest, Plant } from './db';
import {
  buildReplanted, copyLayoutToYear, endYearForConclusion, getPendingSeason, inferEndYear, inferLayoutYear,
  isLikelyPerennial, isPlantActiveOn, isPlantInYear, sameDayInYear, suggestedChoice,
} from './seasons';

const plant = (p: Partial<Plant> = {}): Plant => ({
  id: 1, name: 'Pomodoro', plantedDate: new Date(2026, 3, 10), numberOfPlants: 4, location: 'Aiuola',
  status: 'growing', wateringFrequency: 2, category: 'vegetables', ...p,
});

describe('isPlantInYear', () => {
  it('una pianta in campo compare dalla semina in poi', () => {
    expect([2025, 2026, 2027].map(y => isPlantInYear(plant(), y))).toEqual([false, true, true]);
  });
  it('una pianta conclusa si ferma al suo ultimo anno', () => {
    const aglio = plant({ plantedDate: new Date(2025, 9, 20), status: 'uprooted', endYear: 2026 });
    expect([2024, 2025, 2026, 2027].map(y => isPlantInYear(aglio, y))).toEqual([false, true, true, false]);
  });
});

describe('isPlantActiveOn', () => {
  it('esclude semine future ed estirpate, include il giorno stesso', () => {
    const day = new Date(2026, 3, 10, 7);
    expect(isPlantActiveOn(plant({ plantedDate: new Date(2026, 3, 10, 12) }), day)).toBe(true);
    expect(isPlantActiveOn(plant({ plantedDate: new Date(2026, 3, 11) }), day)).toBe(false);
    expect(isPlantActiveOn(plant({ status: 'uprooted' }), day)).toBe(false);
  });
});

describe('scelte iniziali', () => {
  it('riconosce le perenni senza confondere nomi simili', () => {
    expect(isLikelyPerennial(plant({ name: 'Rosmarino', category: 'herbs' }))).toBe(true);
    expect(isLikelyPerennial(plant({ name: 'Fragole', category: 'fruits' }))).toBe(true);
    expect(isLikelyPerennial(plant({ name: 'Peperone' }))).toBe(false);
    expect(isLikelyPerennial(plant({ name: 'Melone', category: 'fruits' }))).toBe(false);
  });
  it('propone Continua per le semine autunnali', () => {
    expect(suggestedChoice(plant({ name: 'Aglio', plantedDate: new Date(2026, 9, 15) }), 2027)).toBe('continue');
    expect(suggestedChoice(plant(), 2027)).toBe('conclude');
  });
});

describe('getPendingSeason', () => {
  it("da novembre propone l'anno dopo, poi solo se non avviata", () => {
    expect(getPendingSeason([plant()], undefined, new Date(2026, 11, 26))).toBe(2027);
    expect(getPendingSeason([plant()], 2027, new Date(2026, 11, 26))).toBeNull();
    expect(getPendingSeason([plant()], undefined, new Date(2027, 0, 5))).toBe(2027);
    expect(getPendingSeason([plant()], undefined, new Date(2026, 5, 1))).toBeNull();
  });
});

describe('ripianta e concludi', () => {
  it('sposta la data e non porta con sé foto e note', () => {
    const p = buildReplanted(plant({ notes: 'x', imageUrl: 'data:', lastWatered: new Date() }), 2027);
    expect(p.plantedDate).toEqual(new Date(2027, 3, 10));
    expect(p).not.toHaveProperty('id');
    expect(p).not.toHaveProperty('notes');
    expect(p).not.toHaveProperty('lastWatered');
  });
  it('gestisce il 29 febbraio', () => {
    expect(sameDayInYear(new Date(2028, 1, 29), 2029)).toEqual(new Date(2029, 1, 28));
  });
  it("conclude all'anno precedente", () => {
    expect(endYearForConclusion(plant({ plantedDate: new Date(2024, 1, 1) }), 2027)).toBe(2026);
  });
});

it('la planimetria copiata tiene le piante presenti, le etichette e i colori', () => {
  const source: GardenLayout = {
    id: 9, year: 2026, gridWidth: 4, gridHeight: 5,
    cells: [{ x: 0, y: 0, plantId: 1 }, { x: 1, y: 0, plantId: 2, color: '#fff' }, { x: 2, y: 0, plantId: 2 }],
  };
  const copy = copyLayoutToYear(source, 2027, [plant(), plant({ id: 2, status: 'uprooted', endYear: 2026 })]);
  expect(copy).toEqual({
    year: 2027, gridWidth: 4, gridHeight: 5,
    cells: [{ x: 0, y: 0, plantId: 1 }, { x: 1, y: 0, plantId: undefined, color: '#fff' }],
  });
});

it('ricava gli anni dai dati precedenti alle stagioni', () => {
  const old = plant({ plantedDate: new Date(2024, 3, 1), status: 'uprooted' });
  const harvests = [{ plantId: 1, date: new Date(2025, 6, 1), quantity: 1, unit: 'kg' }] as Harvest[];
  expect(inferEndYear(old, harvests, 2026)).toBe(2025);
  expect(inferLayoutYear([old], harvests, new Date(2026, 11, 26))).toBe(2026);
  expect(inferLayoutYear([old, plant()], harvests, new Date(2027, 0, 3))).toBe(2026);
  expect(inferLayoutYear([], [], new Date(2027, 0, 3))).toBe(2027);
});
