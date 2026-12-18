import { and, eq } from "drizzle-orm";
import * as s from "../db/schema";
import type { DB } from "../db";
import { isSex, type Sex } from "./energy";
import { GOAL_OPTIONS, isGoalType, type GoalType } from "./goals";
import {
  buildOnboardingPlan,
  isExperienceLevel,
  type ExperienceLevel,
  type GeneratedOnboardingPlan,
} from "./onboarding-templates";
import { trackProductEventDb } from "./product-events";

export const ONBOARDING_VERSION = 1;

export interface CompleteOnboardingParams {
  userId: number;
  today: string;
  goalType: GoalType;
  experienceLevel: ExperienceLevel;
  gymDaysPerWeek: number;
  selectedWeekdays?: number[] | null;
  extraActivityDaysPerWeek?: number;
  extraActivityType?: string | null;
  sex?: Sex | null;
  birthYear?: number | null;
  heightCm?: number | null;
  bodyWeightKg: number;
  startedAtIso?: string | null;
}

export interface CompleteOnboardingResult {
  planId: number;
  routineIds: number[];
  generated: GeneratedOnboardingPlan;
}

function parseStartedAt(iso?: string | null): { startedAt: Date | null; durationSec: number | null } {
  if (!iso) return { startedAt: null, durationSec: null };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return { startedAt: null, durationSec: null };
  const diffSec = Math.round((Date.now() - parsed.getTime()) / 1000);
  const clamped = diffSec >= 0 && diffSec <= 3600 ? diffSec : null;
  return { startedAt: parsed, durationSec: clamped };
}

/**
 * Aplica el cuestionario de onboarding completo:
 * - Actualiza datos biométricos del usuario y registra su peso inicial
 * - Guarda sus objetivos nutricionales/cardio en `user_goals`
 * - Crea las rutinas curadas + ejercicios + series
 * - Activa el nuevo plan semanal con días de gym + cardio extra + descanso
 * - Registra la fila en `user_onboarding` y el evento `onboarding_completed`
 */
