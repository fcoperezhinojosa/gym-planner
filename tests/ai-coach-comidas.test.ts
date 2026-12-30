import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { userInitialFromName } from "../src/components/Nav";
import * as s from "../src/db/schema";
import { decryptSecret, encryptSecret, maskApiKey } from "../src/lib/ai/crypto";
import {
  buildDeterministicInsights,
  detectExerciseSignals,
  groupSetsIntoExerciseSessions,
} from "../src/lib/coach-rules";
import { computeNutritionTargets } from "../src/lib/goals";
import {
  guessMealTypeByHour,
  recalculateMealTotals,
  scaleMealItems,
  summarizeDailyMeals,
  updateItemGrams,
} from "../src/lib/meals";
import { buildReminderPayload, shouldSendDailyReminder } from "../src/lib/reminders";

describe("navegación: inicial del nombre", () => {
  it("extrae la inicial de la primera palabra en mayúscula", () => {
    expect(userInitialFromName("Kiko")).toBe("K");
    expect(userInitialFromName("  kiko pérez ")).toBe("K");
    expect(userInitialFromName("")).toBe("U");
  });
});

describe("cifrado AES-256-GCM de credenciales IA", () => {
  it("cifra y descifra una API key correctamente y rechaza manipulación", () => {
    const secret = "test-master-secret-32-bytes-minimum";
    const key = "AIzaSyTestKey1234567890abcdef";
    const enc = encryptSecret(key, secret);
    expect(enc.startsWith("v1:")).toBe(true);
    expect(enc).not.toContain(key);
    expect(decryptSecret(enc, secret)).toBe(key);
    expect(() => decryptSecret(enc, "wrong-secret")).toThrow();
    expect(maskApiKey(key)).toBe("AIza…cdef");
  });
});

describe("cálculo de objetivos nutricionales y de cardio", () => {
  it("calcula déficit y proteína alta para pérdida de grasa", () => {
    const targets = computeNutritionTargets({
      sex: "male",
      age: 32,
      heightCm: 178,
      weightKg: 80,
      avgExerciseKcalPerDay: 250,
      goal: { goalType: "fat_loss", weeklyRateKg: -0.4, targetKcalMode: "auto" },
    });
    expect(targets.proteinG).toBe(160);
    expect(targets.dailyDeltaKcal).toBeLessThan(0);
    expect(targets.targetDailyKcal).toBeLessThan(targets.estimatedTdeeKcal);
  });

  it("respeta kcal manuales si el usuario las fija", () => {
    const targets = computeNutritionTargets({
      sex: "female",
      age: 29,
      heightCm: 165,
      weightKg: 62,
      goal: {
        goalType: "muscle_gain",
        targetKcalMode: "manual",
        targetDailyKcal: 2350,
        targetProteinG: 130,
      },
    });
    expect(targets.targetDailyKcal).toBe(2350);
    expect(targets.proteinG).toBe(130);
  });
});

describe("cálculos de comidas y escalado de raciones", () => {
  const baseItems: s.MealItemEntry[] = [
    { name: "Pechuga de pollo", grams: 200, kcal: 330, proteinG: 62, carbsG: 0, fatG: 7 },
    { name: "Arroz blanco cocido", grams: 150, kcal: 195, proteinG: 4, carbsG: 42, fatG: 0.5 },
  ];

  it("recalcula totales, escala raciones y ajusta gramos proporcionalmente", () => {
    const tot = recalculateMealTotals(baseItems);
    expect(tot).toEqual({ kcal: 525, proteinG: 66, carbsG: 42, fatG: 7.5 });

    const half = recalculateMealTotals(scaleMealItems(baseItems, 0.5));
    expect(half.kcal).toBe(263);
    expect(half.proteinG).toBe(33);

    const updated = updateItemGrams(baseItems[0], 100);
    expect(updated.kcal).toBe(165);
    expect(updated.proteinG).toBe(31);

    const daily = summarizeDailyMeals([tot, half]);
    expect(daily.count).toBe(2);
    expect(daily.kcal).toBe(788);
  });

  it("sugiere tipo de comida según la hora local", () => {
    expect(guessMealTypeByHour(8)).toBe("breakfast");
    expect(guessMealTypeByHour(14)).toBe("lunch");
    expect(guessMealTypeByHour(18)).toBe("snack");
    expect(guessMealTypeByHour(21)).toBe("dinner");
  });
});

