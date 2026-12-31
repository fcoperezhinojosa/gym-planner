"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

type SlideId = "hoy" | "calendario" | "analitica" | "nutricion" | "bienestar" | "whatsapp";

type SlideSpec = {
  id: SlideId;
  pill: string;
  render: () => ReactNode;
};

const RING_R = 130;
const RING_C = 2 * Math.PI * RING_R;
const RING_GAP = 14;

/** Réplica fiel de la vista Hoy (`src/app/(app)/(hoy)/page.tsx`) */
function HoyPreview() {
  const segments = [{ color: "var(--navy)" }, { color: "var(--accent)" }];
  const n = segments.length;
  const seg = RING_C / n - RING_GAP;
  const weekPlan = [
    { d: "Lun", state: "done" },
    { d: "Mar", state: "today-done" },
    { d: "Mié", state: "gym" },
    { d: "Jue", state: "gym" },
    { d: "Vie", state: "rest" },
    { d: "Sáb", state: "rest" },
    { d: "Dom", state: "rest" },
  ] as const;

  return (
    <div className="space-y-2.5 text-left">
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] text-muted">Martes, 29 de diciembre</p>
          <p className="font-display text-base font-bold leading-tight tracking-tight text-fg">Buen trabajo, Juan</p>
        </div>
        <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-line bg-card px-2 text-[10px] font-semibold text-muted">
          Semana B
        </span>
      </div>

      {/* DayRing real de Hoy */}
      <div className="relative mx-auto h-[112px] w-[112px]">
        <svg viewBox="0 0 300 300" fill="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="150" cy="150" r="114" fill="var(--navy)" />
          {segments.map((sg, i) => (
            <circle
              key={i}
              cx="150"
              cy="150"
              r={RING_R}
              stroke={sg.color}
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${seg} ${RING_C}`}
              strokeDashoffset={-(i * (seg + RING_GAP) + RING_GAP / 2)}
              transform="rotate(-90 150 150)"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[8px] font-semibold tracking-[0.14em] text-periwinkle">✓ HECHO HOY</span>
          <span className="font-display text-[26px] font-bold leading-none tracking-[-0.03em] text-white tabular">
            401
          </span>
          <span className="text-[9px] text-[#c5ceea]">kcal · 56 min</span>
        </div>
      </div>

      {/* Tarjeta "Hoy has hecho" */}
      <div className="rounded-2xl border border-line bg-surface px-3 py-2">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="font-display text-xs font-bold text-fg">Hoy has hecho</span>
          <span className="text-[10px] font-semibold text-accent-text">+ Añadir</span>
        </div>
        <div className="mb-1.5 h-1.5 w-full rounded-full bg-navy" />
        <div className="flex items-center gap-2 text-[11px]">
          <span className="h-2 w-2 shrink-0 rounded-full bg-navy" />
          <span className="min-w-0 flex-1 truncate font-semibold text-fg">Sesión B2 · pierna</span>
          <span className="shrink-0 text-[10px] text-muted tabular">56 min · 401 kcal</span>
        </div>
      </div>

      {/* Dúo bento real: Esta semana + Kcal semana */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-accent-soft p-2.5 text-accent-ink">
          <span className="block text-[10px] font-semibold opacity-85">Esta semana</span>
          <div className="mt-0.5 flex items-baseline gap-0.5">
            <span className="font-display text-xl font-bold leading-none text-fg tabular">2</span>
            <span className="text-xs font-semibold text-muted tabular">/4</span>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1">
            <span className="h-1.5 rounded-full bg-navy" />
            <span className="h-1.5 rounded-full bg-navy" />
            <span className="h-1.5 rounded-full bg-card/70" />
            <span className="h-1.5 rounded-full bg-card/70" />
          </div>
        </div>
        <div className="rounded-2xl bg-mint p-2.5 text-mint-ink">
          <span className="block text-[10px] font-semibold opacity-90">Kcal semana</span>
          <span className="mt-0.5 block font-display text-xl font-bold leading-none text-fg tabular">3.433</span>
          <span className="mt-1 block text-[9px] font-medium opacity-85 tabular">471 min entrenados</span>
        </div>
      </div>

      {/* Plan de la semana exacto */}
      <div className="rounded-2xl border border-line bg-surface px-3 py-2">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="font-display text-[11px] font-bold text-fg">Plan de la semana</span>
          <span className="text-[10px] font-semibold text-accent-text">Ver calendario</span>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {weekPlan.map((w) => {
            const done = w.state === "done" || w.state === "today-done";
            return (
              <div key={w.d} className="flex flex-col items-center gap-0.5">
                <span
                  className={
                    done
                      ? "flex h-6 w-6 items-center justify-center rounded-full bg-navy text-[10px] font-bold text-white"
                      : "flex h-6 w-6 items-center justify-center rounded-full border border-line bg-card text-[9px] text-muted"
                  }
                >
                  {done ? "✓" : w.state === "gym" ? "🏋" : "☾"}
                </span>
                <span
                  className={
                    w.state === "today-done" ? "text-[9px] font-bold text-accent-text" : "text-[9px] text-muted"
                  }
                >
                  {w.d}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Réplica fiel de la vista Calendario (`src/components/CalendarView.tsx`) */
function CalendarioPreview() {
  const days: {
    num: number;
    emoji: string;
    bar?: "done" | "unwell" | "planned";
    today?: boolean;
    extra?: string;
  }[] = [
    { num: 15, emoji: "🚶", bar: "done" },
    { num: 16, emoji: "😴" },
    { num: 17, emoji: "🏋️", bar: "done" },
    { num: 18, emoji: "🏃", bar: "done" },
    { num: 19, emoji: "🏋️", bar: "done", extra: "+1" },
    { num: 20, emoji: "🤢", bar: "unwell" },
    { num: 21, emoji: "🤢", bar: "unwell" },
    { num: 22, emoji: "😴" },
    { num: 23, emoji: "🏋️", bar: "done" },
    { num: 24, emoji: "🚶", bar: "done" },
    { num: 25, emoji: "😴" },
    { num: 26, emoji: "🏋️", bar: "done" },
    { num: 27, emoji: "😴" },
    { num: 28, emoji: "🏋️", bar: "done" },
    { num: 29, emoji: "🏋️", bar: "done", today: true },
    { num: 30, emoji: "🏋️", bar: "planned" },
    { num: 31, emoji: "🏋️", bar: "planned" },
    { num: 1, emoji: "😴" },
    { num: 2, emoji: "🏋️", bar: "planned" },
    { num: 3, emoji: "🚶", bar: "planned" },
    { num: 4, emoji: "😴" },
  ];

  const barCls = (bar?: "done" | "unwell" | "planned") => {
    if (bar === "done") return "bg-good";
    if (bar === "unwell") return "bg-warn";
    if (bar === "planned") return "bg-periwinkle";
    return "bg-transparent";
  };

  return (
    <div className="space-y-2.5 text-left">
      {/* Cabecera exacta: Entrenos y actividades + toggle Entreno / Bienestar */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-muted">Entrenos y actividades</span>
        <div className="inline-flex rounded-full border border-line bg-surface p-0.5 text-[10px]">
          <span className="rounded-full bg-accent px-2.5 py-0.5 font-semibold text-accent-fg">Entreno</span>
          <span className="px-2 py-0.5 font-medium text-muted">Bienestar</span>
        </div>
      </div>

      {/* Cuadrícula con subrayados de estado reales */}
      <div className="rounded-2xl border border-line bg-surface p-2.5">
        <div className="mb-1.5 grid grid-cols-7 text-center text-[9px] font-medium text-muted">
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {days.map((d, i) => (
            <div
              key={i}
              className={
                d.today
                  ? "flex flex-col items-center justify-center rounded-xl bg-accent-soft/80 py-1 ring-2 ring-accent"
                  : "flex flex-col items-center justify-center rounded-xl py-1"
              }
            >
              <span
                className={
                  d.today
                    ? "text-[9px] font-bold text-accent-ink tabular"
                    : "text-[9px] font-medium text-fg tabular"
                }
              >
                {d.num}
              </span>
              <div className="flex items-center gap-0.5">
                <span className="text-[11px] leading-none">{d.emoji}</span>
                {d.extra && <span className="text-[8px] font-semibold text-muted">{d.extra}</span>}
              </div>
              <span className={`mt-0.5 h-[3px] w-4 rounded-full ${barCls(d.bar)}`} />
            </div>
          ))}
        </div>

        {/* Leyenda real del calendario */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-line pt-2 text-[9px] text-muted">
          <span className="inline-flex items-center gap-1">
            <span className="h-[3px] w-2.5 rounded-full bg-good" />
            Hecho
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-[3px] w-2.5 rounded-full bg-danger" />
            No hecho
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-[3px] w-2.5 rounded-full bg-warn" />
            Enfermo
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-[3px] w-2.5 rounded-full bg-periwinkle" />
            Planificado
          </span>
        </div>
      </div>

      {/* Detalle del día seleccionado exacto */}
      <div className="rounded-2xl border border-line bg-card p-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl leading-none">🏋️</span>
            <div className="min-w-0">
              <p className="text-[10px] text-muted">Martes 29/12 · Semana B</p>
              <p className="truncate font-display text-xs font-bold text-fg">Sesión B2 · pierna y glúteo</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-line bg-surface px-2 py-0.5 text-[9px] font-semibold text-fg">
            ✎ Editar
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between rounded-xl bg-surface px-2.5 py-1.5 text-[10px] text-fg">
          <span className="truncate font-medium">🏋️ Sesión B2 · pierna y glúteo · 56 min</span>
          <span className="text-muted">✕</span>
        </div>
      </div>
    </div>
  );
}

/** Réplica fiel de la vista Analítica (`src/app/(app)/analitica/page.tsx`) */
function AnaliticaPreview() {
  const groups = [
    { name: "Pecho", sets: 14.5, pct: 92, since: "hoy" },
    { name: "Espalda", sets: 16.0, pct: 100, since: "2 d" },
    { name: "Pierna", sets: 12.0, pct: 75, since: "3 d" },
    { name: "Hombro", sets: 10.5, pct: 66, since: "hoy" },
  ];

  return (
    <div className="space-y-3 text-left">
      <div>
        <p className="font-display text-lg font-bold leading-tight text-fg">Analítica</p>
        <p className="text-[11px] text-muted">Últimas 12 semanas</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {[
          { label: "Esta semana", value: "4/5", hint: "días / plan" },
          { label: "Kcal semana", value: "2.140", hint: "media 1.980" },
          { label: "Minutos", value: "245", hint: "media 220" },
          { label: "Racha", value: "6 sem.", hint: "cumpl. 92 %" },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-line bg-surface px-3 py-2">
            <span className="block text-[10px] font-medium text-muted">{s.label}</span>
            <span className="font-display text-lg font-bold text-fg tabular">{s.value}</span>
            <span className="block text-[10px] text-muted">{s.hint}</span>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-line bg-surface p-3">
        <p className="text-xs font-semibold text-fg">Series por grupo muscular</p>
        <p className="mb-2 text-[10px] text-muted">Últimas 4 semanas · media semanal</p>
        <ul className="space-y-2">
          {groups.map((g) => (
            <li key={g.name} className="grid grid-cols-[3.6rem_1fr_4.6rem] items-center gap-2 text-[11px]">
              <span className="font-medium text-fg">{g.name}</span>
              <span className="h-2 overflow-hidden rounded-full bg-card-2">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${g.pct}%`, background: "var(--series-1)" }}
                />
              </span>
              <span className="text-right text-[10px] text-muted tabular">
                {g.sets.toFixed(1)} · {g.since}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Réplica fiel de Comidas / Nutrición IA (`src/components/MealsTracker.tsx`) */
function NutricionPreview() {
  return (
    <div className="space-y-2.5 text-left">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-display text-lg font-bold leading-tight text-fg">Comidas</p>
          <p className="text-[11px] text-muted">Martes, 29 de diciembre</p>
        </div>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-ink">
          Foto IA ✨
        </span>
      </div>

      {/* Foto real del plato analizado dentro de la app */}
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="relative h-24 w-full overflow-hidden">
          <img
            src="/landing/meal-bowl.jpg"
            alt="Bowl de pollo a la plancha, arroz basmati, aguacate y huevo"
            className="h-full w-full object-cover"
          />
          <span className="absolute bottom-1.5 left-2 rounded-full bg-navy/85 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
            Bowl pollo, arroz y aguacate · 645 kcal
          </span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line bg-card px-2 py-1.5 text-center text-[10px] tabular">
          <span>
            <strong className="text-accent-text">52 g</strong> prot
          </span>
          <span>
            <strong className="text-fg">58 g</strong> carbos
          </span>
          <span>
            <strong className="text-fg">21 g</strong> grasas
          </span>
        </div>
      </div>

      {/* Tarjeta de Balance exacta de MealsTracker */}
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <div className="rounded-xl bg-surface p-2">
          <span className="block text-[10px] font-semibold text-muted">Comido</span>
          <span className="font-display text-sm font-bold text-fg tabular">1.840</span>
          <span className="block text-[9px] text-muted">meta 2.150</span>
        </div>
        <div className="rounded-xl bg-surface p-2">
          <span className="block text-[10px] font-semibold text-muted">Gastado</span>
          <span className="font-display text-sm font-bold text-fg tabular">2.410</span>
          <span className="block text-[9px] text-muted">entreno 480</span>
        </div>
        <div className="rounded-xl bg-mint p-2 text-mint-ink">
          <span className="block text-[10px] font-semibold opacity-80">Balance</span>
          <span className="font-display text-sm font-bold tabular">−570</span>
          <span className="block text-[9px] font-medium opacity-85">déficit</span>
        </div>
      </div>

      {/* Barra protagonista de Proteína */}
      <div className="rounded-xl border border-line bg-surface px-3 py-2">
        <div className="mb-1 flex items-baseline justify-between text-[11px]">
          <span className="font-display font-bold text-fg">Proteína</span>
          <span className="font-semibold tabular">
            <span className="text-fg">152</span>
            <span className="text-muted"> / 160 g</span>
            <span className="ml-1 text-accent-text">· faltan 8 g</span>
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-card-2">
          <div className="h-full rounded-full bg-accent" style={{ width: "95%" }} />
        </div>
      </div>
    </div>
  );
}

/** Réplica fiel de Bienestar (`TodayWellbeingCard.tsx` + `WellbeingSummaryCard.tsx`) */
function BienestarPreview() {
  return (
    <div className="space-y-3 text-left">
      {/* Tarjeta exacta TodayWellbeingCard */}
      <div className="flex flex-col justify-between rounded-[22px] border border-line bg-surface p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted">Cómo estás</span>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-line bg-card text-[10px] text-fg">
            ✎
          </span>
        </div>

        <div className="my-2.5 space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xl leading-none">😄</span>
            <span className="font-display text-lg font-bold text-fg">Genial</span>
          </div>
          <p className="text-[11px] text-muted">Buen sueño · Hidratación · Paseo / sol</p>
        </div>

        <div className="flex items-center justify-between border-t border-line pt-2">
          <span className="text-[11px] font-semibold text-muted">Energía</span>
          <div className="flex items-center gap-1.5">
            <span className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={n <= 4 ? "h-2 w-2 rounded-full bg-good" : "h-2 w-2 rounded-full bg-card-2"} />
              ))}
            </span>
            <span className="text-[11px] font-semibold text-muted tabular">4/5</span>
          </div>
        </div>
      </div>

      {/* Resumen de Bienestar y salud */}
      <div className="rounded-2xl border border-line bg-surface p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-fg">Bienestar y salud</span>
          <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-fg">Mes</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-card-2 px-2.5 py-2">
            <span className="block text-[10px] text-muted">Buena energía</span>
            <span className="font-display text-base font-bold text-fg tabular">22 / 28 d</span>
          </div>
          <div className="rounded-xl bg-card-2 px-2.5 py-2">
            <span className="block text-[10px] text-muted">Días enfermo</span>
            <span className="font-display text-base font-bold text-fg tabular">1 d</span>
          </div>
        </div>
        <p className="mt-2 truncate text-[11px] italic text-muted">«Dormí 8h y el press banca voló»</p>
      </div>
    </div>
  );
}

