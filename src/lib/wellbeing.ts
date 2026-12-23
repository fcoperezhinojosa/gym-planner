import { diffDays } from "./dates";
import { MONTHS } from "./labels";
import { own } from "./parse";

export const WELLBEING_STATUSES = {
  great: {
    label: "Genial",
    shortLabel: "Genial",
    emoji: "😄",
    tone: "good" as const,
    isPositive: true,
    isUnwell: false,
  },
  good: {
    label: "Bien",
    shortLabel: "Bien",
    emoji: "🙂",
    tone: "good" as const,
    isPositive: true,
    isUnwell: false,
  },
  okay: {
    label: "Normal",
    shortLabel: "Normal",
    emoji: "😐",
    tone: "neutral" as const,
    isPositive: false,
    isUnwell: false,
  },
  low_energy: {
    label: "Sin energía",
    shortLabel: "Cansado",
    emoji: "😮‍💨",
    tone: "warn" as const,
    isPositive: false,
    isUnwell: false,
  },
  sick: {
    label: "Enfermo",
    shortLabel: "Enfermo",
    emoji: "🤒",
    tone: "sick" as const,
    isPositive: false,
    isUnwell: true,
  },
  injured: {
    label: "Lesionado",
    shortLabel: "Lesión",
    emoji: "🩹",
    tone: "sick" as const,
    isPositive: false,
    isUnwell: true,
  },
} as const;

export type WellbeingStatus = keyof typeof WELLBEING_STATUSES;

export const WELLBEING_STATUS_LIST = Object.entries(WELLBEING_STATUSES) as [
  WellbeingStatus,
  (typeof WELLBEING_STATUSES)[WellbeingStatus],
][];

export type TagPolarity = "positive" | "negative";

export type WellbeingTagMeta = {
  label: string;
  shortLabel: string;
  emoji: string;
  polarity: TagPolarity;
  isIllnessSymptom?: boolean;
};

export const WELLBEING_TAGS = {
  // Factores positivos (qué te sienta bien / hábitos)
  good_sleep: { label: "Buen sueño", shortLabel: "Buen sueño", emoji: "😴", polarity: "positive" },
  hydration: { label: "Buena hidratación", shortLabel: "Hidratación", emoji: "💧", polarity: "positive" },
  clean_food: { label: "Comida ligera / sana", shortLabel: "Comida sana", emoji: "🥗", polarity: "positive" },
  walk_sun: { label: "Paseo / sol", shortLabel: "Paseo / sol", emoji: "🚶", polarity: "positive" },
  mobility: { label: "Estiramientos / movilidad", shortLabel: "Estiramientos", emoji: "🧘", polarity: "positive" },
  real_rest: { label: "Descanso real", shortLabel: "Descanso", emoji: "🛁", polarity: "positive" },
  calm_day: { label: "Día tranquilo", shortLabel: "Tranquilo", emoji: "😌", polarity: "positive" },

  // Factores negativos / síntomas
  stomach: {
    label: "Estómago / gastro",
    shortLabel: "Estómago",
    emoji: "🤢",
    polarity: "negative",
    isIllnessSymptom: true,
  },
  cold: {
    label: "Resfriado / gripe",
    shortLabel: "Resfriado",
    emoji: "🤧",
    polarity: "negative",
    isIllnessSymptom: true,
  },
  fever: {
    label: "Fiebre",
    shortLabel: "Fiebre",
    emoji: "🤒",
    polarity: "negative",
    isIllnessSymptom: true,
  },
  migraine: {
    label: "Dolor de cabeza",
    shortLabel: "Cefalea",
    emoji: "🤕",
    polarity: "negative",
    isIllnessSymptom: true,
  },
  fatigue: {
    label: "Muy débil / sin fuerza",
    shortLabel: "Sin fuerza",
    emoji: "😫",
    polarity: "negative",
    isIllnessSymptom: true,
  },
  pain: {
    label: "Molestia / lesión",
    shortLabel: "Lesión",
    emoji: "🩹",
    polarity: "negative",
    isIllnessSymptom: true,
  },
  bad_sleep: { label: "Dormí mal", shortLabel: "Dormí mal", emoji: "🌙", polarity: "negative" },
  stress: { label: "Mucho estrés", shortLabel: "Estrés", emoji: "🤯", polarity: "negative" },
  heavy_meal: { label: "Comida pesada", shortLabel: "Comida pesada", emoji: "🍔", polarity: "negative" },
  other_unwell: {
    label: "Otro malestar",
    shortLabel: "Otro malestar",
    emoji: "😷",
    polarity: "negative",
    isIllnessSymptom: true,
  },
} as const satisfies Record<string, WellbeingTagMeta>;

