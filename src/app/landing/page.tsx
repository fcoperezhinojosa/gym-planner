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
  badge: string;
  title: string;
  desc: string;
}[] = [
  {
    emblem: "stopwatch",
    badge: "Planificación flexible",
    title: "Plan semanal con rotación A/B",
    desc: "Alterna ciclos de 1 a 8 semanas combinando gimnasio, actividades (pádel, correr, bici…) y descansos. Cambia un día suelto sin romper el resto del plan.",
  },
  {
    emblem: "hotiron",
    badge: "Sin límites",
    title: "~870 ejercicios y pesos inteligentes",
    desc: "Catálogo completo con músculo y material, más tus propios ejercicios. Cambias el peso de una serie y se propaga a las iguales sin destrozar pirámides.",
  },
  {
    emblem: "music",
    badge: "Hecho para el gym",
    title: "Funciona sin cobertura + pastilla flotante",
    desc: "Pesos prellenados de tu última vez, modo offline en el sótano del gimnasio y temporizador de descanso flotante sobre YouTube o Spotify en Android.",
  },
  {
    emblem: "crown",
    badge: "Analítica útil",
    title: "Volumen, 1RM, calorías y progreso real",
    desc: "Días entrenados frente a lo planificado, series por grupo muscular, estimación de 1RM, kcal por semana (MET) y evolución por ejercicio.",
  },
];

const LIGHT_THEME_VARS: CSSProperties = {
  colorScheme: "light",
  ["--bg" as string]: "#f8f9fd",
  ["--card" as string]: "#ffffff",
  ["--card-2" as string]: "#eef1fa",
  ["--surface" as string]: "#f5f7fd",
  ["--border" as string]: "#e6eaf5",
  ["--fg" as string]: "#0e1530",
  ["--muted" as string]: "#5b6278",
  ["--accent" as string]: "#2f55f4",
  ["--accent-text" as string]: "#2f55f4",
  ["--accent-fg" as string]: "#ffffff",
  ["--accent-soft" as string]: "#e4e9ff",
  ["--accent-ink" as string]: "#26337a",
  ["--navy" as string]: "#101a3d",
  ["--periwinkle" as string]: "#a9baff",
  ["--mint" as string]: "#ddf3e6",
  ["--mint-ink" as string]: "#1f5a3a",
  ["--good" as string]: "#16a34a",
  ["--warn" as string]: "#b45309",
  ["--warn-soft" as string]: "#fef3c7",
  ["--danger" as string]: "#dc2626",
  ["--series-1" as string]: "#2f55f4",
  ["--series-2" as string]: "#10b981",
  ["--grid" as string]: "#e6eaf5",
};

