import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import * as s from "../db/schema";
import type { DB } from "../db";
import { setValuesChanged } from "./sets";

/**
 * Bloquea la fila del usuario hasta el final de la transacción, para poner en fila
 * operaciones suyas que leen y luego escriben (doble pulsación, dos pestañas…).
 */
export async function lockUser(tx: DB, userId: number) {
  await tx.select({ id: s.users.id }).from(s.users).where(eq(s.users.id, userId)).for("no key update");
}

type SetRow = { position: number; reps: number; weightKg: number; type: string };

/** Sustituye las series de un ejercicio de sesión. false = el ejercicio ya no existe. */
export async function replaceSessionSets(db: DB, sessionExerciseId: number, rows: (SetRow & { completed: boolean })[]): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: s.sessionExercises.id })
      .from(s.sessionExercises)
      .where(eq(s.sessionExercises.id, sessionExerciseId))
      .for("no key update");
    if (!row) return false;
    await tx.delete(s.sessionSets).where(eq(s.sessionSets.sessionExerciseId, sessionExerciseId));
    if (rows.length) await tx.insert(s.sessionSets).values(rows.map((x) => ({ ...x, sessionExerciseId })));
    return true;
  });
}

/** Sustituye las series (y el descanso) de un ejercicio de rutina. false = el ejercicio ya no existe. */
export async function replaceRoutineSets(db: DB, routineExerciseId: number, rows: SetRow[], restSeconds?: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: s.routineExercises.id })
      .from(s.routineExercises)
      .where(eq(s.routineExercises.id, routineExerciseId))
      .for("no key update");
    if (!row) return false;
    const before = await tx
      .select({ reps: s.routineSets.reps, weightKg: s.routineSets.weightKg })
      .from(s.routineSets)
      .where(eq(s.routineSets.routineExerciseId, routineExerciseId))
      .orderBy(asc(s.routineSets.position), asc(s.routineSets.id));
    const setsUpdatedAt = setValuesChanged(before, rows) ? new Date() : undefined;
    await tx.delete(s.routineSets).where(eq(s.routineSets.routineExerciseId, routineExerciseId));
    if (rows.length) await tx.insert(s.routineSets).values(rows.map((x) => ({ ...x, routineExerciseId })));
    if (restSeconds !== undefined || setsUpdatedAt) await tx.update(s.routineExercises).set({ restSeconds, setsUpdatedAt }).where(eq(s.routineExercises.id, routineExerciseId));
    return true;
  });
}

/** Deja solo los ids del catálogo o del propio usuario, en el mismo orden. */
export async function filterVisibleExerciseIds(db: DB, userId: number, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: s.exercises.id })
    .from(s.exercises)
    .where(and(inArray(s.exercises.id, ids), or(isNull(s.exercises.ownerId), eq(s.exercises.ownerId, userId))));
  const visible = new Set(rows.map((r) => r.id));
  return ids.filter((id) => visible.has(id));
}
