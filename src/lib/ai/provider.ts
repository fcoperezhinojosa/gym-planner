import "server-only";
import { createGoogle } from "@ai-sdk/google";
import { generateText } from "ai";
import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { cacheTags } from "@/lib/cache-tags";
import { decryptSecret } from "./crypto";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export const GEMINI_MODELS: { id: string; label: string; desc: string }[] = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash (Recomendado)",
    desc: "Rápido, compatible con capa gratuita y excelente para fotos de comida y Coach",
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash Lite",
    desc: "Ultraligero y con mayor margen de peticiones gratuitas por día",
  },
  {
    id: "gemini-3-flash",
    label: "Gemini 3 Flash",
    desc: "Nueva generación rápida para razonamiento y visión",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    desc: "Máximo razonamiento para análisis profundos del plan",
  },
];

export class AiConfigError extends Error {
  constructor(
    public code: "NOT_CONFIGURED" | "INVALID_KEY" | "QUOTA_EXCEEDED" | "PROVIDER_ERROR",
    message: string,
  ) {
    super(message);
  }
}

export type PublicAiConfig = {
  connected: boolean;
  provider: string;
  keyHint: string | null;
  model: string;
  visionModel: string | null;
  lastVerifiedAt: string | null;
};

export async function getUserAiPublicConfig(userId: number): Promise<PublicAiConfig> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(cacheTags.aiConfig(userId));
  const db = await getDb();
  const [row] = await db
    .select({
      provider: s.userAiConfigs.provider,
      keyHint: s.userAiConfigs.keyHint,
      model: s.userAiConfigs.model,
      visionModel: s.userAiConfigs.visionModel,
      lastVerifiedAt: s.userAiConfigs.lastVerifiedAt,
    })
    .from(s.userAiConfigs)
    .where(eq(s.userAiConfigs.userId, userId));

  if (!row) {
    return {
      connected: false,
      provider: "gemini",
      keyHint: null,
      model: DEFAULT_GEMINI_MODEL,
      visionModel: null,
      lastVerifiedAt: null,
    };
  }

  return {
    connected: true,
    provider: row.provider,
    keyHint: row.keyHint,
    model: row.model,
    visionModel: row.visionModel,
    lastVerifiedAt: row.lastVerifiedAt?.toISOString() ?? null,
  };
}

export async function resolveUserModel(userId: number, purpose: "chat" | "vision" = "chat") {
  const db = await getDb();
  const [row] = await db.select().from(s.userAiConfigs).where(eq(s.userAiConfigs.userId, userId));
  if (!row) {
    throw new AiConfigError(
      "NOT_CONFIGURED",
      "Conecta primero tu clave gratuita de Google Gemini en Perfil → Inteligencia Artificial.",
    );
  }

  let apiKey: string;
  try {
    apiKey = decryptSecret(row.encryptedApiKey);
  } catch {
    throw new AiConfigError(
      "INVALID_KEY",
      "No se pudo leer tu clave guardada. Vuelve a guardarla en tu Perfil.",
    );
  }

  const modelId = (purpose === "vision" && row.visionModel ? row.visionModel : row.model) || DEFAULT_GEMINI_MODEL;
  const google = createGoogle({ apiKey });
  return {
    model: google(modelId),
    modelId,
    provider: row.provider,
  };
}

export function formatAiError(err: unknown): { status: number; message: string } {
  if (err instanceof AiConfigError) {
    return { status: err.code === "NOT_CONFIGURED" ? 400 : 401, message: err.message };
  }
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes("429") || lower.includes("quota") || lower.includes("resource_exhausted") || lower.includes("rate limit")) {
    return {
      status: 429,
      message:
        "Has alcanzado el límite temporal de peticiones de tu cuenta de Gemini. Espera un minuto o cambia a un modelo Flash Lite en tu Perfil.",
    };
  }
  if (lower.includes("api_key_invalid") || lower.includes("api key not valid") || lower.includes("401") || lower.includes("403")) {
    return {
      status: 401,
      message: "Tu API Key de Google Gemini no es válida o ha sido revocada. Revísala en Perfil.",
    };
  }
  if (lower.includes("not found") || lower.includes("404")) {
    return {
      status: 400,
      message: "El modelo de Gemini seleccionado no está disponible para tu clave. Elige Gemini 2.5 Flash en Perfil.",
    };
  }
  return {
    status: 502,
    message: "No se pudo completar la consulta con Gemini. Inténtalo de nuevo en unos segundos.",
  };
}

export async function verifyGeminiConnection(apiKey: string, modelId: string): Promise<void> {
  const google = createGoogle({ apiKey: apiKey.trim() });
  await generateText({
    model: google(modelId.trim() || DEFAULT_GEMINI_MODEL),
    prompt: "Responde solo OK",
    maxOutputTokens: 8,
  });
}

/* Rate limit ligero en memoria por usuario para proteger funciones serverless */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function checkAiRateLimit(userId: number, bucket: "meal" | "coach", limitPerWindow: number, windowMs: number): boolean {
  const now = Date.now();
  const key = `${bucket}:${userId}`;
  const cur = buckets.get(key);
  if (!cur || now >= cur.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= limitPerWindow) return false;
  cur.count++;
  return true;
}
