"use client";

import { useActionState, useState, useTransition } from "react";
import { createApiToken, revokeApiToken } from "@/app/actions";
import { buildMcpStarterPrompt } from "@/lib/mcp-guide";
import { ConfirmDialog } from "./ConfirmDialog";
import { toast } from "./Toast";
import { Button, input, label } from "./ui";

export type TokenRow = { id: number; name: string; scope: string; createdAt: string; lastUsedAt: string | null };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-ES") : "nunca");

export function ApiTokens({ tokens, baseUrl }: { tokens: TokenRow[]; baseUrl: string }) {
  const [state, action, pending] = useActionState(createApiToken, undefined);
  const [revoking, start] = useTransition();
  const [revokingToken, setRevokingToken] = useState<{ id: number; name: string } | null>(null);
  const starterPrompt = buildMcpStarterPrompt(baseUrl);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Crea un token para que una IA (Instinct, Claude, ChatGPT…) consulte qué toca hoy, analice tu entreno y cree rutinas y ejercicios.
      </p>

      <form action={action} className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <div>
          <label className={label} htmlFor="tname">Nombre</label>
          <input id="tname" name="name" placeholder="Instinct" className={input} />
        </div>
        <div>
          <label className={label} htmlFor="tscope">Permisos</label>
          <select id="tscope" name="scope" className={input} defaultValue="edit">
            <option value="edit">Leer + crear/editar</option>
            <option value="read">Solo lectura</option>
          </select>
        </div>
        <Button disabled={pending}>Crear token</Button>
      </form>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}

      {state?.token && (
        <div className="space-y-2 rounded-xl border border-accent bg-accent-soft p-3 text-sm text-accent-ink">
          <p className="font-semibold">Copia el token ahora: no se volverá a mostrar.</p>
          <code className="block break-all rounded-lg bg-bg p-2 text-xs text-fg">{state.token}</code>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              navigator.clipboard?.writeText(state.token!);
              toast("Token copiado");
            }}
          >
            Copiar
          </Button>
        </div>
      )}

      {tokens.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2">
              <span>
                <span className="block font-medium">{t.name}</span>
                <span className="block text-xs text-muted">
                  {t.scope === "read" ? "Solo lectura" : "Leer + editar"} · creado {fmt(t.createdAt)} · último uso {fmt(t.lastUsedAt)}
                </span>
              </span>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={revoking}
                onClick={() => setRevokingToken({ id: t.id, name: t.name })}
              >
                Revocar
              </Button>
            </li>
          ))}
        </ul>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer font-medium">Cómo conectarla</summary>
        <div className="mt-2 space-y-2 text-muted">
          <p>
            <strong className="text-fg">MCP</strong> (Claude Code, Cursor, etc.): URL <code className="break-all">{baseUrl}/api/mcp</code> con la cabecera
            <code> Authorization: Bearer TU_TOKEN</code>.
          </p>
          <p>
            <strong className="text-fg">API REST</strong>: <code className="break-all">{baseUrl}/api/v1/openapi.json</code> describe todos los endpoints (p. ej.
            <code> GET /api/v1/today</code>). Cualquier IA con acceso HTTP puede usarla con el mismo token.
          </p>
          <p>El enlace a la rutina de hoy se abre en tu móvil con tu sesión iniciada.</p>
          <p>
            El servidor MCP envía automáticamente estas instrucciones al conectarse y expone los prompts{" "}
            <code>onboarding</code>, <code>workout_reminder</code>, <code>meal_reminder</code>,{" "}
            <code>daily_briefing</code> y <code>weekly_review</code>, además del recurso{" "}
            <code>gym-planner://guide</code>.
          </p>
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-fg">Prompt de inicialización (Claude, Instinct, ChatGPT)</strong>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  navigator.clipboard?.writeText(starterPrompt);
                  toast("Prompt copiado");
                }}
              >
                Copiar prompt
              </Button>
            </div>
            <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-bg p-3 text-xs text-fg">
              {starterPrompt}
            </pre>
          </div>
        </div>
      </details>

      <ConfirmDialog
        open={revokingToken !== null}
        title={revokingToken ? `¿Revocar "${revokingToken.name}"?` : "¿Revocar token?"}
        description="Las IAs que usen este token dejarán de funcionar inmediatamente."
        confirmLabel="Revocar"
        pending={revoking}
        onCancel={() => setRevokingToken(null)}
        onConfirm={() => {
          if (!revokingToken) return;
          const id = revokingToken.id;
          start(async () => {
            try {
              await revokeApiToken(id);
              setRevokingToken(null);
              toast("Token revocado");
            } catch {
              toast("No se pudo revocar el token", "danger");
            }
          });
        }}
      />
    </div>
  );
}
