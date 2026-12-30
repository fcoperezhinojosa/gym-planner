"use server";

import bcrypt from "bcryptjs";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, max, sql } from "drizzle-orm";
import { refresh, updateTag } from "next/cache";
import { RedirectType, redirect } from "next/navigation";
import { after } from "next/server";
import { getDb, schema as s, type DB } from "@/db";
import { endSession, requireUser, startSession } from "@/lib/auth";
import { isValidISODate, todayISO } from "@/lib/dates";
import {
  ACTIVITY_TYPES,
  estimateKcal,
  estimateWalkingKcalFromKm,
  isIntensity,
  metFor,
  stepsToKm,
  walkingDurationMin,
  type Intensity,
} from "@/lib/kcal";
import { isSex } from "@/lib/energy";
import {
  isUnwellStatus,
  isWellbeingSeverity,
  isWellbeingStatus,
  normalizeWellbeingEnergy,
  normalizeWellbeingTags,
} from "@/lib/wellbeing";
import { normalizeSlot, planSwapOverrides, type DayKind } from "@/lib/schedule";
import { generateToken } from "@/lib/api-tokens";
import { cacheTags } from "@/lib/cache-tags";
import { lastSetsByExercise, type LastSets } from "@/lib/data";
import { prefillSets } from "@/lib/sets";
import { isValidTimeZone } from "@/lib/reminders";
import { isValidWorkoutTone, normalizeWorkoutMinute } from "@/lib/workout-motivation";
import { GOAL_OPTIONS, isGoalType, isRirLevel } from "@/lib/goals";
import { isMealType } from "@/lib/meals";
import { deleteMealDb, insertMealDb } from "@/lib/meals-db";
import { EQUIPMENT, MUSCLES } from "@/lib/labels";
import { isDbId, own, parseNum, stripNul } from "@/lib/parse";
import { filterVisibleExerciseIds, lockUser, replaceRoutineSets, replaceSessionSets } from "@/lib/workout-db";
import type { CoachActionPayload } from "@/lib/coach-rules";
import { encryptSecret, maskApiKey } from "@/lib/ai/crypto";
import { DEFAULT_GEMINI_MODEL, formatAiError, resolveUserModel, verifyGeminiConnection } from "@/lib/ai/provider";
import { applyOnboardingPlanDb, ONBOARDING_VERSION, skipOnboardingDb } from "@/lib/onboarding-service";
import { isExperienceLevel, type ExperienceLevel } from "@/lib/onboarding-templates";
import { trackProductEvent, type ProductEventName } from "@/lib/product-events";
import {
  isProtocolCategory,
  sanitizeLabMarkers,
  sanitizeOptionalFloat,
  sanitizeOptionalInt,
} from "@/lib/health-history";

export type FormState = { error?: string; ok?: boolean } | undefined;

/** Registra el evento después de responder: la analítica no debe retrasar al usuario. */
function trackAfter(userId: number, event: ProductEventName, props: Record<string, unknown> = {}) {
  after(() => trackProductEvent(userId, event, props));
}

const num = (v: FormDataEntryValue | null, fallback = 0) => parseNum(v, fallback);
const str = (v: FormDataEntryValue | null) => stripNul(String(v ?? "")).trim();
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ───────────── Auth ───────────── */

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form.get("email")).toLowerCase();
  const password = str(form.get("password"));
  const db = await getDb();
  const [u] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) return { error: "Email o contraseña incorrectos" };
  await startSession(u.id);
  redirect("/");
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const name = str(form.get("name"));
  const email = str(form.get("email")).toLowerCase();
  const password = str(form.get("password"));
  const invite = str(form.get("invite"));
  const bodyWeightKg = clamp(num(form.get("weight"), 75), 30, 250);
  if (process.env.INVITE_CODE && invite !== process.env.INVITE_CODE) return { error: "Código de invitación incorrecto" };
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: "Nombre y email válidos, por favor" };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres" };
  const db = await getDb();
  const [exists] = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, email));
  if (exists) return { error: "Ya existe una cuenta con ese email" };
  const [u] = await db
    .insert(s.users)
    .values({ name, email, bodyWeightKg, passwordHash: await bcrypt.hash(password, 10) })
    .onConflictDoNothing({ target: s.users.email })
    .returning({ id: s.users.id });
  // Dos registros simultáneos con el mismo email: el segundo no inserta nada.
  if (!u) return { error: "Ya existe una cuenta con ese email" };
  await startSession(u.id);
  redirect("/onboarding");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(form.get("name")) || user.name;
  const bodyWeightKg = clamp(num(form.get("weight"), user.bodyWeightKg), 30, 250);
  const sexRaw = str(form.get("sex"));
  const sex = isSex(sexRaw) ? sexRaw : null;
  const optInt = (k: string, min: number, max: number) => {
    const v = Math.round(num(form.get(k), NaN));
    return Number.isFinite(v) && v >= min && v <= max ? v : null;
  };
  const thisYear = Number(todayISO(new Date(), user.reminderTimeZone).slice(0, 4));
  const birthYear = optInt("birthYear", thisYear - 100, thisYear - 12);
  const heightCm = optInt("heightCm", 120, 230);
  const dailyIntakeKcal = optInt("dailyIntakeKcal", 800, 6000);
  const defaultRestSeconds = clamp(Math.round(num(form.get("defaultRestSeconds"), 60)), 0, 600);
  const db = await getDb();
  await db.update(s.users).set({ name, bodyWeightKg, sex, birthYear, heightCm, dailyIntakeKcal, defaultRestSeconds }).where(eq(s.users.id, user.id));
  const today = todayISO(new Date(), user.reminderTimeZone);
  await db
    .insert(s.bodyWeightLogs)
    .values({ userId: user.id, date: today, weightKg: bodyWeightKg })
    .onConflictDoUpdate({ target: [s.bodyWeightLogs.userId, s.bodyWeightLogs.date], set: { weightKg: bodyWeightKg } });
  updateTag(cacheTags.userProfile(user.id));
  updateTag(cacheTags.goals(user.id));
  refresh();
  return { ok: true };
}

/* ───────────── Ownership helpers ───────────── */

async function ownRoutine(userId: number, routineId: number) {
  const db = await getDb();
  const [r] = await db.select({ id: s.routines.id }).from(s.routines).where(and(eq(s.routines.id, routineId), eq(s.routines.userId, userId)));
  if (!r) throw new Error("Rutina no encontrada");
}

async function ownRoutineExercise(userId: number, reId: number) {
  const db = await getDb();
  const [r] = await db
    .select({ id: s.routineExercises.id, routineId: s.routineExercises.routineId })
    .from(s.routineExercises)
    .innerJoin(s.routines, eq(s.routines.id, s.routineExercises.routineId))
    .where(and(eq(s.routineExercises.id, reId), eq(s.routines.userId, userId)));
  if (!r) throw new Error("Ejercicio no encontrado");
  return r;
}

async function ownSession(userId: number, sessionId: number) {
  const db = await getDb();
  const [r] = await db
    .select()
    .from(s.workoutSessions)
    .where(and(eq(s.workoutSessions.id, sessionId), eq(s.workoutSessions.userId, userId)));
  if (!r) throw new Error("Sesión no encontrada");
  return r;
}

async function findOwnedSessionExercise(userId: number, seId: number) {
  const db = await getDb();
  const [r] = await db
    .select({
      id: s.sessionExercises.id,
      sessionId: s.sessionExercises.sessionId,
      endedAt: s.workoutSessions.endedAt,
    })
    .from(s.sessionExercises)
    .innerJoin(s.workoutSessions, eq(s.workoutSessions.id, s.sessionExercises.sessionId))
    .where(and(eq(s.sessionExercises.id, seId), eq(s.workoutSessions.userId, userId)));
  return r ?? null;
}

type SetInput = { reps: number; weightKg: number; type?: string; completed?: boolean };
function cleanSets(sets: SetInput[]) {
  return sets.slice(0, 30).map((x, i) => ({
    position: i,
    reps: clamp(Math.round(Number(x.reps) || 0), 0, 1000),
    weightKg: clamp(Math.round((Number(x.weightKg) || 0) * 100) / 100, 0, 1000),
    type: ["normal", "warmup", "dropset", "failure"].includes(x.type ?? "") ? x.type! : "normal",
    completed: Boolean(x.completed),
  }));
}

/* ───────────── Rutinas ───────────── */

const DEFAULT_ROUTINE_COLOR = "#2f55f4";

export async function createRoutine(form: FormData) {
  const user = await requireUser();
  const name = str(form.get("name")) || "Nueva rutina";
  const color = /^#[0-9a-f]{6}$/i.test(str(form.get("color"))) ? str(form.get("color")) : DEFAULT_ROUTINE_COLOR;
  const db = await getDb();
  const [r] = await db.insert(s.routines).values({ userId: user.id, name, color }).returning({ id: s.routines.id });
  updateTag(cacheTags.routines(user.id));
  updateTag(cacheTags.routineOptions(user.id));
  redirect(`/rutinas/${r.id}`);
}

