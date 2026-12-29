"use client";

import Link from "next/link";
import { useState } from "react";

const NAV_LINKS = [
  { href: "#motivacion", label: "Motivación" },
  { href: "#funcionalidades", label: "Entreno y RIR" },
  { href: "#bienestar", label: "Bienestar" },
  { href: "#ia", label: "IA e Instinct" },
] as const;

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3.5 sm:gap-4 sm:px-6 lg:px-8">
        <Link href="/landing" className="flex min-w-0 shrink-0 items-center gap-2">
          <img src="/icon.svg" alt="" className="h-8 w-8 shrink-0 rounded-lg shadow-sm" />
          <span className="whitespace-nowrap font-display text-base font-bold tracking-tight text-fg sm:text-lg">
            Gym Planner
          </span>
        </Link>

        <nav aria-label="Secciones" className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-fg"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/login"
            className="hidden whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold text-fg transition-colors hover:bg-card-2 sm:inline-flex"
          >
            Entrar
          </Link>
          <Link
            href="/registro"
            className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-sm transition-opacity hover:opacity-90 sm:px-4 sm:text-sm"
          >
            Empezar gratis
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Abrir menú"
            aria-expanded={menuOpen}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-fg md:hidden"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              {menuOpen ? (
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-line bg-card px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-fg hover:bg-card-2"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-2 flex gap-2 border-t border-line pt-3">
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="flex-1 rounded-full border border-line bg-surface px-3 py-2 text-center text-sm font-semibold text-fg"
              >
                Entrar
              </Link>
              <Link
                href="/registro"
                onClick={() => setMenuOpen(false)}
                className="flex-1 rounded-full bg-accent px-3 py-2 text-center text-sm font-semibold text-accent-fg"
              >
                Crear cuenta
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
