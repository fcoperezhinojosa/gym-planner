import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { isPushConfigured, resolveUserPlanForDate, sendPushToUser } from "@/lib/push";
import { localTimeAndDate } from "@/lib/reminders";
import { isValidWorkoutTone, pickWorkoutMotivationMessage } from "@/lib/workout-motivation";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  if (!isPushConfigured()) {
    return NextResponse.json(
      { error: "Faltan las claves VAPID en el servidor" },
      { status: 503 },
    );
  }

  let body: {
    kind?: unknown;
    hour?: unknown;
    tone?: unknown;
    lastMsgIdx?: unknown;
  } = {};
  try {
    const raw = await request.text();
    if (raw.trim()) {
      body = JSON.parse(raw) as typeof body;
    }
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }

  const kind = body.kind === "workout" ? "workout" : "daily";

  try {
    let payload = {
      title: "Cierre del día · ¿Cómo ha ido hoy?",
      body: "Así te avisaré al final del día para registrar cómo te has sentido, tu actividad y las kcal.",
      url: "/cierre",
      tag: "test-notification",
    };
    let msgIdx: number | undefined;

    if (kind === "workout") {
      const parsedHour = typeof body.hour === "number" ? Math.floor(body.hour) : NaN;
      const hour =
        Number.isFinite(parsedHour) && parsedHour >= 0 && parsedHour <= 23
          ? parsedHour
          : user.workoutReminderHour;
      const tone = isValidWorkoutTone(body.tone) ? body.tone : user.workoutReminderTone;
      const lastMsgIdx =
        typeof body.lastMsgIdx === "number" && Number.isInteger(body.lastMsgIdx)
          ? body.lastMsgIdx
          : null;

      const db = await getDb();
      const { date: today } = localTimeAndDate(new Date(), user.reminderTimeZone);
      const planned = await resolveUserPlanForDate(db, user.id, today);

      const picked = pickWorkoutMotivationMessage({
        hour,
        tone,
        planName: planned.planName,
        lastMsgIdx,
        isTest: true,
      });
      payload = { ...picked.payload, tag: picked.payload.tag ?? "workout-reminder-test" };
      msgIdx = picked.index;
    }

    const result = await sendPushToUser(user.id, payload);

    if (result.sent === 0) {
      if (result.failed > 0) {
        return NextResponse.json(
          { error: `Error al enviar la notificación: ${result.lastError ?? "fallo del servicio push"}` },
          { status: 502 },
        );
      }
      return NextResponse.json(
        { error: "No hay ningún dispositivo suscrito activo. Vuelve a activar las notificaciones." },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true, preview: payload, msgIdx, ...result });
  } catch (err) {
    console.error("[push/test] Error inesperado:", err);
    const message = err instanceof Error ? err.message : "Error inesperado en el servidor";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
