"use client";

import { useEffect, type CSSProperties } from "react";
import { formatClock } from "@/lib/session-timer";
import { CELEBRATION_BY_ID, type CelebrationMoment } from "@/lib/workout-celebration";
import { CelebrationEmblem } from "./CelebrationEmblems";
import "./WorkoutCelebration.css";

type ConfettiSpec = {
  id: number;
  leftPct: number;
  topPct: number;
  width: number;
  height: number;
  rounded: boolean;
  color: string;
  midX: number;
  peakY: number;
  endX: number;
  endY: number;
  rot: number;
  delayMs: number;
  durMs: number;
};

// Paleta de marca Gym Planner para el confeti (cobalto, verde victoria, periwinkle y blanco).
const CONFETTI_COLORS = ["#2f55f4", "#4ade80", "#a9baff", "#ffffff", "#3f66f5"];

const CONFETTI_PIECES: readonly ConfettiSpec[] = Array.from({ length: 24 }, (_, i) => {
  const spread = ((i % 12) - 5.5) / 5.5;
  const wave = i < 12 ? 0 : 1;
  return {
    id: i,
    leftPct: 50 + spread * 16,
    topPct: wave === 0 ? 32 : 24,
    width: i % 3 === 0 ? 7 : 9,
    height: i % 3 === 0 ? 7 : 5,
    rounded: i % 3 === 0,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    midX: Math.round(spread * (130 + (i % 4) * 28)),
    peakY: -Math.round(90 + (i % 5) * 30),
    endX: Math.round(spread * (180 + (i % 5) * 40)),
    endY: Math.round(270 + (i % 6) * 52),
    rot: (i % 2 === 0 ? 1 : -1) * (320 + (i % 5) * 140),
    delayMs: wave * 110 + (i % 6) * 26,
    durMs: 1350 + (i % 5) * 200,
  };
});

function fmtVolume(kg: number): string {
  return `${Math.round(kg).toLocaleString("es-ES")} kg`;
}