export async function updateRoutine(routineId: number, data: { name?: string; color?: string; notes?: string }) {
  const user = await requireUser();
  await ownRoutine(user.id, routineId);
  const db = await getDb();
  const patch: Partial<typeof s.routines.$inferInsert> = {};
  if (data.name?.trim()) patch.name = data.name.trim().slice(0, 80);
  if (data.color && /^#[0-9a-f]{6}$/i.test(data.color)) patch.color = data.color;
  if (data.notes !== undefined) patch.notes = data.notes.slice(0, 2000);
  if (Object.keys(patch).length) await db.update(s.routines).set(patch).where(eq(s.routines.id, routineId));
  updateTag(cacheTags.routine(routineId));
  updateTag(cacheTags.routines(user.id));
  if (patch.name !== undefined || patch.color !== undefined) {
    updateTag(cacheTags.routineOptions(user.id));
    updateTag(cacheTags.calendar(user.id));
  }
  refresh();
}

export async function deleteRoutine(routineId: number) {
  const user = await requireUser();
  const db = await getDb();
  const affectedSessions = await db
    .select({ id: s.workoutSessions.id })
    .from(s.workoutSessions)
    .where(and(eq(s.workoutSessions.userId, user.id), eq(s.workoutSessions.routineId, routineId)));
  await db.delete(s.routines).where(and(eq(s.routines.id, routineId), eq(s.routines.userId, user.id)));
  updateTag(cacheTags.routine(routineId));
  updateTag(cacheTags.routines(user.id));
  updateTag(cacheTags.routineOptions(user.id));
  updateTag(cacheTags.plan(user.id));
  updateTag(cacheTags.calendar(user.id));
  for (const sess of affectedSessions) updateTag(cacheTags.session(sess.id));
  redirect("/rutinas", RedirectType.replace);
}

export async function duplicateRoutine(routineId: number) {
  const user = await requireUser();
  const db = await getDb();
  const [src] = await db.select().from(s.routines).where(and(eq(s.routines.id, routineId), eq(s.routines.userId, user.id)));
  if (!src) throw new Error("Rutina no encontrada");
  const copyId = await db.transaction(async (tx) => {
    const [copy] = await tx
      .insert(s.routines)
      .values({ userId: user.id, name: `${src.name} (copia)`, color: src.color, notes: src.notes })
      .returning({ id: s.routines.id });
    const exs = await tx
      .select()
      .from(s.routineExercises)
      .where(eq(s.routineExercises.routineId, routineId))
      .orderBy(asc(s.routineExercises.position), asc(s.routineExercises.id));
    if (exs.length) {
      const [allSets, insertedExs] = await Promise.all([
        tx
          .select()
          .from(s.routineSets)
          .where(inArray(s.routineSets.routineExerciseId, exs.map((e) => e.id)))
          .orderBy(asc(s.routineSets.position), asc(s.routineSets.id)),
        tx
          .insert(s.routineExercises)
          .values(exs.map((e) => ({ routineId: copy.id, exerciseId: e.exerciseId, position: e.position, restSeconds: e.restSeconds, notes: e.notes, setsUpdatedAt: e.setsUpdatedAt })))
          .returning({ id: s.routineExercises.id }),
      ]);
      const setsByEx = new Map<number, typeof allSets>();
      for (const x of allSets) {
        const arr = setsByEx.get(x.routineExerciseId);
        if (arr) arr.push(x);
        else setsByEx.set(x.routineExerciseId, [x]);
      }
      const setRows = exs.flatMap((e, idx) => {
        const routineExerciseId = insertedExs[idx].id;
        return (setsByEx.get(e.id) ?? []).map((x, k) => ({
          routineExerciseId,
          position: k,
          reps: x.reps,
          weightKg: x.weightKg,
          type: x.type,
        }));
      });
      if (setRows.length) await tx.insert(s.routineSets).values(setRows);
    }
    return copy.id;
  });
  updateTag(cacheTags.routines(user.id));
  updateTag(cacheTags.routineOptions(user.id));
  redirect(`/rutinas/${copyId}`);
}

export async function addExercisesToRoutine(routineId: number, exerciseIds: string[]) {
  const user = await requireUser();
  await ownRoutine(user.id, routineId);
  if (!exerciseIds.length) return;
  const db = await getDb();
  const ids = await filterVisibleExerciseIds(db, user.id, exerciseIds.slice(0, 30));
  if (!ids.length) throw new Error("Ejercicio no encontrado");
  const last = await lastSetsByExercise(user.id, ids);
  await db.transaction(async (tx) => {
    await tx.select({ id: s.routines.id }).from(s.routines).where(eq(s.routines.id, routineId)).for("no key update");
    const [{ m }] = await tx.select({ m: max(s.routineExercises.position) }).from(s.routineExercises).where(eq(s.routineExercises.routineId, routineId));
    const startPos = (m ?? -1) + 1;
    const inserted = await tx
      .insert(s.routineExercises)
      .values(ids.map((exerciseId, i) => ({ routineId, exerciseId, position: startPos + i, restSeconds: user.defaultRestSeconds })))
      .returning({ id: s.routineExercises.id });
    const setRows = ids.flatMap((exerciseId, idx) => {
      const prev = last.get(exerciseId)?.sets;
      const sets = prev?.length ? prev.map((x) => ({ reps: x.reps, weightKg: x.weightKg })) : [0, 1, 2].map(() => ({ reps: 10, weightKg: 0 }));
      return sets.map((x, k) => ({ routineExerciseId: inserted[idx].id, position: k, reps: x.reps, weightKg: x.weightKg }));
    });
    if (setRows.length) await tx.insert(s.routineSets).values(setRows);
  });
  updateTag(cacheTags.routine(routineId));
  updateTag(cacheTags.routines(user.id));
  refresh();
}

export async function removeRoutineExercise(reId: number) {
  const user = await requireUser();
  const { routineId } = await ownRoutineExercise(user.id, reId);
  const db = await getDb();
  await db.delete(s.routineExercises).where(eq(s.routineExercises.id, reId));
  updateTag(cacheTags.routine(routineId));
  updateTag(cacheTags.routines(user.id));
  refresh();
}

export async function moveRoutineExercise(reId: number, dir: -1 | 1) {
  const user = await requireUser();
  const { routineId } = await ownRoutineExercise(user.id, reId);
  const db = await getDb();
  const list = await db.select().from(s.routineExercises).where(eq(s.routineExercises.routineId, routineId)).orderBy(asc(s.routineExercises.position), asc(s.routineExercises.id));
  const i = list.findIndex((x) => x.id === reId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  const updates = list.map((x, k) => ({ id: x.id, pos: k })).filter((u, k) => list[k].position !== u.pos);
  if (updates.length) {
    const cases = updates.map((u) => sql`when ${u.id}::int then ${u.pos}::int`);
    await db
      .update(s.routineExercises)
      .set({ position: sql`case ${s.routineExercises.id} ${sql.join(cases, sql` `)} end` })
      .where(inArray(s.routineExercises.id, updates.map((u) => u.id)));
  }
  updateTag(cacheTags.routine(routineId));
  updateTag(cacheTags.routines(user.id)); // el resumen del Coach respeta el orden de los ejercicios
  refresh();
}

export async function saveRoutineSets(reId: number, sets: SetInput[], restSeconds?: number) {
  const user = await requireUser();
  const { routineId } = await ownRoutineExercise(user.id, reId);
  const db = await getDb();
  const rows = cleanSets(sets).map((x) => ({ position: x.position, reps: x.reps, weightKg: x.weightKg, type: x.type }));
  await replaceRoutineSets(db, reId, rows, restSeconds === undefined ? undefined : clamp(Math.round(restSeconds) || 0, 0, 900));
  updateTag(cacheTags.routine(routineId));
  updateTag(cacheTags.routines(user.id));
}

export async function saveRoutineExerciseNotes(reId: number, notes: string) {
  const user = await requireUser();
  const { routineId } = await ownRoutineExercise(user.id, reId);
  const db = await getDb();
  const clean = notes.trim().slice(0, 500) || null;
  await db.update(s.routineExercises).set({ notes: clean }).where(eq(s.routineExercises.id, reId));
  updateTag(cacheTags.routine(routineId));
}

/* ───────────── Plan ───────────── */

export async function savePlan(form: FormData) {
  const user = await requireUser();
  const name = str(form.get("name")) || "Mi plan";
  const startDate = isValidISODate(str(form.get("startDate"))) ? str(form.get("startDate")) : todayISO(new Date(), user.reminderTimeZone);
  const cycleWeeks = clamp(Math.round(num(form.get("cycleWeeks"), 1)), 1, 8);
  const db = await getDb();
  const [plan] = await db.select().from(s.plans).where(and(eq(s.plans.userId, user.id), eq(s.plans.isActive, true))).limit(1);
  if (plan) {
    await db.transaction(async (tx) => {
      await tx.update(s.plans).set({ name, startDate, cycleWeeks }).where(eq(s.plans.id, plan.id));
      await tx.delete(s.planDays).where(and(eq(s.planDays.planId, plan.id), sql`${s.planDays.weekIndex} >= ${cycleWeeks}`));
    });
  } else {
    await db.insert(s.plans).values({ userId: user.id, name, startDate, cycleWeeks });
  }
  updateTag(cacheTags.plan(user.id));
  updateTag(cacheTags.calendar(user.id));
  trackAfter(user.id, "plan_saved", { cycleWeeks });
  refresh();
}

type SlotInput = {
  kind: "workout" | "rest" | "activity";
  routineId?: number | null;
  activityType?: string | null;
  extraActivities?: string[] | null;
  label?: string | null;
};

async function validSlot(userId: number, input: SlotInput) {
  if (!["workout", "rest", "activity"].includes(input.kind)) throw new Error("Tipo de día no válido");
  const extras = Array.isArray(input.extraActivities) ? input.extraActivities.map(String) : [];
  if (extras.some((a) => a === "gym" || !own(ACTIVITY_TYPES, a))) throw new Error("Actividad no válida");
  const slot = normalizeSlot({
    kind: input.kind,
    routineId: input.kind === "workout" ? (input.routineId ?? null) : null,
    activityType: input.kind === "activity" ? (input.activityType ?? null) : null,
    extraActivities: extras,
    label: input.label?.trim().slice(0, 60) || null,
  });
  if (slot.kind === "workout") {
    if (!slot.routineId) throw new Error("Elige una rutina");
    await ownRoutine(userId, slot.routineId);
  }
  if (slot.kind === "activity" && !own(ACTIVITY_TYPES, slot.activityType)) throw new Error("Actividad no válida");
  return slot;
}

export async function setPlanDay(weekIndex: number, weekday: number, slot: SlotInput) {
  const user = await requireUser();
  const db = await getDb();
  const [plan] = await db.select().from(s.plans).where(and(eq(s.plans.userId, user.id), eq(s.plans.isActive, true))).limit(1);
  if (!plan) throw new Error("Crea primero el plan");
  if (weekIndex < 0 || weekIndex >= plan.cycleWeeks || weekday < 1 || weekday > 7) throw new Error("Día no válido");
  const v = await validSlot(user.id, slot);
  await db
    .insert(s.planDays)
    .values({ planId: plan.id, weekIndex, weekday, ...v })
    .onConflictDoUpdate({ target: [s.planDays.planId, s.planDays.weekIndex, s.planDays.weekday], set: v });
  updateTag(cacheTags.plan(user.id));
  updateTag(cacheTags.calendar(user.id));
  refresh();
}

export async function setOverride(date: string, slot: SlotInput | null) {
  const user = await requireUser();
  if (!isValidISODate(date)) throw new Error("Fecha no válida");
  const db = await getDb();
  if (!slot) {
    await db.delete(s.calendarOverrides).where(and(eq(s.calendarOverrides.userId, user.id), eq(s.calendarOverrides.date, date)));
  } else {
    const v = await validSlot(user.id, slot);
    await db
      .insert(s.calendarOverrides)
      .values({ userId: user.id, date, ...v })
      .onConflictDoUpdate({ target: [s.calendarOverrides.userId, s.calendarOverrides.date], set: v });
  }
  updateTag(cacheTags.calendar(user.id));
  refresh();
}

export async function swapCalendarDays(
  fromDate: string,
  toDate: string,
): Promise<{ ok: true; changed: boolean } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isValidISODate(fromDate) || !isValidISODate(toDate)) {
    return { ok: false, error: "Fechas no válidas" };
  }
  if (fromDate === toDate) {
    return { ok: true, changed: false };
  }
  const today = todayISO(new Date(), user.reminderTimeZone);
  if (fromDate < today || toDate < today) {
    return { ok: false, error: "Solo se pueden mover días de hoy en adelante" };
  }

  const db = await getDb();
  const dates = [fromDate, toDate];
  const [[plan], existingOverrides, finishedSessions, existingActivities, wellbeingRows] = await Promise.all([
    db
      .select()
      .from(s.plans)
      .where(and(eq(s.plans.userId, user.id), eq(s.plans.isActive, true)))
      .orderBy(desc(s.plans.id))
      .limit(1),
    db
      .select()
      .from(s.calendarOverrides)
      .where(and(eq(s.calendarOverrides.userId, user.id), inArray(s.calendarOverrides.date, dates))),
    db
      .select({ date: s.workoutSessions.date })
      .from(s.workoutSessions)
      .where(
        and(
          eq(s.workoutSessions.userId, user.id),
          inArray(s.workoutSessions.date, dates),
          isNotNull(s.workoutSessions.endedAt),
        ),
      )
      .limit(1),
    db
      .select({ date: s.activities.date })
      .from(s.activities)
      .where(and(eq(s.activities.userId, user.id), inArray(s.activities.date, dates)))
      .limit(1),
    db
      .select({ date: s.wellbeingLogs.date, status: s.wellbeingLogs.status })
      .from(s.wellbeingLogs)
      .where(and(eq(s.wellbeingLogs.userId, user.id), inArray(s.wellbeingLogs.date, dates))),
  ]);

  if (finishedSessions.length > 0 || existingActivities.length > 0) {
    return { ok: false, error: "No se puede mover un día que ya tiene entreno o actividad registrada" };
  }
  if (wellbeingRows.some((w) => isWellbeingStatus(w.status) && isUnwellStatus(w.status))) {
    return { ok: false, error: "No se puede mover un día marcado como enfermo o lesionado" };
  }

  const planDays = plan
    ? (await db.select().from(s.planDays).where(eq(s.planDays.planId, plan.id))).map((d) => ({
        ...d,
        kind: d.kind as DayKind,
      }))
    : [];

  const overrides = existingOverrides.map((o) => ({ ...o, kind: o.kind as DayKind }));
  const swap = planSwapOverrides(fromDate, toDate, plan ?? null, planDays, overrides);
  if (!swap.changed) {
    return { ok: true, changed: false };
  }

  await db.transaction(async (tx) => {
    const writes: [string, typeof swap.from][] = [
      [fromDate, swap.from],
      [toDate, swap.to],
    ];
    for (const [date, slot] of writes) {
      if (!slot) {
        await tx
          .delete(s.calendarOverrides)
          .where(and(eq(s.calendarOverrides.userId, user.id), eq(s.calendarOverrides.date, date)));
      } else {
        await tx
          .insert(s.calendarOverrides)
          .values({ userId: user.id, date, ...slot })
          .onConflictDoUpdate({
            target: [s.calendarOverrides.userId, s.calendarOverrides.date],
            set: slot,
          });
      }
    }
  });

  updateTag(cacheTags.calendar(user.id));
  refresh();
  return { ok: true, changed: true };
}

