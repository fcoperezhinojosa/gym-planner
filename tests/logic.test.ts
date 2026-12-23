import { describe, expect, it } from "vitest";
import { propagate, applyToAll, nextSet } from "../src/lib/sets";
import { normalizeSlot, planSwapOverrides, resolveDay, slotsEqual, weekIndexFor } from "../src/lib/schedule";
import { addDays, isoWeekday, startOfWeek, todayISO, daysInMonth, addMonths } from "../src/lib/dates";
import {
  ACTIVITY_TYPES,
  CARDIO_TYPES,
  estimateKcal,
  estimateWalkingKcalFromKm,
  metFor,
  stepsToKm,
  walkingDurationMin,
} from "../src/lib/kcal";
import { aggregateEnergy, basalKcal, energyVerdict, periodStart } from "../src/lib/energy";
import { isRedirectError, safeBackHref, safeBackLabel, withBackParams } from "../src/lib/navigation";
import { EMPTY_PAUSE, computeElapsedSec, formatClock, pauseTimer, resumeTimer } from "../src/lib/session-timer";
import { epley1RM, suggestWeight, weekStreak } from "../src/lib/stats";
import {
  buildReminderPayload,
  isValidTimeZone,
  localHourAndDate,
  localTimeAndDate,
  shouldSendDailyReminder,
  shouldSendWorkoutReminder,
} from "../src/lib/reminders";
import {
  WORKOUT_MOTIVATION_MESSAGES,
  WORKOUT_TIME_OPTIONS,
  buildUpcomingWorkoutReminders,
  createSeededRng,
  formatWorkoutMotivationPayload,
  getWorkoutMessagePool,
  isValidWorkoutTone,
  normalizeWorkoutMinute,
  pickWorkoutMotivationMessage,
  timeSlotForHour,
} from "../src/lib/workout-motivation";
import { BOOT_STEPS, LOADER_VARIANT_COUNT, WELCOME_MESSAGES, pickBootConfig, resolveBootConfig } from "../src/lib/boot-loader";
import {
  EMPTY_REST_ROTATION,
  LONG_REST_THRESHOLD_SEC,
  REST_ANIMATIONS,
  REST_ANIMATION_BY_ID,
  pickNextRestMoment,
  shouldExpandRest,
} from "../src/lib/rest-motivation";
import {
  CELEBRATION_ANIMATIONS,
  CELEBRATION_BY_ID,
  EMPTY_CELEBRATION_ROTATION,
  didJustCompleteWorkout,
  isSessionFullyCompleted,
  pickNextCelebration,
} from "../src/lib/workout-celebration";
import { calendarCellEmojis, doneDayEmojis, doneDayTitle } from "../src/lib/week";
import { reconcileRestWithNative, type NativeRestState } from "../src/lib/native-rest-timer";
import {
  formatNextReminderLabel,
  shouldAutoSyncNativeReminder,
  shouldAutoSyncNativeWorkoutReminder,
} from "../src/lib/native-daily-reminder";
import type { CalendarDay } from "../src/lib/data";

describe("propagate", () => {
  it("3x12 → cambiar una a 16 cambia todas", () => {
    const sets = [12, 12, 12].map((w) => ({ reps: 10, weightKg: w }));
    expect(propagate(sets, 0, "weightKg", 16).map((s) => s.weightKg)).toEqual([16, 16, 16]);
  });
  it("no rompe una pirámide", () => {
    const sets = [12, 14, 16].map((w) => ({ reps: 10, weightKg: w }));
    expect(propagate(sets, 0, "weightKg", 13).map((s) => s.weightKg)).toEqual([13, 14, 16]);
  });
  it("no toca series completadas", () => {
    const sets = [
      { reps: 10, weightKg: 16, completed: true },
      { reps: 10, weightKg: 16, completed: false },
      { reps: 10, weightKg: 16, completed: false },
    ];
    expect(propagate(sets, 2, "weightKg", 14).map((s) => s.weightKg)).toEqual([16, 14, 14]);
  });
  it("funciona con reps", () => {
    const sets = [10, 10, 8].map((r) => ({ reps: r, weightKg: 20 }));
    expect(propagate(sets, 1, "reps", 12).map((s) => s.reps)).toEqual([12, 12, 8]);
  });
  it("applyToAll y nextSet", () => {
    const sets = [{ reps: 8, weightKg: 10 }, { reps: 8, weightKg: 12 }];
    expect(applyToAll(sets, "weightKg", 20).map((s) => s.weightKg)).toEqual([20, 20]);
    expect(nextSet(sets)).toEqual({ reps: 8, weightKg: 12, completed: false });
  });
});

describe("dates", () => {
  it("weekday y semanas", () => {
    expect(isoWeekday("2026-11-02")).toBe(1); // lunes
    expect(isoWeekday("2026-11-08")).toBe(7);
    expect(startOfWeek("2026-11-05")).toBe("2026-11-02");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30"); // cambio de hora
    expect(daysInMonth("2028-02-10")).toBe(29);
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-01");
  });
  it("hoy en Madrid", () => {
    expect(todayISO(new Date("2026-11-02T23:30:00Z"), "Europe/Madrid")).toBe("2026-11-03");
  });
});

