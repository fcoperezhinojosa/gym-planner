"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const NAV_LINKS = [
  { href: "#motivacion", label: "Motivación" },
  { href: "#funcionalidades", label: "Entreno y RIR" },
  { href: "#bienestar", label: "Bienestar" },
  { href: "#ia", label: "IA e Instinct" },
] as const;

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        scrolled || menuOpen
          ? "border-b border-line/70 bg-bg/82 shadow-[0_8px_30px_-18px_rgba(14,21,48,0.16)] backdrop-blur-xl"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
        <Link
          href="/landing"
          className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <img src="/icon.svg" alt="" className="h-8 w-8 shrink-0 rounded-xl shadow-xs" />
          <span className="whitespace-nowrap font-display text-lg font-bold tracking-[-0.03em] text-fg sm:text-xl">
            Gym Planner
          </span>
        </Link>

        <nav aria-label="Secciones" className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-sm font-medium text-muted transition-colors duration-150 hover:text-fg focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          <Link
            href="/login"
            className="hidden whitespace-nowrap text-sm font-medium text-muted transition-colors duration-150 hover:text-fg focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent sm:inline-flex"
          >
            Entrar
          </Link>
          <Link
            href="/registro"
            className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg shadow-[0_6px_20px_-6px_rgba(47,85,244,0.55)] transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#2347e5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Empezar gratis
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={menuOpen}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card/80 text-fg ring-1 ring-line transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:hidden"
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
        <div className="border-t border-line/70 bg-bg/95 px-4 py-4 backdrop-blur-xl md:hidden">
          <nav aria-label="Secciones móvil" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-fg transition-colors hover:bg-card-2"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-3 flex items-center gap-3 border-t border-line/70 pt-3">
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="flex-1 rounded-full py-2.5 text-center text-sm font-medium text-fg ring-1 ring-line transition-colors hover:bg-card-2"
              >
                Entrar
              </Link>
              <Link
                href="/registro"
                onClick={() => setMenuOpen(false)}
                className="flex-1 rounded-full bg-accent py-2.5 text-center text-sm font-semibold text-accent-fg"
              >
                Empezar gratis
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
