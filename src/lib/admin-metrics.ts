import { desc, isNotNull } from "drizzle-orm";
import * as s from "../db/schema";
import type { DB } from "../db";

export interface FunnelStepMetric {
  key: string;
  label: string;
  users: number;
  rateFromStart: number; // 0..100
}

export interface SegmentMetric {
  key: string;
  label: string;
  users: number;
  sharePct: number;
  activatedUsers: number;
  activationRatePct: number;
  avgWorkoutsPerUser: number;
}

export interface FeatureUsageMetric {
  key: string;
  label: string;
  totalEvents30d: number;
  uniqueUsers30d: number;
}

export interface RecentUserMetric {
  id: number;
  name: string;
  email: string;
  createdAt: string;
  onboardingStatus: "completed" | "skipped" | "legacy" | "pending";
  goalType: string | null;
  gymDaysPerWeek: number | null;
  assignedTemplateKey: string | null;
  workoutsCompleted: number;
  activitiesLogged: number;
  mealsLogged: number;
  activatedWithin7d: boolean;
  lastActiveAt: string | null;
}

export interface AdminMetricsSnapshot {
  generatedAt: string;
  totals: {
    totalUsers: number;
    legacyUsers: number;
    newCohortUsers: number;
    onboardingCompleted: number;
    onboardingSkipped: number;
    onboardingPending: number;
    onboardingCompletionRatePct: number;
    medianOnboardingDurationSec: number | null;
    activatedD7Users: number;
    activatedD7RatePct: number;
    firstWorkoutUsers: number;
    firstWorkoutRatePct: number;
    wau7d: number;
    mau30d: number;
    workoutsCompleted30d: number;
    activitiesLogged30d: number;
    mealsLogged30d: number;
  };
  funnel: FunnelStepMetric[];
  byGoal: SegmentMetric[];
  byGymDays: SegmentMetric[];
  byExperience: SegmentMetric[];
  byTemplate: SegmentMetric[];
  featureUsage30d: FeatureUsageMetric[];
  recentUsers: RecentUserMetric[];
}