describe("schedule", () => {
  const plan = { startDate: "2026-11-04", cycleWeeks: 2 }; // miércoles
  it("semana A/B alterna por semanas naturales", () => {
    expect(weekIndexFor("2026-11-02", plan)).toBe(0); // lunes de la misma semana
    expect(weekIndexFor("2026-11-08", plan)).toBe(0);
    expect(weekIndexFor("2026-11-09", plan)).toBe(1);
    expect(weekIndexFor("2026-11-16", plan)).toBe(0);
    expect(weekIndexFor("2026-10-26", plan)).toBe(1); // antes del inicio
  });
  it("resuelve plan y excepciones", () => {
    const plan = { startDate: "2026-11-02", cycleWeeks: 2 };
    const days = [
      { weekIndex: 0, weekday: 1, kind: "workout" as const, routineId: 1, activityType: null, extraActivities: ["walking"], label: null },
      { weekIndex: 1, weekday: 1, kind: "workout" as const, routineId: 2, activityType: null, extraActivities: [], label: null },
      { weekIndex: 0, weekday: 4, kind: "activity" as const, routineId: null, activityType: "padel", extraActivities: [], label: null },
    ];
    expect(resolveDay("2026-11-02", plan, days).routineId).toBe(1);
    expect(resolveDay("2026-11-02", plan, days).extraActivities).toEqual(["walking"]);
    expect(resolveDay("2026-11-03", plan, days).extraActivities).toEqual([]);
    expect(resolveDay("2026-11-09", plan, days).routineId).toBe(2);
    expect(resolveDay("2026-11-05", plan, days).activityType).toBe("padel");
    expect(resolveDay("2026-11-03", plan, days).kind).toBe("rest");
    const ov = [{ date: "2026-11-05", kind: "rest" as const, routineId: null, activityType: null, extraActivities: [], label: "Lesión" }];
    const r = resolveDay("2026-11-05", plan, days, ov);
    expect(r.kind).toBe("rest");
    expect(r.source).toBe("override");
    expect(resolveDay("2026-11-05", null, []).source).toBe("none");
    expect(resolveDay("2026-10-26", plan, days).source).toBe("none"); // antes del inicio
  });
  it("normaliza varias actividades en un día", () => {
    const base = { routineId: null, label: null };
    // Descanso + extras → la primera extra pasa a ser la principal
    expect(normalizeSlot({ ...base, kind: "rest", activityType: null, extraActivities: ["walking", "elliptical"] })).toMatchObject({
      kind: "activity",
      activityType: "walking",
      extraActivities: ["elliptical"],
    });
    // Sin duplicados ni repetir la principal
    expect(normalizeSlot({ ...base, kind: "activity", activityType: "padel", extraActivities: ["padel", "walking", "walking"] }).extraActivities).toEqual(["walking"]);
    // Gimnasio + actividades
    expect(normalizeSlot({ ...base, kind: "workout", routineId: 1, activityType: null, extraActivities: ["walking"] }).extraActivities).toEqual(["walking"]);
    expect(normalizeSlot({ ...base, kind: "rest", activityType: null, extraActivities: [] }).extraActivities).toEqual([]);
  });
  it("calcula overrides al intercambiar dos días y limpia excepciones al deshacer", () => {
    const plan = { startDate: "2026-11-30", cycleWeeks: 1 };
    const days = [
      { weekIndex: 0, weekday: 3, kind: "workout" as const, routineId: 10, activityType: null, extraActivities: ["walking"], label: "Cuádriceps" },
      { weekIndex: 0, weekday: 4, kind: "rest" as const, routineId: null, activityType: null, extraActivities: [], label: null },
      { weekIndex: 0, weekday: 5, kind: "workout" as const, routineId: 20, activityType: null, extraActivities: [], label: null },
    ];

    // Miércoles (Pierna + Caminar) → Jueves (Descanso)
    const first = planSwapOverrides("2026-12-02", "2026-12-03", plan, days, []);
    expect(first.changed).toBe(true);
    expect(first.from).toEqual({ kind: "rest", routineId: null, activityType: null, extraActivities: [], label: null });
    expect(first.to).toEqual({ kind: "workout", routineId: 10, activityType: null, extraActivities: ["walking"], label: "Cuádriceps" });

    // Deshacer el intercambio devuelve ambos días al plan base (overrides = null)
    const afterFirst = [
      { date: "2026-12-02", ...first.from! },
      { date: "2026-12-03", ...first.to! },
    ];
    const undone = planSwapOverrides("2026-12-02", "2026-12-03", plan, days, afterFirst);
    expect(undone).toEqual({ changed: true, from: null, to: null });

    // Dos días iguales (dos descansos) no generan cambios
    const same = planSwapOverrides("2026-12-03", "2026-12-06", plan, days, []);
    expect(same.changed).toBe(false);

    // Intercambio entre dos entrenos (Mié ↔ Vie)
    const twoWorkouts = planSwapOverrides("2026-12-02", "2026-12-04", plan, days, []);
    expect(twoWorkouts.changed).toBe(true);
    expect(twoWorkouts.from?.routineId).toBe(20);
    expect(twoWorkouts.to?.routineId).toBe(10);

    // slotsEqual detecta diferencias en extras y nota
    expect(
      slotsEqual(
        { kind: "workout", routineId: 10, activityType: null, extraActivities: ["walking"], label: "A" },
        { kind: "workout", routineId: 10, activityType: null, extraActivities: ["walking"], label: "A" },
      ),
    ).toBe(true);
    expect(
      slotsEqual(
        { kind: "workout", routineId: 10, activityType: null, extraActivities: ["walking"], label: "A" },
        { kind: "workout", routineId: 10, activityType: null, extraActivities: [], label: "A" },
      ),
    ).toBe(false);
  });
});