/** Vista WhatsApp integrado con Instinct (aviso matinal + pregunta de estado) */
function WhatsappPreview() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b141a] text-left text-white">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#1f2c34] px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent font-display text-[11px] font-bold">
            IN
          </span>
          <div>
            <p className="text-xs font-semibold leading-tight">Instinct · Gym Planner</p>
            <p className="text-[10px] text-[#25d366]">en línea</p>
          </div>
        </div>
        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-white/70">07:30</span>
      </div>

      <div className="flex-1 space-y-2.5 p-3 text-[11px] leading-snug">
        <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-[#1f2c34] p-2.5 text-white/90">
          <p className="font-semibold text-white">🚨 Hey, go to the fucking gym!</p>
          <p className="mt-1 text-white/80">
            Buenos días 💪 Hoy toca <strong className="text-white">Empuje A</strong>. ¿Cómo te has levantado de
            energía?
          </p>
          <div className="mt-2 rounded-lg border border-white/10 bg-[#111b21] px-2.5 py-1.5">
            <span className="block font-semibold text-[#53bdeb]">gym-planner.vercel.app/rutinas/empuje-a</span>
            <span className="text-[9px] text-white/55">Abrir sesión de hoy · 5 ejercicios</span>
          </div>
        </div>

        <div className="ml-auto max-w-[82%] rounded-2xl rounded-tr-sm bg-[#005c4b] px-2.5 py-2 text-white">
          Dormí de lujo 😄 voy al gym en 15 min
          <span className="ml-1.5 text-[9px] text-white/60">07:34 ✓✓</span>
        </div>

        <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-[#1f2c34] p-2.5 text-white/90">
          Anotado <strong className="text-white">😄 Genial (4/5)</strong> en Bienestar. ¡A reventar el press banca!
        </div>
      </div>
    </div>
  );
}

