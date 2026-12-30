import { generateText, Output } from "ai";
import { z } from "zod";
import { checkAiRateLimit, formatAiError, resolveUserModel } from "@/lib/ai/provider";
import { getCurrentUser } from "@/lib/auth";
import { isValidISODate } from "@/lib/dates";
import {
  sanitizeLabMarkers,
  sanitizeOptionalFloat,
  sanitizeOptionalInt,
} from "@/lib/health-history";

export const maxDuration = 45;

const ALLOWED_MEDIA_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const scaleExtractionSchema = z.object({
  date: z
    .string()
    .nullable()
    .describe("Fecha de la medición en formato YYYY-MM-DD si aparece en la captura/texto; si no, null"),
  weightKg: z.number().nullable().describe("Peso corporal en kg"),
  bodyFatPct: z.number().nullable().describe("Porcentaje de grasa corporal (%)"),
  muscleMassKg: z.number().nullable().describe("Masa muscular en kg"),
  musclePct: z.number().nullable().describe("Porcentaje de masa muscular (%)"),
  bodyWaterPct: z.number().nullable().describe("Porcentaje de agua corporal / hidratación (%)"),
  visceralFat: z.number().nullable().describe("Nivel o índice de grasa visceral"),
  boneMassKg: z.number().nullable().describe("Masa ósea en kg"),
  bmrKcal: z.number().nullable().describe("Metabolismo basal (BMR) en kcal"),
  metabolicAge: z.number().nullable().describe("Edad metabólica en años"),
  bmi: z.number().nullable().describe("Índice de masa corporal (IMC / BMI)"),
  proteinPct: z.number().nullable().describe("Porcentaje de proteína corporal (%)"),
  subcutaneousFatPct: z.number().nullable().describe("Porcentaje de grasa subcutánea (%)"),
  extraMetrics: z
    .array(
      z.object({
        name: z.string().describe("Nombre de otra métrica relevante de la báscula"),
        value: z.string().describe("Valor con unidad si aplica"),
      }),
    )
    .describe("Otras métricas adicionales presentes en la báscula que no encajen en los campos estándar"),
  notes: z.string().nullable().describe("Breve observación si hay algo destacable o dudoso en la lectura"),
});

