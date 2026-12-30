import { generateText, Output } from "ai";
import { and, eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { checkAiRateLimit, formatAiError, resolveUserModel } from "@/lib/ai/provider";
import { getCurrentUser } from "@/lib/auth";
import { cacheTags } from "@/lib/cache-tags";
import { buildAthleteSnapshot } from "@/lib/coach-snapshot";

export const maxDuration = 40;

const reviewSchema = z.object({
  insights: z
    .array(
      z.object({
        category: z.enum(["overload", "cardio", "nutrition", "protein", "muscle_balance", "recovery", "plan"]),
        severity: z.enum(["good", "tip", "warn"]),
        title: z.string().describe("Título directo y motivador en español (máx 70 caracteres)"),
        body: z
          .string()
          .describe("Explicación concreta con los números reales del usuario (ejercicios, kg, RIR, minutos cardio, kcal o proteína). 1-2 frases."),
        action: z
          .object({
            type: z.enum(["increase_routine_weight", "add_plan_cardio", "update_daily_kcal_target"]),
            routineId: z.number().nullable(),
            routineName: z.string().nullable(),
            exerciseId: z.string().nullable(),
            exerciseName: z.string().nullable(),
            currentWeightKg: z.number().nullable(),
            nextWeightKg: z.number().nullable(),
            weekday: z.number().nullable(),
            weekdayLabel: z.string().nullable(),
            activityType: z.string().nullable(),
            durationMin: z.number().nullable(),
            targetDailyKcal: z.number().nullable(),
          })
          .nullable(),
      }),
    )
    .min(2)
    .max(4),
});

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sesión expirada" }, { status: 401 });

  if (!checkAiRateLimit(user.id, "coach", 15, 60 * 60 * 1000)) {
    return Response.json({ error: "Has solicitado demasiadas revisiones seguidas. Espera unos minutos." }, { status: 429 });
  }

  try {
    const [{ model }, snapshot] = await Promise.all([
      resolveUserModel(user.id, "chat"),
      buildAthleteSnapshot(user),
    ]);

    const instructions = [
      "Eres el Coach deportivo y nutricional personal del usuario en Gym Planner.",
      "Analiza y cruza todos sus datos reales: entrenamiento y sensación RIR, cardio, balance calórico, proteínas, bienestar reciente, lecturas de báscula inteligente (grasa, músculo, hidratación/agua), analíticas de sangre y protocolos activos (creatina, ayuno, suplementación).",
      "Busca correlaciones útiles para su día a día (por ejemplo: relación entre creatina/agua/peso o creatinina, biomarcadores bajos/altos y alimentación o recuperación, ayuno y distribución de proteína, fatiga y carga semanal).",
      "Genera entre 2 y 4 consejos accionables, muy específicos (cita números reales del usuario). Si algún valor de analítica está alterado, sugiere acciones prácticas de nutrición/hábitos y recuerda consultar con un médico si procede, sin alarmismo.",
      "Solo incluye un objeto 'action' cuando tengas los IDs exactos del contexto (routineId + exerciseId para increase_routine_weight; weekday 1..7 para add_plan_cardio si tiene plan activo; o targetDailyKcal para update_daily_kcal_target). Si no procede acción automática, pon action: null.",
      "Habla de tú, cercano, directo y basado en ciencia del entrenamiento y nutrición.",
    ].join(" ");

    const { output } = await generateText({
      model,
      instructions,
      prompt: `Datos actuales del atleta:\n${snapshot.promptContext}`,
      output: Output.object({ schema: reviewSchema }),
    });

    const db = await getDb();
    await db
      .update(s.coachInsights)
      .set({ status: "dismissed" })
      .where(and(eq(s.coachInsights.userId, user.id), eq(s.coachInsights.status, "active")));

    const validRoutineIds = new Set(snapshot.routinesSummary.map((r) => r.id));

    const toInsert = output.insights.map((it) => {
      let cleanAction: Record<string, unknown> | null = null;
      if (
        it.action?.type === "increase_routine_weight" &&
        it.action.routineId &&
        validRoutineIds.has(it.action.routineId) &&
        it.action.exerciseId &&
        it.action.nextWeightKg &&
        it.action.nextWeightKg > 0
      ) {
        cleanAction = {
          type: "increase_routine_weight",
          routineId: it.action.routineId,
          routineName: it.action.routineName ?? "Rutina",
          exerciseId: it.action.exerciseId,
          exerciseName: it.action.exerciseName ?? "Ejercicio",
          currentWeightKg: it.action.currentWeightKg ?? 0,
          nextWeightKg: it.action.nextWeightKg,
        };
      } else if (
        it.action?.type === "add_plan_cardio" &&
        snapshot.activePlanSummary &&
        it.action.weekday &&
        it.action.weekday >= 1 &&
        it.action.weekday <= 7
      ) {
        cleanAction = {
          type: "add_plan_cardio",
          weekday: it.action.weekday,
          weekdayLabel: it.action.weekdayLabel ?? "Día",
          activityType: it.action.activityType || "walking",
          durationMin: it.action.durationMin ?? 30,
        };
      } else if (
        it.action?.type === "update_daily_kcal_target" &&
        it.action.targetDailyKcal &&
        it.action.targetDailyKcal >= 1200 &&
        it.action.targetDailyKcal <= 6000
      ) {
        cleanAction = {
          type: "update_daily_kcal_target",
          targetDailyKcal: Math.round(it.action.targetDailyKcal),
        };
      }

      return {
        userId: user.id,
        category: it.category,
        severity: it.severity,
        title: it.title.trim().slice(0, 120),
        body: it.body.trim().slice(0, 600),
        actionType: cleanAction ? String(cleanAction.type) : null,
        actionPayloadJson: cleanAction,
        status: "active",
        source: "ai",
      };
    });

    const inserted = await db.insert(s.coachInsights).values(toInsert).returning();
    revalidateTag(cacheTags.coach(user.id), "max");

    return Response.json({
      insights: inserted.map((r) => ({
        id: r.id,
        category: r.category,
        severity: r.severity,
        title: r.title,
        body: r.body,
        source: "ai",
        action: r.actionPayloadJson ?? null,
      })),
    });
  } catch (err) {
    const formatted = formatAiError(err);
    return Response.json({ error: formatted.message }, { status: formatted.status });
  }
}
