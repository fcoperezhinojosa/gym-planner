/**
 * Estimación de kcal con MET (Compendium of Physical Activities).
 * kcal = MET × peso_kg × horas. Son estimaciones, no medidas.
 */

import { own } from "./parse";

export type Intensity = "light" | "moderate" | "vigorous";

export const INTENSITIES: Record<Intensity, string> = {
  light: "Suave",
  moderate: "Moderada",
  vigorous: "Intensa",
};

export const ACTIVITY_TYPES: Record<string, { label: string; emoji: string; met: Record<Intensity, number> }> = {
  gym: { label: "Gimnasio", emoji: "🏋️", met: { light: 3.5, moderate: 5, vigorous: 6 } },
  padel: { label: "Pádel", emoji: "🎾", met: { light: 5, moderate: 6.5, vigorous: 8 } },
  running: { label: "Correr", emoji: "🏃", met: { light: 7, moderate: 9.8, vigorous: 11.5 } },
  cycling: { label: "Bici", emoji: "🚴", met: { light: 5.8, moderate: 7.5, vigorous: 10 } },
  swimming: { label: "Natación", emoji: "🏊", met: { light: 5.8, moderate: 8, vigorous: 9.8 } },
  walking: { label: "Caminar", emoji: "🚶", met: { light: 2.8, moderate: 3.5, vigorous: 5 } },
  football: { label: "Fútbol", emoji: "⚽", met: { light: 5, moderate: 7, vigorous: 10 } },
  elliptical: { label: "Elíptica", emoji: "🏃", met: { light: 4.9, moderate: 6, vigorous: 8 } },
  rowing: { label: "Remo (máquina)", emoji: "🚣", met: { light: 4.8, moderate: 7, vigorous: 8.5 } },
  yoga: { label: "Yoga / movilidad", emoji: "🧘", met: { light: 2, moderate: 2.5, vigorous: 4 } },
  other: { label: "Otra", emoji: "✨", met: { light: 3.5, moderate: 5, vigorous: 7 } },
};

/** Tipos de actividad mostrados al preguntar por el cardio tras una sesión de gimnasio. */
export const CARDIO_TYPES = ["running", "cycling", "elliptical", "walking", "rowing", "swimming", "other"] as const;

export function metFor(type: string, intensity: Intensity): number {
  return (own(ACTIVITY_TYPES, type) ?? ACTIVITY_TYPES.other).met[intensity] ?? 5;
}

export function estimateKcal(met: number, bodyWeightKg: number, durationMin: number): number {
  if (!(met > 0) || !(bodyWeightKg > 0) || !(durationMin > 0)) return 0;
  return Math.round(met * bodyWeightKg * (durationMin / 60));
}

/** Velocidad orientativa al caminar (km/h) según intensidad. */
export const WALKING_SPEED_KMH: Record<Intensity, number> = {
  light: 4,
  moderate: 5,
  vigorous: 6.4,
};

/** Zancada media en metros (~41,5 % de la altura, o 0,75 m si no se conoce). */
export function strideLengthMeters(heightCm?: number | null): number {
  if (heightCm && heightCm > 0) return (heightCm * 0.415) / 100;
  return 0.75;
}

export function stepsToKm(steps: number, heightCm?: number | null): number {
  if (!(steps > 0)) return 0;
  return (steps * strideLengthMeters(heightCm)) / 1000;
}

export function walkingDurationMin(km: number, intensity: Intensity): number {
  if (!(km > 0)) return 0;
  const speed = WALKING_SPEED_KMH[intensity] ?? WALKING_SPEED_KMH.moderate;
  return Math.max(1, Math.round((km / speed) * 60));
}

export function estimateWalkingKcalFromKm(km: number, bodyWeightKg: number, intensity: Intensity): number {
  if (!(km > 0) || !(bodyWeightKg > 0)) return 0;
  const speed = WALKING_SPEED_KMH[intensity] ?? WALKING_SPEED_KMH.moderate;
  return Math.round(metFor("walking", intensity) * bodyWeightKg * (km / speed));
}

export function activityLabel(type: string | null | undefined) {
  if (!type) return "Actividad";
  return own(ACTIVITY_TYPES, type)?.label ?? type;
}
export function activityEmoji(type: string | null | undefined) {
  return own(ACTIVITY_TYPES, type)?.emoji || "✨";
}

export function isIntensity(v: unknown): v is Intensity {
  return v === "light" || v === "moderate" || v === "vigorous";
}
