import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { startWorkout } from "@/app/actions";
import TodayLoading from "./loading";
import { ActivityForm } from "@/components/ActivityForm";
import { AddActivityToggle } from "@/components/AddActivityToggle";
import { dayEmoji, dayTitle } from "@/components/DayBadge";
import { DeleteActivityButton } from "@/components/DeleteActivityButton";
import { DeleteWorkoutButton } from "@/components/DeleteWorkoutButton";
import { StartWorkoutButton } from "@/components/StartWorkoutButton";
import { TodayPlanPanel, TodayPlanProvider, TodayPlanTrigger } from "@/components/TodayPlanOverride";
import { TodayWellbeingCard } from "@/components/TodayWellbeingCard";
import { Card, LinkButton, cx } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listStoredCoachInsights } from "@/lib/coach-snapshot";
import { getCalendar, getOpenSession, getRoutine, getUserGoals, getUserOnboarding, listMealsForDate, listRoutineOptions } from "@/lib/data";
import { startOfWeek } from "@/lib/dates";
import { computeNutritionTargets, isGoalType } from "@/lib/goals";
import { activityLabel } from "@/lib/kcal";
import { MONTHS, WEEKDAYS, WEEKDAYS_SHORT } from "@/lib/labels";
import { summarizeDailyMeals } from "@/lib/meals";
import { withBackParams } from "@/lib/navigation";
import { weekLetter } from "@/lib/schedule";
import { getToday } from "@/lib/today";
import { dayDone, dayUnwell, summarizeDays } from "@/lib/week";
import { WELLBEING_TAGS, wellbeingPrimaryEmoji, wellbeingPrimarySymptom, wellbeingStatusMeta } from "@/lib/wellbeing";

// Reparto de kcal por actividad (la primera es la más oscura).
const SEGMENT_COLORS = ["var(--navy)", "var(--accent)", "var(--periwinkle)", "#2a78d6", "#1f7a4c"];

const ICON = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

function DumbbellIcon({ size = 16, strokeWidth = 2 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" strokeWidth={strokeWidth} {...ICON}>
      <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
    </svg>
  );
}

function MoonIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" strokeWidth={2} {...ICON}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
    </svg>
  );
}

function CheckIcon({ size = 16, strokeWidth = 3 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" strokeWidth={strokeWidth} {...ICON}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function PlusIcon({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" strokeWidth={2.4} {...ICON}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5.5v13l11-6.5z" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" strokeWidth={2.2} {...ICON}>
      <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8z" />
      <circle cx="12" cy="12.5" r="3.2" />
    </svg>
  );
}

const RING_R = 130;
const RING_C = 2 * Math.PI * RING_R;
const RING_GAP = 14;

type RingSegment = { color: string; opacity?: number };