const labExtractionSchema = z.object({
  date: z
    .string()
    .nullable()
    .describe("Fecha de la analítica en formato YYYY-MM-DD si aparece en el documento; si no, null"),
  title: z
    .string()
    .describe("Título descriptivo en español (ej. 'Analítica general de sangre', 'Control hormonal y vitaminas')"),
  labName: z
    .string()
    .nullable()
    .describe("Nombre del laboratorio, clínica o centro médico si aparece; si no, null"),
  summary: z
    .string()
    .nullable()
    .describe("Resumen claro en español (2-4 frases) con los hallazgos principales, valores fuera de rango y conclusiones clave"),
  notes: z
    .string()
    .nullable()
    .describe("Contexto relevante extraído del texto o informe: ayuno, suplementos/creatina, rutina de entreno, hallazgos de orina o plan de acción propuesto"),
  markers: z
    .array(
      z.object({
        name: z.string().describe("Nombre del biomarcador en español (ej. 'Vitamina D (25-OH)', 'Creatinina', 'Colesterol LDL')"),
        value: z.number().describe("Valor numérico del resultado (solo marcadores numéricos)"),
        unit: z.string().nullable().describe("Unidad de medida (ej. 'ng/mL', 'mg/dL', 'UI/L', '%'), o null si es un índice sin unidad"),
        refMin: z.number().nullable().describe("Límite inferior del rango de referencia si es numérico; si no, null"),
        refMax: z.number().nullable().describe("Límite superior del rango de referencia si es numérico; si no, null"),
        refText: z.string().nullable().describe("Texto literal del rango de referencia (ej. '30 - 100' o '< 200')"),
        status: z.enum(["low", "normal", "high", "unknown"]).describe("Estado respecto al rango de referencia"),
        category: z
          .string()
          .nullable()
          .describe("Categoría breve (ej. 'hematologia', 'lipidos', 'renal', 'hepatico', 'vitaminas', 'hormonas', 'metabolismo', 'otros')"),
      }),
    ),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Sesión expirada. Vuelve a iniciar sesión." }, { status: 401 });
  }

  if (!checkAiRateLimit(user.id, "health", 30, 60 * 60 * 1000)) {
    return Response.json({ error: "Demasiadas extracciones seguidas. Espera unos minutos." }, { status: 429 });
  }

  let body: {
    kind?: string;
    fileBase64?: string;
    mediaType?: string;
    textInput?: string;
    defaultDate?: string;
  };
  try {
    body = (await req.json()) ?? {};
  } catch {
    return Response.json({ error: "Petición JSON no válida" }, { status: 400 });
  }

  const kind = body.kind === "scale" || body.kind === "lab" ? body.kind : null;
  if (!kind) {
    return Response.json({ error: "Tipo de extracción no válido (usa 'scale' o 'lab')." }, { status: 400 });
  }

  const fileBase64 = typeof body.fileBase64 === "string" ? body.fileBase64.trim() : "";
  const textInput = typeof body.textInput === "string" ? body.textInput.trim().slice(0, 18_000) : "";
  const mediaType =
    typeof body.mediaType === "string" && ALLOWED_MEDIA_TYPES.has(body.mediaType)
      ? body.mediaType
      : "image/jpeg";
  const defaultDate = typeof body.defaultDate === "string" && isValidISODate(body.defaultDate) ? body.defaultDate : null;

  if (!fileBase64 && !textInput) {
    return Response.json({ error: "Sube una captura/PDF o pega el texto de los resultados." }, { status: 400 });
  }
  if (fileBase64.length > 10_500_000) {
    return Response.json({ error: "El archivo es demasiado grande (máx. ~7 MB)." }, { status: 413 });
  }

  try {
    const { model } = await resolveUserModel(user.id, fileBase64 ? "vision" : "chat");

    const promptParts: Array<
      | { type: "text"; text: string }
      | { type: "file"; mediaType: string; data: Buffer }
    > = [];

    if (fileBase64) {
      promptParts.push({
        type: "file",
        mediaType,
        data: Buffer.from(fileBase64, "base64"),
      });
    }

    if (kind === "scale") {
      const instructions = [
        "Eres un asistente experto en lectura de capturas y datos de básculas inteligentes (Xiaomi, Zepp Life, Renpho, Withings, Garmin, Huawei, Tanita, InBody, etc.).",
        "Extrae únicamente los valores que aparezcan claramente en la imagen o el texto. Nunca inventes números: si un campo no aparece, devuélvelo como null.",
        "Presta atención a distinguir masa muscular en kg (muscleMassKg) frente a porcentaje de masa muscular (musclePct).",
        "El campo 'humedad' o 'agua corporal' corresponde a bodyWaterPct (%).",
        "Responde siempre en español.",
      ].join(" ");

      const userPrompt = [
        fileBase64 ? "Extrae todas las métricas de composición corporal de esta captura/documento de báscula inteligente." : "",
        textInput ? `Texto o notas aportadas por el usuario:\n${textInput}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      promptParts.push({ type: "text", text: userPrompt });

      const { output } = await generateText({
        model,
        instructions,
        messages: [{ role: "user", content: promptParts }],
        maxOutputTokens: 2048,
        output: Output.object({ schema: scaleExtractionSchema }),
      });

      const extraMetrics: Record<string, string> = {};
      for (const item of (output.extraMetrics ?? []).slice(0, 12)) {
        const k = item.name.trim().slice(0, 60);
        const v = item.value.trim().slice(0, 60);
        if (k && v) extraMetrics[k] = v;
      }

      const extractedDate = output.date && isValidISODate(output.date) ? output.date : defaultDate;

      return Response.json({
        kind: "scale",
        data: {
          date: extractedDate,
          weightKg: sanitizeOptionalFloat(output.weightKg, 20, 350, 2),
          bodyFatPct: sanitizeOptionalFloat(output.bodyFatPct, 2, 75, 1),
          muscleMassKg: sanitizeOptionalFloat(output.muscleMassKg, 10, 150, 2),
          musclePct: sanitizeOptionalFloat(output.musclePct, 10, 85, 1),
          bodyWaterPct: sanitizeOptionalFloat(output.bodyWaterPct, 20, 85, 1),
          visceralFat: sanitizeOptionalFloat(output.visceralFat, 1, 60, 1),
          boneMassKg: sanitizeOptionalFloat(output.boneMassKg, 0.5, 15, 2),
          bmrKcal: sanitizeOptionalInt(output.bmrKcal, 600, 6000),
          metabolicAge: sanitizeOptionalInt(output.metabolicAge, 10, 120),
          bmi: sanitizeOptionalFloat(output.bmi, 10, 80, 1),
          proteinPct: sanitizeOptionalFloat(output.proteinPct, 5, 45, 1),
          subcutaneousFatPct: sanitizeOptionalFloat(output.subcutaneousFatPct, 1, 70, 1),
          extraMetrics,
          notes: output.notes?.trim().slice(0, 500) || null,
          source: fileBase64 ? "ai_photo" : "ai_text",
        },
      });
    }

    // kind === "lab"
    const instructions = [
      "Eres un asistente especializado en estructurar analíticas médicas y de sangre para seguimiento deportivo y de salud.",
      "Extrae TODOS los biomarcadores numéricos que aparezcan en tablas, listas o texto libre (perfil lipídico, glucosa, índices como resistencia insulínica o FLI, transaminasas, creatinina, filtrado glomerular, hemograma completo, vitaminas, hormonas, densidad/pH de orina, etc.) con su valor numérico exacto, unidad (o null si no tiene unidad) y rango de referencia.",
      "En 'markers' incluye SOLO marcadores con valor numérico; omite valores cualitativos como 'NEGATIVO' o 'normal' sin número y resúmelos en 'notes'.",
      "Si el documento incluye fecha de toma de muestra o informe en formato DD/MM/YYYY, conviértela a YYYY-MM-DD (prioriza la fecha de toma de muestra).",
      "Si hay información de contexto (ayuno, entreno, suplementos o creatina pausada, análisis de orina cualitativo, antecedentes o plan de acción), inclúyela sintetizada en 'notes' y las conclusiones principales en 'summary'.",
      "Nunca inventes valores ni rangos. Si el rango es de un solo lado (ej. '< 200' o '≥ 90'), pon el límite correspondiente y el texto en refText.",
      "Responde siempre en español y sin diagnósticos médicos alarmistas.",
    ].join(" ");

    const userPrompt = [
      fileBase64 ? "Extrae los biomarcadores y datos principales de esta analítica." : "",
      textInput ? `Texto o notas aportadas por el usuario:\n${textInput}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    promptParts.push({ type: "text", text: userPrompt });

    const { output } = await generateText({
      model,
      instructions,
      messages: [{ role: "user", content: promptParts }],
      maxOutputTokens: 4096,
      output: Output.object({ schema: labExtractionSchema }),
    });

    const extractedDate = output.date && isValidISODate(output.date) ? output.date : defaultDate;
    const markers = sanitizeLabMarkers(output.markers);

    return Response.json({
      kind: "lab",
      data: {
        date: extractedDate,
        title: output.title.trim().slice(0, 120) || "Analítica",
        labName: output.labName?.trim().slice(0, 100) || null,
        summary: output.summary?.trim().slice(0, 1500) || null,
        notes: output.notes?.trim().slice(0, 2500) || null,
        markers,
        source: fileBase64 ? "ai_document" : "ai_text",
      },
    });
  } catch (err) {
    console.error("[api/ai/health/extract] failed:", err);
    const formatted = formatAiError(err);
    return Response.json({ error: formatted.message }, { status: formatted.status });
  }
}
