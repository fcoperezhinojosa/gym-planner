import { baseDailyKcal, basalKcal } from "./energy";

export type GoalType = "fat_loss" | "muscle_gain" | "recomp" | "strength" | "maintenance" | "endurance";

export const GOAL_OPTIONS: Record<
  GoalType,
  { label: string; emoji: string; defaultRateKg: number; proteinPerKg: number; desc: string }
> = {
  fat_loss: {
    label: "Perder grasa",
    emoji: "🔥",
    defaultRateKg: -0.4,
    proteinPerKg: 2.0,
    desc: "Déficit calórico sostenible protegiendo tu masa muscular",
  },
  recomp: {
    label: "Recomposición",
    emoji: "⚖️",
    defaultRateKg: -0.1,
    proteinPerKg: 2.0,
    desc: "Bajar grasa poco a poco mientras ganas fuerza en el gimnasio",
  },
  muscle_gain: {
    label: "Ganar músculo",
    emoji: "💪",
    defaultRateKg: 0.25,
    proteinPerKg: 1.9,
    desc: "Ligero superávit para hipertrofia limpia sin acumular grasa extra",
  },
  strength: {
    label: "Fuerza máxima",
    emoji: "🏋️",
    defaultRateKg: 0.1,
    proteinPerKg: 1.9,
    desc: "Priorizar cargas altas, RIR controlado y buena recuperación",
  },
  maintenance: {
    label: "Mantenimiento",
    emoji: "🛡️",
    defaultRateKg: 0,
    proteinPerKg: 1.7,
    desc: "Mantener peso y rendimiento con energía equilibrada",
  },
  endurance: {
    label: "Resistencia y cardio",
    emoji: "🏃",
    defaultRateKg: 0,
    proteinPerKg: 1.7,
    desc: "Mejorar capacidad aeróbica combinada con fuerza funcional",
  },
};

export function isGoalType(v: unknown): v is GoalType {
  return typeof v === "string" && Object.hasOwn(GOAL_OPTIONS, v);
}

export type RirLevel = "easy" | "ideal" | "limit";

export const RIR_OPTIONS: {
  id: RirLevel;
  short: string;
  sub: string;
  activeCls: string;
}[] = [
  {
    id: "easy",
    short: "Sobrado",
    sub: "RIR 3+",
    activeCls: "border-mint-ink/30 bg-mint font-bold text-mint-ink",
  },
  {
    id: "ideal",
    short: "Bien",
    sub: "RIR 1–2",
    activeCls: "border-accent bg-accent-soft font-bold text-accent-ink",
  },
  {
    id: "limit",
    short: "Al fallo",
    sub: "RIR 0",
    activeCls: "border-warn/40 bg-warn-soft font-bold text-warn",
  },
];

export function isRirLevel(v: unknown): v is RirLevel {
  return v === "easy" || v === "ideal" || v === "limit";
}

export function rirLabel(v: string | null | undefined): string | null {
  if (!isRirLevel(v)) return null;
  const found = RIR_OPTIONS.find((o) => o.id === v)!;
  return `${found.short} (${found.sub})`;
}

export type UserGoalInput = {
  goalType: GoalType;
  targetWeightKg: number | null;
  weeklyRateKg: number;
  targetKcalMode: "auto" | "manual";
  targetDailyKcal: number | null;
  targetProteinG: number | null;
  targetCarbsG: number | null;
  targetFatG: number | null;
  targetCardioMinPerWeek: number;
  contextNotes: string | null;
};

export type ComputedTargets = {
  goalType: GoalType;
  goalLabel: string;
  bmrKcal: number;
  baseKcal: number;
  estimatedTdeeKcal: number;
  targetDailyKcal: number;
  dailyDeltaKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  cardioMinPerWeek: number;
};

export function computeNutritionTargets(p: {
  sex: string | null;
  age: number | null;
  heightCm: number | null;
  weightKg: number;
  avgExerciseKcalPerDay?: number;
  goal?: Partial<UserGoalInput> | null;
}): ComputedTargets {
  const goalType: GoalType = isGoalType(p.goal?.goalType) ? p.goal.goalType : "recomp";
  const meta = GOAL_OPTIONS[goalType];
  const bmr = basalKcal({
    sex: p.sex,
    age: p.age,
    heightCm: p.heightCm,
    weightKg: p.weightKg,
  });
  const baseKcal = baseDailyKcal(bmr.kcal);
  const exerciseKcal = Math.max(0, Math.round(p.avgExerciseKcalPerDay ?? 220));
  const estimatedTdeeKcal = baseKcal + exerciseKcal;

  const weeklyRateKg =
    typeof p.goal?.weeklyRateKg === "number" && Number.isFinite(p.goal.weeklyRateKg)
      ? p.goal.weeklyRateKg
      : meta.defaultRateKg;

  const autoDelta = Math.round((weeklyRateKg * 7700) / 7);
  const autoKcal = Math.max(1200, estimatedTdeeKcal + autoDelta);

  const targetDailyKcal =
    p.goal?.targetKcalMode === "manual" && p.goal.targetDailyKcal && p.goal.targetDailyKcal >= 1000
      ? Math.round(p.goal.targetDailyKcal)
      : autoKcal;

  const proteinG =
    p.goal?.targetProteinG && p.goal.targetProteinG >= 40
      ? Math.round(p.goal.targetProteinG)
      : Math.round(p.weightKg * meta.proteinPerKg);

  const fatG =
    p.goal?.targetFatG && p.goal.targetFatG >= 20
      ? Math.round(p.goal.targetFatG)
      : Math.max(35, Math.round(p.weightKg * 0.85));

  const remainingKcal = Math.max(160, targetDailyKcal - proteinG * 4 - fatG * 9);
  const carbsG =
    p.goal?.targetCarbsG && p.goal.targetCarbsG >= 20
      ? Math.round(p.goal.targetCarbsG)
      : Math.round(remainingKcal / 4);

  const cardioMinPerWeek =
    typeof p.goal?.targetCardioMinPerWeek === "number" && p.goal.targetCardioMinPerWeek >= 0
      ? Math.round(p.goal.targetCardioMinPerWeek)
      : 120;

  return {
    goalType,
    goalLabel: meta.label,
    bmrKcal: bmr.kcal,
    baseKcal,
    estimatedTdeeKcal,
    targetDailyKcal,
    dailyDeltaKcal: targetDailyKcal - estimatedTdeeKcal,
    proteinG,
    carbsG,
    fatG,
    cardioMinPerWeek,
  };
}