const SLIDES: readonly SlideSpec[] = [
  { id: "hoy", pill: "Hoy", render: () => <HoyPreview /> },
  { id: "calendario", pill: "Calendario", render: () => <CalendarioPreview /> },
  { id: "analitica", pill: "Analítica", render: () => <AnaliticaPreview /> },
  { id: "nutricion", pill: "Nutrición IA", render: () => <NutricionPreview /> },
  { id: "bienestar", pill: "Bienestar", render: () => <BienestarPreview /> },
  { id: "whatsapp", pill: "WhatsApp integrado", render: () => <WhatsappPreview /> },
];

const AUTO_ADVANCE_MS = 2600;
const TRANSITION_CURVE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function HeroAppCarousel() {
  const [active, setActive] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [paused, setPaused] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const pointerStartX = useRef<number | null>(null);
  const dragging = useRef(false);

  const step = useCallback((delta: number) => {
    setDirection(delta >= 0 ? 1 : -1);
    setActive((prev) => (prev + delta + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (paused) return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches) return;
    const id = window.setInterval(() => {
      setDirection(1);
      setActive((prev) => (prev + 1) % SLIDES.length);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [paused]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartX.current = e.clientX;
    dragging.current = false;
    setPaused(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null) return;
    const dx = e.clientX - pointerStartX.current;
    if (Math.abs(dx) > 6) dragging.current = true;
    setDragOffset(Math.max(-140, Math.min(140, dx)));
  };

  const finishDrag = (endX: number | null) => {
    if (pointerStartX.current !== null && endX !== null) {
      const dx = endX - pointerStartX.current;
      if (Math.abs(dx) > 36) {
        step(dx < 0 ? 1 : -1);
      }
    }
    pointerStartX.current = null;
    setDragOffset(0);
    setPaused(false);
  };

  const n = SLIDES.length;

  return (
    <div
      className="relative mt-10 select-none touch-pan-y sm:mt-12"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        if (pointerStartX.current !== null) finishDrag(null);
        else setPaused(false);
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e.clientX)}
      onPointerCancel={() => finishDrag(null)}
    >
      {/* Escenario circular estilo Factorial con transición fluida por transform */}
      <div className="relative mx-auto h-[495px] max-w-[1440px] overflow-hidden pt-2 [--slide-step:79vw] sm:h-[515px] sm:[--slide-step:356px]">
        {/* Difuminado lateral solo en pantallas grandes para que en mobile asomen bien las tarjetas vecinas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-30 hidden w-24 bg-gradient-to-r from-bg via-bg/50 to-transparent lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-30 hidden w-24 bg-gradient-to-l from-bg via-bg/50 to-transparent lg:block"
        />

        {SLIDES.map((slide, i) => {
          let diff = (i - active + n) % n;
          if (diff > n / 2) diff -= n;

          const isHidden = diff === 3;
          const isCenter = diff === 0;
          const isAdjacent = Math.abs(diff) === 1;
          const isFar = Math.abs(diff) === 2;

          // La tarjeta oculta (opuesta en el bucle) espera en el borde de entrada sin cruzar la pantalla.
          const slotOffset = isHidden ? (direction >= 0 ? 3 : -3) : diff;
          const translateY = isCenter ? 0 : isAdjacent ? 28 : 52;
          const scale = isCenter ? 1 : isAdjacent ? 0.92 : 0.84;
          const opacity = isCenter ? 1 : isAdjacent ? 0.72 : isFar ? 0.28 : 0;
          const blurPx = isCenter ? 0 : isAdjacent ? 1.1 : 2.6;
          const zIndex = isCenter ? 20 : isAdjacent ? 10 : isFar ? 5 : 0;

          return (
            <div
              key={slide.id}
              onClick={() => {
                if (!isCenter && !isHidden && !dragging.current) step(diff > 0 ? 1 : -1);
              }}
              aria-hidden={!isCenter && !isAdjacent}
              style={{
                left: "50%",
                zIndex,
                opacity,
                filter: blurPx > 0 ? `blur(${blurPx}px)` : "none",
                transform: `translate3d(calc(-50% + ${slotOffset} * var(--slide-step) + ${dragOffset}px), ${translateY}px, 0) scale(${scale})`,
                transition:
                  isHidden || dragOffset !== 0
                    ? "none"
                    : `transform 680ms ${TRANSITION_CURVE}, opacity 680ms ${TRANSITION_CURVE}, filter 680ms ${TRANSITION_CURVE}, box-shadow 680ms ${TRANSITION_CURVE}`,
                pointerEvents: isHidden ? "none" : "auto",
              }}
              className={
                isCenter
                  ? "absolute top-2 w-[76vw] max-w-[356px] cursor-grab rounded-[28px] border border-accent/30 bg-card p-3.5 shadow-[0_24px_60px_-15px_rgba(16,26,61,0.22)] ring-1 ring-accent/15 will-change-transform active:cursor-grabbing sm:w-[356px] sm:p-4"
                  : "absolute top-2 w-[76vw] max-w-[356px] cursor-pointer rounded-[28px] border border-line/80 bg-card/90 p-3.5 shadow-md will-change-transform sm:w-[356px] sm:p-4"
              }
            >
              {/* Pastilla superior estilo Factorial */}
              <div className="mb-3 flex justify-center">
                <span
                  className={
                    isCenter
                      ? "inline-flex items-center rounded-full border border-line bg-surface px-4 py-1 text-xs font-semibold text-fg shadow-xs"
                      : "inline-flex items-center rounded-full border border-line/80 bg-surface/80 px-3.5 py-1 text-xs font-medium text-muted"
                  }
                >
                  {slide.pill}
                </span>
              </div>

              {/* Contenido fiel de la app */}
              <div className="pointer-events-none min-h-[380px]">{slide.render()}</div>

              {/* Velo suave sobre las tarjetas secundarias */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[28px] bg-bg/20 transition-opacity duration-500"
                style={{ opacity: isCenter ? 0 : 1 }}
              />
            </div>
          );
        })}
      </div>

      {/* Selector conectado de pantallas (accesible por teclado y tacto) */}
      <div className="mt-4 flex justify-center px-4">
        <div
          className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-3xl bg-card-2/85 p-1 backdrop-blur-md sm:rounded-full"
          role="tablist"
          aria-label="Vistas de la aplicación"
        >
          {SLIDES.map((slide, i) => {
            const isActive = i === active;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setDirection(i >= active ? 1 : -1);
                  setActive(i);
                }}
                className={
                  isActive
                    ? "whitespace-nowrap rounded-full bg-card px-3 py-1.5 text-xs font-semibold text-fg shadow-xs transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3.5 sm:text-sm"
                    : "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-muted transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3.5 sm:text-sm"
                }
              >
                {slide.pill}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
