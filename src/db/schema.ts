import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  bodyWeightKg: real("body_weight_kg").notNull().default(75),
  /** Datos para estimar el metabolismo basal (Mifflin-St Jeor). Opcionales. */
  sex: text("sex"),
  birthYear: integer("birth_year"),
  heightCm: real("height_cm"),
  /** kcal que come habitualmente al día; se usa si un día no tiene registro propio. */
  dailyIntakeKcal: integer("daily_intake_kcal"),
  /** Segundos de descanso por defecto al añadir ejercicios nuevos. */
  defaultRestSeconds: integer("default_rest_seconds").notNull().default(60),
  /** Recordatorio diario (Web Push) al final del día si falta registrar kcal o actividad. */
  reminderEnabled: boolean("reminder_enabled").notNull().default(true),
  /** Hora local (0–23) a la que se envía el recordatorio diario. */
  reminderHour: integer("reminder_hour").notNull().default(21),
  /** Zona horaria IANA del usuario para calcular su hora local. */
  reminderTimeZone: text("reminder_time_zone").notNull().default("Europe/Madrid"),
  /** Última fecha (YYYY-MM-DD en su zona) en que se envió el recordatorio, para evitar duplicados. */
  reminderLastSentDate: date("reminder_last_sent_date"),
  /** Recordatorio motivador antes de empezar la rutina (Web Push / Android nativo). */
  workoutReminderEnabled: boolean("workout_reminder_enabled").notNull().default(false),
  /** Hora local (0–23) del aviso para empezar la rutina. */
  workoutReminderHour: integer("workout_reminder_hour").notNull().default(8),
  /** Minuto local (0 o 30) del aviso para empezar la rutina. */
  workoutReminderMinute: integer("workout_reminder_minute").notNull().default(0),
  /** Estilo de mensajes motivadores: auto | funny | hype | tough */
  workoutReminderTone: text("workout_reminder_tone").notNull().default("auto"),
  /** Última fecha (YYYY-MM-DD en su zona) en que se envió el aviso de rutina. */
  workoutReminderLastSentDate: date("workout_reminder_last_sent_date"),
  /** Índice del último mensaje motivador enviado para evitar repetir dos días seguidos. */
  workoutReminderLastMsgIdx: integer("workout_reminder_last_msg_idx"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Catálogo de ejercicios. Semilla: free-exercise-db (dominio público). */
export const exercises = pgTable(
  "exercises",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    nameEs: text("name_es"),
    primaryMuscle: text("primary_muscle").notNull(),
    secondaryMuscles: text("secondary_muscles").array().notNull().default([]),
    equipment: text("equipment").notNull().default("other"),
    category: text("category").notNull().default("strength"),
    level: text("level"),
    mechanic: text("mechanic"),
    force: text("force"),
    instructions: text("instructions").array().notNull().default([]),
    images: text("images").array().notNull().default([]),
    ownerId: integer("owner_id").references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    index("exercises_muscle_idx").on(t.primaryMuscle),
    index("exercises_equipment_idx").on(t.equipment),
    index("exercises_owner_idx").on(t.ownerId),
  ],
);

/* ───────────── Plantillas ───────────── */

export const routines = pgTable(
  "routines",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("#f97316"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("routines_user_idx").on(t.userId)],
);

