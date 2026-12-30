import type { LabMarkerEntry, LabMarkerStatus } from "@/db/schema";

export const PROTOCOL_CATEGORIES = {
  supplement: { label: "Suplemento", emoji: "💊" },
  fasting: { label: "Ayuno", emoji: "⏱️" },
  diet: { label: "Pauta nutricional", emoji: "🥗" },
  medication: { label: "Medicación", emoji: "🩺" },
  habit: { label: "Hábito / descanso", emoji: "🌙" },
  other: { label: "Otro", emoji: "📌" },
} as const;

export type ProtocolCategory = keyof typeof PROTOCOL_CATEGORIES;

export const PROTOCOL_CATEGORY_LIST = Object.entries(PROTOCOL_CATEGORIES) as [
  ProtocolCategory,
  (typeof PROTOCOL_CATEGORIES)[ProtocolCategory],
][];

export function isProtocolCategory(v: unknown): v is ProtocolCategory {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(PROTOCOL_CATEGORIES, v);
}

export const PROTOCOL_PRESETS: {
  name: string;
  category: ProtocolCategory;
  dosage: string;
  schedule: string;
}[] = [
  { name: "Creatina monohidrato", category: "supplement", dosage: "5 g", schedule: "Diario" },
  { name: "Ayuno intermitente 16:8", category: "fasting", dosage: "16h ayuno / 8h ventana", schedule: "Diario" },
  { name: "Vitamina D3 + K2", category: "supplement", dosage: "2000 UI", schedule: "Con comida" },
  { name: "Omega 3 (EPA/DHA)", category: "supplement", dosage: "2 g", schedule: "Con comida" },
  { name: "Magnesio bisglicinato", category: "supplement", dosage: "300 mg", schedule: "Antes de dormir" },
  { name: "Proteína Whey", category: "supplement", dosage: "1 cazo (30 g)", schedule: "Post-entreno" },
];

export const LAB_MARKER_STATUS_META: Record<
  LabMarkerStatus,
  { label: string; badgeClass: string }
> = {
  low: { label: "Bajo", badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  normal: { label: "Normal", badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  high: { label: "Alto", badgeClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400" },
  unknown: { label: "Sin ref.", badgeClass: "bg-card-2 text-muted" },
};

export type BodyCompositionRow = {
  id: number;
  date: string;
  weightKg: number | null;
  bodyFatPct: number | null;
  muscleMassKg: number | null;
  musclePct: number | null;
  bodyWaterPct: number | null;
  visceralFat: number | null;
  boneMassKg: number | null;
  bmrKcal: number | null;
  metabolicAge: number | null;
  bmi: number | null;
  proteinPct: number | null;
  subcutaneousFatPct: number | null;
  extraMetrics: Record<string, number | string>;
  source: string;
  notes: string | null;
};

export type LabResultRow = {
  id: number;
  date: string;
  title: string;
  labName: string | null;
  markers: LabMarkerEntry[];
  summary: string | null;
  notes: string | null;
  source: string;
};

export type HealthProtocolRow = {
  id: number;
  name: string;
  category: ProtocolCategory;
  dosage: string | null;
  schedule: string | null;
  startDate: string;
  endDate: string | null;
  notes: string | null;
};

/** Calcula el estado de un biomarcador a partir de su valor y rangos de referencia. */
export function computeLabMarkerStatus(
  value: number,
  refMin?: number | null,
  refMax?: number | null,
  fallback: LabMarkerStatus = "unknown",
): LabMarkerStatus {
  if (!Number.isFinite(value)) return fallback;
  const hasMin = typeof refMin === "number" && Number.isFinite(refMin);
  const hasMax = typeof refMax === "number" && Number.isFinite(refMax);
  if (hasMin && value < refMin) return "low";
  if (hasMax && value > refMax) return "high";
  if (hasMin || hasMax) return "normal";
  return fallback;
}

export function normalizeLabMarkerStatus(v: unknown): LabMarkerStatus {
  if (v === "low" || v === "normal" || v === "high" || v === "unknown") return v;
  return "unknown";
}

export function sanitizeOptionalFloat(v: unknown, min: number, max: number, decimals = 1): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  if (!Number.isFinite(n) || n < min || n > max) return null;
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

export function sanitizeOptionalInt(v: unknown, min: number, max: number): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < min || rounded > max) return null;
  return rounded;
}

export function sanitizeLabMarkers(raw: unknown): LabMarkerEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: LabMarkerEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 100) : "";
    const rawVal = typeof obj.value === "number" ? obj.value : Number(String(obj.value ?? "").replace(",", "."));
    if (!name || !Number.isFinite(rawVal)) continue;
    const unit = typeof obj.unit === "string" ? obj.unit.trim().slice(0, 30) : "";
    const refMin = sanitizeOptionalFloat(obj.refMin, -1_000_000, 1_000_000, 3);
    const refMax = sanitizeOptionalFloat(obj.refMax, -1_000_000, 1_000_000, 3);
    const refText =
      typeof obj.refText === "string" && obj.refText.trim()
        ? obj.refText.trim().slice(0, 60)
        : refMin !== null && refMax !== null
          ? `${refMin} - ${refMax}`
          : null;
    const rawStatus = normalizeLabMarkerStatus(obj.status);
    const status = computeLabMarkerStatus(rawVal, refMin, refMax, rawStatus);
    const category =
      typeof obj.category === "string" && obj.category.trim() ? obj.category.trim().slice(0, 40) : null;
    out.push({
      name,
      value: Math.round(rawVal * 1000) / 1000,
      unit,
      refMin,
      refMax,
      refText,
      status,
      category,
    });
    if (out.length >= 120) break;
  }
  return out;
}