export type WellbeingTag = keyof typeof WELLBEING_TAGS;

export const POSITIVE_WELLBEING_TAGS = (
  Object.entries(WELLBEING_TAGS) as [WellbeingTag, WellbeingTagMeta][]
).filter(([, meta]) => meta.polarity === "positive");

export const NEGATIVE_WELLBEING_TAGS = (
  Object.entries(WELLBEING_TAGS) as [WellbeingTag, WellbeingTagMeta][]
).filter(([, meta]) => meta.polarity === "negative");

export const WELLBEING_SEVERITIES = {
  mild: { label: "Leve", hint: "Molestia leve, recuperando", rank: 1 },
  moderate: { label: "Moderado", hint: "Sin energía para entrenar", rank: 2 },
  severe: { label: "Fuerte", hint: "Muy débil / en cama", rank: 3 },
} as const;

export type WellbeingSeverity = keyof typeof WELLBEING_SEVERITIES;

export const WELLBEING_SEVERITY_LIST = Object.entries(WELLBEING_SEVERITIES) as [
  WellbeingSeverity,
  (typeof WELLBEING_SEVERITIES)[WellbeingSeverity],
][];

export const ENERGY_LABELS: Record<number, string> = {
  1: "Sin fuerza",
  2: "Baja",
  3: "Normal",
  4: "Buena",
  5: "A tope",
};

export interface WellbeingLogEntry {
  date: string;
  status: WellbeingStatus;
  energy: number | null;
  tags: WellbeingTag[];
  severity: WellbeingSeverity | null;
  notes: string | null;
}

export interface UnwellEpisode {
  startDate: string;
  endDate: string;
  dayCount: number;
  status: "sick" | "injured";
  primaryTag: WellbeingTag;
  maxSeverity: WellbeingSeverity;
  tags: WellbeingTag[];
  notes: string[];
  logs: WellbeingLogEntry[];
}

export interface IllnessTagBreakdown {
  tag: WellbeingTag;
  label: string;
  emoji: string;
  days: number;
  episodes: number;
}

export interface FactorInsight {
  tag: WellbeingTag;
  label: string;
  emoji: string;
  polarity: TagPolarity;
  days: number;
  /** Porcentaje de días con estado Genial o Bien entre los días con esta etiqueta. */
  goodPct: number;
  /** Porcentaje de días con estado Sin energía, Enfermo o Lesionado entre los días con esta etiqueta. */
  lowOrUnwellPct: number;
  /** Media de energía (1..5) cuando hubo dato de energía, o null si ninguno lo tuvo. */
  avgEnergy: number | null;
  /** Cuántos de esos días además entrenaste o registraste actividad. */
  trainedDays: number;
}

export interface MonthlyWellbeingBucket {
  /** 1..12 */
  month: number;
  label: string;
  shortLabel: string;
  loggedDays: number;
  goodDays: number;
  unwellDays: number;
  episodes: number;
  avgEnergy: number | null;
}

export interface WellbeingPeriodSummary {
  year: number;
  month?: number;
  totalLoggedDays: number;
  goodDays: number;
  goodPct: number | null;
  lowEnergyDays: number;
  unwellDays: number;
  episodeCount: number;
  longestEpisodeDays: number;
  avgEpisodeDays: number;
  avgEnergy: number | null;
  byIllnessTag: IllnessTagBreakdown[];
  byMonth: MonthlyWellbeingBucket[];
  helpfulFactors: FactorInsight[];
  hinderingFactors: FactorInsight[];
  episodes: UnwellEpisode[];
}

export function isWellbeingStatus(value: unknown): value is WellbeingStatus {
  return typeof value === "string" && own(WELLBEING_STATUSES, value) !== undefined;
}

export function isWellbeingTag(value: unknown): value is WellbeingTag {
  return typeof value === "string" && own(WELLBEING_TAGS, value) !== undefined;
}

