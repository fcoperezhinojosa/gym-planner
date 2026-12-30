import "server-only";
import { createGoogle } from "@ai-sdk/google";
import { generateText } from "ai";
import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { cacheTags } from "@/lib/cache-tags";
import { decryptSecret } from "./crypto";
import { DEFAULT_GEMINI_MODEL } from "./models";

export { DEFAULT_GEMINI_MODEL, GEMINI_MODELS } from "./models";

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

function extractErrorInfo(err: unknown): { statusCode?: number; message: string } {
  if (!err || typeof err !== "object") return { message: String(err) };
  const obj = err as {
    statusCode?: number;
    message?: string;
    lastError?: { statusCode?: number; message?: string };
    cause?: { statusCode?: number; message?: string };
  };
  const statusCode = obj.statusCode ?? obj.lastError?.statusCode ?? obj.cause?.statusCode;
  const message = [obj.message, obj.lastError?.message, obj.cause?.message].filter(Boolean).join(" | ");
  return { statusCode, message };
}

export function formatAiError(err: unknown): { status: number; message: string } {
  if (err instanceof AiConfigError) {
    return { status: err.code === "NOT_CONFIGURED" ? 400 : 401, message: err.message };
  }
  const { statusCode, message } = extractErrorInfo(err);
  const lower = message.toLowerCase();
  if (
    statusCode === 429 ||
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit")
  ) {
    return {
      status: 429,
      message:
        "Has alcanzado el límite temporal de peticiones de tu cuenta de Gemini. Espera un minuto o cambia a Gemini 3.5 Flash Lite en tu Perfil.",
    };
  }
  if (
    statusCode === 401 ||
    statusCode === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("401") ||
    lower.includes("403")
  ) {
    return {
      status: 401,
      message: "Tu API Key de Google Gemini no es válida o ha sido revocada. Revísala en Perfil.",
    };
  }
  if (
    statusCode === 404 ||
    lower.includes("not found") ||
    lower.includes("no longer available") ||
    lower.includes("404")
  ) {
    return {
      status: 400,
      message:
        "El modelo de Gemini seleccionado no está disponible para tu clave. Elige Gemini 3.5 Flash Lite en Perfil.",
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

export function checkAiRateLimit(
  userId: number,
  bucket: "meal" | "coach" | "health",
  limitPerWindow: number,
  windowMs: number,
): boolean {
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
