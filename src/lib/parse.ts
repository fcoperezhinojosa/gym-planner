/** Validación de entradas que llegan de formularios, URLs y de la API. */

/** Máximo de un `integer` de Postgres: por encima, la consulta falla. */
const MAX_DB_INT = 2_147_483_647;

/** Convierte texto a número admitiendo coma decimal. Vacío o no numérico → `fallback` (`Number("")` sería 0). */
export function parseNum(v: unknown, fallback = 0): number {
  const text = String(v ?? "").trim();
  if (!text) return fallback;
  const n = Number(text.replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}

export function isDbId(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0 && v <= MAX_DB_INT;
}

/** Id de un segmento de URL (`/rutinas/12`), o null si no puede ser un id. */
export function parseDbId(raw: string): number | null {
  if (!/^\d{1,10}$/.test(raw)) return null;
  const n = Number(raw);
  return isDbId(n) ? n : null;
}

/** Lee una clave propia del objeto; `map["constructor"]` devolvería algo heredado. */
export function own<T>(map: Record<string, T>, key: unknown): T | undefined {
  return typeof key === "string" && Object.hasOwn(map, key) ? map[key] : undefined;
}

/** Quita el carácter NUL de todos los textos: Postgres no lo admite ni en `text` ni en `jsonb`. */
export function stripNul<T>(value: T): T {
  if (typeof value === "string") return value.replaceAll("\u0000", "") as T;
  if (Array.isArray(value)) return value.map(stripNul) as T;
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [stripNul(k), stripNul(v)])) as T;
  }
  return value;
}

/** Destinos que nunca son un servicio de push: IPs literales y nombres de red interna. */
export function isPublicHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password) return false;
  // `URL` ya normaliza las IPv4 raras (0x7f.1, 2130706433) a cuatro octetos.
  const host = u.hostname.replace(/\.$/, "").toLowerCase();
  if (host.startsWith("[") || /^\d+(\.\d+){3}$/.test(host)) return false;
  return host.includes(".") && !/\.(local|localhost|internal|lan|home|corp|intranet)$/.test(host);
}
