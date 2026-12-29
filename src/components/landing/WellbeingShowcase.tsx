"use client";

import { useState } from "react";
import { CelebrationEmblem } from "@/components/CelebrationEmblems";
import { RestEmblem } from "@/components/RestTimerCard";
import "@/components/RestAnimations.css";
import "@/components/WorkoutCelebration.css";
import type { RestAnimationId } from "@/lib/rest-motivation";
import type { CelebrationAnimationId } from "@/lib/workout-celebration";

type MoodId = "great" | "good" | "okay" | "low_energy" | "sick" | "injured";

const MOODS: {
  id: MoodId;
  emoji: string;
  label: string;
  tags: string[];
  note: string;
  emblem: { kind: "celebration"; id: CelebrationAnimationId } | { kind: "rest"; id: RestAnimationId };
  insightTitle: string;
  insightBody: string;
}[] = [
  {
    id: "great",
    emoji: "😄",
    label: "Genial",
    tags: ["😴 Buen sueño", "💧 Hidratación", "🚶 Paseo / sol"],
    note: "Dormí 8h del tirón y el entreno salió volando. Subí 2,5 kg en press inclinado.",
    emblem: { kind: "celebration", id: "dopamine-zen" },
    insightTitle: "Patrón detectado: sueño + hidratación",
    insightBody:
      "El 82 % de tus días «Genial» coinciden con «Buen sueño» y «Paseo / sol». Cuando cumples esos dos hábitos, rindes mucho mejor en fuerza.",
  },
  {
    id: "good",
    emoji: "🙂",
    label: "Bien",
    tags: ["🥗 Comida sana", "😌 Día tranquilo"],
    note: "Día sólido de trabajo y buena sesión por la tarde sin prisas.",
    emblem: { kind: "rest", id: "pulse" },
    insightTitle: "Constancia sostenible",
    insightBody:
      "Tus semanas más estables combinan 4 días de entreno con comidas ligeras y al menos un día tranquilo de recuperación.",
  },
  {
    id: "okay",
    emoji: "😐",
    label: "Normal",
    tags: ["🧘 Estiramientos", "💧 Hidratación"],
    note: "Algo justo de cabeza por la oficina, pero cumplí la rutina sin forzar al fallo.",
    emblem: { kind: "rest", id: "zen" },
    insightTitle: "Cumplir sin quemarte",
    insightBody:
      "En días normales, entrenar en RIR 2 te mantiene la racha activa y te deja mejor humor al cerrar el día.",
  },
  {
    id: "low_energy",
    emoji: "😮‍💨",
    label: "Sin energía",
    tags: ["😴 Poco sueño", "😮‍💨 Estrés", "🛁 Descanso real"],
    note: "Noche corta y mucha carga mental. Cambié pierna por un paseo largo y estiramientos.",
    emblem: { kind: "rest", id: "recharge" },
    insightTitle: "Aprende a leer tu fatiga",
    insightBody:
      "Registrar días sin energía evita confundir falta de descanso con falta de disciplina. Así ajustas la carga antes de estancarte.",
  },
  {
    id: "sick",
    emoji: "🤒",
    label: "Enfermo",
    tags: ["🤧 Resfriado", "🛁 Descanso real", "💧 Hidratación"],
    note: "Un poco tocado de garganta. Hoy prioridad absoluta a recuperar.",
    emblem: { kind: "rest", id: "hydrate" },
    insightTitle: "Tu histórico entiende las pausas",
    insightBody:
      "Al marcar síntomas reales, tu calendario y tu Coach saben por qué paraste y no te castigan la lectura de tu progreso.",
  },
  {
    id: "injured",
    emoji: "🩹",
    label: "Lesionado",
    tags: ["🩹 Molestia", "🧘 Estiramientos"],
    note: "Ligera sobrecarga en hombro derecho. Evité press militar y metí movilidad.",
    emblem: { kind: "rest", id: "stretch" },
    insightTitle: "Prevención con memoria",
    insightBody:
      "Guardar notas breves sobre molestias te permite ver qué ejercicios o picos de volumen precedieron al aviso.",
  },
];

export function WellbeingShowcase() {
  const [moodId, setMoodId] = useState<MoodId>("great");
  const current = MOODS.find((m) => m.id === moodId) ?? MOODS[0];

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Check-in interactivo */}
      <div className="rounded-3xl border border-line bg-card p-6 shadow-sm lg:col-span-7">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold text-fg">¿Cómo te has sentido hoy?</h3>
          <span className="rounded-full bg-card-2 px-2.5 py-1 text-[11px] font-medium text-muted">
            Prueba a tocar uno
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" aria-label="Estado de ánimo">
          {MOODS.map((m) => {
            const active = m.id === moodId;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMoodId(m.id)}
                className={
                  active
                    ? "flex flex-col items-center gap-1 rounded-2xl border border-accent bg-accent-soft px-2 py-3 text-accent-ink shadow-sm transition-all"
                    : "flex flex-col items-center gap-1 rounded-2xl border border-line bg-surface px-2 py-3 text-muted transition-colors hover:bg-card-2 hover:text-fg"
                }
              >
                <span className="text-2xl">{m.emoji}</span>
                <span className="text-[11px] font-semibold">{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 rounded-2xl border border-line bg-surface p-4">
          <div className="text-xs font-semibold text-muted">Factores y hábitos del día</div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {current.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center rounded-full border border-line bg-card px-3 py-1 text-xs font-medium text-fg"
              >
                {tag}
              </span>
            ))}
          </div>
          <div className="mt-4 border-t border-line pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Nota rápida</div>
            <p className="mt-1 text-sm italic text-fg">«{current.note}»</p>
          </div>
        </div>
      </div>

      {/* Qué aprendes de ti */}
      <div className="flex flex-col justify-between rounded-3xl border border-line bg-card p-6 shadow-sm lg:col-span-5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center rounded-full bg-mint px-3 py-1 text-xs font-semibold text-mint-ink">
                Retrospectiva personal
              </span>
              <h3 className="mt-3 font-display text-xl font-bold text-fg">{current.insightTitle}</h3>
            </div>
            <div className="shrink-0">
              {current.emblem.kind === "celebration" ? (
                <CelebrationEmblem id={current.emblem.id} className="h-[72px] w-[72px]" />
              ) : (
                <RestEmblem id={current.emblem.id} className="h-[72px] w-[72px]" />
              )}
            </div>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">{current.insightBody}</p>
        </div>

        <div className="mt-6 space-y-2.5 border-t border-line pt-5">
          {[
            { icon: "📊", text: "Correlación entre sueño, ánimo y rendimiento en el gym" },
            { icon: "🌙", text: "Cierre del día en 30 segundos: pasos, actividad y cómo te sientes" },
            { icon: "🧠", text: "Aprende qué hábitos te sientan bien y cuáles te drenan energía" },
          ].map((item) => (
            <div key={item.text} className="flex items-start gap-2.5 text-sm text-fg">
              <span className="mt-0.5">{item.icon}</span>
              <span className="text-muted">{item.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
