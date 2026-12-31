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
  desc: string;
  emblem: { kind: "celebration"; id: CelebrationAnimationId } | { kind: "rest"; id: RestAnimationId };
  messages: { slot: string; title: string; body: string }[];
}[] = [
  {
    id: "tough",
    label: "Cañero",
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
    label: "Gymbro",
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
    label: "A tope",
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
    <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
      {/* Izquierda: selector segmentado + stream limpio separado por hairlines */}
      <div className="lg:col-span-7">
        <div
          className="inline-flex flex-wrap rounded-full bg-card-2 p-1"
          role="tablist"
          aria-label="Tono de mensajes"
        >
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
                    ? "rounded-full bg-card px-4 py-2 text-sm font-semibold text-fg shadow-xs transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    : "rounded-full px-4 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                }
              >
                {tone.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex items-center gap-4 border-b border-line pb-6">
          <div className="shrink-0">
            {active.emblem.kind === "celebration" ? (
              <CelebrationEmblem id={active.emblem.id} className="h-16 w-16" />
            ) : (
              <RestEmblem id={active.emblem.id} className="h-16 w-16" />
            )}
          </div>
          <p className="text-base leading-relaxed text-muted">{active.desc}</p>
        </div>

        <div className="divide-y divide-line">
          {active.messages.map((msg) => (
            <div key={msg.title} className="py-5">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-sm text-muted">
                <span className="inline-flex items-center gap-2 font-medium text-fg">
                  <img src="/icon.svg" alt="" className="h-4 w-4 rounded" />
                  Gym Planner
                </span>
                <span className="tabular">{msg.slot}</span>
              </div>
              <p className="font-display text-base font-bold text-fg">{msg.title}</p>
              <p className="mt-1 text-base leading-relaxed text-muted">{msg.body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Derecha: Escenario Atmospheric Glass para El Reto Semanal */}
      <div className="relative overflow-hidden rounded-[1.75rem] bg-[#0b1228] p-7 text-[#edf2ff] shadow-[0_28px_60px_-24px_rgba(11,18,40,0.45)] sm:p-8 lg:col-span-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(75% 55% at 88% 12%, rgba(47, 85, 244, 0.34), transparent 72%), radial-gradient(65% 55% at 10% 90%, rgba(16, 185, 129, 0.2), transparent 72%)",
          }}
        />

        <div className="relative flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-white">
                Cumple tu semana. Protege tu racha.
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#b2bee0]">
                Cada sesión cerrada desbloquea una celebración animada como{" "}
                <strong className="font-semibold text-white">{activeCeleb.label}</strong>. Toca el emblema para ver otra.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCelebIdx((i) => (i + 1) % CHALLENGE_EMBLEMS.length)}
              aria-label={`Cambiar celebración animada (actual: ${activeCeleb.label})`}
              className="shrink-0 rounded-2xl bg-white/[0.06] p-1.5 ring-1 ring-white/[0.12] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-periwinkle"
            >
              <CelebrationEmblem id={activeCeleb.id} className="h-[84px] w-[84px]" />
            </button>
          </div>

          {/* Lente de cristal con progreso semanal */}
          <div className="mt-7 rounded-2xl border border-white/[0.12] bg-white/[0.06] p-5 backdrop-blur-xl">
            <div className="mb-3.5 flex items-center justify-between text-sm">
              <span className="font-medium text-white/85">Progreso semanal</span>
              <span className="font-semibold text-[#6ee7b7] tabular">4 / 5 sesiones · 80 %</span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEK_DAYS.map((d) => (
                <div key={d.day} className="flex flex-col items-center gap-1.5">
                  <div
                    className={
                      d.status === "done"
                        ? "flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/20 text-sm font-bold text-[#6ee7b7] ring-1 ring-emerald-400/40"
                        : d.status === "today"
                          ? "flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-sm font-bold text-white shadow-md ring-2 ring-periwinkle"
                          : "flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-sm font-medium text-white/55"
                    }
                  >
                    {d.status === "done" ? "✓" : d.day}
                  </div>
                  <span className="text-xs text-white/60">{d.day}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 divide-x divide-white/[0.12] border-t border-white/[0.12] pt-5">
            <div className="pr-4">
              <div className="font-display text-2xl font-bold text-white tabular">12 días</div>
              <div className="mt-0.5 text-sm text-[#a9b5d6]">Racha cumpliendo el plan</div>
            </div>
            <div className="pl-5">
              <div className="font-display text-2xl font-bold text-periwinkle tabular">12+</div>
              <div className="mt-0.5 text-sm text-[#a9b5d6]">Animaciones de cierre y descanso</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
