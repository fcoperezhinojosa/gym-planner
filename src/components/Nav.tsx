"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";
import { ThemeToggle } from "./ThemeToggle";

const PRIMARY_ITEMS = [
  { href: "/", label: "Hoy", icon: "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
  { href: "/calendario", label: "Calendario", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
  { href: "/comidas", label: "Comidas", icon: "M4 3v7a3 3 0 0 0 6 0V3M7 3v18M15 3c2.5 0 4 2.2 4 5.5V14h-3v7" },
  { href: "/coach", label: "Coach", icon: "M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" },
];

const SECONDARY_ITEMS = [
  { href: "/rutinas", label: "Rutinas" },
  { href: "/analitica", label: "Analítica" },
  { href: "/plan", label: "Plan semanal" },
  { href: "/ejercicios", label: "Ejercicios" },
  { href: "/actividades", label: "Actividades" },
  { href: "/cierre", label: "Cierre del día" },
  { href: "/perfil", label: "Perfil y ajustes" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}

export function userInitialFromName(name?: string | null): string {
  const firstWord = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return (firstWord.charAt(0) || "U").toUpperCase();
}

export function Nav({ userName }: { userName?: string | null }) {
  const path = usePathname();
  const accountActive = SECONDARY_ITEMS.some((m) => isActive(path, m.href));
  const firstWord = (userName ?? "").trim().split(/\s+/)[0] || "Perfil";
  const initial = userInitialFromName(userName);

  return (
    <>
      {/* Cabecera superior con avatar de inicial a la derecha */}
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-0 md:justify-end md:px-8 md:pt-6">
        <Link href="/" className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-fg md:hidden">
          <img src="/icon.svg" alt="" className="h-6 w-6" />
          <span>Gym Planner</span>
        </Link>
        <Link
          href="/perfil"
          aria-label={`Menú y perfil de ${firstWord}`}
          title={`${firstWord} · Más opciones y perfil`}
          className={cx(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold transition active:scale-95",
            accountActive
              ? "bg-accent text-accent-fg shadow-[0_0_0_3px_var(--accent-soft)]"
              : "border border-line bg-accent-soft text-accent-ink hover:border-accent",
          )}
        >
          {initial}
        </Link>
      </div>

      {/* Escritorio */}
      <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-line bg-card px-3 py-5 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2 font-display text-lg font-bold tracking-tight">
          <img src="/icon.svg" alt="" className="h-7 w-7" /> Gym Planner
        </Link>
        <nav className="flex flex-col gap-1">
          {PRIMARY_ITEMS.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              className={cx(
                "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                isActive(path, it.href) ? "bg-accent-soft font-semibold text-accent-ink" : "text-muted hover:bg-card-2 hover:text-fg",
              )}
            >
              <Icon d={it.icon} />
              {it.label}
            </Link>
          ))}
          <div className="my-2 border-t border-line" />
          {SECONDARY_ITEMS.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              className={cx(
                "rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                isActive(path, it.href) ? "bg-accent-soft font-semibold text-accent-ink" : "text-muted hover:bg-card-2 hover:text-fg",
              )}
            >
              {it.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto px-1">
          <ThemeToggle />
        </div>
      </aside>

      {/* Móvil: 4 pestañas principales */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {PRIMARY_ITEMS.map((it) => {
          const active = isActive(path, it.href);
          return (
            <Link
              key={it.href}
              href={it.href}
              className={cx(
                "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors",
                active ? "font-semibold text-accent-text" : "text-muted",
              )}
            >
              <Icon d={it.icon} />
              {it.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
