import type { MealItemEntry } from "@/db/schema";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export const MEAL_TYPES: Record<MealType, { label: string; emoji: string }> = {
  breakfast: { label: "Desayuno", emoji: "🥣" },
  lunch: { label: "Comida", emoji: "🍽️" },
  dinner: { label: "Cena", emoji: "🌙" },
  snack: { label: "Snack", emoji: "🍎" },
};

export function isMealType(v: unknown): v is MealType {
  return v === "breakfast" || v === "lunch" || v === "dinner" || v === "snack";
}

export function guessMealTypeByHour(hour: number): MealType {
  if (hour >= 5 && hour < 12) return "breakfast";
  if (hour >= 12 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 20) return "snack";
  return "dinner";
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function recalculateMealTotals(items: MealItemEntry[]): {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
} {
  let kcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  for (const it of items) {
    kcal += Number.isFinite(it.kcal) ? it.kcal : 0;
    proteinG += Number.isFinite(it.proteinG) ? it.proteinG : 0;
    carbsG += Number.isFinite(it.carbsG) ? it.carbsG : 0;
    fatG += Number.isFinite(it.fatG) ? it.fatG : 0;
  }
  return {
    kcal: Math.max(0, Math.round(kcal)),
    proteinG: Math.max(0, round1(proteinG)),
    carbsG: Math.max(0, round1(carbsG)),
    fatG: Math.max(0, round1(fatG)),
  };
}

export function scaleMealItems(items: MealItemEntry[], factor: number): MealItemEntry[] {
  const f = Number.isFinite(factor) && factor > 0 ? factor : 1;
  return items.map((it) => ({
    name: it.name,
    grams: Math.max(1, Math.round(it.grams * f)),
    kcal: Math.max(0, Math.round(it.kcal * f)),
    proteinG: Math.max(0, round1(it.proteinG * f)),
    carbsG: Math.max(0, round1(it.carbsG * f)),
    fatG: Math.max(0, round1(it.fatG * f)),
  }));
}

export function updateItemGrams(item: MealItemEntry, nextGrams: number): MealItemEntry {
  const g = Math.max(0, Math.round(nextGrams));
  if (item.grams <= 0) {
    return { ...item, grams: g };
  }
  const ratio = g / item.grams;
  return {
    name: item.name,
    grams: g,
    kcal: Math.max(0, Math.round(item.kcal * ratio)),
    proteinG: Math.max(0, round1(item.proteinG * ratio)),
    carbsG: Math.max(0, round1(item.carbsG * ratio)),
    fatG: Math.max(0, round1(item.fatG * ratio)),
  };
}

export function summarizeDailyMeals(
  meals: { kcal: number; proteinG: number; carbsG: number; fatG: number }[],
) {
  let kcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  for (const m of meals) {
    kcal += m.kcal;
    proteinG += m.proteinG;
    carbsG += m.carbsG;
    fatG += m.fatG;
  }
  return {
    count: meals.length,
    kcal: Math.round(kcal),
    proteinG: round1(proteinG),
    carbsG: round1(carbsG),
    fatG: round1(fatG),
  };
}
