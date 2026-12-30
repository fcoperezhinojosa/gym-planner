import path from "node:path";
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { and, eq } from "drizzle-orm";
import * as s from "../src/db/schema";
import type { CalendarDay } from "../src/lib/data";
import {
  buildReminderPayload,
  shouldSendDailyReminder,
  shouldSendWorkoutReminder,
} from "../src/lib/reminders";
import { calendarCellEmojis, dayUnwell, summarizeDays } from "../src/lib/week";
import {
  computeFactorInsights,
  groupUnwellEpisodes,
  isUnwellStatus,
  isWellbeingSeverity,
  isWellbeingStatus,
  isWellbeingTag,
  normalizeWellbeingEnergy,
  normalizeWellbeingTags,
  buildWellbeingOverview,
  summarizeWellbeingPeriod,
  wellbeingPrimaryEmoji,
  wellbeingPrimarySymptom,
  type WellbeingLogEntry,
} from "../src/lib/wellbeing";

function makeDay(overrides: Partial<CalendarDay> & { date: string }): CalendarDay {
  return {
    date: overrides.date,
    planned: overrides.planned ?? {
      kind: "workout",
      routineId: 1,
      activityType: null,
      extraActivities: [],
      label: null,
      source: "plan",
      weekIndex: 0,
      routineName: "Empuje",
      routineColor: "#2f55f4",
    },
    sessions: overrides.sessions ?? [],
    activities: overrides.activities ?? [],
    wellbeingLog: overrides.wellbeingLog ?? null,
  };
}

