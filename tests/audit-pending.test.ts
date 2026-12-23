import crypto from "node:crypto";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as s from "../src/db/schema";
import { averagePastIntake } from "../src/lib/coach-rules";
import { clearDeviceUserData } from "../src/lib/logout-cleanup";
import { reconcileRestWithNative } from "../src/lib/native-rest-timer";
import { replacedSetsUpdatedAt } from "../src/lib/sets";

const holder = vi.hoisted(() => ({ db: null as unknown, user: null as unknown, send: vi.fn(), failDbCall: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, revalidateTag: () => {}, updateTag: () => {} }));
vi.mock("web-push", () => ({ setVapidDetails: () => {}, sendNotification: holder.send }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => holder.user }));
vi.mock("@/lib/cache-tags", () => import("../src/lib/cache-tags"));
vi.mock("@/lib/parse", () => import("../src/lib/parse"));
vi.mock("@/lib/reminders", () => import("../src/lib/reminders"));
vi.mock("@/db", async () => ({
  getDb: async () => {
    if (holder.failDbCall > 0 && --holder.failDbCall === 0) throw new Error("conexión perdida");
    return holder.db;
  },
  schema: await import("../src/db/schema"),
}));

let client: PGlite;
let db: ReturnType<typeof drizzle<typeof s>>;
const TODAY = "2026-12-23";

async function newUser(email: string, extra: Partial<typeof s.users.$inferInsert> = {}) {
  const [u] = await db.insert(s.users).values({ email, name: "T", passwordHash: "x", ...extra }).returning({ id: s.users.id });
  return u.id;
}

beforeAll(async () => {
  client = new PGlite("memory://");
  db = drizzle(client, { schema: s });
  holder.db = db;
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await db.insert(s.exercises).values({ id: "press", name: "Press", primaryMuscle: "chest", equipment: "barbell" });
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", ecdh.getPublicKey().toString("base64url"));
  vi.stubEnv("VAPID_PRIVATE_KEY", ecdh.getPrivateKey().toString("base64url"));
});

afterEach(() => vi.unstubAllGlobals());

afterAll(async () => {
  vi.unstubAllEnvs();
  await client.close();
});

describe("avisos", () => {
  it("activar avisos en un dispositivo no vuelve a encender el Cierre del día", async () => {
    const id = await newUser("sub@example.test", { reminderEnabled: false });
    holder.user = { id };
    const { POST } = await import("../src/app/api/push/subscribe/route");
    const res = await POST(
      new Request("https://app.example.test/api/push/subscribe", {
        method: "POST",
        body: JSON.stringify({ endpoint: "https://push.example.com/a", keys: { p256dh: "p", auth: "a" }, timeZone: "Europe/Madrid" }),
      }),
    );
    expect(res.status).toBe(200);
    const [u] = await db.select().from(s.users).where(eq(s.users.id, id));
    expect(u).toMatchObject({ reminderEnabled: false, reminderTimeZone: "Europe/Madrid" });
    await db.delete(s.pushSubscriptions);
  });

  it("el fallo de un usuario no deja a los demás sin recordatorio, y cada envío tiene límite de tiempo", async () => {
    for (let i = 0; i < 7; i++) {
      const id = await newUser(`r${i}@example.test`, { reminderEnabled: true, reminderHour: 21, reminderTimeZone: "Europe/Madrid" });
      await db.insert(s.pushSubscriptions).values({ userId: id, endpoint: `https://push.example.com/${i}`, p256dh: "p", auth: "a" });
    }
    // La primera llamada es la del proceso; la segunda, la del envío a uno de los usuarios.
    holder.failDbCall = 2;
    holder.send.mockImplementation(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith("/1")) throw new Error("Socket timeout");
    });
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { runDailyReminders } = await import("../src/lib/push");
    const res = await runDailyReminders(new Date("2026-12-23T20:05:00Z"));
    quiet.mockRestore();
    // Falla uno por la base de datos y, si no es el mismo, otro porque su servicio no responde.
    expect(res).toMatchObject({ checked: 7, skipped: 0 });
    expect(res.failed).toBeGreaterThanOrEqual(1);
    expect(res.failed).toBeLessThanOrEqual(2);
    expect(res.notified).toBe(7 - res.failed);
    for (const call of holder.send.mock.calls) expect(call[2].timeout).toBeGreaterThan(0);
  });

  it("el aviso de entreno de Android se salta hoy si ya has entrenado o hecho la actividad del plan", async () => {
    const { getUpcomingPlanSlots } = await import("../src/lib/data");
    const id = await newUser("plan@example.test");
    const [r] = await db.insert(s.routines).values({ userId: id, name: "Empuje" }).returning({ id: s.routines.id });
    await db.insert(s.calendarOverrides).values({ userId: id, date: TODAY, kind: "workout", routineId: r.id });
    const skips = async () => (await getUpcomingPlanSlots(id, TODAY, 2)).map((x) => x.skip);
    expect(await skips()).toEqual([false, false]);
    // Otra actividad no sustituye al entreno.
    await db.insert(s.activities).values({ userId: id, type: "padel", date: TODAY, durationMin: 60, intensity: "moderate", kcal: 400 });
    expect(await skips()).toEqual([false, false]);
    const [ws] = await db.insert(s.workoutSessions).values({ userId: id, name: "Empuje", date: TODAY }).returning({ id: s.workoutSessions.id });
    expect(await skips()).toEqual([true, false]);
    await db.delete(s.workoutSessions).where(eq(s.workoutSessions.id, ws.id));
    await db
      .update(s.calendarOverrides)
      .set({ kind: "activity", routineId: null, activityType: "padel" })
      .where(and(eq(s.calendarOverrides.userId, id), eq(s.calendarOverrides.date, TODAY)));
    expect(await skips()).toEqual([true, false]);
  });
});