export async function applyOnboardingPlanDb(
  db: DB,
  params: CompleteOnboardingParams,
): Promise<CompleteOnboardingResult> {
  const goalType: GoalType = isGoalType(params.goalType) ? params.goalType : "recomp";
  const experienceLevel: ExperienceLevel = isExperienceLevel(params.experienceLevel)
    ? params.experienceLevel
    : "beginner";
  const sex = isSex(params.sex) ? params.sex : null;
  const bodyWeightKg = Math.min(250, Math.max(30, Number(params.bodyWeightKg) || 75));
  const thisYear = Number(params.today.slice(0, 4)) || new Date().getFullYear();
  const birthYear =
    typeof params.birthYear === "number" &&
    Number.isFinite(params.birthYear) &&
    params.birthYear >= thisYear - 100 &&
    params.birthYear <= thisYear - 12
      ? Math.round(params.birthYear)
      : null;
  const heightCm =
    typeof params.heightCm === "number" &&
    Number.isFinite(params.heightCm) &&
    params.heightCm >= 120 &&
    params.heightCm <= 230
      ? Math.round(params.heightCm)
      : null;

  const generated = buildOnboardingPlan({
    goalType,
    experienceLevel,
    gymDaysPerWeek: params.gymDaysPerWeek,
    selectedWeekdays: params.selectedWeekdays,
    extraActivityDaysPerWeek: params.extraActivityDaysPerWeek,
    extraActivityType: params.extraActivityType,
  });

  const now = new Date();
  const { startedAt, durationSec } = parseStartedAt(params.startedAtIso);

  // 1) Actualizar perfil biométrico y descanso por defecto
  await db
    .update(s.users)
    .set({
      bodyWeightKg,
      sex,
      birthYear,
      heightCm,
      defaultRestSeconds: generated.defaultRestSeconds,
    })
    .where(eq(s.users.id, params.userId));

  // 2) Log inicial de peso corporal
  await db
    .insert(s.bodyWeightLogs)
    .values({ userId: params.userId, date: params.today, weightKg: bodyWeightKg })
    .onConflictDoUpdate({
      target: [s.bodyWeightLogs.userId, s.bodyWeightLogs.date],
      set: { weightKg: bodyWeightKg },
    });

  // 3) Objetivo nutricional automático
  const goalMeta = GOAL_OPTIONS[goalType];
  await db
    .insert(s.userGoals)
    .values({
      userId: params.userId,
      goalType,
      weeklyRateKg: goalMeta.defaultRateKg,
      targetKcalMode: "auto",
      targetDailyKcal: null,
      targetProteinG: null,
      targetCarbsG: null,
      targetFatG: null,
      targetCardioMinPerWeek: generated.targetCardioMinPerWeek,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: s.userGoals.userId,
      set: {
        goalType,
        weeklyRateKg: goalMeta.defaultRateKg,
        targetKcalMode: "auto",
        targetDailyKcal: null,
        targetProteinG: null,
        targetCarbsG: null,
        targetFatG: null,
        targetCardioMinPerWeek: generated.targetCardioMinPerWeek,
        updatedAt: now,
      },
    });

  // 4) Crear rutinas, ejercicios y series en lote
  const insertedRoutines = await db
    .insert(s.routines)
    .values(
      generated.routines.map((r) => ({
        userId: params.userId,
        name: r.name,
        color: r.color,
        notes: `${r.focus} · Plan inicial (${goalMeta.label})`,
      })),
    )
    .returning({ id: s.routines.id });

  const routineIds = insertedRoutines.map((r) => r.id);

  const allExerciseValues = generated.routines.flatMap((r, rIdx) =>
    r.exercises.map((ex, pos) => ({
      routineId: routineIds[rIdx],
      exerciseId: ex.exerciseId,
      position: pos,
      restSeconds: ex.restSeconds,
      notes: null as string | null,
      _setsCount: ex.sets,
      _reps: ex.reps,
    })),
  );

  if (allExerciseValues.length > 0) {
    const insertedExs = await db
      .insert(s.routineExercises)
      .values(
        allExerciseValues.map(({ routineId, exerciseId, position, restSeconds, notes }) => ({
          routineId,
          exerciseId,
          position,
          restSeconds,
          notes,
        })),
      )
      .returning({ id: s.routineExercises.id });

    const allSets = allExerciseValues.flatMap((item, idx) =>
      Array.from({ length: item._setsCount }, (_, setPos) => ({
        routineExerciseId: insertedExs[idx].id,
        position: setPos,
        reps: item._reps,
        weightKg: 0,
        type: "normal",
      })),
    );

    if (allSets.length > 0) {
      await db.insert(s.routineSets).values(allSets);
    }
  }

  // 5) Desactivar plan activo anterior (si lo hubiera) y crear el nuevo plan semanal
  await db
    .update(s.plans)
    .set({ isActive: false })
    .where(and(eq(s.plans.userId, params.userId), eq(s.plans.isActive, true)));

  const [plan] = await db
    .insert(s.plans)
    .values({
      userId: params.userId,
      name: generated.planName,
      startDate: params.today,
      cycleWeeks: 1,
      isActive: true,
    })
    .returning({ id: s.plans.id });

  await db.insert(s.planDays).values(
    generated.weekSchedule.map((slot) => ({
      planId: plan.id,
      weekIndex: 0,
      weekday: slot.weekday,
      kind: slot.kind,
      routineId: slot.kind === "workout" && slot.routineIndex !== null ? routineIds[slot.routineIndex] : null,
      activityType: slot.kind === "activity" ? slot.activityType : null,
      extraActivities: slot.extraActivities,
      label: slot.label,
    })),
  );

  // 6) Guardar registro de onboarding
  await db
    .insert(s.userOnboarding)
    .values({
      userId: params.userId,
      version: ONBOARDING_VERSION,
      status: "completed",
      goalType,
      experienceLevel,
      gymDaysPerWeek: generated.gymDaysPerWeek,
      selectedWeekdays: generated.selectedWeekdays,
      extraActivityDaysPerWeek: generated.extraActivityDaysPerWeek,
      extraActivityType: generated.extraActivityType,
      assignedTemplateKey: generated.templateKey,
      startedAt,
      completedAt: now,
      durationSec,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: s.userOnboarding.userId,
      set: {
        version: ONBOARDING_VERSION,
        status: "completed",
        goalType,
        experienceLevel,
        gymDaysPerWeek: generated.gymDaysPerWeek,
        selectedWeekdays: generated.selectedWeekdays,
        extraActivityDaysPerWeek: generated.extraActivityDaysPerWeek,
        extraActivityType: generated.extraActivityType,
        assignedTemplateKey: generated.templateKey,
        startedAt,
        completedAt: now,
        durationSec,
        updatedAt: now,
      },
    });

  // 7) Evento de activación/setup
  await trackProductEventDb(db, params.userId, "onboarding_completed", {
    version: ONBOARDING_VERSION,
    templateKey: generated.templateKey,
    blueprintId: generated.blueprintId,
    goalType,
    experienceLevel,
    gymDaysPerWeek: generated.gymDaysPerWeek,
    extraActivityDaysPerWeek: generated.extraActivityDaysPerWeek,
    extraActivityType: generated.extraActivityType,
    durationSec,
  });

  return {
    planId: plan.id,
    routineIds,
    generated,
  };
}

export async function skipOnboardingDb(
  db: DB,
  params: { userId: number; atStep?: number; startedAtIso?: string | null },
): Promise<void> {
  const now = new Date();
  const { startedAt, durationSec } = parseStartedAt(params.startedAtIso);
  await db
    .insert(s.userOnboarding)
    .values({
      userId: params.userId,
      version: ONBOARDING_VERSION,
      status: "skipped",
      goalType: "recomp",
      experienceLevel: "beginner",
      gymDaysPerWeek: 3,
      selectedWeekdays: [],
      extraActivityDaysPerWeek: 0,
      extraActivityType: null,
      assignedTemplateKey: null,
      startedAt,
      completedAt: now,
      durationSec,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: s.userOnboarding.userId,
      set: {
        status: "skipped",
        updatedAt: now,
      },
    });

  await trackProductEventDb(db, params.userId, "onboarding_skipped", {
    version: ONBOARDING_VERSION,
    atStep: params.atStep ?? 1,
    durationSec,
  });
}
