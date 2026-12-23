import "server-only";
import crypto from "node:crypto";
import * as webpush from "web-push";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema as s, type DB } from "@/db";
import { activityLabel } from "./kcal";
import {
  buildReminderPayload,
  localHourAndDate,
  localTimeAndDate,
  shouldSendDailyReminder,
  shouldSendWorkoutReminder,
  type PushPayload,
} from "./reminders";
import { resolveDay, type DayKind } from "./schedule";
import { isUnwellStatus, normalizeWellbeingStatus } from "./wellbeing";
import { normalizeWorkoutMinute, pickWorkoutMotivationMessage } from "./workout-motivation";

let vapidInitialized = false;

function cleanEnv(value: string | undefined): string {
  return (value ?? "").trim().replace(/^['"]|['"]$/g, "");
}

export function getVapidPublicKey(): string {
  return cleanEnv(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
}

export function isPushConfigured(): boolean {
  return Boolean(getVapidPublicKey() && cleanEnv(process.env.VAPID_PRIVATE_KEY));
}

function normalizeVapidSubject(raw: string): string {
  if (!raw) return "mailto:admin@gym-planner.local";
  if (raw.startsWith("mailto:") || raw.startsWith("https://") || raw.startsWith("http://")) {
    return raw;
  }
  if (raw.includes("@")) return `mailto:${raw}`;
  return raw;
}

function ensureVapid() {
  if (vapidInitialized) return;
  const publicKey = getVapidPublicKey();
  const privateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
  const subject = normalizeVapidSubject(cleanEnv(process.env.VAPID_SUBJECT));
  if (!publicKey || !privateKey) {
    throw new Error("Faltan las claves VAPID (NEXT_PUBLIC_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY)");
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
  const derivedPublicKey = ecdh.getPublicKey().toString("base64url");
  if (derivedPublicKey !== publicKey) {
    throw new Error(
      "NEXT_PUBLIC_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY no son pareja. Genera ambas juntas con `npx web-push generate-vapid-keys` y pégalas en Vercel.",
    );
  }
  vapidInitialized = true;
}

/** Un servicio push que no responde no puede retener el envío a los demás. */
const PUSH_TIMEOUT_MS = 10_000;
const REMINDER_BATCH = 5;

type ReminderOutcome = "notified" | "skipped" | "failed";

/** Procesa a los usuarios en grupos pequeños. El fallo de uno se anota y no detiene a los demás. */
async function processReminders<T extends { id: number }>(
  users: T[],
  handle: (user: T) => Promise<ReminderOutcome>,
): Promise<Record<ReminderOutcome, number>> {
  const counts = { notified: 0, skipped: 0, failed: 0 };
  for (let i = 0; i < users.length; i += REMINDER_BATCH) {
    const outcomes = await Promise.all(
      users.slice(i, i + REMINDER_BATCH).map((user) =>
        handle(user).catch((err: unknown): ReminderOutcome => {
          console.error(`[push] Error procesando el recordatorio del usuario ${user.id}:`, err);
          return "failed";
        }),
      ),
    );
    for (const outcome of outcomes) counts[outcome] += 1;
  }
  return counts;
}

export async function sendPushToUser(
  userId: number,
  payload: PushPayload,
): Promise<{ sent: number; removed: number; failed: number; lastError?: string }> {
  ensureVapid();
  const db = await getDb();
  const subs = await db
    .select()
    .from(s.pushSubscriptions)
    .where(eq(s.pushSubscriptions.userId, userId));

  if (subs.length === 0) return { sent: 0, removed: 0, failed: 0 };

  const body = JSON.stringify(payload);
  let sent = 0;
  let removed = 0;
  let failed = 0;
  let lastError: string | undefined;
  const now = new Date();

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          body,
          { TTL: 60 * 60 * 6, timeout: PUSH_TIMEOUT_MS },
        );
        sent += 1;
        await db
          .update(s.pushSubscriptions)
          .set({ lastUsedAt: now })
          .where(eq(s.pushSubscriptions.id, sub.id));
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          removed += 1;
          await db.delete(s.pushSubscriptions).where(eq(s.pushSubscriptions.id, sub.id));
        } else {
          failed += 1;
          const msg = err instanceof Error ? err.message : String(err);
          const errBody =
            typeof err === "object" &&
            err !== null &&
            "body" in err &&
            typeof (err as { body?: unknown }).body === "string"
              ? (err as { body: string }).body.trim().slice(0, 200)
              : "";
          lastError = statusCode
            ? `HTTP ${statusCode}${errBody ? `: ${errBody}` : `: ${msg}`}`
            : msg;
          console.error(`[push] Error enviando notificación a sub ${sub.id}:`, err);
        }
      }
    }),
  );

  return { sent, removed, failed, lastError };
}

/**
 * Revisa todos los usuarios con recordatorio activo y al menos una suscripción push,
 * y les envía el recordatorio si coincide su hora local y hoy les falta registrar kcal o actividad.
 */