export function isWellbeingSeverity(value: unknown): value is WellbeingSeverity {
  return typeof value === "string" && own(WELLBEING_SEVERITIES, value) !== undefined;
}

export function isUnwellStatus(status: WellbeingStatus): boolean {
  return WELLBEING_STATUSES[status].isUnwell;
}

export function normalizeWellbeingStatus(value: unknown): WellbeingStatus {
  return isWellbeingStatus(value) ? value : "good";
}

export function normalizeWellbeingSeverity(value: unknown): WellbeingSeverity | null {
  return isWellbeingSeverity(value) ? value : null;
}

export function normalizeWellbeingEnergy(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded < 1 || rounded > 5) return null;
  return rounded;
}

export function normalizeWellbeingTags(values: unknown): WellbeingTag[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<WellbeingTag>();
  for (const v of values) {
    if (isWellbeingTag(v) && !seen.has(v)) {
      seen.add(v);
      if (seen.size >= 10) break;
    }
  }
  return [...seen];
}

export function wellbeingStatusMeta(status: string) {
  return own(WELLBEING_STATUSES, status) ?? WELLBEING_STATUSES.good;
}

export function wellbeingTagMeta(tag: string): WellbeingTagMeta | null {
  return own(WELLBEING_TAGS, tag) ?? null;
}

export function wellbeingSeverityMeta(severity: string) {
  return own(WELLBEING_SEVERITIES, severity) ?? WELLBEING_SEVERITIES.moderate;
}

/** Devuelve la etiqueta sintomática principal de un día enfermo/lesionado. */
export function wellbeingPrimarySymptom(log: Pick<WellbeingLogEntry, "status" | "tags">): WellbeingTag {
  for (const tag of log.tags) {
    const meta = wellbeingTagMeta(tag);
    if (meta?.isIllnessSymptom) return tag;
  }
  return log.status === "injured" ? "pain" : "other_unwell";
}

/** Emoji más representativo de un día de bienestar (síntoma concreto si está enfermo/lesionado, o estado). */
export function wellbeingPrimaryEmoji(log: Pick<WellbeingLogEntry, "status" | "tags">): string {
  if (isUnwellStatus(log.status)) {
    const symptom = wellbeingPrimarySymptom(log);
    if (symptom !== "other_unwell") {
      return WELLBEING_TAGS[symptom].emoji;
    }
  }
  return WELLBEING_STATUSES[log.status].emoji;
}

/**
 * Agrupa días consecutivos marcados como `sick` o `injured` en episodios continuos
 * (p. ej. 21, 22 y 23 dic = 1 episodio de 3 días).
 * Devuelve los episodios ordenados del más reciente al más antiguo.
 */
export function groupUnwellEpisodes(logs: WellbeingLogEntry[]): UnwellEpisode[] {
  const unwell = logs
    .filter((l) => isUnwellStatus(l.status))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  if (unwell.length === 0) return [];

  const groups: WellbeingLogEntry[][] = [];
  for (const log of unwell) {
    const lastGroup = groups[groups.length - 1];
    if (!lastGroup) {
      groups.push([log]);
      continue;
    }
    const prevDate = lastGroup[lastGroup.length - 1].date;
    const gap = diffDays(log.date, prevDate);
    if (gap === 0) {
      lastGroup[lastGroup.length - 1] = log;
    } else if (gap === 1) {
      lastGroup.push(log);
    } else {
      groups.push([log]);
    }
  }

  const episodes: UnwellEpisode[] = groups.map((group) => {
    const symptomCounts = new Map<WellbeingTag, number>();
    const allTags = new Set<WellbeingTag>();
    let maxSev: WellbeingSeverity = "mild";
    let sickCount = 0;
    const noteSet = new Set<string>();

    for (const entry of group) {
      if (entry.status === "sick") sickCount += 1;
      const primary = wellbeingPrimarySymptom(entry);
      symptomCounts.set(primary, (symptomCounts.get(primary) ?? 0) + 1);
      for (const t of entry.tags) allTags.add(t);
      const sev = entry.severity ?? "moderate";
      if (WELLBEING_SEVERITIES[sev].rank > WELLBEING_SEVERITIES[maxSev].rank) {
        maxSev = sev;
      }
      const trimmed = entry.notes?.trim();
      if (trimmed) noteSet.add(trimmed);
    }

    let primaryTag: WellbeingTag = wellbeingPrimarySymptom(group[0]);
    let bestCount = -1;
    for (const [tag, count] of symptomCounts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        primaryTag = tag;
      }
    }

    return {
      startDate: group[0].date,
      endDate: group[group.length - 1].date,
      dayCount: group.length,
      status: sickCount > 0 ? "sick" : "injured",
      primaryTag,
      maxSeverity: maxSev,
      tags: [...allTags],
      notes: [...noteSet],
      logs: group,
    };
  });

  return episodes.reverse();
}

