"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { applyCoachAction, clearCoachChat, dismissCoachInsight } from "@/app/actions";
import type { CoachActionPayload, CoachInsightCard } from "@/lib/coach-rules";
import { activityLabel } from "@/lib/kcal";
import { toast } from "./Toast";
import { Button, Card, cx } from "./ui";

const QUICK_PROMPTS = [
  "¿En qué ejercicios puedo subir de peso según mi RIR?",
  "¿Cómo llevo el cardio y el balance calórico esta semana?",
  "Revisa mi reparto de series por grupo muscular",
  "Sugiere una cena alta en proteína para cuadrar mis macros de hoy",
];

const SEVERITY_CLS: Record<CoachInsightCard["severity"], string> = {
  good: "border-mint-ink/30 bg-mint text-mint-ink",
  tip: "border-accent/30 bg-accent-soft text-accent-ink",
  warn: "border-warn/40 bg-warn-soft text-fg",
};

function actionButtonLabel(action: CoachActionPayload): string {
  if (action.type === "increase_routine_weight") {
    return `Subir a ${action.nextWeightKg} kg en "${action.routineName}"`;
  }
  if (action.type === "add_plan_cardio") {
    return `Añadir ${activityLabel(action.activityType).toLowerCase()} el ${action.weekdayLabel.toLowerCase()}`;
  }
  return `Fijar meta en ${action.targetDailyKcal.toLocaleString("es-ES")} kcal/día`;
}

function ActionProposalBox({
  action,
  reason,
  insightId,
  onApplied,
}: {
  action: CoachActionPayload;
  reason?: string;
  insightId?: number;
  onApplied?: () => void;
}) {
  const [applied, setApplied] = useState(false);
  const [pending, start] = useTransition();

  return (
    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card p-2.5 text-xs">
      <div className="min-w-0 flex-1">
        <p className="font-bold text-fg">{actionButtonLabel(action)}</p>
        {reason && <p className="mt-0.5 text-muted">{reason}</p>}
      </div>
      {applied ? (
        <span className="rounded-lg bg-mint px-2.5 py-1 font-bold text-mint-ink">Aplicado ✓</span>
      ) : (
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await applyCoachAction(action, insightId);
              if (!res.ok) {
                toast(res.error ?? "No se pudo aplicar el cambio", "danger");
                return;
              }
              setApplied(true);
              toast(res.message ?? "Cambio aplicado ✓");
              onApplied?.();
            })
          }
        >
          Aplicar
        </Button>
      )}
    </div>
  );
}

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
  const [inputValue, setInputValue] = useState(initialPrompt ?? "");
  const [clearing, startClear] = useTransition();
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const transport = useMemo(() => new DefaultChatTransport({ api: "/api/ai/coach/chat" }), []);
  const { messages, sendMessage, status, error, setMessages } = useChat({
    transport,
    messages: initialMessages,
  });

  const isBusy = status === "submitted" || status === "streaming";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, status]);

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

  function submitText(text: string) {
    const clean = text.trim();
    if (!clean || isBusy || !aiConnected) return;
    void sendMessage({ text: clean });
    setInputValue("");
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

      {/* Bloque de Chat en streaming con el Coach */}
      <Card className="flex flex-col rounded-3xl p-4">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2.5">
          <div>
            <h2 className="font-display text-base font-bold">Pregunta a tu Coach</h2>
            <p className="text-[11px] text-muted">
              {aiConnected ? `Modelo activo: ${modelId}` : "Requiere clave de Google Gemini"}
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              disabled={clearing || isBusy}
              onClick={() =>
                startClear(async () => {
                  await clearCoachChat();
                  setMessages([]);
                  toast("Conversación reiniciada");
                })
              }
              className="cursor-pointer text-xs font-semibold text-muted hover:text-fg"
            >
              Nueva consulta
            </button>
          )}
        </div>

        {/* Sugerencias rápidas */}
        {messages.length === 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={!aiConnected || isBusy}
                onClick={() => submitText(q)}
                className="cursor-pointer rounded-full border border-line bg-surface px-3 py-1.5 text-left text-xs font-medium text-fg transition hover:border-accent disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Historial de mensajes */}
        {messages.length > 0 && (
          <div className="mb-3 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
            {messages.map((m) => {
              const isUser = m.role === "user";
              return (
                <div key={m.id} className={cx("flex", isUser ? "justify-end" : "justify-start")}>
                  <div
                    className={cx(
                      "max-w-[90%] space-y-2 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                      isUser ? "bg-accent text-accent-fg" : "border border-line bg-surface text-fg",
                    )}
                  >
                    {m.parts.map((part, idx) => {
                      if (part.type === "text") {
                        return (
                          <div key={idx} className="whitespace-pre-wrap">
                            {part.text}
                          </div>
                        );
                      }
                      if (
                        (part.type === "tool-propose_weight_increase" ||
                          part.type === "tool-propose_cardio_slot" ||
                          part.type === "tool-propose_kcal_adjustment") &&
                        "output" in part &&
                        part.output &&
                        typeof part.output === "object" &&
                        "proposal" in part.output
                      ) {
                        const out = part.output as { proposal: CoachActionPayload; reason?: string };
                        return <ActionProposalBox key={idx} action={out.proposal} reason={out.reason} />;
                      }
                      return null;
                    })}
                  </div>
                </div>
              );
            })}
            {isBusy && (
              <p className="px-2 text-xs text-muted animate-pulse">El Coach está revisando tus datos…</p>
            )}
            <div ref={bottomRef} />
          </div>
        )}

        {error && (
          <p className="mb-3 rounded-xl bg-danger/10 p-2.5 text-xs text-danger">
            {error.message || "No se pudo conectar con Gemini"}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitText(inputValue);
          }}
          className="flex items-center gap-2"
        >
          <input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            disabled={!aiConnected || isBusy}
            placeholder={aiConnected ? "Pregúntale sobre tus pesos, cardio, déficit o comidas…" : "Conecta Gemini en Perfil para chatear"}
            className="h-11 flex-1 rounded-full border border-line bg-surface px-4 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:opacity-60"
          />
          <Button type="submit" disabled={!aiConnected || isBusy || !inputValue.trim()} className="rounded-full px-5">
            Enviar
          </Button>
        </form>
      </Card>
    </div>
  );
}