describe("kcal y stats", () => {
  it("MET", () => {
    expect(estimateKcal(5, 75, 60)).toBe(375);
    expect(estimateKcal(metFor("padel", "moderate"), 75, 90)).toBe(731);
    expect(estimateKcal(5, 0, 60)).toBe(0);
    expect(CARDIO_TYPES.every((k) => Boolean(ACTIVITY_TYPES[k]))).toBe(true);
  });
  it("caminar por km y pasos", () => {
    expect(stepsToKm(10000)).toBe(7.5);
    expect(stepsToKm(10000, 180)).toBeCloseTo(7.47, 2);
    expect(walkingDurationMin(5, "moderate")).toBe(60);
    expect(estimateWalkingKcalFromKm(5, 75, "moderate")).toBe(263);
    expect(estimateWalkingKcalFromKm(stepsToKm(10000), 75, "moderate")).toBe(394);
    expect(estimateWalkingKcalFromKm(0, 75, "moderate")).toBe(0);
  });
  it("1RM y sugerencias", () => {
    expect(epley1RM(100, 1)).toBe(100);
    expect(epley1RM(100, 10)).toBe(133.3);
    const done = [{ reps: 10, weightKg: 16, completed: true }, { reps: 10, weightKg: 16, completed: true }];
    expect(suggestWeight(done, 10)).toBe(18.5);
    expect(suggestWeight([{ reps: 8, weightKg: 16, completed: true }], 10)).toBeNull();
  });
  it("racha", () => {
    expect(weekStreak([{ done: 4, planned: 4 }, { done: 3, planned: 4 }, { done: 4, planned: 4 }, { done: 1, planned: 4 }])).toBe(1);
    expect(weekStreak([{ done: 4, planned: 4 }, { done: 4, planned: 4 }, { done: 4, planned: 4 }])).toBe(3);
  });
  it("una semana enfermo ni suma ni corta la racha", () => {
    const ok = { done: 4, planned: 4, unwellDays: 0 };
    const sick = { done: 0, planned: 0, unwellDays: 7 };
    expect(weekStreak([ok, sick, ok])).toBe(2);
    expect(weekStreak([ok, ok, sick])).toBe(2);
    expect(weekStreak([sick])).toBe(0);
    // Sin enfermedad, una semana vacía sigue cortando la racha.
    expect(weekStreak([ok, { done: 0, planned: 0, unwellDays: 0 }, ok])).toBe(1);
    // Enfermo parte de la semana, pero con entrenos pendientes sin hacer: también corta.
    expect(weekStreak([ok, { done: 1, planned: 2, unwellDays: 2 }, ok])).toBe(1);
  });
});

describe("balance energético", () => {
  it("Mifflin-St Jeor con datos completos", () => {
    expect(basalKcal({ sex: "male", age: 30, heightCm: 180, weightKg: 80 })).toEqual({ kcal: 1780, exact: true });
    expect(basalKcal({ sex: "female", age: 30, heightCm: 165, weightKg: 60 }).kcal).toBe(1320);
  });
  it("aproximación si faltan datos", () => {
    expect(basalKcal({ weightKg: 80 })).toEqual({ kcal: 1760, exact: false });
  });
  it("agrupa por semana y calcula balance solo con días de consumo conocido", () => {
    const days = [
      { date: "2026-11-02", gym: 300, other: 0, intake: 2500 },
      { date: "2026-11-03", gym: 0, other: 400, intake: null },
      { date: "2026-11-09", gym: 0, other: 0, intake: 1800 },
    ];
    const [w1, w2] = aggregateEnergy(days, "week", 2000, null);
    expect(w1).toMatchObject({ key: "2026-11-02", days: 2, burned: 4700, intake: 2500, intakeDays: 1, balance: 200 });
    expect(w2).toMatchObject({ key: "2026-11-09", burned: 2000, balance: -200 });
  });
  it("usa el consumo habitual si no hay registro", () => {
    const [d] = aggregateEnergy([{ date: "2026-11-02", gym: 0, other: 0, intake: null }], "day", 2000, 2300);
    expect(d.balance).toBe(300);
  });
  it("agrupa por mes", () => {
    const b = aggregateEnergy(
      [
        { date: "2026-10-31", gym: 0, other: 0, intake: null },
        { date: "2026-11-01", gym: 0, other: 0, intake: null },
      ],
      "month",
      2000,
      null,
    );
    expect(b.map((x) => x.key)).toEqual(["2026-10-01", "2026-11-01"]);
    expect(b[0].intake).toBeNull();
  });
  it("periodStart", () => {
    expect(periodStart("2026-11-08", "day", 14)).toBe("2026-10-26");
    expect(periodStart("2026-11-08", "week", 12)).toBe("2026-08-17");
    expect(periodStart("2026-11-08", "month", 6)).toBe("2026-06-01");
  });
  it("veredicto", () => {
    expect(energyVerdict(null).tone).toBe("neutral");
    expect(energyVerdict(400).tone).toBe("warn");
    expect(energyVerdict(-100).tone).toBe("good");
    expect(energyVerdict(-500).tone).toBe("good");
    expect(energyVerdict(-1200).tone).toBe("danger");
  });
});

describe("navegación de vuelta", () => {
  it("acepta rutas internas relativas y bloquea URLs externas", () => {
    expect(safeBackHref("/rutinas/3", "/ejercicios")).toBe("/rutinas/3");
    expect(safeBackHref("/sesion/5?ex=12", "/ejercicios")).toBe("/sesion/5?ex=12");
    expect(safeBackHref("https://evil.com", "/ejercicios")).toBe("/ejercicios");
    expect(safeBackHref("//evil.com/path", "/ejercicios")).toBe("/ejercicios");
    expect(safeBackHref("/\\evil", "/ejercicios")).toBe("/ejercicios");
    expect(safeBackHref(undefined, "/ejercicios")).toBe("/ejercicios");
  });

  it("construye parámetros from y label de forma segura", () => {
    expect(withBackParams("/ejercicios/Barbell_Row", "/rutinas/4", "Espalda")).toBe(
      "/ejercicios/Barbell_Row?from=%2Frutinas%2F4&label=Espalda",
    );
    expect(withBackParams("/sesion/9?ex=2", "/calendario?d=2026-11-20", "Calendario")).toBe(
      "/sesion/9?ex=2&from=%2Fcalendario%3Fd%3D2026-11-20&label=Calendario",
    );
    expect(safeBackLabel("  Espalda  ", "Ejercicios")).toBe("Espalda");
    expect(safeBackLabel("", "Ejercicios")).toBe("Ejercicios");
  });

  it("detecta NEXT_REDIRECT correctamente", () => {
    expect(isRedirectError({ digest: "NEXT_REDIRECT;replace;/;307;" })).toBe(true);
    expect(isRedirectError(new Error("boom"))).toBe(false);
    expect(isRedirectError(null)).toBe(false);
  });
});

