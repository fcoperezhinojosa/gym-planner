import { GOAL_OPTIONS, isGoalType, type GoalType } from "./goals";
import { ACTIVITY_TYPES } from "./kcal";
import { own } from "./parse";

export type ExperienceLevel = "beginner" | "intermediate" | "advanced";

export const EXPERIENCE_OPTIONS: Record<
  ExperienceLevel,
  { label: string; emoji: string; sub: string; desc: string }
> = {
  beginner: {
    label: "Principiante",
    emoji: "🌱",
    sub: "< 6 meses",
    desc: "Empezando o retomando. Movimientos guiados y volumen progresivo.",
  },
  intermediate: {
    label: "Intermedio",
    emoji: "🏃",
    sub: "6 meses – 2 años",
    desc: "Dominas la técnica básica y buscas progresión constante.",
  },
  advanced: {
    label: "Avanzado",
    emoji: "🔥",
    sub: "+2 años",
    desc: "Entrenas con regularidad y toleras mayor volumen semanal.",
  },
};

export function isExperienceLevel(v: unknown): v is ExperienceLevel {
  return v === "beginner" || v === "intermediate" || v === "advanced";
}

export const ONBOARDING_GOAL_CARDS: {
  id: GoalType;
  label: string;
  emoji: string;
  desc: string;
}[] = [
  {
    id: "fat_loss",
    label: "Perder grasa",
    emoji: "🔥",
    desc: "Bajar peso manteniendo tu músculo y energía",
  },
  {
    id: "muscle_gain",
    label: "Ganar volumen",
    emoji: "💪",
    desc: "Hipertrofia limpia y ganancia de masa muscular",
  },
  {
    id: "recomp",
    label: "Tonificar y marcar",
    emoji: "⚖️",
    desc: "Reducir grasa poco a poco mientras ganas definición",
  },
  {
    id: "strength",
    label: "Ganar fuerza",
    emoji: "🏋️",
    desc: "Subir cargas en ejercicios básicos con buena técnica",
  },
  {
    id: "maintenance",
    label: "Salud y constancia",
    emoji: "❤️",
    desc: "Mantenerte fuerte, activo y en forma sin extremos",
  },
];

export const ONBOARDING_EXTRA_ACTIVITIES = [
  { id: "running", label: "Correr", emoji: "🏃" },
  { id: "walking", label: "Caminar", emoji: "🚶" },
  { id: "padel", label: "Pádel", emoji: "🎾" },
  { id: "cycling", label: "Bici", emoji: "🚴" },
  { id: "swimming", label: "Natación", emoji: "🏊" },
  { id: "football", label: "Fútbol", emoji: "⚽" },
  { id: "elliptical", label: "Elíptica", emoji: "🔥" },
] as const;

export const DEFAULT_GYM_WEEKDAYS: Record<number, number[]> = {
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
};

export function defaultWeekdaysForGymDays(days: number): number[] {
  const clamped = Math.min(6, Math.max(2, Math.round(days)));
  return [...(DEFAULT_GYM_WEEKDAYS[clamped] ?? DEFAULT_GYM_WEEKDAYS[3])];
}

export function normalizeSelectedWeekdays(days: number, weekdays?: number[] | null): number[] {
  const count = Math.min(6, Math.max(2, Math.round(days)));
  if (!Array.isArray(weekdays)) return defaultWeekdaysForGymDays(count);
  const valid = [...new Set(weekdays.map((n) => Math.round(Number(n))).filter((n) => n >= 1 && n <= 7))].sort(
    (a, b) => a - b,
  );
  if (valid.length === count) return valid;
  return defaultWeekdaysForGymDays(count);
}

type ExerciseRole = "primary" | "secondary" | "accessory" | "core";

interface BlueprintExercise {
  exerciseId: string;
  labelEs: string;
  role: ExerciseRole;
  /** Sustituto más accesible para principiantes (p. ej. jalón en vez de dominadas). */
  beginnerSwap?: { exerciseId: string; labelEs: string };
  /** Solo incluir a partir de cierto nivel para controlar duración y fatiga. */
  minLevel?: ExperienceLevel;
}

interface BlueprintRoutine {
  key: string;
  name: string;
  color: string;
  focus: string;
  exercises: BlueprintExercise[];
}

export interface SplitBlueprint {
  id:
    | "fullbody_2d"
    | "fullbody_3d"
    | "upper_lower_fb_3d"
    | "upper_lower_4d"
    | "ppl_ul_5d"
    | "ppl_6d";
  title: string;
  summary: string;
  routines: BlueprintRoutine[];
}

const COLORS = {
  orange: "#f97316",
  blue: "#3b82f6",
  emerald: "#10b981",
  violet: "#8b5cf6",
  rose: "#f43f5e",
  amber: "#f59e0b",
} as const;

