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

const WEEK_MOOD_RHYTHM = [
  { day: "Lun", emoji: "🙂" },
  { day: "Mar", emoji: "😄" },
  { day: "Mié", emoji: "😄" },
  { day: "Jue", emoji: "😮‍💨" },
  { day: "Vie", emoji: "🙂" },
  { day: "Sáb", emoji: "😄" },
  { day: "Dom", emoji: "😄" },
] as const;

export function WellbeingShowcase() {
  const [moodId, setMoodId] = useState<MoodId>("great");
  const current = MOODS.find((m) => m.id === moodId) ?? MOODS[0];

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
      {/* Izquierda: selector conectado + nota del día (sin tarjetas anidadas) */}
      <div className="lg:col-span-6">
        <p className="text-sm font-semibold text-fg">¿Cómo te has sentido hoy?</p>

        <div
          className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-card-2 p-1 sm:grid-cols-6"
          role="radiogroup"
          aria-label="Estado de ánimo"
        >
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
                    ? "flex flex-col items-center gap-1 rounded-xl bg-card px-2 py-3 text-fg shadow-xs transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    : "flex flex-col items-center gap-1 rounded-xl px-2 py-3 text-muted transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                }
              >
                <span className="text-xl leading-none" aria-hidden="true">
                  {m.emoji}
                </span>
                <span className="text-xs font-semibold">{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-7 border-t border-line pt-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
            {current.tags.map((tag) => (
              <span key={tag} className="font-medium text-fg">
                {tag}
              </span>
            ))}
          </div>

          <blockquote className="mt-4 border-l-2 border-accent pl-4 text-base leading-relaxed text-fg">
            “{current.note}”
          </blockquote>
        </div>
      </div>

      {/* Derecha: superficie editorial pastel lila con lectura de patrones */}
      <div className="rounded-[1.75rem] bg-[#f3eeff] p-7 text-[#2b1a54] sm:p-8 lg:col-span-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="shrink-0">
            {current.emblem.kind === "celebration" ? (
              <CelebrationEmblem id={current.emblem.id} className="h-20 w-20" />
            ) : (
              <RestEmblem id={current.emblem.id} className="h-20 w-20" />
            )}
          </div>
          <div>
            <h3 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-[#2b1a54]">
              {current.insightTitle}
            </h3>
            <p className="mt-3 text-base leading-relaxed text-[#4f3b7d]">{current.insightBody}</p>
          </div>
        </div>

        <div className="mt-7 border-t border-[#dfd2fa] pt-5">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="font-semibold text-[#2b1a54]">Ritmo de la última semana</span>
            <span className="font-medium text-[#5833a6] tabular">6 / 7 días registrados</span>
          </div>
          <div className="grid grid-cols-7 gap-2 text-center">
            {WEEK_MOOD_RHYTHM.map((item) => (
              <div key={item.day} className="flex flex-col items-center gap-1 rounded-xl bg-white/65 py-2">
                <span className="text-lg leading-none" aria-hidden="true">
                  {item.emoji}
                </span>
                <span className="text-xs font-medium text-[#4f3b7d]">{item.day}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