export async function runDailyReminders(now: Date = new Date()): Promise<{
  checked: number;
  notified: number;
  skipped: number;
  failed: number;
}> {
  if (!isPushConfigured()) {
    return { checked: 0, notified: 0, skipped: 0, failed: 0 };
  }
  const db = await getDb();

  const subUsers = await db
    .selectDistinct({ userId: s.pushSubscriptions.userId })
    .from(s.pushSubscriptions);
  if (subUsers.length === 0) {
    return { checked: 0, notified: 0, skipped: 0, failed: 0 };
  }

  const candidateUsers = await db
    .select({
      id: s.users.id,
      bodyWeightKg: s.users.bodyWeightKg,
      reminderEnabled: s.users.reminderEnabled,
      reminderHour: s.users.reminderHour,
      reminderTimeZone: s.users.reminderTimeZone,
      reminderLastSentDate: s.users.reminderLastSentDate,
    })
    .from(s.users)
    .where(
      and(
        eq(s.users.reminderEnabled, true),
        inArray(
          s.users.id,
          subUsers.map((r) => r.userId),
        ),
      ),
    );

  const counts = await processReminders(candidateUsers, async (user) => {
    const { date: today, hour } = localHourAndDate(now, user.reminderTimeZone);
    if (hour !== user.reminderHour || user.reminderLastSentDate === today) {
      return "skipped";
    }

    const [todayActivities, todayIntake, goalRow, todayWellbeing] = await Promise.all([
      db
        .select({ id: s.activities.id })
        .from(s.activities)
        .where(and(eq(s.activities.userId, user.id), eq(s.activities.date, today)))
        .limit(1),
      db
        .select({ id: s.intakeLogs.id, proteinG: s.intakeLogs.proteinG })
        .from(s.intakeLogs)
        .where(and(eq(s.intakeLogs.userId, user.id), eq(s.intakeLogs.date, today)))
        .limit(1),
      db
        .select({ targetProteinG: s.userGoals.targetProteinG })
        .from(s.userGoals)
        .where(eq(s.userGoals.userId, user.id))
        .limit(1),
      db
        .select({ status: s.wellbeingLogs.status })
        .from(s.wellbeingLogs)
        .where(and(eq(s.wellbeingLogs.userId, user.id), eq(s.wellbeingLogs.date, today)))
        .limit(1),
    ]);

    const targetProtein = goalRow[0]?.targetProteinG ?? Math.round(user.bodyWeightKg * 1.9);
    const loggedProtein = todayIntake[0]?.proteinG;
    const proteinShortfallG =
      loggedProtein !== null && loggedProtein !== undefined ? Math.max(0, targetProtein - loggedProtein) : 0;
    const hasWellbeingToday = todayWellbeing.length > 0;
    const isUnwellToday =
      hasWellbeingToday && isUnwellStatus(normalizeWellbeingStatus(todayWellbeing[0].status));

    const decision = shouldSendDailyReminder({
      now,
      reminderEnabled: user.reminderEnabled,
      reminderHour: user.reminderHour,
      reminderTimeZone: user.reminderTimeZone,
      reminderLastSentDate: user.reminderLastSentDate,
      // El gimnasio no oculta el recordatorio de caminar/actividades adicionales.
      hasActivityOrWorkoutToday: todayActivities.length > 0,
      hasIntakeToday: todayIntake.length > 0,
      proteinShortfallG,
      hasWellbeingToday,
      isUnwellToday,
    });

    if (!decision.shouldSend) {
      return "skipped";
    }

    const payload = buildReminderPayload({
      missingIntake: decision.missingIntake,
      missingActivity: decision.missingActivity,
      missingProteinG: decision.missingProteinG,
      missingWellbeing: decision.missingWellbeing,
    });

    const result = await sendPushToUser(user.id, payload);
    if (result.sent > 0) {
      await db
        .update(s.users)
        .set({ reminderLastSentDate: decision.today })
        .where(eq(s.users.id, user.id));
      return "notified";
    }
    return result.failed > 0 ? "failed" : "skipped";
  });

  return { checked: candidateUsers.length, ...counts };
}

export async function resolveUserPlanForDate(
  db: DB,
  userId: number,
  date: string,
): Promise<{
  kind: DayKind;
  source: "override" | "plan" | "none";
  activityType: string | null;
  planName: string | null;
}> {
  const [activePlans, overrides] = await Promise.all([
    db
      .select()
      .from(s.plans)
      .where(and(eq(s.plans.userId, userId), eq(s.plans.isActive, true)))
      .orderBy(desc(s.plans.id))
      .limit(1),
    db
      .select()
      .from(s.calendarOverrides)
      .where(and(eq(s.calendarOverrides.userId, userId), eq(s.calendarOverrides.date, date)))
      .limit(1),
  ]);

  const activePlan = activePlans[0] ?? null;
  const planDaysRows = activePlan
    ? await db.select().from(s.planDays).where(eq(s.planDays.planId, activePlan.id))
    : [];

  const resolved = resolveDay(
    date,
    activePlan,
    planDaysRows.map((d) => ({ ...d, kind: d.kind as DayKind })),
    overrides.map((o) => ({ ...o, kind: o.kind as DayKind })),
  );

  let planName: string | null = null;
  if (resolved.kind === "workout" && resolved.routineId !== null) {
    const [routine] = await db
      .select({ name: s.routines.name })
      .from(s.routines)
      .where(and(eq(s.routines.id, resolved.routineId), eq(s.routines.userId, userId)))
      .limit(1);
    planName = routine?.name ?? null;
  } else if (resolved.kind === "activity" && resolved.activityType) {
    planName = activityLabel(resolved.activityType);
  }

  return {
    kind: resolved.kind,
    source: resolved.source,
    activityType: resolved.activityType,
    planName,
  };
}