/* ───────────── Sesiones ───────────── */

async function copySessionExercisesToRoutine(db: DB, sessionId: number, targetRoutineId: number, replaceExisting: boolean) {
  const sessionExs = await db
    .select()
    .from(s.sessionExercises)
    .where(eq(s.sessionExercises.sessionId, sessionId))
    .orderBy(asc(s.sessionExercises.position), asc(s.sessionExercises.id));
  const allSets = sessionExs.length
    ? await db
        .select()
        .from(s.sessionSets)
        .where(inArray(s.sessionSets.sessionExerciseId, sessionExs.map((e) => e.id)))
        .orderBy(asc(s.sessionSets.position), asc(s.sessionSets.id))
    : [];
  const setsByEx = new Map<number, typeof allSets>();
  for (const x of allSets) {
    const arr = setsByEx.get(x.sessionExerciseId);
    if (arr) arr.push(x);
    else setsByEx.set(x.sessionExerciseId, [x]);
  }
  if (replaceExisting) {
    await db.delete(s.routineExercises).where(eq(s.routineExercises.routineId, targetRoutineId));
  }
  if (!sessionExs.length) return;
  const insertedExs = await db
    .insert(s.routineExercises)
    .values(sessionExs.map((se, i) => ({ routineId: targetRoutineId, exerciseId: se.exerciseId, position: i, restSeconds: se.restSeconds, notes: se.notes })))
    .returning({ id: s.routineExercises.id });
  const setRows = sessionExs.flatMap((se, idx) => {
    const routineExerciseId = insertedExs[idx].id;
    return (setsByEx.get(se.id) ?? []).map((x, k) => ({
      routineExerciseId,
      position: k,
      reps: x.reps,
      weightKg: x.weightKg,
      type: x.type,
    }));
  });
  if (setRows.length) await db.insert(s.routineSets).values(setRows);
}

async function createRoutineCopyFromSession(db: DB, userId: number, session: { id: number; routineId: number | null }, name: string) {
  const srcRoutine = session.routineId ? (await db.select().from(s.routines).where(eq(s.routines.id, session.routineId)))[0] : null;
  const [newRoutine] = await db
    .insert(s.routines)
    .values({ userId, name: name.trim().slice(0, 100), color: srcRoutine?.color ?? DEFAULT_ROUTINE_COLOR })
    .returning({ id: s.routines.id });
  await copySessionExercisesToRoutine(db, session.id, newRoutine.id, false);
  return newRoutine.id;
}

export async function startWorkout(routineId: number | null, date?: string) {
  const user = await requireUser();
  const db = await getDb();
  const day = date && isValidISODate(date) ? date : todayISO(new Date(), user.reminderTimeZone);
  const [[routine], exs] = await Promise.all([
    routineId
      ? db.select().from(s.routines).where(and(eq(s.routines.id, routineId), eq(s.routines.userId, user.id)))
      : Promise.resolve([]),
    routineId
      ? db
          .select()
          .from(s.routineExercises)
          .where(eq(s.routineExercises.routineId, routineId))
          .orderBy(asc(s.routineExercises.position), asc(s.routineExercises.id))
      : Promise.resolve([]),
  ]);
  let name = "Entrenamiento libre";
  let template: { exerciseId: string; restSeconds: number; notes: string | null; setsUpdatedAt: Date | null; sets: { reps: number; weightKg: number; type: string }[] }[] = [];
  let last = new Map<string, LastSets>();
  if (routineId) {
    if (!routine) throw new Error("Rutina no encontrada");
    name = routine.name;
    if (exs.length) {
      const [sets, lastMap] = await Promise.all([
        db.select().from(s.routineSets).where(inArray(s.routineSets.routineExerciseId, exs.map((e) => e.id))).orderBy(asc(s.routineSets.position)),
        lastSetsByExercise(user.id, exs.map((e) => e.exerciseId)),
      ]);
      last = lastMap;
      const setsByEx = new Map<number, typeof sets>();
      for (const x of sets) {
        const arr = setsByEx.get(x.routineExerciseId);
        if (arr) arr.push(x);
        else setsByEx.set(x.routineExerciseId, [x]);
      }
      template = exs.map((e) => ({
        exerciseId: e.exerciseId,
        restSeconds: e.restSeconds,
        notes: e.notes,
        setsUpdatedAt: e.setsUpdatedAt,
        sets: setsByEx.get(e.id) ?? [],
      }));
    }
  }
  const session = await db.transaction(async (tx) => {
    await lockUser(tx, user.id);
    // Evita sesiones duplicadas por doble pulsación rápida.
    const recentCutoff = new Date(Date.now() - 10_000);
    const [recent] = await tx
      .select({ id: s.workoutSessions.id })
      .from(s.workoutSessions)
      .where(
        and(
          eq(s.workoutSessions.userId, user.id),
          eq(s.workoutSessions.date, day),
          isNull(s.workoutSessions.endedAt),
          gte(s.workoutSessions.startedAt, recentCutoff),
          routineId === null ? isNull(s.workoutSessions.routineId) : eq(s.workoutSessions.routineId, routineId),
        ),
      )
      .orderBy(desc(s.workoutSessions.startedAt))
      .limit(1);
    if (recent) return { id: recent.id, created: false };
    const [session] = await tx.insert(s.workoutSessions).values({ userId: user.id, routineId, name, date: day }).returning({ id: s.workoutSessions.id });
    if (template.length) {
      const insertedExs = await tx
        .insert(s.sessionExercises)
        .values(template.map((t, i) => ({ sessionId: session.id, exerciseId: t.exerciseId, position: i, restSeconds: t.restSeconds, notes: t.notes })))
        .returning({ id: s.sessionExercises.id });
      // Prellenado: mismo nº de series que la plantilla; pesos/reps de la última vez (o de la rutina, si se cambió después).
      const setRows = template.flatMap((t, idx) => {
        const sessionExerciseId = insertedExs[idx].id;
        return prefillSets(t.sets, last.get(t.exerciseId), t.setsUpdatedAt).map((x, k) => ({
          sessionExerciseId,
          position: k,
          reps: x.reps,
          weightKg: x.weightKg,
          type: x.type,
        }));
      });
      if (setRows.length) await tx.insert(s.sessionSets).values(setRows);
    }
    return { id: session.id, created: true };
  });
  if (!session.created) redirect(`/sesion/${session.id}`);
  updateTag(cacheTags.openSession(user.id));
  updateTag(cacheTags.calendar(user.id));
  trackAfter(user.id, "workout_started", { routineId: routineId ?? null });
  redirect(`/sesion/${session.id}`);
}