describe("wellbeing helpers", () => {
  it("valida y normaliza estados, energía, intensidad y etiquetas", () => {
    expect(isWellbeingStatus("great")).toBe(true);
    expect(isWellbeingStatus("sick")).toBe(true);
    expect(isWellbeingStatus("unknown")).toBe(false);
    expect(isUnwellStatus("sick")).toBe(true);
    expect(isUnwellStatus("injured")).toBe(true);
    expect(isUnwellStatus("low_energy")).toBe(false);

    expect(isWellbeingTag("stomach")).toBe(true);
    expect(isWellbeingTag("good_sleep")).toBe(true);
    expect(isWellbeingTag("nope")).toBe(false);

    expect(isWellbeingSeverity("severe")).toBe(true);
    expect(isWellbeingSeverity("critical")).toBe(false);

    expect(normalizeWellbeingEnergy(5)).toBe(5);
    expect(normalizeWellbeingEnergy(0)).toBeNull();
    expect(normalizeWellbeingEnergy(6)).toBeNull();
    expect(normalizeWellbeingEnergy(null)).toBeNull();

    expect(normalizeWellbeingTags(["stomach", "stomach", "bad", "fatigue"])).toEqual([
      "stomach",
      "fatigue",
    ]);

    expect(wellbeingPrimarySymptom({ status: "sick", tags: ["bad_sleep", "stomach"] })).toBe("stomach");
    expect(wellbeingPrimarySymptom({ status: "injured", tags: [] })).toBe("pain");
    expect(wellbeingPrimaryEmoji({ status: "sick", tags: ["stomach"] })).toBe("🤢");
    expect(wellbeingPrimaryEmoji({ status: "great", tags: ["good_sleep"] })).toBe("😄");
  });

  it("agrupa días consecutivos enfermo/lesionado en episodios ordenados del más reciente al más antiguo", () => {
    const logs: WellbeingLogEntry[] = [
      { date: "2026-02-10", status: "sick", energy: 2, tags: ["cold"], severity: "mild", notes: "Moqueo" },
      { date: "2026-02-11", status: "sick", energy: 2, tags: ["cold"], severity: "moderate", notes: "Moqueo" },
      { date: "2026-02-12", status: "good", energy: 4, tags: ["good_sleep"], severity: null, notes: "Ya bien" },
      { date: "2026-12-21", status: "sick", energy: 1, tags: ["stomach", "fatigue"], severity: "severe", notes: "Gastroenteritis" },
      { date: "2026-12-22", status: "sick", energy: 2, tags: ["stomach"], severity: "moderate", notes: "Muy débil y sin fuerza" },
      { date: "2026-12-23", status: "sick", energy: 3, tags: ["fatigue"], severity: "mild", notes: "Recuperando" },
    ];

    const episodes = groupUnwellEpisodes(logs);
    expect(episodes).toHaveLength(2);

    expect(episodes[0]).toMatchObject({
      startDate: "2026-12-21",
      endDate: "2026-12-23",
      dayCount: 3,
      status: "sick",
      primaryTag: "stomach",
      maxSeverity: "severe",
      notes: ["Gastroenteritis", "Muy débil y sin fuerza", "Recuperando"],
    });

    expect(episodes[1]).toMatchObject({
      startDate: "2026-02-10",
      endDate: "2026-02-11",
      dayCount: 2,
      primaryTag: "cold",
      maxSeverity: "moderate",
      notes: ["Moqueo"],
    });
  });

  it("calcula qué hábitos sientan bien y qué factores frenan", () => {
    const logs: WellbeingLogEntry[] = [
      { date: "2026-12-18", status: "great", energy: 5, tags: ["good_sleep", "walk_sun"], severity: null, notes: null },
      { date: "2026-12-19", status: "good", energy: 4, tags: ["good_sleep"], severity: null, notes: null },
      { date: "2026-12-20", status: "low_energy", energy: 2, tags: ["bad_sleep", "stress"], severity: null, notes: null },
      { date: "2026-12-21", status: "sick", energy: 1, tags: ["stomach", "bad_sleep"], severity: "severe", notes: null },
    ];
    const trained = new Set(["2026-12-18", "2026-12-19"]);

    const { helpful, hindering } = computeFactorInsights(logs, trained);
    expect(helpful[0]).toMatchObject({
      tag: "good_sleep",
      days: 2,
      goodPct: 100,
      avgEnergy: 4.5,
      trainedDays: 2,
    });
    expect(hindering[0]).toMatchObject({
      tag: "bad_sleep",
      days: 2,
      lowOrUnwellPct: 100,
      avgEnergy: 1.5,
    });
  });

  it("genera resúmenes anuales y mensuales completos", () => {
    const logs: WellbeingLogEntry[] = [
      { date: "2025-11-15", status: "sick", energy: 1, tags: ["fever"], severity: "severe", notes: null },
      { date: "2026-01-05", status: "sick", energy: 2, tags: ["cold"], severity: "mild", notes: "Resfriado" },
      { date: "2026-01-06", status: "sick", energy: 2, tags: ["cold"], severity: "moderate", notes: null },
      { date: "2026-12-20", status: "great", energy: 5, tags: ["good_sleep", "walk_sun"], severity: null, notes: null },
      { date: "2026-12-21", status: "sick", energy: 1, tags: ["stomach"], severity: "severe", notes: "Gastroenteritis" },
      { date: "2026-12-22", status: "sick", energy: 2, tags: ["stomach"], severity: "moderate", notes: "Sin fuerza" },
    ];
    const trained = new Set(["2026-12-20"]);

    const yearSummary = summarizeWellbeingPeriod(logs, trained, 2026);
    expect(yearSummary.totalLoggedDays).toBe(5);
    expect(yearSummary.goodDays).toBe(1);
    expect(yearSummary.goodPct).toBe(20);
    expect(yearSummary.unwellDays).toBe(4);
    expect(yearSummary.episodeCount).toBe(2);
    expect(yearSummary.longestEpisodeDays).toBe(2);
    expect(yearSummary.avgEnergy).toBe(2.4);
    expect(yearSummary.byMonth).toHaveLength(12);
    expect(yearSummary.byMonth[0]).toMatchObject({ month: 1, unwellDays: 2, episodes: 1 });
    expect(yearSummary.byMonth[11]).toMatchObject({ month: 12, loggedDays: 3, unwellDays: 2, episodes: 1 });
    expect(yearSummary.helpfulFactors).toHaveLength(2);
    expect(yearSummary.hinderingFactors).toHaveLength(2);

    const decSummary = summarizeWellbeingPeriod(logs, trained, 2026, 12);
    expect(decSummary.totalLoggedDays).toBe(3);
    expect(decSummary.unwellDays).toBe(2);
    expect(decSummary.episodeCount).toBe(1);
    expect(decSummary.byIllnessTag[0].tag).toBe("stomach");
  });

  const sick = (date: string, tag: WellbeingLogEntry["tags"][number]): WellbeingLogEntry => ({
    date, status: "sick", energy: 2, tags: [tag], severity: "moderate", notes: null,
  });

  it("cuenta el episodio en cada síntoma principal que aparece en él", () => {
    const logs = [sick("2026-12-01", "fever"), sick("2026-12-02", "fever"), sick("2026-12-03", "stomach")];
    const s = summarizeWellbeingPeriod(logs, new Set(), 2026);
    expect(s.episodeCount).toBe(1);
    expect(s.byIllnessTag).toMatchObject([
      { tag: "fever", days: 2, episodes: 1 },
      { tag: "stomach", days: 1, episodes: 1 },
    ]);
  });

  it("no parte los episodios que cruzan de mes", () => {
    const logs = [
      sick("2026-11-29", "fever"),
      sick("2026-11-30", "fever"),
      sick("2026-12-01", "stomach"),
      sick("2026-12-02", "stomach"),
    ];
    const dec = summarizeWellbeingPeriod(logs, new Set(), 2026, 12);
    expect(dec.unwellDays).toBe(2);
    expect(dec.episodeCount).toBe(1);
    expect(dec.longestEpisodeDays).toBe(4);
    expect(dec.avgEpisodeDays).toBe(4);
    expect(dec.episodes[0]).toMatchObject({ startDate: "2026-11-29", endDate: "2026-12-02", dayCount: 4 });
    // Los motivos solo cuentan los días del propio mes.
    expect(dec.byIllnessTag).toMatchObject([{ tag: "stomach", days: 2, episodes: 1 }]);
    expect(dec.byMonth[10]).toMatchObject({ unwellDays: 2, episodes: 1 });
    expect(dec.byMonth[11]).toMatchObject({ unwellDays: 2, episodes: 1 });
    expect(summarizeWellbeingPeriod(logs, new Set(), 2026).episodeCount).toBe(1);
  });

  it("no parte los episodios que cruzan de año", () => {
    const logs = [sick("2026-12-31", "cold"), sick("2027-01-01", "cold"), sick("2027-01-02", "cold")];
    for (const [year, days] of [[2026, 1], [2027, 2]]) {
      const s = summarizeWellbeingPeriod(logs, new Set(), year);
      expect(s.unwellDays).toBe(days);
      expect(s.episodes).toHaveLength(1);
      expect(s.episodes[0].dayCount).toBe(3);
    }
    expect(summarizeWellbeingPeriod(logs, new Set(), 2025).episodes).toEqual([]);
  });

  it("prepara para Analítica solo los años con registros y sin el historial diario", () => {
    const logs = [sick("2020-05-01", "cold"), sick("2026-12-01", "fever"), sick("2026-12-02", "fever")];
    const o = buildWellbeingOverview(logs, ["2026-12-01"], "2026-12-23");
    expect(o.years.map((y) => [y.year, y.unwellDays])).toEqual([[2020, 1], [2026, 2]]);
    expect(o.currentMonth).toMatchObject({ month: 12, unwellDays: 2, episodeCount: 1 });
    expect(o.years[1].episodes[0]).not.toHaveProperty("logs");
    expect(buildWellbeingOverview([], [], "2026-12-23").years.map((y) => y.year)).toEqual([2026]);
  });

  it("devuelve valores vacíos limpios cuando no hay registros", () => {
    const empty = summarizeWellbeingPeriod([], new Set(), 2026);
    expect(empty.totalLoggedDays).toBe(0);
    expect(empty.goodPct).toBeNull();
    expect(empty.avgEnergy).toBeNull();
    expect(empty.unwellDays).toBe(0);
    expect(empty.episodeCount).toBe(0);
    expect(empty.byMonth).toHaveLength(12);
    expect(empty.episodes).toEqual([]);
  });
});