export const routineExercises = pgTable(
  "routine_exercises",
  {
    id: serial("id").primaryKey(),
    routineId: integer("routine_id").notNull().references(() => routines.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id").notNull().references(() => exercises.id),
    position: integer("position").notNull(),
    restSeconds: integer("rest_seconds").notNull().default(60),
    notes: text("notes"),
    /** Última vez que se cambiaron a propósito sus pesos o reps. Si es posterior al último entreno, manda la rutina. */
    setsUpdatedAt: timestamp("sets_updated_at", { withTimezone: true }),
  },
  (t) => [index("routine_exercises_routine_idx").on(t.routineId)],
);

export const routineSets = pgTable(
  "routine_sets",
  {
    id: serial("id").primaryKey(),
    routineExerciseId: integer("routine_exercise_id")
      .notNull()
      .references(() => routineExercises.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    reps: integer("reps").notNull().default(10),
    weightKg: real("weight_kg").notNull().default(0),
    type: text("type").notNull().default("normal"),
  },
  (t) => [index("routine_sets_routine_exercise_idx").on(t.routineExerciseId)],
);

/* ───────────── Plan semanal con rotación ───────────── */

export const plans = pgTable(
  "plans",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: date("start_date").notNull(),
    cycleWeeks: integer("cycle_weeks").notNull().default(1),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("plans_user_active_idx").on(t.userId, t.isActive)],
);

/** kind: workout | rest | activity */
export const planDays = pgTable(
  "plan_days",
  {
    id: serial("id").primaryKey(),
    planId: integer("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
    weekIndex: integer("week_index").notNull(),
    weekday: integer("weekday").notNull(),
    kind: text("kind").notNull(),
    routineId: integer("routine_id").references(() => routines.id, { onDelete: "set null" }),
    activityType: text("activity_type"),
    /** Actividades adicionales planificadas ese día (además de la principal). */
    extraActivities: text("extra_activities").array().notNull().default([]),
    label: text("label"),
  },
  (t) => [uniqueIndex("plan_days_cell_idx").on(t.planId, t.weekIndex, t.weekday)],
);

export const calendarOverrides = pgTable(
  "calendar_overrides",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    kind: text("kind").notNull(),
    routineId: integer("routine_id").references(() => routines.id, { onDelete: "set null" }),
    activityType: text("activity_type"),
    extraActivities: text("extra_activities").array().notNull().default([]),
    label: text("label"),
  },
  (t) => [uniqueIndex("calendar_overrides_user_date_idx").on(t.userId, t.date)],
);

/* ───────────── Lo hecho ───────────── */

export const workoutSessions = pgTable(
  "workout_sessions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    routineId: integer("routine_id").references(() => routines.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    date: date("date").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    durationMin: integer("duration_min"),
    intensity: text("intensity").notNull().default("moderate"),
    kcal: integer("kcal"),
    notes: text("notes"),
  },
  (t) => [index("workout_sessions_user_date_idx").on(t.userId, t.date)],
);

export const sessionExercises = pgTable(
  "session_exercises",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id").notNull().references(() => workoutSessions.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id").notNull().references(() => exercises.id),
    position: integer("position").notNull(),
    restSeconds: integer("rest_seconds").notNull().default(60),
    notes: text("notes"),
    /** Sensación / RIR del ejercicio: easy (RIR 3+) | ideal (RIR 1–2) | limit (RIR 0) */
    rirLevel: text("rir_level"),
  },
  (t) => [
    index("session_exercises_session_idx").on(t.sessionId),
    index("session_exercises_exercise_idx").on(t.exerciseId),
  ],
);

export const sessionSets = pgTable(
  "session_sets",
  {
    id: serial("id").primaryKey(),
    sessionExerciseId: integer("session_exercise_id")
      .notNull()
      .references(() => sessionExercises.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    reps: integer("reps").notNull().default(10),
    weightKg: real("weight_kg").notNull().default(0),
    type: text("type").notNull().default("normal"),
    completed: boolean("completed").notNull().default(false),
  },
  (t) => [index("session_sets_session_exercise_idx").on(t.sessionExerciseId)],
);

/** Actividades fuera del gimnasio: pádel, correr, bici… */
export const activities = pgTable(
  "activities",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    type: text("type").notNull(),
    durationMin: integer("duration_min").notNull(),
    intensity: text("intensity").notNull().default("moderate"),
    kcal: integer("kcal").notNull(),
    notes: text("notes"),
  },
  (t) => [index("activities_user_date_idx").on(t.userId, t.date)],
);

/** kcal y macros consumidos por día. Una fila por usuario y fecha. */
export const intakeLogs = pgTable(
  "intake_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    kcal: integer("kcal").notNull(),
    proteinG: real("protein_g"),
    carbsG: real("carbs_g"),
    fatG: real("fat_g"),
    /** manual | meals */
    source: text("source").notNull().default("manual"),
  },
  (t) => [uniqueIndex("intake_logs_user_date_idx").on(t.userId, t.date)],
);

