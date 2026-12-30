import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import type { CurrentUser } from "./auth";
import { cacheTags } from "./cache-tags";
import {
  averagePastIntake,
  buildDeterministicInsights,
  detectExerciseSignals,
  groupSetsIntoExerciseSessions,
  type CoachActionPayload,
  type CoachInsightCard,
  type ExerciseSignal,
} from "./coach-rules";
import { completedSetsInRange, getActivePlan, getCalendarAndEnergy, getUserGoals, listBodyWeightLogs, listMealsInRange } from "./data";
import { addDays, startOfWeek, todayISO } from "./dates";
import { computeNutritionTargets, isGoalType, type ComputedTargets } from "./goals";
import { formatHealthHistoryForCoach } from "./health-history";
import { getHealthHistoryBundle } from "./health-history-db";
import { CARDIO_TYPES } from "./kcal";
import { MUSCLE_GROUPS, muscleGroup, WEEKDAYS, type MuscleGroup } from "./labels";
import { WELLBEING_STATUSES, WELLBEING_TAGS } from "./wellbeing";

export type AthleteSnapshot = {
  today: string;
  targets: ComputedTargets;
  goalNotes: string | null;
  weightTrend: { currentKg: number; delta14dKg: number | null; logsCount: number };
  training: {
    doneThisWeek: number;
    plannedThisWeek: number;
    cardioMinThisWeek: number;
    avgCardioMin4w: number;
    weeklySetsByGroup: Record<string, number>;
    exerciseSignals: ExerciseSignal[];
  };
  nutrition: {
    todayKcal: number;
    todayProteinG: number;
    avgIntake7d: number | null;
    avgDailyBalance7d: number | null;
    avgProtein7d: number | null;
    proteinDays7d: number;
  };
  routinesSummary: {
    id: number;
    name: string;
    exercises: { exerciseId: string; name: string; topWeightKg: number; reps: number }[];
  }[];
  activePlanSummary: {
    id: number;
    name: string;
    days: { weekday: number; label: string; kind: string; routineName: string | null; extraActivities: string[] }[];
  } | null;
  deterministicInsights: CoachInsightCard[];
  promptContext: string;
};

const CARDIO_SET = new Set<string>(CARDIO_TYPES);

/** Rutinas con el peso máximo y las reps de cada ejercicio, para que el Coach proponga subidas reales. */
async function listRoutinesSummary(userId: number): Promise<AthleteSnapshot["routinesSummary"]> {
  "use cache: remote";
  cacheLife("days");
  cacheTag(cacheTags.routines(userId));
  const db = await getDb();
  const [routines, exRows, sets] = await Promise.all([
    db.select({ id: s.routines.id, name: s.routines.name }).from(s.routines).where(eq(s.routines.userId, userId)).orderBy(asc(s.routines.id)),
    db
      .select({
        routineId: s.routineExercises.routineId,
        reId: s.routineExercises.id,
        exerciseId: s.routineExercises.exerciseId,
        nameEs: s.exercises.nameEs,
        name: s.exercises.name,
      })
      .from(s.routineExercises)
      .innerJoin(s.routines, eq(s.routines.id, s.routineExercises.routineId))
      .innerJoin(s.exercises, eq(s.exercises.id, s.routineExercises.exerciseId))
      .where(eq(s.routines.userId, userId))
      .orderBy(asc(s.routineExercises.position)),
    db
      .select({
        reId: s.routineSets.routineExerciseId,
        reps: s.routineSets.reps,
        weightKg: s.routineSets.weightKg,
      })
      .from(s.routineSets)
      .innerJoin(s.routineExercises, eq(s.routineExercises.id, s.routineSets.routineExerciseId))
      .innerJoin(s.routines, eq(s.routines.id, s.routineExercises.routineId))
      .where(eq(s.routines.userId, userId))
      .orderBy(asc(s.routineSets.position)),
  ]);
  const setsByRe = new Map<number, typeof sets>();
  for (const st of sets) {
    const arr = setsByRe.get(st.reId);
    if (arr) arr.push(st);
    else setsByRe.set(st.reId, [st]);
  }
  return routines.map((r) => ({
    id: r.id,
    name: r.name,
    exercises: exRows
      .filter((x) => x.routineId === r.id)
      .map((x) => {
        const own = setsByRe.get(x.reId) ?? [];
        return {
          exerciseId: x.exerciseId,
          name: x.nameEs ?? x.name,
          topWeightKg: Math.max(0, ...own.map((st) => st.weightKg)),
          reps: own[0]?.reps ?? 10,
        };
      }),
  }));
}