describe("cierre de sesión", () => {
  it("da de baja los avisos, apaga las alarmas nativas y borra solo las páginas guardadas", async () => {
    const unsubscribe = vi.fn(async () => true);
    const fetchMock = vi.fn(async () => new Response("{}"));
    const deleted: string[] = [];
    const plugin = {
      getStatus: async () => ({ hour: 21, minute: 0, supportsWorkout: true }),
      configure: vi.fn(async () => ({})),
      getWorkoutStatus: async () => ({ hour: 8, minute: 30, tone: "auto" }),
      configureWorkout: vi.fn(async () => ({})),
    };
    const cachesMock = {
      keys: async () => ["shell-v6", "pages-v6", "static-v6", "images-v7"],
      delete: async (k: string) => deleted.push(k),
    };
    vi.stubGlobal("window", { caches: cachesMock, Capacitor: { isNativePlatform: () => true, Plugins: { DailyReminder: plugin } } });
    vi.stubGlobal("caches", cachesMock);
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ endpoint: "https://push.example.com/x", unsubscribe }) } }),
      },
    });
    await clearDeviceUserData();
    expect(fetchMock).toHaveBeenCalledWith("/api/push/subscribe", expect.objectContaining({ method: "DELETE" }));
    expect(unsubscribe).toHaveBeenCalled();
    expect(plugin.configure).toHaveBeenCalledWith({ enabled: false, hour: 21, minute: 0 });
    expect(plugin.configureWorkout).toHaveBeenCalledWith({ enabled: false, hour: 8, minute: 30, tone: "auto", upcomingDays: {} });
    expect(deleted).toEqual(["pages-v6"]);
  });
});

describe("descanso, balance y pesos por API", () => {
  it("una acción nativa anterior no borra un descanso más reciente", () => {
    const native = {
      active: false, paused: false, endAtMs: 0, pausedLeftMs: 0, totalSec: 90,
      exerciseName: "", setLabel: "", sessionId: 42, lastAction: "finished", lastActionAtMs: 1000,
    };
    expect(reconcileRestWithNative(native, 42, 5000, 2000)).toEqual({ kind: "keep" });
    expect(reconcileRestWithNative(native, 42, 5000, 500)).toEqual({ kind: "clear" });
  });

  it("el balance del Coach no cuenta el día de hoy a medias", () => {
    const day = (date: string, intake: number | null) => ({ date, intake, gym: 200, other: 0 });
    const days = [day("2026-12-21", 2200), day("2026-12-22", null), day(TODAY, 300)];
    expect(averagePastIntake(days, TODAY, 2000)).toEqual({ avgIntake: 2200, avgBalance: 0 });
    expect(averagePastIntake([day(TODAY, 300)], TODAY, 2000)).toEqual({ avgIntake: null, avgBalance: null });
  });

  it("cambiar pesos por la API los marca; reenviar lo mismo u omitirlos, no", async () => {
    const { updateRoutineApi } = await import("../src/lib/api-core");
    const id = await newUser("api@example.test");
    const [r] = await db.insert(s.routines).values({ userId: id, name: "R" }).returning({ id: s.routines.id });
    const send = async (weightKg?: number) => {
      await updateRoutineApi(id, r.id, { exercises: [{ exerciseId: "press", setsCount: 2, reps: 10, weightKg }] }, "https://app.example.test");
      return (await db.select().from(s.routineExercises).where(eq(s.routineExercises.routineId, r.id)))[0].setsUpdatedAt;
    };
    expect(await send(40)).toBeNull();
    expect(await send(40)).toBeNull();
    const changed = await send(45);
    expect(changed).toBeInstanceOf(Date);
    expect(await send(45)).toEqual(changed);
    expect(replacedSetsUpdatedAt({ sets: [{ reps: 10, weightKg: 45 }], setsUpdatedAt: null }, [{ reps: 10, weightKg: 0 }], new Date())).toBeNull();
  });
});