describe("week helpers with wellbeing logs", () => {
  it("excluye los días enfermo sin entrenar del cumplimiento pero no los días buenos", () => {
    const days: CalendarDay[] = [
      makeDay({
        date: "2026-12-20",
        sessions: [{ id: 1, name: "Empuje", kcal: 300, durationMin: 50, finished: true }],
        wellbeingLog: { date: "2026-12-20", status: "great", energy: 5, tags: ["good_sleep"], severity: null, notes: null },
      }),
      makeDay({
        date: "2026-12-21",
        wellbeingLog: { date: "2026-12-21", status: "sick", energy: 1, tags: ["stomach"], severity: "severe", notes: "Gastroenteritis" },
      }),
      makeDay({
        date: "2026-12-22",
        wellbeingLog: { date: "2026-12-22", status: "good", energy: 4, tags: [], severity: null, notes: null },
      }),
    ];

    expect(dayUnwell(days[0])).toBe(false);
    expect(dayUnwell(days[1])).toBe(true);

    const summary = summarizeDays(days, "2026-12-22");
    expect(summary.done).toBe(1);
    expect(summary.unwellDays).toBe(1);
    // 20 dic hecho + 22 dic planificado (bien) = 2; 21 dic enfermo sin entrenar se cancela del plan
    expect(summary.planned).toBe(2);
    expect(summary.plannedToDate).toBe(2);
  });

  it("muestra el emoji del síntoma en el calendario si estuvo enfermo sin entrenar", () => {
    const sickDay = makeDay({
      date: "2026-12-21",
      wellbeingLog: { date: "2026-12-21", status: "sick", energy: 2, tags: ["stomach"], severity: "moderate", notes: null },
    });
    expect(calendarCellEmojis(sickDay, "2026-12-22")).toEqual(["🤢"]);

    const sickButWalked = makeDay({
      date: "2026-12-21",
      activities: [{ id: 2, type: "walking", durationMin: 20, kcal: 80 }],
      wellbeingLog: { date: "2026-12-21", status: "sick", energy: 2, tags: ["stomach"], severity: "mild", notes: null },
    });
    expect(calendarCellEmojis(sickButWalked, "2026-12-22")).toEqual(["🚶"]);
  });
});