function formatDelta(current: number | null, previous: number | null, unit: string): string {
  if (current === null || previous === null) return "";
  const d = Math.round((current - previous) * 10) / 10;
  if (d === 0) return "";
  return ` (${d > 0 ? "+" : ""}${d}${unit})`;
}

/**
 * Construye un bloque compacto y estructurado con composición corporal,
 * analíticas y protocolos activos/recientes para el contexto del Coach IA.
 */
export function formatHealthHistoryForCoach(input: {
  bodyCompositions: BodyCompositionRow[];
  labResults: LabResultRow[];
  protocols: HealthProtocolRow[];
}): string {
  const sections: string[] = [];

  // 1. Composición corporal (báscula inteligente)
  if (input.bodyCompositions.length > 0) {
    // Se asume orden descendente por fecha (más reciente primero)
    const latest = input.bodyCompositions[0];
    const older = input.bodyCompositions.length > 1 ? input.bodyCompositions[Math.min(input.bodyCompositions.length - 1, 5)] : null;
    const metrics: string[] = [];
    if (latest.weightKg !== null) metrics.push(`Peso ${latest.weightKg}kg${formatDelta(latest.weightKg, older?.weightKg ?? null, "kg")}`);
    if (latest.bodyFatPct !== null) metrics.push(`Grasa ${latest.bodyFatPct}%${formatDelta(latest.bodyFatPct, older?.bodyFatPct ?? null, "%")}`);
    if (latest.muscleMassKg !== null) metrics.push(`Músculo ${latest.muscleMassKg}kg${formatDelta(latest.muscleMassKg, older?.muscleMassKg ?? null, "kg")}`);
    if (latest.musclePct !== null) metrics.push(`Músculo ${latest.musclePct}%${formatDelta(latest.musclePct, older?.musclePct ?? null, "%")}`);
    if (latest.bodyWaterPct !== null) metrics.push(`Agua/hidratación ${latest.bodyWaterPct}%${formatDelta(latest.bodyWaterPct, older?.bodyWaterPct ?? null, "%")}`);
    if (latest.visceralFat !== null) metrics.push(`Grasa visceral ${latest.visceralFat}`);
    if (latest.proteinPct !== null) metrics.push(`Proteína corporal ${latest.proteinPct}%`);
    if (latest.boneMassKg !== null) metrics.push(`Masa ósea ${latest.boneMassKg}kg`);
    if (latest.bmrKcal !== null) metrics.push(`BMR báscula ${latest.bmrKcal} kcal`);
    if (latest.metabolicAge !== null) metrics.push(`Edad metabólica ${latest.metabolicAge}`);
    if (latest.bmi !== null) metrics.push(`IMC ${latest.bmi}`);
    const extraEntries = Object.entries(latest.extraMetrics ?? {}).slice(0, 6);
    for (const [k, v] of extraEntries) {
      metrics.push(`${k}: ${v}`);
    }
    const compareNote = older && older.date !== latest.date ? ` (deltas vs ${older.date})` : "";
    sections.push(
      `Báscula inteligente (${latest.date}${compareNote}, ${input.bodyCompositions.length} lecturas): ${metrics.join(" · ")}${latest.notes ? ` | Nota: ${latest.notes}` : ""}`,
    );
  }

  // 2. Suplementación, ayuno y protocolos
  if (input.protocols.length > 0) {
    const active = input.protocols.filter((p) => !p.endDate);
    const past = input.protocols.filter((p) => !!p.endDate).slice(0, 5);
    const fmt = (p: HealthProtocolRow) => {
      const cat = PROTOCOL_CATEGORIES[p.category]?.label ?? p.category;
      const details = [p.dosage, p.schedule].filter(Boolean).join(", ");
      const dates = p.endDate ? `${p.startDate}→${p.endDate}` : `desde ${p.startDate}`;
      return `${p.name} [${cat}${details ? ` · ${details}` : ""}, ${dates}]${p.notes ? ` (${p.notes})` : ""}`;
    };
    if (active.length > 0) {
      sections.push(`Protocolos y suplementación ACTIVOS: ${active.map(fmt).join(" ; ")}`);
    }
    if (past.length > 0) {
      sections.push(`Protocolos anteriores recientes: ${past.map(fmt).join(" ; ")}`);
    }
  }

  // 3. Analíticas de sangre / médicas
  if (input.labResults.length > 0) {
    const recentLabs = input.labResults.slice(0, 2);
    const lines = recentLabs.map((lab) => {
      const outOfRange = lab.markers.filter((m) => m.status === "low" || m.status === "high");
      const normals = lab.markers.filter((m) => m.status === "normal" || m.status === "unknown");
      const fmtMarker = (m: LabMarkerEntry) => {
        const flag = m.status === "high" ? "↑ALTO" : m.status === "low" ? "↓BAJO" : "";
        const ref = m.refText ? ` [ref ${m.refText}]` : "";
        return `${m.name}: ${m.value}${m.unit ? ` ${m.unit}` : ""}${flag ? ` ${flag}` : ""}${ref}`;
      };
      const shown = [...outOfRange, ...normals.slice(0, Math.max(0, 18 - outOfRange.length))];
      const header = `- Analítica "${lab.title}" (${lab.date}${lab.labName ? `, ${lab.labName}` : ""}, ${lab.markers.length} marcadores${outOfRange.length ? `, ${outOfRange.length} fuera de rango` : ""})`;
      const parts = [header];
      if (lab.summary) parts.push(`  Resumen: ${lab.summary}`);
      if (shown.length > 0) parts.push(`  Valores: ${shown.map(fmtMarker).join(" | ")}`);
      if (lab.notes) parts.push(`  Notas usuario: ${lab.notes}`);
      return parts.join("\n");
    });
    sections.push(`Analíticas recientes:\n${lines.join("\n")}`);
  }

  return sections.join("\n");
}
