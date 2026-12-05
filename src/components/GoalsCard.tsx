"use client";

import { useActionState, useEffect, useState } from "react";
import { logBodyWeight, saveUserGoals } from "@/app/actions";
import {
  computeNutritionTargets,
  GOAL_OPTIONS,
  isGoalType,
  type GoalType,
  type UserGoalInput,
} from "@/lib/goals";
import { toast } from "./Toast";
import { Button, cx, input, label } from "./ui";

export function GoalsCard({
  user,
  initialGoal,
  weightLogs,
  today,
}: {
  user: {
    bodyWeightKg: number;
    sex: string | null;
    birthYear: number | null;
    heightCm: number | null;
  };
  initialGoal: UserGoalInput | null;
  weightLogs: { date: string; weightKg: number }[];
  today: string;
}) {
  const [goalType, setGoalType] = useState<GoalType>(
    initialGoal && isGoalType(initialGoal.goalType) ? initialGoal.goalType : "recomp",
  );
  const [weeklyRateKg, setWeeklyRateKg] = useState<string>(
    String(initialGoal?.weeklyRateKg ?? GOAL_OPTIONS[goalType].defaultRateKg),
  );
  const [mode, setMode] = useState<"auto" | "manual">(initialGoal?.targetKcalMode ?? "auto");

  const [goalState, goalAction, goalPending] = useActionState(saveUserGoals, undefined);
  const [weightState, weightAction, weightPending] = useActionState(logBodyWeight, undefined);

  useEffect(() => {
    if (goalState?.ok) toast("Objetivos actualizados");
  }, [goalState]);

  useEffect(() => {
    if (weightState?.ok) toast("Peso registrado");
  }, [weightState]);

  const age = user.birthYear ? Number(today.slice(0, 4)) - user.birthYear : null;
  const preview = computeNutritionTargets({
    sex: user.sex,
    age,
    heightCm: user.heightCm,
    weightKg: user.bodyWeightKg,
    goal: {
      goalType,
      weeklyRateKg: Number(weeklyRateKg) || 0,
      targetKcalMode: mode,
      targetDailyKcal: initialGoal?.targetDailyKcal ?? null,
      targetProteinG: initialGoal?.targetProteinG ?? null,
      targetCarbsG: initialGoal?.targetCarbsG ?? null,
      targetFatG: initialGoal?.targetFatG ?? null,
      targetCardioMinPerWeek: initialGoal?.targetCardioMinPerWeek ?? 120,
    },
  });

  const firstWeight = weightLogs[0]?.weightKg;
  const latestWeight = weightLogs[weightLogs.length - 1]?.weightKg ?? user.bodyWeightKg;
  const weightDelta =
    firstWeight !== undefined && weightLogs.length >= 2
      ? Math.round((latestWeight - firstWeight) * 10) / 10
      : null;

  return (
    <div className="space-y-4">
      <form action={goalAction} className="space-y-3.5">
        <input type="hidden" name="goalType" value={goalType} />
        <input type="hidden" name="targetKcalMode" value={mode} />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(Object.entries(GOAL_OPTIONS) as [GoalType, (typeof GOAL_OPTIONS)[GoalType]][]).map(([id, meta]) => {
            const selected = goalType === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setGoalType(id);
                  setWeeklyRateKg(String(meta.defaultRateKg));
                }}
                className={cx(
                  "flex cursor-pointer flex-col items-start rounded-xl border p-2.5 text-left transition active:scale-[.98]",
                  selected ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-card-2 text-fg hover:border-accent/40",
                )}
              >
                <span className="text-xs font-bold">
                  {meta.emoji} {meta.label}
                </span>
                <span className="mt-0.5 line-clamp-2 text-[11px] text-muted">{meta.desc}</span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl bg-surface p-3 text-xs">
          <p className="font-semibold text-fg">
            Meta diaria recomendada: <span className="text-accent-text tabular">{preview.targetDailyKcal.toLocaleString("es-ES")} kcal</span> ·{" "}
            <span className="text-mint-ink tabular">{preview.proteinG} g proteína</span>
          </p>
          <p className="mt-0.5 text-muted tabular">
            Carbos ≈ {preview.carbsG} g · Grasas ≈ {preview.fatG} g · Gasto estimado {preview.estimatedTdeeKcal.toLocaleString("es-ES")} kcal/día
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className={label} htmlFor="goal-target-weight">
              Peso objetivo (kg)
            </label>
            <input
              id="goal-target-weight"
              name="targetWeightKg"
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder={String(user.bodyWeightKg)}
              defaultValue={initialGoal?.targetWeightKg ?? ""}
              className={input}
            />
          </div>
          <div>
            <label className={label} htmlFor="goal-rate">
              Ritmo (kg/sem)
            </label>
            <input
              id="goal-rate"
              name="weeklyRateKg"
              type="number"
              step="0.05"
              inputMode="decimal"
              value={weeklyRateKg}
              onChange={(e) => setWeeklyRateKg(e.target.value)}
              className={input}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={label} htmlFor="goal-cardio">
              Cardio (min/sem)
            </label>
            <input
              id="goal-cardio"
              name="targetCardioMinPerWeek"
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min={0}
              max={1200}
              defaultValue={initialGoal?.targetCardioMinPerWeek ?? 120}
              className={input}
            />
          </div>
        </div>

        <details className="rounded-xl border border-line bg-card-2/50 p-3 text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-muted hover:text-fg">
            Personalizar macros, kcal manuales o notas para el Coach
          </summary>
          <div className="mt-3 space-y-3">
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setMode("auto")}
                className={cx(
                  "cursor-pointer rounded-lg px-2.5 py-1 font-semibold",
                  mode === "auto" ? "bg-accent text-accent-fg" : "bg-card text-muted",
                )}
              >
                Kcal automáticas
              </button>
              <button
                type="button"
                onClick={() => setMode("manual")}
                className={cx(
                  "cursor-pointer rounded-lg px-2.5 py-1 font-semibold",
                  mode === "manual" ? "bg-accent text-accent-fg" : "bg-card text-muted",
                )}
              >
                Kcal manuales
              </button>
            </div>

            {mode === "manual" && (
              <div>
                <label className={label} htmlFor="goal-manual-kcal">
                  Meta diaria manual (kcal)
                </label>
                <input
                  id="goal-manual-kcal"
                  name="targetDailyKcal"
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder={String(preview.targetDailyKcal)}
                  defaultValue={initialGoal?.targetDailyKcal ?? ""}
                  className={input}
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className={label} htmlFor="goal-protein">
                  Proteína (g)
                </label>
                <input
                  id="goal-protein"
                  name="targetProteinG"
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder={String(preview.proteinG)}
                  defaultValue={initialGoal?.targetProteinG ?? ""}
                  className={input}
                />
              </div>
              <div>
                <label className={label} htmlFor="goal-carbs">
                  Carbos (g)
                </label>
                <input
                  id="goal-carbs"
                  name="targetCarbsG"
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder={String(preview.carbsG)}
                  defaultValue={initialGoal?.targetCarbsG ?? ""}
                  className={input}
                />
              </div>
              <div>
                <label className={label} htmlFor="goal-fat">
                  Grasas (g)
                </label>
                <input
                  id="goal-fat"
                  name="targetFatG"
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder={String(preview.fatG)}
                  defaultValue={initialGoal?.targetFatG ?? ""}
                  className={input}
                />
              </div>
            </div>

            <div>
              <label className={label} htmlFor="goal-notes">
                Contexto para el Coach (lesiones, preferencias, alergias…)
              </label>
              <textarea
                id="goal-notes"
                name="contextNotes"
                rows={2}
                defaultValue={initialGoal?.contextNotes ?? ""}
                placeholder="Ej: molestia leve en hombro derecho, entreno en gimnasio comercial, no tomo lactosa…"
                className="w-full rounded-xl border border-line bg-card p-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
              />
            </div>
          </div>
        </details>

        {goalState?.error && <p className="text-sm text-danger">{goalState.error}</p>}
        <Button disabled={goalPending}>Guardar objetivos</Button>
      </form>

      <div className="border-t border-line pt-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted">Registro rápido de peso</span>
          <span className="text-xs font-semibold tabular">
            Actual: {latestWeight} kg
            {weightDelta !== null && (
              <span className={cx("ml-1.5", weightDelta <= 0 ? "text-good" : "text-muted")}>
                ({weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg últ. registros)
              </span>
            )}
          </span>
        </div>
        <form action={weightAction} className="flex items-end gap-2">
          <input type="hidden" name="date" value={today} />
          <div className="flex-1">
            <label className={label} htmlFor="quick-weight-kg">
              Peso de hoy (kg)
            </label>
            <input
              id="quick-weight-kg"
              name="weightKg"
              type="number"
              step="0.1"
              inputMode="decimal"
              defaultValue={user.bodyWeightKg}
              className={input}
            />
          </div>
          <Button variant="secondary" disabled={weightPending}>
            Anotar peso
          </Button>
        </form>
      </div>
    </div>
  );
}
