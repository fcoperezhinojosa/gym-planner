"use client";

import { useState } from "react";
import { CelebrationEmblem } from "@/components/CelebrationEmblems";
import { RestEmblem } from "@/components/RestTimerCard";
import "@/components/RestAnimations.css";
import "@/components/WorkoutCelebration.css";
import type { RestAnimationId } from "@/lib/rest-motivation";
import type { CelebrationAnimationId } from "@/lib/workout-celebration";

type ToneId = "tough" | "funny" | "hype" | "rest";

const TONES: {
  id: ToneId;
  label: string;
  emoji: string;
  desc: string;
  emblem: { kind: "celebration"; id: CelebrationAnimationId } | { kind: "rest"; id: RestAnimationId };
  messages: { slot: string; title: string; body: string }[];
}[] = [
  {
    id: "tough",
    label: "Cañero sin excusas",
    emoji: "🔥",
    desc: "Para cuando tu cerebro intenta negociar con el sofá y necesitas una colleja cariñosa.",
    emblem: { kind: "celebration", id: "escaped-matrix" },
    messages: [
      {
        slot: "Mediodía · 13:30",
        title: "🚨 Hey, go to the fucking gym!",
        body: "Deja el Excel respirar una hora. Los correos pueden esperar, las ganancias NO 💪",
      },
      {
        slot: "Mañana · 07:30",
        title: "⚡ Las pesas no se levantan solas",
        body: "Se acabó la fase horizontal del día. Ponte vertical, bebe agua y demuestra quién manda aquí.",
      },
      {
        slot: "Tarde · 18:30",
        title: "🔥 Hoy NO gana la pereza",
        body: "Si hoy no apetece, hoy vale doble. Cruza la puerta y deja que el calentamiento haga el resto.",
      },
    ],
  },
  {
    id: "funny",
    label: "Humor gymbro",
    emoji: "😂",
    desc: "Frases míticas, guiños a pelis y memes para empezar la sesión con una sonrisa.",
    emblem: { kind: "celebration", id: "absolute-cinema" },
    messages: [
      {
        slot: "Mediodía · 14:00",
        title: "🍗 Ese tupper de pollo con arroz no se justifica solo",
        body: "Un buen gymbro cumple. Suelta el ratón y a bombear sangre a esos músculos 🔥",
      },
      {
        slot: "Tarde · 19:00",
        title: "🥜 YEAH BUDDY! Hora de hierro",
        body: "Cambia la silla ergonómica por la barra olímpica. Ain't nothin' but a peanut 🏋️",
      },
      {
        slot: "Mañana · 08:00",
        title: "🏆 Arnold no negociaba con la alarma",
        body: "Cero lloros, cero «5 minutitos más». Arriba y a construir esa espalda de armario empotrado.",
      },
    ],
  },
  {
    id: "hype",
    label: "Motivación a tope",
    emoji: "⚡",
    desc: "Buena vibra y energía positiva para disfrutar la sesión sin presión innecesaria.",
    emblem: { kind: "celebration", id: "champion-belt" },
    messages: [
      {
        slot: "Mañana · 08:00",
        title: "✨ Hoy te vas a sentir genial",
        body: "Solo cuesta arrancar los primeros minutos; luego es todo dopamina, buen rollo y orgullo del bueno.",
      },
      {
        slot: "Tarde · 18:00",
        title: "🏆 Primera victoria del día a la vista",
        body: "Desconecta del curro, ponte los cascos y regálate una hora solo para ti.",
      },
      {
        slot: "Noche · 20:30",
        title: "🌙 Club nocturno del hierro",
        body: "Último empujón del día: sales duchado, despejado y listo para dormir como un tronco.",
      },
    ],
  },
  {
    id: "rest",
    label: "Entre series",
    emoji: "⏱️",
    desc: "Mientras corre el temporizador de descanso, Gym Planner te acompaña con animaciones hasta los últimos 5 s.",
    emblem: { kind: "rest", id: "hydrate" },
    messages: [
      {
        slot: "Descanso · 01:15",
        title: "💧 ¡Serie clavada! Bebe agua, no seas cactus",
        body: "Hidratación = +5 % de fuerza (fuente: créeme). Un buen trago y la siguiente vuela.",
      },
      {
        slot: "Descanso · 00:45",
        title: "🧘 Inhala fuerza, exhala excusas",
        body: "Baja pulsaciones despacio, que luego toca sufrir bonito.",
      },
      {
        slot: "Últimos 5 s",
        title: "🔥 ¡Que rompa el drop en 5 segundos!",
        body: "Suelta el shaker, manos a la barra y a comerte la siguiente serie.",
      },
    ],
  },
];

