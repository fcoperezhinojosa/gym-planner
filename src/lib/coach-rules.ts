import type { ComputedTargets } from "./goals";
import { epley1RM } from "./stats";

export type ExerciseSessionSummary = {
  date: string;
  sessionId: number;
  topWeightKg: number;
  avgReps: number;
  setsCount: number;
  rirLevel: string | null;
  est1Rm: number;
};

export type ExerciseSignal = {
  exerciseId: string;
  exerciseName: string;
  muscle: string;
  kind: "ready_to_progress" | "high_fatigue" | "plateau";
  lastWeightKg: number;
  suggestedWeightKg: number | null;
  avgReps: number;
  sessionsAnalyzed: number;
  summary: string;
};

export type CoachActionPayload =
  | {
      type: "increase_routine_weight";
      routineId: number;
      routineName: string;
      exerciseId: string;
      exerciseName: string;
      currentWeightKg: number;
      nextWeightKg: number;
    }
  | {
      type: "add_plan_cardio";
      weekday: number;
      weekdayLabel: string;
      activityType: string;
      durationMin: number;
    }
  | {
      type: "update_daily_kcal_target";
      targetDailyKcal: number;
    };

export type CoachInsightCard = {
  id?: number;
  category: "overload" | "cardio" | "nutrition" | "protein" | "muscle_balance" | "recovery" | "plan";
  severity: "good" | "tip" | "warn";
  title: string;
  body: string;
  source: "deterministic" | "ai";
  action?: CoachActionPayload | null;
};

const SMALL_MUSCLES = new Set(["biceps", "triceps", "shoulders", "forearms", "calves", "abdominals", "neck"]);

export function recommendedStepKg(muscle: string, currentWeightKg: number): number {
  if (SMALL_MUSCLES.has(muscle) || currentWeightKg < 25) return 1.25;
  return 2.5;
}

export function detectExerciseSignals(
  historyByExercise: {
    exerciseId: string;
    exerciseName: string;
    muscle: string;
    sessions: ExerciseSessionSummary[];
  }[],
): ExerciseSignal[] {
  const signals: ExerciseSignal[] = [];

  for (const ex of historyByExercise) {
    const recent = ex.sessions.slice(-4);
    if (recent.length < 2) continue;
    const last = recent[recent.length - 1];
    const prev = recent[recent.length - 2];
    if (last.topWeightKg <= 0) continue;

    const step = recommendedStepKg(ex.muscle, last.topWeightKg);
    const nextWeight = Math.round((last.topWeightKg + step) * 100) / 100;

    // 1. Sobrado (RIR 3+) en las 2 últimas sesiones → candidato claro a subir peso
    if (last.rirLevel === "easy" && prev.rirLevel === "easy") {
      signals.push({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        muscle: ex.muscle,
        kind: "ready_to_progress",
        lastWeightKg: last.topWeightKg,
        suggestedWeightKg: nextWeight,
        avgReps: last.avgReps,
        sessionsAnalyzed: recent.length,
        summary: `Llevas 2 sesiones marcando Sobrado (RIR 3+) con ${last.topWeightKg} kg × ${last.avgReps} reps. Puedes subir a ${nextWeight} kg.`,
      });
      continue;
    }

    // 2. Tres sesiones seguidas clavando peso y ≥10 reps sin ir al límite
    if (recent.length >= 3) {
      const last3 = recent.slice(-3);
      const sameWeight = last3.every((s) => Math.abs(s.topWeightKg - last.topWeightKg) < 0.1);
      const solidReps = last3.every((s) => s.avgReps >= 10 && s.rirLevel !== "limit");
      if (sameWeight && solidReps && last.rirLevel === "easy") {
        signals.push({
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          muscle: ex.muscle,
          kind: "ready_to_progress",
          lastWeightKg: last.topWeightKg,
          suggestedWeightKg: nextWeight,
          avgReps: last.avgReps,
          sessionsAnalyzed: recent.length,
          summary: `Has consolidado ${last.topWeightKg} kg × ${last.avgReps} reps con margen. Prueba ${nextWeight} kg la próxima sesión.`,
        });
        continue;
      }
    }

    // 3. Al fallo (RIR 0) sostenido con estancamiento o caída de 1RM
    if (last.rirLevel === "limit" && prev.rirLevel === "limit" && last.est1Rm <= prev.est1Rm) {
      signals.push({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        muscle: ex.muscle,
        kind: "high_fatigue",
        lastWeightKg: last.topWeightKg,
        suggestedWeightKg: null,
        avgReps: last.avgReps,
        sessionsAnalyzed: recent.length,
        summary: `Acumulas 2 sesiones al fallo (RIR 0) en ${ex.exerciseName} sin mejorar marca. Deja 1–2 reps en recámara la próxima vez para recuperar.`,
      });
      continue;
    }

    // 4. Estancamiento de 3+ sesiones con mismo peso y mismas reps
    if (recent.length >= 3) {
      const last3 = recent.slice(-3);
      const flat = last3.every(
        (s) => Math.abs(s.topWeightKg - last.topWeightKg) < 0.1 && Math.abs(s.avgReps - last.avgReps) <= 0.5,
      );
      if (flat) {
        signals.push({
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          muscle: ex.muscle,
          kind: "plateau",
          lastWeightKg: last.topWeightKg,
          suggestedWeightKg: nextWeight,
          avgReps: last.avgReps,
          sessionsAnalyzed: recent.length,
          summary: `Llevas 3 sesiones seguidas en ${last.topWeightKg} kg × ${last.avgReps} reps. Prueba subir +1 rep o pasar a ${nextWeight} kg.`,
        });
      }
    }
  }

  return signals;
}

