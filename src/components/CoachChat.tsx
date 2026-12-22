"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { clearCoachChat } from "@/app/actions";
import type { CoachActionPayload } from "@/lib/coach-rules";
import { ActionProposalBox } from "./CoachActionBox";
import { toast } from "./Toast";
import { Button, Card, cx } from "./ui";

const QUICK_PROMPTS = [
  "¿En qué ejercicios puedo subir de peso según mi RIR?",
  "¿Cómo llevo el cardio y el balance calórico esta semana?",
  "Revisa mi reparto de series por grupo muscular",
  "Sugiere una cena alta en proteína para cuadrar mis macros de hoy",
];

/** Chat en streaming con el Coach. Va en su propio chunk porque el SDK de IA pesa ~340 KB. */
export default function CoachChat({
  aiConnected,
  modelId,
  initialMessages,
  initialPrompt,
}: {
  aiConnected: boolean;
  modelId: string;
  initialMessages: UIMessage[];
  initialPrompt?: string | null;
}) {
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

  function submitText(text: string) {
    const clean = text.trim();
    if (!clean || isBusy || !aiConnected) return;
    void sendMessage({ text: clean });
    setInputValue("");
  }

  return (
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
              try {
                await clearCoachChat();
                setMessages([]);
                toast("Conversación reiniciada");
              } catch {
                toast("No se pudo reiniciar la conversación", "danger");
              }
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
  );
}