const CHALLENGE_EMBLEMS: readonly { id: CelebrationAnimationId; label: string }[] = [
  { id: "carried-the-boats", label: "Carried the boats" },
  { id: "absolute-cinema", label: "Absolute Cinema" },
  { id: "over-9000", label: "Over 9000" },
  { id: "escaped-matrix", label: "Escaped Matrix" },
];

const WEEK_DAYS = [
  { day: "L", label: "Empuje A", status: "done" },
  { day: "M", label: "Tirón A", status: "done" },
  { day: "X", label: "Pádel", status: "done" },
  { day: "J", label: "Pierna", status: "done" },
  { day: "V", label: "Empuje B", status: "today" },
  { day: "S", label: "Correr", status: "planned" },
  { day: "D", label: "Descanso", status: "rest" },
] as const;

export function MotivationShowcase() {
  const [toneId, setToneId] = useState<ToneId>("tough");
  const [celebIdx, setCelebIdx] = useState(0);
  const active = TONES.find((t) => t.id === toneId) ?? TONES[0];
  const activeCeleb = CHALLENGE_EMBLEMS[celebIdx];

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Selector + tarjetas de notificaciones */}
      <div className="rounded-3xl border border-line bg-card p-6 shadow-sm lg:col-span-7">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tono de mensajes">
          {TONES.map((tone) => {
            const isActive = tone.id === toneId;
            return (
              <button
                key={tone.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setToneId(tone.id)}
                className={
                  isActive
                    ? "inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-sm transition-all"
                    : "inline-flex items-center gap-1.5 rounded-xl bg-card-2 px-3.5 py-2 text-xs font-semibold text-muted transition-colors hover:text-fg"
                }
              >
                <span>{tone.emoji}</span>
                <span>{tone.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-line bg-surface/80 p-3.5">
          <div className="shrink-0">
            {active.emblem.kind === "celebration" ? (
              <CelebrationEmblem id={active.emblem.id} className="h-[68px] w-[68px]" />
            ) : (
              <RestEmblem id={active.emblem.id} className="h-[68px] w-[68px]" />
            )}
          </div>
          <p className="text-sm leading-relaxed text-muted">{active.desc}</p>
        </div>

        <div className="mt-4 space-y-3">
          {active.messages.map((msg) => (
            <div
              key={msg.title}
              className="rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-accent/40"
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <img src="/icon.svg" alt="" className="h-4 w-4 rounded" />
                  Gym Planner
                </span>
                <span>{msg.slot}</span>
              </div>
              <p className="font-display text-sm font-bold text-fg">{msg.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{msg.body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tarjeta de Reto semanal + Celebraciones animadas */}
      <div className="flex flex-col justify-between rounded-3xl border border-line bg-navy p-6 text-white shadow-sm lg:col-span-5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-periwinkle">
                🏆 El reto semanal
              </span>
              <h3 className="mt-3 font-display text-2xl font-bold leading-tight">
                Cumple tu semana. Protege tu racha.
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setCelebIdx((i) => (i + 1) % CHALLENGE_EMBLEMS.length)}
              title="Ver otra animación de celebración"
              className="group shrink-0 rounded-2xl p-1 transition-transform hover:scale-105"
            >
              <CelebrationEmblem id={activeCeleb.id} className="h-[88px] w-[88px]" />
            </button>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-white/75">
            Cada sesión cerrada desbloquea una celebración animada (sí, con guiños a <strong className="text-white">{activeCeleb.label}</strong> y
            más). Toca el emblema para ver otra.
          </p>

          {/* Barra de semana */}
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-white/80">Progreso de esta semana</span>
              <span className="font-mono text-xs font-bold text-good tabular">4 / 5 sesiones · 80 %</span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEK_DAYS.map((d) => (
                <div key={d.day} className="flex flex-col items-center gap-1.5">
                  <div
                    className={
                      d.status === "done"
                        ? "flex h-9 w-9 items-center justify-center rounded-xl bg-good/20 font-mono text-xs font-bold text-good ring-1 ring-good/40"
                        : d.status === "today"
                          ? "flex h-9 w-9 items-center justify-center rounded-xl bg-accent font-mono text-xs font-bold text-white shadow-md ring-2 ring-periwinkle"
                          : "flex h-9 w-9 items-center justify-center rounded-xl bg-white/8 font-mono text-xs font-medium text-white/50"
                    }
                  >
                    {d.status === "done" ? "✓" : d.day}
                  </div>
                  <span className="truncate text-[10px] text-white/60">{d.day}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-5">
          <div className="rounded-xl bg-white/5 p-3">
            <div className="font-mono text-xl font-bold text-white tabular">12 días</div>
            <div className="text-xs text-white/65">Racha cumpliendo el plan</div>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <div className="font-mono text-xl font-bold text-periwinkle tabular">12+</div>
            <div className="text-xs text-white/65">Animaciones de cierre y descanso</div>
          </div>
        </div>
      </div>
    </div>
  );
}
