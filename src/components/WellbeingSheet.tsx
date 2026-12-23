"use client";

import { useEffect, useState, useTransition } from "react";
import { deleteWellbeingLog, upsertWellbeingLog } from "@/app/actions";
import {
  ENERGY_LABELS,
  NEGATIVE_WELLBEING_TAGS,
  POSITIVE_WELLBEING_TAGS,
  WELLBEING_SEVERITY_LIST,
  WELLBEING_STATUS_LIST,
  isUnwellStatus,
  wellbeingTagMeta,
  type WellbeingLogEntry,
  type WellbeingSeverity,
  type WellbeingStatus,
  type WellbeingTag,
} from "@/lib/wellbeing";
import { toast } from "./Toast";
import { Button, cx, input, label } from "./ui";

const DEFAULT_ENERGY_BY_STATUS: Record<WellbeingStatus, number> = {
  great: 5,
  good: 4,
  okay: 3,
  low_energy: 2,
  sick: 2,
  injured: 3,
};

/** Formulario adaptativo de bienestar diario (usado en el Bottom Sheet y en /cierre). */
export function WellbeingForm({
  date,
  initial,
  onSaved,
  onCancel,
  saveLabel = "Guardar",
}: {
  date: string;
  initial?: WellbeingLogEntry | null;
  onSaved?: () => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  const [status, setStatus] = useState<WellbeingStatus>(initial?.status ?? "good");
  const [energy, setEnergy] = useState<number>(initial?.energy ?? DEFAULT_ENERGY_BY_STATUS[initial?.status ?? "good"]);
  const [severity, setSeverity] = useState<WellbeingSeverity>(initial?.severity ?? "moderate");
  const [tags, setTags] = useState<WellbeingTag[]>(initial?.tags ?? []);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [showOtherTags, setShowOtherTags] = useState(false);
  const [pending, start] = useTransition();

  const unwell = isUnwellStatus(status);
  const isPositiveStatus = status === "great" || status === "good";
  const isNeutralOrLow = status === "okay" || status === "low_energy";

  const hasSelectedPositive = tags.some((t) => wellbeingTagMeta(t)?.polarity === "positive");
  const hasSelectedNegative = tags.some((t) => wellbeingTagMeta(t)?.polarity === "negative");

  const showNegativeGroup = unwell || isNeutralOrLow || showOtherTags || hasSelectedNegative;
  const showPositiveGroup = isPositiveStatus || isNeutralOrLow || showOtherTags || hasSelectedPositive;

  function handleSelectStatus(next: WellbeingStatus) {
    setStatus(next);
    // Ajusta la energía sugerida si aún no había registro previo.
    if (!initial) {
      setEnergy(DEFAULT_ENERGY_BY_STATUS[next]);
    }
    setShowOtherTags(false);
  }

  function toggleTag(tag: WellbeingTag) {
    setTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 10) return prev;
      return [...prev, tag];
    });
  }

  function handleSave() {
    start(async () => {
      try {
        const res = await upsertWellbeingLog({
          date,
          status,
          energy,
          tags,
          severity: unwell ? severity : null,
          notes,
        });
        if (!res.ok) {
          toast(res.error, "danger");
          return;
        }
        toast(initial ? "Registro del día actualizado" : "Bienestar del día guardado");
        onSaved?.();
      } catch {
        toast("No se pudo guardar el registro", "danger");
      }
    });
  }

  function handleDelete() {
    start(async () => {
      try {
        const res = await deleteWellbeingLog(date);
        if (!res.ok) {
          toast(res.error, "danger");
          return;
        }
        toast("Registro eliminado");
        onSaved?.();
      } catch {
        toast("No se pudo eliminar el registro", "danger");
      }
    });
  }

  return (
    <div className="space-y-4">
      {/* 1. Estado del día */}
      <div>
        <p className={label}>¿Cómo ha ido el día?</p>
        <div className="grid grid-cols-3 gap-2">
          {WELLBEING_STATUS_LIST.map(([key, meta]) => {
            const active = status === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectStatus(key)}
                className={cx(
                  "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-semibold transition-colors",
                  active
                    ? meta.isUnwell
                      ? "border-warn bg-warn-soft text-fg ring-1 ring-warn/50"
                      : "border-accent bg-accent-soft text-accent-ink ring-1 ring-accent/50"
                    : "border-line bg-card text-muted hover:bg-card-2 hover:text-fg",
                )}
              >
                <span className="text-xl leading-none" aria-hidden="true">
                  {meta.emoji}
                </span>
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Bloque adaptativo según estado */}
      <div className="space-y-3.5 rounded-2xl border border-line bg-surface p-3.5">
        {/* Intensidad solo si enfermo o lesionado */}
        {unwell && (
          <div>
            <p className={label}>Intensidad del malestar</p>
            <div className="grid grid-cols-3 gap-2">
              {WELLBEING_SEVERITY_LIST.map(([key, meta]) => {
                const active = severity === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSeverity(key)}
                    className={cx(
                      "flex h-9 cursor-pointer items-center justify-center rounded-xl border text-xs font-semibold transition-colors",
                      active
                        ? "border-warn bg-warn-soft text-fg"
                        : "border-line bg-card text-muted hover:bg-card-2 hover:text-fg",
                    )}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Nivel de energía 1..5 */}
        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-muted">Nivel de energía</span>
            <span className="font-semibold text-fg tabular">
              {energy}/5 · {ENERGY_LABELS[energy]}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={energy === n}
                onClick={() => setEnergy(n)}
                className={cx(
                  "h-9 cursor-pointer rounded-xl border text-xs font-bold tabular transition-colors",
                  energy === n
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-line bg-card text-muted hover:bg-card-2 hover:text-fg",
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Etiquetas negativas / síntomas */}
        {showNegativeGroup && (
          <div>
            <p className={label}>
              {unwell ? "¿Qué síntomas o causa?" : "¿Algo te ha restado energía?"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {NEGATIVE_WELLBEING_TAGS.map(([key, meta]) => {
                const active = tags.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(key)}
                    className={cx(
                      "inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                      active
                        ? "border-warn bg-warn-soft font-semibold text-fg"
                        : "border-line bg-card text-muted hover:bg-card-2 hover:text-fg",
                    )}
                  >
                    <span aria-hidden="true">{meta.emoji}</span>
                    <span>{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Etiquetas positivas / hábitos */}
        {showPositiveGroup && (
          <div>
            <p className={label}>¿Qué hiciste hoy que te sienta bien?</p>
            <div className="flex flex-wrap gap-1.5">
              {POSITIVE_WELLBEING_TAGS.map(([key, meta]) => {
                const active = tags.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(key)}
                    className={cx(
                      "inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                      active
                        ? "border-good/60 bg-mint font-semibold text-mint-ink"
                        : "border-line bg-card text-muted hover:bg-card-2 hover:text-fg",
                    )}
                  >
                    <span aria-hidden="true">{meta.emoji}</span>
                    <span>{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Enlace discreto para desplegar el otro grupo de etiquetas si el usuario quiere mezclarlos */}
        {!isNeutralOrLow && !showOtherTags && (unwell ? !hasSelectedPositive : !hasSelectedNegative) && (
          <button
            type="button"
            onClick={() => setShowOtherTags(true)}
            className="cursor-pointer text-xs font-semibold text-accent-text hover:underline"
          >
            {unwell ? "+ Añadir también hábitos positivos" : "+ Añadir algo que te restó energía"}
          </button>
        )}

        {/* Nota opcional */}
        <div>
          <label className={label} htmlFor={`wellbeing-notes-${date}`}>
            Nota breve (opcional)
          </label>
          <textarea
            id={`wellbeing-notes-${date}`}
            rows={2}
            maxLength={500}
            className={cx(input, "h-auto resize-none py-2")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              unwell
                ? "Ej.: gastroenteritis, muy débil y sin fuerza para ir al gimnasio"
                : "Ej.: dormí 8h, entrené con energía y salí a caminar al sol"
            }
          />
        </div>
      </div>

      {unwell && (
        <p className="text-xs text-muted">
          Si tenías gimnasio o actividad planificada este día, se cancela automáticamente en el calendario y queda registrado como recuperación (sin penalizar tu cumplimiento).
        </p>
      )}

      {/* Acciones */}
      <div className="flex flex-wrap items-center gap-2">
        {onCancel && (
          <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
        )}
        {initial && (
          <Button type="button" variant="ghost" size="sm" onClick={handleDelete} disabled={pending}>
            Quitar registro
          </Button>
        )}
        <Button type="button" size="sm" className="ml-auto" onClick={handleSave} disabled={pending}>
          {pending ? "Guardando…" : saveLabel}
        </Button>
      </div>
    </div>
  );
}

/** Bottom Sheet (móvil) / diálogo centrado (escritorio) para el registro rápido de bienestar. */
export function WellbeingSheet({
  open,
  date,
  initial,
  title = "Check-in de bienestar",
  subtitle = "Las preguntas se adaptan según cómo te encuentres.",
  onClose,
}: {
  open: boolean;
  date: string;
  initial?: WellbeingLogEntry | null;
  title?: string;
  subtitle?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="gp-fade-up max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-card px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:max-w-md sm:rounded-3xl sm:border sm:p-5">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold leading-tight">{title}</h2>
            <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition hover:bg-card-2 hover:text-fg"
          >
            ✕
          </button>
        </div>

        <WellbeingForm
          key={`${date}-${initial?.status ?? "new"}-${initial?.energy ?? ""}-${initial?.severity ?? ""}-${initial?.tags.join(",") ?? ""}-${initial?.notes ?? ""}`}
          date={date}
          initial={initial}
          onSaved={onClose}
          onCancel={onClose}
          saveLabel="Guardar check-in"
        />
      </div>
    </div>
  );
}