export function groupSetsIntoExerciseSessions(
  sets: {
    date: string;
    sessionId: number;
    exerciseId: string;
    exerciseName: string;
    muscle: string;
    reps: number;
    weightKg: number;
    rirLevel: string | null;
  }[],
) {
  const byEx = new Map<
    string,
    {
      exerciseId: string;
      exerciseName: string;
      muscle: string;
      bySession: Map<number, { date: string; sessionId: number; weights: number[]; reps: number[]; rirLevel: string | null }>;
    }
  >();

  for (const row of sets) {
    let ex = byEx.get(row.exerciseId);
    if (!ex) {
      ex = { exerciseId: row.exerciseId, exerciseName: row.exerciseName, muscle: row.muscle, bySession: new Map() };
      byEx.set(row.exerciseId, ex);
    }
    let ses = ex.bySession.get(row.sessionId);
    if (!ses) {
      ses = { date: row.date, sessionId: row.sessionId, weights: [], reps: [], rirLevel: row.rirLevel };
      ex.bySession.set(row.sessionId, ses);
    }
    ses.weights.push(row.weightKg);
    ses.reps.push(row.reps);
  }

  return [...byEx.values()].map((ex) => {
    const sessions: ExerciseSessionSummary[] = [...ex.bySession.values()]
      .sort((a, b) => a.date.localeCompare(b.date) || a.sessionId - b.sessionId)
      .map((s) => {
        const topWeightKg = Math.max(0, ...s.weights);
        const avgReps = Math.round(s.reps.reduce((a, b) => a + b, 0) / Math.max(1, s.reps.length));
        const bestRm = Math.max(0, ...s.weights.map((w, idx) => epley1RM(w, s.reps[idx])));
        return {
          date: s.date,
          sessionId: s.sessionId,
          topWeightKg,
          avgReps,
          setsCount: s.weights.length,
          rirLevel: s.rirLevel,
          est1Rm: bestRm,
        };
      });
    return {
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      muscle: ex.muscle,
      sessions,
    };
  });
}

/**
 * Medias de kcal y balance de los días anteriores a hoy con comida apuntada.
 * Hoy no cuenta: con solo el desayuno registrado parecería un déficit enorme.
 */
export function averagePastIntake(
  days: { date: string; intake: number | null; gym: number; other: number }[],
  today: string,
  baseKcal: number,
): { avgIntake: number | null; avgBalance: number | null } {
  const known = days.filter((d) => d.date < today && d.intake !== null);
  if (!known.length) return { avgIntake: null, avgBalance: null };
  const intake = known.reduce((a, d) => a + (d.intake ?? 0), 0);
  const spent = known.reduce((a, d) => a + baseKcal + d.gym + d.other, 0);
  return {
    avgIntake: Math.round(intake / known.length),
    avgBalance: Math.round((intake - spent) / known.length),
  };
}