/** `today`: fecha local del usuario; las páginas la pasan ya resuelta con `getToday()`. */
export async function buildAthleteSnapshot(
  user: CurrentUser,
  today: string = todayISO(new Date(), user.reminderTimeZone),
): Promise<AthleteSnapshot> {
  const thisWeek = startOfWeek(today);
  const fourWeeksAgo = addDays(thisWeek, -21);
  const sixWeeksAgo = addDays(today, -41);
  // Hoy y los 7 días completos anteriores, que son los que cuentan para las medias.
  const sevenDaysAgo = addDays(today, -7);

  const [goalRow, weightLogs, calEnergy, sets6w, meals7d, activePlan, routinesSummary, healthBundle] = await Promise.all([
    getUserGoals(user.id),
    listBodyWeightLogs(user.id, 14),
    getCalendarAndEnergy(user.id, fourWeeksAgo, 28, sevenDaysAgo, 8),
    completedSetsInRange(user.id, sixWeeksAgo, today),
    listMealsInRange(user.id, sevenDaysAgo, today),
    getActivePlan(user.id),
    listRoutinesSummary(user.id),
    getHealthHistoryBundle(user.id),
  ]);

  const avgExerciseKcal =
    calEnergy.energy.length > 0
      ? calEnergy.energy.reduce((a, d) => a + d.gym + d.other, 0) / calEnergy.energy.length
      : 220;

  const age = user.birthYear ? Number(today.slice(0, 4)) - user.birthYear : null;
  const targets = computeNutritionTargets({
    sex: user.sex,
    age,
    heightCm: user.heightCm,
    weightKg: user.bodyWeightKg,
    avgExerciseKcalPerDay: avgExerciseKcal,
    goal: goalRow
      ? {
          ...goalRow,
          goalType: isGoalType(goalRow.goalType) ? goalRow.goalType : "recomp",
        }
      : null,
  });

  // Tendencia de peso
  const currentKg = weightLogs[weightLogs.length - 1]?.weightKg ?? user.bodyWeightKg;
  const delta14dKg =
    weightLogs.length >= 2 ? Math.round((currentKg - weightLogs[0].weightKg) * 10) / 10 : null;

  // Cardio
  const cardioFiltered = calEnergy.calendar
    .filter((d) => d.date <= today)
    .flatMap((d) => d.activities.filter((a) => CARDIO_SET.has(a.type)).map((a) => ({ date: d.date, durationMin: a.durationMin })));
  const cardioMinThisWeek = cardioFiltered
    .filter((a) => a.date >= thisWeek)
    .reduce((acc, a) => acc + a.durationMin, 0);
  const avgCardioMin4w = Math.round(cardioFiltered.reduce((acc, a) => acc + a.durationMin, 0) / 4);

  // Cumplimiento esta semana
  const thisWeekDays = calEnergy.calendar.filter((d) => d.date >= thisWeek && d.date <= addDays(thisWeek, 6));
  const plannedThisWeek = thisWeekDays.filter((d) => d.planned.kind !== "rest").length;
  const doneThisWeek = thisWeekDays.filter((d) => d.sessions.some((x) => x.finished) || d.activities.length > 0).length;

  // Series por grupo muscular (media semanal últimas 4 semanas)
  const weeklySetsByGroup: Record<string, number> = {};
  for (const g of Object.keys(MUSCLE_GROUPS) as MuscleGroup[]) weeklySetsByGroup[MUSCLE_GROUPS[g].label] = 0;
  for (const st of sets6w) {
    if (st.date >= fourWeeksAgo) {
      const label = MUSCLE_GROUPS[muscleGroup(st.muscle)].label;
      weeklySetsByGroup[label] = Math.round(((weeklySetsByGroup[label] ?? 0) + 0.25) * 10) / 10;
    }
  }

  // Señales de progresión y RIR
  const groupedExercises = groupSetsIntoExerciseSessions(sets6w);
  const exerciseSignals = detectExerciseSignals(groupedExercises);

  // Nutrición últimos 7 días
  const energy7d = calEnergy.energy;
  const { avgIntake: avgIntake7d, avgBalance: avgDailyBalance7d } = averagePastIntake(energy7d, today, targets.baseKcal);

  const proteinByDate = new Map<string, number>();
  for (const m of meals7d) {
    if (m.date >= today) continue;
    proteinByDate.set(m.date, (proteinByDate.get(m.date) ?? 0) + m.proteinG);
  }
  const proteinValues = [...proteinByDate.values()];
  const avgProtein7d = proteinValues.length
    ? Math.round(proteinValues.reduce((a, b) => a + b, 0) / proteinValues.length)
    : null;

  const todayMeals = meals7d.filter((m) => m.date === today);
  const todayKcal = todayMeals.reduce((a, m) => a + m.kcal, 0) || (energy7d.find((d) => d.date === today)?.intake ?? 0);
  const todayProteinG = Math.round(todayMeals.reduce((a, m) => a + m.proteinG, 0) * 10) / 10;

  // Resumen del plan activo
  const routineNameMap = new Map(routinesSummary.map((r) => [r.id, r.name]));
  const activePlanSummary = activePlan
    ? {
        id: activePlan.id,
        name: activePlan.name,
        days: Array.from({ length: 7 }, (_, i) => {
          const wd = i + 1;
          const cell = activePlan.days.find((d) => d.weekIndex === 0 && d.weekday === wd);
          return {
            weekday: wd,
            label: WEEKDAYS[i],
            kind: cell?.kind ?? "rest",
            routineName: cell?.routineId ? routineNameMap.get(cell.routineId) ?? null : null,
            extraActivities: cell?.extraActivities ?? [],
          };
        }),
      }
    : null;

  // Día sugerido para añadir cardio si falta
  const suggestedCardioDay = activePlanSummary?.days.find(
    (d) => d.kind === "rest" || (d.kind === "workout" && d.extraActivities.length === 0),
  );

  const deterministicInsights = buildDeterministicInsights({
    targets,
    cardioMinThisWeek,
    avgCardioMin4w,
    avgProtein7d,
    proteinDays7d: proteinValues.length,
    avgDailyBalance7d,
    exerciseSignals,
    routineMatchForExercise: (exerciseId) => {
      for (const r of routinesSummary) {
        const found = r.exercises.find((e) => e.exerciseId === exerciseId);
        if (found) return { routineId: r.id, routineName: r.name, currentWeightKg: found.topWeightKg };
      }
      return null;
    },
    suggestedCardioWeekday: suggestedCardioDay
      ? { weekday: suggestedCardioDay.weekday, weekdayLabel: suggestedCardioDay.label }
      : null,
  });

  const healthContext = formatHealthHistoryForCoach(healthBundle);

  const fourteenDaysAgo = addDays(today, -13);
  const recentWellbeing = calEnergy.calendar
    .filter((d) => d.date >= fourteenDaysAgo && d.date <= today && d.wellbeingLog)
    .map((d) => {
      const wb = d.wellbeingLog!;
      const statusLabel = WELLBEING_STATUSES[wb.status]?.shortLabel ?? wb.status;
      const tags = wb.tags
        .map((t) => WELLBEING_TAGS[t as keyof typeof WELLBEING_TAGS]?.shortLabel ?? t)
        .slice(0, 4);
      const parts = [
        `${d.date}: ${statusLabel}`,
        wb.energy ? `energía ${wb.energy}/5` : "",
        tags.length ? `[${tags.join(", ")}]` : "",
        wb.notes ? `"${wb.notes.slice(0, 80)}"` : "",
      ].filter(Boolean);
      return parts.join(" ");
    });

  const promptContext = [
    `Fecha hoy: ${today} | Usuario: ${user.name} | Peso: ${currentKg} kg${delta14dKg !== null ? ` (variación rec.: ${delta14dKg > 0 ? "+" : ""}${delta14dKg} kg)` : ""}`,
    `Objetivo: ${targets.goalLabel} (${targets.goalType}) | Meta diaria: ${targets.targetDailyKcal} kcal, ${targets.proteinG}g proteína, ${targets.carbsG}g carbos, ${targets.fatG}g grasas | TDEE est.: ${targets.estimatedTdeeKcal} kcal`,
    goalRow?.contextNotes ? `Contexto/lesiones del usuario: ${goalRow.contextNotes}` : "",
    healthContext,
    recentWellbeing.length
      ? `Bienestar últimos 14 días (${recentWellbeing.length} registros): ${recentWellbeing.slice(-7).join(" ; ")}`
      : "",
    `Entreno esta semana: ${doneThisWeek}/${plannedThisWeek} días cumplidos | Cardio esta semana: ${cardioMinThisWeek} min (media 4 sem: ${avgCardioMin4w} min / meta: ${targets.cardioMinPerWeek} min)`,
    `Series semanales medias por grupo muscular (últ. 4 sem): ${Object.entries(weeklySetsByGroup)
      .map(([g, n]) => `${g}: ${n}`)
      .join(", ")}`,
    `Nutrición hoy: ${todayKcal} kcal, ${todayProteinG}g proteína | Media 7d: ${avgIntake7d ?? "sin datos"} kcal/día, balance ${avgDailyBalance7d !== null ? `${avgDailyBalance7d > 0 ? "+" : ""}${avgDailyBalance7d} kcal/día` : "sin datos"}, proteína media ${avgProtein7d ?? "sin datos"}g/día`,
    exerciseSignals.length
      ? `Señales detectadas en ejercicios:\n${exerciseSignals.map((s) => `- [${s.kind}] ${s.exerciseName} (${s.exerciseId}): ${s.summary}`).join("\n")}`
      : "Señales de ejercicios: aún pocas sesiones con RIR para detectar alertas automáticas.",
    routinesSummary.length
      ? `Rutinas del usuario:\n${routinesSummary
          .map(
            (r) =>
              `- Rutina #${r.id} "${r.name}": ${r.exercises.map((e) => `${e.name} [id:${e.exerciseId}] (${e.topWeightKg}kg × ${e.reps})`).join(", ") || "vacía"}`,
          )
          .join("\n")}`
      : "Rutinas: ninguna creada aún.",
    activePlanSummary
      ? `Plan activo "${activePlanSummary.name}": ${activePlanSummary.days
          .map((d) => `${d.label}(wd=${d.weekday}): ${d.kind}${d.routineName ? `(${d.routineName})` : ""}${d.extraActivities.length ? `+${d.extraActivities.join("+")}` : ""}`)
          .join(" | ")}`
      : "Plan semanal: sin plan activo.",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    today,
    targets,
    goalNotes: goalRow?.contextNotes ?? null,
    weightTrend: { currentKg, delta14dKg, logsCount: weightLogs.length },
    training: {
      doneThisWeek,
      plannedThisWeek,
      cardioMinThisWeek,
      avgCardioMin4w,
      weeklySetsByGroup,
      exerciseSignals,
    },
    nutrition: {
      todayKcal,
      todayProteinG,
      avgIntake7d,
      avgDailyBalance7d,
      avgProtein7d,
      proteinDays7d: proteinValues.length,
    },
    routinesSummary,
    activePlanSummary,
    deterministicInsights,
    promptContext,
  };
}

export async function listStoredCoachInsights(userId: number): Promise<CoachInsightCard[]> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(cacheTags.coach(userId));
  const db = await getDb();
  const rows = await db
    .select()
    .from(s.coachInsights)
    .where(and(eq(s.coachInsights.userId, userId), eq(s.coachInsights.status, "active")))
    .orderBy(desc(s.coachInsights.createdAt), desc(s.coachInsights.id))
    .limit(6);

  return rows.map((r) => ({
    id: r.id,
    category: (r.category as CoachInsightCard["category"]) ?? "plan",
    severity: (r.severity as CoachInsightCard["severity"]) ?? "tip",
    title: r.title,
    body: r.body,
    source: r.source === "deterministic" ? "deterministic" : "ai",
    action: (r.actionPayloadJson as unknown as CoachActionPayload) ?? null,
  }));
}

export async function getLatestCoachConversation(userId: number) {
  "use cache: remote";
  cacheLife("minutes");
  cacheTag(cacheTags.coach(userId));
  const db = await getDb();
  const [conv] = await db
    .select()
    .from(s.coachConversations)
    .where(eq(s.coachConversations.userId, userId))
    .orderBy(desc(s.coachConversations.updatedAt), desc(s.coachConversations.id))
    .limit(1);
  if (!conv) return { conversationId: null, messages: [] as { id: string; role: "user" | "assistant"; parts: unknown[] }[] };

  const msgsDesc = await db
    .select()
    .from(s.coachMessages)
    .where(eq(s.coachMessages.conversationId, conv.id))
    .orderBy(desc(s.coachMessages.id))
    .limit(24);
  const msgs = msgsDesc.reverse();

  return {
    conversationId: conv.id,
    messages: msgs
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        id: `db-${m.id}`,
        role: m.role as "user" | "assistant",
        parts: Array.isArray(m.partsJson) ? m.partsJson : [],
      })),
  };
}
