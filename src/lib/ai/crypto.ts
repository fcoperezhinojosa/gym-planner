import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const PREFIX = "v1";
const INFO = Buffer.from("gym-planner-ai-credentials-v1", "utf8");
const SALT = Buffer.from("gym-planner-aes-256-gcm", "utf8");

function resolveRawSecret(): string {
  const dedicated = process.env.AI_CREDENTIALS_SECRET?.trim();
  if (dedicated) return dedicated;
  const session = process.env.SESSION_SECRET?.trim();
  if (session) return session;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Falta AI_CREDENTIALS_SECRET o SESSION_SECRET en producción");
  }
  return "dev-secret-change-me-dev-secret-change-me";
}

function deriveKey(rawSecret?: string): Buffer {
  const material = Buffer.from(rawSecret ?? resolveRawSecret(), "utf8");
  return Buffer.from(hkdfSync("sha256", material, SALT, INFO, 32));
}

export function encryptSecret(plain: string, customSecret?: string): string {
  const clean = plain.trim();
  if (!clean) throw new Error("Secreto vacío");
  const key = deriveKey(customSecret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string, customSecret?: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error("Formato de credencial cifrada no válido");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = deriveKey(customSecret);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskApiKey(apiKey: string): string {
  const k = apiKey.trim();
  if (k.length <= 8) return "••••••••";
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}
