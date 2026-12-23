import { and, eq } from "drizzle-orm";
import * as s from "../db/schema";
import type { DB } from "../db";
import { summarizeDailyMeals } from "./meals";
import { lockUser } from "./workout-db";

/**
 * Recalcula las kcal y macros del día a partir de sus comidas. Llamar dentro de una transacción con `lockUser`.
 * Un total escrito a mano se respeta mientras las comidas registradas no lo superen.
 */
async function syncIntakeFromMeals(tx: DB, userId: number, date: string) {
  const rows = await tx
    .select({ kcal: s.mealLogs.kcal, proteinG: s.mealLogs.proteinG, carbsG: s.mealLogs.carbsG, fatG: s.mealLogs.fatG })
    .from(s.mealLogs)
    .where(and(eq(s.mealLogs.userId, userId), eq(s.mealLogs.date, date)));
  const sum = summarizeDailyMeals(rows);
  if (rows.length > 0) {
    const [current] = await tx
      .select({ kcal: s.intakeLogs.kcal, source: s.intakeLogs.source })
      .from(s.intakeLogs)
      .where(and(eq(s.intakeLogs.userId, userId), eq(s.intakeLogs.date, date)));
    const keepManual = current?.source === "manual" && current.kcal >= sum.kcal;
    const values = {
      kcal: keepManual ? current.kcal : sum.kcal,
      proteinG: sum.proteinG,
      carbsG: sum.carbsG,
      fatG: sum.fatG,
      source: keepManual ? "manual" : "meals",
    };
    await tx
      .insert(s.intakeLogs)
      .values({ userId, date, ...values })
      .onConflictDoUpdate({ target: [s.intakeLogs.userId, s.intakeLogs.date], set: values });
  } else {
    await tx
      .delete(s.intakeLogs)
      .where(and(eq(s.intakeLogs.userId, userId), eq(s.intakeLogs.date, date), eq(s.intakeLogs.source, "meals")));
  }
  return sum;
}

/** Guarda una comida y actualiza el total del día, todo o nada. */
export async function insertMealDb(db: DB, meal: typeof s.mealLogs.$inferInsert) {
  return db.transaction(async (tx) => {
    await lockUser(tx, meal.userId);
    await tx.insert(s.mealLogs).values(meal);
    return syncIntakeFromMeals(tx, meal.userId, meal.date);
  });
}

/** Borra una comida del usuario y actualiza el total del día. false = no existía. */
export async function deleteMealDb(db: DB, userId: number, mealId: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const [row] = await tx
      .delete(s.mealLogs)
      .where(and(eq(s.mealLogs.id, mealId), eq(s.mealLogs.userId, userId)))
      .returning({ date: s.mealLogs.date });
    if (!row) return false;
    await syncIntakeFromMeals(tx, userId, row.date);
    return true;
  });
}