/**
 * Revisa todos los usuarios con aviso motivador de entreno activo y al menos una suscripción push,
 * y les envía un mensaje gracioso/motivador adaptado a su franja horaria y a la rutina de hoy.
 */
export async function runWorkoutReminders(now: Date = new Date()): Promise<{
  checked: number;
  notified: number;
  skipped: number;
  failed: number;
}> {
  if (!isPushConfigured()) {
    return { checked: 0, notified: 0, skipped: 0, failed: 0 };
  }
  const db = await getDb();

  const subUsers = await db
    .selectDistinct({ userId: s.pushSubscriptions.userId })
    .from(s.pushSubscriptions);
  if (subUsers.length === 0) {
    return { checked: 0, notified: 0, skipped: 0, failed: 0 };
  }

  const candidateUsers = await db
    .select({
      id: s.users.id,
      reminderTimeZone: s.users.reminderTimeZone,
      workoutReminderEnabled: s.users.workoutReminderEnabled,
      workoutReminderHour: s.users.workoutReminderHour,
      workoutReminderMinute: s.users.workoutReminderMinute,
      workoutReminderTone: s.users.workoutReminderTone,
      workoutReminderLastSentDate: s.users.workoutReminderLastSentDate,
      workoutReminderLastMsgIdx: s.users.workoutReminderLastMsgIdx,
    })
    .from(s.users)
    .where(
      and(
        eq(s.users.workoutReminderEnabled, true),
        inArray(
          s.users.id,
          subUsers.map((r) => r.userId),
        ),
      ),
    );

  const counts = await processReminders(candidateUsers, async (user) => {
    const { date: today, hour, minute } = localTimeAndDate(now, user.reminderTimeZone);
    const targetSlot = normalizeWorkoutMinute(user.workoutReminderMinute);
    const currentSlot = normalizeWorkoutMinute(minute);
    if (
      hour !== user.workoutReminderHour ||
      currentSlot !== targetSlot ||
      user.workoutReminderLastSentDate === today
    ) {
      return "skipped";
    }

    const [planned, todaySessions, todayWellbeing] = await Promise.all([
      resolveUserPlanForDate(db, user.id, today),
      db
        .select({ id: s.workoutSessions.id })
        .from(s.workoutSessions)
        .where(and(eq(s.workoutSessions.userId, user.id), eq(s.workoutSessions.date, today)))
        .limit(1),
      db
        .select({ status: s.wellbeingLogs.status })
        .from(s.wellbeingLogs)
        .where(and(eq(s.wellbeingLogs.userId, user.id), eq(s.wellbeingLogs.date, today)))
        .limit(1),
    ]);

    const isUnwellToday =
      todayWellbeing.length > 0 &&
      isUnwellStatus(normalizeWellbeingStatus(todayWellbeing[0].status));

    let alreadyStartedOrDoneToday = todaySessions.length > 0;
    if (!alreadyStartedOrDoneToday && planned.kind === "activity" && planned.activityType) {
      const donePlannedActivity = await db
        .select({ id: s.activities.id })
        .from(s.activities)
        .where(
          and(
            eq(s.activities.userId, user.id),
            eq(s.activities.date, today),
            eq(s.activities.type, planned.activityType),
          ),
        )
        .limit(1);
      alreadyStartedOrDoneToday = donePlannedActivity.length > 0;
    }

    const decision = shouldSendWorkoutReminder({
      now,
      enabled: user.workoutReminderEnabled,
      hour: user.workoutReminderHour,
      minute: user.workoutReminderMinute,
      timeZone: user.reminderTimeZone,
      lastSentDate: user.workoutReminderLastSentDate,
      plannedKind: planned.kind,
      plannedSource: planned.source,
      alreadyStartedOrDoneToday,
      isUnwellToday,
    });

    if (!decision.shouldSend) {
      return "skipped";
    }

    const picked = pickWorkoutMotivationMessage({
      hour: user.workoutReminderHour,
      tone: user.workoutReminderTone,
      planName: planned.planName,
      lastMsgIdx: user.workoutReminderLastMsgIdx,
    });

    const result = await sendPushToUser(user.id, picked.payload);
    if (result.sent > 0) {
      await db
        .update(s.users)
        .set({
          workoutReminderLastSentDate: decision.today,
          workoutReminderLastMsgIdx: picked.index,
        })
        .where(eq(s.users.id, user.id));
      return "notified";
    }
    return result.failed > 0 ? "failed" : "skipped";
  });

  return { checked: candidateUsers.length, ...counts };
}
