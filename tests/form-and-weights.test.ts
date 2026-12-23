import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as s from "../src/db/schema";
import { computeNutritionTargets } from "../src/lib/goals";
import { updateItemGrams } from "../src/lib/meals";
import { deleteMealDb, insertMealDb } from "../src/lib/meals-db";
import { prefillSets, setValuesChanged } from "../src/lib/sets";
import { replaceRoutineSets } from "../src/lib/workout-db";

const holder = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/db", async () => ({ getDb: async () => holder.db, schema: await import("../src/db/schema") }));

let client: PGlite;
let db: ReturnType<typeof drizzle<typeof s>>;
let userId: number;

beforeAll(async () => {
  client = new PGlite("memory://");
  db = drizzle(client, { schema: s });
  holder.db = db;
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  [{ id: userId }] = await db.insert(s.users).values({ email: "f@example.test", name: "F", passwordHash: "x" }).returning({ id: s.users.id });
  await db.insert(s.exercises).values({ id: "press", name: "Press", primaryMuscle: "chest", equipment: "barbell" });
});

afterAll(async () => {
  await client.close();
});

const w = (...kg: number[]) => kg.map((weightKg) => ({ reps: 10, weightKg }));

describe("pesos con los que empieza un entreno", () => {
  it("distingue un cambio de pesos de añadir o quitar series", () => {
    expect(setValuesChanged(w(40, 40), w(40, 40))).toBe(false);
    expect(setValuesChanged(w(40, 45), w(40, 45, 45))).toBe(false);
    expect(setValuesChanged(w(40, 45, 50), w(45, 50))).toBe(false);
    expect(setValuesChanged(w(40, 40), w(42.5, 42.5))).toBe(true);
    expect(setValuesChanged(w(40, 45, 50), w(40, 40, 40))).toBe(true);
    expect(setValuesChanged(w(40, 45), w(50))).toBe(true);
    expect(setValuesChanged([{ reps: 10, weightKg: 40 }], [{ reps: 8, weightKg: 40 }])).toBe(true);
  });

  it("usa la última vez, salvo que la rutina se cambiara después", () => {
    const last = { endedAtMs: Date.parse("2026-12-20T10:00:00Z"), sets: w(40, 41) };
    const kg = (at: string | null, l: typeof last | undefined = last) =>
      prefillSets(w(44, 44, 44), l, at ? new Date(at) : null).map((x) => x.weightKg);
    expect(kg(null)).toEqual([40, 41, 41]);
    expect(kg("2026-12-19T10:00:00Z")).toEqual([40, 41, 41]);
    expect(kg("2026-12-21T10:00:00Z")).toEqual([44, 44, 44]);
    expect(prefillSets(w(44), undefined, null)).toEqual(w(44));
  });

  it("al guardar la rutina, solo anota la fecha si cambian los pesos", async () => {
    const [r] = await db.insert(s.routines).values({ userId, name: "R" }).returning({ id: s.routines.id });
    const [re] = await db.insert(s.routineExercises).values({ routineId: r.id, exerciseId: "press", position: 0 }).returning({ id: s.routineExercises.id });
    const rows = (kg: number) => [0, 1].map((position) => ({ position, reps: 10, weightKg: kg, type: "normal" }));
    await db.insert(s.routineSets).values(rows(40).map((x) => ({ ...x, routineExerciseId: re.id })));
    const updatedAt = async () => (await db.select().from(s.routineExercises).where(eq(s.routineExercises.id, re.id)))[0].setsUpdatedAt;
    await replaceRoutineSets(db, re.id, rows(40), 90);
    expect(await updatedAt()).toBeNull();
    await replaceRoutineSets(db, re.id, rows(45));
    expect(await updatedAt()).toBeInstanceOf(Date);
  });

  it("«última vez» ignora los entrenos y las series sin completar", async () => {
    const { lastSetsByExercise } = await import("../src/lib/data");
    const add = async (date: string, sets: { weightKg: number; completed: boolean }[]) => {
      const [ws] = await db.insert(s.workoutSessions).values({ userId, name: "S", date, endedAt: new Date(`${date}T11:00:00Z`) }).returning({ id: s.workoutSessions.id });
      const [se] = await db.insert(s.sessionExercises).values({ sessionId: ws.id, exerciseId: "press", position: 0 }).returning({ id: s.sessionExercises.id });
      await db.insert(s.sessionSets).values(sets.map((x, position) => ({ ...x, position, reps: 10, sessionExerciseId: se.id })));
    };
    await add("2026-12-20", [{ weightKg: 50, completed: true }, { weightKg: 55, completed: false }]);
    await add("2026-12-22", [{ weightKg: 60, completed: false }]);
    expect((await lastSetsByExercise(userId, ["press"])).get("press")).toEqual({
      date: "2026-12-20",
      endedAtMs: Date.parse("2026-12-20T11:00:00Z"),
      sets: [{ reps: 10, weightKg: 50, completed: true }],
    });
  });
});

describe("kcal y objetivos", () => {
  it("las comidas no pisan un total escrito a mano hasta que lo superan", async () => {
    const date = "2026-12-23";
    const meal = (kcal: number) => ({ userId, date, mealType: "lunch", title: "M", kcal, proteinG: 10, carbsG: 0, fatG: 0 });
    const day = async () => (await db.select().from(s.intakeLogs).where(eq(s.intakeLogs.date, date)))[0];
    await db.insert(s.intakeLogs).values({ userId, date, kcal: 2000, source: "manual" });
    await insertMealDb(db, meal(300));
    expect(await day()).toMatchObject({ kcal: 2000, source: "manual", proteinG: 10 });
    const [first] = await db.select().from(s.mealLogs);
    await deleteMealDb(db, userId, first.id);
    expect((await day()).kcal).toBe(2000);
    await insertMealDb(db, meal(2100));
    expect(await day()).toMatchObject({ kcal: 2100, source: "meals" });
  });

  it("un objetivo de cardio de 0 se respeta y sin objetivo son 120", () => {
    const base = { sex: null, age: null, heightCm: null, weightKg: 75 };
    expect(computeNutritionTargets({ ...base, goal: { targetCardioMinPerWeek: 0 } }).cardioMinPerWeek).toBe(0);
    expect(computeNutritionTargets(base).cardioMinPerWeek).toBe(120);
  });

  it("los gramos se calculan desde el alimento original, no desde lo que se va tecleando", () => {
    const base = { name: "Pollo", grams: 200, kcal: 330, proteinG: 62, carbsG: 0, fatG: 7.2 };
    expect(updateItemGrams(base, 150)).toMatchObject({ kcal: 248, proteinG: 46.5, fatG: 5.4 });
    const src = fs.readFileSync(path.join(process.cwd(), "src/components/MealsTracker.tsx"), "utf8");
    expect(src).toContain("updateItemGrams(draft.baseItems[idx]");
  });
});

describe("formularios", () => {
  it("ningún campo entero con mínimo 1 obliga a saltos que rechacen valores normales", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/components/ActivityForm.tsx"), "utf8");
    expect(src).not.toMatch(/step=\{100\}/);
    expect(src).toMatch(/id="distanceKm"[^>]*step="any"/);
  });
});