/**
 * Calcula qué hábitos/etiquetas correlacionan con días buenos y energía alta ("qué te sienta bien")
 * y qué factores/síntomas aparecen más en días malos o enfermos ("qué te frena").
 */
export function computeFactorInsights(
  logs: WellbeingLogEntry[],
  trainedDates: ReadonlySet<string> = new Set(),
): { helpful: FactorInsight[]; hindering: FactorInsight[] } {
  const byTag = new Map<
    WellbeingTag,
    { days: number; good: number; lowOrUnwell: number; energySum: number; energyCount: number; trained: number }
  >();

  for (const log of logs) {
    const isGood = WELLBEING_STATUSES[log.status].isPositive;
    const isLowOrUnwell = log.status === "low_energy" || isUnwellStatus(log.status);
    const trained = trainedDates.has(log.date);
    for (const tag of log.tags) {
      const meta = wellbeingTagMeta(tag);
      if (!meta) continue;
      let acc = byTag.get(tag);
      if (!acc) {
        acc = { days: 0, good: 0, lowOrUnwell: 0, energySum: 0, energyCount: 0, trained: 0 };
        byTag.set(tag, acc);
      }
      acc.days += 1;
      if (isGood) acc.good += 1;
      if (isLowOrUnwell) acc.lowOrUnwell += 1;
      if (log.energy !== null) {
        acc.energySum += log.energy;
        acc.energyCount += 1;
      }
      if (trained) acc.trained += 1;
    }
  }

  const helpful: FactorInsight[] = [];
  const hindering: FactorInsight[] = [];

  for (const [tag, acc] of byTag.entries()) {
    const meta = WELLBEING_TAGS[tag];
    const insight: FactorInsight = {
      tag,
      label: meta.label,
      emoji: meta.emoji,
      polarity: meta.polarity,
      days: acc.days,
      goodPct: Math.round((acc.good / acc.days) * 100),
      lowOrUnwellPct: Math.round((acc.lowOrUnwell / acc.days) * 100),
      avgEnergy: acc.energyCount > 0 ? Math.round((acc.energySum / acc.energyCount) * 10) / 10 : null,
      trainedDays: acc.trained,
    };
    if (meta.polarity === "positive") helpful.push(insight);
    else hindering.push(insight);
  }

  helpful.sort((a, b) => b.days - a.days || b.goodPct - a.goodPct);
  hindering.sort((a, b) => b.days - a.days || b.lowOrUnwellPct - a.lowOrUnwellPct);

  return { helpful, hindering };
}

/**
 * Resume el bienestar y salud de un año completo o un mes concreto (1..12).
 * Los días se cuentan solo dentro del periodo; los episodios que lo tocan se incluyen enteros,
 * con su duración real, aunque empiecen antes o terminen después.
 */