export type MealItemEntry = {
  name: string;
  grams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

/** Registro individual de comidas (por foto con Gemini, texto, favorito o manual). */
export const mealLogs = pgTable(
  "meal_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    loggedAt: timestamp("logged_at", { withTimezone: true }).notNull().defaultNow(),
    /** breakfast | lunch | dinner | snack */
    mealType: text("meal_type").notNull().default("lunch"),
    title: text("title").notNull(),
    kcal: integer("kcal").notNull(),
    proteinG: real("protein_g").notNull().default(0),
    carbsG: real("carbs_g").notNull().default(0),
    fatG: real("fat_g").notNull().default(0),
    fiberG: real("fiber_g"),
    itemsJson: jsonb("items_json").$type<MealItemEntry[]>().notNull().default([]),
    /** photo_ai | text_ai | favorite | manual */
    source: text("source").notNull().default("photo_ai"),
    /** high | medium | low */
    aiConfidence: text("ai_confidence"),
    aiNotes: text("ai_notes"),
    userContext: text("user_context"),
    isFavorite: boolean("is_favorite").notNull().default(false),
  },
  (t) => [
    index("meal_logs_user_date_idx").on(t.userId, t.date),
    index("meal_logs_user_fav_idx").on(t.userId, t.isFavorite),
  ],
);

/* ───────────── Objetivos, Peso e IA (Coach + Gemini) ───────────── */

