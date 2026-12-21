import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../src/db/schema";
import type { DB } from "../src/db";
import { isAdminUser } from "../src/lib/admin";
import { getAdminMetricsDb } from "../src/lib/admin-metrics";
import { applyOnboardingPlanDb, skipOnboardingDb } from "../src/lib/onboarding-service";
import {
  buildOnboardingPlan,
  listAllTemplateExerciseIds,
  selectBlueprint,
} from "../src/lib/onboarding-templates";
import { trackProductEventDb } from "../src/lib/product-events";

describe("onboarding templates & parametric engine", () => {
  it("todos los ejercicios referenciados en las plantillas existen en data/exercises.json y tienen traducción ES", () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "data", "exercises.json"), "utf8"),
    ) as { id: string }[];
    const es = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "data", "exercises-es.json"), "utf8"),
    ) as Record<string, string>;
    const catalogIds = new Set(raw.map((e) => e.id));

    const templateIds = listAllTemplateExerciseIds();
    expect(templateIds.length).toBeGreaterThan(20);
    for (const id of templateIds) {
      expect(catalogIds.has(id), `Falta en exercises.json: ${id}`).toBe(true);
      expect(Boolean(es[id]), `Falta traducción ES: ${id}`).toBe(true);
    }
  });

  it("selecciona el split correcto según días de gym, objetivo y nivel", () => {
    expect(selectBlueprint(2, "muscle_gain", "intermediate").id).toBe("fullbody_2d");
    expect(selectBlueprint(3, "muscle_gain", "beginner").id).toBe("fullbody_3d");
    expect(selectBlueprint(3, "fat_loss", "intermediate").id).toBe("fullbody_3d");
    expect(selectBlueprint(3, "muscle_gain", "intermediate").id).toBe("upper_lower_fb_3d");
    expect(selectBlueprint(4, "strength", "advanced").id).toBe("upper_lower_4d");
    expect(selectBlueprint(5, "recomp", "intermediate").id).toBe("ppl_ul_5d");
    expect(selectBlueprint(6, "muscle_gain", "advanced").id).toBe("ppl_6d");
  });

  it("adapta series, repeticiones, descansos y beginnerSwaps según objetivo y nivel", () => {
    const begFatLoss = buildOnboardingPlan({
      goalType: "fat_loss",
      experienceLevel: "beginner",
      gymDaysPerWeek: 3,
      extraActivityDaysPerWeek: 2,
      extraActivityType: "padel",
    });
    expect(begFatLoss.templateKey).toBe("fullbody_3d__fat_loss__beginner");
    expect(begFatLoss.routines).toHaveLength(3);
    // En principiante Full Body A sustituye sentadilla con barra por sentadilla goblet
    expect(begFatLoss.routines[0].exercises[0].exerciseId).toBe("Goblet_Squat");
    expect(begFatLoss.routines[0].exercises[0].sets).toBe(3);
    expect(begFatLoss.routines[0].exercises[0].reps).toBe(10);
    expect(begFatLoss.routines[0].exercises[0].restSeconds).toBe(75);
    // 3 días de gym + 2 de pádel en días libres + 2 descanso
    const workoutDays = begFatLoss.weekSchedule.filter((d) => d.kind === "workout");
    const activityDays = begFatLoss.weekSchedule.filter((d) => d.kind === "activity");
    const restDays = begFatLoss.weekSchedule.filter((d) => d.kind === "rest");
    expect(workoutDays).toHaveLength(3);
    expect(activityDays).toHaveLength(2);
    expect(activityDays.every((d) => d.activityType === "padel")).toBe(true);
    expect(restDays).toHaveLength(2);

    const advStrength = buildOnboardingPlan({
      goalType: "strength",
      experienceLevel: "advanced",
      gymDaysPerWeek: 4,
    });
    expect(advStrength.templateKey).toBe("upper_lower_4d__strength__advanced");
    expect(advStrength.routines[0].exercises[0].sets).toBe(4);
    expect(advStrength.routines[0].exercises[0].reps).toBe(5);
    expect(advStrength.routines[0].exercises[0].restSeconds).toBe(180);
  });

  it("ninguna combinación de días × objetivo × nivel repite ejercicio dentro de una rutina", () => {
    const goals = ["fat_loss", "recomp", "muscle_gain", "strength", "maintenance", "endurance"] as const;
    const levels = ["beginner", "intermediate", "advanced"] as const;
    for (const gymDaysPerWeek of [2, 3, 4, 5, 6]) {
      for (const goalType of goals) {
        for (const experienceLevel of levels) {
          const plan = buildOnboardingPlan({ goalType, experienceLevel, gymDaysPerWeek });
          for (const r of plan.routines) {
            const ids = r.exercises.map((e) => e.exerciseId);
            expect(new Set(ids).size, `${plan.templateKey} · ${r.name}: ${ids.join(", ")}`).toBe(ids.length);
          }
        }
      }
    }
  });

  it("coloca cardio excedente como extraActivity sobre días de gym cuando no caben en días libres", () => {
    const plan = buildOnboardingPlan({
      goalType: "recomp",
      experienceLevel: "intermediate",
      gymDaysPerWeek: 6,
      extraActivityDaysPerWeek: 3,
      extraActivityType: "running",
    });
    const activityOnly = plan.weekSchedule.filter((d) => d.kind === "activity");
    const gymWithExtra = plan.weekSchedule.filter((d) => d.kind === "workout" && d.extraActivities.includes("running"));
    expect(activityOnly).toHaveLength(1);
    expect(gymWithExtra).toHaveLength(2);
  });
});