function pct(num: number, den: number): number {
  if (!den) return 0;
  return Math.round((num / den) * 1000) / 10;
}

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export async function getAdminMetricsDb(db: DB, now: Date = new Date()): Promise<AdminMetricsSnapshot> {
  const d7Ago = new Date(now.getTime() - 7 * 86400_000);
  const d30Ago = new Date(now.getTime() - 30 * 86400_000);

  const [allUsers, allOnboardings, allEvents, finishedWorkouts, allActivities, allMeals] = await Promise.all([
    db
      .select({
        id: s.users.id,
        name: s.users.name,
        email: s.users.email,
        createdAt: s.users.createdAt,
      })
      .from(s.users)
      .orderBy(desc(s.users.createdAt)),
    db.select().from(s.userOnboarding),
    db
      .select({
        userId: s.productEvents.userId,
        event: s.productEvents.event,
        propsJson: s.productEvents.propsJson,
        createdAt: s.productEvents.createdAt,
      })
      .from(s.productEvents),
    db
      .select({
        userId: s.workoutSessions.userId,
        endedAt: s.workoutSessions.endedAt,
      })
      .from(s.workoutSessions)
      .where(isNotNull(s.workoutSessions.endedAt)),
    db
      .select({
        userId: s.activities.userId,
        date: s.activities.date,
      })
      .from(s.activities),
    db
      .select({
        userId: s.mealLogs.userId,
        loggedAt: s.mealLogs.loggedAt,
      })
      .from(s.mealLogs),
  ]);

  const onboardingByUser = new Map(allOnboardings.map((o) => [o.userId, o]));

  // Aggregate workouts, activities, meals per user
  const workoutsByUser = new Map<number, Date[]>();
  for (const w of finishedWorkouts) {
    if (!w.endedAt) continue;
    const arr = workoutsByUser.get(w.userId);
    if (arr) arr.push(w.endedAt);
    else workoutsByUser.set(w.userId, [w.endedAt]);
  }

  const activitiesByUser = new Map<number, Date[]>();
  for (const a of allActivities) {
    const dt = new Date(`${a.date}T12:00:00Z`);
    const arr = activitiesByUser.get(a.userId);
    if (arr) arr.push(dt);
    else activitiesByUser.set(a.userId, [dt]);
  }

  const mealsByUser = new Map<number, Date[]>();
  for (const m of allMeals) {
    const arr = mealsByUser.get(m.userId);
    if (arr) arr.push(m.loggedAt);
    else mealsByUser.set(m.userId, [m.loggedAt]);
  }

  // Events per user for funnel & recency
  const eventsByUser = new Map<number, typeof allEvents>();
  for (const ev of allEvents) {
    const arr = eventsByUser.get(ev.userId);
    if (arr) arr.push(ev);
    else eventsByUser.set(ev.userId, [ev]);
  }

  const legacyUsers = allUsers.filter((u) => onboardingByUser.get(u.id)?.status === "legacy");
  const newCohort = allUsers.filter((u) => onboardingByUser.get(u.id)?.status !== "legacy");
  const newCohortIds = new Set(newCohort.map((u) => u.id));

  let onboardingCompleted = 0;
  let onboardingSkipped = 0;
  let onboardingPending = 0;
  const durations: number[] = [];

  for (const u of newCohort) {
    const ob = onboardingByUser.get(u.id);
    if (!ob) {
      onboardingPending++;
    } else if (ob.status === "completed") {
      onboardingCompleted++;
      if (typeof ob.durationSec === "number" && ob.durationSec > 0) durations.push(ob.durationSec);
    } else if (ob.status === "skipped") {
      onboardingSkipped++;
    }
  }

  // Activation D7 on new cohort (or all users if newCohort is empty? Always compute clearly on newCohort)
  const isActivatedWithin7d = (userId: number, signupAt: Date): boolean => {
    const cutoff = new Date(signupAt.getTime() + 7 * 86400_000);
    const hasWorkout = (workoutsByUser.get(userId) ?? []).some((d) => d >= signupAt && d <= cutoff);
    if (hasWorkout) return true;
    const hasActivity = (activitiesByUser.get(userId) ?? []).some(
      (d) => d.getTime() >= signupAt.getTime() - 86400_000 && d <= cutoff,
    );
    if (hasActivity) return true;
    const hasMeal = (mealsByUser.get(userId) ?? []).some((d) => d >= signupAt && d <= cutoff);
    return hasMeal;
  };

  const hasAnyFinishedWorkout = (userId: number): boolean => (workoutsByUser.get(userId)?.length ?? 0) > 0;

  let activatedD7Users = 0;
  let firstWorkoutUsers = 0;
  for (const u of newCohort) {
    if (isActivatedWithin7d(u.id, u.createdAt)) activatedD7Users++;
    if (hasAnyFinishedWorkout(u.id)) firstWorkoutUsers++;
  }

  // Active users (WAU 7d / MAU 30d) across ALL users (workouts, activities, meals, or product events)
  const wauSet = new Set<number>();
  const mauSet = new Set<number>();
  let workoutsCompleted30d = 0;
  let activitiesLogged30d = 0;
  let mealsLogged30d = 0;

  const markActivityDate = (userId: number, dt: Date) => {
    if (dt >= d30Ago) mauSet.add(userId);
    if (dt >= d7Ago) wauSet.add(userId);
  };

  for (const [uid, dates] of workoutsByUser) {
    for (const d of dates) {
      markActivityDate(uid, d);
      if (d >= d30Ago) workoutsCompleted30d++;
    }
  }
  for (const [uid, dates] of activitiesByUser) {
    for (const d of dates) {
      markActivityDate(uid, d);
      if (d >= d30Ago) activitiesLogged30d++;
    }
  }
  for (const [uid, dates] of mealsByUser) {
    for (const d of dates) {
      markActivityDate(uid, d);
      if (d >= d30Ago) mealsLogged30d++;
    }
  }
  for (const ev of allEvents) {
    markActivityDate(ev.userId, ev.createdAt);
  }

  // Step-by-step onboarding funnel on newCohort
  const startedSet = new Set<number>();
  const stepSets = new Map<number, Set<number>>([
    [1, new Set()],
    [2, new Set()],
    [3, new Set()],
    [4, new Set()],
  ]);
  for (const u of newCohort) {
    const ob = onboardingByUser.get(u.id);
    const evs = eventsByUser.get(u.id) ?? [];
    for (const ev of evs) {
      if (ev.event === "onboarding_started") startedSet.add(u.id);
      if (ev.event === "onboarding_step_completed") {
        const step = Number(ev.propsJson?.step);
        if (stepSets.has(step)) {
          startedSet.add(u.id);
          for (let k = 1; k <= step; k++) stepSets.get(k)!.add(u.id);
        }
      }
    }
    if (ob?.status === "completed") {
      startedSet.add(u.id);
      for (let k = 1; k <= 4; k++) stepSets.get(k)!.add(u.id);
    }
  }

  const cohortDen = newCohort.length;
  const funnel: FunnelStepMetric[] = [
    { key: "signed_up", label: "Cuenta creada", users: cohortDen, rateFromStart: cohortDen ? 100 : 0 },
    { key: "started", label: "Inicia onboarding", users: startedSet.size, rateFromStart: pct(startedSet.size, cohortDen) },
    { key: "step_1", label: "Paso 1 · Objetivo", users: stepSets.get(1)!.size, rateFromStart: pct(stepSets.get(1)!.size, cohortDen) },
    { key: "step_2", label: "Paso 2 · Días y cardio", users: stepSets.get(2)!.size, rateFromStart: pct(stepSets.get(2)!.size, cohortDen) },
    { key: "step_3", label: "Paso 3 · Nivel", users: stepSets.get(3)!.size, rateFromStart: pct(stepSets.get(3)!.size, cohortDen) },
    { key: "step_4", label: "Paso 4 · Datos corporales", users: stepSets.get(4)!.size, rateFromStart: pct(stepSets.get(4)!.size, cohortDen) },
    { key: "completed", label: "Plan generado", users: onboardingCompleted, rateFromStart: pct(onboardingCompleted, cohortDen) },
    { key: "first_workout", label: "1er entreno completado", users: firstWorkoutUsers, rateFromStart: pct(firstWorkoutUsers, cohortDen) },
  ];

  // Segment helper for completed onboarding rows
  const completedRows = allOnboardings.filter((o) => o.status === "completed");
  const buildSegments = (
    keyFn: (o: (typeof completedRows)[number]) => string,
    labelFn: (key: string) => string,
  ): SegmentMetric[] => {
    const groups = new Map<string, { users: number; activated: number; workouts: number }>();
    for (const o of completedRows) {
      const k = keyFn(o);
      const cur = groups.get(k) ?? { users: 0, activated: 0, workouts: 0 };
      const wCount = workoutsByUser.get(o.userId)?.length ?? 0;
      cur.users++;
      if (wCount > 0) cur.activated++;
      cur.workouts += wCount;
      groups.set(k, cur);
    }
    return [...groups.entries()]
      .map(([key, g]) => ({
        key,
        label: labelFn(key),
        users: g.users,
        sharePct: pct(g.users, completedRows.length),
        activatedUsers: g.activated,
        activationRatePct: pct(g.activated, g.users),
        avgWorkoutsPerUser: g.users ? Math.round((g.workouts / g.users) * 10) / 10 : 0,
      }))
      .sort((a, b) => b.users - a.users);
  };

  const GOAL_LABELS: Record<string, string> = {
    fat_loss: "Perder grasa",
    muscle_gain: "Ganar volumen",
    recomp: "Tonificar / recomp.",
    strength: "Fuerza",
    maintenance: "Salud y constancia",
    endurance: "Resistencia",
  };
  const LEVEL_LABELS: Record<string, string> = {
    beginner: "Principiante",
    intermediate: "Intermedio",
    advanced: "Avanzado",
  };

  const byGoal = buildSegments(
    (o) => o.goalType,
    (k) => GOAL_LABELS[k] ?? k,
  );
  const byGymDays = buildSegments(
    (o) => String(o.gymDaysPerWeek),
    (k) => `${k} días/sem`,
  );
  const byExperience = buildSegments(
    (o) => o.experienceLevel,
    (k) => LEVEL_LABELS[k] ?? k,
  );
  const byTemplate = buildSegments(
    (o) => o.assignedTemplateKey ?? "sin_plantilla",
    (k) => k,
  );

  // Feature usage last 30d (combining domain tables + product_events for coach)
  const workoutUsers30d = new Set<number>();
  for (const [uid, dates] of workoutsByUser) {
    if (dates.some((d) => d >= d30Ago)) workoutUsers30d.add(uid);
  }
  const activityUsers30d = new Set<number>();
  for (const [uid, dates] of activitiesByUser) {
    if (dates.some((d) => d >= d30Ago)) activityUsers30d.add(uid);
  }
  const mealUsers30d = new Set<number>();
  for (const [uid, dates] of mealsByUser) {
    if (dates.some((d) => d >= d30Ago)) mealUsers30d.add(uid);
  }
  const coachEvents30d = allEvents.filter((e) => e.event === "coach_message_sent" && e.createdAt >= d30Ago);
  const coachUsers30d = new Set(coachEvents30d.map((e) => e.userId));

  const featureUsage30d: FeatureUsageMetric[] = [
    {
      key: "workouts",
      label: "Entrenos completados",
      totalEvents30d: workoutsCompleted30d,
      uniqueUsers30d: workoutUsers30d.size,
    },
    {
      key: "activities",
      label: "Actividades extra",
      totalEvents30d: activitiesLogged30d,
      uniqueUsers30d: activityUsers30d.size,
    },
    {
      key: "meals",
      label: "Comidas registradas",
      totalEvents30d: mealsLogged30d,
      uniqueUsers30d: mealUsers30d.size,
    },
    {
      key: "coach",
      label: "Consultas al Coach IA",
      totalEvents30d: coachEvents30d.length,
      uniqueUsers30d: coachUsers30d.size,
    },
  ];

  // Recent users (latest 20)
  const recentUsers: RecentUserMetric[] = allUsers.slice(0, 20).map((u) => {
    const ob = onboardingByUser.get(u.id);
    const wDates = workoutsByUser.get(u.id) ?? [];
    const aDates = activitiesByUser.get(u.id) ?? [];
    const mDates = mealsByUser.get(u.id) ?? [];
    const eDates = (eventsByUser.get(u.id) ?? []).map((e) => e.createdAt);
    const allDates = [...wDates, ...aDates, ...mDates, ...eDates];
    const lastActive =
      allDates.length > 0 ? new Date(Math.max(...allDates.map((d) => d.getTime()))).toISOString() : null;

    const status: RecentUserMetric["onboardingStatus"] = !ob
      ? "pending"
      : ob.status === "completed" || ob.status === "skipped" || ob.status === "legacy"
        ? ob.status
        : "pending";

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt.toISOString(),
      onboardingStatus: status,
      goalType: ob?.goalType ?? null,
      gymDaysPerWeek: ob ? ob.gymDaysPerWeek : null,
      assignedTemplateKey: ob?.assignedTemplateKey ?? null,
      workoutsCompleted: wDates.length,
      activitiesLogged: aDates.length,
      mealsLogged: mDates.length,
      activatedWithin7d: newCohortIds.has(u.id) ? isActivatedWithin7d(u.id, u.createdAt) : wDates.length > 0,
      lastActiveAt: lastActive,
    };
  });

  return {
    generatedAt: now.toISOString(),
    totals: {
      totalUsers: allUsers.length,
      legacyUsers: legacyUsers.length,
      newCohortUsers: newCohort.length,
      onboardingCompleted,
      onboardingSkipped,
      onboardingPending,
      onboardingCompletionRatePct: pct(onboardingCompleted, newCohort.length),
      medianOnboardingDurationSec: median(durations),
      activatedD7Users,
      activatedD7RatePct: pct(activatedD7Users, newCohort.length),
      firstWorkoutUsers,
      firstWorkoutRatePct: pct(firstWorkoutUsers, newCohort.length),
      wau7d: wauSet.size,
      mau30d: mauSet.size,
      workoutsCompleted30d,
      activitiesLogged30d,
      mealsLogged30d,
    },
    funnel,
    byGoal,
    byGymDays,
    byExperience,
    byTemplate,
    featureUsage30d,
    recentUsers,
  };
}
