"use client";

import type { UIMessage } from "ai";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { dismissCoachInsight } from "@/app/actions";
import type { CoachInsightCard } from "@/lib/coach-rules";
import { ActionProposalBox } from "./CoachActionBox";
import { toast } from "./Toast";
import { Button, Card, cx } from "./ui";

const SEVERITY_CLS: Record<CoachInsightCard["severity"], string> = {
  good: "border-mint-ink/30 bg-mint text-mint-ink",
  tip: "border-accent/30 bg-accent-soft text-accent-ink",
  warn: "border-warn/40 bg-warn-soft text-fg",
};

const CoachChat = dynamic(() => import("./CoachChat"), {
  ssr: false,
  loading: () => <Card className="h-56 animate-pulse rounded-3xl bg-card-2 p-4" />,
});

export function CoachHub({
  aiConnected,
  modelId,
  initialInsights,
  initialMessages,
  initialPrompt,
  quickStats,
}: {
  aiConnected: boolean;
  modelId: string;
  initialInsights: CoachInsightCard[];
  initialMessages: UIMessage[];
  initialPrompt?: string | null;
  quickStats: {
    goalLabel: string;
    cardioMinThisWeek: number;
    targetCardioMin: number;
    todayProteinG: number;
    targetProteinG: number;
  };
}) {
  const [insights, setInsights] = useState<CoachInsightCard[]>(initialInsights);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  async function runWeeklyReview() {
    setReviewing(true);
    setReviewError(null);
    try {
      const res = await fetch("/api/ai/coach/review", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error ?? "No se pudo generar el diagnóstico");
        return;
      }
      if (Array.isArray(data.insights)) {
        setInsights(data.insights);
        toast("Revisión del Coach actualizada ✓");
      }
    } catch {
      setReviewError("Error de red al contactar con Gemini");
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabecera de estado rápido del atleta */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl border border-line bg-card p-3">
          <span className="block text-[11px] font-semibold text-muted">Objetivo</span>
          <span className="mt-0.5 block truncate font-display text-sm font-bold text-fg">{quickStats.goalLabel}</span>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3">
          <span className="block text-[11px] font-semibold text-muted">Cardio sem.</span>
          <span className="mt-0.5 block font-display text-sm font-bold tabular text-fg">
            {quickStats.cardioMinThisWeek} / {quickStats.targetCardioMin} m
          </span>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3">
          <span className="block text-[11px] font-semibold text-muted">Proteína hoy</span>
          <span className="mt-0.5 block font-display text-sm font-bold tabular text-fg">
            {quickStats.todayProteinG} / {quickStats.targetProteinG} g
          </span>
        </div>
      </div>

      {!aiConnected && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-accent/40 bg-accent-soft p-4 text-sm text-accent-ink">
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold">Conecta tu cuenta de Google Gemini</p>
            <p className="text-xs opacity-90">
              Añade tu API Key gratuita de Google AI Studio en Perfil para desbloquear el chat en vivo y el análisis personalizado.
            </p>
          </div>
          <Link href="/perfil" className="rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg">
            Conectar gratis →
          </Link>
        </Card>
      )}

      {/* Bloque de Diagnóstico / Insights accionables */}
      <Card className="space-y-3 rounded-3xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold">Diagnóstico de tu Coach</h2>
            <p className="text-xs text-muted">
              Cruza tu histórico de pesas, sensación RIR, cardio y nutrición
            </p>
          </div>
          {aiConnected && (
            <Button type="button" size="sm" variant="secondary" disabled={reviewing} onClick={() => void runWeeklyReview()}>
              {reviewing ? "Analizando…" : "✨ Analizar con Gemini"}
            </Button>
          )}
        </div>

        {reviewError && <p className="rounded-xl bg-danger/10 p-2.5 text-xs text-danger">{reviewError}</p>}

        {insights.length === 0 ? (
          <p className="rounded-2xl bg-surface p-4 text-center text-xs text-muted">
            Todo en orden por ahora. Registra entrenos con RIR y tus comidas, o pulsa{" "}
            <strong className="text-fg">Analizar con Gemini</strong> para recibir recomendaciones a medida.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {insights.map((ins, idx) => (
              <li
                key={ins.id ?? `det-${idx}`}
                className={cx("rounded-2xl border p-3.5", SEVERITY_CLS[ins.severity] ?? SEVERITY_CLS.tip)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase opacity-75">
                        {ins.source === "ai" ? "Coach IA" : "Señal automática"}
                      </span>
                    </div>
                    <p className="font-display text-sm font-bold">{ins.title}</p>
                    <p className="mt-0.5 text-xs opacity-90">{ins.body}</p>
                  </div>
                  {ins.id && (
                    <button
                      type="button"
                      aria-label="Descartar consejo"
                      onClick={() => {
                        const id = ins.id!;
                        setInsights((prev) => prev.filter((x) => x.id !== id));
                        void dismissCoachInsight(id);
                      }}
                      className="cursor-pointer px-1 text-xs opacity-60 hover:opacity-100"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {ins.action && (
                  <ActionProposalBox
                    action={ins.action}
                    insightId={ins.id}
                    onApplied={() => {
                      if (ins.id) {
                        setTimeout(() => setInsights((prev) => prev.filter((x) => x.id !== ins.id)), 900);
                      }
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CoachChat aiConnected={aiConnected} modelId={modelId} initialMessages={initialMessages} initialPrompt={initialPrompt} />
    </div>
  );
}
