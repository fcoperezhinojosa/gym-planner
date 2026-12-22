"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { completeOnboarding, skipOnboarding, trackOnboardingEvent } from "@/app/actions";
import { toast } from "./Toast";
import { Button, Card, Pill, cx, input, label } from "./ui";
import { computeNutritionTargets, GOAL_OPTIONS, type GoalType } from "@/lib/goals";
import { activityEmoji, activityLabel } from "@/lib/kcal";
import { WEEKDAYS_SHORT } from "@/lib/labels";
import { isRedirectError } from "@/lib/navigation";
import {
  buildOnboardingPlan,
  defaultWeekdaysForGymDays,
  EXPERIENCE_OPTIONS,
  ONBOARDING_EXTRA_ACTIVITIES,
  ONBOARDING_GOAL_CARDS,
  type ExperienceLevel,
} from "@/lib/onboarding-templates";

interface OnboardingWizardProps {
  userName: string;
  currentYear: number;
  isReturning: boolean;
  initial: {
    goalType: GoalType;
    experienceLevel: ExperienceLevel;
    gymDaysPerWeek: number;
    selectedWeekdays: number[];
    extraActivityDaysPerWeek: number;
    extraActivityType: string | null;
    sex: "male" | "female" | null;
    birthYear: number | null;
    heightCm: number | null;
    bodyWeightKg: number;
  };
}

const TOTAL_QUESTION_STEPS = 4;