export const SPLIT_BLUEPRINTS: Record<SplitBlueprint["id"], SplitBlueprint> = {
  fullbody_2d: {
    id: "fullbody_2d",
    title: "Full Body 2 días",
    summary: "Dos sesiones completas y equilibradas para trabajar todo el cuerpo cada semana.",
    routines: [
      {
        key: "fb_a",
        name: "Full Body A",
        color: COLORS.orange,
        focus: "Cuádriceps, empuje y espalda",
        exercises: [
          {
            exerciseId: "Barbell_Squat",
            labelEs: "Sentadilla con barra",
            role: "primary",
            beginnerSwap: { exerciseId: "Leg_Press", labelEs: "Prensa de piernas" },
          },
          {
            exerciseId: "Barbell_Bench_Press_-_Medium_Grip",
            labelEs: "Press de banca con barra",
            role: "primary",
            beginnerSwap: { exerciseId: "Machine_Bench_Press", labelEs: "Press de banca en máquina" },
          },
          { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho", role: "secondary" },
          { exerciseId: "Dumbbell_Shoulder_Press", labelEs: "Press de hombros con mancuernas", role: "secondary" },
          { exerciseId: "Lying_Leg_Curls", labelEs: "Curl femoral tumbado", role: "accessory" },
          { exerciseId: "Plank", labelEs: "Plancha", role: "core", minLevel: "intermediate" },
        ],
      },
      {
        key: "fb_b",
        name: "Full Body B",
        color: COLORS.blue,
        focus: "Cadena posterior, remo y tren superior",
        exercises: [
          { exerciseId: "Romanian_Deadlift", labelEs: "Peso muerto rumano", role: "primary" },
          { exerciseId: "Incline_Dumbbell_Press", labelEs: "Press inclinado con mancuernas", role: "primary" },
          { exerciseId: "Seated_Cable_Rows", labelEs: "Remo sentado en polea", role: "secondary" },
          { exerciseId: "Dumbbell_Lunges", labelEs: "Zancadas con mancuernas", role: "secondary" },
          { exerciseId: "Side_Lateral_Raise", labelEs: "Elevaciones laterales", role: "accessory" },
          { exerciseId: "Cable_Crunch", labelEs: "Crunch en polea", role: "core", minLevel: "intermediate" },
        ],
      },
    ],
  },

  fullbody_3d: {
    id: "fullbody_3d",
    title: "Full Body 3 días",
    summary: "Tres sesiones completas alternando patrones de movimiento para máxima constancia y recuperación.",
    routines: [
      {
        key: "fb3_a",
        name: "Full Body A",
        color: COLORS.orange,
        focus: "Sentadilla, press horizontal y jalón",
        exercises: [
          {
            exerciseId: "Barbell_Squat",
            labelEs: "Sentadilla con barra",
            role: "primary",
            beginnerSwap: { exerciseId: "Goblet_Squat", labelEs: "Sentadilla goblet" },
          },
          {
            exerciseId: "Barbell_Bench_Press_-_Medium_Grip",
            labelEs: "Press de banca con barra",
            role: "primary",
            beginnerSwap: { exerciseId: "Dumbbell_Bench_Press", labelEs: "Press de banca con mancuernas" },
          },
          { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho", role: "secondary" },
          { exerciseId: "Side_Lateral_Raise", labelEs: "Elevaciones laterales", role: "accessory" },
          { exerciseId: "Triceps_Pushdown", labelEs: "Extensión de tríceps en polea", role: "accessory" },
          { exerciseId: "Plank", labelEs: "Plancha", role: "core", minLevel: "intermediate" },
        ],
      },
      {
        key: "fb3_b",
        name: "Full Body B",
        color: COLORS.blue,
        focus: "Bisagra de cadera, hombro y remo",
        exercises: [
          { exerciseId: "Romanian_Deadlift", labelEs: "Peso muerto rumano", role: "primary" },
          { exerciseId: "Dumbbell_Shoulder_Press", labelEs: "Press de hombros con mancuernas", role: "primary" },
          { exerciseId: "Seated_Cable_Rows", labelEs: "Remo sentado en polea", role: "secondary" },
          { exerciseId: "Leg_Extensions", labelEs: "Extensiones de piernas", role: "accessory" },
          { exerciseId: "Dumbbell_Bicep_Curl", labelEs: "Curl de bíceps con mancuernas", role: "accessory" },
          { exerciseId: "Cable_Crunch", labelEs: "Crunch en polea", role: "core", minLevel: "intermediate" },
        ],
      },
      {
        key: "fb3_c",
        name: "Full Body C",
        color: COLORS.emerald,
        focus: "Prensa, inclinado y espalda alta",
        exercises: [
          { exerciseId: "Leg_Press", labelEs: "Prensa de piernas", role: "primary" },
          { exerciseId: "Incline_Dumbbell_Press", labelEs: "Press inclinado con mancuernas", role: "primary" },
          { exerciseId: "One-Arm_Dumbbell_Row", labelEs: "Remo con mancuerna a una mano", role: "secondary" },
          { exerciseId: "Lying_Leg_Curls", labelEs: "Curl femoral tumbado", role: "accessory" },
          { exerciseId: "Face_Pull", labelEs: "Face pull", role: "accessory" },
          { exerciseId: "Standing_Calf_Raises", labelEs: "Elevaciones de gemelos de pie", role: "accessory", minLevel: "intermediate" },
        ],
      },
    ],
  },

  upper_lower_fb_3d: {
    id: "upper_lower_fb_3d",
    title: "Torso / Pierna / Full Body (3 días)",
    summary: "Frecuencia 2 en todos los grupos musculares con más foco en hipertrofia y cargas.",
    routines: [
      {
        key: "ulf_upper",
        name: "Torso",
        color: COLORS.orange,
        focus: "Pecho, espalda, hombros y brazos",
        exercises: [
          { exerciseId: "Barbell_Bench_Press_-_Medium_Grip", labelEs: "Press de banca con barra", role: "primary" },
          { exerciseId: "Bent_Over_Barbell_Row", labelEs: "Remo con barra inclinado", role: "primary" },
          { exerciseId: "Dumbbell_Shoulder_Press", labelEs: "Press de hombros con mancuernas", role: "secondary" },
          { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho", role: "secondary" },
          { exerciseId: "Barbell_Curl", labelEs: "Curl de bíceps con barra", role: "accessory" },
          { exerciseId: "Triceps_Pushdown", labelEs: "Extensión de tríceps en polea", role: "accessory" },
        ],
      },
      {
        key: "ulf_lower",
        name: "Pierna",
        color: COLORS.blue,
        focus: "Cuádriceps, femoral, glúteo y core",
        exercises: [
          { exerciseId: "Barbell_Squat", labelEs: "Sentadilla con barra", role: "primary" },
          { exerciseId: "Romanian_Deadlift", labelEs: "Peso muerto rumano", role: "primary" },
          { exerciseId: "Leg_Press", labelEs: "Prensa de piernas", role: "secondary" },
          { exerciseId: "Lying_Leg_Curls", labelEs: "Curl femoral tumbado", role: "accessory" },
          { exerciseId: "Standing_Calf_Raises", labelEs: "Elevaciones de gemelos de pie", role: "accessory" },
          { exerciseId: "Cable_Crunch", labelEs: "Crunch en polea", role: "core" },
        ],
      },
      {
        key: "ulf_fb",
        name: "Full Body",
        color: COLORS.emerald,
        focus: "Compuestos completos y detalles",
        exercises: [
          { exerciseId: "Incline_Dumbbell_Press", labelEs: "Press inclinado con mancuernas", role: "primary" },
          {
            exerciseId: "Pullups",
            labelEs: "Dominadas",
            role: "primary",
            beginnerSwap: { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho" },
          },
          { exerciseId: "Barbell_Hip_Thrust", labelEs: "Hip thrust con barra", role: "secondary" },
          { exerciseId: "Dumbbell_Lunges", labelEs: "Zancadas con mancuernas", role: "secondary" },
          { exerciseId: "Side_Lateral_Raise", labelEs: "Elevaciones laterales", role: "accessory" },
          { exerciseId: "Face_Pull", labelEs: "Face pull", role: "accessory" },
        ],
      },
    ],
  },

  upper_lower_4d: {
    id: "upper_lower_4d",
    title: "Torso / Pierna (4 días)",
    summary: "El reparto más equilibrado para 4 días: frecuencia 2 real con buen descanso entre sesiones.",
    routines: [
      {
        key: "ul_u1",
        name: "Torso A",
        color: COLORS.orange,
        focus: "Empuje horizontal y tracción vertical",
        exercises: [
          {
            exerciseId: "Barbell_Bench_Press_-_Medium_Grip",
            labelEs: "Press de banca con barra",
            role: "primary",
            beginnerSwap: { exerciseId: "Dumbbell_Bench_Press", labelEs: "Press de banca con mancuernas" },
          },
          { exerciseId: "Bent_Over_Barbell_Row", labelEs: "Remo con barra inclinado", role: "primary", beginnerSwap: { exerciseId: "Seated_Cable_Rows", labelEs: "Remo sentado en polea" } },
          { exerciseId: "Dumbbell_Shoulder_Press", labelEs: "Press de hombros con mancuernas", role: "secondary" },
          { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho", role: "secondary" },
          { exerciseId: "Triceps_Pushdown", labelEs: "Extensión de tríceps en polea", role: "accessory" },
          { exerciseId: "Dumbbell_Bicep_Curl", labelEs: "Curl de bíceps con mancuernas", role: "accessory", minLevel: "intermediate" },
        ],
      },
      {
        key: "ul_l1",
        name: "Pierna A",
        color: COLORS.blue,
        focus: "Énfasis cuádriceps y core",
        exercises: [
          {
            exerciseId: "Barbell_Squat",
            labelEs: "Sentadilla con barra",
            role: "primary",
            beginnerSwap: { exerciseId: "Goblet_Squat", labelEs: "Sentadilla goblet" },
          },
          { exerciseId: "Romanian_Deadlift", labelEs: "Peso muerto rumano", role: "primary" },
          { exerciseId: "Leg_Press", labelEs: "Prensa de piernas", role: "secondary" },
          { exerciseId: "Lying_Leg_Curls", labelEs: "Curl femoral tumbado", role: "accessory" },
          { exerciseId: "Standing_Calf_Raises", labelEs: "Elevaciones de gemelos de pie", role: "accessory" },
          { exerciseId: "Plank", labelEs: "Plancha", role: "core", minLevel: "intermediate" },
        ],
      },
      {
        key: "ul_u2",
        name: "Torso B",
        color: COLORS.violet,
        focus: "Press inclinado, tracción y deltoides",
        exercises: [
          { exerciseId: "Incline_Dumbbell_Press", labelEs: "Press inclinado con mancuernas", role: "primary" },
          {
            exerciseId: "Pullups",
            labelEs: "Dominadas",
            role: "primary",
            beginnerSwap: { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho" },
          },
          { exerciseId: "Seated_Cable_Rows", labelEs: "Remo sentado en polea", role: "secondary" },
          { exerciseId: "Side_Lateral_Raise", labelEs: "Elevaciones laterales", role: "secondary" },
          { exerciseId: "Face_Pull", labelEs: "Face pull", role: "accessory" },
          { exerciseId: "Hammer_Curls", labelEs: "Curl martillo", role: "accessory", minLevel: "intermediate" },
        ],
      },
      {
        key: "ul_l2",
        name: "Pierna B",
        color: COLORS.emerald,
        focus: "Énfasis cadena posterior y glúteo",
        exercises: [
          {
            exerciseId: "Barbell_Deadlift",
            labelEs: "Peso muerto con barra",
            role: "primary",
            beginnerSwap: { exerciseId: "Barbell_Hip_Thrust", labelEs: "Hip thrust con barra" },
          },
          { exerciseId: "Dumbbell_Lunges", labelEs: "Zancadas con mancuernas", role: "secondary" },
          { exerciseId: "Leg_Extensions", labelEs: "Extensiones de piernas", role: "secondary" },
          { exerciseId: "Seated_Leg_Curl", labelEs: "Curl femoral sentado", role: "accessory" },
          { exerciseId: "Barbell_Hip_Thrust", labelEs: "Hip thrust con barra", role: "accessory", minLevel: "intermediate" },
          { exerciseId: "Cable_Crunch", labelEs: "Crunch en polea", role: "core" },
        ],
      },
    ],
  },

  ppl_ul_5d: {
    id: "ppl_ul_5d",
    title: "Push / Pull / Legs + Torso / Pierna (5 días)",
    summary: "Alto volumen bien repartido en 5 días con frecuencia 2 completa.",
    routines: [
      {
        key: "pplul_push",
        name: "Empuje (Push)",
        color: COLORS.orange,
        focus: "Pecho, hombro y tríceps",
        exercises: [
          { exerciseId: "Barbell_Bench_Press_-_Medium_Grip", labelEs: "Press de banca con barra", role: "primary" },
          { exerciseId: "Incline_Dumbbell_Press", labelEs: "Press inclinado con mancuernas", role: "secondary" },
          { exerciseId: "Dumbbell_Shoulder_Press", labelEs: "Press de hombros con mancuernas", role: "secondary" },
          { exerciseId: "Side_Lateral_Raise", labelEs: "Elevaciones laterales", role: "accessory" },
          { exerciseId: "Cable_Crossover", labelEs: "Cruce de poleas", role: "accessory", minLevel: "intermediate" },
          { exerciseId: "Triceps_Pushdown", labelEs: "Extensión de tríceps en polea", role: "accessory" },
        ],
      },
      {
        key: "pplul_pull",
        name: "Tirón (Pull)",
        color: COLORS.blue,
        focus: "Espalda, deltoides posterior y bíceps",
        exercises: [
          {
            exerciseId: "Pullups",
            labelEs: "Dominadas",
            role: "primary",
            beginnerSwap: { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho" },
          },
          { exerciseId: "Bent_Over_Barbell_Row", labelEs: "Remo con barra inclinado", role: "primary" },
          { exerciseId: "Seated_Cable_Rows", labelEs: "Remo sentado en polea", role: "secondary" },
          { exerciseId: "Face_Pull", labelEs: "Face pull", role: "accessory" },
          { exerciseId: "Barbell_Curl", labelEs: "Curl de bíceps con barra", role: "accessory" },
          { exerciseId: "Hammer_Curls", labelEs: "Curl martillo", role: "accessory", minLevel: "intermediate" },
        ],
      },
      {
        key: "pplul_legs1",
        name: "Pierna A",
        color: COLORS.emerald,
        focus: "Cuádriceps, femoral y gemelo",
        exercises: [
          { exerciseId: "Barbell_Squat", labelEs: "Sentadilla con barra", role: "primary", beginnerSwap: { exerciseId: "Leg_Press", labelEs: "Prensa de piernas" } },
          { exerciseId: "Romanian_Deadlift", labelEs: "Peso muerto rumano", role: "primary" },
          { exerciseId: "Leg_Extensions", labelEs: "Extensiones de piernas", role: "secondary" },
          { exerciseId: "Lying_Leg_Curls", labelEs: "Curl femoral tumbado", role: "accessory" },
          { exerciseId: "Standing_Calf_Raises", labelEs: "Elevaciones de gemelos de pie", role: "accessory" },
          { exerciseId: "Cable_Crunch", labelEs: "Crunch en polea", role: "core", minLevel: "intermediate" },
        ],
      },
      {
        key: "pplul_upper",
        name: "Torso completo",
        color: COLORS.violet,
        focus: "Segundo estímulo de pecho, espalda y brazos",
        exercises: [
          { exerciseId: "Dumbbell_Bench_Press", labelEs: "Press de banca con mancuernas", role: "primary" },
          { exerciseId: "One-Arm_Dumbbell_Row", labelEs: "Remo con mancuerna a una mano", role: "primary" },
          { exerciseId: "Standing_Military_Press", labelEs: "Press militar de pie", role: "secondary" },
          { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho", role: "secondary" },
          { exerciseId: "EZ-Bar_Skullcrusher", labelEs: "Rompecráneos con barra Z", role: "accessory" },
          { exerciseId: "Dumbbell_Bicep_Curl", labelEs: "Curl de bíceps con mancuernas", role: "accessory", minLevel: "intermediate" },
        ],
      },
      {
        key: "pplul_legs2",
        name: "Pierna B",
        color: COLORS.rose,
        focus: "Glúteo, femoral y trabajo unilateral",
        exercises: [
          { exerciseId: "Barbell_Hip_Thrust", labelEs: "Hip thrust con barra", role: "primary" },
          { exerciseId: "Leg_Press", labelEs: "Prensa de piernas", role: "primary" },
          { exerciseId: "Dumbbell_Lunges", labelEs: "Zancadas con mancuernas", role: "secondary" },
          { exerciseId: "Seated_Leg_Curl", labelEs: "Curl femoral sentado", role: "accessory" },
          { exerciseId: "Standing_Calf_Raises", labelEs: "Elevaciones de gemelos de pie", role: "accessory" },
          { exerciseId: "Hanging_Leg_Raise", labelEs: "Elevación de piernas colgado", role: "core", beginnerSwap: { exerciseId: "Plank", labelEs: "Plancha" } },
        ],
      },
    ],
  },

  ppl_6d: {
    id: "ppl_6d",
    title: "Push / Pull / Legs × 2 (6 días)",
    summary: "Frecuencia 2 de alto rendimiento separando empuje, tirón y pierna con variantes A y B.",
    routines: [
      {
        key: "ppl6_push1",
        name: "Empuje A",
        color: COLORS.orange,
        focus: "Fuerza de pecho y deltoides",
        exercises: [
          { exerciseId: "Barbell_Bench_Press_-_Medium_Grip", labelEs: "Press de banca con barra", role: "primary" },
          { exerciseId: "Standing_Military_Press", labelEs: "Press militar de pie", role: "primary" },
          { exerciseId: "Incline_Dumbbell_Press", labelEs: "Press inclinado con mancuernas", role: "secondary" },
          { exerciseId: "Side_Lateral_Raise", labelEs: "Elevaciones laterales", role: "accessory" },
          { exerciseId: "Triceps_Pushdown", labelEs: "Extensión de tríceps en polea", role: "accessory" },
        ],
      },
      {
        key: "ppl6_pull1",
        name: "Tirón A",
        color: COLORS.blue,
        focus: "Espalda alta y bíceps",
        exercises: [
          { exerciseId: "Bent_Over_Barbell_Row", labelEs: "Remo con barra inclinado", role: "primary" },
          { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho", role: "primary" },
          { exerciseId: "One-Arm_Dumbbell_Row", labelEs: "Remo con mancuerna a una mano", role: "secondary" },
          { exerciseId: "Face_Pull", labelEs: "Face pull", role: "accessory" },
          { exerciseId: "Barbell_Curl", labelEs: "Curl de bíceps con barra", role: "accessory" },
        ],
      },
      {
        key: "ppl6_legs1",
        name: "Pierna A",
        color: COLORS.emerald,
        focus: "Cuádriceps y core",
        exercises: [
          { exerciseId: "Barbell_Squat", labelEs: "Sentadilla con barra", role: "primary", beginnerSwap: { exerciseId: "Goblet_Squat", labelEs: "Sentadilla goblet" } },
          { exerciseId: "Leg_Press", labelEs: "Prensa de piernas", role: "secondary" },
          { exerciseId: "Leg_Extensions", labelEs: "Extensiones de piernas", role: "secondary" },
          { exerciseId: "Lying_Leg_Curls", labelEs: "Curl femoral tumbado", role: "accessory" },
          { exerciseId: "Standing_Calf_Raises", labelEs: "Elevaciones de gemelos de pie", role: "accessory" },
          { exerciseId: "Cable_Crunch", labelEs: "Crunch en polea", role: "core" },
        ],
      },
      {
        key: "ppl6_push2",
        name: "Empuje B",
        color: COLORS.amber,
        focus: "Hipertrofia de pecho, hombro y tríceps",
        exercises: [
          { exerciseId: "Incline_Dumbbell_Press", labelEs: "Press inclinado con mancuernas", role: "primary" },
          { exerciseId: "Dumbbell_Shoulder_Press", labelEs: "Press de hombros con mancuernas", role: "primary" },
          { exerciseId: "Dips_-_Chest_Version", labelEs: "Fondos, versión pecho", role: "secondary", beginnerSwap: { exerciseId: "Machine_Bench_Press", labelEs: "Press de banca en máquina" } },
          { exerciseId: "Cable_Crossover", labelEs: "Cruce de poleas", role: "accessory" },
          { exerciseId: "EZ-Bar_Skullcrusher", labelEs: "Rompecráneos con barra Z", role: "accessory" },
        ],
      },
      {
        key: "ppl6_pull2",
        name: "Tirón B",
        color: COLORS.violet,
        focus: "Amplitud dorsal y brazos",
        exercises: [
          { exerciseId: "Pullups", labelEs: "Dominadas", role: "primary", beginnerSwap: { exerciseId: "Wide-Grip_Lat_Pulldown", labelEs: "Jalón al pecho agarre ancho" } },
          { exerciseId: "Seated_Cable_Rows", labelEs: "Remo sentado en polea", role: "primary" },
          { exerciseId: "Reverse_Flyes", labelEs: "Aperturas inversas", role: "secondary" },
          { exerciseId: "Dumbbell_Bicep_Curl", labelEs: "Curl de bíceps con mancuernas", role: "accessory" },
          { exerciseId: "Hammer_Curls", labelEs: "Curl martillo", role: "accessory" },
        ],
      },
      {
        key: "ppl6_legs2",
        name: "Pierna B",
        color: COLORS.rose,
        focus: "Cadena posterior y glúteo",
        exercises: [
          { exerciseId: "Romanian_Deadlift", labelEs: "Peso muerto rumano", role: "primary" },
          { exerciseId: "Barbell_Hip_Thrust", labelEs: "Hip thrust con barra", role: "primary" },
          { exerciseId: "Dumbbell_Lunges", labelEs: "Zancadas con mancuernas", role: "secondary" },
          { exerciseId: "Seated_Leg_Curl", labelEs: "Curl femoral sentado", role: "accessory" },
          { exerciseId: "Standing_Calf_Raises", labelEs: "Elevaciones de gemelos de pie", role: "accessory" },
          { exerciseId: "Plank", labelEs: "Plancha", role: "core" },
        ],
      },
    ],
  },
};

const LEVEL_RANK: Record<ExperienceLevel, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
};

export interface GeneratedExercisePlan {
  exerciseId: string;
  labelEs: string;
  sets: number;
  reps: number;
  restSeconds: number;
}

export interface GeneratedRoutinePlan {
  key: string;
  name: string;
  color: string;
  focus: string;
  exercises: GeneratedExercisePlan[];
}

export interface GeneratedWeekdaySlot {
  weekday: number; // 1=Lun..7=Dom
  kind: "workout" | "activity" | "rest";
  routineIndex: number | null;
  activityType: string | null;
  extraActivities: string[];
  label: string | null;
}

export interface GeneratedOnboardingPlan {
  templateKey: string;
  blueprintId: SplitBlueprint["id"];
  planName: string;
  headline: string;
  summary: string;
  goalType: GoalType;
  experienceLevel: ExperienceLevel;
  gymDaysPerWeek: number;
  selectedWeekdays: number[];
  extraActivityDaysPerWeek: number;
  extraActivityType: string | null;
  targetCardioMinPerWeek: number;
  defaultRestSeconds: number;
  routines: GeneratedRoutinePlan[];
  weekSchedule: GeneratedWeekdaySlot[];
}

export interface OnboardingPlanInput {
  goalType: GoalType;
  experienceLevel: ExperienceLevel;
  gymDaysPerWeek: number;
  selectedWeekdays?: number[] | null;
  extraActivityDaysPerWeek?: number;
  extraActivityType?: string | null;
}

export function selectBlueprint(
  gymDaysPerWeek: number,
  goalType: GoalType,
  experienceLevel: ExperienceLevel,
): SplitBlueprint {
  const days = Math.min(6, Math.max(2, Math.round(gymDaysPerWeek)));
  if (days <= 2) return SPLIT_BLUEPRINTS.fullbody_2d;
  if (days === 3) {
    const prefersFullBody =
      experienceLevel === "beginner" ||
      goalType === "fat_loss" ||
      goalType === "maintenance" ||
      goalType === "endurance";
    return prefersFullBody ? SPLIT_BLUEPRINTS.fullbody_3d : SPLIT_BLUEPRINTS.upper_lower_fb_3d;
  }
  if (days === 4) return SPLIT_BLUEPRINTS.upper_lower_4d;
  if (days === 5) return SPLIT_BLUEPRINTS.ppl_ul_5d;
  return SPLIT_BLUEPRINTS.ppl_6d;
}

function prescriptionFor(
  goalType: GoalType,
  level: ExperienceLevel,
  role: ExerciseRole,
): { sets: number; reps: number; restSeconds: number } {
  const setsByLevel: Record<ExperienceLevel, Record<ExerciseRole, number>> = {
    beginner: { primary: 3, secondary: 3, accessory: 2, core: 2 },
    intermediate: { primary: 4, secondary: 3, accessory: 3, core: 3 },
    advanced: { primary: 4, secondary: 4, accessory: 3, core: 3 },
  };
  const sets = setsByLevel[level][role];

  switch (goalType) {
    case "strength":
      if (role === "primary") return { sets, reps: 5, restSeconds: 180 };
      if (role === "secondary") return { sets, reps: 6, restSeconds: 150 };
      if (role === "accessory") return { sets, reps: 10, restSeconds: 90 };
      return { sets, reps: 12, restSeconds: 60 };
    case "muscle_gain":
      if (role === "primary") return { sets, reps: 8, restSeconds: 120 };
      if (role === "secondary") return { sets, reps: 10, restSeconds: 90 };
      if (role === "accessory") return { sets, reps: 12, restSeconds: 75 };
      return { sets, reps: 15, restSeconds: 60 };
    case "fat_loss":
      if (role === "primary") return { sets, reps: 10, restSeconds: 75 };
      if (role === "secondary") return { sets, reps: 12, restSeconds: 60 };
      if (role === "accessory") return { sets, reps: 15, restSeconds: 45 };
      return { sets, reps: 15, restSeconds: 45 };
    case "recomp":
      if (role === "primary") return { sets, reps: 8, restSeconds: 90 };
      if (role === "secondary") return { sets, reps: 10, restSeconds: 75 };
      if (role === "accessory") return { sets, reps: 12, restSeconds: 60 };
      return { sets, reps: 15, restSeconds: 45 };
    case "maintenance":
    case "endurance":
    default:
      if (role === "primary") return { sets, reps: 10, restSeconds: 75 };
      if (role === "secondary") return { sets, reps: 12, restSeconds: 60 };
      if (role === "accessory") return { sets, reps: 12, restSeconds: 60 };
      return { sets, reps: 15, restSeconds: 45 };
  }
}

function defaultRestForGoal(goalType: GoalType): number {
  switch (goalType) {
    case "strength":
      return 150;
    case "muscle_gain":
      return 90;
    case "recomp":
      return 75;
    case "fat_loss":
    case "maintenance":
    case "endurance":
    default:
      return 60;
  }
}

function cardioMinutesFor(goalType: GoalType, extraDays: number): number {
  const fromExtra = extraDays * 40;
  const baseByGoal: Record<GoalType, number> = {
    fat_loss: 150,
    recomp: 120,
    muscle_gain: 60,
    strength: 60,
    maintenance: 120,
    endurance: 180,
  };
  return Math.max(baseByGoal[goalType], fromExtra);
}

/**
 * Construye de forma determinista el plan completo (rutinas + semana + parámetros nutricionales base)
 * a partir de las respuestas del onboarding. Se usa tanto para previsualizar en cliente como para persistir en BD.
 */
export function buildOnboardingPlan(input: OnboardingPlanInput): GeneratedOnboardingPlan {
  const goalType: GoalType = isGoalType(input.goalType) ? input.goalType : "recomp";
  const experienceLevel: ExperienceLevel = isExperienceLevel(input.experienceLevel)
    ? input.experienceLevel
    : "beginner";
  const gymDaysPerWeek = Math.min(6, Math.max(2, Math.round(input.gymDaysPerWeek || 3)));
  const selectedWeekdays = normalizeSelectedWeekdays(gymDaysPerWeek, input.selectedWeekdays);
  const extraActivityDaysPerWeek = Math.min(4, Math.max(0, Math.round(input.extraActivityDaysPerWeek ?? 0)));
  const cleanExtraType =
    extraActivityDaysPerWeek > 0 &&
    input.extraActivityType &&
    input.extraActivityType !== "gym" &&
    own(ACTIVITY_TYPES, input.extraActivityType)
      ? input.extraActivityType
      : extraActivityDaysPerWeek > 0
        ? "running"
        : null;

  const blueprint = selectBlueprint(gymDaysPerWeek, goalType, experienceLevel);
  const rank = LEVEL_RANK[experienceLevel];

  const routines: GeneratedRoutinePlan[] = blueprint.routines.map((r) => {
    const exercises: GeneratedExercisePlan[] = r.exercises
      .filter((ex) => !ex.minLevel || rank >= LEVEL_RANK[ex.minLevel])
      .map((ex) => {
        const chosen = experienceLevel === "beginner" && ex.beginnerSwap ? ex.beginnerSwap : ex;
        const rx = prescriptionFor(goalType, experienceLevel, ex.role);
        return {
          exerciseId: chosen.exerciseId,
          labelEs: chosen.labelEs,
          sets: rx.sets,
          reps: rx.reps,
          restSeconds: rx.restSeconds,
        };
      });
    return {
      key: r.key,
      name: r.name,
      color: r.color,
      focus: r.focus,
      exercises,
    };
  });

  // 1) Asignar días de gimnasio
  const gymDayToRoutineIdx = new Map<number, number>();
  selectedWeekdays.forEach((wd, idx) => {
    gymDayToRoutineIdx.set(wd, idx % routines.length);
  });

  // 2) Repartir días de actividad extra en días libres primero (evitando domingo si sobran huecos, o repartiendo uniforme)
  const freeDays = [1, 2, 3, 4, 5, 6, 7].filter((wd) => !gymDayToRoutineIdx.has(wd));
  const activityOnlyDays = new Set<number>();
  const extraOnGymDays = new Set<number>();

  if (cleanExtraType && extraActivityDaysPerWeek > 0) {
    let remaining = extraActivityDaysPerWeek;
    // Elegir días libres espaciados
    if (freeDays.length > 0) {
      const step = freeDays.length / Math.min(remaining, freeDays.length);
      for (let i = 0; i < Math.min(remaining, freeDays.length); i++) {
        const pick = freeDays[Math.min(freeDays.length - 1, Math.floor(i * step))];
        if (!activityOnlyDays.has(pick)) {
          activityOnlyDays.add(pick);
        }
      }
      // Si por redondeo faltó alguno, rellenar con los libres restantes
      for (const wd of freeDays) {
        if (activityOnlyDays.size >= Math.min(remaining, freeDays.length)) break;
        activityOnlyDays.add(wd);
      }
      remaining -= activityOnlyDays.size;
    }
    // Si quiere más días de cardio que días libres, añadir como extraActivity a días de gym
    for (let i = 0; i < selectedWeekdays.length && remaining > 0; i++) {
      extraOnGymDays.add(selectedWeekdays[i]);
      remaining--;
    }
  }

  const weekSchedule: GeneratedWeekdaySlot[] = [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
    const routineIndex = gymDayToRoutineIdx.get(weekday);
    if (routineIndex !== undefined) {
      return {
        weekday,
        kind: "workout",
        routineIndex,
        activityType: null,
        extraActivities: extraOnGymDays.has(weekday) && cleanExtraType ? [cleanExtraType] : [],
        label: null,
      };
    }
    if (activityOnlyDays.has(weekday) && cleanExtraType) {
      return {
        weekday,
        kind: "activity",
        routineIndex: null,
        activityType: cleanExtraType,
        extraActivities: [],
        label: null,
      };
    }
    return {
      weekday,
      kind: "rest",
      routineIndex: null,
      activityType: null,
      extraActivities: [],
      label: null,
    };
  });

  const goalMeta = GOAL_OPTIONS[goalType];
  const templateKey = `${blueprint.id}__${goalType}__${experienceLevel}`;

  return {
    templateKey,
    blueprintId: blueprint.id,
    planName: `${blueprint.title} · ${goalMeta.label}`,
    headline: blueprint.title,
    summary: blueprint.summary,
    goalType,
    experienceLevel,
    gymDaysPerWeek,
    selectedWeekdays,
    extraActivityDaysPerWeek,
    extraActivityType: cleanExtraType,
    targetCardioMinPerWeek: cardioMinutesFor(goalType, extraActivityDaysPerWeek),
    defaultRestSeconds: defaultRestForGoal(goalType),
    routines,
    weekSchedule,
  };
}

/** Devuelve todos los exerciseId referenciados por las plantillas (para tests de integridad). */
export function listAllTemplateExerciseIds(): string[] {
  const ids = new Set<string>();
  for (const bp of Object.values(SPLIT_BLUEPRINTS)) {
    for (const r of bp.routines) {
      for (const ex of r.exercises) {
        ids.add(ex.exerciseId);
        if (ex.beginnerSwap) ids.add(ex.beginnerSwap.exerciseId);
      }
    }
  }
  return [...ids];
}