export async function addExercisesToSession(sessionId: number, exerciseIds: string[]) {
  const user = await requireUser();
  const session = await ownSession(user.id, sessionId);
  if (!exerciseIds.length) return;
  const db = await getDb();
  const ids = await filterVisibleExerciseIds(db, user.id, exerciseIds.slice(0, 30));
  if (!ids.length) throw new Error("Ejercicio no encontrado");
  const last = await lastSetsByExercise(user.id, ids, sessionId);
  await db.transaction(async (tx) => {
    await tx.select({ id: s.workoutSessions.id }).from(s.workoutSessions).where(eq(s.workoutSessions.id, sessionId)).for("no key update");
    const [{ m }] = await tx.select({ m: max(s.sessionExercises.position) }).from(s.sessionExercises).where(eq(s.sessionExercises.sessionId, sessionId));
    const startPos = (m ?? -1) + 1;
    const inserted = await tx
      .insert(s.sessionExercises)
      .values(ids.map((exerciseId, i) => ({ sessionId, exerciseId, position: startPos + i, restSeconds: user.defaultRestSeconds })))
      .returning({ id: s.sessionExercises.id });
    const setRows = ids.flatMap((exerciseId, idx) => {
      const prev = last.get(exerciseId)?.sets;
      const sets = prev?.length ? prev : [0, 1, 2].map(() => ({ reps: 10, weightKg: 0 }));
      return sets.map((x, k) => ({ sessionExerciseId: inserted[idx].id, position: k, reps: x.reps, weightKg: x.weightKg }));
    });
    if (setRows.length) await tx.insert(s.sessionSets).values(setRows);
  });
  updateTag(cacheTags.session(sessionId));
  if (session.endedAt !== null) updateTag(cacheTags.analytics(user.id));
  refresh();
}

export async function removeSessionExercise(seId: number) {
  const user = await requireUser();
  const owned = await findOwnedSessionExercise(user.id, seId);
  if (owned) {
    const db = await getDb();
    await db.delete(s.sessionExercises).where(eq(s.sessionExercises.id, seId));
    updateTag(cacheTags.session(owned.sessionId));
    if (owned.endedAt !== null) updateTag(cacheTags.analytics(user.id));
  }
  refresh();
}

export async function saveSessionSets(seId: number, sets: SetInput[]): Promise<{ ok: true } | { ok: false; missing: true }> {
  const user = await requireUser();
  const owned = await findOwnedSessionExercise(user.id, seId);
  if (!owned) return { ok: false, missing: true };
  const db = await getDb();
  if (!(await replaceSessionSets(db, seId, cleanSets(sets)))) return { ok: false, missing: true };
  updateTag(cacheTags.session(owned.sessionId));
  if (owned.endedAt !== null) updateTag(cacheTags.analytics(user.id));
  return { ok: true };
}

export async function saveSessionExerciseNotes(seId: number, notes: string): Promise<{ ok: true } | { ok: false; missing: true }> {
  const user = await requireUser();
  const owned = await findOwnedSessionExercise(user.id, seId);
  if (!owned) return { ok: false, missing: true };
  const db = await getDb();
  const clean = notes.trim().slice(0, 500) || null;
  await db.update(s.sessionExercises).set({ notes: clean }).where(eq(s.sessionExercises.id, seId));
  updateTag(cacheTags.session(owned.sessionId));
  return { ok: true };
}

export async function saveSessionExerciseRir(seId: number, rirLevel: string | null): Promise<{ ok: true } | { ok: false; missing: true }> {
  const user = await requireUser();
  const owned = await findOwnedSessionExercise(user.id, seId);
  if (!owned) return { ok: false, missing: true };
  const db = await getDb();
  const clean = isRirLevel(rirLevel) ? rirLevel : null;
  await db.update(s.sessionExercises).set({ rirLevel: clean }).where(eq(s.sessionExercises.id, seId));
  updateTag(cacheTags.session(owned.sessionId));
  if (owned.endedAt !== null) {
    updateTag(cacheTags.analytics(user.id));
    updateTag(cacheTags.coach(user.id));
  }
  return { ok: true };
}

export async function finishWorkout(
  sessionId: number,
  opts: {
    durationMin: number;
    intensity: Intensity;
    notes?: string;
    updateRoutine?: boolean;
    routineAction?: "update" | "new";
    newRoutineName?: string;
    cardio?: { type: string; durationMin: number; intensity: Intensity; notes?: string };
  },
): Promise<{ ok: true } | { ok: false; missing: true }> {
  const user = await requireUser();
  const db = await getDb();
  // La fila queda bloqueada: un doble envío ve la sesión ya terminada y no duplica el cardio.
  const result = await db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(s.workoutSessions)
      .where(and(eq(s.workoutSessions.id, sessionId), eq(s.workoutSessions.userId, user.id)))
      .for("no key update");
    if (!session) return null;
    const wasFinished = session.endedAt !== null;
    const durationMin = clamp(Math.round(opts.durationMin) || 0, 1, 600);
    const intensity: Intensity = isIntensity(opts.intensity) ? opts.intensity : "moderate";
    const kcal = estimateKcal(metFor("gym", intensity), user.bodyWeightKg, durationMin);
    await tx
      .update(s.workoutSessions)
      .set({ endedAt: session.endedAt ?? new Date(), durationMin, intensity, kcal, notes: opts.notes?.slice(0, 2000) || null })
      .where(eq(s.workoutSessions.id, sessionId));

    let addedCardio = false;
    if (!wasFinished && opts.cardio && own(ACTIVITY_TYPES, opts.cardio.type) && opts.cardio.type !== "gym") {
      const cardioDuration = clamp(Math.round(opts.cardio.durationMin) || 0, 1, 600);
      const cardioIntensity: Intensity = isIntensity(opts.cardio.intensity) ? opts.cardio.intensity : "moderate";
      const cardioKcal = estimateKcal(metFor(opts.cardio.type, cardioIntensity), user.bodyWeightKg, cardioDuration);
      await tx.insert(s.activities).values({
        userId: user.id,
        type: opts.cardio.type,
        date: session.date,
        durationMin: cardioDuration,
        intensity: cardioIntensity,
        kcal: cardioKcal,
        notes: opts.cardio.notes?.trim().slice(0, 500) || null,
      });
      addedCardio = true;
    }

    let updatedRoutineId: number | null = null;
    let createdRoutine = false;
    if (opts.routineAction === "update" && session.routineId) {
      // Reemplaza la rutina entera (ejercicios + sets) con lo de esta sesión.
      await copySessionExercisesToRoutine(tx, sessionId, session.routineId, true);
      updatedRoutineId = session.routineId;
    } else if (opts.routineAction === "new" && opts.newRoutineName?.trim()) {
      // Crea una rutina nueva a partir de los ejercicios de esta sesión.
      await createRoutineCopyFromSession(tx, user.id, session, opts.newRoutineName);
      createdRoutine = true;
    } else if (opts.updateRoutine && session.routineId) {
      // Comportamiento previo: solo actualiza pesos/reps de los ejercicios que ya estaban en la rutina.
      const [detail, res] = await Promise.all([
        tx.select().from(s.sessionExercises).where(eq(s.sessionExercises.sessionId, sessionId)),
        tx.select().from(s.routineExercises).where(eq(s.routineExercises.routineId, session.routineId)),
      ]);
      const allSets = detail.length
        ? await tx
            .select()
            .from(s.sessionSets)
            .where(inArray(s.sessionSets.sessionExerciseId, detail.map((d) => d.id)))
            .orderBy(asc(s.sessionSets.position))
        : [];
      const setsByEx = new Map<number, typeof allSets>();
      for (const x of allSets) {
        const arr = setsByEx.get(x.sessionExerciseId);
        if (arr) arr.push(x);
        else setsByEx.set(x.sessionExerciseId, [x]);
      }
      const routineByEx = new Map(res.map((r) => [r.exerciseId, r]));
      const targetSetsByReId = new Map<number, typeof allSets>();
      const notesUpdates: { id: number; notes: string | null }[] = [];
      for (const se of detail) {
        const re = routineByEx.get(se.exerciseId);
        if (!re) continue;
        targetSetsByReId.set(re.id, setsByEx.get(se.id) ?? []);
        if (se.notes !== re.notes) {
          notesUpdates.push({ id: re.id, notes: se.notes });
        }
      }
      const targetReIds = [...targetSetsByReId.keys()];
      if (targetReIds.length) {
        await tx.delete(s.routineSets).where(inArray(s.routineSets.routineExerciseId, targetReIds));
        const newSets = [...targetSetsByReId.entries()].flatMap(([routineExerciseId, sets]) =>
          sets.map((x, i) => ({ routineExerciseId, position: i, reps: x.reps, weightKg: x.weightKg, type: x.type })),
        );
        if (newSets.length) await tx.insert(s.routineSets).values(newSets);
        for (const u of notesUpdates) {
          await tx.update(s.routineExercises).set({ notes: u.notes }).where(eq(s.routineExercises.id, u.id));
        }
        updatedRoutineId = session.routineId;
      }
    }
    return { session, wasFinished, durationMin, intensity, addedCardio, updatedRoutineId, createdRoutine };
  });
  if (!result) return { ok: false, missing: true };
  const { session, wasFinished, durationMin, intensity, addedCardio, updatedRoutineId, createdRoutine } = result;
  updateTag(cacheTags.session(sessionId));
  updateTag(cacheTags.openSession(user.id));
  updateTag(cacheTags.calendar(user.id));
  updateTag(cacheTags.analytics(user.id));
  updateTag(cacheTags.energy(user.id));
  if (addedCardio) updateTag(cacheTags.activities(user.id));
  if (updatedRoutineId !== null) {
    updateTag(cacheTags.routine(updatedRoutineId));
    updateTag(cacheTags.routines(user.id));
  }
  if (createdRoutine) {
    updateTag(cacheTags.routines(user.id));
    updateTag(cacheTags.routineOptions(user.id));
  }
  if (!wasFinished) {
    trackAfter(user.id, "workout_completed", {
      sessionId,
      routineId: session.routineId ?? null,
      durationMin,
      intensity,
      addedCardio,
    });
  }
  refresh();
  return { ok: true };
}