export const userGoals = pgTable("user_goals", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  /** fat_loss | muscle_gain | recomp | strength | maintenance | endurance */
  goalType: text("goal_type").notNull().default("recomp"),
  targetWeightKg: real("target_weight_kg"),
  /** Variación semanal deseada en kg (ej. -0.4 perder grasa, +0.25 ganar músculo, 0 mantener). */
  weeklyRateKg: real("weekly_rate_kg").notNull().default(0),
  /** auto | manual */
  targetKcalMode: text("target_kcal_mode").notNull().default("auto"),
  targetDailyKcal: integer("target_daily_kcal"),
  targetProteinG: integer("target_protein_g"),
  targetCarbsG: integer("target_carbs_g"),
  targetFatG: integer("target_fat_g"),
  targetCardioMinPerWeek: integer("target_cardio_min_per_week").notNull().default(120),
  contextNotes: text("context_notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const bodyWeightLogs = pgTable(
  "body_weight_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    weightKg: real("weight_kg").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("body_weight_logs_user_date_idx").on(t.userId, t.date)],
);

export const userAiConfigs = pgTable("user_ai_configs", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("gemini"),
  encryptedApiKey: text("encrypted_api_key").notNull(),
  keyVersion: integer("key_version").notNull().default(1),
  keyHint: text("key_hint").notNull(),
  model: text("model").notNull().default("gemini-3.5-flash-lite"),
  visionModel: text("vision_model"),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const coachInsights = pgTable(
  "coach_insights",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** overload | cardio | nutrition | protein | muscle_balance | recovery | plan */
    category: text("category").notNull(),
    /** good | tip | warn */
    severity: text("severity").notNull().default("tip"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    actionType: text("action_type"),
    actionPayloadJson: jsonb("action_payload_json").$type<Record<string, unknown>>(),
    /** active | applied | dismissed */
    status: text("status").notNull().default("active"),
    /** deterministic | ai */
    source: text("source").notNull().default("ai"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("coach_insights_user_status_idx").on(t.userId, t.status)],
);

export const coachConversations = pgTable(
  "coach_conversations",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Consulta al Coach"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("coach_conversations_user_idx").on(t.userId)],
);

export const coachMessages = pgTable(
  "coach_messages",
  {
    id: serial("id").primaryKey(),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => coachConversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    partsJson: jsonb("parts_json").$type<unknown[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("coach_messages_conv_idx").on(t.conversationId)],
);

/* ───────────── Acceso para IAs / integraciones ───────────── */

/** Tokens personales de API. Solo se guarda el hash SHA-256. scope: read | edit */
export const apiTokens = pgTable(
  "api_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    scope: text("scope").notNull().default("edit"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("api_tokens_user_idx").on(t.userId)],
);

/* ───────────── Notificaciones Web Push ───────────── */

/** Suscripciones Web Push por dispositivo del usuario. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

/* ───────────── Onboarding y analítica de producto ───────────── */

export const userOnboarding = pgTable(
  "user_onboarding",
  {
    userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    /** completed | skipped | legacy */
    status: text("status").notNull().default("completed"),
    /** fat_loss | recomp | muscle_gain | strength | maintenance | endurance */
    goalType: text("goal_type").notNull().default("recomp"),
    /** beginner | intermediate | advanced */
    experienceLevel: text("experience_level").notNull().default("beginner"),
    gymDaysPerWeek: integer("gym_days_per_week").notNull().default(3),
    /** Días de la semana ISO (1=Lun..7=Dom) elegidos para gimnasio. */
    selectedWeekdays: integer("selected_weekdays").array().notNull().default([]),
    extraActivityDaysPerWeek: integer("extra_activity_days_per_week").notNull().default(0),
    extraActivityType: text("extra_activity_type"),
    assignedTemplateKey: text("assigned_template_key"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    durationSec: integer("duration_sec"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("user_onboarding_status_idx").on(t.status),
    index("user_onboarding_template_idx").on(t.assignedTemplateKey),
  ],
);

export const productEvents = pgTable(
  "product_events",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    event: text("event").notNull(),
    propsJson: jsonb("props_json").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("product_events_event_created_idx").on(t.event, t.createdAt),
    index("product_events_user_event_idx").on(t.userId, t.event),
    index("product_events_created_idx").on(t.createdAt),
  ],
);

/* ───────────── Bienestar diario y salud ───────────── */

/** Registro diario de bienestar, energía, hábitos y enfermedad (una fila por usuario y fecha). */
export const wellbeingLogs = pgTable(
  "wellbeing_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    /** great | good | okay | low_energy | sick | injured */
    status: text("status").notNull().default("good"),
    /** 1..5 (opcional) */
    energy: integer("energy"),
    /** Etiquetas positivas (hábitos) y negativas (síntomas/factores). */
    tags: text("tags").array().notNull().default([]),
    /** mild | moderate | severe (solo relevante cuando status es sick | injured) */
    severity: text("severity"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("wellbeing_logs_user_date_idx").on(t.userId, t.date)],
);

/* ───────────── Historial biométrico, analíticas y protocolos ───────────── */

/** Lecturas de báscula inteligente / composición corporal (una fila por usuario y fecha). */
export const bodyCompositionLogs = pgTable(
  "body_composition_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    weightKg: real("weight_kg"),
    bodyFatPct: real("body_fat_pct"),
    muscleMassKg: real("muscle_mass_kg"),
    musclePct: real("muscle_pct"),
    bodyWaterPct: real("body_water_pct"),
    visceralFat: real("visceral_fat"),
    boneMassKg: real("bone_mass_kg"),
    bmrKcal: integer("bmr_kcal"),
    metabolicAge: integer("metabolic_age"),
    bmi: real("bmi"),
    proteinPct: real("protein_pct"),
    subcutaneousFatPct: real("subcutaneous_fat_pct"),
    extraMetricsJson: jsonb("extra_metrics_json").$type<Record<string, number | string>>().notNull().default({}),
    /** manual | ai_photo | ai_text */
    source: text("source").notNull().default("manual"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("body_composition_logs_user_date_idx").on(t.userId, t.date)],
);

export type LabMarkerStatus = "low" | "normal" | "high" | "unknown";

export type LabMarkerEntry = {
  name: string;
  value: number;
  unit: string;
  refMin?: number | null;
  refMax?: number | null;
  refText?: string | null;
  status: LabMarkerStatus;
  category?: string | null;
};

/** Analíticas de sangre o médicas con marcadores estructurados. */
export const labResults = pgTable(
  "lab_results",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    title: text("title").notNull(),
    labName: text("lab_name"),
    markersJson: jsonb("markers_json").$type<LabMarkerEntry[]>().notNull().default([]),
    summary: text("summary"),
    notes: text("notes"),
    /** manual | ai_document | ai_text */
    source: text("source").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("lab_results_user_date_idx").on(t.userId, t.date)],
);

/** Suplementación, ayuno, medicación y protocolos activos o históricos por periodos. */
export const healthProtocols = pgTable(
  "health_protocols",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** supplement | fasting | diet | medication | habit | other */
    category: text("category").notNull().default("supplement"),
    dosage: text("dosage"),
    schedule: text("schedule"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("health_protocols_user_start_idx").on(t.userId, t.startDate),
    index("health_protocols_user_end_idx").on(t.userId, t.endDate),
  ],
);