describe("admin authorization helper", () => {
  it("autoriza por id de usuario y devuelve false si no está configurado", () => {
    expect(isAdminUser(1, "")).toBe(false);
    expect(isAdminUser(1, undefined)).toBe(false);
    expect(isAdminUser(4, "1, 4")).toBe(true);
    expect(isAdminUser(2, "1, 4")).toBe(false);
    expect(isAdminUser(1, "abc, 0, -1")).toBe(false);
  });
});

describe("onboarding persistence & admin metrics (PGlite)", () => {
  let client: PGlite;
  let db: DB;

  beforeAll(async () => {
    client = new PGlite("memory://");
    const pgliteDb = drizzle(client, { schema: s });
    await migrate(pgliteDb, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    db = pgliteDb as unknown as DB;

    // Sembrar los ejercicios usados por las plantillas
    const templateIds = listAllTemplateExerciseIds();
    await db.insert(s.exercises).values(
      templateIds.map((id) => ({
        id,
        name: id,
        nameEs: id,
        primaryMuscle: "chest",
        equipment: "barbell",
      })),
    );
  });

  afterAll(async () => {
    await client.close();
  });

  it("crea índices nuevos de user_onboarding y product_events", async () => {
    const res = await client.query<{ indexname: string }>(
      `select indexname from pg_indexes where schemaname = 'public'`,
    );
    const names = new Set(res.rows.map((r) => r.indexname));
    for (const idx of [
      "user_onboarding_status_idx",
      "user_onboarding_template_idx",
      "product_events_event_created_idx",
      "product_events_user_event_idx",
      "product_events_created_idx",
    ]) {
      expect(names.has(idx)).toBe(true);
    }
  });

  it("persiste onboarding completo, re-generación de plan y calcula métricas de embudo y activación", async () => {
    const now = new Date();
    const mkUser = async (email: string, name: string) => {
      const [u] = await db
        .insert(s.users)
        .values({ email, name, passwordHash: "hash", createdAt: now })
        .returning({ id: s.users.id });
      return u.id;
    };

    const uActive = await mkUser("active@test.com", "Ana Activa");
    const uPassive = await mkUser("passive@test.com", "Pedro Plan");
    const uSkipped = await mkUser("skip@test.com", "Sonia Skip");
    const uPending = await mkUser("pending@test.com", "Paco Pendiente");
    const uLegacy = await mkUser("legacy@test.com", "Luis Legacy");

    // Marcar uLegacy como legacy
    await db.insert(s.userOnboarding).values({
      userId: uLegacy,
      status: "legacy",
      goalType: "recomp",
      experienceLevel: "intermediate",
      gymDaysPerWeek: 4,
    });

    // uActive: recorre pasos 1..4, completa onboarding y termina 1 entreno + 1 comida + 1 consulta coach
    await trackProductEventDb(db, uActive, "onboarding_started", { version: 1 });
    await trackProductEventDb(db, uActive, "onboarding_step_completed", { step: 1 });
    await trackProductEventDb(db, uActive, "onboarding_step_completed", { step: 2 });
    await trackProductEventDb(db, uActive, "onboarding_step_completed", { step: 3 });
    await trackProductEventDb(db, uActive, "onboarding_step_completed", { step: 4 });
    const res1 = await applyOnboardingPlanDb(db, {
      userId: uActive,
      today: "2026-12-18",
      goalType: "muscle_gain",
      experienceLevel: "intermediate",
      gymDaysPerWeek: 3,
      selectedWeekdays: [1, 3, 5],
      extraActivityDaysPerWeek: 1,
      extraActivityType: "running",
      sex: "female",
      birthYear: 1996,
      heightCm: 168,
      bodyWeightKg: 62,
      startedAtIso: new Date(now.getTime() - 45_000).toISOString(),
    });
    expect(res1.routineIds).toHaveLength(3);
    expect(res1.generated.templateKey).toBe("upper_lower_fb_3d__muscle_gain__intermediate");

    // Verificar perfil, goal y plan activo creados
    const [uRow] = await db.select().from(s.users).where(eq(s.users.id, uActive));
    expect(uRow.sex).toBe("female");
    expect(uRow.heightCm).toBe(168);
    expect(uRow.bodyWeightKg).toBe(62);

    const pDays = await db.select().from(s.planDays).where(eq(s.planDays.planId, res1.planId));
    expect(pDays).toHaveLength(7);
    expect(pDays.filter((d) => d.kind === "workout")).toHaveLength(3);
    expect(pDays.filter((d) => d.kind === "activity")).toHaveLength(1);

    // Completar 1 sesión de entrenamiento para uActive
    await db.insert(s.workoutSessions).values({
      userId: uActive,
      routineId: res1.routineIds[0],
      name: "Torso",
      date: "2026-12-18",
      startedAt: now,
      endedAt: new Date(now.getTime() + 1000),
      durationMin: 50,
      kcal: 280,
    });
    await trackProductEventDb(db, uActive, "coach_message_sent", { conversationId: 1 });

    // uActive fija kcal/macros a mano y luego regenera su plan desde /plan
    await db
      .update(s.userGoals)
      .set({ targetKcalMode: "manual", targetDailyKcal: 2100, targetProteinG: 160 })
      .where(eq(s.userGoals.userId, uActive));
    const res2 = await applyOnboardingPlanDb(db, {
      userId: uActive,
      today: "2026-12-20",
      goalType: "muscle_gain",
      experienceLevel: "intermediate",
      gymDaysPerWeek: 4,
      selectedWeekdays: [1, 2, 4, 5],
      bodyWeightKg: 62,
    });
    expect(res1.isRegeneration).toBe(false);
    expect(res2.isRegeneration).toBe(true);

    // Se reutiliza el plan activo (mismo id y fecha de inicio) con la semana nueva
    expect(res2.planId).toBe(res1.planId);
    const userPlans = await db.select().from(s.plans).where(eq(s.plans.userId, uActive));
    expect(userPlans).toHaveLength(1);
    expect(userPlans[0].isActive).toBe(true);
    expect(userPlans[0].startDate).toBe("2026-12-18");
    const newDays = await db.select().from(s.planDays).where(eq(s.planDays.planId, res2.planId));
    expect(newDays).toHaveLength(7);
    expect(newDays.filter((d) => d.kind === "workout")).toHaveLength(4);

    // Los objetivos manuales se respetan
    const [goalsAfter] = await db.select().from(s.userGoals).where(eq(s.userGoals.userId, uActive));
    expect(goalsAfter.targetKcalMode).toBe("manual");
    expect(goalsAfter.targetDailyKcal).toBe(2100);
    expect(goalsAfter.targetProteinG).toBe(160);

    // La fila de onboarding conserva la plantilla de la primera vez; la regeneración va como evento
    const [obAfter] = await db.select().from(s.userOnboarding).where(eq(s.userOnboarding.userId, uActive));
    expect(obAfter.assignedTemplateKey).toBe("upper_lower_fb_3d__muscle_gain__intermediate");
    expect(obAfter.gymDaysPerWeek).toBe(3);
    const regenEvents = await db
      .select()
      .from(s.productEvents)
      .where(eq(s.productEvents.event, "plan_regenerated"));
    expect(regenEvents).toHaveLength(1);
    expect(regenEvents[0].propsJson.selectedWeekdays).toEqual([1, 2, 4, 5]);

    // Un usuario previo que usa el asistente sigue siendo "legacy" (no entra en la cohorte nueva)
    await applyOnboardingPlanDb(db, {
      userId: uLegacy,
      today: "2026-12-18",
      goalType: "strength",
      experienceLevel: "advanced",
      gymDaysPerWeek: 4,
      bodyWeightKg: 80,
    });
    const [legacyAfter] = await db.select().from(s.userOnboarding).where(eq(s.userOnboarding.userId, uLegacy));
    expect(legacyAfter.status).toBe("legacy");

    // uPassive: completa onboarding pero no entrena aún
    await applyOnboardingPlanDb(db, {
      userId: uPassive,
      today: "2026-12-18",
      goalType: "fat_loss",
      experienceLevel: "beginner",
      gymDaysPerWeek: 3,
      bodyWeightKg: 82,
      startedAtIso: new Date(now.getTime() - 35_000).toISOString(),
    });

    // uSkipped: salta onboarding en el paso 2
    await trackProductEventDb(db, uSkipped, "onboarding_started", { version: 1 });
    await trackProductEventDb(db, uSkipped, "onboarding_step_completed", { step: 1 });
    await skipOnboardingDb(db, { userId: uSkipped, atStep: 2 });

    // uPending: solo se registró
    expect(uPending).toBeGreaterThan(0);

    const metrics = await getAdminMetricsDb(db, new Date(now.getTime() + 5000));
    expect(metrics.totals.totalUsers).toBe(5);
    expect(metrics.totals.legacyUsers).toBe(1);
    expect(metrics.totals.newCohortUsers).toBe(4);
    expect(metrics.totals.onboardingCompleted).toBe(2);
    expect(metrics.totals.onboardingSkipped).toBe(1);
    expect(metrics.totals.onboardingPending).toBe(1);
    expect(metrics.totals.onboardingCompletionRatePct).toBe(50);
    expect(metrics.totals.firstWorkoutUsers).toBe(1);
    expect(metrics.totals.activatedD7Users).toBe(1);
    expect(metrics.totals.activatedD7RatePct).toBe(25);
    expect(metrics.totals.wau7d).toBeGreaterThanOrEqual(3);

    const funnelByKey = new Map(metrics.funnel.map((f) => [f.key, f]));
    expect(funnelByKey.get("signed_up")?.users).toBe(4);
    expect(funnelByKey.get("started")?.users).toBe(3);
    expect(funnelByKey.get("step_1")?.users).toBe(3);
    expect(funnelByKey.get("step_4")?.users).toBe(2);
    expect(funnelByKey.get("completed")?.users).toBe(2);
    expect(funnelByKey.get("first_workout")?.users).toBe(1);

    expect(metrics.byGoal.length).toBe(2);
    expect(metrics.byTemplate.length).toBe(2);
    expect(metrics.featureUsage30d.find((f) => f.key === "coach")?.totalEvents30d).toBe(1);
    expect(metrics.recentUsers).toHaveLength(5);
  });

  it("si falla una escritura no deja nada a medias (transacción)", async () => {
    const [u] = await db
      .insert(s.users)
      .values({ email: "rollback@test.com", name: "Rita Rollback", passwordHash: "hash", bodyWeightKg: 70 })
      .returning({ id: s.users.id });
    // Quitar un ejercicio de la plantilla (Full Body 2 días, principiante) hace fallar
    // la inserción de ejercicios cuando ya se han escrito perfil, objetivos y rutinas
    const [machineBench] = await db.select().from(s.exercises).where(eq(s.exercises.id, "Machine_Bench_Press"));
    await db.delete(s.exercises).where(eq(s.exercises.id, "Machine_Bench_Press"));
    try {
      await expect(
        applyOnboardingPlanDb(db, {
          userId: u.id,
          today: "2026-12-18",
          goalType: "fat_loss",
          experienceLevel: "beginner",
          gymDaysPerWeek: 2,
          bodyWeightKg: 90,
        }),
      ).rejects.toThrow();
    } finally {
      await db.insert(s.exercises).values(machineBench);
    }
    const [userAfter] = await db.select().from(s.users).where(eq(s.users.id, u.id));
    expect(userAfter.bodyWeightKg).toBe(70);
    expect(await db.select().from(s.routines).where(eq(s.routines.userId, u.id))).toHaveLength(0);
    expect(await db.select().from(s.plans).where(eq(s.plans.userId, u.id))).toHaveLength(0);
    expect(await db.select().from(s.userOnboarding).where(eq(s.userOnboarding.userId, u.id))).toHaveLength(0);
  });
});