export async function updateRoutineFromSession(sessionId: number): Promise<void> {
  const user = await requireUser();
  const session = await ownSession(user.id, sessionId);
  if (!session.routineId) throw new Error("La sesión no tiene rutina asociada");
  const db = await getDb();
  const routineId = session.routineId;
  await db.transaction((tx) => copySessionExercisesToRoutine(tx, sessionId, routineId, true));
  updateTag(cacheTags.routine(session.routineId));
  updateTag(cacheTags.routines(user.id));
  refresh();
}

export async function createRoutineFromSession(sessionId: number, name: string): Promise<void> {
  const user = await requireUser();
  const session = await ownSession(user.id, sessionId);
  if (!name.trim()) throw new Error("Pon un nombre a la rutina");
  const db = await getDb();
  await db.transaction((tx) => createRoutineCopyFromSession(tx, user.id, session, name));
  updateTag(cacheTags.routines(user.id));
  updateTag(cacheTags.routineOptions(user.id));
  refresh();
}

export async function deleteWorkout(sessionId: number, opts?: { redirectToHome?: boolean }) {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(s.workoutSessions).where(and(eq(s.workoutSessions.id, sessionId), eq(s.workoutSessions.userId, user.id)));
  updateTag(cacheTags.session(sessionId));
  updateTag(cacheTags.openSession(user.id));
  updateTag(cacheTags.calendar(user.id));
  updateTag(cacheTags.analytics(user.id));
  updateTag(cacheTags.energy(user.id));
  if (opts?.redirectToHome === false) {
    refresh();
    return;
  }
  redirect("/", RedirectType.replace);
}

/* ───────────── Actividades ───────────── */

export async function logActivity(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const type = str(form.get("type"));
  const date = str(form.get("date"));
  const intensity = str(form.get("intensity"));
  const measure = str(form.get("measure")) || "minutes";
  const userNotes = str(form.get("notes"));
  if (!own(ACTIVITY_TYPES, type)) return { error: "Elige una actividad" };
  if (!isValidISODate(date)) return { error: "Fecha no válida" };
  if (!isIntensity(intensity)) return { error: "Intensidad no válida" };

  let durationMin: number;
  let kcal: number;
  let autoNote = "";

  if (type === "walking" && measure === "km") {
    const distanceKm = num(form.get("distanceKm"));
    if (distanceKm <= 0 || distanceKm > 200) return { error: "Distancia entre 0,1 y 200 km" };
    durationMin = clamp(walkingDurationMin(distanceKm, intensity), 1, 1440);
    kcal = estimateWalkingKcalFromKm(distanceKm, user.bodyWeightKg, intensity);
    autoNote = `${Number(distanceKm.toFixed(2))} km`;
  } else if (type === "walking" && measure === "steps") {
    const steps = Math.round(num(form.get("steps")));
    if (steps < 1 || steps > 200000) return { error: "Pasos entre 1 y 200.000" };
    const distanceKm = stepsToKm(steps, user.heightCm);
    durationMin = clamp(walkingDurationMin(distanceKm, intensity), 1, 1440);
    kcal = estimateWalkingKcalFromKm(distanceKm, user.bodyWeightKg, intensity);
    autoNote = `${steps.toLocaleString("es-ES")} pasos (~${distanceKm.toFixed(1)} km)`;
  } else {
    durationMin = Math.round(num(form.get("durationMin")));
    if (durationMin < 1 || durationMin > 600) return { error: "Duración entre 1 y 600 minutos" };
    kcal = estimateKcal(metFor(type, intensity), user.bodyWeightKg, durationMin);
  }

  const combinedNotes = [autoNote, userNotes].filter(Boolean).join(" · ").slice(0, 500) || null;
  const db = await getDb();
  await db.insert(s.activities).values({ userId: user.id, type, date, durationMin, intensity, kcal, notes: combinedNotes });
  updateTag(cacheTags.activities(user.id));
  updateTag(cacheTags.calendar(user.id));
  updateTag(cacheTags.energy(user.id));
  trackAfter(user.id, "activity_logged", { type, durationMin, intensity });
  refresh();
  return { ok: true };
}

export async function deleteActivity(id: number) {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(s.activities).where(and(eq(s.activities.id, id), eq(s.activities.userId, user.id)));
  updateTag(cacheTags.activities(user.id));
  updateTag(cacheTags.calendar(user.id));
  updateTag(cacheTags.energy(user.id));
  refresh();
}

/* ───────────── kcal consumidas ───────────── */

