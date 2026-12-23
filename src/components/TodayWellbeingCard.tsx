"use client";

import { useState } from "react";
import {
  isUnwellStatus,
  wellbeingPrimaryEmoji,
  wellbeingSeverityMeta,
  wellbeingStatusMeta,
  wellbeingTagMeta,
  type WellbeingLogEntry,
} from "@/lib/wellbeing";
import { WellbeingSheet } from "./WellbeingSheet";
import { Pill, cx } from "./ui";

/**
 * Tarjeta interactiva en la pantalla Hoy (debajo del anillo y encima del plan de la semana).
 * Permite registrar o editar cómo ha ido el día en cualquier momento con el Bottom Sheet adaptativo.
 */
export function TodayWellbeingCard({
  date,
  log,
}: {
  date: string;
  log: WellbeingLogEntry | null;
}) {
  const [open, setOpen] = useState(false);

  const unwell = log ? isUnwellStatus(log.status) : false;
  const statusMeta = log ? wellbeingStatusMeta(log.status) : null;
  const emoji = log ? wellbeingPrimaryEmoji(log) : "✨";

  return (
    <>
      <section
        aria-label="Bienestar de hoy"
        className={cx(
          "rounded-3xl border px-4 py-3.5 transition-colors md:px-[18px] md:py-4",
          !log
            ? "border-accent/35 bg-accent-soft/60"
            : unwell
              ? "border-warn/40 bg-warn-soft/75"
              : statusMeta?.isPositive
                ? "border-good/30 bg-mint/60"
                : "border-line bg-surface",
        )}
      >
        {!log ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-[16px] font-bold leading-snug text-fg">
                ✨ ¿Cómo te encuentras hoy?
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Registra tu energía, hábitos o si estás enfermo sin esperar al aviso.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex h-10 shrink-0 cursor-pointer items-center rounded-full bg-accent px-4 text-xs font-bold text-accent-fg transition hover:brightness-110 active:scale-[.98]"
            >
              Registrar
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-lg leading-none" aria-hidden="true">
                    {emoji}
                  </span>
                  <h2 className="font-display text-[16px] font-bold text-fg">
                    Hoy: {statusMeta?.label}
                  </h2>
                  {log.energy !== null && (
                    <span className="text-xs font-semibold text-muted tabular">
                      · Energía {log.energy}/5
                    </span>
                  )}
                  {unwell && log.severity && (
                    <Pill>{wellbeingSeverityMeta(log.severity).label}</Pill>
                  )}
                </div>
                {log.notes && (
                  <p className="line-clamp-2 text-xs text-muted">{log.notes}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full border border-line bg-card px-3 text-xs font-semibold text-fg transition hover:bg-card-2"
              >
                Editar
              </button>
            </div>

            {log.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {log.tags.map((t) => {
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

            {unwell && (
              <p className="text-xs text-muted">
                Recupérate tranquilo · no penaliza tu cumplimiento del plan.
              </p>
            )}
          </div>
        )}
      </section>

      <WellbeingSheet
        open={open}
        date={date}
        initial={log}
        title={log ? "Editar bienestar de hoy" : "¿Cómo te encuentras hoy?"}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