describe("cronómetro de sesión con pausa", () => {
  it("calcula el tiempo activo descontando múltiples pausas", () => {
    const start = 1_000_000;
    // 60 s corriendo
    expect(computeElapsedSec(start, start + 60_000, EMPTY_PAUSE)).toBe(60);
    // Pausa en t+60 s; aunque pasen 300 s, sigue congelado en 60 s
    const p1 = pauseTimer(EMPTY_PAUSE, start + 60_000);
    expect(computeElapsedSec(start, start + 360_000, p1)).toBe(60);
    // Reanuda en t+360 s (300 s pausado); a t+400 s lleva 100 s activos
    const r1 = resumeTimer(p1, start + 360_000);
    expect(r1).toEqual({ pausedAt: null, pausedMs: 300_000 });
    expect(computeElapsedSec(start, start + 400_000, r1)).toBe(100);
    // Segunda pausa idempotente
    const p2 = pauseTimer(r1, start + 400_000);
    expect(pauseTimer(p2, start + 450_000)).toEqual(p2);
    expect(computeElapsedSec(start, start + 500_000, p2)).toBe(100);
  });

  it("formatea reloj con y sin horas", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(3661)).toBe("1:01:01");
  });
});

describe("pantalla de carga aleatoria", () => {
  it("mantiene 3 loaders, 12 checks y 4 mensajes motivadores", () => {
    expect(LOADER_VARIANT_COUNT).toBe(3);
    expect(BOOT_STEPS).toHaveLength(12);
    expect(new Set(BOOT_STEPS.map((s) => s.doneLabel)).size).toBe(12);
    expect(WELCOME_MESSAGES).toHaveLength(4);
    expect(new Set(WELCOME_MESSAGES).size).toBe(4);
  });

  it("selecciona siempre 3 checks únicos, 1 loader y 1 mensaje válidos", () => {
    for (let i = 0; i < 40; i++) {
      const cfg = pickBootConfig();
      expect([0, 1, 2]).toContain(cfg.variant);
      expect(cfg.welcomeIndex).toBeGreaterThanOrEqual(0);
      expect(cfg.welcomeIndex).toBeLessThan(WELCOME_MESSAGES.length);
      expect(cfg.stepIndices).toHaveLength(3);
      expect(new Set(cfg.stepIndices).size).toBe(3);

      const resolved = resolveBootConfig(cfg);
      expect(resolved.steps).toHaveLength(3);
      expect(WELCOME_MESSAGES).toContain(resolved.welcomeMessage);
    }
  });

  it("evita repetir el mismo loader y mensaje de la sesión anterior", () => {
    for (let i = 0; i < 40; i++) {
      const cfg = pickBootConfig(Math.random, { variant: 2, welcomeIndex: 1 });
      expect(cfg.variant).not.toBe(2);
      expect(cfg.welcomeIndex).not.toBe(1);
    }
  });
});

describe("animaciones motivacionales de descanso", () => {
  it("define las 14 animaciones con IDs únicos y frases válidas", () => {
    expect(REST_ANIMATIONS).toHaveLength(14);
    expect(new Set(REST_ANIMATIONS.map((a) => a.id)).size).toBe(14);
    for (const anim of REST_ANIMATIONS) {
      expect(REST_ANIMATION_BY_ID[anim.id]).toBe(anim);
      expect(anim.badge.length).toBeGreaterThan(0);
      expect(anim.phrases.length).toBeGreaterThanOrEqual(2);
      expect(anim.finalPhrase[0].length).toBeGreaterThan(0);
      expect(anim.finalPhrase[1].length).toBeGreaterThan(0);
    }
  });

  it("rota las 14 sin repetir hasta completar ciclo y sin repetir al reiniciar", () => {
    let state = EMPTY_REST_ROTATION;
    const cycle1: string[] = [];
    for (let i = 0; i < 14; i++) {
      const res = pickNextRestMoment(state);
      cycle1.push(res.moment.animationId);
      state = res.nextState;
    }
    expect(new Set(cycle1).size).toBe(14);
    const lastOfCycle1 = cycle1[cycle1.length - 1];

    // Al empezar el segundo ciclo, nunca repite inmediatamente el último del primero
    for (let i = 0; i < 20; i++) {
      const next = pickNextRestMoment(state);
      expect(next.moment.animationId).not.toBe(lastOfCycle1);
      expect(next.nextState.seenIds).toEqual([next.moment.animationId]);
    }
  });

  it("despliega automáticamente solo en descansos de 60 s o más", () => {
    expect(LONG_REST_THRESHOLD_SEC).toBe(60);
    expect(shouldExpandRest(45)).toBe(false);
    expect(shouldExpandRest(59)).toBe(false);
    expect(shouldExpandRest(60)).toBe(true);
    expect(shouldExpandRest(90)).toBe(true);
  });
});