export function summarizeWellbeingPeriod(
  allLogs: WellbeingLogEntry[],
  trainedDates: ReadonlySet<string>,
  year: number,
  month?: number,
): WellbeingPeriodSummary {
  const yearPrefix = `${year}-`;
  const monthPrefix = month ? `${year}-${String(month).padStart(2, "0")}-` : null;

  const uniqueAllByDate = new Map<string, WellbeingLogEntry>();
  for (const l of allLogs) uniqueAllByDate.set(l.date, l);
  const uniqueAll = [...uniqueAllByDate.values()];

  const periodLogs = uniqueAll.filter((l) =>
    monthPrefix ? l.date.startsWith(monthPrefix) : l.date.startsWith(yearPrefix),
  );

  // Se agrupa sobre todos los registros para no partir los episodios que cruzan de mes o de año.
  const allEpisodes = groupUnwellEpisodes(uniqueAll);
  const episodesTouching = (prefix: string) =>
    allEpisodes.filter((ep) => ep.logs.some((l) => l.date.startsWith(prefix)));
  const periodPrefix = monthPrefix ?? yearPrefix;
  const episodes = episodesTouching(periodPrefix);
  const unwellLogs = periodLogs.filter((l) => isUnwellStatus(l.status));
  const goodDays = periodLogs.filter((l) => WELLBEING_STATUSES[l.status].isPositive).length;
  const lowEnergyDays = periodLogs.filter((l) => l.status === "low_energy").length;

  const energyValues = periodLogs.map((l) => l.energy).filter((e): e is number => e !== null);
  const avgEnergy =
    energyValues.length > 0
      ? Math.round((energyValues.reduce((a, x) => a + x, 0) / energyValues.length) * 10) / 10
      : null;

  const tagDays = new Map<WellbeingTag, number>();
  const tagEpisodes = new Map<WellbeingTag, number>();
  for (const l of unwellLogs) {
    const primary = wellbeingPrimarySymptom(l);
    tagDays.set(primary, (tagDays.get(primary) ?? 0) + 1);
  }
  for (const ep of episodes) {
    // Un episodio cuenta una vez para cada síntoma principal que tuvo algún día del periodo.
    const epTags = new Set(
      ep.logs.filter((l) => l.date.startsWith(periodPrefix)).map(wellbeingPrimarySymptom),
    );
    for (const tag of epTags) tagEpisodes.set(tag, (tagEpisodes.get(tag) ?? 0) + 1);
  }

  const byIllnessTag: IllnessTagBreakdown[] = [...tagDays.entries()]
    .map(([tag, days]) => {
      const meta = WELLBEING_TAGS[tag];
      return {
        tag,
        label: meta.label,
        emoji: meta.emoji,
        days,
        episodes: tagEpisodes.get(tag) ?? 0,
      };
    })
    .sort((a, b) => b.days - a.days || b.episodes - a.episodes);

  const yearLogs = uniqueAll.filter((l) => l.date.startsWith(yearPrefix));
  const byMonth: MonthlyWellbeingBucket[] = MONTHS.map((name, idx) => {
    const m = idx + 1;
    const prefix = `${year}-${String(m).padStart(2, "0")}-`;
    const mLogs = yearLogs.filter((l) => l.date.startsWith(prefix));
    const mEnergies = mLogs.map((l) => l.energy).filter((e): e is number => e !== null);
    return {
      month: m,
      label: name,
      shortLabel: name.slice(0, 3),
      loggedDays: mLogs.length,
      goodDays: mLogs.filter((l) => WELLBEING_STATUSES[l.status].isPositive).length,
      unwellDays: mLogs.filter((l) => isUnwellStatus(l.status)).length,
      episodes: episodesTouching(prefix).length,
      avgEnergy:
        mEnergies.length > 0
          ? Math.round((mEnergies.reduce((a, x) => a + x, 0) / mEnergies.length) * 10) / 10
          : null,
    };
  });

  const { helpful: helpfulFactors, hindering: hinderingFactors } = computeFactorInsights(
    periodLogs,
    trainedDates,
  );

  const totalLoggedDays = periodLogs.length;
  const unwellDays = unwellLogs.length;
  const episodeCount = episodes.length;
  const longestEpisodeDays = episodes.reduce((max, ep) => Math.max(max, ep.dayCount), 0);
  const avgEpisodeDays =
    episodeCount > 0
      ? Math.round((episodes.reduce((a, ep) => a + ep.dayCount, 0) / episodeCount) * 10) / 10
      : 0;

  return {
    year,
    ...(month ? { month } : {}),
    totalLoggedDays,
    goodDays,
    goodPct: totalLoggedDays > 0 ? Math.round((goodDays / totalLoggedDays) * 100) : null,
    lowEnergyDays,
    unwellDays,
    episodeCount,
    longestEpisodeDays,
    avgEpisodeDays,
    avgEnergy,
    byIllnessTag,
    byMonth,
    helpfulFactors,
    hinderingFactors,
    episodes,
  };
}