export function buildDeterministicInsights(p: {
  targets: ComputedTargets;
  cardioMinThisWeek: number;
  avgCardioMin4w: number;
  avgProtein7d: number | null;
  proteinDays7d: number;
  avgDailyBalance7d: number | null;
  exerciseSignals: ExerciseSignal[];
  routineMatchForExercise?: (exerciseId: string) => { routineId: number; routineName: string; currentWeightKg: number } | null;
  suggestedCardioWeekday?: { weekday: number; weekdayLabel: string } | null;
}): CoachInsightCard[] {
  const cards: CoachInsightCard[] = [];

  // 1. Oportunidad de subida de carga (RIR 3+ / progresión)
  const prog = p.exerciseSignals.find((s) => s.kind === "ready_to_progress" && s.suggestedWeightKg !== null);
  if (prog && prog.suggestedWeightKg !== null) {
    const match = p.routineMatchForExercise?.(prog.exerciseId) ?? null;
    cards.push({
      category: "overload",
      severity: "good",
      title: `Listo para subir peso en ${prog.exerciseName}`,
      body: prog.summary,
      source: "deterministic",
      action: match
        ? {
            type: "increase_routine_weight",
            routineId: match.routineId,
            routineName: match.routineName,
            exerciseId: prog.exerciseId,
            exerciseName: prog.exerciseName,
            currentWeightKg: prog.lastWeightKg,
            nextWeightKg: prog.suggestedWeightKg,
          }
        : null,
    });
  }

  // 2. Alerta de poco cardio frente a meta
  if (p.targets.cardioMinPerWeek >= 60 && p.avgCardioMin4w < p.targets.cardioMinPerWeek * 0.6 && p.cardioMinThisWeek < p.targets.cardioMinPerWeek * 0.6) {
    cards.push({
      category: "cardio",
      severity: "warn",
      title: "Haces menos cardio de tu objetivo",
      body: `Esta semana llevas ${p.cardioMinThisWeek} min de cardio (media ${Math.round(p.avgCardioMin4w)} min/sem) frente a tu meta de ${p.targets.cardioMinPerWeek} min/sem.`,
      source: "deterministic",
      action: p.suggestedCardioWeekday
        ? {
            type: "add_plan_cardio",
            weekday: p.suggestedCardioWeekday.weekday,
            weekdayLabel: p.suggestedCardioWeekday.weekdayLabel,
            activityType: "walking",
            durationMin: 30,
          }
        : null,
    });
  }

  // 3. Déficit de proteína semanal
  if (p.avgProtein7d !== null && p.proteinDays7d >= 2 && p.avgProtein7d < p.targets.proteinG * 0.82) {
    cards.push({
      category: "protein",
      severity: "warn",
      title: `Te falta proteína (${Math.round(p.avgProtein7d)} / ${p.targets.proteinG} g)`,
      body: `En tus últimos ${p.proteinDays7d} días registrados promedias ${Math.round(p.avgProtein7d)} g de proteína. Subir a ~${p.targets.proteinG} g mejorará tu recuperación y saciedad.`,
      source: "deterministic",
    });
  }

  // 4. Desajuste de balance calórico según objetivo
  if (p.avgDailyBalance7d !== null) {
    const b = Math.round(p.avgDailyBalance7d);
    if (p.targets.goalType === "fat_loss" && b > -100) {
      cards.push({
        category: "nutrition",
        severity: "tip",
        title: "Aún no estás en déficit calórico claro",
        body: `Tu balance reciente es de ${b > 0 ? `+${b}` : b} kcal/día, y tu objetivo es perder grasa. Apunta a unas ${p.targets.targetDailyKcal.toLocaleString("es-ES")} kcal/día.`,
        source: "deterministic",
      });
    } else if (p.targets.goalType === "muscle_gain" && b < -150) {
      cards.push({
        category: "nutrition",
        severity: "warn",
        title: "Estás en déficit buscando ganar músculo",
        body: `Promedias ${b} kcal/día. Para progresar cargas y hipertrofia conviene acercarte a ${p.targets.targetDailyKcal.toLocaleString("es-ES")} kcal/día.`,
        source: "deterministic",
      });
    }
  }

  // 5. Fatiga alta por RIR 0
  const fatigue = p.exerciseSignals.find((s) => s.kind === "high_fatigue");
  if (fatigue) {
    cards.push({
      category: "recovery",
      severity: "warn",
      title: `Vigila la fatiga en ${fatigue.exerciseName}`,
      body: fatigue.summary,
      source: "deterministic",
    });
  }

  return cards.slice(0, 4);
}