export function OnboardingWizard({ userName, currentYear, isReturning, initial }: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [goalType, setGoalType] = useState<GoalType>(initial.goalType);
  const [gymDays, setGymDays] = useState<number>(initial.gymDaysPerWeek);
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>(
    initial.selectedWeekdays.length === initial.gymDaysPerWeek
      ? initial.selectedWeekdays
      : defaultWeekdaysForGymDays(initial.gymDaysPerWeek),
  );
  const [extraDays, setExtraDays] = useState<number>(initial.extraActivityDaysPerWeek);
  const [extraType, setExtraType] = useState<string>(initial.extraActivityType ?? "running");
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(initial.experienceLevel);
  const [sex, setSex] = useState<"male" | "female" | "">(initial.sex ?? "");
  const [age, setAge] = useState<string>(
    initial.birthYear ? String(Math.max(14, Math.min(95, currentYear - initial.birthYear))) : "",
  );
  const [heightCm, setHeightCm] = useState<string>(initial.heightCm ? String(Math.round(initial.heightCm)) : "");
  const [weightKg, setWeightKg] = useState<string>(String(initial.bodyWeightKg || 75));
  const [expandedRoutine, setExpandedRoutine] = useState<number | null>(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [skipping, startSkipTransition] = useTransition();

  const startedAtIsoRef = useRef<string>(new Date().toISOString());
  const trackedStartRef = useRef(false);
  const trackedStepsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (trackedStartRef.current) return;
    trackedStartRef.current = true;
    void trackOnboardingEvent("onboarding_started").catch(() => {});
  }, []);

  const firstName = userName.trim().split(/\s+/)[0] || userName;

  const handleGymDaysChange = (days: number) => {
    setGymDays(days);
    setSelectedWeekdays(defaultWeekdaysForGymDays(days));
  };

  const toggleWeekday = (wd: number) => {
    setSelectedWeekdays((prev) => {
      if (prev.includes(wd)) {
        if (prev.length <= 2) return prev;
        const next = prev.filter((d) => d !== wd);
        setGymDays(next.length);
        return next;
      }
      if (prev.length >= 6) return prev;
      const next = [...prev, wd].sort((a, b) => a - b);
      setGymDays(next.length);
      return next;
    });
  };

  const parsedWeight = Number(weightKg.replace(",", "."));
  const parsedHeight = heightCm.trim() ? Math.round(Number(heightCm.replace(",", "."))) : null;
  const parsedAge = age.trim() ? Math.round(Number(age)) : null;
  const computedBirthYear =
    parsedAge && Number.isFinite(parsedAge) && parsedAge >= 12 && parsedAge <= 100
      ? currentYear - parsedAge
      : null;

  const generated = useMemo(
    () =>
      buildOnboardingPlan({
        goalType,
        experienceLevel,
        gymDaysPerWeek: gymDays,
        selectedWeekdays,
        extraActivityDaysPerWeek: extraDays,
        extraActivityType: extraDays > 0 ? extraType : null,
      }),
    [goalType, experienceLevel, gymDays, selectedWeekdays, extraDays, extraType],
  );

  const nutrition = useMemo(() => {
    const safeWeight = Number.isFinite(parsedWeight) && parsedWeight >= 30 && parsedWeight <= 250 ? parsedWeight : 75;
    const avgExercise = Math.round(((gymDays * 300 + extraDays * 320) / 7));
    return computeNutritionTargets({
      sex: sex || null,
      age: parsedAge && parsedAge >= 12 && parsedAge <= 100 ? parsedAge : null,
      heightCm: parsedHeight && parsedHeight >= 120 && parsedHeight <= 230 ? parsedHeight : null,
      weightKg: safeWeight,
      avgExerciseKcalPerDay: avgExercise,
      goal: {
        goalType,
        weeklyRateKg: GOAL_OPTIONS[goalType].defaultRateKg,
        targetKcalMode: "auto",
        targetCardioMinPerWeek: generated.targetCardioMinPerWeek,
      },
    });
  }, [parsedWeight, parsedAge, parsedHeight, sex, gymDays, extraDays, goalType, generated.targetCardioMinPerWeek]);

  const goNext = (fromStep: 1 | 2 | 3 | 4) => {
    setError(null);
    if (fromStep === 4) {
      if (!Number.isFinite(parsedWeight) || parsedWeight < 30 || parsedWeight > 250) {
        setError("Introduce un peso válido entre 30 y 250 kg.");
        return;
      }
      if (parsedHeight !== null && (!Number.isFinite(parsedHeight) || parsedHeight < 120 || parsedHeight > 230)) {
        setError("Introduce una altura entre 120 y 230 cm (o déjala vacía).");
        return;
      }
      if (parsedAge !== null && (!Number.isFinite(parsedAge) || parsedAge < 12 || parsedAge > 100)) {
        setError("Introduce una edad entre 12 y 100 años (o déjala vacía).");
        return;
      }
    }

    if (!trackedStepsRef.current.has(fromStep)) {
      trackedStepsRef.current.add(fromStep);
      void trackOnboardingEvent("onboarding_step_completed", fromStep).catch(() => {});
    }
    setStep((fromStep + 1) as 2 | 3 | 4 | 5);
  };

  const handleConfirm = () => {
    setError(null);
    startTransition(async () => {
      const res = await completeOnboarding({
        goalType,
        experienceLevel,
        gymDaysPerWeek: gymDays,
        selectedWeekdays,
        extraActivityDaysPerWeek: extraDays,
        extraActivityType: extraDays > 0 ? extraType : null,
        sex: sex || null,
        birthYear: computedBirthYear,
        heightCm: parsedHeight && parsedHeight >= 120 && parsedHeight <= 230 ? parsedHeight : null,
        bodyWeightKg: parsedWeight,
        startedAtIso: startedAtIsoRef.current,
      }).catch(() => ({ ok: false as const, error: "No hemos podido crear tu plan. Revisa la conexión e inténtalo de nuevo." }));
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.replace("/");
      router.refresh();
    });
  };

  const handleSkip = () => {
    startSkipTransition(async () => {
      try {
        await skipOnboarding(step, startedAtIsoRef.current);
      } catch (err) {
        if (isRedirectError(err)) throw err;
        toast("No se pudo continuar. Revisa la conexión.", "danger");
      }
    });
  };

  const progressPct = step === 5 ? 100 : Math.round((step / TOTAL_QUESTION_STEPS) * 100);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 py-6 sm:py-10">
      {/* Cabecera compacta + progreso */}
      <div className="mb-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((step - 1) as 1 | 2 | 3 | 4)}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted transition hover:bg-card-2 hover:text-fg"
              >
                ← Atrás
              </button>
            ) : isReturning ? (
              <Link
                href="/plan"
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted transition hover:bg-card-2 hover:text-fg"
              >
                ← Volver al plan
              </Link>
            ) : (
              <span className="font-display text-sm font-bold tracking-tight text-accent-text">Gym Planner</span>
            )}
          </div>
          <span className="text-xs font-medium text-muted tabular">
            {step <= 4 ? `Paso ${step} de ${TOTAL_QUESTION_STEPS}` : "Tu plan listo"}
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-card-2">
          <div
            className="h-full rounded-full bg-accent transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Contenido del paso */}
      <div className="flex-1">
        {step === 1 && (
          <section className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {isReturning ? "Diseñemos tu nuevo plan" : `Hola ${firstName}, ¿cuál es tu objetivo?`}
              </h1>
              <p className="mt-1 text-sm text-muted">
                En menos de un minuto te dejamos lista tu semana de entreno y tus calorías diarias.
              </p>
            </div>

            <div className="space-y-2.5">
              {ONBOARDING_GOAL_CARDS.map((g) => {
                const active = goalType === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGoalType(g.id)}
                    className={cx(
                      "flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border p-4 text-left transition active:scale-[0.99]",
                      active
                        ? "border-accent bg-accent-soft/45 shadow-sm ring-1 ring-accent"
                        : "border-line bg-card hover:border-accent/50",
                    )}
                  >
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card-2 text-xl"
                      aria-hidden="true"
                    >
                      {g.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-fg">{g.label}</span>
                      <span className="mt-0.5 block text-xs text-muted">{g.desc}</span>
                    </span>
                    <span
                      className={cx(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold",
                        active ? "border-accent bg-accent text-accent-fg" : "border-line",
                      )}
                      aria-hidden="true"
                    >
                      {active ? "✓" : ""}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2">
              <Button type="button" className="w-full" onClick={() => goNext(1)}>
                Continuar →
              </Button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">¿Cuántos días vas al gimnasio?</h1>
              <p className="mt-1 text-sm text-muted">
                Elegimos el mejor reparto para que progreses sin quemarte.
              </p>
            </div>

            <Card className="space-y-4 p-4">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Días de fuerza / gym</p>
                <div className="grid grid-cols-5 gap-2">
                  {[2, 3, 4, 5, 6].map((d) => {
                    const active = gymDays === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleGymDaysChange(d)}
                        className={cx(
                          "flex h-12 cursor-pointer flex-col items-center justify-center rounded-xl border text-sm font-bold transition",
                          active
                            ? "border-accent bg-accent text-accent-fg shadow-sm"
                            : "border-line bg-card-2/50 text-fg hover:border-accent/50",
                        )}
                      >
                        <span>{d}</span>
                        <span className={cx("text-[10px] font-medium", active ? "text-accent-fg/85" : "text-muted")}>
                          días
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-muted">
                  Días sugeridos (puedes tocarlos para cambiarlos):
                </p>
                <div className="grid grid-cols-7 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7].map((wd) => {
                    const active = selectedWeekdays.includes(wd);
                    return (
                      <button
                        key={wd}
                        type="button"
                        onClick={() => toggleWeekday(wd)}
                        className={cx(
                          "flex h-10 cursor-pointer items-center justify-center rounded-xl border text-xs font-bold transition",
                          active
                            ? "border-accent bg-accent-soft text-accent-ink"
                            : "border-line bg-card text-muted hover:border-accent/40",
                        )}
                      >
                        {WEEKDAYS_SHORT[wd - 1]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>

            <Card className="space-y-3 p-4">
              <div>
                <p className="text-sm font-semibold text-fg">¿Haces cardio o deporte fuera del gym?</p>
                <p className="text-xs text-muted">Opcional: lo encajamos en tus días libres para calcular tu gasto total.</p>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { n: 0, label: "No" },
                  { n: 1, label: "1 día" },
                  { n: 2, label: "2 días" },
                  { n: 3, label: "3+ días" },
                ].map((opt) => {
                  const active = extraDays === opt.n;
                  return (
                    <button
                      key={opt.n}
                      type="button"
                      onClick={() => setExtraDays(opt.n)}
                      className={cx(
                        "h-10 cursor-pointer rounded-xl border text-xs font-semibold transition",
                        active
                          ? "border-accent bg-accent-soft text-accent-ink"
                          : "border-line bg-card text-muted hover:border-accent/40",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {extraDays > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ONBOARDING_EXTRA_ACTIVITIES.map((act) => {
                    const active = extraType === act.id;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => setExtraType(act.id)}
                        className={cx(
                          "inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                          active
                            ? "border-accent bg-accent text-accent-fg"
                            : "border-line bg-card text-fg hover:border-accent/40",
                        )}
                      >
                        <span aria-hidden="true">{act.emoji}</span>
                        <span>{act.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>

            <Button type="button" className="w-full" onClick={() => goNext(2)}>
              Continuar →
            </Button>
          </section>
        )}

        {step === 3 && (
          <section className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">¿Cuál es tu nivel actual?</h1>
              <p className="mt-1 text-sm text-muted">
                Ajustamos la selección de ejercicios, el número de series y la dificultad del split.
              </p>
            </div>

            <div className="space-y-2.5">
              {(Object.entries(EXPERIENCE_OPTIONS) as [ExperienceLevel, (typeof EXPERIENCE_OPTIONS)[ExperienceLevel]][]).map(
                ([id, meta]) => {
                  const active = experienceLevel === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setExperienceLevel(id)}
                      className={cx(
                        "flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border p-4 text-left transition active:scale-[0.99]",
                        active
                          ? "border-accent bg-accent-soft/45 shadow-sm ring-1 ring-accent"
                          : "border-line bg-card hover:border-accent/50",
                      )}
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card-2 text-xl"
                        aria-hidden="true"
                      >
                        {meta.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="font-semibold text-fg">{meta.label}</span>
                          <span className="rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                            {meta.sub}
                          </span>
                        </span>
                        <span className="mt-1 block text-xs text-muted">{meta.desc}</span>
                      </span>
                      <span
                        className={cx(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold",
                          active ? "border-accent bg-accent text-accent-fg" : "border-line",
                        )}
                        aria-hidden="true"
                      >
                        {active ? "✓" : ""}
                      </span>
                    </button>
                  );
                },
              )}
            </div>

            <div className="pt-2">
              <Button type="button" className="w-full" onClick={() => goNext(3)}>
                Continuar →
              </Button>
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Tus datos corporales</h1>
              <p className="mt-1 text-sm text-muted">
                Los usamos solo para estimar tus calorías, gasto energético y proteína diaria automáticamente.
              </p>
            </div>

            <Card className="space-y-4 p-4">
              <div>
                <p className={label}>Sexo biológico (para fórmula basal)</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "male" as const, label: "Hombre" },
                    { id: "female" as const, label: "Mujer" },
                    { id: "" as const, label: "Omitir" },
                  ].map((opt) => {
                    const active = sex === opt.id;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setSex(opt.id)}
                        className={cx(
                          "h-11 cursor-pointer rounded-xl border text-sm font-semibold transition",
                          active
                            ? "border-accent bg-accent-soft text-accent-ink"
                            : "border-line bg-card text-muted hover:border-accent/40",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={label} htmlFor="ob-weight">
                    Peso (kg) *
                  </label>
                  <input
                    id="ob-weight"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min={30}
                    max={250}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className={input}
                    required
                  />
                </div>
                <div>
                  <label className={label} htmlFor="ob-height">
                    Altura (cm)
                  </label>
                  <input
                    id="ob-height"
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min={120}
                    max={230}
                    placeholder="175"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label} htmlFor="ob-age">
                    Edad
                  </label>
                  <input
                    id="ob-age"
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min={12}
                    max={100}
                    placeholder="28"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className={input}
                  />
                </div>
              </div>
            </Card>

            {error && (
              <p className="text-sm text-danger" role="alert">
                {error}
              </p>
            )}

            <Button type="button" className="w-full" onClick={() => goNext(4)}>
              Ver mi plan personalizado →
            </Button>
          </section>
        )}

        {step === 5 && (
          <section className="space-y-4">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <Pill color="#f97316">
                  {GOAL_OPTIONS[goalType].emoji} {GOAL_OPTIONS[goalType].label}
                </Pill>
                <Pill>{EXPERIENCE_OPTIONS[experienceLevel].label}</Pill>
                <Pill>{gymDays} días gym</Pill>
                {extraDays > 0 && (
                  <Pill>
                    {activityEmoji(extraType)} +{extraDays}d {activityLabel(extraType)}
                  </Pill>
                )}
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight">{generated.headline}</h1>
              <p className="mt-1 text-sm text-muted">{generated.summary}</p>
            </div>

            {/* Semana visual */}
            <Card className="p-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted">Tu semana</p>
              <div className="grid grid-cols-7 gap-1.5">
                {generated.weekSchedule.map((slot) => {
                  const routine = slot.routineIndex !== null ? generated.routines[slot.routineIndex] : null;
                  return (
                    <div
                      key={slot.weekday}
                      className={cx(
                        "flex flex-col items-center rounded-xl border px-1 py-2 text-center",
                        slot.kind === "workout"
                          ? "border-accent/40 bg-accent-soft/30"
                          : slot.kind === "activity"
                            ? "border-line bg-card-2/60"
                            : "border-line/60 bg-card opacity-75",
                      )}
                    >
                      <span className="text-[11px] font-bold text-muted">{WEEKDAYS_SHORT[slot.weekday - 1]}</span>
                      <span className="mt-1 text-base" aria-hidden="true">
                        {slot.kind === "workout" ? "🏋️" : slot.kind === "activity" ? activityEmoji(slot.activityType) : "🌙"}
                      </span>
                      <span className="mt-1 line-clamp-1 text-[10px] font-semibold text-fg">
                        {routine ? routine.name.replace("Full Body ", "FB ") : slot.kind === "activity" ? activityLabel(slot.activityType) : "Desc."}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Nutrición estimada */}
            <Card className="grid grid-cols-3 divide-x divide-line p-3.5 text-center">
              <div>
                <p className="text-[11px] text-muted">Objetivo kcal</p>
                <p className="mt-0.5 font-display text-lg font-bold tabular">
                  {nutrition.targetDailyKcal.toLocaleString("es-ES")}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted">Proteína / día</p>
                <p className="mt-0.5 font-display text-lg font-bold tabular">{nutrition.proteinG} g</p>
              </div>
              <div>
                <p className="text-[11px] text-muted">Cardio / sem</p>
                <p className="mt-0.5 font-display text-lg font-bold tabular">{nutrition.cardioMinPerWeek} min</p>
              </div>
            </Card>

            {/* Desglose de rutinas */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Rutinas incluidas ({generated.routines.length})
              </p>
              {generated.routines.map((r, idx) => {
                const open = expandedRoutine === idx;
                return (
                  <Card key={r.key} className="overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedRoutine(open ? null : idx)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 p-3.5 text-left transition hover:bg-card-2/40"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ background: r.color }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-fg">{r.name}</span>
                          <span className="block truncate text-xs text-muted">
                            {r.exercises.length} ejercicios · {r.focus}
                          </span>
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-muted">{open ? "Ocultar" : "Ver"}</span>
                    </button>
                    {open && (
                      <ul className="divide-y divide-line border-t border-line bg-card-2/25 px-3.5 py-1 text-xs">
                        {r.exercises.map((ex) => (
                          <li key={ex.exerciseId} className="flex items-center justify-between gap-2 py-2">
                            <span className="font-medium text-fg">{ex.labelEs}</span>
                            <span className="shrink-0 text-muted tabular">
                              {ex.sets} × {ex.reps} · {ex.restSeconds}s
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                );
              })}
            </div>

            {isReturning && (
              <p className="rounded-xl bg-card-2/70 px-3.5 py-2.5 text-xs text-muted">
                Este plan sustituye la semana de tu plan actual. Tus sesiones, rutinas anteriores y objetivos de kcal manuales se conservan.
              </p>
            )}

            {error && (
              <p className="text-sm text-danger" role="alert">
                {error}
              </p>
            )}

            <div className="space-y-2 pt-1">
              <Button type="button" className="w-full" disabled={pending} onClick={handleConfirm}>
                {pending ? "Creando tu plan…" : "Empezar con este plan"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={pending}
                onClick={() => setStep(1)}
              >
                Ajustar respuestas
              </Button>
            </div>
          </section>
        )}
      </div>

      {/* Salida discreta para usuarios que ya tienen rutina */}
      {!isReturning && step <= 4 && (
        <div className="mt-8 text-center">
          <button
            type="button"
            disabled={skipping}
            onClick={handleSkip}
            className="cursor-pointer text-xs font-medium text-muted underline-offset-4 hover:text-fg hover:underline disabled:opacity-50"
          >
            {skipping ? "Entrando…" : "Ya tengo mi rutina · empezar vacío"}
          </button>
        </div>
      )}
    </div>
  );
}