describe("reminders with wellbeing logs", () => {
  const baseDaily = {
    now: new Date("2026-12-22T20:15:00.000Z"), // 21:15 Europe/Madrid
    reminderEnabled: true,
    reminderHour: 21,
    reminderTimeZone: "Europe/Madrid",
    reminderLastSentDate: null,
    hasActivityOrWorkoutToday: true,
    hasIntakeToday: true,
  };

  it("envía el cierre unificado si falta registrar bienestar aunque ya haya kcal y actividad", () => {
    const dec = shouldSendDailyReminder({ ...baseDaily, hasWellbeingToday: false });
    expect(dec.shouldSend).toBe(true);
    expect(dec.missingWellbeing).toBe(true);
    const payload = buildReminderPayload(dec);
    expect(payload.url).toBe("/cierre");
    expect(payload.title).toContain("Cierre del día");
  });

  it("no insiste con actividad si hoy está marcado como enfermo y ya registró kcal", () => {
    const dec = shouldSendDailyReminder({
      ...baseDaily,
      hasActivityOrWorkoutToday: false,
      hasIntakeToday: true,
      hasWellbeingToday: true,
      isUnwellToday: true,
    });
    expect(dec.shouldSend).toBe(false);
    expect(dec.missingActivity).toBe(false);
  });

  it("omite el aviso motivador de entreno cuando el usuario marcó enfermedad hoy", () => {
    const dec = shouldSendWorkoutReminder({
      now: new Date("2026-12-22T07:10:00.000Z"), // 08:10 Europe/Madrid
      enabled: true,
      hour: 8,
      minute: 0,
      timeZone: "Europe/Madrid",
      lastSentDate: null,
      plannedKind: "workout",
      plannedSource: "plan",
      alreadyStartedOrDoneToday: false,
      isUnwellToday: true,
    });
    expect(dec.shouldSend).toBe(false);
    expect(dec.reason).toBe("unwell");
  });
});

describe("migración PostgreSQL (PGlite) de wellbeing_logs", () => {
  it("crea, actualiza y consulta registros de bienestar diario", async () => {
    const client = new PGlite();
    const db = drizzle(client, { schema: s });
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });

    const [u] = await db
      .insert(s.users)
      .values({ email: "wellbeing@example.com", name: "Fran", passwordHash: "hash" })
      .returning({ id: s.users.id });

    await db.insert(s.wellbeingLogs).values({
      userId: u.id,
      date: "2026-12-21",
      status: "sick",
      energy: 1,
      tags: ["stomach", "fatigue"],
      severity: "severe",
      notes: "Gastroenteritis, sin fuerza",
    });

    // Upsert por conflicto (userId, date)
    await db
      .insert(s.wellbeingLogs)
      .values({
        userId: u.id,
        date: "2026-12-21",
        status: "sick",
        energy: 2,
        tags: ["stomach", "fatigue", "real_rest"],
        severity: "moderate",
        notes: "Algo mejor por la noche",
      })
      .onConflictDoUpdate({
        target: [s.wellbeingLogs.userId, s.wellbeingLogs.date],
        set: {
          energy: 2,
          tags: ["stomach", "fatigue", "real_rest"],
          severity: "moderate",
          notes: "Algo mejor por la noche",
        },
      });

    const rows = await db
      .select()
      .from(s.wellbeingLogs)
      .where(and(eq(s.wellbeingLogs.userId, u.id), eq(s.wellbeingLogs.date, "2026-12-21")));

    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("sick");
    expect(rows[0].energy).toBe(2);
    expect(rows[0].severity).toBe("moderate");
    expect(rows[0].tags).toEqual(["stomach", "fatigue", "real_rest"]);

    await client.close();
  }, 15_000);
});
