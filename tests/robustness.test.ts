import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DB } from "../src/db";
import * as s from "../src/db/schema";
import { isValidISODate } from "../src/lib/dates";
import { isGoalType } from "../src/lib/goals";
import { activityEmoji, activityLabel, metFor } from "../src/lib/kcal";
import { equipmentLabel, muscleGroup, muscleLabel } from "../src/lib/labels";
import { deleteMealDb, insertMealDb } from "../src/lib/meals-db";
import { isPublicHttpsUrl, own, parseDbId, parseNum, stripNul } from "../src/lib/parse";
import { filterVisibleExerciseIds, replaceRoutineSets, replaceSessionSets } from "../src/lib/workout-db";

describe("validación de entradas", () => {
  it("vacío usa el valor por defecto y no 0 (el registro guardaba 30 kg)", () => {
    expect(parseNum(null, 75)).toBe(75);
    expect(parseNum("", 75)).toBe(75);
    expect(parseNum("   ", 75)).toBe(75);
    expect(parseNum("abc", 75)).toBe(75);
    expect(parseNum("0", 75)).toBe(0);
    expect(parseNum("82,5", 75)).toBe(82.5);
    expect(parseNum("", NaN)).toBeNaN();
  });

  it("rechaza fechas que Postgres no admite", () => {
    for (const bad of ["2026-02-31", "2026-13-45", "2026-00-10", "0000-01-01", "9999-12-01", "2025-02-29", "ayer", ["2026-01-01"], null]) {
      expect(isValidISODate(bad)).toBe(false);
    }
    for (const ok of ["2026-02-28", "2024-02-29", "2026-12-31"]) expect(isValidISODate(ok)).toBe(true);
  });

  it("solo acepta ids que caben en un integer", () => {
    expect(parseDbId("12")).toBe(12);
    expect(parseDbId("2147483647")).toBe(2147483647);
    for (const bad of ["2147483648", "99999999999", "0", "-1", "0x1", "1e3", "1.5", "", "abc"]) expect(parseDbId(bad)).toBeNull();
  });

  it("no confunde claves heredadas de Object con valores del catálogo", () => {
    for (const k of ["constructor", "toString", "__proto__"]) {
      expect(own({ a: 1 }, k)).toBeUndefined();
      expect(isGoalType(k)).toBe(false);
      expect(muscleLabel(k)).toBe(k);
      expect(muscleGroup(k)).toBe("core");
      expect(equipmentLabel(k)).toBe(k);
      expect(activityLabel(k)).toBe(k);
      expect(activityEmoji(k)).toBe("✨");
      expect(metFor(k, "moderate")).toBe(metFor("other", "moderate"));
    }
  });

  it("quita NUL en profundidad", () => {
    expect(stripNul({ a: "x\u0000y", b: ["\u0000", 1, null] })).toEqual({ a: "xy", b: ["", 1, null] });
  });

  it("no acepta endpoints de push hacia la red interna", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/abc", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x"]) {
      expect(isPublicHttpsUrl(ok)).toBe(true);
    }
    for (const bad of [
      "http://fcm.googleapis.com/x",
      "https://169.254.169.254/x",
      "https://2130706433/x",
      "https://0x7f.1/x",
      "https://[::1]/x",
      "https://localhost/x",
      "https://localhost./x",
      "https://db.internal/x",
      "https://user:pass@example.com/x",
      "no-es-url",
      null,
    ]) {
      expect(isPublicHttpsUrl(bad)).toBe(false);
    }
  });
});

describe("escrituras todo o nada", () => {
  let client: PGlite;
  let db: DB;
  let userId: number;
  let otherId: number;

  beforeAll(async () => {
    client = new PGlite("memory://");
    const d = drizzle(client, { schema: s });
    await migrate(d, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    db = d as unknown as DB;
    const users = await db
      .insert(s.users)
      .values([
        { email: "a@example.com", name: "A", passwordHash: "x" },
        { email: "b@example.com", name: "B", passwordHash: "x" },
      ])
      .returning({ id: s.users.id });
    [userId, otherId] = users.map((u) => u.id);
    await db.insert(s.exercises).values([
      { id: "press", name: "Press", primaryMuscle: "chest", equipment: "barbell" },
      { id: "ajeno", name: "Ajeno", primaryMuscle: "chest", equipment: "barbell", ownerId: otherId },
    ]);
  });

  afterAll(async () => {
    await client.close();
  });

  const row = (position: number, weightKg: number) => ({ position, reps: 8, weightKg, type: "normal" });

  it("si falla el guardado de series se conservan las anteriores", async () => {
    const [ws] = await db.insert(s.workoutSessions).values({ userId, name: "S", date: "2026-01-05" }).returning({ id: s.workoutSessions.id });
    const [se] = await db.insert(s.sessionExercises).values({ sessionId: ws.id, exerciseId: "press", position: 0 }).returning({ id: s.sessionExercises.id });
    expect(await replaceSessionSets(db, se.id, [{ ...row(0, 60), completed: true }])).toBe(true);
    await expect(replaceSessionSets(db, se.id, [{ ...row(0, 70), reps: 1e12, completed: true }])).rejects.toThrow();
    const sets = await db.select().from(s.sessionSets).where(eq(s.sessionSets.sessionExerciseId, se.id));
    expect(sets.map((x) => x.weightKg)).toEqual([60]);
    expect(await replaceSessionSets(db, 999_999, [])).toBe(false);
  });

  it("igual en las rutinas, incluido el descanso", async () => {
    const [r] = await db.insert(s.routines).values({ userId, name: "R" }).returning({ id: s.routines.id });
    const [re] = await db.insert(s.routineExercises).values({ routineId: r.id, exerciseId: "press", position: 0, restSeconds: 90 }).returning({ id: s.routineExercises.id });
    await replaceRoutineSets(db, re.id, [row(0, 40), row(1, 45)], 120);
    await expect(replaceRoutineSets(db, re.id, [row(0, 50)], 1e12)).rejects.toThrow();
    const sets = await db.select().from(s.routineSets).where(eq(s.routineSets.routineExerciseId, re.id)).orderBy(asc(s.routineSets.position));
    expect(sets.map((x) => x.weightKg)).toEqual([40, 45]);
  });

  it("filtra ejercicios ajenos o inexistentes", async () => {
    expect(await filterVisibleExerciseIds(db, userId, ["ajeno", "press", "nada", "press"])).toEqual(["press", "press"]);
    expect(await filterVisibleExerciseIds(db, otherId, ["ajeno"])).toEqual(["ajeno"]);
  });

  it("el total del día cuadra con comidas simultáneas y borrados", async () => {
    const date = "2026-01-06";
    const meal = (kcal: number) => ({ userId, date, mealType: "lunch", title: "M", kcal, proteinG: 10, carbsG: 0, fatG: 0 });
    await Promise.all([insertMealDb(db, meal(100)), insertMealDb(db, meal(200)), insertMealDb(db, meal(300))]);
    const where = and(eq(s.intakeLogs.userId, userId), eq(s.intakeLogs.date, date));
    expect((await db.select().from(s.intakeLogs).where(where))[0].kcal).toBe(600);
    const meals = await db.select().from(s.mealLogs).where(eq(s.mealLogs.userId, userId));
    expect(await deleteMealDb(db, otherId, meals[0].id)).toBe(false);
    for (const m of meals) expect(await deleteMealDb(db, userId, m.id)).toBe(true);
    expect(await db.select().from(s.intakeLogs).where(where)).toEqual([]);
  });
});
