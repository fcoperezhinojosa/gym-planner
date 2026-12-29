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
  badgeCls: string;
  activeBtnCls: string;
  emblem: { kind: "celebration"; id: CelebrationAnimationId } | { kind: "rest"; id: RestAnimationId };
  headline: string;
  explanation: string;
  coachAction: string;
}[] = [
  {
    id: "easy",
    short: "Sobrado",
    sub: "RIR 3+",
    badgeCls: "bg-mint text-mint-ink",
    activeBtnCls: "border-mint-ink/30 bg-mint text-mint-ink shadow-sm",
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
    badgeCls: "bg-accent-soft text-accent-ink",
    activeBtnCls: "border-accent bg-accent-soft text-accent-ink shadow-sm",
    emblem: { kind: "celebration", id: "iron-science" },
    headline: "La zona dulce: 1 o 2 repeticiones antes del fallo",
    explanation:
      "Esfuerzo alto con técnica limpia. Máximo estímulo muscular sin acumular una fatiga que te arruine el resto de la semana.",
    coachAction:
      "Señal de que la carga está clavada: mantén el peso hasta consolidar repeticiones y consolidar el progreso.",
  },
  {
    id: "limit",
    short: "Al fallo",
    sub: "RIR 0",
    badgeCls: "bg-warn-soft text-warn",
    activeBtnCls: "border-warn/40 bg-warn-soft text-warn shadow-sm",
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
    <div id="rir" className="scroll-mt-24 rounded-3xl border border-line bg-card p-6 shadow-sm sm:p-8">
      <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink">
            Entrenamiento inteligente · RIR
          </span>
          <h3 className="mt-3 font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            ¿Qué es el RIR y por qué cambia tu progreso?
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            <strong className="text-fg">RIR (Reps in Reserve)</strong> mide cuántas repeticiones podrías haber hecho
            más al terminar una serie. En lugar de levantar peso a ojo, en Gym Planner marcas tu sensación en{" "}
            <strong className="text-fg">1 toque</strong> y el sistema sabe exactamente cuándo toca subir kilos.
          </p>

          <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label="Niveles de RIR">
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
                      ? `flex flex-col items-start rounded-2xl border px-4 py-2.5 text-left transition-all ${item.activeBtnCls}`
                      : "flex flex-col items-start rounded-2xl border border-line bg-surface px-4 py-2.5 text-left text-muted transition-colors hover:bg-card-2 hover:text-fg"
                  }
                >
                  <span className="text-sm font-bold">{item.short}</span>
                  <span className="font-mono text-[11px] opacity-80">{item.sub}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${current.badgeCls}`}>
                {current.short} · {current.sub}
              </span>
              <span className="font-mono text-xs text-muted">Press banca · 4 × 8 · 70 kg</span>
            </div>

            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="shrink-0 self-start">
                {current.emblem.kind === "celebration" ? (
                  <CelebrationEmblem id={current.emblem.id} className="h-[84px] w-[84px]" />
                ) : (
                  <RestEmblem id={current.emblem.id} className="h-[84px] w-[84px]" />
                )}
              </div>
              <div>
                <h4 className="font-display text-lg font-bold text-fg">{current.headline}</h4>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{current.explanation}</p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-line bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-accent-text">
                <span>⚡</span>
                <span>Qué hace Gym Planner con este dato</span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-fg">{current.coachAction}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