/** Guarda las kcal consumidas un día. Vacío o 0 borra el registro. */
export async function logIntake(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const date = str(form.get("date"));
  const raw = str(form.get("kcal"));
  if (!isValidISODate(date)) return { error: "Fecha no válida" };
  const kcal = raw ? Math.round(num(raw, NaN)) : 0;
  if (!Number.isFinite(kcal) || kcal < 0 || kcal > 15000) return { error: "kcal entre 0 y 15000" };
  const db = await getDb();
  const where = and(eq(s.intakeLogs.userId, user.id), eq(s.intakeLogs.date, date));
  if (kcal === 0) await db.delete(s.intakeLogs).where(where);
  else
    await db
      .insert(s.intakeLogs)
      .values({ userId: user.id, date, kcal, source: "manual" })
      .onConflictDoUpdate({ target: [s.intakeLogs.userId, s.intakeLogs.date], set: { kcal, source: "manual" } });
  updateTag(cacheTags.energy(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}

/* ───────────── Ejercicios propios ───────────── */

export async function createCustomExercise(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(form.get("name"));
  const primaryMuscle = str(form.get("muscle"));
  const equipment = str(form.get("equipment")) || "other";
  const image = str(form.get("image"));
  if (name.length < 2) return { error: "Pon un nombre" };
  if (name.length > 100) return { error: "El nombre es demasiado largo (máximo 100 caracteres)" };
  if (!own(MUSCLES, primaryMuscle)) return { error: "Elige el músculo" };
  if (!own(EQUIPMENT, equipment)) return { error: "Elige el material" };
  if (image && !/^https:\/\/\S+$/.test(image)) return { error: "La imagen debe ser una URL https" };
  const db = await getDb();
  const id = `u${user.id}_${name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").slice(0, 40)}_${Date.now().toString(36)}`;
  await db.insert(s.exercises).values({ id, name, primaryMuscle, equipment, ownerId: user.id, images: image ? [image] : [] });
  updateTag(cacheTags.exercises(user.id));
  updateTag(cacheTags.exercise(id));
  redirect(`/ejercicios/${encodeURIComponent(id)}`);
}

/* ───────────── Acceso para IAs ───────────── */

/** Crea un token personal. El valor en claro solo se devuelve aquí, una vez. */
export async function createApiToken(_: unknown, form: FormData): Promise<{ error?: string; token?: string }> {
  const user = await requireUser();
  const name = str(form.get("name")).slice(0, 60);
  const scope = str(form.get("scope")) === "read" ? "read" : "edit";
  if (!name) return { error: "Ponle un nombre (p. ej. Instinct)" };
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.apiTokens).where(eq(s.apiTokens.userId, user.id));
  if (n >= 10) return { error: "Máximo 10 tokens. Revoca alguno." };
  const { token, hash } = generateToken();
  await db.insert(s.apiTokens).values({ userId: user.id, name, scope, tokenHash: hash });
  updateTag(cacheTags.tokens(user.id));
  refresh();
  return { token };
}

export async function revokeApiToken(id: number) {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(s.apiTokens).where(and(eq(s.apiTokens.id, id), eq(s.apiTokens.userId, user.id)));
  updateTag(cacheTags.tokens(user.id));
  refresh();
}

/* ───────────── Recordatorios (Web Push) ───────────── */

export async function updateReminderSettings(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const reminderEnabled = form.get("reminderEnabled") === "on";
  const reminderHour = clamp(Math.round(num(form.get("reminderHour"), user.reminderHour)), 0, 23);
  const rawTz = str(form.get("reminderTimeZone"));
  const reminderTimeZone = isValidTimeZone(rawTz) ? rawTz : user.reminderTimeZone;

  const db = await getDb();
  await db
    .update(s.users)
    .set({ reminderEnabled, reminderHour, reminderTimeZone })
    .where(eq(s.users.id, user.id));
  updateTag(cacheTags.userProfile(user.id));
  refresh();
  return { ok: true };
}

export async function updateWorkoutReminderSettings(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const workoutReminderEnabled = form.get("workoutReminderEnabled") === "on";

  const rawTime = str(form.get("workoutReminderTime"));
  let workoutReminderHour = user.workoutReminderHour;
  let workoutReminderMinute = normalizeWorkoutMinute(user.workoutReminderMinute);
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(rawTime);
  if (timeMatch) {
    workoutReminderHour = clamp(Number(timeMatch[1]), 0, 23);
    workoutReminderMinute = normalizeWorkoutMinute(Number(timeMatch[2]));
  } else {
    workoutReminderHour = clamp(Math.round(num(form.get("workoutReminderHour"), user.workoutReminderHour)), 0, 23);
    workoutReminderMinute = normalizeWorkoutMinute(
      Math.round(num(form.get("workoutReminderMinute"), user.workoutReminderMinute)),
    );
  }

  const rawTone = str(form.get("workoutReminderTone"));
  const workoutReminderTone = isValidWorkoutTone(rawTone) ? rawTone : user.workoutReminderTone;
  const rawTz = str(form.get("reminderTimeZone"));
  const reminderTimeZone = isValidTimeZone(rawTz) ? rawTz : user.reminderTimeZone;

  const timeChanged =
    workoutReminderHour !== user.workoutReminderHour ||
    workoutReminderMinute !== user.workoutReminderMinute;

  const db = await getDb();
  await db
    .update(s.users)
    .set({
      workoutReminderEnabled,
      workoutReminderHour,
      workoutReminderMinute,
      workoutReminderTone,
      reminderTimeZone,
      ...(timeChanged ? { workoutReminderLastSentDate: null } : {}),
    })
    .where(eq(s.users.id, user.id));
  updateTag(cacheTags.userProfile(user.id));
  refresh();
  return { ok: true };
}

/* ───────────── Objetivos, Peso y Google Gemini ───────────── */

export async function saveUserGoals(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const rawType = str(form.get("goalType"));
  const goalType = isGoalType(rawType) ? rawType : "recomp";
  const defaultRate = GOAL_OPTIONS[goalType].defaultRateKg;
  const weeklyRateKg = clamp(Math.round(num(form.get("weeklyRateKg"), defaultRate) * 100) / 100, -1.5, 1.0);
  const twRaw = num(form.get("targetWeightKg"), NaN);
  const targetWeightKg = Number.isFinite(twRaw) && twRaw >= 30 && twRaw <= 250 ? Math.round(twRaw * 10) / 10 : null;
  const targetKcalMode = str(form.get("targetKcalMode")) === "manual" ? "manual" : "auto";
  const optInt = (k: string, min: number, max: number) => {
    const raw = str(form.get(k));
    if (!raw) return null;
    const v = Math.round(num(raw, NaN));
    return Number.isFinite(v) && v >= min && v <= max ? v : null;
  };
  const targetDailyKcal = targetKcalMode === "manual" ? optInt("targetDailyKcal", 1000, 8000) : null;
  const targetProteinG = optInt("targetProteinG", 40, 400);
  const targetCarbsG = optInt("targetCarbsG", 20, 900);
  const targetFatG = optInt("targetFatG", 20, 300);
  const targetCardioMinPerWeek = clamp(Math.round(num(form.get("targetCardioMinPerWeek"), 120)), 0, 1200);
  const contextNotes = str(form.get("contextNotes")).slice(0, 1000) || null;

  const db = await getDb();
  const payload = {
    goalType,
    targetWeightKg,
    weeklyRateKg,
    targetKcalMode,
    targetDailyKcal,
    targetProteinG,
    targetCarbsG,
    targetFatG,
    targetCardioMinPerWeek,
    contextNotes,
    updatedAt: new Date(),
  };
  await db
    .insert(s.userGoals)
    .values({ userId: user.id, ...payload })
    .onConflictDoUpdate({ target: s.userGoals.userId, set: payload });

  updateTag(cacheTags.goals(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}

export async function logBodyWeight(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const weightKg = clamp(Math.round(num(form.get("weightKg"), NaN) * 10) / 10, 30, 250);
  if (!Number.isFinite(weightKg)) return { error: "Introduce un peso válido (30–250 kg)" };
  const rawDate = str(form.get("date"));
  const today = todayISO(new Date(), user.reminderTimeZone);
  const date = isValidISODate(rawDate) && rawDate <= today ? rawDate : today;
  const db = await getDb();
  await db
    .insert(s.bodyWeightLogs)
    .values({ userId: user.id, date, weightKg })
    .onConflictDoUpdate({ target: [s.bodyWeightLogs.userId, s.bodyWeightLogs.date], set: { weightKg } });
  if (date === today) {
    await db.update(s.users).set({ bodyWeightKg: weightKg }).where(eq(s.users.id, user.id));
    updateTag(cacheTags.userProfile(user.id));
  }
  updateTag(cacheTags.goals(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}

export async function saveGeminiConfig(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const rawKey = str(form.get("apiKey"));
  const model = str(form.get("model")) || DEFAULT_GEMINI_MODEL;
  const db = await getDb();

  const [existing] = await db.select().from(s.userAiConfigs).where(eq(s.userAiConfigs.userId, user.id));
  if (!rawKey && !existing) {
    return { error: "Pega tu API Key de Google AI Studio para conectar Gemini" };
  }

  try {
    if (rawKey) {
      await verifyGeminiConnection(rawKey, model);
      const encryptedApiKey = encryptSecret(rawKey);
      const keyHint = maskApiKey(rawKey);
      const now = new Date();
      await db
        .insert(s.userAiConfigs)
        .values({
          userId: user.id,
          provider: "gemini",
          encryptedApiKey,
          keyVersion: 1,
          keyHint,
          model,
          lastVerifiedAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: s.userAiConfigs.userId,
          set: {
            provider: "gemini",
            encryptedApiKey,
            keyHint,
            model,
            lastVerifiedAt: now,
            updatedAt: now,
          },
        });
    } else if (existing) {
      await db
        .update(s.userAiConfigs)
        .set({ model, updatedAt: new Date() })
        .where(eq(s.userAiConfigs.userId, user.id));
      // Verifica que el nuevo modelo funciona con la clave ya guardada
      const resolved = await resolveUserModel(user.id, "chat");
      const { generateText } = await import("ai");
      await generateText({ model: resolved.model, prompt: "Responde solo OK", maxOutputTokens: 8 });
      await db
        .update(s.userAiConfigs)
        .set({ lastVerifiedAt: new Date() })
        .where(eq(s.userAiConfigs.userId, user.id));
    }
  } catch (err) {
    return { error: formatAiError(err).message };
  }

  updateTag(cacheTags.aiConfig(user.id));
  refresh();
  return { ok: true };
}

export async function disconnectGeminiConfig() {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(s.userAiConfigs).where(eq(s.userAiConfigs.userId, user.id));
  updateTag(cacheTags.aiConfig(user.id));
  refresh();
}

/* ───────────── Comidas y Macros ───────────── */

export type SaveMealPayload = {
  date: string;
  mealType: string;
  title: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  items?: s.MealItemEntry[];
  source?: "photo_ai" | "text_ai" | "favorite" | "manual";
  aiConfidence?: string | null;
  aiNotes?: string | null;
  userContext?: string | null;
  isFavorite?: boolean;
};

export async function saveMealLog(payload: SaveMealPayload): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const today = todayISO(new Date(), user.reminderTimeZone);
  const date = isValidISODate(payload.date) ? payload.date : today;
  const mealType = isMealType(payload.mealType) ? payload.mealType : "lunch";
  const title = (payload.title ?? "").trim().slice(0, 140);
  if (!title) return { ok: false, error: "Ponle un nombre a la comida" };

  const kcal = clamp(Math.round(Number(payload.kcal) || 0), 0, 10000);
  const proteinG = clamp(Math.round((Number(payload.proteinG) || 0) * 10) / 10, 0, 600);
  const carbsG = clamp(Math.round((Number(payload.carbsG) || 0) * 10) / 10, 0, 1200);
  const fatG = clamp(Math.round((Number(payload.fatG) || 0) * 10) / 10, 0, 600);
  const items = Array.isArray(payload.items)
    ? payload.items.slice(0, 20).map((it) => ({
        name: String(it.name ?? "").trim().slice(0, 100) || "Alimento",
        grams: clamp(Math.round(Number(it.grams) || 0), 0, 5000),
        kcal: clamp(Math.round(Number(it.kcal) || 0), 0, 5000),
        proteinG: clamp(Math.round((Number(it.proteinG) || 0) * 10) / 10, 0, 400),
        carbsG: clamp(Math.round((Number(it.carbsG) || 0) * 10) / 10, 0, 800),
        fatG: clamp(Math.round((Number(it.fatG) || 0) * 10) / 10, 0, 400),
      }))
    : [];

  const db = await getDb();
  await insertMealDb(db, {
    userId: user.id,
    date,
    mealType,
    title,
    kcal,
    proteinG,
    carbsG,
    fatG,
    itemsJson: items,
    source: payload.source ?? "manual",
    aiConfidence: payload.aiConfidence ?? null,
    aiNotes: payload.aiNotes?.slice(0, 500) ?? null,
    userContext: payload.userContext?.slice(0, 500) ?? null,
    isFavorite: Boolean(payload.isFavorite),
  });

  updateTag(cacheTags.meals(user.id));
  updateTag(cacheTags.energy(user.id));
  updateTag(cacheTags.coach(user.id));
  trackAfter(user.id, "meal_logged", { mealType, source: payload.source ?? "manual" });
  refresh();
  return { ok: true };
}

export async function deleteMealLog(mealId: number) {
  const user = await requireUser();
  const db = await getDb();
  if (!(await deleteMealDb(db, user.id, mealId))) return;
  updateTag(cacheTags.meals(user.id));
  updateTag(cacheTags.energy(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
}

export async function toggleMealFavorite(mealId: number) {
  const user = await requireUser();
  const db = await getDb();
  const [row] = await db
    .select({ id: s.mealLogs.id, isFavorite: s.mealLogs.isFavorite })
    .from(s.mealLogs)
    .where(and(eq(s.mealLogs.id, mealId), eq(s.mealLogs.userId, user.id)));
  if (!row) return;
  await db.update(s.mealLogs).set({ isFavorite: !row.isFavorite }).where(eq(s.mealLogs.id, mealId));
  updateTag(cacheTags.meals(user.id));
  refresh();
}

export async function addFavoriteMealToDate(favoriteId: number, date: string, mealType?: string) {
  const user = await requireUser();
  const db = await getDb();
  const [fav] = await db
    .select()
    .from(s.mealLogs)
    .where(and(eq(s.mealLogs.id, favoriteId), eq(s.mealLogs.userId, user.id)));
  if (!fav) return;
  const today = todayISO(new Date(), user.reminderTimeZone);
  const targetDate = isValidISODate(date) ? date : today;
  await insertMealDb(db, {
    userId: user.id,
    date: targetDate,
    mealType: mealType && isMealType(mealType) ? mealType : fav.mealType,
    title: fav.title,
    kcal: fav.kcal,
    proteinG: fav.proteinG,
    carbsG: fav.carbsG,
    fatG: fav.fatG,
    itemsJson: fav.itemsJson,
    source: "favorite",
    isFavorite: false,
  });
  updateTag(cacheTags.meals(user.id));
  updateTag(cacheTags.energy(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
}

/* ───────────── Acciones confirmadas del Coach ───────────── */

export async function applyCoachAction(
  action: CoachActionPayload,
  insightId?: number,
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const user = await requireUser();
  const db = await getDb();

  if (action?.type === "increase_routine_weight") {
    if (!isDbId(action.routineId) || typeof action.exerciseId !== "string" || !Number.isFinite(Number(action.nextWeightKg))) {
      return { ok: false, error: "Propuesta no válida" };
    }
    const [routine] = await db
      .select({ id: s.routines.id, name: s.routines.name })
      .from(s.routines)
      .where(and(eq(s.routines.id, action.routineId), eq(s.routines.userId, user.id)));
    if (!routine) return { ok: false, error: "Rutina no encontrada" };

    const nextW = clamp(Math.round(Number(action.nextWeightKg) * 100) / 100, 0.5, 1000);
    const reRows = await db
      .select({ id: s.routineExercises.id })
      .from(s.routineExercises)
      .where(and(eq(s.routineExercises.routineId, routine.id), eq(s.routineExercises.exerciseId, action.exerciseId)));

    if (!reRows.length) return { ok: false, error: "Ese ejercicio ya no está en la rutina" };

    const reIds = reRows.map((r) => r.id);
    await db.transaction(async (tx) => {
      await tx.update(s.routineSets).set({ weightKg: nextW }).where(inArray(s.routineSets.routineExerciseId, reIds));
      // Marca el cambio para que el próximo entreno empiece con este peso y no con el de la última vez.
      await tx.update(s.routineExercises).set({ setsUpdatedAt: new Date() }).where(inArray(s.routineExercises.id, reIds));
    });

    updateTag(cacheTags.routine(routine.id));
    updateTag(cacheTags.routines(user.id));
  } else if (action?.type === "add_plan_cardio") {
    if (!Number.isFinite(action.weekday)) return { ok: false, error: "Propuesta no válida" };
    const [plan] = await db
      .select()
      .from(s.plans)
      .where(and(eq(s.plans.userId, user.id), eq(s.plans.isActive, true)))
      .limit(1);
    if (!plan) return { ok: false, error: "Primero crea un plan semanal activo en Plan" };

    const wd = clamp(Math.round(action.weekday), 1, 7);
    const actType = own(ACTIVITY_TYPES, action.activityType) ? action.activityType : "walking";
    const [existingCell] = await db
      .select()
      .from(s.planDays)
      .where(and(eq(s.planDays.planId, plan.id), eq(s.planDays.weekIndex, 0), eq(s.planDays.weekday, wd)));

    if (!existingCell || existingCell.kind === "rest") {
      await db
        .insert(s.planDays)
        .values({
          planId: plan.id,
          weekIndex: 0,
          weekday: wd,
          kind: "activity",
          activityType: actType,
          extraActivities: [],
        })
        .onConflictDoUpdate({
          target: [s.planDays.planId, s.planDays.weekIndex, s.planDays.weekday],
          set: { kind: "activity", activityType: actType },
        });
    } else {
      const extras = [...new Set([...existingCell.extraActivities, actType])].slice(0, 4);
      await db
        .update(s.planDays)
        .set({ extraActivities: extras })
        .where(eq(s.planDays.id, existingCell.id));
    }

    updateTag(cacheTags.plan(user.id));
    updateTag(cacheTags.calendar(user.id));
  } else if (action?.type === "update_daily_kcal_target") {
    if (!Number.isFinite(action.targetDailyKcal)) return { ok: false, error: "Propuesta no válida" };
    const kcal = clamp(Math.round(action.targetDailyKcal), 1200, 6000);
    await db
      .insert(s.userGoals)
      .values({ userId: user.id, targetKcalMode: "manual", targetDailyKcal: kcal, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: s.userGoals.userId,
        set: { targetKcalMode: "manual", targetDailyKcal: kcal, updatedAt: new Date() },
      });
    updateTag(cacheTags.goals(user.id));
  } else {
    return { ok: false, error: "Acción no reconocida" };
  }

  if (isDbId(insightId)) {
    await db
      .update(s.coachInsights)
      .set({ status: "applied" })
      .where(and(eq(s.coachInsights.id, insightId), eq(s.coachInsights.userId, user.id)));
  }

  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true, message: "Cambio aplicado ✓" };
}

export async function dismissCoachInsight(insightId: number) {
  const user = await requireUser();
  const db = await getDb();
  await db
    .update(s.coachInsights)
    .set({ status: "dismissed" })
    .where(and(eq(s.coachInsights.id, insightId), eq(s.coachInsights.userId, user.id)));
  updateTag(cacheTags.coach(user.id));
  refresh();
}

export async function clearCoachChat() {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(s.coachConversations).where(eq(s.coachConversations.userId, user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
}

/* ───────────── Onboarding guiado y analítica de producto ───────────── */

export async function trackOnboardingEvent(
  event: "onboarding_started" | "onboarding_step_completed",
  step?: number,
): Promise<void> {
  const user = await requireUser();
  if (event === "onboarding_step_completed") {
    const cleanStep = clamp(Math.round(Number(step) || 1), 1, 5);
    trackAfter(user.id, "onboarding_step_completed", {
      version: ONBOARDING_VERSION,
      step: cleanStep,
    });
    return;
  }
  trackAfter(user.id, "onboarding_started", { version: ONBOARDING_VERSION });
}

export type CompleteOnboardingPayload = {
  goalType: string;
  experienceLevel: string;
  gymDaysPerWeek: number;
  selectedWeekdays: number[];
  extraActivityDaysPerWeek: number;
  extraActivityType: string | null;
  sex: string | null;
  birthYear: number | null;
  heightCm: number | null;
  bodyWeightKg: number;
  startedAtIso?: string | null;
};

export async function completeOnboarding(
  payload: CompleteOnboardingPayload,
): Promise<{ ok: true; templateKey: string } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isGoalType(payload.goalType)) return { ok: false, error: "Elige un objetivo válido" };
  const experienceLevel: ExperienceLevel = isExperienceLevel(payload.experienceLevel)
    ? payload.experienceLevel
    : "beginner";
  const bodyWeightKg = Number(payload.bodyWeightKg);
  if (!Number.isFinite(bodyWeightKg) || bodyWeightKg < 30 || bodyWeightKg > 250) {
    return { ok: false, error: "Introduce un peso válido (entre 30 y 250 kg)" };
  }

  const db = await getDb();
  const today = todayISO(new Date(), user.reminderTimeZone);
  let res: Awaited<ReturnType<typeof applyOnboardingPlanDb>>;
  try {
    res = await applyOnboardingPlanDb(db, {
      userId: user.id,
      today,
      goalType: payload.goalType,
      experienceLevel,
      gymDaysPerWeek: clamp(Math.round(payload.gymDaysPerWeek || 3), 2, 6),
      selectedWeekdays: Array.isArray(payload.selectedWeekdays) ? payload.selectedWeekdays : [],
      extraActivityDaysPerWeek: clamp(Math.round(payload.extraActivityDaysPerWeek || 0), 0, 4),
      extraActivityType: payload.extraActivityType,
      sex: isSex(payload.sex) ? payload.sex : null,
      birthYear: typeof payload.birthYear === "number" && Number.isFinite(payload.birthYear) ? payload.birthYear : null,
      heightCm: typeof payload.heightCm === "number" && Number.isFinite(payload.heightCm) ? payload.heightCm : null,
      bodyWeightKg,
      startedAtIso: payload.startedAtIso,
    });
  } catch (err) {
    // La transacción ya ha deshecho todo: el usuario puede reintentar sin duplicar rutinas.
    console.error("[onboarding] failed to apply plan", err);
    return { ok: false, error: "No hemos podido crear tu plan. Inténtalo de nuevo." };
  }

  updateTag(cacheTags.userProfile(user.id));
  updateTag(cacheTags.goals(user.id));
  updateTag(cacheTags.routines(user.id));
  updateTag(cacheTags.routineOptions(user.id));
  updateTag(cacheTags.plan(user.id));
  updateTag(cacheTags.calendar(user.id));
  updateTag(cacheTags.energy(user.id));
  updateTag(cacheTags.onboarding(user.id));
  updateTag(cacheTags.coach(user.id));

  return { ok: true, templateKey: res.generated.templateKey };
}

export async function skipOnboarding(atStep = 1, startedAtIso?: string | null): Promise<void> {
  const user = await requireUser();
  const db = await getDb();
  await skipOnboardingDb(db, {
    userId: user.id,
    atStep: clamp(Math.round(atStep), 1, 5),
    startedAtIso,
  });
  updateTag(cacheTags.onboarding(user.id));
  redirect("/");
}

/* ───────────── Bienestar diario y salud ───────────── */

export async function upsertWellbeingLog(input: {
  date: string;
  status: string;
  energy?: number | null;
  tags?: string[];
  severity?: string | null;
  notes?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isValidISODate(input.date)) return { ok: false, error: "Fecha no válida" };
  const today = todayISO(new Date(), user.reminderTimeZone);
  if (input.date > today) return { ok: false, error: "No puedes registrar bienestar en una fecha futura" };
  if (!isWellbeingStatus(input.status)) return { ok: false, error: "Estado del día no válido" };
  const unwell = isUnwellStatus(input.status);
  const severity = unwell
    ? isWellbeingSeverity(input.severity)
      ? input.severity
      : "moderate"
    : null;
  const energy = normalizeWellbeingEnergy(input.energy ?? null);
  const tags = normalizeWellbeingTags(input.tags ?? []);
  const notes = stripNul(input.notes ?? "").trim().slice(0, 500) || null;
  const db = await getDb();
  await db
    .insert(s.wellbeingLogs)
    .values({
      userId: user.id,
      date: input.date,
      status: input.status,
      energy,
      tags,
      severity,
      notes,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [s.wellbeingLogs.userId, s.wellbeingLogs.date],
      set: {
        status: input.status,
        energy,
        tags,
        severity,
        notes,
        updatedAt: new Date(),
      },
    });
  updateTag(cacheTags.wellbeing(user.id));
  updateTag(cacheTags.calendar(user.id));
  updateTag(cacheTags.analytics(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}

export async function deleteWellbeingLog(date: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isValidISODate(date)) return { ok: false, error: "Fecha no válida" };
  const db = await getDb();
  await db
    .delete(s.wellbeingLogs)
    .where(and(eq(s.wellbeingLogs.userId, user.id), eq(s.wellbeingLogs.date, date)));
  updateTag(cacheTags.wellbeing(user.id));
  updateTag(cacheTags.calendar(user.id));
  updateTag(cacheTags.analytics(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}

/* ───────────── Historial biométrico, analíticas y protocolos ───────────── */

export type SaveBodyCompositionInput = {
  date: string;
  weightKg?: number | string | null;
  bodyFatPct?: number | string | null;
  muscleMassKg?: number | string | null;
  musclePct?: number | string | null;
  bodyWaterPct?: number | string | null;
  visceralFat?: number | string | null;
  boneMassKg?: number | string | null;
  bmrKcal?: number | string | null;
  metabolicAge?: number | string | null;
  bmi?: number | string | null;
  proteinPct?: number | string | null;
  subcutaneousFatPct?: number | string | null;
  extraMetrics?: Record<string, number | string> | null;
  source?: string;
  notes?: string | null;
};

export async function saveBodyCompositionLog(
  input: SaveBodyCompositionInput,
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isValidISODate(input.date)) return { ok: false, error: "Fecha no válida" };

  const weightKg = sanitizeOptionalFloat(input.weightKg, 20, 350, 2);
  const bodyFatPct = sanitizeOptionalFloat(input.bodyFatPct, 2, 75, 1);
  const muscleMassKg = sanitizeOptionalFloat(input.muscleMassKg, 10, 150, 2);
  const musclePct = sanitizeOptionalFloat(input.musclePct, 10, 85, 1);
  const bodyWaterPct = sanitizeOptionalFloat(input.bodyWaterPct, 20, 85, 1);
  const visceralFat = sanitizeOptionalFloat(input.visceralFat, 1, 60, 1);
  const boneMassKg = sanitizeOptionalFloat(input.boneMassKg, 0.5, 15, 2);
  const bmrKcal = sanitizeOptionalInt(input.bmrKcal, 600, 6000);
  const metabolicAge = sanitizeOptionalInt(input.metabolicAge, 10, 120);
  const bmi = sanitizeOptionalFloat(input.bmi, 10, 80, 1);
  const proteinPct = sanitizeOptionalFloat(input.proteinPct, 5, 45, 1);
  const subcutaneousFatPct = sanitizeOptionalFloat(input.subcutaneousFatPct, 1, 70, 1);

  const hasAnyMetric = [
    weightKg,
    bodyFatPct,
    muscleMassKg,
    musclePct,
    bodyWaterPct,
    visceralFat,
    boneMassKg,
    bmrKcal,
    metabolicAge,
    bmi,
    proteinPct,
    subcutaneousFatPct,
  ].some((v) => v !== null);

  const cleanExtra: Record<string, number | string> = {};
  if (input.extraMetrics && typeof input.extraMetrics === "object") {
    for (const [k, v] of Object.entries(input.extraMetrics).slice(0, 12)) {
      const key = stripNul(k).trim().slice(0, 60);
      if (!key) continue;
      if (typeof v === "number" && Number.isFinite(v)) cleanExtra[key] = Math.round(v * 100) / 100;
      else if (typeof v === "string" && v.trim()) cleanExtra[key] = stripNul(v).trim().slice(0, 60);
    }
  }

  if (!hasAnyMetric && Object.keys(cleanExtra).length === 0) {
    return { ok: false, error: "Añade al menos una medición (peso, grasa, agua, músculo…)" };
  }

  const source =
    input.source === "ai_photo" || input.source === "ai_text" || input.source === "manual"
      ? input.source
      : "manual";
  const notes = stripNul(input.notes ?? "").trim().slice(0, 600) || null;
  const now = new Date();

  const db = await getDb();
  const [saved] = await db
    .insert(s.bodyCompositionLogs)
    .values({
      userId: user.id,
      date: input.date,
      weightKg,
      bodyFatPct,
      muscleMassKg,
      musclePct,
      bodyWaterPct,
      visceralFat,
      boneMassKg,
      bmrKcal,
      metabolicAge,
      bmi,
      proteinPct,
      subcutaneousFatPct,
      extraMetricsJson: cleanExtra,
      source,
      notes,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [s.bodyCompositionLogs.userId, s.bodyCompositionLogs.date],
      set: {
        weightKg,
        bodyFatPct,
        muscleMassKg,
        musclePct,
        bodyWaterPct,
        visceralFat,
        boneMassKg,
        bmrKcal,
        metabolicAge,
        bmi,
        proteinPct,
        subcutaneousFatPct,
        extraMetricsJson: cleanExtra,
        source,
        notes,
        updatedAt: now,
      },
    })
    .returning({ id: s.bodyCompositionLogs.id });

  // Si trae peso, sincronizamos el histórico de peso y el peso actual si es la fecha más reciente.
  if (weightKg !== null) {
    await db
      .insert(s.bodyWeightLogs)
      .values({ userId: user.id, date: input.date, weightKg })
      .onConflictDoUpdate({
        target: [s.bodyWeightLogs.userId, s.bodyWeightLogs.date],
        set: { weightKg },
      });
    const [latestWeight] = await db
      .select({ date: s.bodyWeightLogs.date })
      .from(s.bodyWeightLogs)
      .where(eq(s.bodyWeightLogs.userId, user.id))
      .orderBy(desc(s.bodyWeightLogs.date))
      .limit(1);
    if (!latestWeight || input.date >= latestWeight.date) {
      await db.update(s.users).set({ bodyWeightKg: weightKg }).where(eq(s.users.id, user.id));
      updateTag(cacheTags.userProfile(user.id));
    }
    updateTag(cacheTags.goals(user.id));
  }

  updateTag(cacheTags.health(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true, id: saved.id };
}

export async function deleteBodyCompositionLog(id: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isDbId(id)) return { ok: false, error: "Registro no válido" };
  const db = await getDb();
  await db
    .delete(s.bodyCompositionLogs)
    .where(and(eq(s.bodyCompositionLogs.id, id), eq(s.bodyCompositionLogs.userId, user.id)));
  updateTag(cacheTags.health(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}

export type SaveLabResultInput = {
  id?: number | null;
  date: string;
  title: string;
  labName?: string | null;
  markers: s.LabMarkerEntry[];
  summary?: string | null;
  notes?: string | null;
  source?: string;
};

export async function saveLabResult(
  input: SaveLabResultInput,
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isValidISODate(input.date)) return { ok: false, error: "Fecha no válida" };
  const title = stripNul(input.title ?? "").trim().slice(0, 120);
  if (!title) return { ok: false, error: "Pon un título para la analítica (ej. Analítica general)" };

  const markers = sanitizeLabMarkers(input.markers);
  const summary = stripNul(input.summary ?? "").trim().slice(0, 1500) || null;
  const notes = stripNul(input.notes ?? "").trim().slice(0, 2500) || null;
  const labName = stripNul(input.labName ?? "").trim().slice(0, 100) || null;
  if (markers.length === 0 && !summary && !notes) {
    return { ok: false, error: "Añade al menos un marcador o un resumen de la analítica" };
  }

  const source =
    input.source === "ai_document" || input.source === "ai_text" || input.source === "manual"
      ? input.source
      : "manual";
  const now = new Date();
  const db = await getDb();

  let savedId: number;
  if (isDbId(input.id)) {
    const [updated] = await db
      .update(s.labResults)
      .set({
        date: input.date,
        title,
        labName,
        markersJson: markers,
        summary,
        notes,
        source,
        updatedAt: now,
      })
      .where(and(eq(s.labResults.id, input.id), eq(s.labResults.userId, user.id)))
      .returning({ id: s.labResults.id });
    if (!updated) return { ok: false, error: "Analítica no encontrada" };
    savedId = updated.id;
  } else {
    const [inserted] = await db
      .insert(s.labResults)
      .values({
        userId: user.id,
        date: input.date,
        title,
        labName,
        markersJson: markers,
        summary,
        notes,
        source,
        updatedAt: now,
      })
      .returning({ id: s.labResults.id });
    savedId = inserted.id;
  }

  updateTag(cacheTags.health(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true, id: savedId };
}

export async function deleteLabResult(id: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isDbId(id)) return { ok: false, error: "Analítica no válida" };
  const db = await getDb();
  await db
    .delete(s.labResults)
    .where(and(eq(s.labResults.id, id), eq(s.labResults.userId, user.id)));
  updateTag(cacheTags.health(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}

export type SaveHealthProtocolInput = {
  id?: number | null;
  name: string;
  category: string;
  dosage?: string | null;
  schedule?: string | null;
  startDate: string;
  endDate?: string | null;
  notes?: string | null;
};

export async function saveHealthProtocol(
  input: SaveHealthProtocolInput,
): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const user = await requireUser();
  const name = stripNul(input.name ?? "").trim().slice(0, 100);
  if (!name) return { ok: false, error: "Indica el nombre del suplemento o protocolo" };
  if (!isValidISODate(input.startDate)) return { ok: false, error: "Fecha de inicio no válida" };
  const endDate = input.endDate && input.endDate.trim() ? input.endDate.trim() : null;
  if (endDate && !isValidISODate(endDate)) return { ok: false, error: "Fecha de fin no válida" };
  if (endDate && endDate < input.startDate) {
    return { ok: false, error: "La fecha de fin no puede ser anterior a la de inicio" };
  }

  const category = isProtocolCategory(input.category) ? input.category : "other";
  const dosage = stripNul(input.dosage ?? "").trim().slice(0, 80) || null;
  const schedule = stripNul(input.schedule ?? "").trim().slice(0, 80) || null;
  const notes = stripNul(input.notes ?? "").trim().slice(0, 500) || null;
  const now = new Date();
  const db = await getDb();

  let savedId: number;
  if (isDbId(input.id)) {
    const [updated] = await db
      .update(s.healthProtocols)
      .set({ name, category, dosage, schedule, startDate: input.startDate, endDate, notes, updatedAt: now })
      .where(and(eq(s.healthProtocols.id, input.id), eq(s.healthProtocols.userId, user.id)))
      .returning({ id: s.healthProtocols.id });
    if (!updated) return { ok: false, error: "Protocolo no encontrado" };
    savedId = updated.id;
  } else {
    const [inserted] = await db
      .insert(s.healthProtocols)
      .values({
        userId: user.id,
        name,
        category,
        dosage,
        schedule,
        startDate: input.startDate,
        endDate,
        notes,
        updatedAt: now,
      })
      .returning({ id: s.healthProtocols.id });
    savedId = inserted.id;
  }

  updateTag(cacheTags.health(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true, id: savedId };
}

export async function toggleHealthProtocolEnd(
  id: number,
  endDate: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isDbId(id)) return { ok: false, error: "Protocolo no válido" };
  if (endDate !== null && !isValidISODate(endDate)) return { ok: false, error: "Fecha no válida" };
  const db = await getDb();
  await db
    .update(s.healthProtocols)
    .set({ endDate, updatedAt: new Date() })
    .where(and(eq(s.healthProtocols.id, id), eq(s.healthProtocols.userId, user.id)));
  updateTag(cacheTags.health(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}

export async function deleteHealthProtocol(id: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!isDbId(id)) return { ok: false, error: "Protocolo no válido" };
  const db = await getDb();
  await db
    .delete(s.healthProtocols)
    .where(and(eq(s.healthProtocols.id, id), eq(s.healthProtocols.userId, user.id)));
  updateTag(cacheTags.health(user.id));
  updateTag(cacheTags.coach(user.id));
  refresh();
  return { ok: true };
}
