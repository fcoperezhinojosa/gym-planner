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
import { cx } from "./ui";

const ICON = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

function PlusIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" strokeWidth={2.5} {...ICON}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" strokeWidth={2.2} {...ICON}>
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
}

/**
 * Tarjeta compacta de bienestar en el dúo bento de Hoy (debajo del plan de la semana).
 * Abre el Bottom Sheet adaptativo para registrar o editar cómo ha ido el día.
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
  const emoji = log ? wellbeingPrimaryEmoji(log) : null;
  const energy = log?.energy ?? null;

  const summaryParts: string[] = [];
  if (log) {
    const tagLabels = log.tags
      .map((t) => wellbeingTagMeta(t)?.shortLabel)
      .filter((label): label is string => Boolean(label));
    if (tagLabels.length > 0) summaryParts.push(tagLabels.slice(0, 2).join(" · "));
    if (unwell && log.severity) summaryParts.push(wellbeingSeverityMeta(log.severity).label);
    if (unwell) summaryParts.push("No penaliza");
    else if (summaryParts.length === 0 && log.notes) summaryParts.push(log.notes);
  }
  const summaryText = summaryParts.join(" · ");

  const filledDotClass = unwell
    ? "bg-warn"
    : statusMeta?.isPositive
      ? "bg-good"
      : "bg-[var(--hoy-wb-accent)]";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={log ? `Bienestar de hoy: ${statusMeta?.label}. Editar` : "Bienestar de hoy: sin registrar. Registrar"}
        className="flex min-h-[144px] w-full cursor-pointer flex-col justify-between rounded-[22px] border border-[var(--hoy-wb-border)] bg-[var(--hoy-wb-bg)] p-3.5 text-left [box-shadow:var(--hoy-wb-shadow)] transition hover:border-[var(--hoy-wb-accent)]/50 active:scale-[.99] md:min-h-[164px] md:rounded-[26px] md:p-[18px]"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-[var(--hoy-wb-ink)]">Cómo estás</span>
          <span
            aria-hidden="true"
            className={cx(
              "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full md:h-8 md:w-8",
              log
                ? "border border-[var(--hoy-wb-border)] bg-card/70 text-[var(--hoy-wb-ink)]"
                : "bg-[var(--hoy-wb-accent)] text-white",
            )}
          >
            {log ? <EditIcon /> : <PlusIcon />}
          </span>
        </div>

        {!log ? (
          <div className="my-1.5 space-y-0.5">
            <span className="block font-display text-[17px] font-bold leading-snug text-fg md:text-[19px]">
              ¿Qué tal hoy?
            </span>
            <p className="text-[11px] leading-tight text-[var(--hoy-wb-sub)] md:text-xs">
              Energía, hábitos o salud
            </p>
          </div>
        ) : (
          <div className="my-1.5 min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              {emoji && (
                <span className="text-lg leading-none" aria-hidden="true">
                  {emoji}
                </span>
              )}
              <span className="truncate font-display text-[17px] font-bold leading-tight text-fg md:text-[19px]">
                {statusMeta?.label}
              </span>
            </div>
            {summaryText && (
              <p className="line-clamp-2 text-[11px] leading-tight text-[var(--hoy-wb-sub)] md:text-xs">
                {summaryText}
              </p>
            )}
          </div>
        )}

        <div className="flex w-full items-center justify-between gap-1.5 pt-1">
          <span className="text-[11px] font-semibold text-[var(--hoy-wb-sub)]">Energía</span>
          <div className="flex items-center gap-1.5">
            <span
              role="img"
              aria-label={energy !== null ? `Energía ${energy} de 5` : "Energía sin registrar"}
              className="flex gap-1"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <span
                  key={n}
                  className={cx(
                    "h-2 w-2 rounded-full md:h-2.5 md:w-2.5",
                    energy !== null && n <= energy ? filledDotClass : "bg-[var(--hoy-wb-dot-empty)]",
                  )}
                />
              ))}
            </span>
            <span className="text-[11px] font-semibold text-[var(--hoy-wb-sub)] tabular">
              {energy !== null ? `${energy}/5` : "—/5"}
            </span>
          </div>
        </div>
      </button>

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