export default function LandingPage() {
  return (
    <div style={LIGHT_THEME_VARS} className="min-h-dvh bg-bg text-fg">
      <LandingNav />

      <main>
        {/* HERO estilo Factorial: título + descripción + CTA + carrusel fiel de la app */}
        <section className="relative overflow-hidden border-b border-line/70 pb-8 pt-10 sm:pb-12 sm:pt-16">
          {/* Fondo atmosférico suave con la paleta de Gym Planner */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background:
                "radial-gradient(60% 55% at 15% 85%, rgba(47, 85, 244, 0.14), transparent 70%), radial-gradient(55% 50% at 85% 80%, rgba(16, 185, 129, 0.13), transparent 70%), radial-gradient(50% 40% at 50% 0%, rgba(169, 186, 255, 0.16), transparent 65%)",
            }}
          />

          <div className="mx-auto max-w-3xl px-4 text-left sm:px-6 md:text-center lg:px-8">
            <h1 className="font-display text-[38px] font-bold leading-[1.06] tracking-[-0.025em] text-fg sm:text-5xl lg:text-[56px]">
              Tu asistente personal de entrenamiento y bienestar
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-lg md:mx-auto">
              Tu planificador de gimnasio, nutrición y bienestar en un solo lugar.
            </p>
          </div>

          <HeroAppCarousel />
        </section>

        {/* SECCIÓN 1: MOTIVACIÓN SIN FILTROS Y EL RETO */}
        <section id="motivacion" className="scroll-mt-20 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full bg-warn-soft px-3 py-1 text-xs font-semibold text-warn">
                Motivación sin filtros · El Reto
              </span>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
                El único planificador que te dice «go to the fucking gym» con cariño.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted">
                Elige el tono que mejor funciona contigo — humor gymbro, cañero sin excusas o motivación a tope — y deja
                que las notificaciones y tu racha semanal te empujen justo cuando el sofá empieza a ganar.
              </p>
            </div>

            <div className="mt-10">
              <MotivationShowcase />
            </div>
          </div>
        </section>

        {/* SECCIÓN 2: FUNCIONALIDADES + RIR */}
        <section id="funcionalidades" className="scroll-mt-20 border-y border-line/70 bg-surface/60 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink">
                Planificación, actividades y registro
              </span>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
                Todo lo que pasa en el gimnasio (y fuera de él), bajo control.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted">
                Diseñado para que en el gimnasio solo tengas que levantar hierro y tocar la pantalla lo mínimo: rutinas
                claras, actividades extra, descansos medidos y progresión basada en datos reales.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {CORE_FEATURES.map((feat) => (
                <article
                  key={feat.title}
                  className="flex flex-col rounded-3xl border border-line bg-card p-6 shadow-xs transition-colors hover:border-accent/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <RestEmblem id={feat.emblem} className="h-14 w-14 shrink-0" />
                    <span className="rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted">
                      {feat.badge}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-lg font-bold leading-snug text-fg">{feat.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{feat.desc}</p>
                </article>
              ))}
            </div>

            {/* Bloque interactivo de RIR */}
            <div className="mt-10">
              <RirExplainer />
            </div>
          </div>
        </section>

        {/* SECCIÓN 3: BIENESTAR Y RETROSPECTIVA */}
        <section id="bienestar" className="scroll-mt-20 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full bg-mint px-3 py-1 text-xs font-semibold text-mint-ink">
                Bienestar y retrospectiva diaria
              </span>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
                No todo son kilos: registra cómo te sientes y aprende de ti.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted">
                Al cerrar el día anotas tu estado de ánimo, sueño, hidratación, molestias o una nota breve. Con el
                tiempo descubres qué hábitos te hacen rendir mejor y cuándo tu cuerpo te pide descanso de verdad.
              </p>
            </div>

            <div className="mt-10">
              <WellbeingShowcase />
            </div>
          </div>
        </section>

        {/* SECCIÓN 4: INTELIGENCIA ARTIFICIAL + INSTINCT */}
        <section id="ia" className="scroll-mt-20 border-t border-line/70 bg-surface/60 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink">
                Inteligencia Artificial · Comidas e Instinct
              </span>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
                Tu comida con IA y tu asistente personal en WhatsApp.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted">
                Olvídate de rellenar formularios eternos. Registra tus platos en lenguaje natural o con foto, y conecta
                Gym Planner con <strong className="font-semibold text-fg">Instinct</strong> para planificar y rellenar
                tu día conversando directamente por WhatsApp.
              </p>
            </div>

            <div className="mt-10">
              <InstinctShowcase />
            </div>
          </div>
        </section>

        {/* CTA FINAL */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-[2rem] bg-navy px-6 py-12 text-center text-white shadow-xl sm:px-12 sm:py-16">
              <div
                aria-hidden
                className="pointer-events-none absolute -top-24 left-1/2 h-64 w-96 -translate-x-1/2 rounded-full bg-accent/35 blur-3xl"
              />
              <div className="relative mx-auto max-w-2xl">
                <div className="mb-4 flex justify-center">
                  <CelebrationEmblem id="went-to-the-gym" className="h-24 w-24" />
                </div>
                <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                  Menos hojas de cálculo, menos excusas, más progreso.
                </h2>
                <p className="mt-4 text-base text-white/75">
                  Empieza hoy tu plan semanal, activa tus avisos cañeros y lleva tus entrenos, comidas y bienestar en el
                  mismo sitio.
                </p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/registro"
                    className="inline-flex items-center justify-center rounded-2xl bg-accent px-6 py-3.5 text-sm font-semibold text-white shadow-md transition-opacity hover:opacity-90"
                  >
                    Crear cuenta gratis
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/15"
                  >
                    Entrar a mi cuenta
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-line bg-card/60 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-sm text-muted sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="" className="h-6 w-6 rounded-md" />
            <span className="font-display font-bold text-fg">Gym Planner</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium">
            <a href="#motivacion" className="hover:text-fg">
              Motivación
            </a>
            <a href="#funcionalidades" className="hover:text-fg">
              Entreno y RIR
            </a>
            <a href="#bienestar" className="hover:text-fg">
              Bienestar
            </a>
            <a href="#ia" className="hover:text-fg">
              IA e Instinct
            </a>
            <Link href="/login" className="hover:text-fg">
              Entrar
            </Link>
            <Link href="/registro" className="hover:text-fg">
              Registro
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
