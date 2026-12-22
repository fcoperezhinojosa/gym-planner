import { generateText, Output } from "ai";
import { z } from "zod";
import { checkAiRateLimit, formatAiError, resolveUserModel } from "@/lib/ai/provider";
import { getCurrentUser } from "@/lib/auth";
import { guessMealTypeByHour, recalculateMealTotals } from "@/lib/meals";

export const maxDuration = 30;

const mealAnalysisSchema = z.object({
  title: z.string().describe("Nombre breve y claro del plato o comida en español (ej. 'Pechuga de pollo con arroz y brócoli')"),
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]).describe("Tipo de comida sugerido"),
  confidence: z.enum(["high", "medium", "low"]).describe("Confianza en la estimación de cantidades y calorías"),
  notes: z
    .string()
    .nullable()
    .describe("Nota breve en español sobre suposiciones hechas (aceite, salsa, tamaño de ración o lectura de etiqueta)"),
  items: z
    .array(
      z.object({
        name: z.string().describe("Alimento o ingrediente en español"),
        grams: z.number().describe("Peso estimado consumido en gramos"),
        kcal: z.number().describe("Calorías estimadas de esa porción"),
        proteinG: z.number().describe("Gramos de proteína"),
        carbsG: z.number().describe("Gramos de carbohidratos"),
        fatG: z.number().describe("Gramos de grasa"),
      }),
    )
    .min(1)
    .max(15),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Sesión expirada. Vuelve a iniciar sesión." }, { status: 401 });
  }

  if (!checkAiRateLimit(user.id, "meal", 30, 60 * 60 * 1000)) {
    return Response.json({ error: "Demasiados análisis seguidos. Espera unos minutos." }, { status: 429 });
  }

  let body: {
    imageBase64?: string;
    mediaType?: string;
    userContext?: string;
    textDescription?: string;
    localHour?: number;
  };
  try {
    body = (await req.json()) ?? {};
  } catch {
    return Response.json({ error: "Petición JSON no válida" }, { status: 400 });
  }

  const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
  const textDescription = typeof body.textDescription === "string" ? body.textDescription.trim().slice(0, 800) : "";
  const userContext = typeof body.userContext === "string" ? body.userContext.trim().slice(0, 600) : "";
  const localHour = typeof body.localHour === "number" ? body.localHour : new Date().getHours();
  const defaultMealType = guessMealTypeByHour(localHour);

  if (!imageBase64 && !textDescription) {
    return Response.json({ error: "Sube una foto o escribe lo que has comido." }, { status: 400 });
  }
  if (imageBase64.length > 5_500_000) {
    return Response.json({ error: "La imagen es demasiado grande. Prueba con otra captura." }, { status: 413 });
  }

  try {
    const { model } = await resolveUserModel(user.id, "vision");

    const instructions = [
      "Eres un nutricionista deportivo experto para una app de entrenamiento (Gym Planner).",
      "Tu tarea es identificar los alimentos consumidos y estimar con realismo sus gramos, calorías (kcal), proteínas, carbohidratos y grasas.",
      "Si la imagen es una etiqueta nutricional o tabla de macros, extrae los valores reales ajustados a la ración indicada.",
      "Si es un plato cocinado, usa referencias visuales (tamaño del plato, cubiertos, envase) y ten en cuenta una cantidad realista de aceite de cocinado salvo que el usuario indique lo contrario.",
      `La hora local aproximada del usuario sugiere '${defaultMealType}', pero ajústalo si el plato indica claramente otro momento.`,
      "Responde siempre en español con nombres claros y concisos.",
    ].join(" ");

    const promptParts: Array<
      | { type: "text"; text: string }
      | { type: "file"; mediaType: string; data: Buffer }
    > = [];

    if (imageBase64) {
      promptParts.push({
        type: "file",
        mediaType: body.mediaType === "image/png" || body.mediaType === "image/webp" ? body.mediaType : "image/jpeg",
        data: Buffer.from(imageBase64, "base64"),
      });
    }

    const userText = [
      imageBase64 ? "Analiza esta imagen de comida o etiqueta nutricional." : `Analiza esta comida descrita por el usuario: "${textDescription}".`,
      userContext ? `Contexto adicional indicado por el usuario: "${userContext}".` : "",
    ]
      .filter(Boolean)
      .join("\n");

    promptParts.push({ type: "text", text: userText });

    const { output } = await generateText({
      model,
      instructions,
      messages: [{ role: "user", content: promptParts }],
      output: Output.object({ schema: mealAnalysisSchema }),
    });

    const cleanItems = output.items.map((it) => ({
      name: it.name.trim().slice(0, 100) || "Alimento",
      grams: Math.max(1, Math.round(it.grams)),
      kcal: Math.max(0, Math.round(it.kcal)),
      proteinG: Math.max(0, Math.round(it.proteinG * 10) / 10),
      carbsG: Math.max(0, Math.round(it.carbsG * 10) / 10),
      fatG: Math.max(0, Math.round(it.fatG * 10) / 10),
    }));

    const totals = recalculateMealTotals(cleanItems);

    return Response.json({
      title: output.title.trim().slice(0, 120) || "Comida registrada",
      mealType: output.mealType ?? defaultMealType,
      confidence: output.confidence,
      notes: output.notes?.trim() || null,
      items: cleanItems,
      totals,
    });
  } catch (err) {
    const formatted = formatAiError(err);
    return Response.json({ error: formatted.message }, { status: formatted.status });
  }
}