describe("emojis y títulos de celdas del calendario", () => {
  const today = "2026-11-21";
  function makeDay(overrides: Partial<CalendarDay> & { date: string }): CalendarDay {
    return {
      planned: {
        kind: "rest",
        routineId: null,
        activityType: null,
        extraActivities: [],
        label: null,
        source: "none",
        weekIndex: null,
        routineName: null,
        routineColor: null,
      },
      sessions: [],
      activities: [],
      ...overrides,
    };
  }

  it("muestra 🚶 si caminó sin ir al gimnasio, tanto en descanso como en día de entreno", () => {
    const restWalk = makeDay({
      date: "2026-11-11",
      activities: [{ id: 1, type: "walking", durationMin: 45, kcal: 200 }],
    });
    expect(calendarCellEmojis(restWalk, today)).toEqual(["🚶"]);
    expect(doneDayTitle(restWalk)).toBe("Caminar");

    const workoutWalkOnly = makeDay({
      date: "2026-11-12",
      planned: {
        kind: "workout",
        routineId: 1,
        activityType: null,
        extraActivities: [],
        label: null,
        source: "plan",
        weekIndex: 0,
        routineName: "Pierna",
        routineColor: "#2f55f4",
      },
      activities: [{ id: 2, type: "walking", durationMin: 60, kcal: 260 }],
    });
    expect(calendarCellEmojis(workoutWalkOnly, today)).toEqual(["🚶"]);
    expect(doneDayTitle(workoutWalkOnly)).toBe("Caminar");
  });

  it("muestra 😴 en días pasados y hoy cuando no se hizo nada en descanso", () => {
    const pastRest = makeDay({ date: "2026-11-14" });
    expect(calendarCellEmojis(pastRest, today)).toEqual(["😴"]);

    const todayRest = makeDay({ date: today });
    expect(calendarCellEmojis(todayRest, today)).toEqual(["😴"]);
  });

  it("no muestra 😴 en días futuros sin plan, pero sí si hay descanso marcado explícitamente", () => {
    const futureEmpty = makeDay({ date: "2026-11-25" });
    expect(calendarCellEmojis(futureEmpty, today)).toEqual([]);

    const futurePlannedRest = makeDay({
      date: "2026-11-26",
      planned: { ...makeDay({ date: "2026-11-26" }).planned, source: "plan" },
    });
    expect(calendarCellEmojis(futurePlannedRest, today)).toEqual([]);

    const futureOverrideRest = makeDay({
      date: "2026-11-27",
      planned: { ...makeDay({ date: "2026-11-27" }).planned, source: "override" },
    });
    expect(calendarCellEmojis(futureOverrideRest, today)).toEqual(["😴"]);
  });

  it("muestra lo planificado en días futuros o pasados no hechos con entreno planificado", () => {
    const futureWorkout = makeDay({
      date: "2026-11-23",
      planned: {
        kind: "workout",
        routineId: 1,
        activityType: null,
        extraActivities: [],
        label: null,
        source: "override",
        weekIndex: null,
        routineName: "Empuje",
        routineColor: "#10b981",
      },
    });
    expect(calendarCellEmojis(futureWorkout, today)).toEqual(["🏋️"]);

    const missedWorkout = makeDay({ ...futureWorkout, date: "2026-11-17" });
    expect(calendarCellEmojis(missedWorkout, today)).toEqual(["🏋️"]);
  });

  it("combina y deduplica gimnasio + actividades realizadas", () => {
    const gymAndWalk = makeDay({
      date: "2026-11-09",
      sessions: [{ id: 1, name: "Empuje", kcal: 300, durationMin: 50, finished: true }],
      activities: [
        { id: 1, type: "walking", durationMin: 30, kcal: 140 },
        { id: 2, type: "walking", durationMin: 20, kcal: 90 },
      ],
    });
    expect(doneDayEmojis(gymAndWalk)).toEqual(["🏋️", "🚶"]);
    expect(calendarCellEmojis(gymAndWalk, today)).toEqual(["🏋️", "🚶"]);
    expect(doneDayTitle(gymAndWalk)).toBe("Empuje + Caminar");

    // Una sesión sin terminar no cuenta como realizada
    const openOnly = makeDay({
      date: today,
      sessions: [{ id: 2, name: "Libre", kcal: null, durationMin: null, finished: false }],
    });
    expect(doneDayEmojis(openOnly)).toEqual([]);
    expect(calendarCellEmojis(openOnly, today)).toEqual(["😴"]);
  });
});

describe("recordatorios diarios (Web Push)", () => {
  it("valida zonas horarias IANA y calcula fecha y hora local", () => {
    expect(isValidTimeZone("Europe/Madrid")).toBe(true);
    expect(isValidTimeZone("Atlantic/Canary")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);

    // 2026-11-21 20:15 UTC = 21:15 en Europe/Madrid (UTC+1 en noviembre)
    const now = new Date("2026-11-21T20:15:00Z");
    expect(localHourAndDate(now, "Europe/Madrid")).toEqual({ date: "2026-11-21", hour: 21 });
    expect(localHourAndDate(now, "Atlantic/Canary")).toEqual({ date: "2026-11-21", hour: 20 });
  });

  it("solo avisa a la hora configurada, una vez al día y si falta kcal o actividad", () => {
    const at21Madrid = new Date("2026-11-21T20:05:00Z");
    const base = {
      now: at21Madrid,
      reminderEnabled: true,
      reminderHour: 21,
      reminderTimeZone: "Europe/Madrid",
      reminderLastSentDate: null,
      hasActivityOrWorkoutToday: false,
      hasIntakeToday: false,
    };

    expect(shouldSendDailyReminder(base)).toEqual({
      shouldSend: true,
      today: "2026-11-21",
      missingIntake: true,
      missingActivity: true,
    });

    // Si ya se registró todo hoy, no molesta
    expect(
      shouldSendDailyReminder({ ...base, hasActivityOrWorkoutToday: true, hasIntakeToday: true }).shouldSend,
    ).toBe(false);

    // Si falta solo kcal o solo actividad, sí avisa
    expect(
      shouldSendDailyReminder({ ...base, hasActivityOrWorkoutToday: true, hasIntakeToday: false }).shouldSend,
    ).toBe(true);
    expect(
      shouldSendDailyReminder({ ...base, hasActivityOrWorkoutToday: false, hasIntakeToday: true }).shouldSend,
    ).toBe(true);

    // Si ya se envió hoy, no repite
    expect(shouldSendDailyReminder({ ...base, reminderLastSentDate: "2026-11-21" }).shouldSend).toBe(false);

    // Si es otra hora o está desactivado, no avisa
    expect(shouldSendDailyReminder({ ...base, reminderHour: 22 }).shouldSend).toBe(false);
    expect(shouldSendDailyReminder({ ...base, reminderEnabled: false }).shouldSend).toBe(false);
  });

  it("construye el mensaje adaptado a lo que falta hoy apuntando a /cierre", () => {
    expect(buildReminderPayload({ missingIntake: true, missingActivity: true }).url).toBe("/cierre");
    expect(buildReminderPayload({ missingIntake: true, missingActivity: false }).title).toContain("kcal");
    expect(buildReminderPayload({ missingIntake: false, missingActivity: true }).title).toContain("actividad");
  });
});

