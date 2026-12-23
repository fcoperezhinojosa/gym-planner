"use client";

import { useActionState, useEffect, useState } from "react";
import { logIntake } from "@/app/actions";
import {
  isUnwellStatus,
  wellbeingPrimaryEmoji,
  wellbeingSeverityMeta,
  wellbeingStatusMeta,
  wellbeingTagMeta,
  type WellbeingLogEntry,
} from "@/lib/wellbeing";
import { ActivityForm, type WalkingMeasure } from "./ActivityForm";
import { WellbeingForm } from "./WellbeingSheet";
import { toast } from "./Toast";
import { Button, Card, Pill, cx, input, label } from "./ui";

const PRESETS: { id: string; label: string; type: string; measure?: WalkingMeasure }[] = [
  { id: "steps", label: "🚶 Pasos", type: "walking", measure: "steps" },
  { id: "walk-km", label: "🚶 Caminar (km)", type: "walking", measure: "km" },
  { id: "running", label: "🏃 Correr", type: "running" },
  { id: "padel", label: "🎾 Pádel", type: "padel" },
  { id: "cycling", label: "🚴 Bici", type: "cycling" },
  { id: "other", label: "✨ Otra", type: "other" },
];

function QuickIntakeCardInner({
  today,
  currentKcal,
  defaultIntake,
}: {
  today: string;
  currentKcal: number | null;
  defaultIntake: number | null;
}) {
  const [state, action, pending] = useActionState(logIntake, undefined);
  const [value, setValue] = useState(currentKcal !== null ? String(currentKcal) : "");

  useEffect(() => {
    if (state?.ok) toast("Kcal de hoy guardadas");
  }, [state]);

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Kcal comidas hoy</h2>
          <p className="text-xs text-muted">Registra lo que has comido para calcular tu balance diario.</p>
        </div>
        {currentKcal !== null && (
          <span className="shrink-0 rounded-full bg-good/15 px-2.5 py-1 text-xs font-semibold text-good tabular">
            {currentKcal.toLocaleString("es-ES")} kcal
          </span>
        )}
      </div>

      <form action={action} className="space-y-3">
        <input type="hidden" name="date" value={today} />
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label className={label} htmlFor="quick-intake-kcal">
              Total de hoy (kcal)
            </label>
            <input
              id="quick-intake-kcal"
              name="kcal"
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min={0}
              max={15000}
              placeholder={defaultIntake ? String(defaultIntake) : "2200"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={input}
            />
          </div>
          <Button disabled={pending}>Guardar</Button>
        </div>

        {defaultIntake && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setValue(String(defaultIntake))}
              className="cursor-pointer rounded-full border border-line bg-card-2 px-3 py-1 text-xs font-medium text-muted hover:border-accent hover:text-fg"
            >
              Usar habitual ({defaultIntake.toLocaleString("es-ES")} kcal)
            </button>
          </div>
        )}

        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
        {state?.ok && <p className="text-sm text-good">Guardado ✓</p>}
      </form>
    </Card>
  );
}

export function QuickIntakeCard(props: {
  today: string;
  currentKcal: number | null;
  defaultIntake: number | null;
}) {
  return <QuickIntakeCardInner key={`${props.today}|${props.currentKcal ?? ""}`} {...props} />;
}

export function QuickActivityCard({
  today,
  bodyWeightKg,
  heightCm,
}: {
  today: string;
  bodyWeightKg: number;
  heightCm: number | null;
}) {
  const [preset, setPreset] = useState(PRESETS[0]);

  return (
    <Card className="space-y-4 p-4">
      <div>
        <h2 className="font-semibold">Añadir actividad de hoy</h2>
        <p className="text-xs text-muted">Caminar (pasos o km), correr, pádel, bici… elige un atajo o ajusta los datos.</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPreset(p)}
            className={cx(
              "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              preset.id === p.id
                ? "border-accent bg-accent-soft font-semibold text-accent-ink"
                : "border-line bg-card text-muted hover:text-fg",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <ActivityForm
        today={today}
        bodyWeightKg={bodyWeightKg}
        heightCm={heightCm}
        defaultType={preset.type}
        defaultMeasure={preset.measure ?? "minutes"}
      />
    </Card>
  );
}

/** Tarjeta de bienestar diario en /cierre (abierta por defecto si aún no se ha registrado hoy). */
export function QuickWellbeingCard({
  today,
  initial,
}: {
  today: string;
  initial: WellbeingLogEntry | null;
}) {
  const [editing, setEditing] = useState(!initial);

  if (!editing && initial) {
    const statusMeta = wellbeingStatusMeta(initial.status);
    const unwell = isUnwellStatus(initial.status);
    const emoji = wellbeingPrimaryEmoji(initial);
    return (
      <Card
        className={cx(
          "space-y-2.5 p-4",
          unwell
            ? "border-warn/40 bg-warn-soft/75"
            : statusMeta.isPositive
              ? "border-good/30 bg-mint/55"
              : "",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-lg leading-none" aria-hidden="true">
                {emoji}
              </span>
              <h2 className="font-semibold">Bienestar hoy: {statusMeta.label}</h2>
              {initial.energy !== null && (
                <span className="text-xs font-semibold text-muted tabular">
                  · Energía {initial.energy}/5
                </span>
              )}
              {unwell && initial.severity && (
                <Pill>{wellbeingSeverityMeta(initial.severity).label}</Pill>
              )}
            </div>
            {initial.notes && <p className="text-xs text-muted">{initial.notes}</p>}
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(true)}>
            Editar
          </Button>
        </div>

        {initial.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {initial.tags.map((t) => {
              const meta = wellbeingTagMeta(t);
              if (!meta) return null;
              return (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-full bg-card/85 px-2.5 py-0.5 text-xs font-medium text-fg ring-1 ring-line"
                >
                  <span aria-hidden="true">{meta.emoji}</span>
                  <span>{meta.shortLabel}</span>
                </span>
              );
            })}
          </div>
        )}
      </Card>
    );
  }

  return (
    <Card className="space-y-3 p-4">
      <div>
        <h2 className="font-semibold">¿Cómo ha ido el día?</h2>
        <p className="text-xs text-muted">
          Apunta tu estado, energía, hábitos o si estás enfermo para ver qué te va bien a lo largo del año.
        </p>
      </div>
      <WellbeingForm
        key={`${today}-${initial?.status ?? "new"}-${initial?.energy ?? ""}-${initial?.severity ?? ""}-${initial?.tags.join(",") ?? ""}-${initial?.notes ?? ""}`}
        date={today}
        initial={initial}
        onSaved={() => setEditing(false)}
        onCancel={initial ? () => setEditing(false) : undefined}
        saveLabel="Guardar bienestar"
      />
    </Card>
  );
}
