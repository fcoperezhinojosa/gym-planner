"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { createRoutineFromSession, updateRoutineFromSession } from "@/app/actions";
import { markRoutineSaved, readRoutineSaved, subscribeRoutineSaveState } from "@/lib/routine-save-state";
import { toast } from "./Toast";
import { Button, Card, input } from "./ui";

const getServerSnapshot = () => null;

export function SaveRoutinePanel({ sessionId, routineName, hasChanges }: { sessionId: number; routineName: string; hasChanges: boolean }) {
  const [mode, setMode] = useState<"idle" | "new">("idle");
  const [newName, setNewName] = useState(`${routineName} v2`);
  const [pending, start] = useTransition();
  const saved = useSyncExternalStore(
    subscribeRoutineSaveState,
    () => readRoutineSaved(sessionId),
    getServerSnapshot,
  );

  if (saved) {
    return (
      <Card className="p-4 text-sm text-good">
        {saved.status === "updated" ? `Rutina "${routineName}" actualizada ✓` : `Nueva rutina "${saved.routineName}" creada ✓`}
      </Card>
    );
  }

  return (
    <Card className="space-y-3 p-4">
      <p className="text-sm font-medium">
        {hasChanges ? "Los ejercicios han cambiado respecto a la rutina" : "Guardar en la rutina"}
      </p>
      {mode === "idle" ? (
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            className="flex-1 text-sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                try {
                  await updateRoutineFromSession(sessionId);
                  markRoutineSaved(sessionId, { status: "updated" });
                  toast(`Rutina "${routineName}" actualizada`);
                } catch {
                  toast("No se pudo actualizar la rutina", "danger");
                }
              })
            }
          >
            Actualizar &ldquo;{routineName}&rdquo;
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="flex-1 text-sm"
            disabled={pending}
            onClick={() => setMode("new")}
          >
            Crear nueva rutina
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <input
            className={input}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1 text-sm" onClick={() => setMode("idle")}>
              Cancelar
            </Button>
            <Button
              type="button"
              className="flex-1 text-sm"
              disabled={pending || !newName.trim()}
              onClick={() =>
                start(async () => {
                  try {
                    const trimmed = newName.trim();
                    await createRoutineFromSession(sessionId, trimmed);
                    markRoutineSaved(sessionId, { status: "created", routineName: trimmed });
                    setMode("idle");
                    toast(`Nueva rutina "${trimmed}" creada`);
                  } catch {
                    toast("No se pudo crear la rutina", "danger");
                  }
                })
              }
            >
              Guardar
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