export function WorkoutCelebrationModal({
  moment,
  burstKey,
  routineName,
  exercisesCount,
  completedSets,
  volumeKg,
  elapsedSec,
  onNextAnimation,
  onFinishWorkout,
  onClose,
}: {
  moment: CelebrationMoment;
  burstKey: number;
  routineName: string;
  exercisesCount: number;
  completedSets: number;
  volumeKg: number;
  elapsedSec: number;
  onNextAnimation: () => void;
  onFinishWorkout: () => void;
  onClose: () => void;
}) {
  const spec = CELEBRATION_BY_ID[moment.animationId];
  const [headline, subtitle] = spec.phrases[moment.phraseIndex % spec.phrases.length] ?? spec.phrases[0];

  useEffect(() => {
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
  }, [onClose]);

  return (
    <div
      className="gp-celeb-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#060a18]/80 p-3.5 backdrop-blur-md sm:p-5"
    >
      {/* Explosión de confeti en los colores de marca */}
      <div key={`confetti-${burstKey}`} aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {CONFETTI_PIECES.map((c) => (
          <span
            key={c.id}
            className="gp-celeb-confetti-piece absolute block"
            style={
              {
                left: `${c.leftPct}%`,
                top: `${c.topPct}%`,
                width: `${c.width}px`,
                height: `${c.height}px`,
                borderRadius: c.rounded ? "9999px" : "2px",
                backgroundColor: c.color,
                "--gp-cx-mid": `${c.midX}px`,
                "--gp-cy-peak": `${c.peakY}px`,
                "--gp-cx-end": `${c.endX}px`,
                "--gp-cy-end": `${c.endY}px`,
                "--gp-crot": `${c.rot}deg`,
                "--gp-cdelay": `${c.delayMs}ms`,
                "--gp-cdur": `${c.durMs}ms`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="workout-celebration-title"
        className="gp-celeb-card relative flex max-h-[90dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[30px] border border-periwinkle/25 bg-navy text-white shadow-[0_28px_80px_rgba(4,8,24,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Resplandor rotatorio sutil con la paleta cobalto/verde */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-[320px] w-[320px] -translate-x-1/2 opacity-60 [mask-image:radial-gradient(circle,black_22%,transparent_70%)]"
        >
          <div className="gp-celeb-sunburst h-full w-full" />
        </div>

        <div className="relative min-h-0 flex-1 space-y-3 overflow-y-auto p-4 pb-3 sm:space-y-3.5 sm:p-5 sm:pb-4">
          {/* Cabecera */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[#4ade80]/40 bg-[#16a34a]/20 px-3 py-1 text-xs font-bold tracking-wide text-[#86efac]">
              <span className="gp-celeb-trophy" aria-hidden="true">
                🏆
              </span>
              <span className="truncate">{routineName} · 100 %</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar celebración"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/90 transition hover:bg-white/20 active:scale-95"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          {/* Escenario del emblema animado (100 % branding Gym Planner) */}
          <div
            key={`${spec.id}-${burstKey}`}
            className="gp-celeb-stage relative flex flex-col items-center rounded-[24px] border border-white/12 bg-[#0b1330]/85 px-3.5 py-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:px-4 sm:py-4"
          >
            <button
              type="button"
              onClick={onNextAnimation}
              aria-label="Ver otra animación"
              title="Otra animación"
              className="absolute top-2.5 right-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-periwinkle transition hover:bg-white/20 hover:text-white active:scale-95"
            >
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
            </button>
            <p className="px-7 text-balance text-[11px] font-bold uppercase tracking-[0.12em] text-periwinkle">
              {spec.topCaption}
            </p>
            <div className="my-2 flex items-center justify-center sm:my-2.5">
              <CelebrationEmblem id={spec.id} className="h-[132px] w-[132px] sm:h-[164px] sm:w-[164px]" />
            </div>
            <p className="text-balance font-display text-[16px] font-bold uppercase leading-tight tracking-wide text-white sm:text-[18px]">
              {spec.bottomCaption}
            </p>
            <span className="gp-celeb-badge mt-1.5 inline-flex items-center rounded-full bg-[#4ade80] px-2.5 py-0.5 font-display text-[11px] font-bold tracking-wider text-[#081529] sm:mt-2">
              {spec.badge}
            </span>
          </div>

          {/* Mensaje motivador */}
          <div key={`copy-${spec.id}-${moment.phraseIndex}-${burstKey}`} className="gp-fade-up space-y-1 text-center">
            <h2
              id="workout-celebration-title"
              className="text-balance font-display text-[18px] font-bold leading-snug tracking-tight text-white sm:text-[20px]"
            >
              {headline}
            </h2>
            <p className="text-balance text-[13px] leading-relaxed text-periwinkle sm:text-sm">{subtitle}</p>
          </div>

          {/* Resumen rápido del curro de hoy */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-center sm:py-2.5">
            <div>
              <p className="text-[11px] font-medium text-periwinkle/80">Ejercicios</p>
              <p className="font-display text-base font-bold tabular text-[#4ade80]">
                {exercisesCount}/{exercisesCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-periwinkle/80">Series</p>
              <p className="font-display text-base font-bold tabular text-white">{completedSets}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-periwinkle/80">{volumeKg > 0 ? "Volumen" : "Tiempo"}</p>
              <p className="truncate font-display text-base font-bold tabular text-white">
                {volumeKg > 0 ? fmtVolume(volumeKg) : formatClock(elapsedSec)}
              </p>
            </div>
          </div>
        </div>

        {/* Acciones siempre visibles (sin necesidad de hacer scroll en móvil) */}
        <div className="relative shrink-0 space-y-2 border-t border-white/10 bg-navy/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5 sm:pt-3.5">
          <button
            type="button"
            onClick={onFinishWorkout}
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#4ade80] px-5 text-[15px] font-bold text-[#081529] shadow-[0_10px_28px_rgba(74,222,128,0.28)] transition hover:brightness-105 active:scale-[.98]"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Terminar sesión
          </button>

          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-full cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.06] px-4 text-sm font-semibold text-periwinkle transition hover:bg-white/12 hover:text-white active:scale-[.98]"
          >
            Cerrar
          </button>

          <p className="text-center text-[11px] leading-snug text-periwinkle/75">
            Si cierras, la sesión y el cronómetro seguirán en marcha.
          </p>
        </div>
      </div>
    </div>
  );
}
