import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { desc, eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { checkAiRateLimit, formatAiError, resolveUserModel } from "@/lib/ai/provider";
import { routineView, searchExercises } from "@/lib/api-core";
import { getCurrentUser } from "@/lib/auth";
import { cacheTags } from "@/lib/cache-tags";
import { buildAthleteSnapshot } from "@/lib/coach-snapshot";
import { stripNul } from "@/lib/parse";
import { trackProductEvent } from "@/lib/product-events";
import { exerciseHistory, listMealsInRange } from "@/lib/data";
import { addDays } from "@/lib/dates";
import { getHealthHistoryBundle } from "@/lib/health-history-db";
import { WEEKDAYS } from "@/lib/labels";

export const maxDuration = 45;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sesión expirada" }, { status: 401 });

  if (!checkAiRateLimit(user.id, "coach", 45, 60 * 60 * 1000)) {
    return Response.json({ error: "Has enviado demasiados mensajes seguidos. Espera unos minutos." }, { status: 429 });
  }

  let body: { messages?: UIMessage[] };
  try {
    body = stripNul(await req.json());
  } catch {
    return Response.json({ error: "JSON no válido" }, { status: 400 });
  }

  const incoming = Array.isArray(body?.messages) ? body.messages.slice(-16) : [];
  if (!incoming.every((m) => (m?.role === "user" || m?.role === "assistant") && Array.isArray(m.parts) && m.parts.every((p) => typeof p?.type === "string"))) {
    return Response.json({ error: "Mensajes no válidos" }, { status: 400 });
  }
  if (incoming.length === 0) {
    return Response.json({ error: "Sin mensajes" }, { status: 400 });
  }

  try {
    const [{ model }, snapshot] = await Promise.all([
      resolveUserModel(user.id, "chat"),
      buildAthleteSnapshot(user),
    ]);

    const db = await getDb();
    let [conv] = await db
      .select()
      .from(s.coachConversations)
      .where(eq(s.coachConversations.userId, user.id))
      .orderBy(desc(s.coachConversations.updatedAt), desc(s.coachConversations.id))
      .limit(1);

    if (!conv) {
      [conv] = await db
        .insert(s.coachConversations)
        .values({ userId: user.id, title: "Coach personal" })
        .returning();
    }

    // Guarda el último mensaje del usuario
    const lastUserMsg = incoming[incoming.length - 1];
    if (lastUserMsg?.role === "user") {
      await db.insert(s.coachMessages).values({
        conversationId: conv.id,
        role: "user",
        partsJson: lastUserMsg.parts as unknown[],
      });
      await db
        .update(s.coachConversations)
        .set({ updatedAt: new Date() })
        .where(eq(s.coachConversations.id, conv.id));
      await trackProductEvent(user.id, "coach_message_sent", { conversationId: conv.id });
    }

    const instructions = [
      "Eres el Coach deportivo y nutricional de Gym Planner.",
      "Habla siempre en español, cercano, claro, estructurado con viñetas cortas y basado en los datos reales del atleta.",
      "Nunca inventes ejercicios ni pesos que no estén en sus datos.",
      "Cruza proactivamente su composición corporal (báscula: grasa, músculo, agua/hidratación), sus analíticas de sangre, sus protocolos activos (creatina, ayuno, suplementos), su bienestar diario, su nutrición y su entrenamiento para dar recomendaciones personalizadas y prácticas.",
      "Si detectas que el usuario puede subir de peso (por RIR Sobrado 3+ o progresión sólida), que necesita añadir cardio al plan o ajustar su objetivo calórico, utiliza las herramientas 'propose_*' para mostrarle un botón interactivo que él pueda aplicar con 1 toque (nunca digas que ya lo aplicaste tú, dile que pulse Aplicar en la tarjeta).",
      "--- EXPEDIENTE ACTUAL DEL ATLETA ---",
      snapshot.promptContext,
    ].join("\n\n");

    const result = streamText({
      model,
      instructions,
      messages: await convertToModelMessages(incoming),
      stopWhen: isStepCount(5),
      tools: {
        get_exercise_detail_history: tool({
          description: "Consulta el historial completo de series, pesos, repeticiones y sensación RIR de un ejercicio del usuario.",
          inputSchema: z.object({
            exerciseId: z.string().describe("ID del ejercicio (p. ej. de sus rutinas o de search_catalog_exercises)"),
          }),
          execute: async ({ exerciseId }) => {
            const rows = await exerciseHistory(user.id, exerciseId);
            return { exerciseId, totalSets: rows.length, recentSets: rows.slice(-24) };
          },
        }),
        get_routine_details: tool({
          description: "Consulta todos los ejercicios, series, pesos y descansos de una rutina del usuario.",
          inputSchema: z.object({
            routineId: z.number().int().positive(),
          }),
          execute: async ({ routineId }) => {
            try {
              return await routineView(user.id, routineId, "");
            } catch {
              return { error: "Rutina no encontrada" };
            }
          },
        }),
        get_recent_meals: tool({
          description: "Consulta el detalle de las comidas registradas (calorías, proteínas, carbos y grasas) en los últimos días.",
          inputSchema: z.object({
            days: z.number().int().min(1).max(14).default(7),
          }),
          execute: async ({ days }) => {
            const from = addDays(snapshot.today, -(days - 1));
            const meals = await listMealsInRange(user.id, from, snapshot.today);
            return { from, to: snapshot.today, count: meals.length, meals };
          },
        }),
        get_health_history: tool({
          description:
            "Consulta el historial completo de báscula inteligente (peso, grasa, músculo, agua/hidratación), todas las analíticas médicas guardadas y todos los protocolos/suplementos activos e históricos.",
          inputSchema: z.object({}),
          execute: async () => getHealthHistoryBundle(user.id),
        }),
        search_catalog_exercises: tool({
          description: "Busca ejercicios en el catálogo de Gym Planner por nombre o músculo.",
          inputSchema: z.object({
            q: z.string().optional(),
            muscle: z.string().optional(),
          }),
          execute: async ({ q, muscle }) => searchExercises(user.id, { q, muscle, limit: 12 }),
        }),
        propose_weight_increase: tool({
          description:
            "Muestra al usuario una tarjeta con botón de confirmación para subir el peso de un ejercicio en una de sus rutinas.",
          inputSchema: z.object({
            routineId: z.number().int().positive(),
            routineName: z.string(),
            exerciseId: z.string(),
            exerciseName: z.string(),
            currentWeightKg: z.number(),
            nextWeightKg: z.number().positive(),
            reason: z.string().describe("Motivo breve basado en su historial o RIR"),
          }),
          execute: async (input) => ({
            proposal: {
              type: "increase_routine_weight" as const,
              routineId: input.routineId,
              routineName: input.routineName,
              exerciseId: input.exerciseId,
              exerciseName: input.exerciseName,
              currentWeightKg: input.currentWeightKg,
              nextWeightKg: input.nextWeightKg,
            },
            reason: input.reason,
          }),
        }),
        propose_cardio_slot: tool({
          description:
            "Muestra al usuario una tarjeta con botón de confirmación para añadir una sesión de cardio a un día de su plan semanal activo.",
          inputSchema: z.object({
            weekday: z.number().int().min(1).max(7).describe("1 = lunes … 7 = domingo"),
            activityType: z.enum(["walking", "running", "cycling", "elliptical", "rowing", "swimming"]),
            durationMin: z.number().int().min(10).max(180),
            reason: z.string(),
          }),
          execute: async (input) => ({
            proposal: {
              type: "add_plan_cardio" as const,
              weekday: input.weekday,
              weekdayLabel: WEEKDAYS[input.weekday - 1] ?? `Día ${input.weekday}`,
              activityType: input.activityType,
              durationMin: input.durationMin,
            },
            reason: input.reason,
          }),
        }),
        propose_kcal_adjustment: tool({
          description:
            "Muestra al usuario una tarjeta con botón de confirmación para ajustar su meta diaria de calorías.",
          inputSchema: z.object({
            targetDailyKcal: z.number().int().min(1200).max(6000),
            reason: z.string(),
          }),
          execute: async (input) => ({
            proposal: {
              type: "update_daily_kcal_target" as const,
              targetDailyKcal: input.targetDailyKcal,
            },
            reason: input.reason,
          }),
        }),
      },
      onFinish: async ({ text }) => {
        const clean = text.trim();
        if (!clean) return;
        try {
          await db.insert(s.coachMessages).values({
            conversationId: conv.id,
            role: "assistant",
            partsJson: [{ type: "text", text: clean }],
          });
          revalidateTag(cacheTags.coach(user.id), "max");
        } catch {
          /* no bloquear stream si falla el guardado del historial */
        }
      },
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({ stream: result.stream }),
    });
  } catch (err) {
    const formatted = formatAiError(err);
    return Response.json({ error: formatted.message }, { status: formatted.status });
  }
}
