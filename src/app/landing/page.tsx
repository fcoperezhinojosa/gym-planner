import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { CelebrationEmblem } from "@/components/CelebrationEmblems";
import { RestEmblem } from "@/components/RestTimerCard";
import { HeroAppCarousel } from "@/components/landing/HeroAppCarousel";
import { InstinctShowcase } from "@/components/landing/InstinctShowcase";
import { LandingNav } from "@/components/landing/LandingNav";
import { MotivationShowcase } from "@/components/landing/MotivationShowcase";
import { RirExplainer } from "@/components/landing/RirExplainer";
import { WellbeingShowcase } from "@/components/landing/WellbeingShowcase";
import "@/components/RestAnimations.css";
import "@/components/WorkoutCelebration.css";
import type { RestAnimationId } from "@/lib/rest-motivation";

export const metadata: Metadata = {
  title: "Gym Planner · Planifica, entrena, come con IA y conócete mejor",
  description:
    "Planificador de gimnasio sin límites: rutinas con RIR, motivación sin filtros, registro de comidas con IA, bienestar diario y conexión por WhatsApp con tu asistente Instinct.",
};

const CORE_FEATURES: readonly {
  emblem: RestAnimationId;
  title: string;
  desc: string;
}[] = [
  {
    emblem: "stopwatch",
    title: "Plan semanal con rotación A/B",
    desc: "Alterna ciclos de 1 a 8 semanas combinando gimnasio, pádel, correr o bici. Cambia un día suelto sin romper el resto del plan.",
  },
  {
    emblem: "hotiron",
    title: "~870 ejercicios y pesos inteligentes",
    desc: "Catálogo completo por músculo y material, más tus propios ejercicios. Cambias el peso de una serie y se propaga a las iguales sin destrozar pirámides.",
  },
  {
    emblem: "music",
    title: "Sin cobertura y con pastilla flotante",
    desc: "Pesos prellenados de tu última sesión, modo offline en el sótano del gimnasio y temporizador flotante sobre YouTube o Spotify en Android.",
  },
  {
    emblem: "crown",
    title: "Volumen, 1RM y progreso real",
    desc: "Días entrenados frente a lo planificado, series por grupo muscular, estimación de 1RM, kcal por semana y evolución por ejercicio.",
  },
];

const LIGHT_THEME_VARS: CSSProperties = {
  colorScheme: "light",
  ["--bg" as string]: "#f8f9fd",
  ["--card" as string]: "#ffffff",
  ["--card-2" as string]: "#e9eef9",
  ["--surface" as string]: "#f2f5fc",
  ["--border" as string]: "#e2e8f5",
  ["--fg" as string]: "#0e1530",
  ["--muted" as string]: "#525b75",
  ["--accent" as string]: "#2f55f4",
  ["--accent-text" as string]: "#2f55f4",
  ["--accent-fg" as string]: "#ffffff",
  ["--accent-soft" as string]: "#e4e9ff",
  ["--accent-ink" as string]: "#233282",
  ["--navy" as string]: "#0b1228",
  ["--periwinkle" as string]: "#a9baff",
  ["--mint" as string]: "#ddf3e6",
  ["--mint-ink" as string]: "#165233",
  ["--good" as string]: "#15803d",
  ["--warn" as string]: "#b45309",
  ["--warn-soft" as string]: "#fef3c7",
  ["--danger" as string]: "#dc2626",
  ["--series-1" as string]: "#2f55f4",
  ["--series-2" as string]: "#10b981",
  ["--grid" as string]: "#e2e8f5",
};

