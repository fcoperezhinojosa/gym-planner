"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MONTHS } from "@/lib/labels";
import {
  WELLBEING_TAGS,
  summarizeWellbeingPeriod,
  wellbeingSeverityMeta,
  type WellbeingLogEntry,
} from "@/lib/wellbeing";
import { Card, Pill, cx } from "./ui";

function formatShortDate(iso: string) {
  const day = Number(iso.slice(8));
  const monthIdx = Number(iso.slice(5, 7)) - 1;
  return `${day} ${MONTHS[monthIdx]?.slice(0, 3).toLowerCase() ?? ""}`;
}

export function WellbeingSummaryCard({
  logs,
  trainedDates,
  today,
}: {
  logs: WellbeingLogEntry[];
  trainedDates: string[];
  today: string;
}) {
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));

  const trainedDateSet = useMemo(() => new Set(trainedDates), [trainedDates]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const l of logs) {
      const y = Number(l.date.slice(0, 4));
      if (Number.isFinite(y)) years.add(y);
    }
    return [...years].sort((a, b) => a - b);
  }, [logs, currentYear]);

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [viewMode, setViewMode] = useState<"year" | "month">("year");
  const [chartMetric, setChartMetric] = useState<"unwell" | "energy">("unwell");

  const yearSummary = useMemo(
    () => summarizeWellbeingPeriod(logs, trainedDateSet, selectedYear),
    [logs, trainedDateSet, selectedYear],
  );
  const monthSummary = useMemo(
    () => summarizeWellbeingPeriod(logs, trainedDateSet, currentYear, currentMonth),
    [logs, trainedDateSet, currentYear, currentMonth],
  );

  const activeSummary = viewMode === "month" && selectedYear === currentYear ? monthSummary : yearSummary;
  const maxMonthUnwell = Math.max(1, ...yearSummary.byMonth.map((m) => m.unwellDays));
  const minYear = availableYears[0];
  const maxYear = availableYears[availableYears.length - 1];

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">Bienestar y salud</h2>
          <p className="text-xs text-muted">
            Resumen mensual y anual de días enfermo, energía y hábitos (
            {viewMode === "month" && selectedYear === currentYear ? MONTHS[currentMonth - 1] : selectedYear})
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedYear === currentYear && (
            <div className="inline-flex rounded-full border border-line bg-card p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("month")}
                className={cx(
                  "cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors",
                  viewMode === "month" ? "bg-accent text-accent-fg" : "text-muted hover:text-fg",
                )}
              >
                Mes
              </button>
              <button
                type="button"
                onClick={() => setViewMode("year")}
                className={cx(
                  "cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors",
                  viewMode === "year" ? "bg-accent text-accent-fg" : "text-muted hover:text-fg",
                )}
              >
                Año
              </button>
            </div>
          )}

          <div className="inline-flex items-center gap-0.5 rounded-full border border-line bg-card px-1 py-0.5 text-xs">
            <button
              type="button"
              disabled={selectedYear <= minYear}
              aria-label="Año anterior"
              onClick={() => {
                setSelectedYear((y) => y - 1);
                setViewMode("year");
              }}
              className="cursor-pointer rounded-full px-1.5 py-0.5 hover:bg-card-2 disabled:opacity-30"
            >
              ←
            </button>
            <span className="px-1 font-semibold tabular">{selectedYear}</span>
            <button
              type="button"
              disabled={selectedYear >= maxYear}
              aria-label="Año siguiente"
              onClick={() => setSelectedYear((y) => y + 1)}
              className="cursor-pointer rounded-full px-1.5 py-0.5 hover:bg-card-2 disabled:opacity-30"
            >
              →
            </button>
          </div>
        </div>
      </div>

      {/* KPIs principales */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl bg-card-2 px-3 py-2">
          <p className="text-[11px] text-muted">Veces enfermo</p>
          <p className="font-display text-2xl font-bold tabular">
            {activeSummary.episodeCount}{" "}
            <span className="text-xs font-normal text-muted">
              {activeSummary.episodeCount === 1 ? "episodio" : "episodios"}
            </span>
          </p>
        </div>
        <div className="rounded-xl bg-card-2 px-3 py-2">
          <p className="text-[11px] text-muted">Días enfermo</p>
          <p className="font-display text-2xl font-bold tabular">
            {activeSummary.unwellDays}{" "}
            {activeSummary.longestEpisodeDays > 1 && (
              <span className="text-xs font-normal text-muted">
                · máx {activeSummary.longestEpisodeDays} d
              </span>
            )}
          </p>
        </div>
        <div className="rounded-xl bg-card-2 px-3 py-2">
          <p className="text-[11px] text-muted">Días bien / genial</p>
          <p className="font-display text-2xl font-bold tabular">
            {activeSummary.goodPct !== null ? `${activeSummary.goodPct}%` : "—"}
            {activeSummary.totalLoggedDays > 0 && (
              <span className="ml-1 text-xs font-normal text-muted">
                ({activeSummary.goodDays}/{activeSummary.totalLoggedDays})
              </span>
            )}
          </p>
        </div>
        <div className="rounded-xl bg-card-2 px-3 py-2">
          <p className="text-[11px] text-muted">Energía media</p>
          <p className="font-display text-2xl font-bold tabular">
            {activeSummary.avgEnergy !== null ? `${activeSummary.avgEnergy}/5` : "—"}
          </p>
        </div>
      </div>

      {/* Distribución por meses (vista anual) */}
      {viewMode === "year" && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">
              {chartMetric === "unwell"
                ? `Días enfermo por mes en ${selectedYear}`
                : `Energía media por mes en ${selectedYear}`}
            </p>
            <div className="inline-flex rounded-full border border-line bg-surface p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setChartMetric("unwell")}
                className={cx(
                  "cursor-pointer rounded-full px-2 py-0.5 transition-colors",
                  chartMetric === "unwell" ? "bg-card font-semibold text-fg shadow-xs" : "text-muted",
                )}
              >
                Enfermo
              </button>
              <button
                type="button"
                onClick={() => setChartMetric("energy")}
                className={cx(
                  "cursor-pointer rounded-full px-2 py-0.5 transition-colors",
                  chartMetric === "energy" ? "bg-card font-semibold text-fg shadow-xs" : "text-muted",
                )}
              >
                Energía
              </button>
            </div>
          </div>

          <div className="grid h-24 grid-cols-12 items-end gap-1 rounded-xl bg-card-2/60 px-2 pb-2 pt-3">
            {yearSummary.byMonth.map((b) => {
              const isCurrent = selectedYear === currentYear && b.month === currentMonth;
              const isUnwellMetric = chartMetric === "unwell";
              const value = isUnwellMetric ? b.unwellDays : b.avgEnergy;
              const hasValue = value !== null && value > 0;
              const heightPct = isUnwellMetric
                ? b.unwellDays > 0
                  ? Math.max(16, Math.round((b.unwellDays / maxMonthUnwell) * 100))
                  : 5
                : b.avgEnergy !== null
                  ? Math.max(16, Math.round((b.avgEnergy / 5) * 100))
                  : 5;

              const title = isUnwellMetric
                ? `${b.label}: ${b.unwellDays} ${b.unwellDays === 1 ? "día enfermo" : "días enfermo"}${b.episodes > 0 ? ` (${b.episodes} ${b.episodes === 1 ? "episodio" : "episodios"})` : ""}`
                : `${b.label}: ${b.avgEnergy !== null ? `energía media ${b.avgEnergy}/5 (${b.loggedDays} registros)` : "sin registros"}`;

              return (
                <Link
                  key={b.month}
                  href={`/calendario?m=${selectedYear}-${String(b.month).padStart(2, "0")}-01`}
                  title={title}
                  className="group flex h-full flex-col items-center justify-end gap-1"
                >
                  {hasValue && (
                    <span className="text-[10px] font-semibold leading-none text-muted tabular">
                      {value}
                    </span>
                  )}
                  <span
                    className={cx(
                      "w-full rounded-t transition-opacity group-hover:opacity-80",
                      hasValue
                        ? isUnwellMetric
                          ? "bg-warn"
                          : "bg-accent"
                        : "bg-line/70",
                    )}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span
                    className={cx(
                      "text-[10px] leading-none",
                      isCurrent ? "font-bold text-accent-text" : "text-muted",
                    )}
                  >
                    {b.shortLabel.slice(0, 1)}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {activeSummary.totalLoggedDays === 0 ? (
        <p className="rounded-xl bg-card-2/60 px-3 py-3 text-sm text-muted">
          Aún no hay registros de bienestar en este periodo. Puedes apuntar cómo te encuentras desde Hoy, Cierre del día o cualquier día del Calendario.
        </p>
      ) : (
        <div className="space-y-4">
          {/* Qué te sienta bien vs. qué te frena */}
          {(activeSummary.helpfulFactors.length > 0 || activeSummary.hinderingFactors.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 rounded-2xl border border-good/25 bg-mint/40 p-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-mint-ink">
                  ✅ Qué te sienta bien
                </h3>
                {activeSummary.helpfulFactors.length === 0 ? (
                  <p className="text-xs text-muted">
                    Marca hábitos como «Buen sueño» o «Paseo / sol» para descubrir qué eleva tu energía.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {activeSummary.helpfulFactors.slice(0, 5).map((f) => (
                      <li
                        key={f.tag}
                        className="flex items-center justify-between gap-2 rounded-lg bg-card/80 px-2.5 py-1.5"
                      >
                        <span className="flex items-center gap-1.5 truncate font-medium text-fg">
                          <span aria-hidden="true">{f.emoji}</span>
                          <span className="truncate">{f.label}</span>
                        </span>
                        <span className="shrink-0 text-muted tabular">
                          {f.goodPct}% bien · {f.days} d
                          {f.trainedDays > 0 ? ` · ${f.trainedDays} gym` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2 rounded-2xl border border-warn/30 bg-warn-soft/50 p-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-warn">
                  ⚠️ Qué te frena o afecta
                </h3>
                {activeSummary.hinderingFactors.length === 0 ? (
                  <p className="text-xs text-muted">
                    Sin factores negativos ni síntomas registrados en este periodo.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {activeSummary.hinderingFactors.slice(0, 5).map((f) => (
                      <li
                        key={f.tag}
                        className="flex items-center justify-between gap-2 rounded-lg bg-card/80 px-2.5 py-1.5"
                      >
                        <span className="flex items-center gap-1.5 truncate font-medium text-fg">
                          <span aria-hidden="true">{f.emoji}</span>
                          <span className="truncate">{f.label}</span>
                        </span>
                        <span className="shrink-0 text-muted tabular">
                          {f.lowOrUnwellPct}% bajo/malo · {f.days} d
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Motivos y episodios de enfermedad */}
          {activeSummary.episodes.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Motivos de baja / enfermedad
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {activeSummary.byIllnessTag.map((row) => (
                    <li
                      key={row.tag}
                      className="flex items-center justify-between gap-2 rounded-lg bg-card-2 px-2.5 py-1.5"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span aria-hidden="true">{row.emoji}</span>
                        <span className="truncate font-medium">{row.label}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted tabular">
                        {row.episodes} {row.episodes === 1 ? "vez" : "veces"} · {row.days} d
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Episodios recientes
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {activeSummary.episodes.slice(0, 6).map((ep) => {
                    const tagMeta = WELLBEING_TAGS[ep.primaryTag];
                    const sev = wellbeingSeverityMeta(ep.maxSeverity);
                    const rangeLabel =
                      ep.startDate === ep.endDate
                        ? formatShortDate(ep.startDate)
                        : `${formatShortDate(ep.startDate)} – ${formatShortDate(ep.endDate)}`;
                    return (
                      <li key={`${ep.startDate}-${ep.endDate}`}>
                        <Link
                          href={`/calendario?m=${ep.startDate.slice(0, 7)}-01&d=${ep.startDate}`}
                          className="block rounded-lg bg-card-2 px-2.5 py-2 transition-colors hover:bg-line/60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 truncate font-medium">
                              <span aria-hidden="true">{tagMeta.emoji}</span>
                              <span className="truncate">{tagMeta.label}</span>
                            </span>
                            <Pill>
                              {ep.dayCount} {ep.dayCount === 1 ? "día" : "días"}
                            </Pill>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                            <span>{rangeLabel}</span>
                            <span>·</span>
                            <span>{sev.label}</span>
                          </div>
                          {ep.notes.length > 0 && (
                            <p className="mt-1 line-clamp-1 text-xs text-muted">
                              {ep.notes.join(" · ")}
                            </p>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