describe("reconciliación del temporizador externo Android", () => {
  const baseNative: NativeRestState = {
    active: true,
    paused: false,
    endAtMs: 1_090_000,
    pausedLeftMs: 0,
    totalSec: 90,
    exerciseName: "Press banca",
    setLabel: "Serie 2/4",
    sessionId: 42,
    lastAction: "none",
    lastActionAtMs: 1_000_000,
  };

  it("sincroniza un descanso activo o ampliado (+15 s) desde la pastilla flotante", () => {
    expect(reconcileRestWithNative({ ...baseNative, endAtMs: 1_105_000, totalSec: 105 }, 42, 1_020_000)).toEqual({
      kind: "running",
      endAtMs: 1_105_000,
      totalSec: 105,
    });
  });

  it("sincroniza un descanso en pausa", () => {
    expect(
      reconcileRestWithNative({ ...baseNative, paused: true, endAtMs: 0, pausedLeftMs: 45_000 }, 42, 1_020_000),
    ).toEqual({
      kind: "paused",
      pausedLeftMs: 45_000,
      totalSec: 90,
    });
  });

  it("limpia el descanso en la web si el usuario pulsó Saltar o terminó en YouTube", () => {
    expect(reconcileRestWithNative({ ...baseNative, active: false, lastAction: "skip" }, 42, 1_020_000)).toEqual({
      kind: "clear",
    });
    expect(reconcileRestWithNative({ ...baseNative, active: false, lastAction: "finished" }, 42, 1_020_000)).toEqual({
      kind: "clear",
    });
    expect(reconcileRestWithNative({ ...baseNative, endAtMs: 1_010_000 }, 42, 1_020_000)).toEqual({
      kind: "clear",
    });
  });

  it("ignora estados nativos de otra sesión o sin cambios", () => {
    expect(reconcileRestWithNative(null, 42, 1_020_000)).toEqual({ kind: "keep" });
    expect(reconcileRestWithNative({ ...baseNative, sessionId: 99 }, 42, 1_020_000)).toEqual({ kind: "keep" });
    expect(reconcileRestWithNative({ ...baseNative, active: false, lastAction: "none" }, 42, 1_020_000)).toEqual({
      kind: "keep",
    });
  });
});

describe("recordatorio diario nativo Android", () => {
  it("decide cuándo sincronizar preferencias del perfil hacia AlarmManager", () => {
    expect(
      shouldAutoSyncNativeReminder(
        { configured: false, enabled: false, hour: 21, minute: 0 },
        { enabled: true, hour: 21 },
      ),
    ).toBe(true);
    expect(
      shouldAutoSyncNativeReminder(
        { configured: true, enabled: true, hour: 21, minute: 0 },
        { enabled: true, hour: 21 },
      ),
    ).toBe(false);
    expect(
      shouldAutoSyncNativeReminder(
        { configured: true, enabled: true, hour: 21, minute: 0 },
        { enabled: true, hour: 22 },
      ),
    ).toBe(true);
    expect(
      shouldAutoSyncNativeReminder(
        { configured: true, enabled: true, hour: 21, minute: 0 },
        { enabled: false, hour: 21 },
      ),
    ).toBe(true);
  });

  it("formatea la etiqueta del próximo aviso para hoy, mañana y fechas futuras", () => {
    const baseNow = new Date(2026, 11, 2, 10, 0, 0).getTime(); // 2 dic 2026 10:00 local
    const today21 = new Date(2026, 11, 2, 21, 0, 0).getTime();
    const tomorrow21 = new Date(2026, 11, 3, 21, 0, 0).getTime();
    const later = new Date(2026, 11, 5, 20, 30, 0).getTime();

    expect(formatNextReminderLabel(today21, baseNow)).toBe("Hoy a las 21:00");
    expect(formatNextReminderLabel(tomorrow21, baseNow)).toBe("Mañana a las 21:00");
    expect(formatNextReminderLabel(later, baseNow)).toBe("05/12 a las 20:30");
    expect(formatNextReminderLabel(0, baseNow)).toBeNull();
  });

  it("decide cuándo sincronizar el aviso motivador de rutina hacia Android", () => {
    expect(
      shouldAutoSyncNativeWorkoutReminder(
        { configured: false, enabled: false, hour: 8, minute: 0, tone: "auto" },
        { enabled: false, hour: 8, minute: 0, tone: "auto" },
      ),
    ).toBe(true);
    expect(
      shouldAutoSyncNativeWorkoutReminder(
        { configured: true, enabled: true, hour: 7, minute: 30, tone: "funny" },
        { enabled: true, hour: 7, minute: 30, tone: "funny" },
      ),
    ).toBe(false);
    expect(
      shouldAutoSyncNativeWorkoutReminder(
        { configured: true, enabled: true, hour: 7, minute: 30, tone: "funny" },
        { enabled: true, hour: 18, minute: 30, tone: "funny" },
      ),
    ).toBe(true);
    expect(
      shouldAutoSyncNativeWorkoutReminder(
        { configured: true, enabled: true, hour: 7, minute: 30, tone: "funny" },
        { enabled: true, hour: 7, minute: 30, tone: "tough" },
      ),
    ).toBe(true);
  });
});