/** Anillo del día: un tramo por actividad de hoy, con el mismo color que su fila en el listado. */
function DayRing({
  segments,
  sizeClass,
  label,
  children,
}: {
  segments: RingSegment[];
  sizeClass: string;
  label: string;
  children: React.ReactNode;
}) {
  const n = Math.max(segments.length, 1);
  const gap = n > 1 ? RING_GAP : 0;
  const seg = RING_C / n - gap;
  return (
    <div className={cx("relative mx-auto mb-0! shrink-0", sizeClass)}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-[12%] rounded-full [box-shadow:var(--hoy-ring-shadow)]" />
      <svg role="img" aria-label={label} viewBox="0 0 300 300" fill="none" className="absolute inset-0 h-full w-full">
        <circle cx="150" cy="150" r="114" fill="var(--navy)" />
        {(segments.length ? segments : [{ color: "var(--card-2)" }]).map((sg, i) => (
          <circle
            key={i}
            cx="150"
            cy="150"
            r={RING_R}
            stroke={sg.color}
            strokeOpacity={sg.opacity ?? 1}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={`${seg} ${RING_C}`}
            strokeDashoffset={-(i * (seg + gap) + gap / 2)}
            transform="rotate(-90 150 150)"
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-8 text-center md:gap-2 md:px-10">{children}</div>
    </div>
  );
}

function WeekProgressRing({ done, planned }: { done: number; planned: number }) {
  const r = 15.5;
  const c = 2 * Math.PI * r;
  const hasPlan = planned > 0;
  const pct = hasPlan ? Math.min(1, done / planned) : done > 0 ? 1 : 0;
  const isComplete = hasPlan ? done >= planned : done > 0;
  const offset = c * (1 - pct);
  const label = hasPlan
    ? `${done} de ${planned} entrenos completados esta semana`
    : `${done} ${done === 1 ? "entreno completado" : "entrenos completados"} esta semana`;

  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center md:h-11 md:w-11">
      <svg role="img" aria-label={label} viewBox="0 0 40 40" className="h-full w-full -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" stroke="var(--hoy-week-track)" strokeWidth="3.5" />
        {pct > 0 && (
          <circle
            cx="20"
            cy="20"
            r={r}
            fill="none"
            stroke={isComplete ? "var(--good)" : "var(--accent)"}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        )}
      </svg>
      <span aria-hidden="true" className="absolute text-[11px] font-extrabold leading-none tracking-tight text-fg tabular md:text-xs">
        {hasPlan ? `${done}/${planned}` : done}
      </span>
    </div>
  );
}

function weekProgressSubtitle(done: number, planned: number) {
  if (planned <= 0) {
    if (done === 0) return { text: "Sin entrenos planificados", complete: false };
    return { text: `${done} ${done === 1 ? "entreno" : "entrenos"} esta semana`, complete: true };
  }
  if (done === 0) return { text: `0 de ${planned} entrenos`, complete: false };
  if (done < planned) return { text: `Llevas ${done} de ${planned} entrenos`, complete: false };
  if (done === planned) return { text: `¡${done} de ${planned} completados!`, complete: true };
  return { text: `¡${done} de ${planned} · +${done - planned} extra!`, complete: true };
}

function heroTitleSize(title: string) {
  if (title.length <= 5) return "text-[48px] md:text-[60px]";
  if (title.length <= 8) return "text-[32px] md:text-[40px]";
  if (title.length <= 14) return "text-[24px] md:text-[28px]";
  return "text-[20px] md:text-[22px]";
}

export default function TodayPage() {
  return (
    <div className="relative space-y-3.5 overflow-x-clip md:space-y-5">
      {/* Resplandor tras el anillo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[195px] -z-10 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full md:top-[250px] md:h-[520px] md:w-[520px]"
        style={{ background: "radial-gradient(circle, rgba(47,85,244,0.18) 0%, rgba(47,85,244,0.08) 40%, rgba(47,85,244,0) 68%)" }}
      />
      <Suspense fallback={<TodayLoading />}>
        <TodayContent />
      </Suspense>
    </div>
  );
}

async function TodayContent() {
  const user = await requireUser();
  const today = await getToday(user.reminderTimeZone);
  const [onboarding, calendar, open, routineOptions, todayMeals, goalRow, coachCards] = await Promise.all([
    getUserOnboarding(user.id),
    getCalendar(user.id, startOfWeek(today), 8),
    getOpenSession(user.id),
    listRoutineOptions(user.id),
    listMealsForDate(user.id, today),
    getUserGoals(user.id),
    listStoredCoachInsights(user.id),
  ]);
  if (!onboarding) redirect("/onboarding");
  const topInsight = coachCards[0] ?? null;
  const mealSum = summarizeDailyMeals(todayMeals);
  const targets = computeNutritionTargets({
    sex: user.sex,
    age: user.birthYear ? Number(today.slice(0, 4)) - user.birthYear : null,
    heightCm: user.heightCm,
    weightKg: user.bodyWeightKg,
    goal: goalRow ? { ...goalRow, goalType: isGoalType(goalRow.goalType) ? goalRow.goalType : "recomp" } : null,
  });
  const proteinPct = Math.min(100, Math.round((mealSum.proteinG / Math.max(1, targets.proteinG)) * 100));
  const week = calendar.slice(0, 7);
  const day = week.find((d) => d.date === today)!;
  const routine = day.planned.kind === "workout" && day.planned.routineId ? await getRoutine(user.id, day.planned.routineId) : null;
  const sum = summarizeDays(week, today);
  const [, m, d] = today.split("-").map(Number);
  const wd = week.findIndex((x) => x.date === today);

  const finishedSessions = day.sessions.filter((s) => s.finished);
  const done = dayDone(day);
  const isUnwellToday = dayUnwell(day);
  const unwellCancelledToday = !done && isUnwellToday && day.wellbeingLog != null;
  const unwellTodayEmoji = unwellCancelledToday && day.wellbeingLog ? wellbeingPrimaryEmoji(day.wellbeingLog) : null;
  const unwellTodayTitle =
    unwellCancelledToday && day.wellbeingLog
      ? wellbeingStatusMeta(day.wellbeingLog.status).label
      : null;
  const unwellTodaySymptom =
    unwellCancelledToday && day.wellbeingLog
      ? (() => {
          const sym = wellbeingPrimarySymptom(day.wellbeingLog);
          return sym !== "other_unwell" ? WELLBEING_TAGS[sym].label : null;
        })()
      : null;
  const items = [
    ...finishedSessions.map((s) => ({ key: `s-${s.id}`, kind: "session" as const, id: s.id, name: s.name, min: s.durationMin ?? 0, kcal: s.kcal ?? 0 })),
    ...day.activities.map((a) => ({ key: `a-${a.id}`, kind: "activity" as const, id: a.id, name: activityLabel(a.type), min: a.durationMin, kcal: a.kcal })),
  ];
  const totalKcal = items.reduce((acc, i) => acc + i.kcal, 0);
  const totalMin = items.reduce((acc, i) => acc + i.min, 0);
  const sets = routine ? routine.exercises.reduce((acc, e) => acc + e.sets.length, 0) : 0;
  const heroTitle = day.planned.kind === "rest" ? "Descanso" : dayTitle(day.planned);
  const plannedToday = day.planned.kind === "rest" ? 0 : 1 + (day.planned.extraActivities?.length ?? 0);
  const doneSegments: RingSegment[] = [
    ...items.map((_, idx) => ({ color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] })),
    // Lo planificado hoy que aún no está hecho, en gris.
    ...Array.from({ length: Math.max(plannedToday - items.length, 0) }, () => ({ color: "var(--card-2)" })),
  ];
  const todoSegments: RingSegment[] = Array.from({ length: plannedToday }, (_, idx) => ({ color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length], opacity: 0.4 }));

  const activityForm = <ActivityForm today={today} bodyWeightKg={user.bodyWeightKg} heightCm={user.heightCm} defaultType={day.planned.activityType ?? "other"} />;

  const canStartRoutine = !open && day.planned.kind === "workout" && routine !== null;

  return (
    <>
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-0.5 md:space-y-1">
          <p className="text-sm text-muted">
            {WEEKDAYS[wd]}, {d} de {MONTHS[m - 1].toLowerCase()}
          </p>
          <h1 className="font-display text-[26px] font-bold leading-[1.1] tracking-tight md:text-[30px]">
            {done ? "Buen trabajo" : "Hola"}, {user.name.split(" ")[0]}
          </h1>
        </div>
        {day.planned.weekIndex !== null && day.planned.source !== "none" && (
          <span className="inline-flex h-7 shrink-0 items-center rounded-full border border-line px-3 text-xs font-semibold text-muted">
            Semana {weekLetter(day.planned.weekIndex)}
          </span>
        )}
      </header>

      {open && (
        <div className="flex items-center gap-2 rounded-[20px] bg-accent p-2 pl-4 text-accent-fg">
          <Link href={`/sesion/${open.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block text-xs opacity-80">Entrenamiento en curso</span>
              <span className="block truncate font-semibold">{open.name}</span>
            </span>
            <span className="shrink-0 font-semibold">Continuar →</span>
          </Link>
          <DeleteWorkoutButton id={open.id} label={open.name} tone="onDark" />
        </div>
      )}

      {done ? (
        <>
          <DayRing segments={doneSegments} sizeClass="h-[236px] w-[236px] md:h-[280px] md:w-[280px]" label={`Hoy: ${items.map((i) => i.name).join(", ")}`}>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-periwinkle md:text-xs">
              <CheckIcon size={14} />
              HECHO HOY
            </span>
            <span className="font-display text-[52px] font-bold leading-none tracking-[-0.03em] text-white tabular md:text-[68px]">{totalKcal.toLocaleString("es-ES")}</span>
            <span className="text-xs text-[#c5ceea] md:text-sm">kcal · {totalMin} min</span>
          </DayRing>

          <section aria-label="Actividad de hoy" className="flex flex-wrap items-center justify-between gap-x-3 rounded-[20px] border border-line bg-surface px-4 pb-1.5 pt-3.5">
            <h2 className="font-display text-[17px] font-bold">Hoy has hecho</h2>
            <AddActivityToggle className="text-accent-text" label={<><PlusIcon />Añadir</>}>{activityForm}</AddActivityToggle>
            <div
              role="img"
              aria-label={`Reparto de kcal: ${items.map((i) => `${i.name} ${i.kcal}`).join(", ")}`}
              className="mb-0.5 flex h-2 w-full gap-[3px]"
            >
              {items.map((i, idx) => (
                <span
                  key={i.key}
                  className="min-w-1.5 rounded"
                  style={{ flex: `${Math.max(i.kcal, 1)} 1 0`, background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
                />
              ))}
            </div>
            <ul className="w-full">
              {items.map((i, idx) => (
                <li key={i.key} className={cx("flex h-[42px] items-center gap-2.5", idx < items.length - 1 && "border-b border-line")}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }} />
                  {i.kind === "session" ? (
                    <Link href={withBackParams(`/sesion/${i.id}`, "/", "Hoy")} className="min-w-0 flex-1 truncate text-[15px] font-semibold hover:underline">
                      {i.name}
                    </Link>
                  ) : (
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{i.name}</span>
                  )}
                  <span className="shrink-0 text-sm text-muted tabular">{i.min} min · {i.kcal} kcal</span>
                  {i.kind === "session" ? <DeleteWorkoutButton id={i.id} label={i.name} /> : <DeleteActivityButton id={i.id} label={i.name} />}
                </li>
              ))}
            </ul>
          </section>

          {canStartRoutine && finishedSessions.length === 0 && routine && (
            <form action={startWorkout.bind(null, routine.id, today)}>
              <StartWorkoutButton className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-line bg-card text-[15px] font-semibold transition hover:bg-surface">
                <PlayIcon />
                Empezar {routine.name}
              </StartWorkoutButton>
            </form>
          )}
        </>
      ) : unwellCancelledToday ? (
        <>
          <DayRing
            segments={[{ color: "var(--warn)", opacity: 0.9 }]}
            sizeClass="h-[244px] w-[244px] md:h-[300px] md:w-[300px]"
            label={`Hoy: ${unwellTodayTitle ?? "Enfermo"}${day.cancelledPlannedTitle ? ` · ${day.cancelledPlannedTitle} cancelado` : ""}`}
          >
            <span className="text-[11px] font-semibold tracking-[0.16em] text-amber-200 md:text-xs">
              RECUPERACIÓN
            </span>
            <span className="text-4xl leading-none md:text-5xl" aria-hidden="true">
              {unwellTodayEmoji}
            </span>
            <span className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-white md:text-3xl">
              {unwellTodayTitle}
            </span>
            {unwellTodaySymptom && (
              <span className="text-xs text-[#c5ceea] md:text-sm">{unwellTodaySymptom}</span>
            )}
            {day.cancelledPlannedTitle && (
              <span className="text-xs text-amber-100/80 md:text-sm">
                Cancelado: <span className="line-through">{day.cancelledPlannedTitle}</span>
              </span>
            )}
          </DayRing>

          {day.wellbeingLog?.status !== "sick" && (
            <div className="mb-0! flex flex-wrap items-center justify-center [&>button]:h-9 [&>button]:rounded-lg [&>button]:text-sm [&>button]:font-semibold [&>button]:text-muted md:[&>button]:h-11">
              <AddActivityToggle className="text-muted">{activityForm}</AddActivityToggle>
            </div>
          )}
        </>
      ) : (
        <TodayPlanProvider date={today} current={day.planned} isOverride={day.planned.source === "override"} routines={routineOptions}>
          <DayRing segments={todoSegments} sizeClass="h-[244px] w-[244px] md:h-[300px] md:w-[300px]" label={`Hoy toca: ${heroTitle}`}>
            <span className="text-[11px] font-semibold tracking-[0.16em] text-periwinkle md:text-xs">
              HOY TOCA{day.planned.source === "override" && " · SOLO HOY"}
            </span>
            <span className={cx("font-display font-bold leading-none tracking-[-0.02em] text-white [overflow-wrap:anywhere]", heroTitleSize(heroTitle))}>
              {heroTitle}
            </span>
            {routine && routine.exercises.length > 0 && (
              <span className="text-xs text-[#c5ceea] md:text-sm">
                {routine.exercises.length} {routine.exercises.length === 1 ? "ejercicio" : "ejercicios"}
                {sets > 0 && <> · {sets} series</>}
              </span>
            )}
            {day.planned.label && <span className="text-xs text-[#c5ceea] md:text-sm">{day.planned.label}</span>}
            <TodayPlanTrigger />
          </DayRing>

          <TodayPlanPanel />

          <div className="mb-0! space-y-1">
            {canStartRoutine && routine && (
              <form action={startWorkout.bind(null, routine.id, today)}>
                <StartWorkoutButton className="flex h-14 w-full cursor-pointer items-center justify-between rounded-full bg-accent pl-5 pr-2 text-base font-bold text-accent-fg transition hover:brightness-110 active:scale-[.99] md:h-16 md:pl-6 md:pr-2.5 md:text-lg">
                  <span className="truncate">Empezar {routine.name}</span>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-accent md:h-11 md:w-11">
                    <PlayIcon />
                  </span>
                </StartWorkoutButton>
              </form>
            )}
            {routine && routine.exercises.length === 0 && (
              <p className="px-1 pb-1 text-center text-sm text-muted">
                Rutina vacía. <Link className="font-semibold text-accent-text hover:underline" href={`/rutinas/${routine.id}`}>Añade ejercicios</Link>
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center [&>button]:h-9 [&>button]:rounded-lg [&>button]:text-sm [&>button]:font-semibold [&>button]:text-muted md:[&>button]:h-11">
              <AddActivityToggle className="text-muted">{activityForm}</AddActivityToggle>
            </div>
          </div>
        </TodayPlanProvider>
      )}

      {day.planned.source === "none" && day.planned.weekIndex === null && (
        <Card className="rounded-[20px] p-4 text-sm">
          Aún no tienes plan semanal. <Link href="/plan" className="font-semibold text-accent-text hover:underline">Créalo aquí</Link> para que cada día te diga qué toca.
          {routineOptions.length === 0 && <> Antes, <Link href="/rutinas" className="font-semibold text-accent-text hover:underline">crea tus rutinas</Link>.</>}
        </Card>
      )}

      {(() => {
        const weekProgress = weekProgressSubtitle(sum.done, sum.planned);
        return (
          <section
            aria-label="Plan de la semana"
            className="space-y-3 rounded-3xl border border-[var(--hoy-week-border)] bg-[var(--hoy-week-bg)] px-4 py-3.5 [box-shadow:var(--hoy-week-shadow)] md:space-y-4 md:px-[18px] md:py-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <WeekProgressRing done={sum.done} planned={sum.planned} />
                <div className="min-w-0">
                  <h2 className="truncate font-display text-[16px] font-bold leading-tight text-fg md:text-[17px]">Plan de la semana</h2>
                  <p className={cx("mt-0.5 truncate text-xs leading-tight tabular", weekProgress.complete ? "font-semibold text-good" : "text-[var(--hoy-week-sub)]")}>
                    {weekProgress.text}
                  </p>
                </div>
              </div>
              <Link href="/calendario" prefetch={true} className="-my-3.5 inline-flex h-11 shrink-0 items-center text-[13px] font-semibold text-accent-text hover:underline">
                Ver calendario
              </Link>
            </div>
            <div className="relative">
              <span aria-hidden="true" className="absolute inset-x-[17px] top-4 h-0 border-t-2 border-dashed border-[var(--hoy-week-dash)]" />
              <div className="relative flex justify-between">
                {week.map((x, i) => {
                  const isDone = dayDone(x);
                  const isUnwell = dayUnwell(x);
                  const isToday = x.date === today;
                  return (
                    <Link
                      key={x.date}
                      href={`/calendario?d=${x.date}`}
                      aria-label={`${WEEKDAYS[i]}: ${isDone ? "hecho" : isUnwell ? "enfermo / indisposición" : dayTitle(x.planned)}`}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <span
                        className={cx(
                          "flex h-[34px] w-[34px] items-center justify-center rounded-full",
                          isDone
                            ? "bg-[var(--hoy-week-done-bg)] text-[var(--hoy-week-done-fg)]"
                            : isUnwell
                              ? "border-[1.5px] border-warn/60 bg-warn-soft"
                              : isToday && x.planned.kind !== "rest"
                                ? "bg-accent text-accent-fg shadow-[0_0_0_4px_var(--accent-soft)]"
                                : "border-[1.5px] border-[var(--hoy-week-day-border)] bg-[var(--hoy-week-day-bg)] text-[var(--hoy-week-day-fg)]",
                        )}
                      >
                        {isDone ? <CheckIcon size={15} /> : isUnwell && x.wellbeingLog ? <span className="text-sm leading-none" aria-hidden="true">{wellbeingPrimaryEmoji(x.wellbeingLog)}</span> : x.planned.kind === "rest" ? <MoonIcon size={15} /> : x.planned.kind === "workout" ? <DumbbellIcon size={17} strokeWidth={2.2} /> : <span className="text-sm leading-none" aria-hidden="true">{dayEmoji(x.planned).slice(0, 2)}</span>}
                      </span>
                      <span className={cx("text-xs", isToday ? "font-bold text-accent-text" : "font-semibold text-[var(--hoy-week-sub)]")}>{WEEKDAYS_SHORT[i]}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })()}

      <div className="grid grid-cols-2 gap-2.5">
        <TodayWellbeingCard date={today} log={day.wellbeingLog ?? null} />

        {/* Resumen compacto de Comidas y Proteína de hoy */}
        <Link
          href="/comidas"
          prefetch={true}
          aria-label="Comidas de hoy. Registrar comida"
          className="flex min-h-[144px] flex-col justify-between rounded-[22px] border border-[var(--hoy-meal-border)] bg-[var(--hoy-meal-bg)] p-3.5 [box-shadow:var(--hoy-meal-shadow)] transition hover:border-[var(--hoy-meal-accent)]/50 active:scale-[.99] md:min-h-[164px] md:rounded-[26px] md:p-[18px]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[var(--hoy-meal-ink)]">Comidas</span>
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--hoy-meal-accent)] text-white md:h-8 md:w-8"
            >
              <CameraIcon />
            </span>
          </div>

          <div className="my-1.5">
            <span className="block font-display text-[28px] font-bold leading-none tracking-tight text-fg tabular md:text-[34px]">
              {mealSum.kcal.toLocaleString("es-ES")}
            </span>
            <span className="mt-1 block text-[11px] text-[var(--hoy-meal-sub)] tabular md:text-xs">
              de {targets.targetDailyKcal.toLocaleString("es-ES")} kcal
            </span>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-semibold tabular">
              <span className="text-[var(--hoy-meal-sub)]">Prot</span>
              <span className="text-fg">
                {mealSum.proteinG}/{targets.proteinG} g
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--hoy-meal-track)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${proteinPct}%`, background: "var(--hoy-meal-bar)" }}
              />
            </div>
          </div>
        </Link>
      </div>

      {topInsight && (
        <Link href="/coach" className="block">
          <section className="flex items-center justify-between gap-3 rounded-3xl border border-accent/30 bg-accent-soft px-4 py-3 text-accent-ink transition hover:border-accent">
            <div className="min-w-0">
              <span className="block text-[10px] font-bold tracking-wider uppercase opacity-75">✨ Consejo de tu Coach</span>
              <p className="truncate font-display text-sm font-bold">{topInsight.title}</p>
              <p className="line-clamp-1 text-xs opacity-90">{topInsight.body}</p>
            </div>
            <span className="shrink-0 text-sm font-bold">→</span>
          </section>
        </Link>
      )}

      {routineOptions.length === 0 && (
        <Card className="flex items-center justify-between gap-3 rounded-[20px] p-4">
          <p className="text-sm">Empieza creando tu primera rutina.</p>
          <LinkButton href="/rutinas" size="sm">Crear rutina</LinkButton>
        </Card>
      )}
    </>
  );
}
