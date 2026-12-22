"use client";

import { useState } from "react";
import { monotonePath, niceTicks } from "@/lib/chart-scale";
import { cx } from "./ui";

/*
 * Gráficas en HTML + SVG, sin librería: se pintan ya en el HTML del servidor (no esperan a que
 * cargue JavaScript) y ahorran ~360 KB frente a Recharts. Todo se posiciona en %, así que no hace
 * falta medir el contenedor.
 */

type BarSeries = { key: string; name: string; color: string; opacity?: number; values: number[] };
type LineSeries = { key: string; name: string; color: string; values: (number | null)[] };

const fmt = (n: number) => Math.round(n).toLocaleString("es-ES");

function Swatch({ color, line, opacity }: { color: string; line?: boolean; opacity?: number }) {
  return <span className={cx("inline-block shrink-0", line ? "h-0.5 w-4 rounded" : "h-2.5 w-2.5 rounded-sm")} style={{ background: color, opacity }} />;
}

function Plot({
  labels,
  bars = [],
  lines = [],
  ticks,
  heightClass,
  axisWidth,
  gap = 28,
  formatTick = (v) => String(v),
  ariaLabel,
  tooltip,
}: {
  labels: string[];
  bars?: BarSeries[];
  lines?: LineSeries[];
  ticks: number[];
  heightClass: string;
  axisWidth: number;
  /** % de cada columna que queda libre entre barras. */
  gap?: number;
  formatTick?: (v: number) => string;
  ariaLabel: string;
  tooltip: (i: number) => React.ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const n = labels.length;
  const lo = ticks[0];
  const span = ticks[ticks.length - 1] - lo || 1;
  const pct = (v: number) => ((v - lo) / span) * 100;
  const center = (i: number) => ((i + 0.5) / Math.max(n, 1)) * 100;
  // Etiquetas del eje X: como mucho ~6 en móvil y ~12 en pantallas anchas, siempre con la última.
  const every = (max: number) => Math.max(1, Math.ceil(n / max));
  const current = active !== null && active < n ? active : null;

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!n || r.width === 0) return;
    setActive(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };

  return (
    <div className={cx("flex flex-col pt-2", heightClass)}>
      <div className="flex min-h-0 flex-1">
        <div className="relative shrink-0 text-[11px] text-muted tabular" style={{ width: axisWidth }} aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute right-2 translate-y-1/2 leading-none" style={{ bottom: `${pct(t)}%` }}>
              {formatTick(t)}
            </span>
          ))}
        </div>
        <div
          role="group"
          aria-roledescription="gráfica"
          aria-label={`${ariaLabel}. Usa las flechas para recorrer los valores.`}
          tabIndex={0}
          className="relative min-w-0 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActive(null);
          }}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (!n) return;
            if (e.key === "ArrowRight") setActive((i) => Math.min(n - 1, (i ?? -1) + 1));
            else if (e.key === "ArrowLeft") setActive((i) => Math.max(0, (i ?? n) - 1));
            else if (e.key === "Escape") setActive(null);
            else return;
            e.preventDefault();
          }}
        >
          {ticks.map((t) => (
            <span key={t} className="absolute inset-x-0 h-px" style={{ bottom: `${pct(t)}%`, background: "var(--grid)" }} />
          ))}

          {current !== null &&
            (bars.length > 0 ? (
              <span className="absolute inset-y-0 bg-card-2" style={{ left: `${(current / n) * 100}%`, width: `${100 / n}%` }} />
            ) : (
              <span className="absolute inset-y-0 border-l border-dashed border-muted" style={{ left: `${center(current)}%` }} />
            ))}

          {bars.length > 0 &&
            labels.map((_, i) => {
              const visible = bars.filter((b) => b.values[i] > 0);
              return (
                <div
                  key={i}
                  className="absolute inset-y-0 flex flex-col-reverse gap-px"
                  style={{ left: `${((i + gap / 200) / n) * 100}%`, width: `${(100 - gap) / n}%` }}
                >
                  {visible.map((b, k) => (
                    <span
                      key={b.key}
                      className={cx("w-full shrink-0", k === visible.length - 1 && "rounded-t")}
                      style={{ height: `calc(${(b.values[i] / span) * 100}% - ${k > 0 ? 1 : 0}px)`, background: b.color, opacity: b.opacity }}
                    />
                  ))}
                </div>
              );
            })}

          {lines.length > 0 && (
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
              {lines.map((l) => (
                <path
                  key={l.key}
                  d={monotonePath(l.values.flatMap((v, i) => (v === null ? [] : [{ x: center(i), y: 100 - pct(v) }])))}
                  fill="none"
                  stroke={l.color}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
          )}
          {lines.map((l) =>
            l.values.map((v, i) =>
              v === null ? null : (
                <span
                  key={`${l.key}-${i}`}
                  className={cx("pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-card", i === current ? "h-3 w-3" : "h-2.5 w-2.5")}
                  style={{ left: `${center(i)}%`, bottom: `${pct(v)}%`, background: l.color }}
                />
              ),
            ),
          )}

          {current !== null && (
            <div
              role="status"
              className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-xl border border-line bg-card px-3 py-2 text-xs shadow-md"
              style={center(current) > 50 ? { right: `calc(${100 - center(current)}% + 12px)` } : { left: `calc(${center(current)}% + 12px)` }}
            >
              <p className="mb-1 font-semibold">{labels[current]}</p>
              {tooltip(current)}
            </div>
          )}
        </div>
      </div>
      <div className="relative h-6 shrink-0 text-[11px] text-muted" style={{ marginLeft: axisWidth }} aria-hidden="true">
        {labels.map((l, i) => {
          const wide = (n - 1 - i) % every(12) === 0;
          const narrow = (n - 1 - i) % every(6) === 0;
          if (!wide && !narrow) return null;
          return (
            <span
              key={i}
              className={cx("absolute top-2 -translate-x-1/2 whitespace-nowrap leading-none", !narrow && "hidden sm:block", !wide && "sm:hidden")}
              style={{ left: `${center(i)}%` }}
            >
              {l}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function TipRow({ color, name, value }: { color?: string; name: string; value: string }) {
  return (
    <p className="flex items-center gap-2 text-fg">
      {color && <span className="inline-block h-2 w-2 rounded-sm" style={{ background: color }} />}
      <span className="text-muted">{name}</span>
      <span className="ml-auto font-semibold tabular">{value}</span>
    </p>
  );
}

const maxOf = (values: number[]) => Math.max(0, ...values);

/** kcal por semana: gimnasio + actividades (apiladas). */
export function WeeklyKcalChart({ data }: { data: { week: string; gym: number; activity: number }[] }) {
  return (
    <div>
      <div className="mb-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><Swatch color="var(--series-1)" />Gimnasio</span>
        <span className="flex items-center gap-1.5"><Swatch color="var(--series-2)" />Otras actividades</span>
      </div>
      <Plot
        heightClass="h-56"
        axisWidth={40}
        ariaLabel="Kcal de ejercicio por semana"
        labels={data.map((d) => d.week)}
        ticks={niceTicks(0, maxOf(data.map((d) => d.gym + d.activity)))}
        bars={[
          { key: "gym", name: "Gimnasio", color: "var(--series-1)", values: data.map((d) => d.gym) },
          { key: "activity", name: "Otras actividades", color: "var(--series-2)", values: data.map((d) => d.activity) },
        ]}
        tooltip={(i) => (
          <>
            <TipRow color="var(--series-1)" name="Gimnasio" value={`${fmt(data[i].gym)} kcal`} />
            <TipRow color="var(--series-2)" name="Otras actividades" value={`${fmt(data[i].activity)} kcal`} />
            <p className="mt-1 border-t border-line pt-1 text-right font-semibold tabular">Total {fmt(data[i].gym + data[i].activity)} kcal</p>
          </>
        )}
      />
    </div>
  );
}

/** Gasto (basal + gimnasio + otras, apiladas) frente a lo consumido (línea). */
export function EnergyChart({
  data,
  perDay,
}: {
  data: { label: string; base: number; gym: number; other: number; intake: number | null }[];
  /** true si los valores son medias diarias de una semana/mes */
  perDay?: boolean;
}) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><Swatch color="var(--muted)" opacity={0.35} />Metabolismo</span>
        <span className="flex items-center gap-1.5"><Swatch color="var(--series-1)" />Gimnasio</span>
        <span className="flex items-center gap-1.5"><Swatch color="var(--series-2)" />Otras actividades</span>
        <span className="flex items-center gap-1.5"><Swatch color="var(--fg)" line />Consumido</span>
        {perDay && <span className="ml-auto">media kcal/día</span>}
      </div>
      <Plot
        heightClass="h-60"
        axisWidth={40}
        gap={24}
        ariaLabel="Kcal gastadas y consumidas"
        labels={data.map((d) => d.label)}
        ticks={niceTicks(0, maxOf(data.map((d) => Math.max(d.base + d.gym + d.other, d.intake ?? 0))))}
        formatTick={(v) => (v >= 1000 ? `${(v / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })}k` : String(v))}
        bars={[
          { key: "base", name: "Metabolismo", color: "var(--muted)", opacity: 0.35, values: data.map((d) => d.base) },
          { key: "gym", name: "Gimnasio", color: "var(--series-1)", values: data.map((d) => d.gym) },
          { key: "other", name: "Otras actividades", color: "var(--series-2)", values: data.map((d) => d.other) },
        ]}
        lines={[{ key: "intake", name: "Consumido", color: "var(--fg)", values: data.map((d) => d.intake) }]}
        tooltip={(i) => {
          const d = data[i];
          return (
            <>
              {perDay && <p className="-mt-1 mb-1 text-muted">media/día</p>}
              <TipRow name="Metabolismo" value={fmt(d.base)} />
              <TipRow color="var(--series-1)" name="Gimnasio" value={fmt(d.gym)} />
              <TipRow color="var(--series-2)" name="Otras actividades" value={fmt(d.other)} />
              <p className="mt-1 flex gap-2 border-t border-line pt-1 font-semibold"><span>Gastado</span><span className="ml-auto tabular">{fmt(d.base + d.gym + d.other)} kcal</span></p>
              <p className="flex gap-2 font-semibold"><span>Consumido</span><span className="ml-auto tabular">{d.intake === null ? "—" : `${fmt(d.intake)} kcal`}</span></p>
            </>
          );
        }}
      />
    </div>
  );
}

/** Una sola serie por semana (minutos, sesiones…). */
export function WeeklyBarChart({ data, unit, name }: { data: { week: string; value: number }[]; unit?: string; name: string }) {
  return (
    <Plot
      heightClass="h-48"
      axisWidth={36}
      ariaLabel={`${name} por semana`}
      labels={data.map((d) => d.week)}
      ticks={niceTicks(0, maxOf(data.map((d) => d.value)), 4, true)}
      bars={[{ key: "value", name, color: "var(--series-1)", values: data.map((d) => d.value) }]}
      tooltip={(i) => <TipRow color="var(--series-1)" name={name} value={`${fmt(data[i].value)}${unit ? ` ${unit}` : ""}`} />}
    />
  );
}

/** Evolución de un ejercicio: 1RM estimado y peso máximo por sesión. */
export function ProgressChart({ data }: { data: { date: string; oneRm: number; top: number }[] }) {
  const values = data.flatMap((d) => [d.oneRm, d.top]);
  return (
    <div>
      <div className="mb-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><Swatch color="var(--series-1)" line />1RM estimado</span>
        <span className="flex items-center gap-1.5"><Swatch color="var(--series-2)" line />Peso máximo</span>
      </div>
      <Plot
        heightClass="h-56"
        axisWidth={36}
        ariaLabel="Evolución del 1RM estimado y del peso máximo"
        labels={data.map((d) => d.date)}
        ticks={niceTicks(Math.min(...values), Math.max(...values))}
        lines={[
          { key: "oneRm", name: "1RM estimado", color: "var(--series-1)", values: data.map((d) => d.oneRm) },
          { key: "top", name: "Peso máximo", color: "var(--series-2)", values: data.map((d) => d.top) },
        ]}
        tooltip={(i) => (
          <>
            <TipRow color="var(--series-1)" name="1RM estimado" value={`${data[i].oneRm.toLocaleString("es-ES")} kg`} />
            <TipRow color="var(--series-2)" name="Peso máximo" value={`${data[i].top.toLocaleString("es-ES")} kg`} />
          </>
        )}
      />
    </div>
  );
}