describe("aviso motivador de inicio de rutina", () => {
  it("clasifica las franjas horarias y valida tonos/minutos", () => {
    expect(timeSlotForHour(5)).toBe("morning");
    expect(timeSlotForHour(7)).toBe("morning");
    expect(timeSlotForHour(11)).toBe("morning");
    expect(timeSlotForHour(12)).toBe("midday");
    expect(timeSlotForHour(15)).toBe("midday");
    expect(timeSlotForHour(16)).toBe("afternoon");
    expect(timeSlotForHour(19)).toBe("afternoon");
    expect(timeSlotForHour(20)).toBe("afternoon");
    expect(timeSlotForHour(21)).toBe("night");
    expect(timeSlotForHour(1)).toBe("night");

    expect(isValidWorkoutTone("auto")).toBe(true);
    expect(isValidWorkoutTone("funny")).toBe(true);
    expect(isValidWorkoutTone("hype")).toBe(true);
    expect(isValidWorkoutTone("tough")).toBe(true);
    expect(isValidWorkoutTone("other")).toBe(false);

    expect(normalizeWorkoutMinute(0)).toBe(0);
    expect(normalizeWorkoutMinute(29)).toBe(0);
    expect(normalizeWorkoutMinute(30)).toBe(30);
    expect(normalizeWorkoutMinute(45)).toBe(30);
    expect(WORKOUT_TIME_OPTIONS[0].value).toBe("05:00");
    expect(WORKOUT_TIME_OPTIONS[WORKOUT_TIME_OPTIONS.length - 1].value).toBe("23:30");
  });

  it("tiene mensajes válidos para cada franja y estilo sin placeholders sin sustituir", () => {
    const slots = ["morning", "midday", "afternoon", "night"] as const;
    const styles = ["funny", "hype", "tough"] as const;
    expect(WORKOUT_MOTIVATION_MESSAGES.length).toBeGreaterThanOrEqual(40);

    for (const slot of slots) {
      for (const style of styles) {
        const pool = getWorkoutMessagePool(slot, style);
        expect(pool.length).toBeGreaterThanOrEqual(3);
        for (const { template } of pool) {
          expect(template.title.length).toBeGreaterThan(0);
          expect(template.titleWithPlan).toContain("{plan}");
          expect(template.body.length).toBeGreaterThan(0);

          const withPlan = formatWorkoutMotivationPayload(template, { planName: "Empuje" });
          expect(withPlan.title).toContain("Empuje");
          expect(withPlan.title).not.toContain("{plan}");
          expect(withPlan.body).not.toContain("{plan}");
          expect(withPlan.url).toBe("/");

          const withoutPlan = formatWorkoutMotivationPayload(template, { planName: null });
          expect(withoutPlan.title).not.toContain("{plan}");
          expect(withoutPlan.body).not.toContain("{plan}");
        }
      }
    }
  });

  it("evita repetir el último mensaje y adapta el payload al tono y rutina", () => {
    const morningFunnyPool = getWorkoutMessagePool("morning", "funny");
    const forbidden = morningFunnyPool[0].index;

    for (let i = 0; i < 30; i += 1) {
      const picked = pickWorkoutMotivationMessage({
        hour: 7,
        tone: "funny",
        planName: "Pierna",
        lastMsgIdx: forbidden,
      });
      expect(picked.slot).toBe("morning");
      expect(picked.style).toBe("funny");
      expect(picked.index).not.toBe(forbidden);
      expect(picked.payload.title).toContain("Pierna");
      expect(picked.payload.url).toBe("/");
      expect(picked.payload.tag).toBe("workout-reminder");
    }

    const testPicked = pickWorkoutMotivationMessage({
      hour: 18,
      tone: "funny",
      planName: "Espalda",
      isTest: true,
    });
    expect(testPicked.slot).toBe("afternoon");
    expect(testPicked.payload.title).toContain("(prueba)");
    expect(testPicked.payload.tag).toBe("workout-reminder-test");
  });

  it("evalúa franjas de 30 min (absorbiendo jitter), días de descanso y entrenos ya iniciados", () => {
    // 2026-11-21 06:42 UTC = 07:42 en Europe/Madrid (UTC+1)
    const at0742Madrid = new Date("2026-11-21T06:42:00Z");
    expect(localTimeAndDate(at0742Madrid, "Europe/Madrid")).toEqual({
      date: "2026-11-21",
      hour: 7,
      minute: 42,
    });

    const base = {
      now: at0742Madrid,
      enabled: true,
      hour: 7,
      minute: 30,
      timeZone: "Europe/Madrid",
      lastSentDate: null,
      plannedKind: "workout" as const,
      plannedSource: "plan" as const,
      alreadyStartedOrDoneToday: false,
    };

    // Dentro de la ventana 07:30–07:59 (absorbe hasta 15 min de jitter de Hobby)
    expect(shouldSendWorkoutReminder(base)).toEqual({ shouldSend: true, today: "2026-11-21" });
    // Si configuró 07:00, a las 07:42 ya no toca
    expect(shouldSendWorkoutReminder({ ...base, minute: 0 }).shouldSend).toBe(false);
    // Si desactivó, ya se envió o ya empezó hoy -> no molesta
    expect(shouldSendWorkoutReminder({ ...base, enabled: false }).reason).toBe("disabled");
    expect(shouldSendWorkoutReminder({ ...base, lastSentDate: "2026-11-21" }).reason).toBe("already_sent");
    expect(shouldSendWorkoutReminder({ ...base, alreadyStartedOrDoneToday: true }).reason).toBe("already_started");
    // En día de descanso del plan o de excepción -> no molesta
    expect(shouldSendWorkoutReminder({ ...base, plannedKind: "rest", plannedSource: "plan" }).reason).toBe("rest_day");
    expect(shouldSendWorkoutReminder({ ...base, plannedKind: "rest", plannedSource: "override" }).reason).toBe("rest_day");
    // Sin plan activo todavía -> sí avisa para motivar
    expect(shouldSendWorkoutReminder({ ...base, plannedKind: "rest", plannedSource: "none" }).shouldSend).toBe(true);
    // En día de actividad planificada (p. ej. pádel) -> sí avisa
    expect(shouldSendWorkoutReminder({ ...base, plannedKind: "activity", plannedSource: "plan" }).shouldSend).toBe(true);
  });

  it("precalcula los próximos días saltando descansos y rotando mensajes sin repetir", () => {
    const plan = { startDate: "2026-11-02", cycleWeeks: 1 };
    const days = [
      { weekIndex: 0, weekday: 1, kind: "workout" as const, routineId: 1, activityType: null, extraActivities: [], label: null },
      { weekIndex: 0, weekday: 2, kind: "rest" as const, routineId: null, activityType: null, extraActivities: [], label: null },
      { weekIndex: 0, weekday: 3, kind: "activity" as const, routineId: null, activityType: "padel", extraActivities: [], label: null },
      { weekIndex: 0, weekday: 4, kind: "workout" as const, routineId: 2, activityType: null, extraActivities: [], label: null },
    ];
    const routines = [
      { id: 1, name: "Empuje" },
      { id: 2, name: "Pierna" },
    ];
    const upcoming = buildUpcomingWorkoutReminders({
      dates: ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"],
      plan,
      days,
      overrides: [],
      routines,
      hour: 18,
      tone: "funny",
      rng: createSeededRng("test-seed"),
    });

    expect(upcoming["2026-11-02"].skip).toBe(false);
    if (!upcoming["2026-11-02"].skip) {
      expect(upcoming["2026-11-02"].title).toContain("Empuje");
    }
    expect(upcoming["2026-11-03"]).toEqual({ skip: true });
    expect(upcoming["2026-11-04"].skip).toBe(false);
    if (!upcoming["2026-11-04"].skip) {
      expect(upcoming["2026-11-04"].title).toContain("Pádel");
    }
    expect(upcoming["2026-11-05"].skip).toBe(false);
    if (!upcoming["2026-11-05"].skip && !upcoming["2026-11-04"].skip) {
      expect(upcoming["2026-11-05"].title).toContain("Pierna");
      expect(upcoming["2026-11-05"].body).not.toBe(upcoming["2026-11-04"].body);
    }
  });
});

