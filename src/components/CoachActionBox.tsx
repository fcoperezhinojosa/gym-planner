"use client";

import { useState, useTransition } from "react";
import { applyCoachAction } from "@/app/actions";
import type { CoachActionPayload } from "@/lib/coach-rules";
import { activityLabel } from "@/lib/kcal";
import { toast } from "./Toast";
import { Button } from "./ui";

function actionButtonLabel(action: CoachActionPayload): string {
  if (action.type === "increase_routine_weight") {
    return `Subir a ${action.nextWeightKg} kg en "${action.routineName}"`;
  }
  if (action.type === "add_plan_cardio") {
    return `Añadir ${activityLabel(action.activityType).toLowerCase()} el ${action.weekdayLabel.toLowerCase()}`;
  }
  return `Fijar meta en ${action.targetDailyKcal.toLocaleString("es-ES")} kcal/día`;
}

export function ActionProposalBox({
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
              const res = await applyCoachAction(action, insightId).catch(() => ({ ok: false, message: undefined, error: "No se pudo aplicar el cambio" }));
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
