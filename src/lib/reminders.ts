import { TIME_ZONE } from "./dates";
import type { DayKind } from "./schedule";

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag?: string;
};

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Devuelve la fecha 'YYYY-MM-DD', hora (0–23) y minuto (0–59) locales para `now` en la zona horaria dada. */
export function localTimeAndDate(
  now: Date,
  timeZone: string,
): { date: string; hour: number; minute: number } {
  const tz = isValidTimeZone(timeZone) ? timeZone : TIME_ZONE;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute")) % 60;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour,
    minute,
  };
}

/** Devuelve la fecha 'YYYY-MM-DD' y la hora local (0–23) para `now` en la zona horaria dada. */
export function localHourAndDate(now: Date, timeZone: string): { date: string; hour: number } {
  const { date, hour } = localTimeAndDate(now, timeZone);
  return { date, hour };
}

export type ReminderCheckInput = {
  now: Date;
  reminderEnabled: boolean;
  reminderHour: number;
  reminderTimeZone: string;
  reminderLastSentDate: string | null;
  hasActivityOrWorkoutToday: boolean;
  hasIntakeToday: boolean;
  proteinShortfallG?: number;
};

export type ReminderDecision = {
  shouldSend: boolean;
  today: string;
  missingIntake: boolean;
  missingActivity: boolean;
  missingProteinG?: number;
};

/**
 * Decide si toca enviar el recordatorio diario al usuario en este momento.
 * Solo avisa cuando:
 * - el recordatorio está activo,
 * - coincide la hora local configurada,
 * - aún no se ha enviado hoy,
 * - y falta registrar kcal comidas, alguna actividad/entreno hoy, o faltan ≥30 g de proteína.
 */
export function shouldSendDailyReminder(input: ReminderCheckInput): ReminderDecision {
  const { date: today, hour } = localHourAndDate(input.now, input.reminderTimeZone);
  const missingIntake = !input.hasIntakeToday;
  const missingActivity = !input.hasActivityOrWorkoutToday;
  const missingProteinG =
    input.hasIntakeToday && (input.proteinShortfallG ?? 0) >= 30 ? Math.round(input.proteinShortfallG!) : 0;
  const extra = missingProteinG > 0 ? { missingProteinG } : {};

  if (!input.reminderEnabled) {
    return { shouldSend: false, today, missingIntake, missingActivity, ...extra };
  }
  if (hour !== input.reminderHour) {
    return { shouldSend: false, today, missingIntake, missingActivity, ...extra };
  }
  if (input.reminderLastSentDate === today) {
    return { shouldSend: false, today, missingIntake, missingActivity, ...extra };
  }
  if (!missingIntake && !missingActivity && missingProteinG === 0) {
    return { shouldSend: false, today, missingIntake, missingActivity };
  }
  return { shouldSend: true, today, missingIntake, missingActivity, ...extra };
}

export function buildReminderPayload({
  missingIntake,
  missingActivity,
  missingProteinG = 0,
}: {
  missingIntake: boolean;
  missingActivity: boolean;
  missingProteinG?: number;
}): PushPayload {
  if (missingIntake && missingActivity) {
    return {
      title: "Cierre del día",
      body: "¿Cuánto has caminado o qué actividades extra has hecho hoy? Añádelas junto a tus kcal.",
      url: "/cierre",
      tag: "daily-reminder",
    };
  }
  if (missingIntake) {
    return {
      title: "Te faltan las kcal de hoy",
      body: "Añade las kcal comidas para cerrar el balance de hoy.",
      url: "/cierre",
      tag: "daily-reminder",
    };
  }
  if (!missingActivity && missingProteinG >= 30) {
    return {
      title: `Te faltan ~${missingProteinG} g de proteína hoy`,
      body: "Aún estás a tiempo de cuadrar tu objetivo proteico antes de cerrar el día.",
      url: "/comidas",
      tag: "daily-reminder",
    };
  }
  return {
    title: "¿Algo de actividad hoy?",
    body: "¿Cuánto has caminado o qué actividades extra has hecho hoy? Regístralo antes de cerrar el día.",
    url: "/cierre",
    tag: "daily-reminder",
  };
}

export type WorkoutReminderCheckInput = {
  now: Date;
  enabled: boolean;
  hour: number;
  minute: number;
  timeZone: string;
  lastSentDate: string | null;
  plannedKind: DayKind;
  plannedSource: "override" | "plan" | "none";
  alreadyStartedOrDoneToday: boolean;
};

export type WorkoutReminderDecision = {
  shouldSend: boolean;
  today: string;
  reason?:
    | "disabled"
    | "wrong_time"
    | "already_sent"
    | "already_started"
    | "rest_day";
};

/**
 * Decide si toca enviar el aviso motivador de inicio de rutina en este momento.
 * Usa bloques de 30 min (00–29 y 30–59) para absorber el jitter del scheduler en Vercel.
 * Solo avisa cuando:
 * - el recordatorio de entreno está activo,
 * - coincide la franja de 30 min en su zona horaria,
 * - aún no se ha enviado hoy,
 * - el usuario no ha empezado/completado ya el entreno hoy,
 * - y hoy no es un día de descanso en su plan activo (si no tiene plan, avisa todos los días).
 */
export function shouldSendWorkoutReminder(
  input: WorkoutReminderCheckInput,
): WorkoutReminderDecision {
  const { date: today, hour, minute } = localTimeAndDate(input.now, input.timeZone);
  if (!input.enabled) {
    return { shouldSend: false, today, reason: "disabled" };
  }
  const targetSlot = input.minute >= 30 ? 30 : 0;
  const currentSlot = minute >= 30 ? 30 : 0;
  if (hour !== input.hour || currentSlot !== targetSlot) {
    return { shouldSend: false, today, reason: "wrong_time" };
  }
  if (input.lastSentDate === today) {
    return { shouldSend: false, today, reason: "already_sent" };
  }
  if (input.alreadyStartedOrDoneToday) {
    return { shouldSend: false, today, reason: "already_started" };
  }
  if (input.plannedSource !== "none" && input.plannedKind === "rest") {
    return { shouldSend: false, today, reason: "rest_day" };
  }
  return { shouldSend: true, today };
}