describe("celebración al acabar el último ejercicio", () => {
  it("define las 12 animaciones de marca con IDs únicos, textos limpios y frases válidas", () => {
    expect(CELEBRATION_ANIMATIONS).toHaveLength(12);
    expect(new Set(CELEBRATION_ANIMATIONS.map((a) => a.id)).size).toBe(12);
    for (const anim of CELEBRATION_ANIMATIONS) {
      expect(CELEBRATION_BY_ID[anim.id]).toBe(anim);
      expect(anim.badge.length).toBeGreaterThan(0);
      expect(anim.topCaption.length).toBeGreaterThan(0);
      expect(anim.bottomCaption.length).toBeGreaterThan(0);
      expect(anim.phrases.length).toBeGreaterThanOrEqual(3);
      expect(anim.topCaption.toLowerCase()).not.toContain("hostia");
      expect(anim.bottomCaption.toLowerCase()).not.toContain("hostia");
      for (const [headline, subtitle] of anim.phrases) {
        expect(headline.length).toBeGreaterThan(0);
        expect(subtitle.length).toBeGreaterThan(0);
        expect(headline.toLowerCase()).not.toContain("hostia");
        expect(subtitle.toLowerCase()).not.toContain("hostia");
      }
    }
    expect(CELEBRATION_BY_ID["stairs-tomorrow"].topCaption).toBe("LO HAS DADO TODO");
    expect(CELEBRATION_BY_ID["stairs-tomorrow"].bottomCaption).toBe("PERO MAÑANA TOCA SUBIR LAS ESCALERAS DE LADO");
  });

  it("abre con 'go to the fucking gym', rota las 12 sin repetir y evita repetir al reiniciar", () => {
    let state = EMPTY_CELEBRATION_ROTATION;
    const cycle1: string[] = [];
    for (let i = 0; i < 12; i++) {
      const res = pickNextCelebration(state);
      cycle1.push(res.moment.animationId);
      state = res.nextState;
    }
    expect(cycle1[0]).toBe("went-to-the-gym");
    expect(new Set(cycle1).size).toBe(12);
    const lastOfCycle1 = cycle1[cycle1.length - 1];

    // Al empezar un nuevo ciclo nunca repite la última mostrada
    for (let i = 0; i < 20; i++) {
      const next = pickNextCelebration(state);
      expect(next.moment.animationId).not.toBe(lastOfCycle1);
      expect(next.nextState.seenIds).toEqual([next.moment.animationId]);
    }
  });

  it("detecta con precisión cuándo se completa el último ejercicio restante en cualquier orden", () => {
    expect(isSessionFullyCompleted([])).toBe(false);
    expect(isSessionFullyCompleted([{ done: 0, total: 0 }])).toBe(false);
    expect(
      isSessionFullyCompleted([
        { done: 3, total: 3 },
        { done: 2, total: 3 },
      ]),
    ).toBe(false);
    expect(
      isSessionFullyCompleted([
        { done: 3, total: 3 },
        { done: 4, total: 4 },
      ]),
    ).toBe(true);

    // Acaba el primer ejercicio siendo el último que quedaba pendiente
    expect(
      didJustCompleteWorkout(
        [
          { done: 2, total: 3 },
          { done: 3, total: 3 },
          { done: 4, total: 4 },
        ],
        [
          { done: 3, total: 3 },
          { done: 3, total: 3 },
          { done: 4, total: 4 },
        ],
      ),
    ).toBe(true);

    // Quita una serie pendiente extra del último ejercicio y queda al 100 %
    expect(
      didJustCompleteWorkout(
        [
          { done: 3, total: 3 },
          { done: 3, total: 4 },
        ],
        [
          { done: 3, total: 3 },
          { done: 3, total: 3 },
        ],
      ),
    ).toBe(true);

    // Si ya estaba todo completo, no dispara de nuevo
    expect(
      didJustCompleteWorkout(
        [
          { done: 3, total: 3 },
          { done: 4, total: 4 },
        ],
        [
          { done: 3, total: 3 },
          { done: 4, total: 4 },
        ],
      ),
    ).toBe(false);

    // Desmarcar una serie no dispara celebración
    expect(
      didJustCompleteWorkout(
        [
          { done: 3, total: 3 },
          { done: 4, total: 4 },
        ],
        [
          { done: 3, total: 3 },
          { done: 3, total: 4 },
        ],
      ),
    ).toBe(false);
  });
});
