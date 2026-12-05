"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { disconnectGeminiConfig, saveGeminiConfig } from "@/app/actions";
import type { PublicAiConfig } from "@/lib/ai/provider";
import { ConfirmDialog } from "./ConfirmDialog";
import { toast } from "./Toast";
import { Button, cx, input, label } from "./ui";

const MODELS = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash (Recomendado)",
    desc: "Rápido, compatible con capa gratuita y visión de comidas",
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash Lite",
    desc: "Ultraligero y con mayor margen diario de peticiones gratuitas",
  },
  {
    id: "gemini-3-flash",
    label: "Gemini 3 Flash",
    desc: "Nueva generación rápida para Coach y análisis de platos",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    desc: "Mayor razonamiento para análisis profundos",
  },
];

export function GeminiConfigCard({ config }: { config: PublicAiConfig }) {
  const [state, action, pending] = useActionState(saveGeminiConfig, undefined);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [disconnecting, startDisconnect] = useTransition();

  useEffect(() => {
    if (state?.ok) toast("Google Gemini conectado y verificado ✓");
  }, [state]);

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface p-3">
        <div className="min-w-0">
          <span className="block text-xs text-muted">Proveedor de IA (Coach y Comidas)</span>
          <span className="font-display text-sm font-bold text-fg">Google Gemini</span>
        </div>
        <span
          className={cx(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
            config.connected ? "bg-mint text-mint-ink" : "bg-card-2 text-muted",
          )}
        >
          <span className={cx("h-2 w-2 rounded-full", config.connected ? "bg-good" : "bg-muted")} />
          {config.connected ? `Conectado (${config.keyHint})` : "Sin conectar"}
        </span>
      </div>

      <p className="text-xs text-muted">
        Usa tu propia cuenta de Google AI Studio (tiene <strong className="text-fg">capa gratuita sin tarjeta</strong>). Tu clave se guarda cifrada (AES-256) y el uso se descuenta solo de tu cuota personal.
      </p>

      <a
        href="https://aistudio.google.com/apikey"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-card-2 px-3 text-xs font-semibold text-accent-text transition hover:border-accent"
      >
        Obtener API Key gratis en Google AI Studio ↗
      </a>

      <form action={action} className="space-y-3">
        <div>
          <label className={label} htmlFor="gemini-api-key">
            {config.connected ? "Cambiar API Key (deja vacío para mantener la actual)" : "API Key de Google AI Studio"}
          </label>
          <input
            id="gemini-api-key"
            name="apiKey"
            type="password"
            autoComplete="off"
            placeholder={config.connected ? `Guardada: ${config.keyHint}` : "AIzaSy..."}
            className={input}
          />
        </div>

        <div>
          <label className={label} htmlFor="gemini-model">
            Modelo
          </label>
          <select id="gemini-model" name="model" defaultValue={config.model} className={input}>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted">
            {MODELS.find((m) => m.id === config.model)?.desc ?? MODELS[0].desc}
          </p>
        </div>

        {state?.error && <p className="text-sm text-danger">{state.error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={pending}>{pending ? "Verificando con Gemini…" : config.connected ? "Probar y actualizar" : "Probar y conectar"}</Button>
          {config.connected && (
            <Button type="button" variant="danger" disabled={disconnecting} onClick={() => setConfirmOpen(true)}>
              Desconectar
            </Button>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        title="¿Desconectar Google Gemini?"
        description="Se eliminará tu API Key cifrada de Gym Planner. El Coach y el análisis automático de fotos dejarán de estar activos hasta que vuelvas a conectarla."
        confirmLabel="Desconectar"
        pending={disconnecting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() =>
          startDisconnect(async () => {
            try {
              await disconnectGeminiConfig();
              setConfirmOpen(false);
              toast("Clave de Gemini eliminada");
            } catch {
              toast("No se pudo desconectar", "danger");
            }
          })
        }
      />
    </div>
  );
}
