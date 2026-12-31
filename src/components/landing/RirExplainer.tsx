"use client";

import { useState } from "react";
import { CelebrationEmblem } from "@/components/CelebrationEmblems";
import { RestEmblem } from "@/components/RestTimerCard";
import "@/components/RestAnimations.css";
import "@/components/WorkoutCelebration.css";
import type { RestAnimationId } from "@/lib/rest-motivation";
import type { CelebrationAnimationId } from "@/lib/workout-celebration";

type RirKey = "easy" | "ideal" | "limit";

const RIR_ITEMS: {
  id: RirKey;
  short: string;
  sub: string;
  accentBarCls: string;
  accentTextCls: string;
  emblem: { kind: "celebration"; id: CelebrationAnimationId } | { kind: "rest"; id: RestAnimationId };
  headline: string;
  explanation: string;
  coachAction: string;
}[] = [
  {
    id: "easy",
    short: "Sobrado",
    sub: "RIR 3+",
    accentBarCls: "bg-good",
    accentTextCls: "text-mint-ink",
    emblem: { kind: "rest", id: "levelup" },
    headline: "Te quedaban 3 o más repeticiones en la recámara",
    explanation:
      "Buen peso para calentar o coger técnica, pero ya se te queda corto para seguir progresando en fuerza o hipertrofia.",
    coachAction:
      "Si marcas «Sobrado» en 2 sesiones seguidas (por ejemplo 70 kg × 10), Gym Planner te sugiere subir a 72,5 kg automáticamente.",
  },
  {
    id: "ideal",
    short: "Bien",
    sub: "RIR 1–2",
    accentBarCls: "bg-accent",
    accentTextCls: "text-accent-ink",
    emblem: { kind: "celebration", id: "iron-science" },
    headline: "La zona dulce: 1 o 2 repeticiones antes del fallo",
    explanation:
      "Esfuerzo alto con técnica limpia. Máximo estímulo muscular sin acumular una fatiga que te arruine el resto de la semana.",
    coachAction:
      "Señal de que la carga está clavada: mantén el peso hasta consolidar repeticiones y asegurar la progresión.",
  },
  {
    id: "limit",
    short: "Al fallo",
    sub: "RIR 0",
    accentBarCls: "bg-warn",
    accentTextCls: "text-warn",
    emblem: { kind: "celebration", id: "over-9000" },
    headline: "No entraba ni media repetición más",
    explanation:
      "Útil en series finales puntuales o ejercicios de aislamiento, pero abusar dispara la fatiga del sistema nervioso.",
    coachAction:
      "El Coach detecta si encadenas demasiadas sesiones al fallo y te ayuda a regular volumen o descargar a tiempo.",
  },
];

export function RirExplainer() {
  const [selected, setSelected] = useState<RirKey>("ideal");
  const current = RIR_ITEMS.find((r) => r.id === selected) ?? RIR_ITEMS[1];

  return (
    <div id="rir" className="scroll-mt-24 grid gap-10 lg:grid-cols-12 lg:items-center">
      <div className="lg:col-span-5">
        <h3 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-fg sm:text-3xl">
          ¿Qué es el RIR y por qué cambia tu progreso?
        </h3>
        <p className="mt-4 text-base leading-relaxed text-muted">
          <strong className="font-semibold text-fg">RIR (Reps in Reserve)</strong> mide cuántas repeticiones podrías
          haber hecho más al terminar una serie. En lugar de levantar peso a ojo, marcas tu sensación en{" "}
          <strong className="font-semibold text-fg">1 toque</strong> y el sistema sabe exactamente cuándo toca subir
          kilos.
        </p>

        {/* Control segmentado conectado (sin botones sueltos) */}
        <div
          className="mt-7 grid grid-cols-3 rounded-2xl bg-card-2 p-1"
          role="radiogroup"
          aria-label="Niveles de RIR"
        >
          {RIR_ITEMS.map((item) => {
            const isSelected = item.id === selected;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setSelected(item.id)}
                className={
                  isSelected
                    ? "flex flex-col items-start rounded-xl bg-card px-3.5 py-2.5 text-left text-fg shadow-xs transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    : "flex flex-col items-start rounded-xl px-3.5 py-2.5 text-left text-muted transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                }
              >
                <span className="text-sm font-bold">{item.short}</span>
                <span className="text-sm opacity-75 tabular">{item.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Superficie única limpia (sin tarjetas anidadas) */}
      <div className="lg:col-span-7">
        <div className="rounded-[1.75rem] border border-line bg-card p-6 shadow-[0_18px_48px_-24px_rgba(14,21,48,0.14)] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4 text-sm">
            <span className={`inline-flex items-center gap-2 font-semibold ${current.accentTextCls}`}>
              <span className={`h-2 w-2 rounded-full ${current.accentBarCls}`} aria-hidden="true" />
              {current.short} · {current.sub}
            </span>
            <span className="text-muted tabular">Press banca · 4 × 8 · 70 kg</span>
          </div>

          <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="shrink-0 self-start">
              {current.emblem.kind === "celebration" ? (
                <CelebrationEmblem id={current.emblem.id} className="h-20 w-20" />
              ) : (
                <RestEmblem id={current.emblem.id} className="h-20 w-20" />
              )}
            </div>
            <div>
              <h4 className="font-display text-base font-bold leading-snug text-fg">{current.headline}</h4>
              <p className="mt-2 text-base leading-relaxed text-muted">{current.explanation}</p>
            </div>
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <p className="text-sm font-semibold text-accent-text">Qué hace Gym Planner</p>
            <p className="mt-1.5 text-base leading-relaxed text-fg">{current.coachAction}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