describe("reglas deterministas del Coach (RIR, cardio y proteína)", () => {
  it("detecta candidato a subir peso cuando lleva 2 sesiones Sobrado (RIR 3+)", () => {
    const grouped = groupSetsIntoExerciseSessions([
      { date: "2026-11-20", sessionId: 1, exerciseId: "bench", exerciseName: "Press banca", muscle: "chest", reps: 10, weightKg: 70, rirLevel: "easy" },
      { date: "2026-11-27", sessionId: 2, exerciseId: "bench", exerciseName: "Press banca", muscle: "chest", reps: 10, weightKg: 70, rirLevel: "easy" },
    ]);
    const signals = detectExerciseSignals(grouped);
    expect(signals).toHaveLength(1);
    expect(signals[0].kind).toBe("ready_to_progress");
    expect(signals[0].suggestedWeightKg).toBe(72.5);

    const targets = computeNutritionTargets({
      sex: "male",
      age: 30,
      heightCm: 178,
      weightKg: 78,
      goal: { goalType: "fat_loss", targetCardioMinPerWeek: 150 },
    });

    const cards = buildDeterministicInsights({
      targets,
      cardioMinThisWeek: 20,
      avgCardioMin4w: 30,
      avgProtein7d: 95,
      proteinDays7d: 4,
      avgDailyBalance7d: -350,
      exerciseSignals: signals,
      routineMatchForExercise: () => ({ routineId: 10, routineName: "Empuje", currentWeightKg: 70 }),
      suggestedCardioWeekday: { weekday: 4, weekdayLabel: "Jueves" },
    });

    expect(cards.some((c) => c.category === "overload" && c.action?.type === "increase_routine_weight")).toBe(true);
    expect(cards.some((c) => c.category === "cardio" && c.action?.type === "add_plan_cardio")).toBe(true);
    expect(cards.some((c) => c.category === "protein")).toBe(true);
  });

  it("envía aviso vespertino si faltan ≥30 g de proteína aunque ya haya comidas", () => {
    const now = new Date("2026-12-05T20:10:00Z"); // 21:10 en Europe/Madrid (UTC+1)
    const dec = shouldSendDailyReminder({
      now,
      reminderEnabled: true,
      reminderHour: 21,
      reminderTimeZone: "Europe/Madrid",
      reminderLastSentDate: null,
      hasActivityOrWorkoutToday: true,
      hasIntakeToday: true,
      proteinShortfallG: 45,
    });
    expect(dec.shouldSend).toBe(true);
    expect(dec.missingProteinG).toBe(45);
    const payload = buildReminderPayload(dec);
    expect(payload.url).toBe("/comidas");
    expect(payload.title).toContain("45 g");
  });
});

describe("migración PostgreSQL (PGlite) de nuevas tablas de IA, RIR y comidas", () => {
  it("crea y consulta user_goals, user_ai_configs, meal_logs, rir_level y coach_insights", async () => {
    const client = new PGlite("memory://");
    const db = drizzle(client, { schema: s });
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });

    const [u] = await db
      .insert(s.users)
      .values({ email: "kiko@example.com", name: "Kiko", passwordHash: "hash" })
      .returning({ id: s.users.id });

    await db.insert(s.exercises).values({
      id: "ex-press",
      name: "Bench Press",
      nameEs: "Press banca",
      primaryMuscle: "chest",
    });

    await db.insert(s.userGoals).values({
      userId: u.id,
      goalType: "fat_loss",
      weeklyRateKg: -0.4,
      targetProteinG: 155,
    });

    await db.insert(s.userAiConfigs).values({
      userId: u.id,
      provider: "gemini",
      encryptedApiKey: encryptSecret("AIzaTest12345678", "secret"),
      keyHint: "AIza…5678",
      model: "gemini-2.5-flash",
    });

    const [ses] = await db
      .insert(s.workoutSessions)
      .values({ userId: u.id, name: "Pecho", date: "2026-12-05" })
      .returning({ id: s.workoutSessions.id });

    const [se] = await db
      .insert(s.sessionExercises)
      .values({ sessionId: ses.id, exerciseId: "ex-press", position: 0, rirLevel: "easy" })
      .returning();
    expect(se.rirLevel).toBe("easy");

    await db.insert(s.mealLogs).values({
      userId: u.id,
      date: "2026-12-05",
      mealType: "lunch",
      title: "Pollo con arroz",
      kcal: 540,
      proteinG: 52,
      carbsG: 55,
      fatG: 9,
      itemsJson: [{ name: "Pollo", grams: 180, kcal: 300, proteinG: 48, carbsG: 0, fatG: 8 }],
      source: "photo_ai",
    });

    const meals = await db.select().from(s.mealLogs).where(eq(s.mealLogs.userId, u.id));
    expect(meals).toHaveLength(1);
    expect(meals[0].proteinG).toBe(52);

    await client.close();
  }, 15_000);
});