export default function LandingPage() {
  return (
    <div style={LIGHT_THEME_VARS} className="min-h-dvh bg-bg text-fg selection:bg-accent/15 selection:text-fg">
      <LandingNav />

      <main>
        {/* HERO: full-bleed atmospheric field bleeding to y=0, monumental headline, single CTA, live app stage */}
        <section className="relative overflow-hidden border-b border-line/70 pb-12 pt-24 sm:pb-16 sm:pt-32 lg:pt-36">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background:
                "radial-gradient(62% 52% at 14% 18%, rgba(47, 85, 244, 0.13), transparent 72%), radial-gradient(54% 48% at 86% 24%, rgba(16, 185, 129, 0.11), transparent 70%), radial-gradient(65% 45% at 50% 92%, rgba(169, 186, 255, 0.18), transparent 72%)",
            }}
          />

          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
            <h1 className="mx-auto max-w-[16ch] font-display text-[clamp(2.65rem,6.4vw,5.15rem)] font-bold leading-[0.98] tracking-[-0.038em] text-fg [text-wrap:balance]">
              Tu entrenador, tu diario y tu nutricionista.
            </h1>

            <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted [text-wrap:pretty]">
              Planifica rutinas con RIR, registra comidas con IA y sigue tu bienestar diario sin hojas de cálculo.
            </p>

            <div className="mt-8 flex justify-center">
              <Link
                href="/registro"
                className="inline-flex h-12 items-center justify-center rounded-full bg-accent px-7 text-sm font-semibold text-accent-fg shadow-[0_14px_32px_-10px_rgba(47,85,244,0.6)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#2347e5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Empieza gratis
              </Link>
            </div>
          </div>

          <HeroAppCarousel />
        </section>

        {/* SECCIÓN 1: MOTIVACIÓN SIN FILTROS Y EL RETO */}
        <section id="motivacion" className="scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] text-fg [text-wrap:balance] sm:text-[2.5rem]">
                El único planificador que te dice «go to the fucking gym» con cariño.
              </h2>
              <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-muted">
                Elige el tono que mejor funciona contigo — cañero sin excusas, humor gymbro o buena vibra — y deja que
                las notificaciones y tu racha semanal te empujen justo cuando el sofá empieza a ganar.
              </p>
            </div>

            <div className="mt-12">
              <MotivationShowcase />
            </div>
          </div>
        </section>

        {/* SECCIÓN 2: FUNCIONALIDADES (ÍNDICE ARQUITECTÓNICO) + RIR */}
        <section id="funcionalidades" className="scroll-mt-20 border-y border-line/70 bg-surface/65 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] text-fg [text-wrap:balance] sm:text-[2.5rem]">
                Todo lo que pasa en el gimnasio y fuera de él, bajo control.
              </h2>
              <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-muted">
                Diseñado para que en el gimnasio solo levantes hierro y toques la pantalla lo mínimo: rutinas claras,
                actividades extra, descansos medidos y progresión basada en datos reales.
              </p>
            </div>

            {/* Índice editorial 2×2 separado por hairlines (sin cajas genéricas ni badges decorativos) */}
            <div className="mt-14 grid border-t border-line sm:grid-cols-2">
              {CORE_FEATURES.map((feat, idx) => (
                <article
                  key={feat.title}
                  className={`flex items-start gap-5 border-b border-line py-8 sm:py-10 ${
                    idx % 2 === 0 ? "sm:pr-10" : "sm:border-l sm:pl-10"
                  }`}
                >
                  <RestEmblem id={feat.emblem} className="h-14 w-14 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold leading-snug text-fg">{feat.title}</h3>
                    <p className="mt-2 text-base leading-relaxed text-muted">{feat.desc}</p>
                  </div>
                </article>
              ))}
            </div>

            {/* Bloque interactivo de RIR */}
            <div className="mt-16 sm:mt-20">
              <RirExplainer />
            </div>
          </div>
        </section>

        {/* SECCIÓN 3: BIENESTAR Y RETROSPECTIVA */}
        <section id="bienestar" className="scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] text-fg [text-wrap:balance] sm:text-[2.5rem]">
                No todo son kilos: registra cómo te sientes y aprende de ti.
              </h2>
              <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-muted">
                Al cerrar el día anotas tu ánimo, sueño, hidratación, molestias o una nota breve. Con el tiempo
                descubres qué hábitos te hacen rendir mejor y cuándo tu cuerpo pide descanso de verdad.
              </p>
            </div>

            <div className="mt-12">
              <WellbeingShowcase />
            </div>
          </div>
        </section>

        {/* SECCIÓN 4: ESCENARIO ATMOSPHERIC GLASS — COMIDAS CON IA + INSTINCT EN WHATSAPP */}
        <section
          id="ia"
          className="relative scroll-mt-20 overflow-hidden bg-[#0b1228] py-20 text-[#edf2ff] sm:py-28"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(52% 44% at 14% 18%, rgba(47, 85, 244, 0.28), transparent 70%), radial-gradient(48% 42% at 86% 78%, rgba(16, 185, 129, 0.2), transparent 70%), radial-gradient(40% 34% at 72% 14%, rgba(169, 186, 255, 0.14), transparent 70%)",
            }}
          />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] text-[#edf2ff] [text-wrap:balance] sm:text-[2.5rem]">
                Tu comida con IA y tu asistente personal en WhatsApp.
              </h2>
              <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-[#a9b5d6]">
                Olvídate de rellenar formularios eternos. Registra tus platos en lenguaje natural o con foto, y conecta
                Gym Planner con <strong className="font-semibold text-white">Instinct</strong> para planificar y rellenar
                tu día conversando directamente por WhatsApp.
              </p>
            </div>

            <div className="mt-12">
              <InstinctShowcase />
            </div>
          </div>
        </section>

        {/* CTA FINAL: contraste arquitectónico limpio tras el escenario oscuro */}
        <section className="py-24 sm:py-32">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
            <div className="mb-6 flex justify-center">
              <CelebrationEmblem id="went-to-the-gym" className="h-24 w-24" />
            </div>
            <h2 className="font-display text-3xl font-bold leading-[1.06] tracking-[-0.028em] text-fg [text-wrap:balance] sm:text-[2.75rem]">
              Menos excusas, más progreso real.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted">
              Empieza hoy tu plan semanal, activa tus avisos cañeros y lleva tus entrenos, comidas y bienestar en el
              mismo sitio.
            </p>
            <div className="mt-8 flex flex-col items-center gap-4">
              <Link
                href="/registro"
                className="inline-flex h-12 items-center justify-center rounded-full bg-accent px-8 text-sm font-semibold text-accent-fg shadow-[0_14px_32px_-10px_rgba(47,85,244,0.6)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#2347e5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Crear cuenta gratis
              </Link>
              <p className="text-sm text-muted">
                ¿Ya tienes cuenta?{" "}
                <Link
                  href="/login"
                  className="font-semibold text-fg underline decoration-line underline-offset-4 transition-colors hover:decoration-accent"
                >
                  Entra aquí
                </Link>
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-line py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-sm text-muted sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="" className="h-6 w-6 rounded-md" />
            <span className="font-display font-bold tracking-tight text-fg">Gym Planner</span>
          </div>
          <nav aria-label="Enlaces del pie" className="flex flex-wrap items-center justify-center gap-6 text-sm font-medium">
            <a href="#motivacion" className="transition-colors hover:text-fg">
              Motivación
            </a>
            <a href="#funcionalidades" className="transition-colors hover:text-fg">
              Entreno y RIR
            </a>
            <a href="#bienestar" className="transition-colors hover:text-fg">
              Bienestar
            </a>
            <a href="#ia" className="transition-colors hover:text-fg">
              IA e Instinct
            </a>
            <Link href="/login" className="transition-colors hover:text-fg">
              Entrar
            </Link>
            <Link href="/registro" className="transition-colors hover:text-fg">
              Registro
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
